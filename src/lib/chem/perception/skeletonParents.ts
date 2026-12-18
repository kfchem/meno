/**
 * The parent skeletons whose drawing lies one way as a fact of the skeleton, not by a rule (docs/LAYOUT-2D.md, *A bridged or compact
 * polycycle lies as its parent skeleton*): bridged and compact polycycles whose way round no general rule gives, each drawn in its class
 * the one way the drawings of that class share (`SKELETON_PARENTS`). Held here as the steroid's parent is (./locantParents, ./steroids):
 * one line per skeleton, read by the layout.
 *
 * Each skeleton is entered as numbers: its ring atoms by locant, each with its element where not carbon, and the bonds between them. A
 * structure has the skeleton where a set of its atoms is bonded as those are, each of the element its locant has, with no bond between
 * two of them that the skeleton has not: so a derivative - an ester on an OH, a ketone made an alcohol, a double bond saturated, a ring
 * fused on - has its parent's skeleton, and lies as it does. Found by the graph alone, never by a name. A set of atoms that has the
 * skeleton in more than one way (a skeleton with a symmetry) is not given: which way it is would depend on the order of the atoms.
 *
 * How a skeleton lies (`Lying`): two parts of it, the one at the left and the one at the right, the line from the first to the second
 * rising by so many degrees; and a third part below that line - which says which face of the skeleton is toward the viewer: the same
 * places seen from the skeleton's other face are their mirror image, the third part above. Each part is a set of its atoms by locant,
 * read where their middle lies. The degrees are read from the drawings of the class, as near as a drawing on the lattice comes to them.
 */
import type { ChemGraph } from "./graph";
import type { Facts } from "./facts";

/** How a parent skeleton lies, its parts by locant: `left` at the left, `right` to its right rising by `rise` degrees, `below` under that line. */
export type Lying = {
  readonly left: readonly string[];
  readonly right: readonly string[];
  /** How far the line from the middle of `left` to that of `right` rises from level, in degrees anticlockwise, the page's y up. */
  readonly rise: number;
  readonly below: readonly string[];
};

export type SkeletonParent = {
  /** The parent's name, as its class is known: what the table says, never what finds it. */
  readonly name: string;
  /** The atoms by locant, and each one's element. */
  readonly atoms: readonly { readonly locant: string; readonly el: string }[];
  /** The bonds, each by its two locants. */
  readonly bonds: readonly (readonly [string, string])[];
  readonly lies: Lying;
};

/** A skeleton found in a structure: the parent's name, its atom at each locant, and how it lies, its parts as atoms of the structure. */
export type FoundSkeleton = {
  readonly name: string;
  readonly at: ReadonlyMap<string, number>;
  readonly left: readonly number[];
  readonly right: readonly number[];
  readonly rise: number;
  readonly below: readonly number[];
};

const parts = (s: string) => s.split(" ");

/**
 * An entry, written as one line: its atoms by locant (an element before the locant where it is not carbon: "N3", "O11"), its bonds as
 * "a-b" pairs of locants, and how it lies - its left part, its right part, the rise in degrees, the part below, each by locants.
 */
const entry = (name: string, atoms: string, bonds: string, left: string, right: string, rise: number, below: string): SkeletonParent => ({
  name,
  atoms: parts(atoms).map((spec) => {
    const m = /^([A-Z][a-z]?)?(\d+[a-z]?)$/.exec(spec)!;
    return { locant: m[2], el: m[1] ?? "C" };
  }),
  bonds: parts(bonds).map((p) => p.split("-") as [string, string]),
  lies: { left: parts(left), right: parts(right), rise, below: parts(below) },
});

/**
 * The parents, each as its class is drawn:
 * - ingenane (ingenol and its esters): ring A, the five-ring, at the left; ring D, the cyclopropane, at the upper right; ring B's far
 *   side, C-5 to C-7, below the line between them.
 * - saxitoxin: the six-ring at the left, the five-ring with the guanidine C-8 level to its right, the pyrrolidine's C-10 to C-12 below:
 *   C-6, and the carbamate arm on it, at the top.
 * - artemisinin (and dihydroartemisinin, its ethers and esters): the peroxide with C-3 and O-13 at the left, the cyclohexane level to
 *   its right, the lactone's C-9 to O-11 below.
 * - gibberellane (the gibberellins): ring B's C-5 and C-10 at the left, with ring A beyond them; ring C up and to the right; ring B's
 *   C-6 below the line between them, and the carboxyl on it under the rings.
 */
export const SKELETON_PARENTS: readonly SkeletonParent[] = [
  entry("ingenane", "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15", "1-2 2-3 3-4 4-10 10-1 4-5 5-6 6-7 7-8 8-9 9-10 10-11 11-12 12-13 13-14 14-8 13-15 14-15", "1 2 3 4 10", "13 14 15", 35, "5 6 7"),
  entry("saxitoxin", "N1 2 N3 4 5 6 N7 8 N9 10 11 12", "1-2 2-3 3-4 4-5 5-6 6-1 5-7 7-8 8-9 9-4 3-10 10-11 11-12 12-4", "1 2 3 4 5 6", "4 5 7 8 9", 0, "10 11 12"),
  entry("artemisinin", "O1 O2 3 4 5 5a 6 7 8 8a 9 10 O11 12 12a O13", "1-2 2-3 3-4 4-5 5-5a 5a-6 6-7 7-8 8-8a 8a-9 9-10 10-11 11-12 12-12a 12a-1 5a-12a 8a-12a 3-13 13-12", "1 2 3 13", "5a 6 7 8 8a 12a", 0, "9 10 11"),
  entry("gibberellane", "1 2 3 4 5 6 8 9 10 11 12 13 14 15 16", "1-2 2-3 3-4 4-5 5-10 10-1 5-6 6-8 8-9 9-10 9-11 11-12 12-13 13-14 14-8 8-15 15-16 16-13", "5 10", "8 9 11 12 13 14", 25, "6"),
];

/** An entry's bonds as lists by index into its atoms, and the order the search places its atoms in: each after one it is bonded to. */
function shapeOf(p: SkeletonParent): { ties: number[][]; order: number[] } {
  const index = new Map(p.atoms.map((a, i) => [a.locant, i]));
  const ties = p.atoms.map(() => [] as number[]);
  for (const [u, v] of p.bonds) {
    ties[index.get(u)!].push(index.get(v)!);
    ties[index.get(v)!].push(index.get(u)!);
  }
  const order = [0];
  for (let k = 0; k < order.length; k++) for (const j of ties[order[k]]) if (!order.includes(j)) order.push(j);
  return { ties, order };
}

/** Each entry's shape, worked out once. */
const shapes = new WeakMap<SkeletonParent, ReturnType<typeof shapeOf>>();

/** The ways a parent's skeleton lies on atoms of a structure: each its atom at each of the entry's atoms, by index. */
function matchesOf(g: ChemGraph, f: Pick<Facts, "around" | "ringSystems">, p: SkeletonParent): number[][] {
  const n = g.atoms.length;
  const size = p.atoms.length;
  // (only atoms of a ring system at least as large can be one)
  const can = new Array<boolean>(n).fill(false);
  for (const s of f.ringSystems) if (s.atoms.length >= size) for (const a of s.atoms) can[a] = true;
  if (!can.some(Boolean)) return [];
  let shape = shapes.get(p);
  if (!shape) shapes.set(p, (shape = shapeOf(p)));
  const { ties, order } = shape;
  const at = new Array<number>(size).fill(-1);
  // (each atom's place in the entry, -1 where it has none)
  const placedAs = new Array<number>(n).fill(-1);
  const found: number[][] = [];
  const place = (k: number): void => {
    if (k === order.length) {
      found.push([...at]);
      return;
    }
    const i = order[k];
    const placed = ties[i].filter((j) => at[j] >= 0);
    const pool = placed.length ? f.around[at[placed[0]]] : [...Array(n).keys()];
    for (const a of pool) {
      if (placedAs[a] >= 0 || !can[a] || g.atoms[a].el !== p.atoms[i].el || f.around[a].length < ties[i].length) continue;
      // (bonded to each placed atom it is bonded to in the skeleton, and to no other placed atom)
      if (!placed.every((j) => f.around[a].includes(at[j])) || f.around[a].some((b) => placedAs[b] >= 0 && !ties[i].includes(placedAs[b]))) continue;
      at[i] = a;
      placedAs[a] = i;
      place(k + 1);
      placedAs[a] = -1;
      at[i] = -1;
    }
  };
  place(0);
  return found;
}

/**
 * The parent skeletons of a structure (`SKELETON_PARENTS`, or the entries given), each where it lies on a set of atoms one way only, with
 * how it lies; in the order of the table, then of each one's lowest atom. Asked of the graph and its neighbours and ring systems alone.
 */
export function skeletonParentsOf(g: ChemGraph, f: Pick<Facts, "around" | "ringSystems">, parents: readonly SkeletonParent[] = SKELETON_PARENTS): FoundSkeleton[] {
  const out: FoundSkeleton[] = [];
  for (const p of parents) {
    // (the ways it lies, by the set of atoms: a set it lies on in more than one way is not given)
    const bySet = new Map<string, number[][]>();
    for (const m of matchesOf(g, f, p)) {
      const key = [...m].sort((u, v) => u - v).join(",");
      bySet.set(key, [...(bySet.get(key) ?? []), m]);
    }
    const once = [...bySet.values()].filter((ms) => ms.length === 1).map((ms) => ms[0]);
    once.sort((u, v) => Math.min(...u) - Math.min(...v));
    for (const m of once) {
      const at = new Map(p.atoms.map((a, i) => [a.locant, m[i]]));
      const of = (locants: readonly string[]) => locants.map((l) => at.get(l)!);
      out.push({ name: p.name, at, left: of(p.lies.left), right: of(p.lies.right), rise: p.lies.rise, below: of(p.lies.below) });
    }
  }
  return out;
}
