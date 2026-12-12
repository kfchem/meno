/**
 * What a conversation in a frame may change (docs/CONVERSATIONS.md, *To delete, move and turn*): only what lies in its reach - what
 * it reads and names - and never anything outside it, whatever the page's own rules would take, move or stretch with what it names.
 * Each change it asks for is made first on a copy of the page, through the page's own calls (conversation/turn `Trial`), and the copy
 * compared with the page as it is: where anything outside its reach would be moved, stretched, changed or taken away - words tied to a
 * structure, an arrow drawn to an atom outside, an arrow or "+" a move would carry - nothing is made, and it is told so in plain words.
 * What a change puts down anew is its own. A conversation of the whole page reaches all of it.
 */
import type { WorkspaceDocument } from "../document";
import { relationAtoms } from "../../../../lib/chem/relation";
import { refPageOf } from "../utils/relations";
import { seenRelations } from "./deleteMoveTurn";
import { inScope, structureHolding, wordsSeen, type InScope, type Scope } from "./scope";

/** A refusal's words where something outside the frame would go with a change: said to the model, and shown to the person, whole. */
export const OUTSIDE_TOO = "Something outside the frame is tied to this or drawn with it: nothing was changed. Ask the person to do it, or to bring that into the frame first.";

/** Whether two states of one thing are the same: the same object, or one made anew the same in every field. */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** The things of `before` that `after` holds otherwise, or not at all - by id. */
function changed<T extends { id: number }>(before: readonly T[] | undefined, after: readonly T[] | undefined): T[] {
  if (before === after) return [];
  const now = new Map((after ?? []).map((x) => [x.id, x]));
  return (before ?? []).filter((x) => {
    const y = now.get(x.id);
    return !y || !same(x, y);
  });
}

/** The keys of a record - a ring's fill, by its ring's key - that `after` holds otherwise, or not at all. */
function changedKeys(before: Readonly<Record<string, unknown>> | undefined, after: Readonly<Record<string, unknown>> | undefined): string[] {
  if (before === after) return [];
  return Object.keys(before ?? {}).filter((k) => !after || !Object.prototype.hasOwnProperty.call(after, k) || !same(before![k], after[k]));
}

/** What of a page is judged below, kind by kind; and what is not the drawing's at all - the conversations, what is not saved, the counters of ids. */
const JUDGED = new Set(["model", "arrows", "pluses", "relations", "captions", "sets", "steps", "wires", "molecules3d", "pictures", "texts", "pdfs", "aromaticRings", "ringFills"]);
const NOT_THE_PAGE = new Set(["conversations", "expanded", "pageId"]);

/**
 * Whether going from `before` to `after` changes anything outside the reach of `scope` (as `before` holds it): an atom or bond not of
 * a structure in scope; a reaction arrow, "+", words, molecule in 3D, picture, text, PDF, set or step not in scope; an arrow between
 * atoms or an electron arrow not seen whole - or whose end it moves; a wire not between a set and a step in scope; a ring's fill or
 * circle on a ring not in scope; and anything a conversation never reaches - a slide, a shape, handwriting, a catalytic cycle, a map
 * between structures, the page's own style. What `after` holds that `before` did not is not judged. Never, for the whole page.
 */
export function reachedPast(before: WorkspaceDocument, after: WorkspaceDocument, scope: Scope): boolean {
  if ("page" in scope || before === after) return false;
  const s = inScope(before, scope);
  const atomIn = (id: number) => structureHolding(s, id) !== undefined;
  const atomsNow = new Map(after.model.atoms.map((a) => [a.id, a]));
  if (before.model !== after.model) {
    if (changed(before.model.atoms, after.model.atoms).some((a) => !atomIn(a.id))) return true;
    if (changed(before.model.bonds, after.model.bonds).some((b) => !atomIn(b.a) || !atomIn(b.b))) return true;
  }
  if (changed(before.arrows, after.arrows).some((a) => !s.arrow.includes(a.id))) return true;
  if (changed(before.pluses, after.pluses).some((p) => !s.plus.includes(p.id))) return true;
  if (changed(before.captions, after.captions).some((c) => !wordsSeen(before, s, c.id))) return true;
  if (relationsPast(before, after, s, atomsNow)) return true;
  if (changed(before.sets, after.sets).some((x) => !s.set.includes(x.id))) return true;
  if (changed(before.steps, after.steps).some((x) => !s.step.includes(x.id))) return true;
  if (changed(before.wires, after.wires).some((w) => !s.set.includes(w.from.set) || !s.step.includes(w.to.step))) return true;
  if (changed(before.molecules3d, after.molecules3d).some((m) => !s.molecule.includes(m.id))) return true;
  if (changed(before.pictures, after.pictures).some((p) => !s.picture.includes(p.id))) return true;
  if (changed(before.texts, after.texts).some((t) => !s.text.includes(t.id))) return true;
  if (changed(before.pdfs, after.pdfs).some((p) => !s.pdf.includes(p.id))) return true;
  // (a ring's fill or circle, by its ring's key - its atoms' ids)
  const ringIn = (key: string) => key.split("-").every((id) => atomIn(Number(id)));
  if (changedKeys(before.aromaticRings, after.aromaticRings).some((k) => !ringIn(k))) return true;
  if (changedKeys(before.ringFills, after.ringFills).some((k) => !ringIn(k))) return true;
  // (and all else the page holds: what no conversation reaches)
  const rest = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of rest) {
    if (JUDGED.has(k) || NOT_THE_PAGE.has(k) || /^next[A-Z]/.test(k)) continue;
    if (!same((before as Record<string, unknown>)[k], (after as Record<string, unknown>)[k])) return true;
  }
  return false;
}

/** Whether an arrow between atoms or an electron arrow not seen whole would change, go, or be stretched - an atom it ends on moved or gone. */
function relationsPast(before: WorkspaceDocument, after: WorkspaceDocument, s: InScope, atomsNow: Map<number, { x: number; y: number }>): boolean {
  if (!before.relations?.length) return false;
  const seen = seenRelations(before, s);
  const now = new Map((after.relations ?? []).map((r) => [r.id, r]));
  const at = refPageOf(before.model);
  const atomsWere = new Map(before.model.atoms.map((a) => [a.id, a]));
  const moved = (id: number) => {
    const was = atomsWere.get(id);
    const is = atomsNow.get(id);
    return !was || !is || was.x !== is.x || was.y !== is.y;
  };
  return before.relations.some((r) => {
    if (seen.has(r.id)) return false;
    const is = now.get(r.id);
    if (!is || !same(r, is)) return true;
    return before.model !== after.model && (relationAtoms(r, at) ?? []).some(moved);
  });
}
