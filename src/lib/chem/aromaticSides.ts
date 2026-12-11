/**
 * Which ring the second line of a ring's double bond goes into: inside a
 * ring always, and so that aromatic rings show as aromatic: a ring shows as one when every double
 * bond in it has its second line inside it, which a double bond shared by
 * two fused rings can do for only one of them.
 *
 * A ring counts as aromatic, as drawn, when its double bonds alternate all
 * the way round - a six-membered ring with three - or when a five-membered
 * ring has two and the atom left over is one that gives the ring a lone pair
 * by Meno's aromatic rule (lib/chem/perception/aromatic, `piElectrons`): an
 * N, P, As, O, S, Se or Te with no + charge (a pyrrole, a furan, a thiophene,
 * an arsole, a tellurophene - not a 2H-pyrrolium's N+, whose pair is a bond),
 * or a C- (a cyclopentadienide). Among the ways the shared double bonds can go, the
 * one that shows the most aromatic rings wins; between those showing as
 * many, the one whose rings are larger - indole shows its benzene ring.
 *
 * It depends only on which atoms are bonded, and how, so it is worked out
 * once for a structure and kept: drawing it again as atoms move costs
 * nothing.
 */
import { smallestRings } from "../layout/rings";
import { piElectrons } from "./perception/aromatic";

type RingBond = { a1: number; a2: number; order: number };

/** More shared bonds than this and the choice is made one bond at a time. */
const EXHAUSTIVE = 14;

const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);

/** The double bonds of a ring, as indices into `bonds`, if it is aromatic as drawn. */
function aromaticRing(
  ring: number[],
  bondAt: Map<string, number>,
  bonds: readonly RingBond[],
  elements: readonly string[],
  charges: readonly number[],
): number[] | null {
  const doubles: number[] = [];
  const inDouble = new Set<number>();
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % ring.length];
    const e = bondAt.get(key(a, b));
    if (e == null) return null;
    if (bonds[e].order === 3) return null;
    if (bonds[e].order === 2) {
      if (inDouble.has(a) || inDouble.has(b)) return null; // not alternating
      doubles.push(e);
      inDouble.add(a);
      inDouble.add(b);
    }
  }
  if (ring.length === 6 && doubles.length === 3) return doubles;
  if (ring.length === 5 && doubles.length === 2) {
    const left = ring.find((a) => !inDouble.has(a));
    // (its two electrons as Meno's aromatic rule counts them: a lone pair of its own, no bond to anything out of the ring by a double)
    const pi = left == null ? null : piElectrons({ el: elements[left], charge: charges[left] ?? 0, inSystem: false, outTo: null, triple: false, degree: 2 });
    return pi === 2 ? doubles : null;
  }
  return null;
}

/**
 * For each double bond in an aromatic ring (by index into `bonds`), the ring
 * - its atoms, in order round it - its second line goes into. Each atom's
 * charge by index (`charges`; none, 0).
 */
export function aromaticRingSides(
  atomCount: number,
  bonds: readonly RingBond[],
  elements: readonly string[],
  // (the bonds' smallest rings, where the caller has them already)
  rings: number[][] = smallestRings(
    atomCount,
    bonds.map((b) => [b.a1, b.a2] as const),
  ),
  charges: readonly number[] = [],
): Map<number, number[]> {
  const bondAt = new Map<string, number>();
  bonds.forEach((b, i) => bondAt.set(key(b.a1, b.a2), i));
  const aromatic = rings
    .map((ring) => ({ ring, doubles: aromaticRing(ring, bondAt, bonds, elements, charges) }))
    .filter((r): r is { ring: number[]; doubles: number[] } => r.doubles != null);
  const out = new Map<number, number[]>();
  if (!aromatic.length) return out;

  // the aromatic rings each double bond is in
  const ringsOf = new Map<number, number[]>();
  aromatic.forEach((r, i) => {
    for (const e of r.doubles) {
      const here = ringsOf.get(e);
      if (here) here.push(i);
      else ringsOf.set(e, [i]);
    }
  });
  const shared = [...ringsOf].filter(([, rs]) => rs.length > 1).map(([e]) => e);
  for (const [e, rs] of ringsOf) if (rs.length === 1) out.set(e, aromatic[rs[0]].ring);

  // how an assignment of the shared bonds shows: rings shown, and their size
  const judge = (into: Map<number, number>) => {
    let shown = 0;
    let size = 0;
    aromatic.forEach((r, i) => {
      if (r.doubles.every((e) => (ringsOf.get(e)!.length === 1 ? true : into.get(e) === i))) {
        shown++;
        size += r.ring.length;
      }
    });
    return { shown, size };
  };
  const better = (a: { shown: number; size: number }, b: { shown: number; size: number }) =>
    a.shown > b.shown || (a.shown === b.shown && a.size > b.size);

  let best = new Map<number, number>(shared.map((e) => [e, ringsOf.get(e)![0]]));
  if (shared.length <= EXHAUSTIVE) {
    let bestScore = judge(best);
    const choice = new Map<number, number>();
    const walk = (k: number) => {
      if (k === shared.length) {
        const score = judge(choice);
        if (better(score, bestScore)) {
          bestScore = score;
          best = new Map(choice);
        }
        return;
      }
      for (const r of ringsOf.get(shared[k])!) {
        choice.set(shared[k], r);
        walk(k + 1);
      }
    };
    walk(0);
  } else {
    // one bond at a time, each to whichever ring shows best as things stand
    for (const e of shared) {
      let pick = best.get(e)!;
      let pickScore = judge(best);
      for (const r of ringsOf.get(e)!) {
        const trial = new Map(best).set(e, r);
        const score = judge(trial);
        if (better(score, pickScore)) {
          pick = r;
          pickScore = score;
        }
      }
      best.set(e, pick);
    }
  }
  for (const [e, r] of best) out.set(e, aromatic[r].ring);
  return out;
}

/**
 * For every double bond in a ring, the ring its second line goes into: an
 * aromatic ring's as `aromaticRingSides` has it, and any other inside the
 * ring it is in - one shared by rings (a fusion bond), the ring with more
 * other double bonds; between rings with as many, a six-membered one, then
 * the smaller (IUPAC 2008, GR-1.10.4). A bond of a ring aromatic as drawn
 * counts as a double bond there - it is one in the ring's other form - so
 * which form a fused benzene is written in does not decide; and a ring of
 * more than eight atoms, a porphyrin's or a macrocycle's, takes a bond only
 * where no smaller ring shares it. A ring's double bond is drawn inside the
 * ring, however the atoms round it happen to lie: a bridged system's bond,
 * taxol's, is not left outside it by the bonds of the bridge.
 */
export function ringSides(
  atomCount: number,
  bonds: readonly RingBond[],
  elements: readonly string[],
  charges: readonly number[] = [],
): Map<number, number[]> {
  const rings = smallestRings(
    atomCount,
    bonds.map((b) => [b.a1, b.a2] as const),
  );
  const out = aromaticRingSides(atomCount, bonds, elements, rings, charges);
  const bondAt = new Map<string, number>();
  bonds.forEach((b, i) => bondAt.set(key(b.a1, b.a2), i));
  const ringBonds = rings.map((ring) =>
    ring.map((a, i) => bondAt.get(key(a, ring[(i + 1) % ring.length]))!),
  );
  // (a bond of a ring aromatic as drawn is a double bond in the ring's other form: counted as one wherever a ring beside it is weighed)
  const aromaticBonds = new Set(rings.flatMap((ring, r) => (aromaticRing(ring, bondAt, bonds, elements, charges) ? ringBonds[r] : [])));
  const doublesIn = ringBonds.map((es) => es.filter((e) => bonds[e]?.order === 2 || aromaticBonds.has(e)).length);
  const large = (k: number) => (rings[k].length > 8 ? 1 : 0);
  const six = (k: number) => (rings[k].length === 6 ? 1 : 0);
  // the rings each bond is in, in their order
  const ringsOf = new Map<number, number[]>();
  ringBonds.forEach((es, r) => {
    for (const e of new Set(es)) {
      const here = ringsOf.get(e);
      if (here) here.push(r);
      else ringsOf.set(e, [r]);
    }
  });
  bonds.forEach((b, e) => {
    if (b.order !== 2 || out.has(e)) return;
    let best = -1;
    (ringsOf.get(e) ?? []).forEach((r) => {
      // (a ring of eight atoms or fewer before a larger; then more double bonds of its own; then a six-membered ring; then the smaller)
      if (
        best < 0 ||
        large(r) < large(best) ||
        (large(r) === large(best) &&
          (doublesIn[r] > doublesIn[best] ||
            (doublesIn[r] === doublesIn[best] && (six(r) > six(best) || (six(r) === six(best) && rings[r].length < rings[best].length)))))
      ) {
        best = r;
      }
    });
    if (best >= 0) out.set(e, rings[best]);
  });
  return out;
}

const remembered = new Map<string, Map<number, number[]>>();

/**
 * `ringSides`, remembered for the structure: a structure being drawn is
 * laid out again at every move, and its rings do not change.
 */
export function ringSidesOf(
  atomCount: number,
  bonds: readonly RingBond[],
  elements: readonly string[],
  charges: readonly number[] = [],
): Map<number, number[]> {
  const k =
    elements.map((el, i) => (charges[i] ? `${el}${charges[i]}` : el)).join(" ") + "|" + bonds.map((b) => `${b.a1}-${b.a2}:${b.order}`).join(" ");
  let found = remembered.get(k);
  if (!found) {
    found = ringSides(atomCount, bonds, elements, charges);
    if (remembered.size > 32) remembered.delete(remembered.keys().next().value!);
    remembered.set(k, found);
  }
  return found;
}
