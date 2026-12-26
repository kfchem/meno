/**
 * The two ends of an allyl bound to a metal by its three carbons (eta-3), as Meno reads and compares them.
 *
 * A group on an end carbon is syn - on the side of the middle carbon's hydrogen or group, across the bond between the two carbons from the
 * other end - or anti, on the other end's side. The bonds of a bound allyl are part double, so a group does not change side by turning
 * about them, and the two are two compounds: syn- and anti-(1-methylallyl)palladium. The two ends are alike but for their groups, however
 * the three bonds are drawn, so a 1-methylallyl is one ligand from whichever end it is written.
 *
 * - Bound so (`allylsBound`): three carbons in a chain, its ends not joined, all of them on one metal and no fourth atom beside them on
 *   it - by one multi-centre bond (its star, `pi`), by a line to each, or by a line to one end and a bond to the middle of the double bond
 *   of the other two. A diene, a cyclopentadienyl, an arene and an allyl on no metal are none.
 * - The side of a group (`allylSides`) is read from where the atoms are, on the page or with depth: by the turn of the group about the
 *   end's bond to the middle, against the other end's. Within about twelve degrees of the line of that bond, or square to the plane of the
 *   three, it is on neither side. Of an end with a hydrogen or a second group drawn, the one that is on a side tells the other's; two on one
 *   side tell nothing. Nor does an end with a wavy bond to a group of it, wherever the group is, or its bond to the middle a double bond
 *   of either configuration: as of a double bond (./stereo/from2d). What is not told is not given: never one of the two.
 * - Drawn, an end whose side is not given has its group at the usual angle on a wavy bond (`allylEndsWavy`), as a double bond's is
 *   (layout2d `unspecifiedDoubles`; Brecher 2006, ST-4.4).
 * - As identity compares them (`allylsShared`): the ligand on its star, its two bonds of one kind, a charge drawn on an end the middle's;
 *   and the bond to each group of an end says its side (`ChemBond.allyl`) where that sets something - not where the end's bond is in a
 *   ring that holds it (cyclohexenyl: anti by its ring), nor where the end's two groups are alike (the methyls of a 3-methylbut-2-enyl).
 *   An allyl with a centre's configuration given at one of its carbons is left as it is drawn: which face its metal is on is said by that.
 */
import * as ownMath from "../../ownMath";
import { AROMATIC } from "./aromatic";
import { elementOf } from "./chalcogenEnds";
import { transitionMetal } from "./elements";
import type { ChemBond } from "./graph";
import { alikeIn } from "./stereo/alike";
import { inSmallRing } from "./stereo/candidates";
import type { CisTrans } from "./stereo/types";
import type { SymmetryInput } from "./symmetry";

export type AllylSide = "syn" | "anti";
/** An allyl bound by its three carbons: its metal, the chain - an end, the middle, the other end - and the star it is bound through, where one stands for all three. */
export type BoundAllyl = { metal: number; chain: readonly [number, number, number]; star?: number };
/** (`either`: a wavy bond, or a double bond of either configuration - ./stereo/from2d `DrawnBond`.) */
type Bound = { atoms: readonly { el: string; pi?: readonly number[] }[]; bonds: readonly { a: number; b: number; order: number; either?: boolean }[] };

/** The neighbours of each atom. */
function aroundOf(g: Bound): number[][] {
  const around: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    if (b.a === b.b) continue;
    around[b.a].push(b.b);
    around[b.b].push(b.a);
  }
  return around;
}

/** Each allyl of `g` bound to a metal by its three carbons. */
export function allylsBound(g: Bound): BoundAllyl[] {
  const metals = g.atoms.flatMap((a, i) => (transitionMetal.has(elementOf(a.el)) ? [i] : []));
  if (!metals.length) return [];
  const around = aroundOf(g);
  const carbon = (i: number) => elementOf(g.atoms[i].el) === "C";
  return metals.flatMap((metal) => {
    // (every atom of a ligand the metal is on, through a star or by a line)
    const on = new Set(around[metal].flatMap((d) => g.atoms[d].pi ?? (transitionMetal.has(elementOf(g.atoms[d].el)) ? [] : [d])));
    const seen = new Set<number>();
    return [...on].flatMap((from): BoundAllyl[] => {
      if (seen.has(from)) return [];
      const run = new Set([from]);
      for (const i of run) for (const j of around[i]) if (on.has(j)) run.add(j);
      for (const i of run) seen.add(i);
      if (run.size !== 3 || ![...run].every(carbon)) return [];
      const middle = [...run].filter((i) => around[i].filter((j) => run.has(j)).length === 2);
      const pi = around[metal].filter((d) => g.atoms[d].pi?.some((i) => run.has(i)));
      const lines = around[metal].filter((d) => run.has(d));
      // (three lines, a star for all, or a line and a star for two: no star of another ligand's, none on two metals)
      if (middle.length !== 1 || pi.length > 1 || pi.some((d) => around[d].length !== 1)) return [];
      const ends = [...run].filter((i) => i !== middle[0]).sort((p, q) => p - q);
      if (!pi.length && lines.length !== 3) return [];
      return [{ metal, chain: [ends[0], middle[0], ends[1]], ...(pi.length && g.atoms[pi[0]].pi!.length === 3 ? { star: pi[0] } : {}) }];
    });
  });
}

type Place = { x: number; y: number; z?: number };
/** The least a group stands off the line of the end's bond to the middle, as a sine (about twelve degrees), to be on a side of it. */
export const OFF_LINE = 0.2;
/** The least of its turn from square to the plane of the three carbons, as a cosine (about twenty degrees), to be on a side. */
const OFF_SQUARE = 0.34;

/** On which side of the bond from an allyl's `end` to its `middle` the atom at `group` is, against its `other` end: null on neither. */
export function sideAt(end: Place, middle: Place, other: Place, group: Place): AllylSide | null {
  const from = (p: Place, q: Place) => [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)];
  const long = (v: readonly number[]) => ownMath.hypot(ownMath.hypot(v[0], v[1]), v[2]);
  const dot = (u: readonly number[], v: readonly number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const axis = from(end, middle);
  const l = long(axis);
  if (l < 1e-9) return null;
  // (each arm square to the bond, and how much of it that is)
  const arm = (v: readonly number[]) => {
    const along = dot(v, axis) / (l * l);
    const off = v.map((x, k) => x - along * axis[k]);
    return long(v) < 1e-9 || long(off) < OFF_LINE * long(v) ? null : off;
  };
  const [g, o] = [arm(from(end, group)), arm(from(middle, other))];
  if (!g || !o) return null;
  const turn = dot(g, o) / (long(g) * long(o));
  return Math.abs(turn) < OFF_SQUARE ? null : turn > 0 ? "anti" : "syn";
}

/** The groups on an allyl's `end`, its hydrogens drawn with them: each one's bond, by its place, and its atom. */
const groupsOn = (g: Bound, metal: number, end: number, middle: number): { k: number; i: number }[] =>
  g.bonds.flatMap((b, k) => {
    const i = b.a === end ? b.b : b.b === end ? b.a : -1;
    return i < 0 || i === end || i === middle || i === metal || g.atoms[i].pi ? [] : [{ k, i }];
  });

/** The side of each group on an end of each allyl of `g`, its atoms at `at`: by the group's bond, where the drawing tells it. */
export function allylSides(g: Bound, at: (i: number) => Place): Map<number, AllylSide> {
  const out = new Map<number, AllylSide>();
  const allyls = allylsBound(g);
  if (!allyls.length) return out;
  const opposite = (s: AllylSide | null): AllylSide | null => (s === "syn" ? "anti" : s === "anti" ? "syn" : null);
  for (const { metal, chain } of allyls)
    for (const [end, middle, other] of [chain, [chain[2], chain[1], chain[0]] as const]) {
      const groups = groupsOn(g, metal, end, middle).map(({ k, i }) => ({ k, side: sideAt(at(end), at(middle), at(other), at(i)) }));
      if (!groups.length || groups.length > 2) continue;
      if (groups.some(({ k }) => g.bonds[k].either) || g.bonds.some((b) => b.either && ((b.a === end && b.b === middle) || (b.b === end && b.a === middle)))) continue;
      const [p, q] = groups;
      if (!q) {
        if (p.side) out.set(p.k, p.side);
        continue;
      }
      if (p.side === q.side) continue;
      out.set(p.k, p.side ?? opposite(q.side)!);
      out.set(q.k, q.side ?? opposite(p.side)!);
    }
  return out;
}

/** The cis or trans the `sides` give the double bond drawn at an allyl's end, by the bond's place: of a group of the end that is no hydrogen, against the other end. */
export function allylDoubles(g: Bound, sides: ReadonlyMap<number, AllylSide>): Map<number, CisTrans> {
  const out = new Map<number, CisTrans>();
  for (const { chain } of allylsBound(g))
    for (const [end, middle, other] of [chain, [chain[2], chain[1], chain[0]] as const]) {
      const double = g.bonds.findIndex((b) => b.order === 2 && ((b.a === end && b.b === middle) || (b.a === middle && b.b === end)));
      const group = g.bonds.flatMap((b, k) => {
        const i = b.a === end ? b.b : b.b === end ? b.a : -1;
        return i >= 0 && sides.has(k) && elementOf(g.atoms[i].el) !== "H" ? [{ i, side: sides.get(k)! }] : [];
      })[0];
      if (double >= 0 && group) out.set(double, { refs: g.bonds[double].a === end ? [group.i, other] : [other, group.i], cis: group.side === "anti" });
    }
  return out;
}

/**
 * `g` as it is laid out: a double bond drawn at an allyl's end whose side is to be drawn open (`allylEndsWavy`) trans, as at a syn end -
 * where its wavy bond goes - so that the whole is laid out round the group's place, not turned to it after.
 */
export function allylEndsLaid<G extends Bound & { bonds: readonly ChemBond[] }>(g: G, sides: ReadonlyMap<number, AllylSide>, centres: ReadonlySet<number>, stated: ReadonlySet<number>): G {
  const open = allylDoubles(g, new Map([...allylEndsWavy(g, sides, centres, stated).keys()].map((k) => [k, "syn" as const])));
  return open.size ? { ...g, bonds: (g.bonds as readonly ChemBond[]).map((b, k) => (open.has(k) ? { ...b, stereo: open.get(k)! } : b)) } : g;
}

/** `g` with each allyl bound to a metal in the one form identity compares it in (see the file's header); `g` itself where none is. */
export function allylsShared(g: SymmetryInput): SymmetryInput {
  const allyls = allylsBound(g);
  if (!allyls.length) return bare(g);
  let atoms = [...g.atoms];
  let bonds = [...g.bonds];
  let { arrangements, shaped } = g;
  const kept = new Set<ChemBond>(sidesSetting(g, allyls).flatMap((x) => x.groups));
  for (const { metal, chain, star } of allyls) {
    const [p, m, q] = chain;
    const own = (b: ChemBond) => (b.a === m && (b.b === p || b.b === q)) || (b.b === m && (b.a === p || b.a === q));
    if (chain.some((i) => atoms[i].tetra)) continue;
    const charge = (atoms[p].charge ?? 0) + (atoms[m].charge ?? 0) + (atoms[q].charge ?? 0);
    atoms = atoms.map((a, i) => (i === m ? { ...a, charge } : i === p || i === q ? { ...a, charge: 0 } : a));
    bonds = bonds.map((b) => (own(b) ? (({ stereo: _side, ...rest }) => ({ ...rest, order: AROMATIC }))(b) : b));
    if (star != null) continue;
    // (its lines, and a star of its double bond's, for one star of all three)
    const half = atoms.findIndex((a) => a.pi?.length === 2 && a.pi.every((i) => chain.includes(i)));
    const lined = (b: ChemBond) => (b.a === metal && chain.includes(b.b)) || (b.b === metal && chain.includes(b.a));
    bonds = bonds.filter((b) => !lined(b));
    if (half >= 0) atoms[half] = { ...atoms[half], pi: [...chain] };
    else {
      bonds.push({ a: metal, b: atoms.length, order: 1 });
      atoms.push({ el: "*", hs: 0, pi: [...chain] });
    }
    // (which donors are across said of the three as three donors: nothing, of one)
    const names = (ds: readonly number[]) => ds.some((d) => chain.includes(d) || d === half);
    arrangements = arrangements?.filter((x) => x.metal !== metal || !names(x.pairs.flat()));
    shaped = shaped?.filter((x) => x.metal !== metal || !names(x.sites));
  }
  return { ...bare({ ...g, atoms, bonds }, kept), ...(arrangements ? { arrangements } : {}), ...(shaped ? { shaped } : {}) };
}

/** The ends of `allyls` a side can say something at - with a group, its bond in no small ring, its two groups unlike -, and the bonds to their groups that say one. */
function sidesSetting(g: SymmetryInput, allyls: readonly BoundAllyl[]): { end: number; groups: ChemBond[] }[] {
  return allyls.flatMap(({ metal, chain: [p, m, q], star }) => {
    // (a ring as the ligand has it: none closed by its lines to the metal)
    const free = { atoms: g.atoms, bonds: g.bonds.filter((b) => b.a !== metal && b.b !== metal) };
    return [p, q].flatMap((end) => {
      const at = free.bonds.findIndex((b) => (b.a === end && b.b === m) || (b.b === end && b.a === m));
      const all = free.bonds.filter((b) => (b.a === end || b.b === end) && b.a !== b.b && b.a !== m && b.b !== m && b.a !== star && b.b !== star);
      if (!all.length || inSmallRing(free, at) || groupsAlike(g, end, all)) return [];
      return [{ end, groups: all.filter((b) => b.allyl) }];
    });
  });
}

/** The end carbons of `g`'s allyls a side sets something at, given or not: each group's `sides` read (`allylSides`), by its bond's place. */
export function allylEndsSet(g: Bound & { bonds: readonly ChemBond[] }, sides: ReadonlyMap<number, AllylSide>): Set<number> {
  const said = { atoms: g.atoms, bonds: g.bonds.map((b, k) => (sides.has(k) ? { ...b, allyl: sides.get(k)! } : b)) } as SymmetryInput;
  return new Set(sidesSetting(said, allylsBound(g)).map((x) => x.end));
}

/**
 * The bonds to draw wavy where an allyl's end is not given a side in `g`, by their places, each with its end's carbon, where the wavy line
 * starts: the bond to the end's group, its hydrogens aside; of two, both. One drawn wavy already says it. A wavy bond says as much of
 * what is at its other end (./stereo/from2d), so there is none to an atom in `stated` - a centre, or an end of a double bond, whose
 * configuration is given - nor one that has a side, nor to another allyl's end that has one, and none at an allyl with such a centre at one of its carbons
 * (`centres`): an end with no other group is drawn with it straight on.
 */
export function allylEndsWavy(g: Bound & { bonds: readonly ChemBond[] }, sides: ReadonlyMap<number, AllylSide>, centres: ReadonlySet<number>, stated: ReadonlySet<number>): Map<number, number> {
  const out = new Map<number, number>();
  const set = allylEndsSet(g, sides);
  const sided = new Set([...sides.keys()].flatMap((k) => [g.bonds[k].a, g.bonds[k].b]));
  for (const { metal, chain } of allylsBound(g)) {
    if (chain.some((i) => centres.has(i))) continue;
    for (const end of [chain[0], chain[2]]) {
      const on = groupsOn(g, metal, end, chain[1]);
      if (!set.has(end) || on.some(({ k }) => g.bonds[k].either)) continue;
      const heavy = on.filter(({ i }) => elementOf(g.atoms[i].el) !== "H");
      for (const { k, i } of heavy.length ? heavy : on) if (g.bonds[k].order === 1 && !centres.has(i) && !stated.has(i) && !sided.has(i)) out.set(k, end);
    }
  }
  return out;
}

/** The end carbons of `g`'s allyls a side sets something at and none is given: not of an allyl with a centre given at one of its carbons, which is left as it is drawn. */
export function allylEndsOpen(g: SymmetryInput): number[] {
  const allyls = allylsBound(g).filter(({ chain }) => !chain.some((i) => g.atoms[i].tetra));
  return sidesSetting(g, allyls).flatMap((x) => (x.groups.length ? [] : [x.end]));
}

/** Whether the two groups on `end` are alike, their own sides aside: which of them is syn then sets nothing. */
function groupsAlike(g: SymmetryInput, end: number, groups: readonly ChemBond[]): boolean {
  if (groups.length !== 2) return false;
  const [x, y] = groups.map((b) => (b.a === end ? b.b : b.a));
  const plain = { ...g, bonds: g.bonds.map((b) => (groups.includes(b) ? unsided(b) : b)) };
  return alikeIn(plain)
    .pairs(end)
    .some((pair) => pair.includes(x) && pair.includes(y));
}

const unsided = ({ allyl: _allyl, ...b }: ChemBond): ChemBond => b;
/** `g` with no side said but by the bonds `kept`. */
const bare = (g: SymmetryInput, kept?: ReadonlySet<ChemBond>): SymmetryInput => (g.bonds.some((b) => b.allyl && !kept?.has(b)) ? { ...g, bonds: g.bonds.map((b) => (b.allyl && !kept?.has(b) ? unsided(b) : b)) } : g);
