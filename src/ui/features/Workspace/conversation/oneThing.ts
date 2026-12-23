/**
 * One thing in a conversation's scope, as `look` draws it alone and `read` in a form writes it (docs/CONVERSATIONS.md, *Meno's tools
 * to read*): what Export takes of it, on its own path (utils/partTaken) - a structure as the one under the pointer, with the words that
 * belong to it; a molecule in 3D alone, as its own menu takes it, with its words; an arrow with its words; a "+"; words; a set's rows
 * in the scope, selected - and, of all that goes with it, only what lies in the scope: never a thing outside it, however near.
 */
import type { Drawn, EditorState } from "../store/types";
import { partTaken } from "../utils/partTaken";
import { bondsAmong } from "../utils/selection";
import { refPageOf } from "../utils/relations";
import { setMembers } from "../workflow/entries";
import { readRef, refText } from "../../../../lib/chem/reference";
import { isFree, relationAtoms } from "../../../../lib/chem/relation";
import { nameRead, seenId, structureHolding, wordsSeen, type InScope, type SeenKind } from "./scope";
import { NO_SUCH } from "./tools";

/** What the page has selected, by kind - the rest nothing. */
type Chosen = Partial<Pick<EditorState, "sel" | "sel3d" | "selArrows" | "selPluses" | "selCaptions" | "selPushes">>;

/** The page with exactly `chosen` selected, and nothing pointed at - or the atom `pointed` at: what Export then takes (utils/partTaken). */
export function selecting(state: EditorState, chosen: Chosen, pointed: number | null = null): EditorState {
  const none = new Set<number>();
  return {
    ...state,
    sel: chosen.sel ?? { atoms: none, bonds: none },
    sel3d: chosen.sel3d ?? none,
    selArrows: chosen.selArrows ?? none,
    selPluses: chosen.selPluses ?? none,
    selCaptions: chosen.selCaptions ?? none,
    selPushes: chosen.selPushes ?? none,
    selPictures: none,
    selPdfs: none,
    selPdfPage: null,
    selTexts: none,
    selSlides: none,
    selShapes: none,
    selInks: none,
    selCycles: none,
    selConversations: none,
    selFlow: { sets: none, steps: none },
    hovered: { atomId: pointed, bondId: null },
    hovered3d: null,
  };
}

/** One thing in the scope, by kind and id, and by its own name as `read` gives it - a structure by its lowest atom's; an orbital free on the page by its name as a relation. */
export type OneNamed = { kind: SeenKind | "orbital"; id: number; ref: string };

/**
 * The thing a name names in the scope (`s`): a structure by any of its atoms; or why there is none - as `read` says it, a thing outside
 * the scope as one not there. An arrow between atoms, an electron arrow or an orbital on an atom or a bond is drawn and written with its
 * structure: that is said, by name.
 */
export function oneNamed(state: Pick<EditorState, "model" | "relations">, s: InScope, name: unknown): OneNamed | { why: string } {
  const asked = typeof name === "string" ? readRef(name) : null;
  const ref = asked && "ref" in asked ? asked.ref : null;
  if (ref && "thing" in ref && ref.thing === "relation") {
    const r = state.relations.find((x) => x.id === ref.id);
    if (r && isFree(r)) return s.orbitals.includes(r.id) ? { kind: "orbital", id: r.id, ref: refText(ref) } : { why: NO_SUCH };
    const on = (r ? relationAtoms(r, refPageOf(state.model)) : null) ?? [];
    const holding = on.length && on.every((a) => structureHolding(s, a) !== undefined) ? structureHolding(s, on[0]) : undefined;
    return holding === undefined ? { why: NO_SUCH } : { why: `${r!.kind === "orbital" ? "An orbital on an atom or a bond" : "An arrow between atoms"} is drawn with its structure: ask for ${seenId("structure", holding)}` };
  }
  const named = nameRead(name);
  if (named && "why" in named) return named;
  const id = named?.kind === "structure" ? structureHolding(s, named.id) : named && s[named.kind].includes(named.id) ? named.id : undefined;
  return named && id != null ? { kind: named.kind, id, ref: seenId(named.kind, id) } : { why: NO_SUCH };
}

/**
 * Of a part Export takes (utils/partTaken), only what lies in the scope (`s`): the arrows, "+" signs and words it takes along - those
 * near what is selected, and words that belong to a structure however far from it - where they lie in the scope; words over an arrow
 * with their arrow. What is selected itself is the scope's already.
 */
export function keptInScope(p: Drawn, state: Pick<EditorState, "captions">, s: InScope): Drawn {
  const arrows = (p.arrows ?? []).filter((a) => s.arrow.includes(a.id));
  const pluses = (p.pluses ?? []).filter((x) => s.plus.includes(x.id));
  const captions = (p.captions ?? []).filter((c) => wordsSeen(state, s, c.id));
  const { arrows: _a, pluses: _p, captions: _c, ...rest } = p;
  return { ...rest, ...(arrows.length ? { arrows } : {}), ...(pluses.length ? { pluses } : {}), ...(captions.length ? { captions } : {}) };
}

/** The kinds of thing Export draws, alone: the rest are read, not seen. */
export const DRAWN_ALONE: readonly OneNamed["kind"][] = ["structure", "molecule", "arrow", "plus", "caption", "set", "orbital"];

/**
 * What Export takes of one thing in the scope (`named`, in `s`), and of what goes with it only what lies in the scope; the things it
 * draws, by name, the thing first; and a set's rows it does not draw (its pictures). None, where it holds nothing drawn.
 */
export function oneTaken(state: EditorState, s: InScope, named: OneNamed): { part: Drawn; shows: string[]; notShown: string[] } | null {
  const only = (ids: number[]) => new Set(ids);
  // (each atom of a structure in the scope, by the structure's name's id: looked up, not sought)
  const holder = new Map<number, number>();
  for (const [id, atoms] of s.structureAtoms) for (const a of atoms) holder.set(a, id);
  let taken: ReturnType<typeof partTaken> = null;
  let molecules: number[] = [];
  let notShown: string[] = [];
  switch (named.kind) {
    case "structure":
      // (as the one under the pointer: the structure whole, with what lies on it and the words that belong to it - none of its neighbours)
      taken = partTaken(selecting(state, {}, named.id));
      break;
    case "molecule":
      // (alone, as its own menu takes it, with the words that belong to it)
      molecules = [named.id];
      taken = partTaken(state, named.id);
      break;
    case "arrow":
      // (with its words: two things, each taken)
      taken = partTaken(selecting(state, { selArrows: only([named.id]), selCaptions: only(state.captions.filter((c) => c.arrow === named.id).map((c) => c.id)) }));
      break;
    case "plus":
      taken = partTaken(selecting(state, { selPluses: only([named.id]) }));
      break;
    case "caption":
      taken = partTaken(selecting(state, { selCaptions: only([named.id]) }));
      break;
    case "orbital":
      taken = partTaken(selecting(state, { selPushes: only([named.id]) }));
      break;
    case "set": {
      // (its rows in the scope, selected: its structures and molecules in 3D - its pictures are not drawn)
      const set = state.sets.find((b) => b.id === named.id)!;
      const members = setMembers(state, set);
      const atoms = new Set(members.structures.flat().filter((a) => holder.has(a)));
      molecules = members.molecules.filter((m) => s.molecule.includes(m));
      notShown = members.pictures.filter((p) => s.picture.includes(p)).map((p) => seenId("picture", p));
      taken = atoms.size || molecules.length ? partTaken(selecting(state, { sel: { atoms, bonds: bondsAmong(state.model, atoms) }, sel3d: only(molecules) })) : null;
      break;
    }
    default:
      return null;
  }
  if (!taken) return null;
  const part = keptInScope(taken.part, state, s);
  const arrows = part.arrows ?? [];
  const pluses = part.pluses ?? [];
  const captions = part.captions ?? [];
  const structures = [...new Set(part.atoms.flatMap((a) => holder.get(a.id) ?? []))];
  const shows = [
    named.ref,
    ...structures.map((id) => seenId("structure", id)),
    ...molecules.map((id) => seenId("molecule", id)),
    ...arrows.map((a) => seenId("arrow", a.id)),
    ...pluses.map((x) => seenId("plus", x.id)),
    // (words over an arrow are seen with it, not by their own name)
    ...captions.filter((c) => c.arrow == null).map((c) => seenId("caption", c.id)),
  ];
  return { part, shows: [...new Set(shows)], notShown };
}
