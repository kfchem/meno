/**
 * Whether two chains paired residue by residue are alike in their fold (docs/WORKSPACE.md, *Superposition*): asked where their sequences
 * do not show them to be related, by their alpha carbons alone.
 *
 * - **How near**, by a number that does not grow with the chains' length as an RMSD does: each pair counts 1 / (1 + (d / d0)^2), the more the
 *   nearer it is, in the move that makes their sum the largest, over the length of the shorter chain; d0 grows with that length, so that two
 *   chains of unrelated folds get about 0.2 whatever they are. From 0.5 on, two chains are of one fold (Y. Zhang and J. Skolnick, Proteins 57,
 *   702 (2004), their TM-score; the bound, J. Xu and Y. Zhang, Bioinformatics 26, 889 (2010)).
 * - **More than one helix**: any helix lies on any other, and any two strands. So the part that lies together must have at least two helices
 *   or strands, not both along one line (`stretches`).
 *
 * That two chains are alike in fold does not say that they are related, nor that each residue is on its own partner. Pure.
 */
import { carried, fitted, fixesTurn, type Fit, type Point } from "./rigidFit";

/** From so much on, two chains are of one fold (Xu and Zhang, above). */
const ONE_FOLD = 0.5;
/** The fewest residues of a chain for it to have a fold: under it d0 is no more than its least, 0.5 angstroms, and a chain has room for no two helices. */
const LEAST = 21;
/** How near a pair lies, in angstroms, to be of the part that lies together. */
const TOGETHER = 5;
/** The most stretches of each length a fit is begun from, and the most times each is made anew. */
const MOST_BEGUN = 12;
const MOST_ROUNDS = 12;

const apart = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);

/** How near a chain's paired alpha carbons can be brought all at once, 0 to 1 (the header says how), `length` the shorter chain's; and the pairs that lie together then. */
export function foldFit(from: readonly Point[], to: readonly Point[], length: number): { fit: number; together: number[] } {
  const n = from.length;
  let best: { fit: number; together: number[] } = { fit: 0, together: [] };
  if (n < 3 || length < LEAST) return best;
  const scale = Math.max(0.5, 1.24 * Math.cbrt(length - 15) - 1.8);
  const far = (by: Fit) => from.map((p, k) => apart(carried(by, p), to[k]));
  for (const size of new Set([n, Math.ceil(n / 2), Math.ceil(n / 4), Math.min(n, 8)])) {
    const step = Math.max(1, Math.ceil(size / 2), Math.ceil((n - size) / (MOST_BEGUN - 1)));
    for (let at = 0; at + size <= n; at += step) {
      let some = Array.from({ length: size }, (_, k) => at + k);
      for (let round = 0; round < MOST_ROUNDS; round++) {
        const [p, q] = [some.map((k) => from[k]), some.map((k) => to[k])];
        if (!fixesTurn(p) || !fixesTurn(q)) break;
        const d = far(fitted(p, q));
        const fit = d.reduce((s, x) => s + 1 / (1 + (x / scale) ** 2), 0) / length;
        if (fit > best.fit) best = { fit, together: d.flatMap((x, k) => (x < TOGETHER ? [k] : [])) };
        // (on from those near by this fit: a little further off at first)
        let within = scale + (round ? 0 : 3);
        let next: number[];
        while ((next = d.flatMap((x, k) => (x < within ? [k] : []))).length < 3) within += 0.5;
        if (next.length === some.length && next.every((k, i) => k === some[i])) break;
        some = next;
      }
    }
  }
  return best;
}

/** A helix or a strand: from which residue, to before which, and the way it runs. */
type Stretch = { from: number; to: number; way: Point };

/** The fewest residues of a helix, and of a strand: under it they have no direction. */
const HELIX = 6;
const STRAND = 4;

/**
 * A chain's helices and strands by its alpha carbons: how far each is from the second, the third and the fourth after it - in an ideal helix
 * of 3.6 residues and 5.4 angstroms a turn, 2.3 from its axis, 5.4, 5.0 and 6.2 angstroms; in a strand, 6.6 and on in a line, 3.3 for each.
 */
export function stretches(at: readonly Point[]): Stretch[] {
  const kind = at.map(() => "");
  for (let i = 0; i + 4 < at.length; i++) {
    const [two, three, four] = [2, 3, 4].map((k) => apart(at[i], at[i + k]));
    const is = Math.abs(two - 5.4) < 0.9 && Math.abs(three - 5) < 1.2 && Math.abs(four - 6.2) < 1.3 ? "helix" : Math.abs(two - 6.6) < 0.8 && three > 8.5 && four > 11 ? "strand" : "";
    if (is) for (let k = i; k <= i + 4; k++) if (is === "helix" || !kind[k]) kind[k] = is;
  }
  const out: Stretch[] = [];
  for (let from = 0, to = 0; from < at.length; from = to) {
    while (to < at.length && kind[to] === kind[from]) to++;
    if (!kind[from] || to - from < (kind[from] === "helix" ? HELIX : STRAND)) continue;
    const ends = Math.min(4, Math.floor((to - from) / 2));
    const middle = (some: readonly Point[]) => (["x", "y", "z"] as const).map((d) => some.reduce((s, p) => s + p[d], 0) / some.length);
    const [a, b] = [middle(at.slice(from, from + ends)), middle(at.slice(to - ends, to))];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    out.push({ from, to, way: { x: (b[0] - a[0]) / l, y: (b[1] - a[1]) / l, z: (b[2] - a[2]) / l } });
  }
  return out;
}

/** The cosine of the angle under which two helices or strands that run the same way are along one line: 25 degrees, as much as a long helix bends. */
const ALONG = 0.9;

/**
 * How near two chains are in their fold, where they are of one (the header says when), or null: `first` and `second`, their alpha carbons in order,
 * null where the entry has none; `pairs`, places in each.
 */
export function alikeInFold(first: readonly (Point | null)[], second: readonly (Point | null)[], pairs: readonly (readonly [number, number])[]): number | null {
  const both = pairs.filter(([i, j]) => first[i] && second[j]);
  const { fit, together } = foldFit(both.map(([i]) => first[i]!), both.map(([, j]) => second[j]!), Math.min(first.length, second.length));
  if (fit < ONE_FOLD) return null;
  const places = first.flatMap((p, i) => (p ? [i] : []));
  const those = new Set(together.map((k) => both[k][0]));
  const its = stretches(places.map((i) => first[i]!)).filter((s) => places.slice(s.from, s.to).filter((i) => those.has(i)).length >= STRAND);
  const two = its.some((s, k) => its.slice(k + 1).some((t) => s.way.x * t.way.x + s.way.y * t.way.y + s.way.z * t.way.z < ALONG));
  return two ? fit : null;
}
