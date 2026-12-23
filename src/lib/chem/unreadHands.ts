/**
 * The places where a molecule can keep a hand that Meno's identity does not read (docs/WORKSPACE.md, *Superposition*): found by their
 * shape, so that two of them turned opposite ways on each other are not passed over in silence (./pairedUnits). That a place keeps its hand is not
 * said: how high the barrier is that holds it is not asked.
 *
 * - **A crowded biaryl** (IUPAC, *Basic terminology of stereochemistry* (1996), *axial chirality*, *atropisomers*): the bond between two
 *   flat ring atoms, in no ring of six or fewer, where three or all of the four atoms beside it carry something - or one on each side is
 *   where another ring is joined on, as in 1,1'-binaphthyl. Its sense, which way the one ring is turned from the other.
 * - **A helicene** (the same, *helicity*): rings joined each to the next, all to the same side, so that the atoms of the inner rim are in a
 *   row: four and more that two rings share - a [5]helicene's -, or three where the rim carries something at both ends. Its sense, which
 *   way the rim climbs.
 * - **A trans double bond in a ring of eight or nine** (the same, *planar chirality*: trans-cyclooctene; A. C. Cope, C. R. Ganellin,
 *   H. W. Johnson Jr., T. V. Van Auken and H. J. S. Winkler, J. Am. Chem. Soc. 85, 3276 (1963)). Its sense, the side of the bond the chain
 *   passes on.
 *
 * Not looked for: the axis of a crowded amide, anilide or styrene, the plane of a bridged ring (a cyclophane's, an ansa compound's), and a
 * hand that goes through a whole molecule. Pure.
 */
import { cisAt, type Place } from "./perception/stereo/from3d";
import { signedVolume } from "./perception/stereo/geometry";

/** One such place: the atoms it is told of by; a biaryl's groups beside its bond, two on each atom of it; and its sense - as the first group of each atom has it, a biaryl's -, 0 where it is too flat to have one. */
export type Hand = { kind: "biaryl" | "helicene" | "ring"; atoms: number[]; groups?: [number[], number[]]; sense: 1 | -1 | 0 };

/** The least the sine of a torsion, or the like of it, is where it has a sense: twenty degrees off flat. */
const TURNED = Math.sin(Math.PI / 9);
/** The most three bonds of an atom, each taken as long as 1, span where it is flat: a tetrahedral atom's span 0.77. */
const FLAT = 0.25;

const minus = (p: Place, q: Place): Place => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const unit = (v: Place): Place => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sign = (v: number): 1 | -1 | 0 => (Math.abs(v) < TURNED ? 0 : v > 0 ? 1 : -1);

/** The sine of the torsion a-b-c-d, its sign IUPAC's. */
function sineOf(a: Place, b: Place, c: Place, d: Place): number {
  const axis = unit(minus(c, b));
  const across = (v: Place): Place => {
    const along = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
    return unit([v[0] - along * axis[0], v[1] - along * axis[1], v[2] - along * axis[2]]);
  };
  return -signedVolume(across(minus(a, b)), across(minus(d, c)), axis);
}

/**
 * Every such place of a molecule: `near`, what each atom is bonded to, hydrogens among them or not; `at`, where it stands; `double`, the
 * atom each holds a double bond with that has a cis and a trans, or -1.
 */
export function unreadHands(near: readonly (readonly number[])[], el: readonly string[], at: readonly Place[], double: ArrayLike<number>): Hand[] {
  const heavy = near.map((some) => some.filter((j) => !["H", "D", "T"].includes(el[j])));
  const flat = heavy.map((some, i) => {
    if (!["C", "N", "B"].includes(el[i]) || near[i].length !== 3 || some.length !== 3) return false;
    const [a, b, c] = some.map((j) => unit(minus(at[j], at[i])));
    return Math.abs(signedVolume(a, b, c)) < FLAT;
  });
  /** The shortest way from one atom to another that passes through none of `not`, of at most `most` atoms, both ends counted. */
  const way = (from: number, to: number, most: number, ...not: readonly number[]): number[] | null => {
    const before = new Map([[from, -1], ...not.map((i) => [i, -1] as const)]);
    let edge = [from];
    for (let n = 2; n <= most && edge.length; n++) {
      const next: number[] = [];
      for (const i of edge) {
        for (const j of heavy[i]) {
          if (before.has(j)) continue;
          before.set(j, i);
          if (j === to) {
            const out = [to];
            while (out[0] !== from) out.unshift(before.get(out[0])!);
            return out;
          }
          next.push(j);
        }
      }
      edge = next;
    }
    return null;
  };
  const besides = (i: number, j: number) => heavy[i].filter((k) => k !== j);
  /** The rings of seven or fewer through a bond, by the atoms next to it on both sides. */
  const through = (i: number, j: number) =>
    besides(i, j).flatMap((x) => besides(j, i).flatMap((y) => (x === y || way(x, y, 5, i, j) ? [[x, y]] : [])));
  const out: Hand[] = [];

  const rim = new Map<number, number[]>();
  heavy.forEach((_, i) => {
    if (!flat[i]) return;
    for (const j of heavy[i]) {
      if (j < i || !flat[j]) continue;
      const rings = through(i, j);
      const [x, y] = [besides(i, j), besides(j, i)];
      if (rings.length === 1) {
        // (a bond of one ring between two atoms that two rings share: the third neighbour of each is of the next ring)
        const joined = [[i, x], [j, y]].every(([k, some]) => some.every((o) => through(k as number, o).length > 0));
        if (joined) for (const [a, b] of [[i, j], [j, i]]) rim.set(a, [...(rim.get(a) ?? []), b]);
      }
      // (a biaryl's: in no ring of six - of seven, bridged across - and each end in a ring of its own)
      if (rings.some(([p, q]) => p === q || way(p, q, 4, i, j)) || !way(x[0], x[1], 6, i, j) || !way(y[0], y[1], 6, j, i)) continue;
      const carries = [x, y].map((some) => some.filter((o) => heavy[o].length > 2).length);
      const ringsOn = [[i, x], [j, y]].every(([k, some]) => (some as number[]).some((o) => heavy[o].length === 3 && besides(o, k as number).every((z) => through(o, z).length > 0)));
      if (carries[0] + carries[1] < 3 && !(carries[0] && carries[1] && ringsOn)) continue;
      out.push({ kind: "biaryl", atoms: [i, j], groups: [x, y], sense: sign(sineOf(at[x[0]], at[i], at[j], at[y[0]])) });
    }
  });

  // (the inner rims: rows of such atoms)
  const seen = new Set<number>();
  for (const [first, next] of rim) {
    if (next.length !== 1 || seen.has(first)) continue;
    const row = [first];
    for (let k: number | undefined = first; k !== undefined; ) {
      seen.add(k);
      k = rim.get(k)!.find((j) => !seen.has(j));
      if (k !== undefined) row.push(k);
    }
    // (the rim's atom before the row and the one after it: of the two others each end has, the one the ring that has the next atom of the row is not of)
    const ends = [[row[0], row[1]], [row[row.length - 1], row[row.length - 2]]].map(([i, j]) => {
      const inner = through(i, j)[0];
      return besides(i, j).find((k) => !inner.includes(k));
    });
    if (ends.some((k) => k === undefined)) continue;
    if (row.length < 4 && (row.length < 3 || !ends.every((k) => heavy[k!].length > 2))) continue;
    const whole = [ends[0]!, ...row, ends[1]!];
    let sum = 0;
    for (let k = 0; k + 3 < whole.length; k++) sum += sineOf(at[whole[k]], at[whole[k + 1]], at[whole[k + 2]], at[whole[k + 3]]);
    out.push({ kind: "helicene", atoms: row, sense: sign(sum) });
  }

  heavy.forEach((_, i) => {
    const j = double[i];
    if (j <= i) return;
    const round = besides(i, j).flatMap((x) => besides(j, i).flatMap((y) => [way(x, y, 7, i, j) ?? []])).filter((some) => some.length);
    const ring = round.sort((a, b) => a.length - b.length)[0];
    if (!ring || ring.length < 6 || cisAt(at[i], at[j], at[ring[0]], at[ring[ring.length - 1]]) !== false) return;
    const middle = (some: readonly number[]): Place => [0, 1, 2].map((d) => some.reduce((s, k) => s + at[k][d], 0) / some.length) as unknown as Place;
    out.push({ kind: "ring", atoms: [i, j], sense: sign(signedVolume(unit(minus(at[j], at[i])), unit(minus(at[ring[0]], at[i])), unit(minus(middle(ring), middle([i, j]))))) });
  });
  return out;
}
