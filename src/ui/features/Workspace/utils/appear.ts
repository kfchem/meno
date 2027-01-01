/**
 * What is put on the page comes into view rather than appearing at once
 * (docs/LOOK.md, no abrupt changes): a structure in 2D grows from its
 * middle to its size, over the time and by the curve the drawing goes over to
 * a new shape with (theme/motion), as a molecule in 3D does where it is put
 * (components/Molecule3DView). Every way of putting a structure down - a
 * file dropped or opened, a SMILES or a name typed, a paste, a conversation's
 * drawing - marks the atoms it brought (`appearedNow`, from the store's one
 * call), and the drawing (components/DrawnLayout) draws each structure whose
 * atoms are all so marked at the size `grownIn` gives it, till its time is up.
 * Worked out here; drawn by the caller.
 */
import type { Ref } from "../../../../lib/chem/reference";
import type { Relation } from "../../../../lib/chem/relation";
import type { Arrow, Caption, Plus } from "../store/types";
import type { BracketsGone } from "./bracketsOnWay";
import { DURATION, easeOut } from "../../../theme/motion";

/** How long a structure takes to come into view, in ms: as long as the drawing takes to go to a new shape. */
export const APPEAR_MS = DURATION.move * 1000;

/** How large a structure is as it first shows: a share of its size. Never nothing - nothing has no letters, no line. */
export const APPEAR_FROM = 0.05;

/**
 * The most atoms a put-down brings into view growing: a larger one would be laid out afresh at each frame of it, which a drawing never
 * waits for. It comes in at its size instead, by its strength alone (`fadedOf`): on the same clock, as strong at each moment as one that grows.
 */
export const APPEAR_MOST = 400;

/** The most atoms a put-down brings into view at all: the strength of a larger one, written anew at each frame, would hold the frame up. It is there at once. */
export const FADE_MOST = 4000;

/**
 * How long a put-down's mark, or a structure that has left, is kept, in ms by the page's own time: past the longest a structure is held for
 * its letters (`HELD_MOST_MS`) and its way in after that, however slow the frames are. The drawing counts the way by the frames it draws
 * (`appearedOnClock`, `leftOnClock`); let go sooner, by the time alone, one halfway in over slow frames would be at its size at once, and
 * one halfway out gone, at the next put-down.
 */
export const MARK_KEPT_MS = 10000;

/** The atoms that came into view lately, by id: when each did, in ms (`performance.now()`). */
export type Appeared = Readonly<Record<number, number>>;

/** `was` less the marks kept long enough (`MARK_KEPT_MS`), to be added to. */
function marksKept(was: Appeared, now: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (const id in was) if (now - was[id] < MARK_KEPT_MS) out[id] = was[id];
  return out;
}

/**
 * `was` with the atoms numbered `start` to `start + count - 1` come in at
 * `now`, those marked long ago dropped. A put-down of more than
 * `FADE_MOST` atoms comes in at once: none marked.
 */
export function appearedNow(was: Appeared, start: number, count: number, now: number): Appeared {
  const out = marksKept(was, now);
  if (count > FADE_MOST) return out;
  for (let k = 0; k < count; k++) out[start + k] = now;
  return out;
}

/** How large a structure is, 0 to 1 of its size, that came into view at `born`, at `now`: eased out as the drawing's own moves are, one in view for good at 1. */
export function appearLevel(born: number, now: number): number {
  const u = (now - born) / APPEAR_MS;
  if (u >= 1) return 1;
  return APPEAR_FROM + (1 - APPEAR_FROM) * easeOut(u);
}

/** How far into its way in a structure is at `level` of its size, in ms: `appearLevel` the other way round - for one that turns back as it leaves. */
export function appearTime(level: number): number {
  const left = Math.min(1, Math.max(0, 1 - (level - APPEAR_FROM) / (1 - APPEAR_FROM)));
  return (1 - Math.cbrt(left)) * APPEAR_MS;
}

/** Whether any atom of `appeared` is still coming into view at `now`. */
export function stillAppearing(appeared: Appeared, now: number): boolean {
  for (const id in appeared) if (now - appeared[id] < APPEAR_MS) return true;
  return false;
}

/** How many of the edits going on now bring structures into view (`comingIntoView`). */
let bringing = 0;

/**
 * `edit` run as one that brings structures onto the page by itself - a step's results, a PDF's compounds, a set opened - rather than by a
 * hand that draws or carries them: each structure it brings comes into view, and each it takes away leaves, in the same render as the edit
 * (the store reads `bringingNow` as it takes the document over). A structure that comes back where it stood, as it was, is left as it is.
 */
export function comingIntoView<T>(edit: () => T): T {
  bringing++;
  try {
    return edit();
  } finally {
    bringing--;
  }
}

/** Whether the edit going on now brings structures into view (`comingIntoView`). */
export function bringingNow(): boolean {
  return bringing > 0;
}

type Placed = { id: number; x: number; y: number; magnified?: number };

/** A bond as it joins atoms to one structure: its two, and those a bond to a ring or chain as a whole binds (chem/eta `endpoints`). */
type Joins = { a: number; b: number; endpoints?: readonly number[] };

/** The atoms each atom is joined to, those of a ligand bound to a metal through its ring or chain - on no bond to it of their own - with it: ferrocene is one structure. */
function joinedTo(bonds: readonly Joins[]): Map<number, number[]> {
  const next = new Map<number, number[]>();
  const join = (a: number, b: number) => {
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (next.get(b) ?? next.set(b, []).get(b)!).push(a);
  };
  for (const b of bonds) {
    join(b.a, b.b);
    for (const e of b.endpoints ?? []) join(b.a, e);
  }
  return next;
}

const NONE: ReadonlySet<number> = new Set();

/** The atoms of the put-downs in `appeared` too large to grow (`APPEAR_MOST`), which come in at their size by their strength alone. */
export function fadedOf(appeared: Appeared): ReadonlySet<number> {
  const count = new Map<number, number>();
  for (const id in appeared) count.set(appeared[id], (count.get(appeared[id]) ?? 0) + 1);
  if (![...count.values()].some((n) => n > APPEAR_MOST)) return NONE;
  const out = new Set<number>();
  for (const id in appeared) if (count.get(appeared[id])! > APPEAR_MOST) out.add(Number(id));
  return out;
}

/** The structures of `left` too many to shrink, taken off in one step (`LEAVE_MOST`): they leave at their size, by their strength alone. */
export function fadedLeft<L extends Left<{ id: number }, unknown>>(left: readonly L[]): ReadonlySet<L> {
  const count = new Map<number, number>();
  for (const l of left) count.set(l.at, (count.get(l.at) ?? 0) + l.atoms.length);
  return new Set(left.filter((l) => count.get(l.at)! > LEAVE_MOST));
}

/** What comes in, or leaves, by its strength alone: which atoms, and one of them as it is drawn meanwhile - at its size, laid out apart from what is near it (lib/chem/layout2d `apart`). */
export type Faded<A> = { ids: ReadonlySet<number>; apart: (a: A) => A };

/**
 * `atoms` as they are drawn at `now`: each structure (the atoms its bonds
 * join) all of whose atoms are in `appeared` - and none of them in `held`,
 * what the pointer has hold of - at its share of its size (`appearLevel`),
 * about the middle of its atoms: each atom that share of the way from there,
 * and as small to the letter and the line (`magnified`, as a structure shown
 * smaller is: docs/WORKSPACE.md, *Magnified display*). One of `faded` is at
 * its size, laid out apart. Null where none is on its way in; a structure
 * that is not wholly new, a bond drawn out of one or one in view already
 * joined to it, stays as it is. `levels` is told each atom's share.
 */
export function grownIn<A extends Placed>(
  atoms: readonly A[],
  bonds: readonly Joins[],
  appeared: Appeared,
  now: number,
  held: ReadonlySet<number> = NONE,
  faded?: Faded<A>,
  levels?: Map<number, number>,
): A[] | null {
  if (!stillAppearing(appeared, now)) return null;
  const at = new Map<number, number>();
  atoms.forEach((a, i) => at.set(a.id, i));
  const next = joinedTo(bonds);
  const done = new Set<number>();
  let out: A[] | null = null;
  for (const a0 of atoms) {
    if (done.has(a0.id) || appeared[a0.id] == null) continue;
    // (the structure it is in, its every atom marked)
    const part: number[] = [];
    const stack = [a0.id];
    done.add(a0.id);
    let whole = true;
    while (stack.length) {
      const id = stack.pop()!;
      part.push(id);
      if (appeared[id] == null || now - appeared[id] >= APPEAR_MS || held.has(id)) whole = false;
      for (const n of next.get(id) ?? []) {
        if (done.has(n) || !at.has(n)) continue;
        done.add(n);
        stack.push(n);
      }
    }
    if (!whole) continue;
    const born = Math.max(...part.map((id) => appeared[id]));
    const k = appearLevel(born, now);
    if (k >= 1) continue;
    out ??= atoms.slice();
    const own = part.map((id) => atoms[at.get(id)!]);
    const shown = faded && part.every((id) => faded.ids.has(id)) ? own.map(faded.apart) : scaledAbout(own, k);
    part.forEach((id, j) => {
      out![at.get(id)!] = shown[j];
      levels?.set(id, k);
    });
  }
  return out;
}

/**
 * `part` - the atoms of one structure - at `k` of its size, about the middle of its atoms: each atom that share of the way from
 * there, and as small to the letter and the line (`magnified`, as a structure shown smaller is: docs/WORKSPACE.md, *Magnified
 * display*). One way of showing a structure part-size, for one coming into view (`grownIn`) and one leaving (`shrunkOut`).
 */
export function scaledAbout<A extends Placed>(part: readonly A[], k: number): A[] {
  let mx = 0;
  let my = 0;
  for (const a of part) {
    mx += a.x;
    my += a.y;
  }
  mx /= part.length;
  my /= part.length;
  return part.map((a) => ({ ...a, x: mx + (a.x - mx) * k, y: my + (a.y - my) * k, magnified: (a.magnified ?? 1) * k }));
}

/**
 * How strong a structure at `k` of its size is drawn, 0 to 1: the square root of its size - every part of it alike, its bonds,
 * wedges, hashes and the caps where they meet, its letters and the marks of its labels, the shade of its selection (`strengthOf`).
 * It comes in from faint to whole as it grows (about a fifth at the first frame, `APPEAR_FROM`: seen from it), and goes out by the
 * mirror of that as it shrinks, since it is told the size and nothing else.
 */
export function strengthAt(k: number): number {
  return Math.sqrt(Math.min(1, Math.max(0, k)));
}

/** How strong a structure is drawn as it first shows: what stands by it and is there from then on comes in with it (components/SelectionShade2D, besideDrawing). */
export const FIRST_STRENGTH = strengthAt(APPEAR_FROM);

/**
 * How strong the atom `id`'s structure is drawn, and everything of it: whole at its size; at `growing`'s size for it - as
 * DrawnLayout gives it, for one coming into view or leaving - `strengthAt` that; naught while it is `held`, its clock not started
 * till its letters are drawn (`appearedOnClock`). The one rule every part of a structure is drawn by.
 */
export function strengthOf(id: number, growing?: ReadonlyMap<number, number>, held?: ReadonlySet<number>): number {
  if (held?.has(id)) return 0;
  const k = growing?.get(id);
  return k == null ? 1 : strengthAt(k);
}

/**
 * The longest a structure put down is held for its letters (`appearedOnClock`'s `held`), in ms from when it was put down: a last
 * resort, not a wait. Its letters are set off the page's thread, a frame or two behind, and they always come - in its typeface,
 * or in the default one where that cannot be read - however long the first are in coming at a start; it is held, the whole of
 * it, till they are, never shown without them. Only a text library that has stopped answering leaves a structure waiting this
 * long, and then it comes in without them rather than not at all.
 */
export const HELD_MOST_MS = 3000;

// --- going: a structure taken off the page leaves as it came, in reverse --------------------------------------------------------

/**
 * A structure taken off the page - deleted, cut, taken back by an undo, removed by a conversation - leaves eased, as one put
 * down comes: the document is changed at once (the structure is not in the model, not under the pointer, not in the file), and
 * only a copy of it, kept here, is drawn on, shrinking to its own middle over the same time (`LEAVE_MS`) by the mirror of the
 * curve it grew by (`leaveLevel`: eased in, as a thing going speeds away). Its bonds, letters, marks, wedges and the shade of its
 * selection shrink together, and fade together (`strengthOf`). The store
 * keeps what has left (`leftNow`, from the one place the document is mirrored into the store); the drawing
 * (components/DrawnLayout) draws each at the size `shrunkOut` gives it, till its time is up.
 */

/** How long a structure takes to leave, in ms: as long as it takes to come. */
export const LEAVE_MS = APPEAR_MS;

/** How large a structure is as it last shows, a share of its size: as small as it first shows coming in. */
export const LEAVE_TO = APPEAR_FROM;

/** The most atoms that leave shrinking at one step: a larger deletion leaves at its size, by its strength alone, as a larger put-down comes (`FADE_MOST` at most, more at once). */
export const LEAVE_MOST = APPEAR_MOST;

/**
 * A structure that has left the page: its atoms and bonds as they were, when it went (`performance.now()`), and how large it showed then
 * (below 1 where it was still coming into view), what of it was selected - and its rings' circles and fills, by the rings' keys, where the
 * step that took it took those from the document too (`ringsLeft`), the arrows and orbitals on it (`relationsLeft`), the reaction arrows and "+" signs that went in the same step (`arrowsLeft`, `plusesLeft`), the brackets that were round it (bracketsOnWay `bracketsLeft`), and the words that belong to it or to those, or to nothing (`captionsLeft`): they leave with it.
 */
export type Left<A extends { id: number }, B> = {
  atoms: readonly A[];
  bonds: readonly B[];
  at: number;
  from: number;
  selected?: { atoms: readonly number[]; bonds: readonly number[] };
  circles?: readonly string[];
  fills?: Readonly<Record<string, string>>;
  relations?: readonly Relation[];
  arrows?: readonly Arrow[];
  pluses?: readonly Plus[];
  brackets?: readonly BracketsGone[];
  captions?: readonly Caption[];
};

/** How large a structure that left at `left` is, `from` to `LEAVE_TO` of its size, at `now`: the time-reverse of `appearLevel`, so eased in; 0 once its time is up. */
export function leaveLevel(left: number, now: number, from = 1): number {
  const u = (now - left) / LEAVE_MS;
  if (u >= 1) return 0;
  return from * (LEAVE_TO + (1 - LEAVE_TO) * easeOut(1 - Math.max(0, u)));
}

/** Whether any structure of `left` is still leaving at `now`. */
export function stillLeaving(left: readonly Left<{ id: number }, unknown>[], now: number): boolean {
  return left.some((l) => now - l.at < LEAVE_MS);
}

/** The structures (the atoms its bonds join) of a drawing, as lists of atom ids. */
function structuresOf(atoms: readonly { id: number }[], bonds: readonly Joins[]): number[][] {
  const next = joinedTo(bonds);
  const done = new Set<number>();
  const out: number[][] = [];
  for (const a of atoms) {
    if (done.has(a.id)) continue;
    const part: number[] = [];
    const stack = [a.id];
    done.add(a.id);
    while (stack.length) {
      const id = stack.pop()!;
      part.push(id);
      for (const n of next.get(id) ?? []) {
        if (done.has(n)) continue;
        done.add(n);
        stack.push(n);
      }
    }
    out.push(part);
  }
  return out;
}

type Graph<A extends { id: number }, B> = { atoms: readonly A[]; bonds: readonly (B & Joins & { id: number })[] };

/** Whether two drawings are of the same atoms, in the same order. */
const sameAtoms = (a: readonly { id: number }[], b: readonly { id: number }[]): boolean => a.length === b.length && a.every((x, i) => x.id === b[i].id);

/** Where the atoms of a structure stand, and what each is: two of the same are one structure put back where it was, whatever its numbers. */
function standing(part: readonly number[], at: ReadonlyMap<number, { id: number }>): string {
  return part
    .map((id) => {
      const a = at.get(id) as { x?: number; y?: number; el?: string };
      return `${a.el ?? ""}:${(a.x ?? 0).toFixed(2)}:${(a.y ?? 0).toFixed(2)}`;
    })
    .sort()
    .join(" ");
}

/** The structures of `of` none of whose atoms are in `other` - less those that stand in `other` as they stood here, given other numbers. */
function onlyIn(of: Graph<{ id: number }, unknown>, other: Graph<{ id: number }, unknown>): number[][] {
  const there = new Set(other.atoms.map((a) => a.id));
  const own = structuresOf(of.atoms, of.bonds).filter((part) => !part.some((id) => there.has(id)));
  if (!own.length) return own;
  const here = new Set(of.atoms.map((a) => a.id));
  const others = structuresOf(other.atoms, other.bonds).filter((part) => !part.some((id) => here.has(id)));
  if (!others.length) return own;
  const otherAt = new Map(other.atoms.map((a) => [a.id, a]));
  const stand = new Set(others.map((part) => standing(part, otherAt)));
  const at = new Map(of.atoms.map((a) => [a.id, a]));
  return own.filter((part) => !stand.has(standing(part, at)));
}

/**
 * What has left the page, once the drawing went from `before` to `after` at `now`: `was`, less those kept long enough (`MARK_KEPT_MS`)
 * or whose atoms are back (an undo of what took them, then a redo), and every structure of `before` none of whose atoms is in `after`.
 * Where the step put something on the page too - an atom of `after` was not in `before` - only if it is an undo, a redo or an edit that
 * brings structures by itself (`through`: `comingIntoView`), and none of one that stands there still under other numbers: by a hand's
 * edit, a structure given another shape or made over is not one that left. Never more than `FADE_MOST` atoms; a larger deletion goes at
 * once. `was` itself where nothing changes. `appeared` - what was put down lately (`appearedNow`) - tells how far a structure still
 * coming in had come. `selected` is what was selected of it.
 */
export function leftNow<A extends { id: number }, B>(
  was: readonly Left<A, B>[],
  before: Graph<A, B>,
  after: Graph<A, B>,
  now: number,
  appeared: Appeared = {},
  selected?: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> },
  through = false,
): readonly Left<A, B>[] {
  const back = was.length ? new Set(after.atoms.map((a) => a.id)) : NONE;
  const kept = was.filter((l) => now - l.at < MARK_KEPT_MS && !l.atoms.some((a) => back.has(a.id)));
  const out = kept.length === was.length ? was : kept;
  // (cheap, and by far the most steps - a drag, a label: nothing is fewer)
  if (through ? sameAtoms(before.atoms, after.atoms) : after.atoms.length >= before.atoms.length) return out;
  if (!through) {
    const there = new Set(before.atoms.map((a) => a.id));
    if (after.atoms.some((a) => !there.has(a.id))) return out;
  }
  const gone = onlyIn(before, after);
  if (!gone.length || gone.reduce((n, part) => n + part.length, 0) > FADE_MOST) return out;
  const at = new Map(before.atoms.map((a) => [a.id, a]));
  // (the bonds of each structure, by its atoms)
  const partOf = new Map<number, number>();
  gone.forEach((part, k) => part.forEach((id) => partOf.set(id, k)));
  const bonds: (B & { id: number; a: number; b: number })[][] = gone.map(() => []);
  for (const b of before.bonds) {
    const k = partOf.get(b.a);
    if (k != null) bonds[k].push(b);
  }
  return [
    ...out,
    ...gone.map((part, k) => {
      const born = part.every((id) => appeared[id] != null) ? Math.max(...part.map((id) => appeared[id])) : null;
      return {
        atoms: part.map((id) => at.get(id)!),
        bonds: bonds[k],
        at: now,
        from: born != null ? appearLevel(born, now) : 1,
        ...(selected ? { selected: { atoms: part.filter((id) => selected.atoms.has(id)), bonds: bonds[k].filter((b) => selected.bonds.has(b.id)).map((b) => b.id) } } : {}),
      };
    }),
  ];
}

/** The rings of a document drawn with a circle, and those filled, by the rings' keys: their atoms' ids joined by hyphens. */
type Rings = { circles: Readonly<Record<string, boolean>>; fills: Readonly<Record<string, string>> };

/**
 * `left` with each structure not in `was` told the circles and fills of its rings that `before` had and `after` has not: the undo of a
 * put-down takes them from the document with it, and they leave with the structure, not a step ahead of it.
 */
export function ringsLeft<A extends { id: number }, B>(left: readonly Left<A, B>[], was: readonly Left<A, B>[], before: Rings, after: Rings): readonly Left<A, B>[] {
  if (left === was) return left;
  const had = new Set(was);
  const circles = Object.keys(before.circles).filter((k) => before.circles[k] && !after.circles[k]);
  const fills = Object.keys(before.fills).filter((k) => after.fills[k] == null);
  if (!circles.length && !fills.length) return left;
  return left.map((l) => {
    if (had.has(l)) return l;
    const ids = new Set(l.atoms.map((a) => a.id));
    const own = (keys: readonly string[]) => keys.filter((k) => k.split("-").every((id) => ids.has(Number(id))));
    const c = own(circles);
    const f = own(fills);
    return c.length || f.length ? { ...l, ...(c.length ? { circles: c } : {}), ...(f.length ? { fills: Object.fromEntries(f.map((k) => [k, before.fills[k]])) } : {}) } : l;
  });
}

/** The atoms of the ends of an arrow between atoms, an electron-pushing arrow or an orbital: its atoms, its bonds' two, and the two of a gap; none for an orbital free on the page. */
export function endAtomsOf(r: Pick<Relation, "ends">, bonds: ReadonlyMap<number, { a: number; b: number }>): number[] {
  return r.ends.flatMap((e: Ref) => {
    if ("atom" in e) return [e.atom];
    if ("gap" in e) return [...e.gap];
    const b = "bond" in e ? bonds.get(e.bond) : undefined;
    return b ? [b.a, b.b] : [];
  });
}

/**
 * `left` with each structure not in `was` told the arrows and orbitals on it that `before` had and `after` has not: the document lets
 * go of them with their atoms, and they leave with the structure. One between two structures that leave together goes with the first.
 * `bonds`: those of the page they were on, by id.
 */
export function relationsLeft<A extends { id: number }, B>(
  left: readonly Left<A, B>[],
  was: readonly Left<A, B>[],
  before: readonly Relation[],
  after: readonly Relation[],
  bonds: () => ReadonlyMap<number, { a: number; b: number }>,
): readonly Left<A, B>[] {
  if (left === was || before === after || !before.length) return left;
  const there = new Set(after.map((r) => r.id));
  const gone = before.filter((r) => !there.has(r.id));
  if (!gone.length) return left;
  const had = new Set(was);
  const by = bonds();
  const ends = new Map(gone.map((r) => [r, endAtomsOf(r, by)]));
  const taken = new Set<Relation>();
  return left.map((l) => {
    if (had.has(l)) return l;
    const ids = new Set(l.atoms.map((a) => a.id));
    const own = gone.filter((r) => !taken.has(r) && ends.get(r)!.some((id) => ids.has(id)));
    for (const r of own) taken.add(r);
    return own.length ? { ...l, relations: own } : l;
  });
}

/**
 * How what leaves with a structure at `k` of its size is drawn, about its own `middle`: its size, where its group then lies, and its
 * strength - and with one too large to be laid out at each size (`faded`: `LEAVE_MOST`), at its own size as that is, by its strength alone.
 */
export function shrunkAbout(middle: { x: number; y: number }, k: number, faded: boolean): { size: number; at: { x: number; y: number }; strength: number } {
  const size = faded ? 1 : k;
  return { size, at: { x: middle.x * (1 - size), y: middle.y * (1 - size) }, strength: strengthAt(k) };
}

/**
 * `left` with the reaction arrows that went in the step that took its structures - those of `before` not in `after`: the arrow of a step
 * put in, undone (utils/stepPutIn) - each with the one of them it stood nearest: gone from view as it goes, not a frame before it.
 */
export function arrowsLeft<A extends Placed & { id: number }, B>(left: readonly Left<A, B>[], was: readonly Left<A, B>[], before: readonly Arrow[], after: readonly Arrow[]): readonly Left<A, B>[] {
  if (left === was || before === after) return left;
  const by = goneBy(freshOf(left, was), goneOf(before, after));
  return by.size ? left.map((l) => (by.has(l) ? { ...l, arrows: by.get(l) } : l)) : left;
}

/** `left` with the "+" signs that went in the step that took its structures, each with the one nearest it, as an arrow is (`arrowsLeft`). */
export function plusesLeft<A extends Placed & { id: number }, B>(left: readonly Left<A, B>[], was: readonly Left<A, B>[], before: readonly Plus[], after: readonly Plus[]): readonly Left<A, B>[] {
  if (left === was || before === after) return left;
  const by = goneBy(freshOf(left, was), goneOf(before, after));
  return by.size ? left.map((l) => (by.has(l) ? { ...l, pluses: by.get(l) } : l)) : left;
}

/** The structures of `left` that this step took: those not in `was`. */
function freshOf<L>(left: readonly L[], was: readonly L[]): readonly L[] {
  const had = new Set(was);
  return left.filter((l) => !had.has(l));
}

/** What is in `before` and no more in `after`, by id. */
function goneOf<T extends { id: number }>(before: readonly T[], after: readonly T[]): readonly T[] {
  const there = new Set(after.map((x) => x.id));
  return before.filter((x) => !there.has(x.id));
}

/** Each thing of `gone` with the structure of `fresh` nearest it, by its nearest atom. */
function goneBy<L extends { atoms: readonly Placed[] }, T extends Placed>(fresh: readonly L[], gone: readonly T[]): Map<L, T[]> {
  const by = new Map<L, T[]>();
  if (!fresh.length) return by;
  const far = (l: L, x: T) => l.atoms.reduce((n, p) => Math.min(n, Math.hypot(p.x - x.x, p.y - x.y)), Infinity);
  for (const x of gone) {
    const l = fresh.reduce((n, o) => (far(o, x) < far(n, x) ? o : n));
    by.set(l, [...(by.get(l) ?? []), x]);
  }
  return by;
}

/**
 * `left` with the words that went in the step that took its structures and belong to one of them - its name, its number - or stood over
 * an arrow that goes with it (`arrowsLeft`), and with those that belong to nothing, each with the structure nearest it: gone from view
 * as it goes, not a frame before it.
 */
export function captionsLeft<A extends Placed & { id: number }, B>(left: readonly Left<A, B>[], was: readonly Left<A, B>[], before: readonly Caption[], after: readonly Caption[]): readonly Left<A, B>[] {
  if (left === was || before === after) return left;
  const all = goneOf(before, after);
  if (!all.length) return left;
  const gone = all.filter((c) => c.arrow != null || (c.of && "atom" in c.of));
  const fresh = new Set(freshOf(left, was));
  const free = goneBy([...fresh], all.filter((c) => c.arrow == null && !c.of && !c.branch));
  return left.map((l) => {
    if (!fresh.has(l)) return l;
    const atoms = new Set(l.atoms.map((a) => a.id));
    const arrows = new Set(l.arrows?.map((a) => a.id));
    const own = [...gone.filter((c) => (c.arrow != null ? arrows.has(c.arrow) : c.of && "atom" in c.of && atoms.has(c.of.atom))), ...(free.get(l) ?? [])];
    return own.length ? { ...l, captions: own } : l;
  });
}

/**
 * What came onto the page in one step with a structure - a reaction's arrows, "+" signs and words, a structure's name, the arrows and orbitals on it - by the key it is
 * drawn under (`arrow:3`, as presenting/AwayGroup has it): an atom of that structure, whose way into view it goes (`Appeared`).
 */
export type Brought = ReadonlyMap<string, number>;
export const NONE_BROUGHT: Brought = new Map();
type BroughtPage = {
  model: { atoms: readonly (Placed & { id: number })[]; bonds: readonly { id: number; a: number; b: number }[] };
  arrows: readonly Arrow[];
  pluses: readonly Plus[];
  captions: readonly Caption[];
  relations: readonly Relation[];
  shapes: readonly { id: number }[];
};
/** The things of a page by the key each is `Brought` under. */
const BROUGHT_KINDS = [["arrow", (p: BroughtPage) => p.arrows], ["plus", (p: BroughtPage) => p.pluses], ["caption", (p: BroughtPage) => p.captions], ["relation", (p: BroughtPage) => p.relations], ["shape", (p: BroughtPage) => p.shapes]] as const;

/**
 * `was` once the page went from `before` to `after`: less what came with an atom that is gone or is gone itself - back, it comes by itself -,
 * and with each arrow, "+" and words that came as new atoms did - words by the structure or the arrow they belong to, an arrow between atoms
 * or an orbital by the first new atom it is on, the rest by the nearest of those atoms. Not an arrow like
 * one that moved in the step: that comes out of it (utils/thingWays), and the words over it by themselves. Whether they come into view
 * at all is the structure's to say: with one that is there at once, so are they.
 */
export function broughtWith(was: Brought, before: BroughtPage, after: BroughtPage): Brought {
  const noneNew = before.model.atoms === after.model.atoms;
  if (noneNew && (!was.size || BROUGHT_KINDS.every(([, of]) => of(before) === of(after)))) return was;
  const on = was.size ? new Set(BROUGHT_KINDS.flatMap(([kind, of]) => of(after).map((x) => `${kind}:${x.id}`))) : null;
  if (noneNew) return [...was.keys()].every((key) => on!.has(key)) ? was : new Map([...was].filter(([key]) => on!.has(key)));
  const had = new Set(before.model.atoms.map((a) => a.id));
  const fresh = after.model.atoms.filter((a) => !had.has(a.id));
  const there = was.size ? new Set(after.model.atoms.map((a) => a.id)) : NONE;
  const kept = [...was].filter(([key, atom]) => there.has(atom) && on!.has(key));
  const newOf = <T extends { id: number }>(a: readonly T[], b: readonly T[]) => {
    if (!fresh.length || a === b) return [];
    const ids = new Set(a.map((x) => x.id));
    return b.filter((x) => !ids.has(x.id));
  };
  const near = (p: { x: number; y: number }) => fresh.reduce((n, a) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(n.x - p.x, n.y - p.y) ? a : n)).id;
  const came = new Map<string, number>();
  const wereAt = new Map(before.arrows.map((a) => [a.id, a]));
  const moved = after.arrows.filter((a) => wereAt.has(a.id) && (wereAt.get(a.id)!.x !== a.x || wereAt.get(a.id)!.y !== a.y));
  const newArrows = newOf(before.arrows, after.arrows);
  for (const a of newArrows) if (!moved.some((b) => Math.abs(b.angle - a.angle) < 1e-9 && Math.abs(b.length - a.length) < 1e-6)) came.set(`arrow:${a.id}`, near(a));
  for (const p of newOf(before.pluses, after.pluses)) came.set(`plus:${p.id}`, near(p));
  const freshIds = new Set(fresh.map((a) => a.id));
  for (const c of newOf(before.captions, after.captions)) {
    const atom = c.arrow != null ? came.get(`arrow:${c.arrow}`) : c.of ? ("atom" in c.of && freshIds.has(c.of.atom) ? c.of.atom : undefined) : c.branch ? undefined : near(c);
    if (atom != null) came.set(`caption:${c.id}`, atom);
  }
  const newRelations = newOf(before.relations, after.relations);
  if (newRelations.length) {
    const bonds = new Map(after.model.bonds.map((b) => [b.id, b]));
    for (const r of newRelations) {
      const atom = endAtomsOf(r, bonds).find((id) => freshIds.has(id));
      if (atom != null) came.set(`relation:${r.id}`, atom);
    }
  }
  return !came.size && kept.length === was.size ? was : new Map([...kept, ...came]);
}

/**
 * Each structure of `left` still leaving at `now`, at its size then (`leaveLevel`), about the middle of its atoms: the atoms `place`
 * gives (as the drawing takes them), each that share of the way from there, and as small to the letter and the line - one of `faded`
 * at its size, laid out apart; the same list of them - null - where none is. `levels`: the share of each atom, by id.
 */
export function shrunkOut<A extends { id: number }, B, P extends Placed>(
  left: readonly Left<A, B>[],
  now: number,
  place: (a: A) => P,
  faded?: Faded<P>,
): { atoms: P[]; bonds: B[]; levels: Map<number, number> } | null {
  const atoms: P[] = [];
  const bonds: B[] = [];
  const levels = new Map<number, number>();
  for (const l of left) {
    const k = leaveLevel(l.at, now, l.from);
    if (k <= 0) continue;
    const own = l.atoms.map(place);
    const scaled = faded && own.every((a) => faded.ids.has(a.id)) ? own.map(faded.apart) : scaledAbout(own, k);
    for (const a of scaled) levels.set(a.id, k);
    atoms.push(...scaled);
    bonds.push(...l.bonds);
  }
  return atoms.length ? { atoms, bonds, levels } : null;
}

/**
 * `was` with each structure an undo or a redo brought back, or an edit brought by itself (`comingIntoView`), marked as coming into view at
 * `now`, as a put-down marks its own (`appearedNow`): every structure of `after` none of whose atoms was in `before` - but one that stood
 * there under other numbers, a step's result worked out again the same - where they are no more than `FADE_MOST` atoms. `was` itself
 * where none comes. Partly new structures - a bond or an atom drawn on one - are not marked.
 */
export function returnedNow(was: Appeared, before: Graph<{ id: number }, unknown>, after: Graph<{ id: number }, unknown>, now: number): Appeared {
  if (sameAtoms(before.atoms, after.atoms)) return was;
  const ids = onlyIn(after, before).flat();
  if (!ids.length || ids.length > FADE_MOST) return was;
  const out = marksKept(was, now);
  for (const id of ids) out[id] = now;
  return out;
}

// --- counted by the frames drawn ------------------------------------------------------------------------------------------------

/**
 * The drawing counts a structure's way in, or out, by the frames it draws of it (components/DrawnLayout, a `frameClock`: each frame
 * a sixtieth of a second on at most), from the first frame that draws it - not from when the store marked it (`appearedNow`,
 * `leftNow`, by `performance.now()`). The frames before that one - the paste read, the new drawing laid out, its first frame made -
 * take none of its time, and a frame slow to come takes it no further than one on time would: its first frame shows it at its
 * first size, each frame after a step on, and none is skipped.
 */

/**
 * `appeared` as the drawing's clock has it: each put-down (the time its atoms were marked at) from the clock's time `clock` the
 * drawing first saw it at, kept in `seen` (put-down time to clock time) - one whose time was up by `made`, when the drawing itself was
 * made (`performance.now()`: a page shown again), as come already. However long the drawing takes to see one put down since, it is seen
 * all the way in. Those first seen now, by their put-down times, are told by `fresh`.
 *
 * One `held` - by its put-down time: its letters asked for and not drawn yet (components/drawnLayoutContext `LettersWaiting`) - has
 * not started: its clock is where the clock is now, as long as it is held, and once more as it is let go (`holding`, those held when
 * last asked, kept by the caller), which counts as first seen (`fresh`): the first frame that draws its letters draws it at its
 * first size, the whole structure from there on its one clock. One whose way in is done is not held again - its letters set anew
 * as the view zooms or the typeface changes are drawn as they come, the structure kept in view. Those held now are told by `held`.
 *
 * One that was still leaving as it came back - a deletion undone at once - goes on from the size it was last drawn at (`shownAt`), as
 * does one drawn faint till it came back, held or not (components/DrawnLayout `fromFaint`).
 *
 * `made` Infinity: the page is not seen yet (components/pageSeen). All of them have come, one on its way or held too.
 */
export function appearedOnClock(
  appeared: Appeared,
  seen: Map<number, number>,
  clock: number,
  made: number,
  held?: ReadonlySet<number>,
  holding?: Set<number>,
  shownAt?: (id: number) => number | undefined,
): { appeared: Appeared; fresh: readonly number[]; held: ReadonlySet<number> } {
  const out: Record<number, number> = {};
  const live = new Set<number>();
  const heldNow = new Set<number>();
  const fresh: number[] = [];
  for (const id in appeared) {
    const t = appeared[id];
    live.add(t);
    let c = seen.get(t);
    const done = c != null && !holding?.has(t) && clock - c >= APPEAR_MS;
    if (made === Infinity) {
      if (c == null || !done) seen.set(t, (c = clock - APPEAR_MS));
      holding?.delete(t);
    } else if (!done && (held?.has(t) || holding?.has(t))) {
      // (not started while held; started now as it is let go, from the size it was seen at)
      c = clock - appearTime(shownAt?.(Number(id)) ?? APPEAR_FROM);
      seen.set(t, c);
      if (held?.has(t)) {
        holding?.add(t);
        heldNow.add(t);
      } else {
        holding?.delete(t);
        fresh.push(t);
      }
    } else if (c == null) {
      const late = made - t >= APPEAR_MS;
      c = clock - (late ? APPEAR_MS : appearTime(shownAt?.(Number(id)) ?? APPEAR_FROM));
      if (!late) fresh.push(t);
      seen.set(t, c);
    }
    out[id] = c;
  }
  for (const t of [...seen.keys()]) if (!live.has(t)) seen.delete(t);
  if (holding) for (const t of [...holding]) if (!live.has(t)) holding.delete(t);
  return { appeared: out, fresh, held: heldNow };
}

/**
 * `left` as the drawing's clock has it: each from the clock's time `clock` the drawing first saw it gone at, from the size it was
 * last drawn at (`shownAt`, by atom id: one coming into view still - where it is not drawn smaller, as the store has it), kept in
 * `seen` - one whose time was up by `made`, when the drawing was made, as gone already, and each on a page not seen yet (`made` Infinity). Those first seen now: `fresh`.
 */
export function leftOnClock<L extends Left<{ id: number }, unknown>>(left: readonly L[], seen: WeakMap<L, { at: number; from: number }>, clock: number, made: number, shownAt: (id: number) => number | undefined): { left: L[]; fresh: readonly L[] } {
  const fresh: L[] = [];
  const out = left.map((l) => {
    let c = seen.get(l);
    if (!c || made === Infinity) {
      const late = made - l.at >= LEAVE_MS;
      c = late ? { at: clock - LEAVE_MS, from: l.from } : { at: clock, from: shownAt(l.atoms[0].id) ?? l.from };
      if (!late) fresh.push(l);
      seen.set(l, c);
    }
    return { ...l, at: c.at, from: c.from };
  });
  return { left: out, fresh };
}
