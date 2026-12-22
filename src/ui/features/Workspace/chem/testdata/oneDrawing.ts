import { NOMINAL_BOND_LENGTH } from "../../../../../lib/chem/acs";
import { elementOf } from "../../../../../lib/chem/elements";
import type { Bond, Model } from "../../store/types";

/** How far one drawing of a structure is from another (`apart`): 0 and no marks, the same drawing. */
export type Apart = { shared: number; move: number; worst: number | null; marks: string[] };

/** A drawing's largest move, in bonds, that still counts as none. */
export const NO_MOVE = 1e-6;

/**
 * How far drawing `b` of a structure is from drawing `a` of it, as the one door's gate has two drawings the same (chem/cleanUp.door.ts):
 * on the atoms both hold by id - but a label (a group written by name) and the atoms it hides, which are not compared - after the one
 * translation that brings their middles together, the largest move, in bonds; and, marked, what else differs: an atom's depth (a chair
 * is its ring's atoms with depth, so a sugar drawn as a chair in one and flat in the other differs here), a wedge or hashes on a bond
 * or the end it starts from, a wavy or either bond, which of two crossing bonds is said behind, and the H drawn as an atom at each centre.
 * Bonds by their ends, not their ids.
 */
export function apart(a: Model, b: Model): Apart {
  const plain = (m: Model) => new Map(m.atoms.filter((x) => x.el === "H" || x.el === "*" || elementOf(x.el)).map((x) => [x.id, x]));
  const [inA, inB] = [plain(a), plain(b)];
  const shared = [...inA.values()].filter((x) => x.el !== "H" && inB.get(x.id)?.el === x.el);
  const mid = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / (xs.length || 1);
  const t = { x: mid(shared.map((x) => inB.get(x.id)!.x)) - mid(shared.map((x) => x.x)), y: mid(shared.map((x) => inB.get(x.id)!.y)) - mid(shared.map((x) => x.y)) };
  let move = 0;
  let worst: number | null = null;
  const marks: string[] = [];
  for (const x of shared) {
    const y = inB.get(x.id)!;
    const d = Math.hypot(y.x - x.x - t.x, y.y - x.y - t.y) / NOMINAL_BOND_LENGTH;
    if (d > move) [move, worst] = [d, x.id];
    if ((x.z == null) !== (y.z == null) || (x.z != null && Math.abs(x.z - y.z!) / NOMINAL_BOND_LENGTH > NO_MOVE)) marks.push(`depth at ${x.id}`);
  }
  const ids = new Set(shared.map((x) => x.id));
  const key = (p: number, q: number) => (p < q ? `${p}-${q}` : `${q}-${p}`);
  const drawnAs = (o: Bond) => (o.stereo === "up" || o.stereo === "down" ? `${o.stereo} from ${o.narrow ?? o.a}` : o.stereo === "wavy" || o.stereo === "either" ? o.stereo : "");
  const bondsOf = (m: Model) => new Map(m.bonds.filter((o) => ids.has(o.a) && ids.has(o.b)).map((o) => [key(o.a, o.b), o]));
  const [bondsA, bondsB] = [bondsOf(a), bondsOf(b)];
  for (const [k, o] of bondsA) {
    const p = bondsB.get(k);
    if (!p) marks.push(`bond ${k} gone`);
    else if (drawnAs(o) !== drawnAs(p)) marks.push(`bond ${k}: ${drawnAs(o) || "plain"} -> ${drawnAs(p) || "plain"}`);
  }
  // (which bond passes behind which where two cross, by their ends)
  const behindIn = (bonds: Map<string, Bond>) => {
    const named = new Map([...bonds].map(([k, o]) => [o.id, k]));
    return new Set([...bonds].flatMap(([k, o]) => (o.behind ?? []).flatMap((id) => (named.has(id) ? [`${k} behind ${named.get(id)}`] : []))));
  };
  const [gapsA, gapsB] = [behindIn(bondsA), behindIn(bondsB)];
  for (const g of gapsA) if (!gapsB.has(g)) marks.push(`${g}: gone`);
  for (const g of gapsB) if (!gapsA.has(g)) marks.push(`${g}: new`);
  // (an H drawn as an atom, by the centre it is on)
  const hsAt = (m: Model, at: Map<number, Model["atoms"][number]>) => {
    const n = new Map<number, number>();
    for (const o of m.bonds) {
      const [p, q] = [at.get(o.a), at.get(o.b)];
      if (p?.el === "H" && ids.has(o.b)) n.set(o.b, (n.get(o.b) ?? 0) + 1);
      if (q?.el === "H" && ids.has(o.a)) n.set(o.a, (n.get(o.a) ?? 0) + 1);
    }
    return n;
  };
  const [hA, hB] = [hsAt(a, inA), hsAt(b, inB)];
  for (const id of ids) if ((hA.get(id) ?? 0) !== (hB.get(id) ?? 0)) marks.push(`H at ${id}: ${hA.get(id) ?? 0} -> ${hB.get(id) ?? 0}`);
  return { shared: shared.length, move, worst, marks };
}

/** Whether two drawings are the same by `apart`. */
export const same = (d: Apart): boolean => d.move <= NO_MOVE && !d.marks.length;
