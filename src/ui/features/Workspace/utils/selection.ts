/**
 * What a selection takes in, and what is done to it - pure, over the
 * editor's model:
 *
 * - the atoms a box or a lasso holds, and the bonds between them;
 * - the atoms and bonds along the bonds from one atom to another (a
 *   Shift+click's);
 * - where the selected atoms go when the selection is turned about its
 *   middle, or turned over.
 */
import { frontEdgesOver } from "../chem/facesDrawn";
import { turnedOverCrossings, type TurnedMarks } from "../chem/crossings";
import { isWedge, wedgesExchanged, type WedgeChange } from "../chem/drawing";
import { pickedSidesTurnedOver } from "../chem/pickedSides";
import type { MarkAt, Model, Sel } from "../store/types";
import type { MarksAt } from "../document";
import { ELEMENTS } from "../../../../lib/chem/elements";
import { LABEL_SIDE_CLEAR_DEG } from "../../../../lib/chem/layout2d";
import { LABEL_SIDES, type LabelSide } from "../../../../lib/layout/names";
import type { ArrowForm } from "../../../../lib/chem/reactionArrow";
import { acrossBy, arrowReach } from "../../../../lib/chem/arrowBranches";
import { middleOfPoints } from "../../../../lib/chem/lists";
import { ofTheStructure } from "../../../../lib/chem/perception/graph";
import { drawnRoundMetal } from "../../../../lib/chem/perception/elements";
import { doubleEndsAmong, stereocentresAmong } from "../configuration/centres";
import { readAs } from "../chem/drawing";
import { withTheirStars } from "../chem/eta";

type Pt = { x: number; y: number };

/** The bonds whose two atoms are both among `atoms`. */
export function bondsAmong(model: Pick<Model, "bonds">, atoms: ReadonlySet<number>): Set<number> {
  return new Set(model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id));
}

type Drawing = Pick<Model, "atoms" | "bonds">;

/**
 * The atoms a move, a copy, a cut, a turn, a turn-over or a clean-up of the selection `sel` takes: its atoms and the two ends of each
 * of its bonds. A bond is selected alone - its atoms are not selected with it, nor shaded (docs/EDITOR-2D.md, *Selecting*) - yet what
 * is done to it in space is done to its two atoms. Delete, a colour and the bond's menu take the bond alone.
 *
 * And the H's drawn at those of them that are stereocentres or ends of a double bond drawn cis or trans, and those on a wedge
 * (`withTheirHydrogens`), selected or not: without its H one would lose its configuration, or state another. One atom by itself is taken by itself: dragged, it moves in its structure, and
 * none of the structure with it.
 */
export function atomsTaken(model: Drawing, sel: Pick<Sel, "atoms" | "bonds">): Set<number> {
  const out = new Set(sel.atoms);
  if (sel.bonds.size) for (const b of model.bonds) if (sel.bonds.has(b.id)) out.add(b.a).add(b.b);
  return out.size > 1 ? withTheirHydrogens(model, { atoms: out, bonds: new Set() }).atoms : out;
}

/**
 * The atoms and bonds selected, kept to those the drawing still has: an undo
 * that takes back what was pasted, say, takes it out of the selection too -
 * else nothing would be seen selected and the keys and the menu would still
 * act on a selection. The same selection where nothing of it is gone, so that
 * `selectionFollowed` knows it for the one that was picked.
 */
export function drawingHeld(sel: Sel, model: Drawing): Sel {
  if (!sel.atoms.size && !sel.bonds.size) return sel;
  // (counted, not gathered: this runs at every frame of a move of what is selected)
  let heldAtoms = 0;
  let heldBonds = 0;
  for (const a of model.atoms) if (sel.atoms.has(a.id)) heldAtoms++;
  for (const b of model.bonds) if (sel.bonds.has(b.id)) heldBonds++;
  if (heldAtoms === sel.atoms.size && heldBonds === sel.bonds.size) return sel;
  const atoms = new Set(model.atoms.map((a) => a.id));
  const bonds = new Set(model.bonds.map((b) => b.id));
  return { atoms: new Set([...sel.atoms].filter((id) => atoms.has(id))), bonds: new Set([...sel.bonds].filter((id) => bonds.has(id))) };
}

/**
 * The selection through the changes of a drawing, called at each with the drawing before it, what was selected, and the drawing after
 * it (docs/EDITOR-2D.md, *Selecting*): what is gone leaves it (`drawingHeld`), and a structure selected whole is selected whole still.
 * The atoms new to the drawing that are joined to such structures alone - an H Clean-up draws to carry a wedge, a label drawn out,
 * what a redo puts back - are selected with them, and so are the new bonds, where the structure's bonds were. So Copy, Cut, Delete, a
 * move and a letter typed go on meaning all of it. Not where `drawn` is false: a file opened, say, draws nothing on what was there.
 *
 * What was picked as a part stays that part, whatever is drawn on it, and so does one atom - also where the rest of its structure was
 * taken away meanwhile, which an undo brings back. So each atom's word is taken as it was picked, and kept until something else is.
 */
export function selectionFollowed(): (before: Drawing, sel: Sel, after: Drawing, drawn: boolean) => Sel {
  let seen: Sel | null = null;
  let picked: ReadonlySet<number> = new Set();
  return (before, sel, after, drawn) => {
    const same = sameThings(before.atoms, after.atoms) && sameThings(before.bonds, after.bonds);
    if (same || !drawn || sel.atoms.size + sel.bonds.size < 2) return drawingHeld(sel, after);
    const whole = selectedWhole(before, sel);
    if (sel !== seen) picked = new Set(whole.keys());
    const more = addedToWhole(before, whole, picked, after);
    if (more.atoms.length) picked = new Set([...picked, ...more.atoms]);
    seen = drawingHeld(more.atoms.length || more.bonds.length ? { atoms: new Set([...sel.atoms, ...more.atoms]), bonds: new Set([...sel.bonds, ...more.bonds]) } : sel, after);
    return seen;
  };
}

/** Whether two lists hold the same things in the same order, as at every frame of a move. */
const sameThings = (a: readonly { id: number }[], b: readonly { id: number }[]): boolean => a === b || (a.length === b.length && a.every((x, i) => x.id === b[i].id));

/**
 * The atoms of the structures selected whole - by each of their atoms - each with its structure's word: whether its bonds are selected
 * too. An atom by itself has none: it is so where no bond of the others is left out.
 */
function selectedWhole(model: Drawing, sel: Pick<Sel, "atoms" | "bonds">): Map<number, { bonds: boolean }> {
  const whole = new Map<number, { bonds: boolean }>();
  const alone: { bonds: boolean }[] = [];
  const next = neighbours(model.bonds);
  const seen = new Set<number>();
  for (const start of sel.atoms) {
    if (seen.has(start)) continue;
    const ids = reachedFrom(start, next, seen);
    const word = { bonds: true };
    if (ids.length === 1) alone.push(word);
    if (ids.every((id) => sel.atoms.has(id))) for (const id of ids) whole.set(id, word);
  }
  const left = model.bonds.filter((b) => sel.atoms.has(b.a) && sel.atoms.has(b.b) && !sel.bonds.has(b.id));
  for (const b of left) if (whole.has(b.a)) whole.get(b.a)!.bonds = false;
  if (left.length) for (const word of alone) word.bonds = false;
  return whole;
}

/** What `after` has that `before` had not and that is joined to the structures `whole` alone, where they were picked so (`picked`). */
function addedToWhole(before: Drawing, whole: ReadonlyMap<number, { bonds: boolean }>, picked: ReadonlySet<number>, after: Drawing): { atoms: number[]; bonds: number[] } {
  const [hadAtoms, hadBonds] = [new Set(before.atoms.map((a) => a.id)), new Set(before.bonds.map((b) => b.id))];
  const fresh = new Set(after.atoms.filter((a) => !hadAtoms.has(a.id)).map((a) => a.id));
  const words = new Map([...whole].filter(([id]) => picked.has(id)));
  const next = neighbours(after.bonds);
  const seen = new Set<number>();
  const atoms: number[] = [];
  for (const start of fresh) {
    if (seen.has(start)) continue;
    // (the new atoms joined to one another go together, by the atoms they are on)
    const group = reachedFrom(start, next, seen, fresh);
    const on = group.flatMap((id) => (next.get(id) ?? []).filter((n) => !fresh.has(n)));
    if (!on.length || !on.every((id) => words.has(id))) continue;
    const word = { bonds: on.every((id) => words.get(id)!.bonds) };
    for (const id of group) words.set(id, word);
    atoms.push(...group);
  }
  return { atoms, bonds: after.bonds.filter((b) => !hadBonds.has(b.id) && words.get(b.a)?.bonds && words.get(b.b)?.bonds).map((b) => b.id) };
}

/**
 * The selection with the H's that go where its atoms go, and their bonds - judged on the page as it stands, never in the part taken. An H
 * here has one bond, to an atom selected (a bridging H, of two, is never one):
 *
 * - every H drawn at a stereocentre (configuration/centres), on a plain bond, a bold one, a hashed one, a wavy one or a wedge, and on
 *   whichever side of the other bonds: any of them may be what the centre's configuration is read by, and so like centres are treated
 *   alike. A deuterium, a tritium, an H with a map number and a charged one too: there each is one of the centre's four groups;
 * - every H drawn at an end of a double bond drawn cis or trans (configuration/centres `doubleEndsAmong`), an imine's N-H among them, or of
 *   an allene whose axis is drawn: which side it is on is part of what the drawing says there;
 * - a plain H on a wedge, hashes, a wavy bond or a bold or hashed line at any other atom, as the two of a CH2 drawn so: they are never
 *   left loose, and an atom whose marks together say nothing states nothing without them either.
 *
 * Any other H is an atom of its own, left out where it is.
 */
export function withTheirHydrogens(model: Pick<Model, "atoms" | "bonds">, sel: Pick<Sel, "atoms" | "bonds">): Sel {
  if (!sel.atoms.size) return sel;
  const beside = model.bonds.filter((b) => sel.atoms.has(b.a) !== sel.atoms.has(b.b) && ofTheStructure(b));
  if (!beside.length) return sel;
  const byId = new Map(model.atoms.map((a) => [a.id, a]));
  const hs = beside.flatMap((bond) => {
    const [on, h] = sel.atoms.has(bond.a) ? [byId.get(bond.a), byId.get(bond.b)] : [byId.get(bond.b), byId.get(bond.a)];
    return on && h?.el === "H" ? [{ bond, on, h }] : [];
  });
  if (!hs.length) return sel;
  const degree = new Map(hs.map(({ h }) => [h.id, 0]));
  for (const b of model.bonds) if (ofTheStructure(b)) for (const id of [b.a, b.b]) if (degree.has(id)) degree.set(id, degree.get(id)! + 1);
  const ends = hs.filter(({ h }) => degree.get(h.id) === 1);
  const on = [...new Set(ends.map((x) => x.on.id))];
  const centres = stereocentresAmong(model, new Set(on));
  // (asked where an H is on a double bond alone)
  const doubled = new Set(model.bonds.flatMap((b) => (b.order === 2 ? [b.a, b.b] : [])));
  const cisTrans = doubleEndsAmong(model, on.filter((id) => doubled.has(id)));
  const held: Sel = { atoms: new Set(sel.atoms), bonds: new Set(sel.bonds) };
  for (const { bond, on, h } of ends) {
    const marked = isWedge(bond) || bond.stereo === "wavy" || bond.display === "bold" || bond.display === "hashed";
    const plain = !h.charge && !h.isotope && !h.radical && !h.map && on.el !== "H" && !drawnRoundMetal.has(readAs(on));
    if (!centres.has(on.id) && !cisTrans.has(on.id) && !(marked && plain)) continue;
    held.atoms.add(h.id);
    held.bonds.add(bond.id);
  }
  return held;
}

/** The atoms each atom is bonded to. */
function neighbours(bonds: readonly { a: number; b: number }[]): Map<number, number[]> {
  const next = new Map<number, number[]>();
  const add = (a: number, b: number) => void (next.get(a)?.push(b) ?? next.set(a, [b]));
  for (const { a, b } of bonds) {
    add(a, b);
    add(b, a);
  }
  return next;
}

/** The atoms joined to `start`, itself first, put into `seen` - through those `among` alone, where given. */
function reachedFrom(start: number, next: ReadonlyMap<number, readonly number[]>, seen: Set<number>, among?: ReadonlySet<number>): number[] {
  const out = [start];
  seen.add(start);
  for (const id of out)
    for (const n of next.get(id) ?? [])
      if (!seen.has(n) && (!among || among.has(n))) {
        seen.add(n);
        out.push(n);
      }
  return out;
}

/** The atoms inside the box with corners `p` and `q`, and the bonds among them. */
export function inBox(model: Model, p: Pt, q: Pt): Sel {
  const [x0, x1] = [Math.min(p.x, q.x), Math.max(p.x, q.x)];
  const [y0, y1] = [Math.min(p.y, q.y), Math.max(p.y, q.y)];
  // (a haptic bond's star with its ring, never alone: chem/eta)
  const atoms = withTheirStars(model, new Set(model.atoms.filter((a) => a.x >= x0 && a.x <= x1 && a.y >= y0 && a.y <= y1).map((a) => a.id)));
  return { atoms, bonds: bondsAmong(model, atoms) };
}

/** Whether `p` is inside the polygon `ring` (by the even-odd rule). */
export function insidePolygon(p: Pt, ring: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** The atoms inside a lasso - the path the pointer drew, closed - and the bonds among them. */
export function inLasso(model: Model, path: readonly Pt[]): Sel {
  if (path.length < 3) return { atoms: new Set(), bonds: new Set() };
  const atoms = withTheirStars(model, new Set(model.atoms.filter((a) => insidePolygon(a, path)).map((a) => a.id)));
  return { atoms, bonds: bondsAmong(model, atoms) };
}

/**
 * The molecules in 3D a box (two corners) or a lasso (three points or more)
 * takes: those whose centre stands inside it.
 */
export function molecules3dIn(molecules: readonly { id: number; at: Pt }[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  if (kind === "box") {
    if (points.length < 2) return [];
    const [p, q] = points;
    const [x0, x1] = [Math.min(p.x, q.x), Math.max(p.x, q.x)];
    const [y0, y1] = [Math.min(p.y, q.y), Math.max(p.y, q.y)];
    return molecules.filter((m) => m.at.x >= x0 && m.at.x <= x1 && m.at.y >= y0 && m.at.y <= y1).map((m) => m.id);
  }
  if (points.length < 3) return [];
  return molecules.filter((m) => insidePolygon(m.at, points)).map((m) => m.id);
}

/**
 * The words on the page a box or a lasso takes: every words, by where it
 * stands, those over an arrow too (an arrow's words are tied to it for their
 * place and its length only), as Select all and a slide's "Select what is
 * on it" take them.
 */
export function wordsIn(captions: readonly { id: number; x: number; y: number; arrow?: number }[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  return molecules3dIn(captions.map((c) => ({ id: c.id, at: c })), kind, points);
}

/** Whether `q` lies in a box (its two corners) or within a lasso, as `molecules3dIn` takes a middle. */
export function inPlace(q: Pt, kind: "box" | "lasso", points: readonly Pt[]): boolean {
  return molecules3dIn([{ id: 0, at: q }], kind, points).length > 0;
}

/** The arrows standing wholly in a box or a lasso - each end and each corner its line turns at - by id. */
export function arrowsIn(arrows: readonly (Parameters<typeof arrowReach>[0] & { id: number })[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  return arrows.filter((a) => arrowReach(a).every((q) => inPlace(q, kind, points))).map((a) => a.id);
}

/**
 * The catalytic cycles a box or a lasso takes, by id: those whose whole circle is inside it - as an arrow is taken only standing
 * wholly in one (docs/EDITOR-2D.md, *Catalytic cycles*). A box round its middle alone, or cutting across its line, takes none.
 * In a lasso: its middle inside, and no stretch of the lasso nearer the middle than the circle's radius - so its line crosses
 * none and lies all on the middle's side.
 */
export function cyclesIn(cycles: readonly { id: number; x: number; y: number; r: number }[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  if (kind === "box") {
    if (points.length < 2) return [];
    const [p, q] = points;
    const [x0, x1] = [Math.min(p.x, q.x), Math.max(p.x, q.x)];
    const [y0, y1] = [Math.min(p.y, q.y), Math.max(p.y, q.y)];
    return cycles.filter((c) => c.x - c.r >= x0 && c.x + c.r <= x1 && c.y - c.r >= y0 && c.y + c.r <= y1).map((c) => c.id);
  }
  if (points.length < 3) return [];
  return cycles.filter((c) => insidePolygon(c, points) && points.every((a, i) => segmentDistance(c, a, points[(i + 1) % points.length]) >= c.r)).map((c) => c.id);
}

/**
 * The slides a box or a lasso takes, by id: each by its middle; and of a print frame - a paper's or a journal's column's, laid round what
 * is on the page already - only one that lies in it whole, by its corners, so that a box round a structure in it takes the structure alone.
 */
export function slidesIn(slides: readonly { id: number; x: number; y: number; w: number; h: number; paper?: unknown }[], kind: "box" | "lasso", points: readonly Pt[]): number[] {
  const corners = ({ x, y, w, h }: (typeof slides)[number]): Pt[] => [-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: x + (i * w) / 2, y: y + (j * h) / 2 })));
  return slides.filter((s) => (s.paper ? corners(s) : [s]).every((q) => inPlace(q, kind, points))).map((s) => s.id);
}

/** How far `p` is from the line from `a` to `b`, its ends included. */
function segmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** A picture's corners on the page, as it is turned: lower left, lower right, upper right, upper left, before it is. */
export function cornersOf(p: { x: number; y: number; w: number; h: number; turn?: number }): Pt[] {
  const c = Math.cos(p.turn ?? 0);
  const s = Math.sin(p.turn ?? 0);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => {
    const dx = (i * p.w) / 2;
    const dy = (j * p.h) / 2;
    return { x: p.x + dx * c - dy * s, y: p.y + dx * s + dy * c };
  });
}

/**
 * The atoms and bonds along the bonds from `from` to `to`, the shortest way
 * (the fewest bonds), both ends included; null where no bonds join them.
 */
export function pathBetween(model: Model, from: number, to: number): Sel | null {
  const next = new Map<number, { atom: number; bond: number }[]>();
  for (const b of model.bonds) {
    next.set(b.a, [...(next.get(b.a) ?? []), { atom: b.b, bond: b.id }]);
    next.set(b.b, [...(next.get(b.b) ?? []), { atom: b.a, bond: b.id }]);
  }
  const back = new Map<number, { atom: number; bond: number } | null>([[from, null]]);
  const queue = [from];
  while (queue.length && !back.has(to)) {
    const at = queue.shift()!;
    for (const step of next.get(at) ?? []) {
      if (back.has(step.atom)) continue;
      back.set(step.atom, { atom: at, bond: step.bond });
      queue.push(step.atom);
    }
  }
  if (!back.has(to)) return null;
  const atoms = new Set<number>([to]);
  const bonds = new Set<number>();
  for (let at = to, step = back.get(to); step; at = step.atom, step = back.get(at)) {
    atoms.add(step.atom);
    bonds.add(step.bond);
  }
  return { atoms, bonds };
}

/** The middle of the selected atoms: of the box round them. */
export function middleOf(model: Model, atoms: ReadonlySet<number>): Pt | null {
  return middleOfPoints(model.atoms.filter((a) => atoms.has(a.id)));
}

/**
 * The marks put by hand on the atoms `atoms` holds - their charges and R
 * and S - and on the bonds among them - their E and Z - each where `f`
 * takes it from what it is of: turned with them, or turned over. None,
 * where none was put by hand.
 */
export function marksAtOf(model: Model, atoms: ReadonlySet<number>, f: (p: MarkAt) => MarkAt): MarksAt | undefined {
  const out: MarksAt = { atoms: [], bonds: [] };
  // (each atom with a label side set: the ways its bonds leave it, turned as it is)
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const ways = new Map<number, MarkAt[]>(model.atoms.filter((a) => a.labelSide && atoms.has(a.id)).map((a) => [a.id, []]));
  if (ways.size) {
    for (const b of model.bonds) {
      for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) {
        const here = ways.get(p);
        const [from, to] = [at.get(p), at.get(q)];
        if (!here || !from || !to) continue;
        const d = Math.hypot(to.x - from.x, to.y - from.y);
        if (d > 1e-9) here.push(f({ x: (to.x - from.x) / d, y: (to.y - from.y) / d }));
      }
    }
  }
  for (const a of model.atoms) {
    if (!atoms.has(a.id) || (!a.chargeAt && !a.stereoAt && !a.labelSide)) continue;
    out.atoms.push({
      id: a.id,
      ...(a.chargeAt ? { chargeAt: f(a.chargeAt) } : {}),
      ...(a.stereoAt ? { stereoAt: f(a.stereoAt) } : {}),
      ...(a.labelSide ? { labelSide: sideTurned(a.labelSide, SYMBOLS.has(a.el) && !a.abbrev, f, ways.get(a.id)) } : {}),
    });
  }
  for (const b of model.bonds) {
    if (b.stereoAt && atoms.has(b.a) && atoms.has(b.b)) out.bonds.push({ id: b.id, stereoAt: f(b.stereoAt) });
  }
  return out.atoms.length || out.bonds.length ? out : undefined;
}

const SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));
const SIDE_WAY: Record<LabelSide, MarkAt> = { left: { x: -1, y: 0 }, right: { x: 1, y: 0 }, above: { x: 0, y: 1 }, below: { x: 0, y: -1 } };

/**
 * The side a label set by hand runs to once its structure is turned or turned over by `f` (a mark's place from its atom, so turned):
 * the side nearest the way it ran, carried through `f` - an OH set right, turned over left to right, runs left (HO); turned a
 * quarter clockwise, its H below. Of the sides the label takes - an element's (its H) any of the four, a group's left or right -
 * and, its bonds' ways as turned given (`ways`), those clear of them (lib/chem/layout2d `labelSidesFree`), so that a turn never
 * leaves it on a bond. Where two are as near - a turn of exactly 45 degrees, a group's label a quarter turned - the side it had.
 * None where no side it takes is clear.
 */
export function sideTurned(side: LabelSide, element: boolean, f: (p: MarkAt) => MarkAt, ways: readonly MarkAt[] = []): LabelSide | undefined {
  const w = f(SIDE_WAY[side]);
  const clear = Math.cos((LABEL_SIDE_CLEAR_DEG * Math.PI) / 180) - 1e-9;
  const sides = (element ? LABEL_SIDES : LABEL_SIDES.slice(0, 2)).filter((s) => ways.every((v) => v.x * SIDE_WAY[s].x + v.y * SIDE_WAY[s].y < clear));
  if (!sides.length) return undefined;
  const by = sides.map((s) => ({ s, dot: SIDE_WAY[s].x * w.x + SIDE_WAY[s].y * w.y })).sort((p, q) => q.dot - p.dot);
  // (the nearest; among as near, the side it had)
  return by.some((b) => b.s === side && by[0].dot - b.dot < 1e-6) ? side : by[0].s;
}

/** A mark's place from what it is of, turned by `angle` (radians, anticlockwise). */
export const turnedBy = (angle: number) => (p: MarkAt): MarkAt => ({
  x: p.x * Math.cos(angle) - p.y * Math.sin(angle),
  y: p.x * Math.sin(angle) + p.y * Math.cos(angle),
});

/** A drawing's turn snaps to steps of this many degrees, until a pause lets it go (FREE_MS, as a bond's angle does). */
export const TURN_STEP = 15;

/** How near the pointer's angle, in degrees, a turn standing one of the drawing's bonds upright or level must be to be taken. */
export const TURN_UPRIGHT_WINDOW = 5;

/**
 * The turn a drawing is given for the angle the pointer has gone round: to
 * the steps of `TURN_STEP`, or as it is once let go of them. The steps are
 * the drawing's own: those of the direction `from` (radians) it lies in now,
 * a bond's, so that a drawing laid out on Meno's 30-degree grid lands back on
 * it, and one a little off it lands on it at the first step. With no
 * direction to go by (`from` 0) they are the turn's own, from where it began.
 *
 * It stops too where a bond of the drawing stands upright or level: `upright`
 * holds the directions (radians) of its bonds, and a turn bringing one of
 * them to a multiple of 90 degrees within `TURN_UPRIGHT_WINDOW` of the
 * pointer's angle is taken before the step - a five-membered ring's side
 * upright, whose sides lie 72 degrees apart, off every step. Within the
 * window it is taken over a step a few degrees away, so that the two kinds
 * of stop never stand a few degrees apart. On the 30-degree grid every such
 * stop is a step already.
 */
export const turnSnapped = (angle: number, free: boolean, from = 0, upright: readonly number[] = []) => {
  if (free) return angle;
  const step = (TURN_STEP * Math.PI) / 180;
  const stepped = Math.round((from + angle) / step) * step - from;
  const quarter = Math.PI / 2;
  const window = (TURN_UPRIGHT_WINDOW * Math.PI) / 180;
  let best = stepped;
  let off = Infinity;
  for (const d of upright) {
    const t = Math.round((angle + d) / quarter) * quarter - d;
    const o = Math.abs(t - angle);
    if (o <= window && o < off) {
      best = t;
      off = o;
    }
  }
  // (a stop that is the step itself: the step, as it was)
  return Math.abs(best - stepped) < 1e-9 ? stepped : best;
};

/** What a drawing's turn stops at: the steps from the direction `from` of its first bond, and the directions of all its bonds, each brought upright or level (`turnSnapped`). */
export type TurnStops = { from: number; upright: readonly number[] };

/** The stops of a turn of the selected atoms: the steps from `turnReference`, and the directions of every bond lying wholly in them, taken modulo 90 degrees, each once. */
export function turnStops(model: { atoms: readonly { id: number; x: number; y: number }[]; bonds: readonly { a: number; b: number }[] }, selected: ReadonlySet<number>): TurnStops {
  const at = new Map(model.atoms.map((a) => [a.id, a] as const));
  const quarter = Math.PI / 2;
  const upright: number[] = [];
  for (const bond of model.bonds) {
    if (!selected.has(bond.a) || !selected.has(bond.b)) continue;
    const a = at.get(bond.a);
    const b = at.get(bond.b);
    if (!a || !b || (a.x === b.x && a.y === b.y)) continue;
    const d = Math.atan2(b.y - a.y, b.x - a.x);
    const r = ((d % quarter) + quarter) % quarter;
    if (!upright.some((u) => Math.abs(u - r) < 1e-9 || quarter - Math.abs(u - r) < 1e-9)) upright.push(r);
  }
  return { from: turnReference(model, selected), upright };
}

/** The direction, in radians, of the first bond lying wholly in the selected atoms: what a drawing's steps are measured from (0 where there is none). */
export function turnReference(model: { atoms: readonly { id: number; x: number; y: number }[]; bonds: readonly { a: number; b: number }[] }, selected: ReadonlySet<number>): number {
  const at = new Map(model.atoms.map((a) => [a.id, a] as const));
  for (const bond of model.bonds) {
    if (!selected.has(bond.a) || !selected.has(bond.b)) continue;
    const a = at.get(bond.a);
    const b = at.get(bond.b);
    if (a && b) return Math.atan2(b.y - a.y, b.x - a.x);
  }
  return 0;
}

/** Where the selected atoms go, the selection turned by `angle` (radians, anticlockwise) about `about`. */
export function turned(
  atoms: readonly { id: number; x: number; y: number }[],
  about: Pt,
  angle: number,
): { id: number; x: number; y: number }[] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return atoms.map((a) => {
    const dx = a.x - about.x;
    const dy = a.y - about.y;
    return { id: a.id, x: about.x + dx * c - dy * s, y: about.y + dx * s + dy * c };
  });
}

/** Arrows carried round `about` by `angle` with what they are among: each one's middle turned, and each pointing as far round - its corners, kept along it, going with it. */
export function turnedArrows(
  arrows: readonly { id: number; x: number; y: number; angle: number }[],
  about: Pt,
  angle: number,
): { id: number; x: number; y: number; angle: number }[] {
  return turned(arrows, about, angle).map((q, i) => ({ ...q, angle: arrows[i].angle + angle }));
}

/**
 * Arrows turned over with what they are among, about the line through
 * `mid` - upright (`vertical`: left for right) or level (`horizontal`: up
 * for down): each one's middle mirrored, pointing the mirrored way, and its
 * corners and branches on its other side.
 */
export function turnedOverArrows(
  arrows: readonly ({ id: number; x: number; y: number; angle: number } & Pick<ArrowForm, "corners" | "branches">)[],
  mid: Pt,
  axis: "vertical" | "horizontal",
): ({ id: number; x: number; y: number; angle: number } & Pick<ArrowForm, "corners" | "branches">)[] {
  return arrows.map((a) => ({
    id: a.id,
    x: axis === "vertical" ? 2 * mid.x - a.x : a.x,
    y: axis === "horizontal" ? 2 * mid.y - a.y : a.y,
    angle: axis === "vertical" ? Math.PI - a.angle : -a.angle,
    ...acrossBy(a, -1),
  }));
}

/** What a turn over changes of a bond: its wedge, the bonds it passes behind, and the side picked for a double bond's second line. */
export type TurnedBond = WedgeChange & Partial<TurnedMarks> & { doubleMode?: "left" | "right" };

/**
 * The selection turned over, left to right (about the upright line through
 * its middle) or top to bottom: what was in front of the page is now
 * behind it, so each wedge on it becomes hashes and each hashes a wedge, and
 * a depth changes sign - the same molecule, seen from its other side, not
 * its mirror image. The second line of a double bond on a side the chemist
 * picked stays beside the same groups. About `about`, where given: the middle of all that is
 * turned over with it.
 */
export function turnedOver(
  model: Model,
  atoms: ReadonlySet<number>,
  axis: "vertical" | "horizontal",
  about?: Pt,
): { atoms: { id: number; x: number; y: number; z?: number }[]; bonds: TurnedBond[] } {
  const mid = about ?? middleOf(model, atoms);
  if (!mid) return { atoms: [], bonds: [] };
  const moved = model.atoms
    .filter((a) => atoms.has(a.id))
    .map((a) => ({
      id: a.id,
      x: axis === "vertical" ? 2 * mid.x - a.x : a.x,
      y: axis === "horizontal" ? 2 * mid.y - a.y : a.y,
      ...(a.z != null ? { z: -a.z } : {}),
    }));
  // (each wedge on it that states a centre, stating the same centre with its group now on the other side: chem/drawing `wedgesExchanged`)
  const wedges = wedgesExchanged(model, new Set(model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id)));
  // (and where two of them cross, the one behind is in front now, as a depth would turn: chem/crossings)
  const exchanged = turnedOverCrossings(model, atoms);
  const byId = new Map<number, TurnedBond>(wedges.map((b) => [b.id, b]));
  for (const c of exchanged) byId.set(c.id, { ...byId.get(c.id), ...c });
  // (and the side picked for a double bond's second line, beside the same groups: chem/pickedSides)
  for (const c of pickedSidesTurnedOver(model, new Map(moved.map((a) => [a.id, a])))) byId.set(c.id, { ...byId.get(c.id), ...c });
  // (and the edge in front of a ring bound face-on, now the one that was behind: chem/facesDrawn)
  for (const c of frontEdgesOver(model, atoms)) byId.set(c.id, { ...byId.get(c.id), ...c });
  return { atoms: moved, bonds: [...byId.values()] };
}
