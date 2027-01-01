/**
 * For the tests: a structure with its hydrogens as atoms, and a plain filling of the lengths and angles its places are held to
 * (./bounds `Reference`), from what Meno already has - its table's covalent radii (../elements) and the bonds to hydrogen it places
 * (../placeHydrogens) - and the angles every textbook gives an atom by its bonds. No force field's numbers: one takes its place later.
 */
import { smilesInput } from "../../layout/smilesInput";
import { elementOf } from "../elements";
import type { IdentityInput } from "../identity";
import { hydrogenCounts } from "../perception/hydrogens";
import type { Tetrahedral } from "../perception/stereo/types";
import { lengthOf } from "../placeHydrogens";
import type { Reference } from "./bounds";
import { shapeOf, type Structure3d } from "./shape";

/** `input` with each counted hydrogen an atom, after its own; a centre's neighbour that stood for one is that one. */
export function withHydrogenAtoms(input: IdentityInput): Structure3d {
  const counted = hydrogenCounts(input.atoms, input.bonds);
  const atoms: { el: string; charge?: number; tetra?: Tetrahedral }[] = [];
  const bonds = input.bonds.map((b) => ({ ...b }));
  const hydrogens: number[] = [];
  input.atoms.forEach(({ el, charge, hs }, i) => {
    atoms.push({ el, ...(charge ? { charge } : {}) });
    for (let k = hs ?? counted[i]; k > 0; k--) hydrogens.push(i);
  });
  hydrogens.forEach((i) => {
    bonds.push({ a: i, b: atoms.length, order: 1 });
    atoms.push({ el: "H" });
  });
  input.atoms.forEach(({ tetra }, i) => {
    if (!tetra) return;
    const h = hydrogens.indexOf(i);
    atoms[i].tetra = { ...tetra, neighbours: tetra.neighbours.map((x) => (x < 0 && h >= 0 ? input.atoms.length + h : x)) };
  });
  return { atoms, bonds, ...(input.axes ? { axes: input.axes } : {}), ...(input.cumulated ? { cumulated: input.cumulated } : {}) };
}

export const structureOf = (smiles: string): Structure3d => withHydrogenAtoms(smilesInput(smiles) as unknown as IdentityInput);

const DEGREES = Math.PI / 180;
/** Of an atom of four, in a ring of three, four or five: the ring's angle, one of its bonds' to another group, and two other groups'. */
const SMALL: Record<number, readonly [number, number, number]> = { 3: [60, 118, 115], 4: [89, 115, 110], 5: [104, 111, 108] };

/** The plain filling for `structure`. */
export function plainReference(structure: Structure3d, slack = 0.02): Reference {
  const { atoms, bonds } = structure;
  const { around, flat } = shapeOf(structure);
  const order = new Map(bonds.flatMap(({ a, b, order: o }) => [[`${a},${b}`, o], [`${b},${a}`, o]] as const));
  const straight = (x: number) => around[x].length === 2 && (around[x].some((y) => order.get(`${x},${y}`) === 3) || around[x].every((y) => order.get(`${x},${y}`) === 2));
  const isFlat = (x: number) => flat.includes(x) || (around[x].length <= 2 && around[x].some((y) => order.get(`${x},${y}`) === 2));
  /** The least ring under six that `a`, `b` and `c` follow each other in: its size. (Not from a set of smallest rings, which leaves one of a prismane's squares out.) */
  const ringAt = (a: number, b: number, c: number) => {
    let reached = new Set([a]);
    for (let size = 3; size < 6; size++) {
      reached = new Set([...reached].flatMap((x) => around[x]).filter((x) => x !== b));
      if (reached.has(c)) return size;
    }
    return 6;
  };
  return {
    slack,
    length(a, b) {
      if (atoms[a].el === "H" || atoms[b].el === "H") {
        const heavy = atoms[a].el === "H" ? b : a;
        return atoms[heavy].el === "H" ? 0.74 : lengthOf(atoms[heavy].el, straight(heavy) ? "linear" : isFlat(heavy) ? "flat" : "tetrahedral");
      }
      const o = order.get(`${a},${b}`)!;
      const [r, s] = [elementOf(atoms[a].el)!.radii, elementOf(atoms[b].el)!.radii];
      const of = (k: number) => ((r[k] ?? r[0]!) + (s[k] ?? s[0]!)) / 100;
      // (a flat ring's bonds, drawn single and double in turn, are all half way)
      const shared = flat.includes(a) && flat.includes(b) && [a, b].every((x) => around[x].some((y) => order.get(`${x},${y}`) === 2)) && o <= 2;
      return shared && ringShared(a, b) ? (of(0) + of(1)) / 2 : of(o - 1);
    },
    angle(a, b, c) {
      if (around[b].length > 4) return null;
      if (straight(b)) return Math.PI;
      const ring = ringAt(a, b, c);
      const others = around[b].filter((x) => x !== a && x !== c);
      if (isFlat(b)) {
        const flatRing = (n: number) => [0, 0, 0, 60, 90, 108][n];
        if (ring < 6) return flatRing(ring) * DEGREES;
        const [third] = others;
        const inside = third == null ? 6 : Math.min(ringAt(a, b, third), ringAt(c, b, third));
        return (inside < 6 ? (360 - flatRing(inside)) / 2 : 120) * DEGREES;
      }
      // (a square with a bond across it is two rings of three on that bond: all sides alike, and a third of a turn between them, cos = 1 - (9/4) / 2)
      if (ring === 4 && around[b].some((x) => around[x].includes(a) && around[x].includes(c))) return Math.acos(-1 / 8);
      if (ring < 6) return SMALL[ring][0] * DEGREES;
      const beside = Math.min(6, ...others.flatMap((x) => [ringAt(a, b, x), ringAt(c, b, x)]));
      if (beside < 6) return SMALL[beside][1] * DEGREES;
      const across = others.length === 2 ? ringAt(others[0], b, others[1]) : 6;
      if (across < 6) return SMALL[across][2] * DEGREES;
      return (around[b].length === 3 && atoms[b].el === "S" ? 103 : 109.47) * DEGREES;
    },
  };

  /** Whether two flat atoms bonded to each other are in one ring of five or six. */
  function ringShared(a: number, b: number): boolean {
    return around[a].some((x) => x !== b && around[b].some((y) => y !== a && (x === y || around[x].some((z) => z !== a && (z === y || around[z].some((w) => w === y && w !== x))))));
  }
}
