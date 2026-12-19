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
import { DURATION, easeOut } from "../../../theme/motion";

/** How long a structure takes to come into view, in ms: as long as the drawing takes to go to a new shape. */
export const APPEAR_MS = DURATION.move * 1000;

/** How large a structure is as it first shows: a share of its size. Never nothing - nothing has no letters, no line. */
export const APPEAR_FROM = 0.05;

/** The most atoms a put-down brings into view this way: a larger one is laid out afresh at each frame of it, which a drawing never waits for. */
export const APPEAR_MOST = 400;

/** The atoms that came into view lately, by id: when each did, in ms (`performance.now()`). */
export type Appeared = Readonly<Record<number, number>>;

/**
 * `was` with the atoms numbered `start` to `start + count - 1` come in at
 * `now`, those whose time is up dropped. A put-down of more than
 * `APPEAR_MOST` atoms comes in at once: none marked.
 */
export function appearedNow(was: Appeared, start: number, count: number, now: number): Appeared {
  const out: Record<number, number> = {};
  for (const id in was) if (now - was[id] < APPEAR_MS) out[id] = was[id];
  if (count > APPEAR_MOST) return out;
  for (let k = 0; k < count; k++) out[start + k] = now;
  return out;
}

/** How large a structure is, 0 to 1 of its size, that came into view at `born`, at `now`: eased out as the drawing's own moves are, one in view for good at 1. */
export function appearLevel(born: number, now: number): number {
  const u = (now - born) / APPEAR_MS;
  if (u >= 1) return 1;
  return APPEAR_FROM + (1 - APPEAR_FROM) * easeOut(u);
}

/** Whether any atom of `appeared` is still coming into view at `now`. */
export function stillAppearing(appeared: Appeared, now: number): boolean {
  for (const id in appeared) if (now - appeared[id] < APPEAR_MS) return true;
  return false;
}

type Placed = { id: number; x: number; y: number; magnified?: number };

/**
 * `atoms` as they are drawn at `now`: each structure (the atoms its bonds
 * join) all of whose atoms are in `appeared` - and none of them in `held`,
 * what the pointer has hold of - at its share of its size (`appearLevel`),
 * about the middle of its atoms: each atom that share of the way from there,
 * and as small to the letter and the line (`magnified`, as a structure shown
 * smaller is: docs/WORKSPACE.md, *Magnified display*). The same list - null -
 * where none is on its way in, and a structure that is not wholly new, a
 * bond drawn out of one, stays as it is.
 */
export function grownIn<A extends Placed>(atoms: readonly A[], bonds: readonly { a: number; b: number }[], appeared: Appeared, now: number, held: ReadonlySet<number> = new Set()): A[] | null {
  if (!stillAppearing(appeared, now)) return null;
  const at = new Map<number, number>();
  atoms.forEach((a, i) => at.set(a.id, i));
  const next = new Map<number, number[]>();
  for (const b of bonds) {
    if (!at.has(b.a) || !at.has(b.b)) continue;
    (next.get(b.a) ?? next.set(b.a, []).get(b.a)!).push(b.b);
    (next.get(b.b) ?? next.set(b.b, []).get(b.b)!).push(b.a);
  }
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
      if (appeared[id] == null || held.has(id)) whole = false;
      for (const n of next.get(id) ?? []) {
        if (done.has(n)) continue;
        done.add(n);
        stack.push(n);
      }
    }
    if (!whole) continue;
    const born = Math.max(...part.map((id) => appeared[id]));
    const k = appearLevel(born, now);
    if (k >= 1) continue;
    out ??= atoms.slice();
    const scaled = scaledAbout(part.map((id) => atoms[at.get(id)!]), k);
    part.forEach((id, j) => (out![at.get(id)!] = scaled[j]));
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

/** The size, of each atom of a structure on its way in (`grownIn`), as a share of its own: by atom id. Nothing of one at its size. */
export function levelsOf<A extends Placed>(was: readonly A[], grown: readonly A[] | null): Map<number, number> {
  const out = new Map<number, number>();
  if (!grown) return out;
  for (let i = 0; i < was.length; i++) if (grown[i] !== was[i]) out.set(was[i].id, (grown[i].magnified ?? 1) / (was[i].magnified ?? 1));
  return out;
}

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

/** The most atoms that leave this way at one step: a larger deletion goes at once, as a larger put-down comes. */
export const LEAVE_MOST = APPEAR_MOST;

/** A structure that has left the page: its atoms and bonds as they were, when it went (`performance.now()`), and how large it showed then (below 1 where it was still coming into view), what of it was selected. */
export type Left<A extends { id: number }, B> = { atoms: readonly A[]; bonds: readonly B[]; at: number; from: number; selected?: { atoms: readonly number[]; bonds: readonly number[] } };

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
function structuresOf(atoms: readonly { id: number }[], bonds: readonly { a: number; b: number }[]): number[][] {
  const next = new Map<number, number[]>();
  for (const b of bonds) {
    (next.get(b.a) ?? next.set(b.a, []).get(b.a)!).push(b.b);
    (next.get(b.b) ?? next.set(b.b, []).get(b.b)!).push(b.a);
  }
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

type Graph<A extends { id: number }, B> = { atoms: readonly A[]; bonds: readonly (B & { id: number; a: number; b: number })[] };

/**
 * What has left the page, once the drawing went from `before` to `after` at `now`: `was`, less those whose time is up or whose atoms
 * are back (an undo of what took them, then a redo), and every structure of `before` none of whose atoms is in `after`. Only
 * where the step put nothing on the page (every atom of `after` was in `before`): a structure given another shape or made over
 * is not one that left. Never more than `LEAVE_MOST` atoms; a larger deletion goes at once. `was` itself where nothing changes.
 * `appeared` - what was put down lately (`appearedNow`) - tells how far a structure still coming in had come. `selected` is what
 * was selected of it.
 */
export function leftNow<A extends { id: number }, B>(
  was: readonly Left<A, B>[],
  before: Graph<A, B>,
  after: Graph<A, B>,
  now: number,
  appeared: Appeared = {},
  selected?: { atoms: ReadonlySet<number>; bonds: ReadonlySet<number> },
): readonly Left<A, B>[] {
  const back = new Set(after.atoms.map((a) => a.id));
  const kept = was.filter((l) => now - l.at < LEAVE_MS && !l.atoms.some((a) => back.has(a.id)));
  const out = kept.length === was.length ? was : kept;
  // (cheap, and by far the most steps - a drag, a label: nothing is fewer)
  if (after.atoms.length >= before.atoms.length) return out;
  const there = new Set(before.atoms.map((a) => a.id));
  if (after.atoms.some((a) => !there.has(a.id))) return out;
  const gone = before.atoms.filter((a) => !back.has(a.id));
  if (!gone.length || gone.length > LEAVE_MOST) return out;
  const at = new Map(before.atoms.map((a) => [a.id, a]));
  const added: Left<A, B>[] = [];
  for (const part of structuresOf(before.atoms, before.bonds)) {
    if (part.some((id) => back.has(id))) continue;
    const ids = new Set(part);
    const born = part.every((id) => appeared[id] != null) ? Math.max(...part.map((id) => appeared[id])) : null;
    const from = born != null ? appearLevel(born, now) : 1;
    added.push({
      atoms: part.map((id) => at.get(id)!),
      bonds: before.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)),
      at: now,
      from,
      ...(selected ? { selected: { atoms: part.filter((id) => selected.atoms.has(id)), bonds: before.bonds.filter((b) => ids.has(b.a) && selected.bonds.has(b.id)).map((b) => b.id) } } : {}),
    });
  }
  return added.length ? [...out, ...added] : out;
}

/**
 * Each structure of `left` still leaving at `now`, at its size then (`leaveLevel`), about the middle of its atoms: the atoms `place`
 * gives (as the drawing takes them), each that share of the way from there, and as small to the letter and the line; the same
 * list of them - null - where none is. `levels`: the size, as a share of its own, of each atom, by id.
 */
export function shrunkOut<A extends { id: number }, B, P extends Placed>(left: readonly Left<A, B>[], now: number, place: (a: A) => P): { atoms: P[]; bonds: B[]; levels: Map<number, number> } | null {
  const atoms: P[] = [];
  const bonds: B[] = [];
  const levels = new Map<number, number>();
  for (const l of left) {
    const k = leaveLevel(l.at, now, l.from);
    if (k <= 0) continue;
    const scaled = scaledAbout(l.atoms.map(place), k);
    for (const a of scaled) levels.set(a.id, k);
    atoms.push(...scaled);
    bonds.push(...l.bonds);
  }
  return atoms.length ? { atoms, bonds, levels } : null;
}

/**
 * `was` with each structure an Undo or a Redo brought back marked as coming into view at `now`, as a put-down marks its own
 * (`appearedNow`): every structure of `after` none of whose atoms was in `before`, where the step took nothing off the page (every
 * atom of `before` is in `after`) and brought no more than `APPEAR_MOST` atoms. `was` itself where none comes. Partly new
 * structures - a bond or an atom drawn on one - are not marked.
 */
export function returnedNow(was: Appeared, before: { atoms: readonly { id: number }[] }, after: { atoms: readonly { id: number }[]; bonds: readonly { a: number; b: number }[] }, now: number): Appeared {
  if (after.atoms.length <= before.atoms.length) return was;
  const had = new Set(before.atoms.map((a) => a.id));
  const there = new Set(after.atoms.map((a) => a.id));
  if (before.atoms.some((a) => !there.has(a.id))) return was;
  const fresh = after.atoms.filter((a) => !had.has(a.id));
  if (fresh.length > APPEAR_MOST) return was;
  const ids: number[] = [];
  for (const part of structuresOf(after.atoms, after.bonds)) if (part.every((id) => !had.has(id))) ids.push(...part);
  if (!ids.length) return was;
  const out: Record<number, number> = {};
  for (const id in was) if (now - was[id] < APPEAR_MS) out[id] = was[id];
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
 * drawing first saw it at, kept in `seen` (put-down time to clock time) - one whose time was up by `wall` (`performance.now()`)
 * before the drawing saw it, the drawing made again long after, as come already. Whether any is first seen now is told by `fresh`.
 *
 * One `held` - by its put-down time: its letters asked for and not drawn yet (components/drawnLayoutContext `LettersWaiting`) - has
 * not started: its clock is where the clock is now, as long as it is held, and once more as it is let go (`holding`, those held when
 * last asked, kept by the caller), which counts as first seen (`fresh`): the first frame that draws its letters draws it at its
 * first size, the whole structure from there on its one clock. One whose way in is done is not held again - its letters set anew
 * as the view zooms or the typeface changes are drawn as they come, the structure kept in view. Those held now are told by `held`.
 */
export function appearedOnClock(
  appeared: Appeared,
  seen: Map<number, number>,
  clock: number,
  wall: number,
  held?: ReadonlySet<number>,
  holding?: Set<number>,
): { appeared: Appeared; fresh: boolean; held: ReadonlySet<number> } {
  const out: Record<number, number> = {};
  const live = new Set<number>();
  const heldNow = new Set<number>();
  let fresh = false;
  for (const id in appeared) {
    const t = appeared[id];
    live.add(t);
    let c = seen.get(t);
    const done = c != null && !holding?.has(t) && clock - c >= APPEAR_MS;
    if (!done && (held?.has(t) || holding?.has(t))) {
      // (not started while held; started now as it is let go)
      c = clock;
      seen.set(t, c);
      if (held?.has(t)) {
        holding?.add(t);
        heldNow.add(t);
      } else {
        holding?.delete(t);
        fresh = true;
      }
    } else if (c == null) {
      const late = wall - t >= APPEAR_MS;
      c = late ? clock - APPEAR_MS : clock;
      fresh ||= !late;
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
 * `seen` - one whose time was up by `wall` before the drawing saw it as gone already. Whether any is first seen now: `fresh`.
 */
export function leftOnClock<L extends Left<{ id: number }, unknown>>(left: readonly L[], seen: WeakMap<L, { at: number; from: number }>, clock: number, wall: number, shownAt: (id: number) => number | undefined): { left: L[]; fresh: boolean } {
  let fresh = false;
  const out = left.map((l) => {
    let c = seen.get(l);
    if (!c) {
      const late = wall - l.at >= LEAVE_MS;
      c = late ? { at: clock - LEAVE_MS, from: l.from } : { at: clock, from: shownAt(l.atoms[0].id) ?? l.from };
      fresh ||= !late;
      seen.set(l, c);
    }
    return { ...l, at: c.at, from: c.from };
  });
  return { left: out, fresh };
}
