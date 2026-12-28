/**
 * What of a molecule's bonding a calculation changed: the bonds it was
 * given, against where its atoms stand now, in a chemist's words - "H moved
 * from N to O", "C-C bond broken" (docs/WORKFLOWS.md, *Bonds that changed in
 * a calculation*). No atom is numbered: which it was is seen on the
 * molecule.
 *
 * A wrong word here is worse than none, so a bond is called made or gone
 * only well past where a geometry's bonds are read (`BOND_REACH`, 1.2 times
 * the two atoms' single-bond covalent radii together,
 * utils/structureParsers), with room left between:
 *
 * - **made** where two atoms stand within `MADE_REACH` of their radii
 *   together, or `REACH_FLOOR` over them, for the small ones;
 * - **gone** past `GONE_REACH`; past `LEFT_REACH`, nearer, for an H that has
 *   made a bond to another atom.
 *
 * Between the two nothing is said: a bond stretched, one half made or half
 * broken at a transition state, an H shared by two atoms. An H says it moved
 * only where it has left the one atom and is bonded to the other, so a
 * hydrogen bond, short or long, is none. Passed over: a metal's bonds, whose
 * lengths tell no making or breaking; coordination and hydrogen bonds; an
 * element with no covalent radius; two atoms bonded to one other, which may
 * stand near and be no bond (the two borons of diborane, the two silicons
 * of a four-membered Si2O2 ring); and what the chemist held (`held`).
 *
 * The radii: ./elements, after P. Pyykkö.
 */
import { BOND_REACH, REACH_FLOOR, bondRadii, bondingDistance, pairsInReach } from "../../utils/structureParsers";
import { singleBondRadius } from "./elements";
import { COORDINATION_BOND } from "./molecule";
import { metal } from "./perception/elements";

/** The property a result has where its bonding is no longer the one it was given: what changed, its lines (`bondsChanged`) as one text. */
export const BONDS_CHANGED = "bonds_changed";
const BETWEEN = "; ";
/** What changed as that property holds it, and its lines again. */
export const changedText = (lines: readonly string[]): string => lines.join(BETWEEN);
export const changedLines = (text: string): string[] => text.split(BETWEEN).filter(Boolean);

/**
 * How many times their radii together two atoms may stand apart and be said
 * to have made a bond: a tenth over, half of what a bond read from a
 * geometry is given (`BOND_REACH`). C-C 1.65 Å, C-N 1.61, and O-H 1.10 by
 * the floor. It leaves out a peroxide's O-O (1.475 Å, a sixth over), whose
 * making then goes unsaid.
 */
export const MADE_REACH = 1.1;
/**
 * How many times their radii together a bond's atoms must stand apart for it
 * to be said gone: C-C 2.40 Å, C-N 2.34, C-Cl 2.78. Among the longest bonds
 * of two atoms that are no metals is the N-N of N2O3, 1.870 Å (J. Demaison
 * et al., "Rotational spectrum and structure of asymmetric dinitrogen
 * trioxide, N2O3", J. Mol. Spectrosc. 2007), 1.32 times; a C-C half made in
 * a cycloaddition's transition state, near 2.2 Å, is 1.5.
 */
export const GONE_REACH = 1.6;
/** The same for an H that is bonded to another atom now: N-H 1.55 Å, O-H 1.43. Nearer, though that says the H is gone. */
export const LEFT_REACH = 1.5;

/** The most kinds of change said, the rest counted: a molecule that fell apart is not told bond by bond. */
const SAID_MOST = 4;

/** The elements as a bond's name has them, the more electronegative second (Pauling's), but C first and H last, as chemists write them. */
const NAMED = "C Si B As P Te Se S I Br N Cl O F H".split(" ");

export type Bonded = {
  els: readonly string[];
  bonds: readonly { a1: number; a2: number; order: number }[];
  /** Where the atoms stand now, x, y and z in turn. */
  xyz: ArrayLike<number>;
  /** Pairs of atoms held at a distance as the chemist asked, and atoms fixed where they stood. */
  held?: { pairs?: readonly (readonly number[])[]; fixed?: readonly number[] };
  /**
   * Where they stood as it was given, where nothing is known yet to have
   * changed: two atoms that stood as if bonded already, with no bond given
   * and no other bond changed, are ones whose bond the file leaves out.
   */
  start?: ArrayLike<number>;
};

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
/** A bond by its two elements: "C-N", "S-O", "N-H". */
const bondName = (a: string, b: string): string => (NAMED.indexOf(a) <= NAMED.indexOf(b) ? `${a}-${b}` : `${b}-${a}`);

/** What changed, a line to each kind of change - the H that moved first, then what broke, then what was made; none where the bonding is the one given, or it cannot be told. */
export function bondsChanged({ els, bonds: all, xyz, held, start }: Bonded): string[] {
  const n = els.length;
  // (a hydrogen bond, whose order is past a coordination bond's, is none that holds an H)
  const bonds = all.filter((b) => b.order <= COORDINATION_BOND);
  if (!bonds.length || xyz.length !== 3 * n) return [];
  const radii = bondRadii(els);
  const known = els.map((el) => !metal.has(el) && singleBondRadius(el) != null);
  const fixed = new Set(held?.fixed ?? []);
  const heldPairs = new Set((held?.pairs ?? []).map(([a, b]) => pairKey(a, b)));
  const isHeld = (a: number, b: number) => heldPairs.has(pairKey(a, b)) || (fixed.has(a) && fixed.has(b));
  const past = (a: number, b: number, reach: number, at = xyz) =>
    Math.hypot(at[3 * a] - at[3 * b], at[3 * a + 1] - at[3 * b + 1], at[3 * a + 2] - at[3 * b + 2]) > bondingDistance(radii[a], radii[b], reach);

  const given = new Set(bonds.map((b) => pairKey(b.a1, b.a2)));
  const beside: number[][] = els.map(() => []);
  for (const b of bonds) {
    beside[b.a1].push(b.a2);
    beside[b.a2].push(b.a1);
  }
  const near = pairsInReach(xyz, radii, MADE_REACH, REACH_FLOOR);
  const made: [number, number][] = [];
  for (let k = 0; k < near.length; k += 2) {
    const [a, b] = [near[k], near[k + 1]];
    if (known[a] && known[b] && !given.has(pairKey(a, b)) && !isHeld(a, b)) made.push([a, b]);
  }
  // (whether one atom stands at another: bonded as given and not gone, or as near as a bond is read)
  const holds = (i: number, j: number) => !past(i, j, given.has(pairKey(i, j)) ? GONE_REACH : BOND_REACH);
  const madeBy = (i: number) => made.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []));

  const moved: string[] = [];
  const broken: string[] = [];
  const formed: string[] = [];
  // (the H that left what held them, and how many H2 they made)
  const left = new Set<number>();
  let hydrogens = 0;
  // (an H by itself: one of one plain bond, to an atom that is no H, which it may leave)
  const from = (h: number): number | null => (els[h] === "H" && beside[h].length === 1 && els[beside[h][0]] !== "H" ? beside[h][0] : null);
  const told = new Set<string>();
  for (const { a1, a2, order } of bonds) {
    if (order === COORDINATION_BOND || !known[a1] || !known[a2] || isHeld(a1, a2)) continue;
    const h = from(a1) === a2 ? a1 : from(a2) === a1 ? a2 : null;
    if (h == null) {
      // (an H of two atoms, as a bridge, is not told apart from one shared)
      if ((els[a1] === "H") !== (els[a2] === "H")) continue;
      if (past(a1, a2, GONE_REACH)) broken.push(`${bondName(els[a1], els[a2])} bond broken`);
      continue;
    }
    const was = h === a1 ? a2 : a1;
    const to = madeBy(h);
    if (to.length === 1 && past(h, was, LEFT_REACH)) {
      left.add(h);
      told.add(pairKey(h, to[0]));
      if (els[to[0]] !== "H") moved.push(els[was] === els[to[0]] ? `moved from one ${els[was]} to another` : `moved from ${els[was]} to ${els[to[0]]}`);
      continue;
    }
    // (one alone: no other atom near enough to hold it, a metal among them)
    if (!to.length && past(h, was, GONE_REACH) && els.every((_, i) => i === h || past(h, i, LEFT_REACH))) moved.push(`split off from ${els[was]}`);
  }
  for (const [a, b] of made) {
    if (told.has(pairKey(a, b))) {
      if (els[a] === "H" && els[b] === "H" && [a, b].every((i) => left.has(i) || !beside[i].length)) hydrogens++;
      continue;
    }
    // (an H still held by another atom is shared, or in a hydrogen bond; two atoms of one other may stand near and be no bond)
    if ([a, b].some((i) => els[i] === "H" && beside[i].some((j) => !past(i, j, GONE_REACH)))) continue;
    if (els.some((_, i) => i !== a && i !== b && holds(i, a) && holds(i, b))) continue;
    if (start?.length === xyz.length && !moved.length && !broken.length && !past(a, b, MADE_REACH, start)) continue;
    formed.push(`${bondName(els[a], els[b])} bond formed`);
  }

  const counted = (each: readonly string[], one: (said: string) => string, several: (said: string, count: number) => string): string[] => {
    const by = new Map<string, number>();
    for (const s of each) by.set(s, (by.get(s) ?? 0) + 1);
    return [...by].map(([s, count]) => (count === 1 ? one(s) : several(s, count)));
  };
  const plural = (s: string, count: number) => `${count} ${s.replace(" bond ", " bonds ")}`;
  const says = [
    ...counted(moved, (s) => `H ${s}`, (s, count) => `${count} H ${s}`),
    ...(hydrogens ? [hydrogens > 1 ? `${hydrogens} H2 split off` : "H2 split off"] : []),
    ...counted(broken, (s) => s, plural),
    ...counted(formed, (s) => s, plural),
  ];
  return says.length > SAID_MOST ? [...says.slice(0, SAID_MOST - 1), "and other bonds changed"] : says;
}
