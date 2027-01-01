/**
 * What a conversation in a frame may change (docs/CONVERSATIONS.md, *To delete, move and turn*): only what lies in its reach - what
 * it reads and names - and never anything outside it, whatever the page's own rules would take, move or stretch with what it names.
 * Each change it asks for is made first on a copy of the page, through the page's own calls (conversation/turn `Trial`), and the copy
 * compared with the page as it is: where anything outside its reach would be moved, stretched, changed or taken away - words tied to a
 * structure, an arrow drawn to an atom outside, an arrow or "+" a move would carry - nothing is made, and it is told so in plain words.
 * What a change puts down anew is its own. And all it moves, turns, makes or writes anew must end inside the frame, as a move's own
 * room check holds it (`leftRoom`): else, too, nothing is made. A conversation of the whole page reaches all of it.
 */
import type { WorkspaceDocument } from "../document";
import type { WorkflowStep } from "../store/types";
import { pdfRoom } from "../../../../lib/pdf/layout";
import { arrowReach } from "../../../../lib/chem/arrowBranches";
import { relationAtoms } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { captionBox } from "../utils/extent";
import { anyLevel, nameOf, structuresHeld, thingsOrdered, underneath, type OrderedThing } from "../utils/pageOrder";
import { refPageOf } from "../utils/relations";
import { cornersOf } from "../utils/selection";
import { sheetOfText } from "../utils/textSheets";
import { inside } from "../workflow/entries";
import { partsBounds } from "../workflow/parts";
import { repeatBox } from "../workflow/repeat";
import { roomOf, seenRelations } from "./deleteMoveTurn";
import { inScope, SEEN_KINDS, structureHolding, wordsSeen, type InScope, type Scope, type SeenKind } from "./scope";
import { laidRelations } from "./tools";

/** A refusal's words where something outside the frame would go with a change: said to the model, and shown to the person, whole. */
export const OUTSIDE_TOO = "Something outside the frame is tied to this or drawn with it: nothing was changed. Ask the person to do it, or to bring that into the frame first.";

/** A refusal's words where a change would take something it moves, turns or makes past the frame: said and shown whole, likewise. */
export const PAST_THE_FRAME = "That would take something outside the frame: nothing was changed. Ask the person to make the frame larger, or choose a place further inside it.";

/** Whether two states of one thing are the same: the same object, or one made anew the same in every field. */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** A thing without the number of the level it lies on: what is over what is judged on its own (`othersReordered`), not by that number. */
const unlevelled = <T extends object>(x: T): T => ("level" in x ? { ...x, level: undefined } : x);
/** What else a page holds as it is judged, by its name: things unlevelled - and shapes by id, as their list's order is what is over what. */
const asJudged = (key: string, v: unknown): unknown => {
  if (!Array.isArray(v)) return v;
  const things = v.map((x: unknown) => (x && typeof x === "object" ? unlevelled(x) : x));
  return key === "shapes" ? (things as { id: number }[]).sort((a, b) => a.id - b.id) : things;
};

/** The things of `before` that `after` holds otherwise, or not at all - by id. */
function changed<T extends { id: number }>(before: readonly T[] | undefined, after: readonly T[] | undefined): T[] {
  if (before === after) return [];
  const now = new Map((after ?? []).map((x) => [x.id, x]));
  return (before ?? []).filter((x) => {
    const y = now.get(x.id);
    return !y || (x !== y && !same(unlevelled(x), unlevelled(y)));
  });
}

/** Whether things not in the reach of `s` lie over one another otherwise in `after` than in `before`: what a conversation brings to the front goes over them, and leaves them as they were among themselves. */
function othersReordered(before: WorkspaceDocument, after: WorkspaceDocument, s: InScope): boolean {
  if (before.shapes === after.shapes && !anyLevel(before) && !anyLevel(after)) return false;
  const mine = (t: OrderedThing): boolean => {
    if (t.kind === "structure") return !partOutside.has(t.id);
    if (t.kind === "caption") return wordsSeen(before, s, t.id);
    if (t.kind === "relation" || t.kind === "orbital") return seen.has(t.id);
    return (SEEN_KINDS as readonly string[]).includes(t.kind) && s[t.kind as SeenKind].includes(t.id);
  };
  const seen = seenRelations(before, s);
  // (structures that one group's brackets stand round go as one: the frame's only where all of them are)
  const { atoms, bonds } = before.model;
  const partOutside = new Set(structuresHeld(atoms, bonds).flatMap((all) => (all.every((i) => structureHolding(s, atoms[i].id) !== undefined) ? [] : [atoms[all[0]].id])));
  const was = thingsOrdered(before).filter((t) => !mine(t));
  const names = new Set(was.map(nameOf));
  const inOrder = (things: readonly OrderedThing[]) => things.filter((t) => names.has(nameOf(t))).sort(underneath).map(nameOf);
  const now = inOrder(thingsOrdered(after));
  // (one that is gone is judged where its list is)
  const left = new Set(now);
  return !same(inOrder(was).filter((n) => left.has(n)), now);
}

/** The keys of a record - a ring's fill, by its ring's key - that `after` holds otherwise, or not at all. */
function changedKeys(before: Readonly<Record<string, unknown>> | undefined, after: Readonly<Record<string, unknown>> | undefined): string[] {
  if (before === after) return [];
  return Object.keys(before ?? {}).filter((k) => !after || !Object.prototype.hasOwnProperty.call(after, k) || !same(before![k], after[k]));
}

/** What of a page is judged below, kind by kind; and what is not the drawing's at all - the conversations, what is not saved, the counters of ids. */
const JUDGED = new Set(["model", "arrows", "pluses", "relations", "captions", "sets", "steps", "wires", "molecules3d", "pictures", "texts", "pdfs", "aromaticRings", "ringFills", "slides"]);
const NOT_THE_PAGE = new Set(["conversations", "expanded", "pageId", "slidesCut"]);

/**
 * Whether going from `before` to `after` changes anything outside the reach of `scope` (as `before` holds it): an atom or bond not of
 * a structure in scope; a reaction arrow, "+", words, molecule in 3D, picture, text, PDF, set or step not in scope; an arrow between
 * atoms or an electron arrow not seen whole - or whose end it moves; a wire not between a set and a step in scope; a ring's fill or
 * circle on a ring not in scope; and anything a conversation never reaches - a slide, but for the steps that go with a thing in scope
 * taken away (presenting/slideSteps `slideStepsSettled`), a shape, handwriting, a catalytic cycle, a map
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
  // (a slide: its steps go with what they are on, which is judged above, and with nothing else)
  const bare = (doc: WorkspaceDocument) => doc.slides?.map(({ steps: _steps, change: _change, ...slide }) => slide);
  if (before.slides !== after.slides && !same(bare(before), bare(after))) return true;
  // (and all else the page holds: what no conversation reaches)
  const rest = new Set([...Object.keys(before), ...Object.keys(after)]);
  for (const k of rest) {
    if (JUDGED.has(k) || NOT_THE_PAGE.has(k) || /^next[A-Z]/.test(k)) continue;
    const [was, now] = [(before as Record<string, unknown>)[k], (after as Record<string, unknown>)[k]];
    if (was !== now && !same(asJudged(k, was), asJudged(k, now))) return true;
  }
  return othersReordered(before, after, s);
}

type Pt = { x: number; y: number };
type Box = { x0: number; y0: number; x1: number; y1: number };
const corners = (b: { x0: number; y0: number; x1: number; y1: number }): Pt[] => [
  { x: b.x0, y: b.y0 },
  { x: b.x1, y: b.y1 },
];

/** The things `after` holds that `before` holds not at all, or with other points by `pts` - each by its points as it is in `after`. */
function placedAnew<T extends { id: number }>(before: readonly T[] | undefined, after: readonly T[] | undefined, pts: (x: T) => readonly Pt[]): Pt[] {
  if (before === after) return [];
  const was = new Map((before ?? []).map((x) => [x.id, x]));
  const out: Pt[] = [];
  for (const x of after ?? []) {
    const w = was.get(x.id);
    if (w && same(w, x)) continue;
    const now = pts(x);
    if (!w || !same(pts(w), now)) out.push(...now);
  }
  return out;
}

/**
 * Whether going from `before` to `after` leaves anything it moves, turns, makes or writes anew even partly outside the room of the
 * frame of `scope` - the frame, its card's room aside, by the test a move's and a turn's own room check makes (deleteMoveTurn
 * `roomOf`): an atom by its middle, as there; a bond made, by its two atoms; a reaction arrow along all of it; a "+" by its middle;
 * words by their box, as words put are kept to the frame (marks `planWords`); an arrow between atoms or an electron arrow along its
 * curve; a text by its sheet; a set by its frame, a step by its card (a Repeat by its frame too); a picture by its corners, a PDF by
 * its room, a molecule in 3D by its place. What a change sets where it is - a colour, a label, an order - and what it leaves where it
 * was are not judged: so too a side of a set's frame that lay past the room already and goes no further out, as its frame is fitted
 * to what is moved in it. Never, for the whole page.
 */
export function leftRoom(before: WorkspaceDocument, after: WorkspaceDocument, scope: Scope): boolean {
  const room = roomOf(scope);
  if (!room || before === after) return false;
  const out = (pts: readonly Pt[]) => pts.some((p) => !inside(room, p));
  const atomsNow = new Map(after.model.atoms.map((a) => [a.id, a]));
  const atomsWere = new Map(before.model.atoms.map((a) => [a.id, a]));
  if (before.model !== after.model) {
    if (out(placedAnew(before.model.atoms, after.model.atoms, (a) => [{ x: a.x, y: a.y }]))) return true;
    // (a bond made, or made between other atoms: by its two atoms where they are - one whose atoms moved is judged by them)
    const bondsWere = new Map(before.model.bonds.map((b) => [b.id, b]));
    for (const b of after.model.bonds) {
      const w = bondsWere.get(b.id);
      if (w && w.a === b.a && w.b === b.b) continue;
      if (out([atomsNow.get(b.a), atomsNow.get(b.b)].filter((p) => !!p))) return true;
    }
  }
  if (out(placedAnew(before.arrows, after.arrows, arrowReach))) return true;
  if (out(placedAnew(before.pluses, after.pluses, (p) => [{ x: p.x, y: p.y }]))) return true;
  const opts = editorLayoutOptions(styleOf(after.style));
  if (out(placedAnew(before.captions, after.captions, (c) => corners(captionBox(c, opts))))) return true;
  if (relationsLeft(before, after, atomsWere, atomsNow, out)) return true;
  if (out(placedAnew(before.texts, after.texts, (t) => (t.at && !t.of ? sheetCorners(t.at, sheetOfText(t)) : [])))) return true;
  const setsWere = new Map((before.sets ?? []).map((s) => [s.id, s]));
  if (before.sets !== after.sets && (after.sets ?? []).some((s) => frameLeft(setsWere.get(s.id), s, room))) return true;
  if (out(placedAnew(before.steps, after.steps, stepCorners))) return true;
  if (out(placedAnew(before.pictures, after.pictures, cornersOf))) return true;
  if (out(placedAnew(before.pdfs, after.pdfs, (p) => corners(pdfRoom(p))))) return true;
  return out(placedAnew(before.molecules3d, after.molecules3d, (m) => [m.at]));
}

/** Whether a set's frame, put or changed, lies past the room by a side that did not lie as far out before. */
function frameLeft(was: Box | undefined, now: Box, room: Box): boolean {
  if (was && same(corners(was), corners(now))) return false;
  const [x0, x1] = [Math.min(room.x0, room.x1), Math.max(room.x0, room.x1)];
  const [y0, y1] = [Math.min(room.y0, room.y1), Math.max(room.y0, room.y1)];
  // (more than a rounding further out than the room, or than it was)
  const EPS = 1e-6;
  return now.x0 < Math.min(x0, was?.x0 ?? x0) - EPS || now.y0 < Math.min(y0, was?.y0 ?? y0) - EPS || now.x1 > Math.max(x1, was?.x1 ?? x1) + EPS || now.y1 > Math.max(y1, was?.y1 ?? y1) + EPS;
}

/** A step's card by its corners - and a Repeat's frame, where it is one. */
const stepCorners = (s: WorkflowStep): Pt[] => [...corners(partsBounds({ sets: [], steps: [s], wires: [] })!), ...(s.frame ? corners(repeatBox({ x: s.x, y: s.y, frame: s.frame })) : [])];

/** A text's sheet, by its corners: its place is its top left. */
const sheetCorners = (at: Pt, s: { w: number; h: number }): Pt[] => [at, { x: at.x + s.w, y: at.y - s.h }];

/** Whether an arrow between atoms, an electron arrow or an orbital made, or one whose ends, whose place or whose atoms moved, is laid even partly outside the room. */
function relationsLeft(before: WorkspaceDocument, after: WorkspaceDocument, atomsWere: Map<number, Pt>, atomsNow: Map<number, Pt>, out: (pts: readonly Pt[]) => boolean): boolean {
  if (!after.relations?.length || (before.relations === after.relations && before.model === after.model)) return false;
  const was = new Map((before.relations ?? []).map((r) => [r.id, r]));
  const at = refPageOf(after.model);
  const moved = (id: number) => {
    const w = atomsWere.get(id);
    const n = atomsNow.get(id);
    return !w || !n || w.x !== n.x || w.y !== n.y;
  };
  const judged = after.relations.filter((r) => {
    const w = was.get(r.id);
    return !w || !same(w.ends, r.ends) || !same(w.at, r.at) || (relationAtoms(r, at) ?? []).some(moved);
  });
  if (!judged.length) return false;
  const laid = laidRelations(after);
  return judged.some((r) => out(laid.get(r.id) ?? []));
}

/** Whether an arrow between atoms, an electron arrow or an orbital not seen whole would change, go, or be stretched - an atom it ends on moved or gone. */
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
