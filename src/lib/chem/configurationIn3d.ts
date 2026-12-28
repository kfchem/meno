/**
 * What a molecule in 3D is by the way its atoms are arranged, as one key: two of the same atoms and bonds, in the same order, have
 * one key where they are the same stereoisomer, and never where they are not. Read from its places alone, whatever its file said:
 *
 * - each centre's R or S and each double bond's E or Z, an allene's axis and an odd cumulene's sides: Meno's own (./cip/in3d);
 * - the way a crowded bond between two flat ends is turned - a biaryl's, an anilide's - its axis held or not: which way of the two, the
 *   lowest atom of each end told from the other. The CIP reading says nothing of it (docs/CIP.md: every biaryl is twisted in 3D);
 * - round a metal, and round any atom of five or six bonds, which are across from each other and which way round the others go.
 *
 * It says more than which stereoisomer it is, never less: a crowded axis that turns freely, or a complex whose like ligands changed
 * places, has another key for each - so that two of one key can be taken for one, and two of different keys are left apart. None (null)
 * where its places do not say: a centre lying flat, one the rules did not settle, more than six groups round an atom, or more atoms
 * than `MOST`.
 */
import { cipIn3d, type In3d, type In3dLabels } from "./cip/in3d";
import { isMetal } from "../layout/perceive";
import { lonePairsIn3d } from "./lonePairsIn3d";
import { factsOf } from "./perception/facts";
import { torsion } from "./perception/projection/solids";
import { configuredFrom, runsFrom3d, senseAt, type Place } from "./perception/stereo/from3d";
import * as ownMath from "../ownMath";

/** The most atoms whose arrangement is read: a larger molecule's is not asked, so that a page never waits for it. */
const MOST = 400;
/** A bond's ends within this of one plane, in radians (20 degrees): not turned either way. */
const FLAT = Math.PI / 9;
/** The groups beside a bond between two flat ends that make it crowded: this many with a group of their own there, of its four. */
const CROWDED = 2;
/** Two groups of an atom are across from each other from this angle on, by its cosine (135 degrees). */
const ACROSS = -Math.SQRT1_2;
/** The least volume three unit bonds span to go one way round or the other: a right-angled three span 1. */
const TURNED = 0.3;

export function configurationIn3d(m: In3d): string | null {
  if (m.atoms.length > MOST) return null;
  const around: number[][] = m.atoms.map(() => []);
  for (const b of m.bonds) {
    around[b.a1]?.push(b.a2);
    around[b.a2]?.push(b.a1);
  }
  const { atoms, bonds, said } = labelsOf(m, around);
  // (an N that gives its H up and takes one back is no centre: it has none to be told)
  if ([...Object.values(said?.atoms ?? {}), ...Object.values(said?.bonds ?? {})].some((why) => why !== "exchanges")) return null;
  for (const of of around) of.sort((a, b) => a - b);
  const centres = placedRound(m, around);
  return centres && JSON.stringify([atoms, bonds, crowdedAxes(m, around), centres]);
}

/** The labels worked out last, by all they are worked out from: the poses of one molecule, forty of them, are ranked once. */
const ranked = new Map<string, In3dLabels>();
const RANKED_MOST = 100;

/** `cipIn3d` of it, or as it was for one of the same atoms and bonds whose places say the same: which way the groups of each atom and of each double bond go is all it takes from them. */
function labelsOf(m: In3d, around: readonly number[][]): In3dLabels {
  const places = Object.fromEntries(m.atoms.map((_, i) => [i, placeOf(m, i)]));
  const each = m.atoms.map((_, i) => i);
  const multiple = m.bonds.flatMap((b, k) => (b.order === 1 ? [] : [k]));
  const ways = [configuredFrom(m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })), places, each, multiple), [...lonePairsIn3d(m.atoms, m.bonds, m.xyz, each).read], runsFrom3d(around, m.bonds, places, m.atoms)];
  const key = JSON.stringify([m.atoms.map((a) => [a.el, a.charge, a.isotope]), m.bonds.map((b) => [b.a1, b.a2, b.order]), ways]);
  const labels = ranked.get(key) ?? cipIn3d(m);
  ranked.delete(key);
  ranked.set(key, labels);
  if (ranked.size > RANKED_MOST) ranked.delete(ranked.keys().next().value!);
  return labels;
}

const placeOf = (m: In3d, i: number): Place => [m.xyz[3 * i], m.xyz[3 * i + 1], m.xyz[3 * i + 2]];

/** Each crowded single bond between two ends of three groups, one of them at least a small ring's, turned out of the plane: its atoms, and which way. */
function crowdedAxes(m: In3d, around: readonly number[][]): string[] {
  const facts = factsOf({ atoms: m.atoms.map((a) => ({ el: a.el, hs: 0 })), bonds: m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) });
  const heavy = (i: number) => m.atoms[i].el !== "H";
  const bondsAt = (i: number) => m.bonds.flatMap((b, k) => (b.a1 === i || b.a2 === i ? [k] : []));
  const inRing = (i: number) => bondsAt(i).some((k) => facts.inRingSmallerThan(k, 8));
  return m.bonds.flatMap((b, k) => {
    const [a, c] = b.a1 < b.a2 ? [b.a1, b.a2] : [b.a2, b.a1];
    if (b.order !== 1 || around[a].length !== 3 || around[c].length !== 3) return [];
    const [atA, atC] = [around[a].filter((x) => x !== c), around[c].filter((x) => x !== a)];
    if (![...atA, ...atC].every(heavy)) return [];
    // (a group beside the bond with two heavy atoms or more past it: a ring's atom that carries another, or is fused there)
    const crowded = (at: readonly number[], end: number) => at.filter((x) => around[x].filter((y) => y !== end && heavy(y)).length > 1).length;
    if (crowded(atA, a) + crowded(atC, c) < CROWDED || !(inRing(a) || inRing(c)) || facts.inRingSmallerThan(k, 7)) return [];
    const turn = torsion([...placeOf(m, atA[0])], [...placeOf(m, a)], [...placeOf(m, c)], [...placeOf(m, atC[0])]);
    return Math.abs(ownMath.sin(turn)) < ownMath.sin(FLAT) ? [] : [`${a}-${c}${turn > 0 ? "+" : "-"}`];
  });
}

/** Round each metal of three bonds or more, and each atom of five or more: which of its groups are across from each other, and which way round each three of them go. None where one has more than six. */
function placedRound(m: In3d, around: readonly number[][]): string[] | null {
  const out: string[] = [];
  for (const [i, a] of m.atoms.entries()) {
    const n = around[i].length;
    if (n < (isMetal(a.el) ? 3 : 5)) continue;
    if (n > 6) return null;
    const [x, y, z] = placeOf(m, i);
    const to = around[i].map((j): Place => {
      const d = placeOf(m, j).map((v, k) => v - [x, y, z][k]);
      const far = ownMath.hypotOf(d) || 1;
      return [d[0] / far, d[1] / far, d[2] / far];
    });
    let says = "";
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        says += to[p][0] * to[q][0] + to[p][1] * to[q][1] + to[p][2] * to[q][2] < ACROSS ? "=" : ".";
        for (let r = q + 1; r < n; r++) says += { [-1]: "-", 0: "0", 1: "+" }[senseAt([0, 0, 0], [to[p], to[q], to[r]], TURNED)];
      }
    out.push(`${i}${says}`);
  }
  return out;
}
