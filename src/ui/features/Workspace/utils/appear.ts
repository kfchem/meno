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
    let mx = 0;
    let my = 0;
    for (const id of part) {
      const a = atoms[at.get(id)!];
      mx += a.x;
      my += a.y;
    }
    mx /= part.length;
    my /= part.length;
    out ??= atoms.slice();
    for (const id of part) {
      const i = at.get(id)!;
      const a = atoms[i];
      out[i] = { ...a, x: mx + (a.x - mx) * k, y: my + (a.y - my) * k, magnified: (a.magnified ?? 1) * k };
    }
  }
  return out;
}

/** How far into its size a structure must have grown before its letters show at all, and the share beyond it they fade in over. */
export const LETTERS_FROM = 0.5;

/**
 * How strong the letters of an atom of a structure at `k` of its size are, 0 to 1: none while the structure is small - its letters
 * are set off the page's thread, a frame or more behind the drawing, and one set at a size it has already grown past shows as a
 * stray mark away from it - then up as it comes to its size, whole with it.
 */
export function lettersAt(k: number): number {
  return Math.min(1, Math.max(0, (k - LETTERS_FROM) / (1 - LETTERS_FROM)));
}

/** The size, of each atom of a structure on its way in (`grownIn`), as a share of its own: by atom id. Nothing of one at its size. */
export function levelsOf<A extends Placed>(was: readonly A[], grown: readonly A[] | null): Map<number, number> {
  const out = new Map<number, number>();
  if (!grown) return out;
  for (let i = 0; i < was.length; i++) if (grown[i] !== was[i]) out.set(was[i].id, (grown[i].magnified ?? 1) / (was[i].magnified ?? 1));
  return out;
}
