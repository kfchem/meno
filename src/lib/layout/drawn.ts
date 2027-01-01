/**
 * The stereochemistry a drawing shows, as the layout reads it: the core's reader of a drawing (lib/chem/perception/stereo/from2d, where the
 * rules are said), with the layout's own part handed in - a cage drawn in perspective read against the solid the engine takes it to be
 * (`cageFits`). What a drawing in perspective needs to say it to a reader that knows only wedges is placed as the engine places wedges:
 * ./wedgesForFlat, apart, so that reading a drawing reaches nothing that lays one out.
 */
import {
  fitLinear,
  groupDepths as groupDepthsFrom2d,
  readStereo as readFrom2d,
  type CageFit,
  type DrawnAtom,
  type DrawnBond,
  type DrawnStereo,
  type Vec3,
} from "../chem/perception/stereo/from2d";
import type { Tetrahedral } from "../chem/perception/stereo/types";
import { solidOf } from "./cage";
import { bridgedRings, isCage } from "../chem/perception/cages";
import { key, perceive, type LayoutInput } from "./perceive";
import { symmetryOrbits } from "./canonical";
import { huckelBonds } from "../chem/huckel";
import { movingCN } from "../chem/perception/stereo/movingCN";
import { factsOf, OPEN_RING } from "../chem/perception/facts";
import { runsOf } from "../chem/perception/stereo/runs";
import { trigonalEnd } from "../chem/perception/stereo/lonePairs";
import { cagesDrawn } from "../chem/perception/projection/cageFit";
import { withRecognisedDepth } from "../chem/perception/projection/depth";
import { cageViews } from "./recognised";
import { unreadWhy as unreadWhyFrom2d, unsureStereo as unsureFrom2d } from "../chem/perception/stereo/from2d";

export { IN_LINE, sameConfiguration, straightEnds, wedgesRead } from "../chem/perception/stereo/from2d";
import { linesOpen as linesOpenFrom2d } from "../chem/perception/stereo/from2d";
export type { DrawnAtom, DrawnBond, DrawnStereo };

/**
 * The stereochemistry a drawing shows (lib/chem/perception/stereo/from2d `readStereo`): a ring drawn in perspective with no depth given
 * has its depth worked out first (lib/chem/perception/projection/depth `withRecognisedDepth`, the engine giving its views of cages: ./recognised), and a bridged system or a
 * cage in perspective is read against its solid.
 */
export function readStereo(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): DrawnStereo {
  return readFrom2d(withRecognisedDepth(atoms, bonds, cageViews), bonds, cageFits);
}

/**
 * Why each centre a hashed or bold line leaves open is left open (lib/chem/perception/stereo/from2d `linesOpen`), a ring drawn in
 * perspective with no depth given read with the depth recognised first, as `readStereo` reads it: a bold ring bond at a centre of such a
 * ring is its near edge, and says nothing.
 */
export function linesOpen(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Map<number, string> {
  return linesOpenFrom2d(withRecognisedDepth(atoms, bonds, cageViews), bonds);
}

/** The depth of each group drawn out of a ring in perspective, for where its bond passes behind another (from2d `groupDepths`), a bridged system or a cage read against its solid. */
export function groupDepths(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Map<number, number> {
  return groupDepthsFrom2d(atoms, bonds, cageFits);
}

/** What the drawing says of its stereochemistry only by luck, or not at all where it is drawn to say it (from2d `unsureStereo`), a bridged system or a cage read against its solid. */
export function unsureStereo(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): ReturnType<typeof unsureFrom2d> {
  return unsureFrom2d(atoms, bonds, cageFits);
}

/** Why atom `c` is read as no centre (from2d `unreadWhy`), a bridged system or a cage read against its solid. */
export function unreadWhy(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[], c: number): string {
  return unreadWhyFrom2d(atoms, bonds, c, cageFits);
}

const sub3 = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot3 = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/**
 * A cage drawn in perspective, as the solid it is drawn from (`CageFit`): for each atom of a ring system of four atoms or more, those of it with a
 * depth (`cagesDrawn`), the solid the engine takes it to be (cage.ts) and the map that takes it to where its atoms are drawn, fitted - as the engine may
 * draw a cage the way textbooks do rather than exactly as it is seen.
 */
function cageFits(
  atoms: readonly DrawnAtom[],
  bonds: readonly DrawnBond[],
  /** Centres the solid holds as they are read (`readStereo`). */
  held: ReadonlyMap<number, Tetrahedral> = new Map(),
): Map<number, CageFit> {
  const out = new Map<number, CageFit>();
  if (!atoms.some((a) => a.z != null)) return out;
  const mol = perceive(cagesDrawn(atoms, bonds, held));
  for (const sys of mol.systems) {
    if (sys.atoms.length < 4 || sys.atoms.some((a) => atoms[a].z == null)) continue;
    // (the engine's solid is the right one for a bridged system or a cage, wrong for chairs fused - a decalin's is a chair and a twist-boat - and no
    //  use for a single ring, a Haworth ring drawn flat: every other system with depth is read from its own ring bonds as drawn, which says nothing of
    //  which solid was drawn. A system both bridged and carrying fused chairs is read through the fit: no tool makes one)
    if (!isCage(mol, sys) && !bridgedRings(sys.rings.map((r) => mol.rings[r]))) continue;
    const solid = solidOf(mol, sys);
    const from = sys.atoms.map((a) => solid.get(a)!);
    const to = sys.atoms.map((a): Vec3 => [atoms[a].x, atoms[a].y, atoms[a].z!]);
    const map = fitLinear(from, to);
    if (!map) continue;
    // (the map is linear, the drawing's middle the solid's)
    const n = from.length;
    const mid = (ps: readonly Vec3[]): Vec3 => [0, 1, 2].map((k) => ps.reduce((s, p) => s + p[k], 0) / n) as Vec3;
    const [pf, pt] = [mid(from), mid(to)];
    const miss = from.reduce((s, p, i) => {
      const q = sub3(to[i], pt);
      const m = map(sub3(p, pf));
      return s + dot3(sub3(q, m), sub3(q, m));
    }, 0) / n;
    const fit = { solid, map, miss };
    for (const a of sys.atoms) out.set(a, fit);
  }
  return out;
}

/**
 * The double bonds of a structure that arrives with no drawing - a SMILES's, a name's, a file's with no places - that could have a cis or
 * trans and are given none, and how each is to be drawn so that it states none (Brecher 2006, ST-4.4; ST-6.2): where each end has one group,
 * each end kept STRAIGHT on from the bond (`straight`, by atom: the layout's `linear`); where an end has two, or the bond is in a ring (of
 * eight atoms or more: a ring atom cannot be kept straight on), a wavy bond on a group (`either`, by bond: the bond's "either", drawn as a
 * wavy bond on a single group, a ring's bond beside it - `layout2d` `unspecifiedDoubles`). Never bent as if stated. Which double bonds could
 * have one is the reader's own test (`readStereo`): a group on each end, not in a ring of seven atoms or fewer, not cumulated, not a bond of
 * a Hückel ring (an aromatic macrocycle's: `huckelBonds`), not a C=N whose E/Z is none of its own (`movingCN`: an amidine's) - unless its N
 * bears an H drawn as an atom, which would show a side nobody gave - each end a trigonal-planar centre (`trigonalEnd`: not a sulfilimine's
 * S) - and not an end with two groups that are alike (`symmetryOrbits`), which has none either way. One given a configuration
 * (`LayoutBond.stereo`) is left as it is. An odd cumulene's cis or trans, across its run's two
 * ends, is open as a double bond's is, by its ends' groups (a run given one, `LayoutInput.cumulated`, left as it is); an allene's axis is not
 * a double bond's to open.
 */
export function openDoubleBonds(input: LayoutInput): { straight: number[]; either: number[] } {
  return openOf(input, true);
}

/**
 * The odd cumulenes alone of `openDoubleBonds` (a butatriene's): those of a structure that `input.cumulated` does not give, open. For a
 * drawing nobody made - a plugin's, from a MOL block, which cannot say a run's cis or trans: what its picture shows of one is chance.
 */
export function openRuns(input: LayoutInput): { straight: number[]; either: number[] } {
  return openOf(input, false);
}

function openOf(input: LayoutInput, doubles: boolean): { straight: number[]; either: number[] } {
  const n = input.atoms.length;
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  const order = new Map<string, number>();
  const once: { a: number; b: number; order: number }[] = [];
  for (const b of input.bonds) {
    if (b.a === b.b || order.has(key(b.a, b.b))) continue;
    neighbours[b.a].push(b.b);
    neighbours[b.b].push(b.a);
    order.set(key(b.a, b.b), b.order);
    once.push({ a: b.a, b: b.b, order: b.order });
  }
  // (its rings the core's, as the reader takes them: perception/facts)
  const facts = factsOf({ atoms: input.atoms.map((a) => ({ el: a.el })), bonds: once });
  const bondOf = (a: number, b: number) => facts.bondBetween(a, b);
  // (its runs of cumulated double bonds: perception/stereo/runs, the reader's rule of what a run goes on through)
  const runs = runsOf({ atoms: input.atoms, bonds: once });
  let orbits: number[] | null = null;
  let huckel: Set<string> | null = null;
  let moving: Map<number, unknown> | null = null;
  const alike = (p: number, q: number) => (orbits ??= symmetryOrbits(input).orbit)[p] === orbits[q];
  // (each end a trigonal-planar centre, the core's rule: a sulfilimine's or a sulfonium ylide's S, its lone pair beside its three groups,
  //  holds no cis or trans across its S=N or S=C, and a wavy bond there would take the place of the wedge that states the S)
  const trigonal = (at: number) => {
    const orders = neighbours[at].reduce((t, m) => t + order.get(key(at, m))!, 0);
    return trigonalEnd(input.atoms[at].el, input.atoms[at].charge ?? 0, neighbours[at].length, orders, input.atoms[at].hs ?? 0);
  };
  // (a C=N whose N bears an H drawn as an atom, and nothing more)
  const hydrogenDrawn = ({ a, b }: { a: number; b: number }) => {
    const [n, c] = input.atoms[a].el === "N" ? [a, b] : [b, a];
    const on = neighbours[n].filter((m) => m !== c);
    return on.length === 1 && input.atoms[on[0]].el === "H";
  };
  const straight = new Set<number>();
  const either: number[] = [];
  input.bonds.forEach((b, i) => {
    if (!doubles || b.order !== 2 || b.stereo) return;
    const groups = (end: number, other: number) => neighbours[end].filter((m) => m !== other);
    const [ga, gb] = [groups(b.a, b.b), groups(b.b, b.a)];
    if (!ga.length || !gb.length || ga.length > 2 || gb.length > 2 || !trigonal(b.a) || !trigonal(b.b)) return;
    if (facts.inRingSmallerThan(bondOf(b.a, b.b), OPEN_RING) || runs.cumulatedAt(b.a, b.b) || runs.cumulatedAt(b.b, b.a)) return;
    // (a bond of a Hückel ring - an aromatic macrocycle's, a porphyrin's - has no cis or trans: its Kekulé form is only one way of writing it)
    if ((huckel ??= huckelBonds(n, input.bonds)).has(key(b.a, b.b))) return;
    // (but an N-H whose H is drawn: that H shows a side, as any group does)
    if ((moving ??= movingCN(input.atoms, input.bonds)).has(i) && !hydrogenDrawn(b)) return;
    if ((ga.length === 2 && alike(ga[0], ga[1])) || (gb.length === 2 && alike(gb[0], gb[1]))) return;
    if (ga.length === 1 && gb.length === 1 && !facts.inRing[bondOf(b.a, b.b)]) {
      straight.add(b.a);
      straight.add(b.b);
    } else either.push(i);
  });
  // an odd cumulene's (a butatriene's: an odd number of double bonds end to end, its run drawn straight through) cis or trans across its
  // two ends, as the reader takes it (`readStereo`), open as a double bond's is where nothing gives it (`LayoutInput.cumulated`): each end
  // with one group kept straight on, or a wavy bond on a group of an end (`either`, on that end's double bond)
  const { middle } = runs;
  const given = new Set((input.cumulated ?? []).map((c) => key(c.atoms[0], c.atoms[1])));
  for (let i = 0; i < n; i++) {
    if (middle(i)) continue;
    for (const m of neighbours[i]) {
      if (order.get(key(i, m)) !== 2 || !middle(m)) continue;
      const run = runs.from(i, m);
      const j = run[run.length - 1];
      // (once for each run, from its lower end; an even run of double bonds - an allene's - has an axis, not a cis or trans)
      if (j <= i || run.length % 2 === 1 || given.has(key(i, j))) continue;
      const [ga, gb] = [neighbours[i].filter((x) => x !== m), neighbours[j].filter((x) => x !== run[run.length - 2])];
      // (each end with two groups, an H among them at most: the reader's test of a run's end - an N's end of one group has none to state)
      if (!ga.length || !gb.length || ga.length + (input.atoms[i].hs ?? 0) !== 2 || gb.length + (input.atoms[j].hs ?? 0) !== 2) continue;
      const first = bondOf(i, m);
      if (facts.inRingSmallerThan(first, OPEN_RING)) continue;
      if ((ga.length === 2 && alike(ga[0], ga[1])) || (gb.length === 2 && alike(gb[0], gb[1]))) continue;
      if (ga.length === 1 && gb.length === 1 && !facts.inRing[first]) {
        straight.add(i);
        straight.add(j);
        continue;
      }
      // (the wavy bond at an end of one group, where there is one - `unspecifiedDoubles` takes the run's far end as the bond's other)
      const [e, f] = ga.length === 1 || gb.length !== 1 ? [i, m] : [j, run[run.length - 2]];
      const k = input.bonds.findIndex((b) => b.order === 2 && key(b.a, b.b) === key(e, f));
      if (k >= 0) either.push(k);
    }
  }
  return { straight: [...straight], either };
}
