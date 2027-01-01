/**
 * The ions that stand beside another molecule in a file of coordinates and are read as what they are (docs/WORKSPACE.md, *A drawing of a
 * molecule in 3D*): a salt's chloride, bromide or iodide, one atom with no bond; its tetrafluoroborate, hexafluorophosphate or perchlorate.
 * No neutral molecule is made of these atoms so bonded, and a shape says no more of them: a valence, by which the rest of a file is read,
 * finds none. Whether what stands beside them has the charge that goes with theirs is the reader's to say. Pure: over atoms, bonds and places.
 */
import { singleBondRadius } from "./elements";

type Placed = { el: string; charge?: number; x: number; y: number; z: number };

const HALIDES = new Set(["Cl", "Br", "I"]);
/** The ions of one atom and others of one kind round it: how many, and how many of its bonds are double as Meno writes it - the charge on the first with none, else on the one in the middle. */
const ROUND: Record<string, { el: string; n: number; double: number }> = { B: { el: "F", n: 4, double: 0 }, P: { el: "F", n: 6, double: 0 }, Cl: { el: "O", n: 4, double: 3 } };
/** An atom nearer than this much over a bond's length, in angstroms, to an ion's is half bonded to it - a halide leaving a carbon or coming to it, 0.5 to 0.6 over; beside a cation in a crystal it is over 1 - and the ion is not taken for one. */
const HALF_BONDED = 0.7;

/** The ions among a file's molecules (`parts`, the atoms of each): their charges by atom, their double bonds by the bonds' numbers, and which of the molecules they are. One that the file gives a charge, or the order of a bond, is its own to say. */
export function loneIons(atoms: readonly Placed[], bonds: readonly { a1: number; a2: number; order: number }[], parts: readonly (readonly number[])[]): { charges: Map<number, number>; double: Set<number>; parts: Set<number> } {
  const out = { charges: new Map<number, number>(), double: new Set<number>(), parts: new Set<number>() };
  const apart = (part: readonly number[]) => {
    const own = new Set(part);
    return part.every((i) => atoms.every((b, j) => {
      if (own.has(j) || b.el === "H") return true;
      const [p, q] = [singleBondRadius(atoms[i].el), singleBondRadius(b.el)];
      return p == null || q == null || Math.hypot(atoms[i].x - b.x, atoms[i].y - b.y, atoms[i].z - b.z) > p + q + HALF_BONDED;
    }));
  };
  parts.forEach((part, k) => {
    if (part.some((i) => atoms[i].charge)) return;
    if (part.length === 1) {
      if (parts.length < 2 || !HALIDES.has(atoms[part[0]].el) || !apart(part)) return;
      out.charges.set(part[0], -1);
      out.parts.add(k);
      return;
    }
    const middle = part.find((i) => ROUND[atoms[i].el]?.n === part.length - 1);
    if (middle == null) return;
    const { el, double } = ROUND[atoms[middle].el];
    const on = bonds.flatMap((b, j) => (b.a1 === middle || b.a2 === middle ? [j] : []));
    if (on.length !== part.length - 1 || part.some((i) => i !== middle && atoms[i].el !== el) || on.some((j) => bonds[j].order !== 1)) return;
    // (no bond among those round it, and none of them half bonded to another molecule)
    if (bonds.some((b, j) => !on.includes(j) && part.includes(b.a1)) || !apart(part)) return;
    on.slice(0, double).forEach((j) => out.double.add(j));
    const last = bonds[on[on.length - 1]];
    out.charges.set(double ? (last.a1 === middle ? last.a2 : last.a1) : middle, -1);
    out.parts.add(k);
  });
  return out;
}
