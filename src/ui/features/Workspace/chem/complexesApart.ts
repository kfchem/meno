/**
 * Several complexes that come as one - a SMILES of several, a record of several - each laid out, scored and cleared alone, those alike once,
 * and then set beside each other as the engine sets a mixture's pieces (docs/LAYOUT-2D.md, *A complex put down*): so that what stands
 * beside one has no say in how it is drawn, nor in which of its groups are written by name, and seven take as long as the seven do alone.
 *
 * Pure but for the layout, which the door gives (./cleanUp `laidOut`).
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { DrawingStyle } from "../../../../lib/chem/style";
import { BETWEEN_STRUCTURES, setInRow } from "../../../../lib/chem/saltRow";
import { isMetal } from "../../../../lib/layout/perceive";
import type { Model } from "../store/types";
import { movedBy, onNumbers } from "../utils/renumbered";
import { readAs } from "./drawing";
import { labelsDrawn } from "./engineLayout";
import { nextFree } from "./pieces";

/** Some of a model's atoms laid out as one, and how many atoms the largest piece of them has. */
type Unit = { ids: ReadonlySet<number>; size: number };

/**
 * What of `pieces`, a model's, is laid out as one where two of them or more are complexes: each complex, and all the rest - the ions, a
 * solvent - together, set out among themselves as a mixture is; atoms alone, where no other piece is there to lay out, each by itself. The
 * largest first, those whose charges cancel together, the cation first (lib/chem/saltRow). Null where fewer than two are complexes: a salt is laid out as one.
 */
export function unitsApart(model: Model, pieces: readonly (readonly number[])[]): Unit[] | null {
  const metals = new Set(model.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  const complexes = pieces.filter((p) => p.length > 1 && p.some((id) => metals.has(id)));
  if (complexes.length < 2) return null;
  const rest = pieces.filter((p) => !complexes.includes(p));
  const together = rest.some((p) => p.length > 1) ? [{ ids: new Set(rest.flat()), size: Math.max(...rest.map((p) => p.length)) }] : rest.map((p) => ({ ids: new Set(p), size: 1 }));
  const units: Unit[] = [...complexes.map((p) => ({ ids: new Set(p), size: p.length })), ...together];
  const charge = ({ ids }: Unit) => model.atoms.reduce((t, a) => t + (ids.has(a.id) ? (a.charge ?? 0) : 0), 0);
  return setInRow(units.map((u) => ({ charge: charge(u), size: u.size, complex: true }))).map(({ piece }) => units[piece]);
}

/** What a part is told from another by, atom for atom and bond for bond in their order: two alike are drawn alike. `said`: what is given of it. Of a part nobody has drawn (`unplaced`), only where its metals' donors were set round them is a place that says something. */
function asText(part: Model, arranged: ReadonlySet<number>, unplaced: boolean, said: unknown): string {
  const at = new Map(part.atoms.map((a, i) => [a.id, i]));
  const metal = part.atoms.find((a) => isMetal(readAs(a))) ?? part.atoms[0];
  const near = new Set(part.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  for (const b of part.bonds) if ([b.a, b.b].some((id) => isMetal(readAs(part.atoms[at.get(id)!])))) for (const id of [b.a, b.b]) near.add(id);
  const place = (v: number, from: number) => Math.round((v - from) * 1e6) / 1e6 + 0;
  return JSON.stringify([
    part.atoms.map(({ id, x, y, ...a }) => [arranged.has(id), a, ...(unplaced && !near.has(id) ? [] : [place(x, metal.x), place(y, metal.y)])]),
    part.bonds.map(({ id: _id, a, b, endpoints, ...rest }) => [at.get(a), at.get(b), endpoints?.map((e) => at.get(e)), rest]),
    said,
  ]);
}

/** A part to lay out, with what is given of it, by its own atoms and bonds. */
export type PartAlone<S> = { part: Model; said: S };

/**
 * `model` with each of `parts` - `unitsApart`'s, in that order - laid out by `lay` alone, one after another, one alike another taken from
 * that; and set beside each other, the first on the left, each one's middle on one line, `BETWEEN_STRUCTURES` from ink to ink, all of it about the
 * middle `model` has. Every atom and bond of `model` keeps its number and its order, what a layout adds coming after them.
 */
export async function laidApart<S>(model: Model, parts: readonly PartAlone<S>[], lay: (of: PartAlone<S>) => Promise<Model>, style: DrawingStyle, { arranged, unplaced }: { arranged: ReadonlySet<number>; unplaced: boolean }): Promise<Model> {
  const made = new Map<string, { of: Model; laid: Model }>();
  let next = nextFree(model);
  let right: number | null = null;
  const set: Model[] = [];
  for (const one of parts) {
    const key = asText(one.part, arranged, unplaced, one.said);
    if (!made.has(key)) made.set(key, { of: one.part, laid: await lay(one) });
    const { of, laid } = made.get(key)!;
    // (on this part's own numbers, and what the layout added on numbers no other part has)
    const [atoms, bonds] = (["atoms", "bonds"] as const).map((k) => {
      const mine = new Map<number, number>(of[k].map((x, i) => [x.id, one.part[k][i].id]));
      for (const { id } of laid[k]) if (!mine.has(id)) mine.set(id, next++);
      return mine;
    });
    const drawn = onNumbers(laid, { atoms, bonds, groups: new Map(laid.atoms.flatMap((a) => (a.joined == null ? [] : [[a.joined, a.joined] as const]))) });
    const { left, end, middle } = reach(drawn, style);
    const x: number = right == null ? 0 : right + BETWEEN_STRUCTURES * NOMINAL_BOND_LENGTH - left;
    set.push(movedBy(drawn, x, -middle));
    right = end + x;
  }
  const all: Model = { atoms: set.flatMap((m) => m.atoms), bonds: set.flatMap((m) => m.bonds) };
  const order = new Map([...model.atoms, ...model.bonds].map((x, i) => [x.id, i]));
  const inOrder = <T extends { id: number }>(xs: readonly T[]): T[] => [...xs].sort((p, q) => (order.get(p.id) ?? Infinity) - (order.get(q.id) ?? Infinity) || p.id - q.id);
  const mean = (m: Model, k: "x" | "y") => m.atoms.reduce((t, a) => t + a[k], 0) / m.atoms.length;
  return movedBy({ ...model, atoms: inOrder(all.atoms), bonds: inOrder(all.bonds) }, mean(model, "x") - mean(all, "x"), mean(model, "y") - mean(all, "y"));
}

/** Where the ink of `m` begins and ends across the page, its labels' letters with it, and the height its atoms have their middle at. */
function reach(m: Model, style: DrawingStyle): { left: number; end: number; middle: number } {
  const L = NOMINAL_BOND_LENGTH;
  const boxes = [...labelsDrawn(m, m.atoms.map((a) => a.id), style)(m.atoms.map((a) => a.x / L), m.atoms.map((a) => a.y / L)).values()];
  const [xs, ys] = [m.atoms.map((a) => a.x), m.atoms.map((a) => a.y)];
  return { left: Math.min(...xs, ...boxes.map((b) => b.x0 * L)), end: Math.max(...xs, ...boxes.map((b) => b.x1 * L)), middle: (Math.min(...ys) + Math.max(...ys)) / 2 };
}
