/**
 * A conversation's `layer` (docs/CONVERSATIONS.md, *To delete, move and turn*): things in its frame brought over everything else on
 * the page, or sent under it, as the menu's *Bring to front* and *Send to back* do (docs/EDITOR-2D.md, *Front and back*) - each named
 * as `list` and `read` name it, a structure by any of its atoms. What it does not name keeps its order, in the frame and outside it.
 */
import type { WorkspaceDocument } from "../document";
import { readRef, refText } from "../../../../lib/chem/reference";
import type { ChosenThings } from "../utils/pageOrder";
import { no, type Changed, type PageCalls, type Planned } from "./change";
import { notThere, seenRelations } from "./deleteMoveTurn";
import { inScope, structureHolding, wordsSeen, type Scope } from "./scope";

export const LAYER_EXAMPLE = '{"command": "layer", "ids": ["caption:4"], "to": "front"}';

/** Where `layer` puts things: the menu's own words. */
export const LAYERS = ["front", "back"] as const;

/** What `layer` will do, planned: the things named, by kind, and whether over the rest or under it. */
export type LayerPlan = { things: { [K in "atoms" | "relations" | "captions" | "arrows" | "pluses" | "pictures" | "pdfs" | "texts" | "molecules3d"]: number[] }; front: boolean; names: string[] };

/** The list each kind of thing a conversation sees is kept in, of those that lie over one another. */
const LIST = { molecule: "molecules3d", picture: "pictures", text: "texts", pdf: "pdfs", arrow: "arrows", plus: "pluses" } as const;

/** `layer` planned: each name a thing in scope that lies over or under others. Refused, saying which, where one is not there, or is a workflow's set or step: those lie over the drawing always. */
export function planLayer(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<LayerPlan> {
  const s = inScope(page, scope);
  const things: LayerPlan["things"] = { atoms: [], relations: [], captions: [], arrows: [], pluses: [], pictures: [], pdfs: [], texts: [], molecules3d: [] };
  const names: string[] = [];
  for (const name of new Set(args.ids as string[])) {
    const read = readRef(name);
    if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, LAYER_EXAMPLE);
    const r = read.ref;
    if ("structure" in r || ("atom" in r && !r.h)) {
      const id = structureHolding(s, "structure" in r ? r.structure : r.atom);
      if (id === undefined || ("structure" in r && id !== r.structure)) return notThere(name, LAYER_EXAMPLE);
      things.atoms.push(...s.structureAtoms.get(id)!);
      names.push(refText({ structure: id }));
      continue;
    }
    if (!("thing" in r)) return no("Only whole things are brought to the front or sent to the back", `${name} names a part of a drawing`, LAYER_EXAMPLE);
    if (r.thing === "set" || r.thing === "step") return no("A workflow's sets and steps lie over the drawing always", `${name} is one`, LAYER_EXAMPLE);
    if (r.thing === "relation") {
      if (!seenRelations(page, s).has(r.id)) return notThere(name, LAYER_EXAMPLE);
      things.relations.push(r.id);
    } else if (r.thing === "caption") {
      if (!wordsSeen(page, s, r.id)) return notThere(name, LAYER_EXAMPLE);
      things.captions.push(r.id);
    } else {
      const kind = r.thing as keyof typeof LIST;
      if (!Object.prototype.hasOwnProperty.call(LIST, kind) || !s[kind].includes(r.id)) return notThere(name, LAYER_EXAMPLE);
      things[LIST[kind]].push(r.id);
    }
    names.push(name);
  }
  return { ok: true, plan: { things, front: args.to === "front", names: [...new Set(names)] } };
}

/** `layer` made, by the call the menu's rows end in (store `orderThings`), in the change set. Lit: what was moved, that lies in the drawing. */
export function makeLayer(d: () => WorkspaceDocument, calls: PageCalls, p: LayerPlan): Changed {
  const before = d();
  calls.orderThings(p.things satisfies ChosenThings, p.front);
  if (d() === before) return { ok: false, why: p.front ? "Nothing lies over it: nothing was changed" : "Nothing lies under it: nothing was changed" };
  const atoms = new Set(p.things.atoms);
  const { relations, captions, arrows, molecules3d } = p.things;
  return {
    ok: true,
    value: { [p.front ? "front" : "back"]: p.names },
    lit: { atoms: [...atoms], bonds: before.model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id), relations, captions, arrows, molecules3d },
  };
}
