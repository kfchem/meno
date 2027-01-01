import { rigidMotion } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond, Model } from "../store/types";
import { atOnce, type Steps } from "./inTurns";

/** What of an atom and of a bond says where a mark put by hand on it stands: a turn takes it round with its structure (utils/selection `marksAtOf`). */
const MARKS_OF_ATOM: ReadonlySet<string> = new Set(["chargeAt", "stereoAt", "labelSide"]);
const MARKS_OF_BOND: ReadonlySet<string> = new Set(["stereoAt"]);
const PLACED_ATOM: ReadonlySet<string> = new Set([...MARKS_OF_ATOM, "x", "y"]);

/**
 * What was made of each structure (by its first atom's id, with the atoms
 * and bonds it was made from), and how the drawing fell into structures:
 * for `byStructure` to take again. Made with `structureValues`.
 */
export type StructureValues<T> = {
  made: Map<number, { atoms: Atom[]; bonds: Bond[]; value: T }>;
  /** The drawing's atoms' ids and its bonds as they were split, and each structure's atoms and bonds by their places. */
  split: { ids: number[]; bonds: readonly Bond[]; parts: { atoms: number[]; bonds: number[] }[] } | null;
};

/** Nothing made yet. */
export function structureValues<T>(): StructureValues<T> {
  return { made: new Map(), split: null };
}

/**
 * What `of` makes of each structure of a drawing - atoms joined by bonds,
 * in the drawing's order, the structures in the order of their first atoms
 * - made again only for a structure one of whose atoms or bonds is not the
 * object it was: a drag over a drawing of a thousand structures works out
 * the one it moves. `kept` holds what was made, and is brought up to date.
 * For what `of` finds in a structure without looking past it.
 *
 * `moving`, while a gesture is under way: a structure it only carries -
 * turned, or shifted, whole, with the marks put by hand on it - keeps what
 * was made of it before the gesture, and is worked out again, once, when
 * the gesture ends. For what a structure keeps as it is carried, or keeps
 * but for the way it lies on the page.
 */
export function byStructure<T>(model: Model, kept: StructureValues<T>, of: (part: Model) => T, moving = false): T[] {
  return atOnce(eachStructure(model, kept, of, moving));
}

/** The same, a structure a step: what is made of a drawing before it is put on the page (./drawnAhead). */
export function* eachStructure<T>(model: Model, kept: StructureValues<T>, of: (part: Model) => T, moving = false): Steps<T[]> {
  // (split again only where the bonds or the atoms there are changed: a
  // drag moves atoms, and keeps both - the bonds the same objects, in a
  // list made anew at each change)
  if (!kept.split || !sameBonds(kept.split.bonds, model.bonds) || !sameIds(kept.split.ids, model.atoms)) kept.split = split(model);
  const was = kept.made;
  const made = new Map<number, { atoms: Atom[]; bonds: Bond[]; value: T }>();
  const out: T[] = [];
  for (const part of kept.split.parts) {
    const key = model.atoms[part.atoms[0]].id;
    const it = was.get(key);
    if (it && same(it.atoms, part.atoms, model.atoms) && same(it.bonds, part.bonds, model.bonds)) {
      made.set(key, it);
      out.push(it.value);
      continue;
    }
    const atoms = part.atoms.map((i) => model.atoms[i]);
    const bonds = part.bonds.map((k) => model.bonds[k]);
    // (kept with the atoms it was made from: what it is carried from, and - the gesture over - not the atoms there are)
    if (it && moving && carried(it, atoms, bonds)) {
      made.set(key, it);
      out.push(it.value);
      continue;
    }
    const value = of({ atoms, bonds });
    made.set(key, { atoms, bonds, value });
    out.push(value);
    yield;
  }
  kept.made = made;
  return out;
}

/** The drawing split into its structures, by its atoms' and bonds' places; a bond to an atom it does not have is left out. */
function split(model: Model): NonNullable<StructureValues<unknown>["split"]> {
  const n = model.atoms.length;
  const index = new Map<number, number>();
  model.atoms.forEach((a, i) => index.set(a.id, i));
  const up = new Int32Array(n);
  for (let i = 0; i < n; i++) up[i] = i;
  // (without recursion: a long chain would overflow the stack)
  const top = (i: number): number => {
    let r = i;
    while (up[r] !== r) r = up[r];
    while (up[i] !== r) {
      const next = up[i];
      up[i] = r;
      i = next;
    }
    return r;
  };
  const from = new Int32Array(model.bonds.length).fill(-1);
  model.bonds.forEach((b, k) => {
    const i = index.get(b.a);
    const j = index.get(b.b);
    if (i == null || j == null) return;
    from[k] = i;
    const p = top(i);
    const q = top(j);
    if (p !== q) up[Math.max(p, q)] = Math.min(p, q);
  });
  const parts: { atoms: number[]; bonds: number[] }[] = [];
  const partOf = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) {
    const r = top(i);
    if (partOf[r] < 0) {
      partOf[r] = parts.length;
      parts.push({ atoms: [], bonds: [] });
    }
    parts[partOf[r]].atoms.push(i);
  }
  for (let k = 0; k < from.length; k++) if (from[k] >= 0) parts[partOf[top(from[k])]].bonds.push(k);
  return { ids: model.atoms.map((a) => a.id), bonds: model.bonds, parts };
}

function sameBonds(a: readonly Bond[], b: readonly Bond[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false;
  return true;
}

function sameIds(ids: readonly number[], atoms: readonly Atom[]): boolean {
  if (ids.length !== atoms.length) return false;
  for (let i = 0; i < ids.length; i++) if (ids[i] !== atoms[i].id) return false;
  return true;
}

/** Whether a structure is the one it was, only carried: its bonds the same, and its atoms where one turn and one shift take them. */
function carried(was: { atoms: Atom[]; bonds: Bond[] }, atoms: readonly Atom[], bonds: readonly Bond[]): boolean {
  if (was.bonds.length !== bonds.length) return false;
  for (let k = 0; k < bonds.length; k++) if (!sameBut(was.bonds[k], bonds[k], MARKS_OF_BOND)) return false;
  return rigidMotion(was.atoms, atoms, MARKS_OF_ATOM) != null;
}

/**
 * Whether one drawing is another with only its atoms' places changed, and
 * those of the marks put by hand on them: what goes by neither - which
 * atoms have too many bonds - is the same of both.
 */
export function onlyMoved(was: Model, now: Model): boolean {
  if (was === now) return true;
  if (was.atoms.length !== now.atoms.length || was.bonds.length !== now.bonds.length) return false;
  return now.atoms.every((a, i) => sameBut(was.atoms[i], a, PLACED_ATOM)) && (was.bonds === now.bonds || now.bonds.every((b, k) => sameBut(was.bonds[k], b, MARKS_OF_BOND)));
}

/** Whether two atoms or two bonds say the same, whatever `aside` holds. */
function sameBut(a: Atom | Bond, b: Atom | Bond, aside: ReadonlySet<string>): boolean {
  if (a === b) return true;
  const [p, q] = [a, b] as unknown as Record<string, unknown>[];
  for (const key in p) if (!aside.has(key) && p[key] !== q[key]) return false;
  for (const key in q) if (!aside.has(key) && !(key in p)) return false;
  return true;
}

/** Whether `was` holds the objects at `places` of `all`, in order. */
function same<T>(was: readonly T[], places: readonly number[], all: readonly T[]): boolean {
  if (was.length !== places.length) return false;
  for (let k = 0; k < places.length; k++) if (was[k] !== all[places[k]]) return false;
  return true;
}
