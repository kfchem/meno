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
 *   an allyl anion or of acetylacetonate change so.
 * - **A charge that is not written**: an atom with a bond too many for the
 *   charge it is written with has one (an amidinium's N of four bonds; the
 *   core says which, ./perception/overBonded), and
 *   so has a carbon that lacks a bond where the carbons' hydrogens are
 *   listed. Any other that lacks a bond has a charge that is not written or
 *   a hydrogen that is not listed, and its bonds are the same: acetate, every
 *   hydrogen listed, is acetic acid without the one of its O-H. There a
 *   hydrogen would have moved, which is another structure, and the bonds'
 *   lengths tell the two apart: an ion's two C-O are as long as each other
 *   and each on one as long, an acid's C=O is shorter than its C-OH by more
 *   than `AS_LONG`. Where the lengths cannot tell - a rough geometry, a
 *   double bond as long as a single one - the bonds stay as they are written,
 *   and so they do at an N that may have such a hydrogen: an imidazole's two
 *   C-N, the one at its N-H and the one at its =N, are too nearly as long.
 *   Such a charge goes with an unpaired electron too, no bond changed: a
 *   radical cation's, at the one N or at the other of a phenylenediamine.
 * - **As much charge in both**, written or not: a quinone is not its
 *   hydroquinone.
 * - **Along the bonds between**: the bonds written otherwise hang together,
 *   from the atom that lost a charge to the one that has it now, or one
 *   system of bonds, no saturated atom in it, leads from the one to the
 *   other - a CH2 is one, its hydrogens listed or not.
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
import { COORDINATION_BOND, implicitHydrogens, mostBonds, setValenceOrder, valencesAt, type Molecule } from "./molecule";
import { orderFromLength } from "./ordersFromGeometry";
import { huckelBonds } from "./perception/aromatic";
import { metal } from "./perception/elements";
import { AROMATIC_BOND, valenceOrders } from "./perception/kekule";
import { overBonded } from "./perception/overBonded";

/** A bond of a large ring is another bond, and not the same written otherwise, where it is longer or shorter by more than this, in angstroms. */
const ANOTHER_BOND = 0.08;
/** The same of the bonds of an atom that has a charge not written or a hydrogen not listed: one bond in two conformers seldom differs by 0.03, an acid's C=O and C-OH by no less than some 0.07 (1.23 and 1.30, in a crystal). */
const AS_LONG = 0.05;
/** A bond's length tells its order where it reads as one of more than this (./ordersFromGeometry `orderFromLength`; a single bond is 1): a C-O of 1.345 angstroms and less. */
const READS = 1.25;
/** From so many atoms on, a ring with no bond across it is asked for its lengths: a benzene's bonds are one whatever a rough geometry has them. */
const LARGE_RING = 10;

/** A structure as written: at each atom its element, charge, unpaired electrons and the sum of its bonds' orders; its neighbours with their bonds' orders. */
export type Written = {
  el: string[];
  charge: number[];
  unpaired: number[];
  sum: number[];
  /** How many bonds it lacks for the charge it is written with: hydrogens that are not listed, or a charge that is not written. */
  lacks: number[];
  /** Which atoms have a bond too many for the charge they are written with (`pastValence`): a charge that is not written. */
  past: boolean[];
  near: Map<number, number>[];
  /** A metal, or an atom on one: not asked. */
  onMetal: boolean[];
  /** Its carbons' hydrogens are listed: one that lacks a bond has a charge. */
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
  const lacks = m.atoms.map((a, i) => implicitHydrogens(el[i], sum[i], charge[i], a.radical, 0));
  const carbons = el.flatMap((e, i) => (e === "C" ? [i] : []));
  const whole = carbons.some((i) => [...near[i].keys()].some((x) => isH(el[x]))) && carbons.every((i) => lacks[i] < 2);
  return {
    el,
    charge,
    unpaired: m.atoms.map((a) => (a.radical ? UNPAIRED[a.radical] : 0)),
    sum,
    lacks,
    past: pastValence(m, bonds, sum),
    near,
    onMetal: near.map((x, i) => metal.has(el[i]) || [...x.keys()].some((y) => metal.has(el[y]))),
    whole,
    at: m.atoms.map((a) => [a.x, a.y, a.z] as const),
    bonds,
    aromatic: new Set(given.flatMap((b) => (b.order === AROMATIC_BOND ? [pairKey(b.a, b.b)] : []))),
  };
}

/**
 * Which atoms have more bonds than they take at the charge and the unpaired electrons they are written with, hydrogens a file states among
 * them: the core's rule (./perception/overBonded) - and besides, by the same table, an N and a B that have as many by the pair the one
 * lends the other. That rule rightly marks neither of an amine-borane's; their bonds, counted, say N(+)-B(-) all the same, and an
 * amidine's N with a borane on it gives its charge up as its double bond goes to the other N.
 */
function pastValence(m: Pick<Molecule, "atoms" | "bonds">, bonds: readonly { a: number; b: number; order: number }[], sum: readonly number[]): boolean[] {
  const drawn = bonds.map((b, i) => (m.bonds[i].order === COORDINATION_BOND ? { ...b, coordination: true } : b));
  // (a valence a file sets: the hydrogens are what its bonds leave of it)
  const left = m.atoms.map((a) => a.valence ?? 0);
  for (const b of drawn) for (const end of [b.a, b.b]) left[end] -= setValenceOrder(b, m.atoms[end].el);
  const atoms = m.atoms.map((a, i) => ({ el: a.el, charge: a.charge, radical: a.radical, hs: a.hCount ?? Math.max(0, left[i]) }));
  const over = overBonded(atoms, drawn);
  return atoms.map((a, i) => over.has(i) || sum[i] + a.hs > (mostBonds(a.el, a.charge, a.radical) ?? Infinity));
}

/** Whether an atom written with this sum of bonds' orders lacks one, or has one too many, for its charge. */
const offValence = (w: Written, i: number): boolean => w.lacks[i] > 0 || w.past[i];

/** Whether `f`'s atom `a` and `o`'s atom `x`, one atom, can be written so in two forms of one structure: `said`, its charge or unpaired electrons change with its bonds; `unsaid`, a charge that is not written does, with them or with an unpaired electron - or a hydrogen that is not listed (`open`). */
function changeAt(f: Written, o: Written, a: number, x: number): "none" | "said" | "unsaid" | "another" {
  if (f.onMetal[a]) return "none";
  const [bonds, charge, unpaired] = [o.sum[x] - f.sum[a], o.charge[x] - f.charge[a], o.unpaired[x] - f.unpaired[a]];
  if (!bonds && !charge && !unpaired) return "none";
  if ((bonds + charge + unpaired) % 2 === 0 && Math.abs(bonds) <= Math.abs(charge) + Math.abs(unpaired)) return "said";
  if (Math.abs(bonds) === 1 && !charge && !unpaired && (offValence(f, a) || offValence(o, x))) return "unsaid";
  // (an electron of its pair given up, and the charge that leaves not written: unpaired and past its valence in the one, neither in the other)
  if (!bonds && !charge && unpaired === Number(o.past[x]) - Number(f.past[a])) return "unsaid";
  return "another";
}

/** Whether an atom that changes `unsaid` may have a hydrogen that is not listed, and not a charge: none where it has a bond too many in one of the two, nor a carbon where the carbons' hydrogens are listed. */
const open = (f: Written, o: Written, a: number, x: number): boolean => !f.past[a] && !o.past[x] && !(f.el[a] === "C" && f.whole && o.whole);

/** Whether `f`'s atom `a` can be `o`'s atom `x` as each is written, their neighbours not asked. */
export const oneAtom = (f: Written, o: Written, a: number, x: number): boolean => changeAt(f, o, a, x) !== "another";

/** Whether atoms exchanged so, `way[a]` in the place of `a`, take a charge that is not written, or a hydrogen that is not listed, to another atom: what the lengths of another geometry of it may say or not. */
export const unsaidMoves = (f: Written, way: readonly number[]): boolean => way.some((x, a) => changeAt(f, f, a, x) === "unsaid");

/** An atom through which no charge moves: a hydrogen or a halogen, or one with four neighbours - hydrogens that are not listed too -, but a P or an S. */
const saturated = (f: Written, a: number) => isH(f.el[a]) || (f.near[a].size + f.lacks[a] > 3 && !["P", "As", "Sb", "S", "Se", "Te"].includes(f.el[a])) || (f.near[a].size === 1 && ["F", "Cl", "Br", "I"].includes(f.el[a]));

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
  const uneven = [...grouped().values()].filter((atoms) => !atoms.some((a) => how[a] === "another") && (!asMuch(f, o, order, how, atoms) || atoms.some((a) => f.onMetal[a])));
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

/** Whether these atoms have as much charge in both, and as many unpaired electrons: a charge that is not written read from the bonds. */
function asMuch(f: Written, o: Written, order: readonly number[], how: readonly ReturnType<typeof changeAt>[], atoms: readonly number[]): boolean {
  let [charge, carbons, unpaired] = [0, 0, 0];
  for (const a of atoms) {
    const x = order[a];
    charge += o.charge[x] - f.charge[a];
    unpaired += o.unpaired[x] - f.unpaired[a];
    if (how[a] !== "unsaid") continue;
    const more = o.sum[x] - f.sum[a];
    if (!more) {
      charge += Number(o.past[x]) - Number(f.past[a]);
      continue;
    }
    const [valence] = valencesAt(f.el[a]);
    // (a bond more is a charge more, at an O, an N, a sulfide's S; past the element's own valence and one, a charge less - a
    //  sulfoxide's S=O of its S(+)-O(-) -, and at a B; at a carbon, a cation's or an anion's, either, and the same at all)
    if (valence === 4) carbons += more;
    else charge += f.el[a] === "B" || Math.max(f.sum[a], o.sum[x]) > valence + 1 ? -more : more;
  }
  return !unpaired && Math.abs(charge) === Math.abs(carbons);
}

/** How long a bond is, in angstroms. */
const long = (w: Written, a: number, b: number) => Math.hypot(...[0, 1, 2].map((d) => w.at[a][d] - w.at[b][d]));

/** Whether one part of a structure written otherwise - its atoms, and the bonds of another order - is the same by resonance. */
function onePart(f: Written, o: Written, order: readonly number[], how: readonly ReturnType<typeof changeAt>[], atoms: readonly number[], bonds: readonly { a: number; b: number }[]): boolean {
  if (atoms.some((a) => how[a] === "another")) return false;
  if (atoms.some((a) => f.onMetal[a])) return true;
  if (!asMuch(f, o, order, how, atoms)) return false;
  // (a bond written as aromatic in one of the two is either there: a ring's, a carboxylate's)
  if (bonds.every((b) => f.aromatic.has(pairKey(b.a, b.b)) || o.aromatic.has(pairKey(order[b.a], order[b.b])))) return true;
  const within = (most: number) => bonds.every((b) => Math.abs(long(f, b.a, b.b) - long(o, order[b.a], order[b.b])) <= most);
  const asked = new Set(atoms.filter((a) => how[a] === "unsaid" && open(f, o, a, order[a])));
  if (asked.size) {
    // (an N that may have an H that is not listed: no length tells an azole's N-H from its =N, their bonds 0.01 to 0.045 A apart)
    if ([...asked].some((a) => f.el[a] === "N")) return false;
    const told = (w: Written, a: number, b: number) => (orderFromLength(w.el[a], w.el[b], long(w, a, b)) ?? 1) > READS;
    return within(AS_LONG) && bonds.every((b) => !(asked.has(b.a) || asked.has(b.b)) || (told(f, b.a, b.b) && told(o, order[b.a], order[b.b])));
  }
  if (atoms.some((a) => how[a] !== "none")) return true;
  if (bonds.length % 4 !== 2) {
    f.huckel ??= huckelBonds(f.el.length, f.bonds);
    if (!bonds.every((b) => f.huckel!.has(pairKey(b.a, b.b)))) return false;
  }
  if (bonds.length < LARGE_RING) return true;
  const on = new Set(atoms);
  if (atoms.some((a) => [...f.near[a].keys()].filter((x) => on.has(x)).length > 2)) return true;
  return within(ANOTHER_BOND);
}
