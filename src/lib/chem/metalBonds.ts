/**
 * Which of the atoms standing near enough to a metal it is bonded to
 * (docs/FILE-IO.md, *Bonds by distance*). A metal's radius is large:
 * a calcium's reach to a carbon is 2.95 Å, and a carboxylate that holds it
 * by both oxygens has its carbon at 2.8. By distance alone that carbon is
 * bonded too; by chemistry it is not. So of the pairs within reach
 * (`pairsInReach`, src/utils/structureParsers), those of a metal with an
 * atom that has nothing to bind it with where it stands are left out.
 *
 * What binds, by the names ligands are given (IUPAC, Nomenclature of
 * Inorganic Chemistry, Recommendations 2005, IR-9.2.4.2, kappa: the atoms
 * bound one by one; IR-9.2.4.3, eta: those bound together, side by side):
 *
 * - An atom with a lone pair or a charge of its own, O, N, S, P, a halide;
 *   a carbonyl's, an alkyl's, an aryl's, a carbene's carbon; every carbon of
 *   a ring or a C=C bound by its face. Any of them within reach, as before.
 * - Not a carbon, a nitrogen or a boron with four bonds of its own: no
 *   place is left. An ethyl's far carbon beside a titanium, the carbon
 *   opposite the metal in a metallacyclobutane, a borohydride's boron (its
 *   hydrogens bind; where the metal reaches none of them - they stand at the
 *   edge of its reach, or are set too near the boron, as X-rays do - it is
 *   bonded to the boron, and does not fall off). A carbon with boron among its neighbours may be a
 *   carborane's, which has more than four and binds by its open face: kept.
 * - Not a heavier atom with four bonds of its own, one of them to an atom
 *   the metal is bonded to: a phosphate's P, a sulfate's S, a silylamide's
 *   Si, a perchlorate's Cl.
 * - Not the atom between two the metal is bonded to, where the metal lies in
 *   the plane of the three: the middle of a chelate's bite - a carboxylate's
 *   or an amidinate's C, a nitrate's N (the bidentate carboxylate: G. B.
 *   Deacon, R. J. Phillips, Coord. Chem. Rev. 33, 227 (1980); its distances
 *   in proteins: M. M. Harding, Acta Cryst. D55, 1432 (1999)). An allyl's
 *   middle carbon has the metal over its plane, not in it: kept. So is a
 *   propargyl's, in the plane but no farther off than both its neighbours.
 *   Over a carboxylate's plane the metal is bonded to its oxygens still, not
 *   to its carbon: there the face is a ring's or a longer chain's alone. With
 *   one O, N or S beside it, at the chain's end - thioacrolein's, a
 *   1-azaallyl's - it is the chain's while it stands near enough (`OVER_CHAIN`).
 * - Not the carbon of a carboxylate, a carbonate or an amide, nor the N of a
 *   nitrate, behind the one O or N that binds.
 *   Such a carbon between two of them that is not flat, its fourth place
 *   open toward the metal, is a carbanion's, as in 2-lithio-1,3-dithiane:
 *   bonded within reach, where the file gives its hydrogens.
 * - Not the carbon behind the O or N that binds, a carbonyl's or an
 *   alcohol's, unless it stands at a bond's length itself, as in an
 *   eta-2 ketone or acyl, or is one of a ring's bound by its face (a
 *   pyrrolyl's).
 * - Not a hydrogen on carbon, nitrogen, oxygen or another nonmetal that
 *   makes no bridge by it: a water's, an amine's. An agostic C-H, the metal
 *   drawing on a bond that stays carbon's (M. Brookhart, M. L. H. Green, G.
 *   Parkin, Proc. Natl. Acad. Sci. USA 104, 6908 (2007)), is among them: no
 *   bond is drawn, neither to its hydrogen nor to its carbon. A hydride's, a
 *   bridging one's between metals or on boron, a silane's Si-H and a
 *   dihydrogen's hydrogens are bonded.
 *
 * Three things distance against the radii gets wrong are settled first
 * (`atMetals`), and what no distance settles is told (`leftOpen`):
 *
 * - A manganese's long bonds to oxygen. High-spin Mn(III) has two of its six
 *   drawn out, and Mn(II)'s are all long: `LONGEST`.
 * - H2 side on to a metal, its bond longer than free H2's: one ligand, not
 *   two hydrides. Between the two the hydrogens' distance says neither.
 * - Two alkali metals each beside an atom that takes its one electron, an O,
 *   N or a halide: two ions, however near - two sites of one potassium in a
 *   crystal, the sodiums of an alkoxide's cube. With none, as in K2, bonded.
 *
 * Any other metal to metal is by distance alone. What a file states of its bonds is
 * not asked of this at all. Where a file leaves its hydrogens out, an atom's
 * bonds of its own are those to the atoms it does give: an ethyl's far
 * carbon cannot then be told from an ethene's, and is bonded.
 */
import * as ownMath from "../ownMath";
import { metal } from "./perception/elements";

/** The nonmetals a hydrogen can be on and bind a metal too: B-H-M and Si-H-M bridges, H2 side on. On any other, it is that atom's alone. */
const BRIDGES_BY_HYDROGEN: ReadonlySet<string> = new Set(["H", "B", "Si", "Ge"]);
/** The elements with four places and no more. */
const FOUR_PLACES: ReadonlySet<string> = new Set(["B", "C", "N"]);
/** The atoms two of which, with a third neighbour, leave a carbon (a nitrogen, a sulfur) no place of its own: carboxylate, amide, carbonate, nitrate, sulfite. */
const HETERO: ReadonlySet<string> = new Set(["N", "O", "F", "S", "Cl", "Se", "Br", "Te", "I"]);
/**
 * How many times their radii together two atoms stand apart in a whole
 * bond, at most. Of the bonds of the 1,437 molecules that `BOND_REACH`
 * (src/utils/structureParsers) was measured over, all but 12 lie within it.
 * A bond longer than this is one being made or broken, and takes no place
 * yet: a methyl passing from iodine to palladium is drawn on both.
 */
export const WHOLE_BOND = 1.1;
/**
 * How far out of the plane of an atom and two of its neighbours a metal
 * stands, at least, that is bound by that face: half its distance from the
 * atom, 30 degrees. In the plane, 0, for a chelate's bite; 54 degrees for
 * ferrocene's rings (Fe 1.66 Å from the centre of a ring of radius 1.21), 39
 * for the widest ring on a small metal, titanium's C8H8 (1.46 and 1.83).
 */
export const FACE = 0.5;
/**
 * How many times their radii together the metal stands, at most, from the
 * carbon between a bound chain's last O, N or S and its next carbon. The
 * middle carbon of a 1-azaallyl on zirconium, samarium or potassium stands
 * at 1.11 to 1.13, past `WHOLE_BOND`: inferred from usual bond lengths, not
 * measured over structures.
 */
const OVER_CHAIN = 1.15;

/** The metals with one electron to give, group 1. */
const ALKALI: ReadonlySet<string> = new Set(["Li", "Na", "K", "Rb", "Cs"]);

/**
 * The longest bonds given at a metal past the reach its radii set, in
 * ångströms. Mn-O: high-spin Mn(III)'s two long ones, at 2.10 to 2.21 where its
 * other four are at 1.92 to 1.99, and Mn(II)'s, 2.24 in the mean, lie
 * within it; the radii reach 2.18. H-H, both on one metal: below 1.0 a
 * dihydrogen's, from there to 1.6 an elongated one's or two hydrides (S.
 * Dutta, C. R. Chim. 14, 1029 (2011)).
 */
const LONGEST = { MnO: 2.3, HH: 1.0 } as const;
/**
 * How far past those a distance is said to be left open, in ångströms. Mn-O:
 * 0.41 more, where a bond has a third of its strength (it falls by e in 0.37,
 * as ./metalSites has it) - inferred from that, not measured over structures.
 */
const OPEN_TO = { MnO: LONGEST.MnO + 0.41, HH: 1.6 } as const;

const kindOf = (p: string, q: string): keyof typeof LONGEST | null =>
  p === "H" && q === "H" ? "HH" : (p === "Mn" && q === "O") || (p === "O" && q === "Mn") ? "MnO" : null;

/** The longest bond given between a `p` and a `q` at a metal past the reach their radii set (`LONGEST`), where there is one. */
export const longestAtMetal = (p: string, q: string): number | null => (kindOf(p, q) ? LONGEST[kindOf(p, q)!] : null);

/** A distance that says neither a bond nor none: the two atoms, by index, and how far apart they stand, in ångströms. */
export type OpenDistance = { a: number; b: number; d: number };

/** Each manganese with each oxygen, and each two hydrogens on one metal and on nothing else, no pair of `pairs`, that stand up to `OPEN_TO` apart. */
function longAtMetals(pairs: readonly number[], xyz: ArrayLike<number>, els: readonly string[]): OpenDistance[] {
  const mn: number[] = [];
  const oxygens: number[] = [];
  let metals = false;
  els.forEach((el, i) => {
    metals ||= metal.has(el);
    if (el === "Mn") mn.push(i);
    else if (el === "O") oxygens.push(i);
  });
  if (!metals) return [];
  const known = new Set<string>();
  const on = new Map<number, number[]>();
  const held = new Set<number>();
  for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]];
    if (els[a] === "Mn" || els[b] === "Mn" || (els[a] === "H" && els[b] === "H")) known.add(`${a} ${b}`);
    for (const [h, o] of [[a, b], [b, a]]) {
      if (els[h] !== "H" || els[o] === "H") continue;
      if (metal.has(els[o])) on.set(o, [...(on.get(o) ?? []), h]);
      else held.add(h);
    }
  }
  const out = new Map<string, OpenDistance>();
  const add = (p: number, q: number, most: number) => {
    const [a, b] = p < q ? [p, q] : [q, p];
    const d = ownMath.hypot(xyz[3 * a] - xyz[3 * b], xyz[3 * a + 1] - xyz[3 * b + 1], xyz[3 * a + 2] - xyz[3 * b + 2]);
    if (d <= most && d > 0.5 && !known.has(`${a} ${b}`)) out.set(`${a} ${b}`, { a, b, d });
  };
  for (const m of mn) for (const o of oxygens) add(m, o, OPEN_TO.MnO);
  for (const hs of on.values()) {
    const own = hs.filter((h) => !held.has(h));
    own.forEach((h, i) => own.slice(i + 1).forEach((g) => add(h, g, OPEN_TO.HH)));
  }
  return [...out.values()].sort((p, q) => p.a - q.a || p.b - q.b);
}

/** `pairs` with the bonds at a metal longer than its radii reach (`LONGEST`), and without those between two alkali metal ions: the list given where there is neither. */
export function atMetals(pairs: number[], xyz: ArrayLike<number>, els: readonly string[]): number[] {
  const long = longAtMetals(pairs, xyz, els).filter(({ a, b, d }) => d <= longestAtMetal(els[a], els[b])!);
  const given = new Set<number>();
  let two = false;
  for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]];
    if (ALKALI.has(els[a]) && ALKALI.has(els[b])) two = true;
    else if (ALKALI.has(els[a]) && HETERO.has(els[b])) given.add(a);
    else if (ALKALI.has(els[b]) && HETERO.has(els[a])) given.add(b);
  }
  if (!long.length && !(two && given.size)) return pairs;
  const all: [number, number][] = long.map(({ a, b }) => [a, b]);
  for (let k = 0; k < pairs.length; k += 2) if (!(given.has(pairs[k]) && given.has(pairs[k + 1]) && ALKALI.has(els[pairs[k]]) && ALKALI.has(els[pairs[k + 1]]))) all.push([pairs[k], pairs[k + 1]]);
  return all.sort((p, q) => p[0] - q[0] || p[1] - q[1]).flat();
}

/** The distances at a metal that say neither a bond nor none, of atoms bonded by distance as `pairs` has them. */
export const leftOpen = (pairs: readonly number[], xyz: ArrayLike<number>, els: readonly string[]): OpenDistance[] =>
  longAtMetals(pairs, xyz, els).filter(({ a, b, d }) => d > longestAtMetal(els[a], els[b])!);

/**
 * The pairs of atoms within reach (`pairs`, two indices in turn), those of a
 * metal with an atom that does not bind it left out: the list given where
 * there is none. `radii` are the atoms' single-bond radii.
 */
export function withoutUnbound(pairs: number[], xyz: ArrayLike<number>, els: readonly string[], radii: ArrayLike<number>): number[] {
  const isMetal = (i: number) => metal.has(els[i]);
  // (each atom beside a metal, not a metal itself: its metals and its other neighbours. None made for a molecule without a metal)
  const beside = new Map<number, { metals: number[]; others: number[] }>();
  for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]];
    if (isMetal(a) === isMetal(b)) continue;
    const [m, e] = isMetal(a) ? [a, b] : [b, a];
    const known = beside.get(e);
    if (known) known.metals.push(m);
    else beside.set(e, { metals: [m], others: [] });
  }
  if (!beside.size) return pairs;
  for (let k = 0; k < pairs.length; k += 2) {
    const [a, b] = [pairs[k], pairs[k + 1]];
    if (isMetal(a) || isMetal(b)) continue;
    beside.get(a)?.others.push(b);
    beside.get(b)?.others.push(a);
  }

  /** How far apart two atoms stand, against their radii together. */
  const stretch = (a: number, b: number) =>
    ownMath.hypot(xyz[3 * a] - xyz[3 * b], xyz[3 * a + 1] - xyz[3 * b + 1], xyz[3 * a + 2] - xyz[3 * b + 2]) / (radii[a] + radii[b]);

  const heldBy = (m: number, a: number) => beside.get(a)?.metals.includes(m) ?? false;
  /** Whether atom `a`, one `m` is near, has another beside `e` that it is near: one of a ring's or a chain's, all of them by the metal. */
  const goesOn = (m: number, a: number, e: number) => beside.get(a)!.others.some((o) => o !== e && els[o] !== "H" && heldBy(m, o));

  // (a file that leaves its hydrogens out does not say whether a carbon of three neighbours has a place left)
  const hydrogens = els.includes("H");
  const binds = (m: number, e: number, others: readonly number[]): boolean => {
    const el = els[e];
    if (el === "H") return others.every((o) => BRIDGES_BY_HYDROGEN.has(els[o]));
    const held = others.filter((o) => els[o] !== "H" && heldBy(m, o)).sort((x, y) => stretch(m, x) - stretch(m, y));
    const places = others.filter((o) => els[o] === "H" || stretch(e, o) <= WHOLE_BOND).length;
    if (places >= 4 && !others.some((o) => els[o] === "B") && (el === "B" ? others.some((o) => heldBy(m, o)) : FOUR_PLACES.has(el) || held.length)) return false;
    const far = stretch(m, e);
    const hetero = others.filter((o) => HETERO.has(els[o]));
    if (held.length >= 2) {
      const [p, q] = held;
      const chain = !hetero.some((o) => held.includes(o)) || (goesOn(m, p, e) && goesOn(m, q, e));
      if ((chain || (far <= OVER_CHAIN && !(HETERO.has(els[p]) && HETERO.has(els[q])))) && outOfPlane(xyz, m, e, p, q) >= FACE) return true;
      if (far > stretch(m, q)) return false;
    }
    /** Whether it stands behind an O, N or S of its own: nearer to the metal, that one is within reach too. */
    const behind = hetero.some((o) => stretch(m, o) < far);
    if (others.length >= 3 && hetero.length >= 2 && (behind || (el === "C" && far > WHOLE_BOND && !(hydrogens && openTo(xyz, m, e, others))))) return false;
    return !(el === "C" && behind && far > WHOLE_BOND);
  };

  const unbound = new Set<string>();
  for (const [e, { metals, others }] of beside) for (const m of metals) if (!binds(m, e, others)) unbound.add(m < e ? `${m} ${e}` : `${e} ${m}`);
  if (!unbound.size) return pairs;
  const out: number[] = [];
  for (let k = 0; k < pairs.length; k += 2) if (!unbound.has(`${pairs[k]} ${pairs[k + 1]}`)) out.push(pairs[k], pairs[k + 1]);
  return out;
}

/**
 * Whether atom `e`, its other neighbours `others`, has a place open toward `m`: they stand to one side of it, half as far at least as at a
 * tetrahedron's centre, and `m` opposite them, within about 37 degrees.
 */
function openTo(xyz: ArrayLike<number>, m: number, e: number, others: readonly number[]): boolean {
  const to = (i: number) => {
    const d = [0, 1, 2].map((k) => xyz[3 * i + k] - xyz[3 * e + k]);
    const long = ownMath.hypotOf(d);
    return d.map((x) => x / long);
  };
  // (three of a tetrahedron's four directions together are as long as one, and away from the fourth; three in a plane, nothing)
  const side = others.map(to).reduce((sum, u) => sum.map((x, k) => x + u[k]), [0, 0, 0]);
  const long = ownMath.hypotOf(side);
  return long >= 0.5 && to(m).reduce((sum, x, k) => sum + x * side[k], 0) <= -0.8 * long;
}

/** The sine of how far atom `m` stands out of the plane of `e`, `p` and `q`, seen from `e`: 0 in it, 1 straight over `e`. 0 where the three make no plane. */
function outOfPlane(xyz: ArrayLike<number>, m: number, e: number, p: number, q: number): number {
  const from = (i: number) => [0, 1, 2].map((d) => xyz[3 * i + d] - xyz[3 * e + d]);
  const [u, v, w] = [from(p), from(q), from(m)];
  const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const long = ownMath.hypotOf(normal) * ownMath.hypotOf(w);
  return long > 1e-6 ? Math.abs(normal[0] * w[0] + normal[1] * w[1] + normal[2] * w[2]) / long : 0;
}
