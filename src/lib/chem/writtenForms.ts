/**
 * Whether two ways one structure is written are one by resonance: the same
 * atoms, joined the same way and with the same hydrogens, their double bonds
 * and charges written at other places (docs/ATOM-MAPPING.md, *One compound,
 * its atoms in another order*; ./atomOrder). It is told by the electrons,
 * not by a list of groups:
 *
 * - **At each atom**: a bond's order more or less goes with a charge or an
 *   unpaired electron more or less, one for one. A carboxylate's oxygens, a
 *   nitro group's, a sulfonate's, an amidinium's nitrogens, the two ends of
 *   an allyl anion or of acetylacetonate change so. An oxygen of a
 *   carboxylic acid whose hydrogen is not listed does not: there a hydrogen
 *   would have moved, which is another structure. Where every hydrogen is
 *   listed, an atom that lacks one bond, or has one too many, for the charge
 *   it is written with has a charge that is not written, and passes.
 * - **Along the bonds between**: the bonds written otherwise hang together,
 *   from the atom that lost a charge to the one that has it now, or one
 *   system of bonds, no saturated atom in it, leads from the one to the other.
 * - **Round a ring alone**, no charge moved: single and double bonds change
 *   places where they lie on rings of 4n + 2 atoms (perception/aromatic
 *   `huckelBonds`) - a benzene's, an azulene's. A ring is not aromatic for
 *   having single and double bonds in turn: cyclobutadiene's, pentalene's
 *   and cyclooctatetraene's stay where they are, long and short. Nor is it a
 *   large ring, no bond across it, whose lengths say otherwise.
 *
 * Bonds a file gives as aromatic are read in a Kekule structure of theirs.
 *
 * A metal's bonds, and those of the atoms on it, are written in many ways
 * that say nothing of its electrons: they are not asked.
 */
import { COORDINATION_BOND, implicitHydrogens, type Molecule } from "./molecule";
import { huckelBonds } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { AROMATIC_BOND, valenceOrders } from "./perception/kekule";

/** A bond of a large ring is another bond, and not the same written otherwise, where it is longer or shorter by more than this, in angstroms. */
const ANOTHER_BOND = 0.08;
/** From so many atoms on, a ring with no bond across it is asked for its lengths: a benzene's bonds are one whatever a rough geometry has them. */
const LARGE_RING = 10;

/** A structure as written: at each atom its element, charge, unpaired electrons and the sum of its bonds' orders; its neighbours with their bonds' orders. */
export type Written = {
  el: string[];
  charge: number[];
  unpaired: number[];
  sum: number[];
  near: Map<number, number>[];
  /** A metal, or an atom on one: not asked. */
  onMetal: boolean[];
  /** Every hydrogen of it is listed. */
  whole: boolean;
  at: readonly (readonly [number, number, number])[];
  bonds: { a: number; b: number; order: number }[];
  /** The bonds written as aromatic: here in one Kekule structure of theirs. */
  aromatic: Set<string>;
  huckel?: Set<string>;
};

const UNPAIRED = { doublet: 1, singlet: 0, triplet: 2 } as const;
const isH = (el: string) => el === "H" || el === "D" || el === "T";
const pairKey = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

export function writtenOf(m: Pick<Molecule, "atoms" | "bonds">): Written {
  const given = m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order === COORDINATION_BOND ? 1 : b.order }));
  const orders = valenceOrders(m.atoms, given);
  const bonds = given.map((b, i) => ({ ...b, order: orders[i] }));
  const near = m.atoms.map(() => new Map<number, number>());
  for (const b of bonds) {
    near[b.a].set(b.b, b.order);
    near[b.b].set(b.a, b.order);
  }
  const el = m.atoms.map((a) => a.el);
  const charge = m.atoms.map((a) => a.charge ?? 0);
  const sum = near.map((x) => [...x.values()].reduce((s, o) => s + o, 0));
  // (its hydrogens listed: one on a carbon at least, or no carbon that lacks any)
  const carbons = el.flatMap((e, i) => (e === "C" ? [i] : []));
  const whole = carbons.some((i) => [...near[i].keys()].some((x) => isH(el[x]))) || carbons.every((i) => sum[i] >= 4 - Math.abs(charge[i]) || m.atoms[i].radical);
  return {
    el,
    charge,
    unpaired: m.atoms.map((a) => (a.radical ? UNPAIRED[a.radical] : 0)),
    sum,
    near,
    onMetal: near.map((x, i) => metal.has(el[i]) || [...x.keys()].some((y) => metal.has(el[y]))),
    whole,
    at: m.atoms.map((a) => [a.x, a.y, a.z] as const),
    bonds,
    aromatic: new Set(given.flatMap((b) => (b.order === AROMATIC_BOND ? [pairKey(b.a, b.b)] : []))),
  };
}

/** What no other way to write a structure changes at atom `i`, as far as its bonds do not say it: whether its bonds' orders, charge and unpaired electrons add up to an even number - nothing where hydrogens are all listed, which say it. */
export const steady = (w: Written, i: number): string => (w.whole || w.onMetal[i] ? "" : `${Math.abs(w.sum[i] + w.charge[i] + w.unpaired[i]) % 2}`);

/** Whether an atom written with this sum of bonds' orders lacks one, or has one too many, for its charge. */
const offValence = (w: Written, i: number): boolean => implicitHydrogens(w.el[i], w.sum[i], w.charge[i], undefined, 0) > 0 || (w.el[i] === "N" && w.sum[i] > 3 + w.charge[i]) || (w.el[i] === "O" && w.sum[i] > 2 + w.charge[i]);

/** Whether `f`'s atom `a` and `o`'s atom `x`, one atom, can be written so in two forms of one structure: `said`, its charge or unpaired electrons change with its bonds; `unsaid`, a charge that is not written does. */
function changeAt(f: Written, o: Written, a: number, x: number): "none" | "said" | "unsaid" | "another" {
  if (f.onMetal[a]) return "none";
  const [bonds, charge, unpaired] = [o.sum[x] - f.sum[a], o.charge[x] - f.charge[a], o.unpaired[x] - f.unpaired[a]];
  if (!bonds && !charge && !unpaired) return "none";
  if ((bonds + charge + unpaired) % 2 === 0 && Math.abs(bonds) <= Math.abs(charge) + Math.abs(unpaired)) return "said";
  if (Math.abs(bonds) === 1 && !charge && !unpaired && f.whole && o.whole && (offValence(f, a) || offValence(o, x))) return "unsaid";
  return "another";
}

/** Whether `f`'s atom `a` can be `o`'s atom `x` as each is written, their neighbours not asked. */
export const oneAtom = (f: Written, o: Written, a: number, x: number): boolean => changeAt(f, o, a, x) !== "another";

/** An atom through which no charge moves: a hydrogen or a halogen, or one with four neighbours, but a P or an S. */
const saturated = (f: Written, a: number) => isH(f.el[a]) || (f.near[a].size > 3 && !["P", "As", "Sb", "S", "Se", "Te"].includes(f.el[a])) || (f.near[a].size === 1 && ["F", "Cl", "Br", "I"].includes(f.el[a]));

/**
 * `o` with its atoms in `order` against `f`: null where the two are one by
 * resonance (the file's header); else the atoms of the first part of it that
 * is not - as far along `level` as the least, where given - and those next
 * to them, for whom it hangs on nobody else.
 */
export function writtenApart(f: Written, o: Written, order: readonly number[], level?: readonly number[]): number[] | null {
  const n = f.el.length;
  const parts = new Array<number>(n).fill(-1);
  const root = (i: number): number => {
    let r = i;
    while (parts[r] !== r) r = parts[r];
    for (let k = i; parts[k] !== r; ) [k, parts[k]] = [parts[k], r];
    return r;
  };
  const join = (a: number, b: number) => {
    for (const x of [a, b]) if (parts[x] < 0) parts[x] = x;
    parts[root(a)] = root(b);
  };
  const changed = f.bonds.filter((b) => o.near[order[b.a]].get(order[b.b]) !== b.order);
  for (const b of changed) join(b.a, b.b);
  const how = f.el.map((_, a) => changeAt(f, o, a, order[a]));
  how.forEach((h, a) => {
    if (h !== "none" && parts[a] < 0) parts[a] = a;
  });
  // (a part with more charge, or less, than it had: one with another that the same system of bonds leads to, where that went, or may have gone - squarate, whose two charges are now at its other two oxygens)
  const grouped = () => {
    const out = new Map<number, number[]>();
    parts.forEach((p, a) => {
      if (p >= 0) (out.get(root(a)) ?? out.set(root(a), []).get(root(a))!).push(a);
    });
    return out;
  };
  const uneven = [...grouped().values()].filter((atoms) => !atoms.some((a) => how[a] === "another") && (!asMuch(f, o, order, atoms) || atoms.some((a) => f.onMetal[a] || how[a] === "unsaid")));
  if (uneven.length > 1) {
    const among = new Set(uneven.flat());
    const seen = new Set<number>();
    for (const atoms of uneven) {
      if (seen.has(atoms[0])) continue;
      const reached = [...atoms];
      for (const a of reached) seen.add(a);
      for (const x of reached)
        for (const y of f.near[x].keys())
          if (!seen.has(y) && !saturated(f, y)) {
            seen.add(y);
            reached.push(y);
          }
      for (const x of reached) if (among.has(x)) join(atoms[0], x);
    }
  }
  const of = new Map([...grouped()].map(([r, atoms]) => [r, { atoms, bonds: [] as { a: number; b: number }[] }]));
  for (const b of changed) of.get(root(b.a))!.bonds.push(b);
  const far = (atoms: readonly number[]) => (level ? Math.max(...atoms.map((a) => level[a])) : 0);
  let worst: number[] | null = null;
  for (const { atoms, bonds } of of.values()) {
    if (onePart(f, o, order, how, atoms, bonds)) continue;
    const round = [...new Set(atoms.flatMap((a) => [a, ...f.near[a].keys()]))];
    if (!worst || far(round) < far(worst)) worst = round;
  }
  return worst;
}

/** Whether these atoms have as much charge in both, and as many unpaired electrons. */
const asMuch = (f: Written, o: Written, order: readonly number[], atoms: readonly number[]): boolean =>
  [f.charge, f.unpaired].every((had, k) => atoms.reduce((s, a) => s + had[a] - [o.charge, o.unpaired][k][order[a]], 0) === 0);

/** Whether one part of a structure written otherwise - its atoms, and the bonds of another order - is the same by resonance. */
function onePart(f: Written, o: Written, order: readonly number[], how: readonly ReturnType<typeof changeAt>[], atoms: readonly number[], bonds: readonly { a: number; b: number }[]): boolean {
  if (atoms.some((a) => how[a] === "another")) return false;
  if (atoms.some((a) => f.onMetal[a] || how[a] === "unsaid")) return true;
  if (!asMuch(f, o, order, atoms)) return false;
  if (atoms.some((a) => how[a] === "said")) return true;
  // (a ring, or rings, and no charge moved: written as aromatic in one of the two, its bonds are either)
  if (bonds.every((b) => f.aromatic.has(pairKey(b.a, b.b)) || o.aromatic.has(pairKey(order[b.a], order[b.b])))) return true;
  if (bonds.length % 4 !== 2) {
    f.huckel ??= huckelBonds(f.el.length, f.bonds);
    if (!bonds.every((b) => f.huckel!.has(pairKey(b.a, b.b)))) return false;
  }
  if (bonds.length < LARGE_RING) return true;
  const on = new Set(atoms);
  if (atoms.some((a) => [...f.near[a].keys()].filter((x) => on.has(x)).length > 2)) return true;
  const long = (w: Written, a: number, b: number) => Math.hypot(...[0, 1, 2].map((d) => w.at[a][d] - w.at[b][d]));
  return bonds.every((b) => Math.abs(long(f, b.a, b.b) - long(o, order[b.a], order[b.b])) <= ANOTHER_BOND);
}
