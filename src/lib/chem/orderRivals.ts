/**
 * The compounds near the one a molecule's shape was read as, and whether its places tell them apart (docs/WORKSPACE.md, *A drawing of a
 * molecule in 3D*). Where a file leaves out the hydrogens on carbon, the same atoms may be a compound with a double bond more or fewer, or
 * with one in another place, or a proton away: succinic and fumaric acid, a dihydropyridine and a pyridinium, a ketone and its enolate.
 * Each such rival is a run of single and double bonds that change places, from a carbon whose hydrogens are not there to another, or to an
 * atom that then has a charge or loses one. Rival and reading are held to the same measures: how long each bond is for what its two atoms are,
 * how wide a carbon's angle is or how flat it lies, how flat a double bond's groups do - each weighed by how poor the molecule's own places
 * are, as its bonds show it (`spread`). The reading is the one that fits best; an atom whose rival fits about as well is told (`doubtful`).
 *
 * The lengths and angles are the usual ones of organic molecules, as bands; the weights are measured (docs/WORKSPACE.md). Pure.
 */
import { smallestRings } from "./perception/rings";

type At = { el: string; x: number; y: number; z: number };
type Bond = { a: number; b: number; order: number };
type Band = readonly [least: number, most: number];

/** What a bond's length is for the pair of its elements, by what its atoms are to each other (see `bandOf`), in angstroms. */
const LENGTHS: Record<string, { plain: Band; beside: Band; between: Band; line: Band; double: Band; shared: Band }> = {
  "C C": { plain: [1.51, 1.55], beside: [1.49, 1.53], between: [1.38, 1.5], line: [1.4, 1.48], double: [1.32, 1.35], shared: [1.33, 1.42] },
  "C N": { plain: [1.45, 1.5], beside: [1.31, 1.42], between: [1.31, 1.45], line: [1.32, 1.47], double: [1.26, 1.3], shared: [1.28, 1.38] },
  "C O": { plain: [1.4, 1.45], beside: [1.29, 1.39], between: [1.29, 1.39], line: [1.29, 1.39], double: [1.19, 1.24], shared: [1.2, 1.28] },
  "C S": { plain: [1.78, 1.83], beside: [1.7, 1.78], between: [1.7, 1.78], line: [1.68, 1.76], double: [1.62, 1.7], shared: [1.65, 1.73] },
};
/** Between two carbons each double-bonded to an oxygen, or to a nitrogen; and an oxygen's with its negative charge to an unsaturated carbon. */
const OXO_OXO: Band = [1.5, 1.56];
const OXIDE: Band = [1.22, 1.34];
/** A carbon's angle between two neighbours, saturated and with a double bond; the same in a ring of five; in degrees. */
const ANGLE: Record<"open" | "five", { single: Band; double: Band }> = { open: { single: [108, 116], double: [117, 129] }, five: { single: [100, 108], double: [106, 114] } };
/** How far a carbon of three neighbours stands off their plane, in angstroms; and how far a double bond's groups are turned out of one, in degrees. */
const HEIGHT: { single: Band; double: Band } = { single: [0.33, 0.65], double: [0, 0.06] };
const TWIST: Band = [0, 12];

/** The spread of a good structure's places along each axis, in angstroms, and how many bonds' word it has beside the molecule's own. */
const USUAL_SPREAD = 0.02;
const USUAL_WEIGHT = 4;
/** How much poorer a molecule's places are than its bonds' distances outside their bands say. */
const SPREAD_BY_BAND = 1.2;
/**
 * What is held against a reading beside its places, in units of its likelihood's logarithm: a charge; an oxygen's or a nitrogen's negative one
 * that nothing holds - an acid's, an amide's or a plain ketone's enolate, which no crystal has free; a ring that is not aromatic and in its
 * rival is. And how much better than its nearest rival a reading must fit.
 */
const CHARGE = 2;
const UNHELD = 10;
const AROMATIC_LOST = 3;
const MARGIN = 5;
/** The most that one atom's angle or flatness is held against it: a carbon laid flat, its bonds as long as single ones, has no double bond for that. */
const SHAPE_MOST = 5;
/** How much longer than the longest usual double bond none is, in angstroms. */
const DOUBLE_OVER = 0.05;
/** The longest run of bonds that change places. */
const LONGEST = 5;

const outside = (x: number, [least, most]: Band) => (x < least ? least - x : x > most ? x - most : 0);

/** `margin`: how much better the reading fits than the nearest compound beside it, as `MARGIN` has it; Infinity, where there is none. */
export type Rivalled = { orders: number[]; charges: number[]; doubtful: number[]; margin: number };

/** `orders` and `charges` (every bond single or double, or a triple one left as it is) as they fit best, `hs` the hydrogens each of the `open` carbons is given by them. */
export function rivalled(atoms: readonly At[], bonds: readonly Bond[], charges: readonly number[], hs: readonly number[], open: readonly boolean[]): Rivalled {
  const n = atoms.length;
  const around: { to: number; bond: number }[][] = atoms.map(() => []);
  bonds.forEach((b, k) => { around[b.a].push({ to: b.b, bond: k }); around[b.b].push({ to: b.a, bond: k }); });
  const v = (p: number, q: number) => [atoms[q].x - atoms[p].x, atoms[q].y - atoms[p].y, atoms[q].z - atoms[p].z];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const cross = (p: number[], q: number[]) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const size = (p: number[]) => Math.hypot(...p) || 1;
  const DEG = 180 / Math.PI;
  const length = bonds.map((b) => size(v(b.a, b.b)));
  const ringAt = atoms.map(() => 99);
  const rings = smallestRings(n, bonds.map((b) => [b.a, b.b] as const));
  const ringsOf: number[][] = atoms.map(() => []);
  const inRing = bonds.map(() => false);
  rings.forEach((r, k) => r.forEach((x, j) => {
    ringAt[x] = Math.min(ringAt[x], r.length);
    ringsOf[x].push(k);
    const bond = around[x].find((e) => e.to === r[(j + 1) % r.length])!.bond;
    inRing[bond] = true;
  }));
  const angle = atoms.map((_, i) => {
    if (around[i].length !== 2) return null;
    const [p, q] = around[i].map((e) => v(i, e.to));
    return Math.acos(Math.max(-1, Math.min(1, dot(p, q) / (size(p) * size(q))))) * DEG;
  });
  const height = atoms.map((_, i) => {
    if (around[i].length !== 3) return null;
    const [p, q, r] = around[i].map((e) => e.to);
    const up = cross(v(p, q), v(p, r));
    return Math.abs(dot(v(p, i), up)) / size(up);
  });
  const twist = bonds.map((b) => {
    const [out, axis] = [[] as number[], v(b.a, b.b)];
    for (const p of around[b.a]) for (const q of around[b.b]) {
      if (p.to === b.b || q.to === b.a) continue;
      const [m, w] = [cross(v(b.a, p.to), axis), cross(axis, v(b.b, q.to))];
      const t = Math.abs(Math.acos(Math.max(-1, Math.min(1, dot(m, w) / (size(m) * size(w))))) * DEG);
      out.push(Math.min(t, 180 - t));
    }
    return out.length ? out.reduce((x, y) => x + y, 0) / out.length : null;
  });

  const o = bonds.map((b) => b.order);
  const h = [...hs];
  // (an N's and an O's hydrogens are all there: what its bonds leave it is its charge)
  const valence: Record<string, number> = { N: 3, O: 2 };
  const c = charges.map((q, i) => q || (valence[atoms[i].el] && around[i].length ? Math.max(-1, Math.min(1, around[i].reduce((sum, e) => sum + o[e.bond], 0) - valence[atoms[i].el])) : 0));
  const doubles = (i: number) => around[i].filter((e) => o[e.bond] >= 2);
  const lends = (i: number) => (["N", "O", "S"].includes(atoms[i].el) && c[i] <= 0 && !doubles(i).length) || c[i] < 0;
  const inLine = (i: number) => atoms[i].el === "C" && (around[i].some((e) => o[e.bond] === 3) || doubles(i).length > 1);
  const oxo = (i: number) => around[i].some((e) => o[e.bond] === 2 && atoms[e.to].el !== "C" && atoms[e.to].el !== "S");
  const bandOf = (k: number): Band | null => {
    const { a, b } = bonds[k];
    const usual = LENGTHS[[atoms[a].el, atoms[b].el].sort().join(" ")];
    if (!usual || o[k] === 3) return null;
    const [ua, ub] = [doubles(a).length > 0, doubles(b).length > 0];
    if (o[k] === 2) {
      const shares = [[a, b], [b, a]].some(([i, j]) => c[i] > 0 || around[i].some((e) => e.to !== j && ((inRing[k] && doubles(e.to).length > 0) || lends(e.to))));
      return shares ? usual.shared : usual.double;
    }
    if (inLine(a) || inLine(b)) return usual.line;
    if (atoms[a].el === "C" && atoms[b].el === "C") return ua && ub ? (oxo(a) && oxo(b) ? OXO_OXO : usual.between) : ua || ub ? usual.beside : usual.plain;
    const [carbon, other] = atoms[a].el === "C" ? [a, b] : [b, a];
    if (!doubles(carbon).length) return usual.plain;
    if (atoms[other].el === "O" && c[other] < 0) return OXIDE;
    return doubles(other).length ? usual.between : usual.beside;
  };

  // how poor the places are: its bonds' distances outside their bands, and its flat carbons' off their planes
  const spreadNow = () => {
    let [sum, count] = [USUAL_WEIGHT * USUAL_SPREAD ** 2, USUAL_WEIGHT];
    bonds.forEach((_, k) => {
      const band = bandOf(k);
      if (!band) return;
      sum += (SPREAD_BY_BAND * outside(length[k], band)) ** 2;
      count++;
    });
    atoms.forEach((a, i) => {
      if (a.el !== "C" || height[i] == null || !doubles(i).length) return;
      sum += Math.min(height[i]!, 0.3) ** 2 / 1.33;
      count++;
    });
    return Math.sqrt(sum / count);
  };
  let spread = USUAL_SPREAD;
  const bondCost = (k: number) => {
    const band = bandOf(k);
    let cost = band ? outside(length[k], band) ** 2 / (2 * (2 * spread ** 2 + 0.012 ** 2)) : 0;
    if (o[k] === 2 && twist[k] != null) cost += outside(twist[k]!, TWIST) ** 2 / (2 * ((90 * spread) ** 2 + 9));
    return cost;
  };
  const atomCost = (i: number) => {
    if (atoms[i].el !== "C" || inLine(i)) return 0;
    const kind = doubles(i).length ? "double" : "single";
    if (angle[i] != null && ringAt[i] > 4) return Math.min(SHAPE_MOST, outside(angle[i]!, ANGLE[ringAt[i] === 5 ? "five" : "open"][kind]) ** 2 / (2 * ((69 * spread) ** 2 + 2.25)));
    if (height[i] != null) return Math.min(SHAPE_MOST, outside(height[i]!, HEIGHT[kind]) ** 2 / (2 * (1.35 * spread ** 2 + 0.02 ** 2)));
    return 0;
  };

  /** What is held against the charge of an atom (`CHARGE`, `UNHELD`). */
  const chargeCost = (i: number): number => {
    if (!c[i]) return 0;
    if (c[i] > 0 || (atoms[i].el !== "O" && atoms[i].el !== "N")) return CHARGE * Math.abs(c[i]);
    if (atoms[i].el === "N") return around[i].length > 1 && around[i].some((e) => ringAt[e.to] < 99) && ringsOf[i].some(aromatic) ? CHARGE : UNHELD;
    const on = around[i][0].to;
    const to = doubles(on)[0]?.to;
    // (on phosphorus, sulfur, a nitro group's N; a carboxylate's: as they are)
    if (atoms[on].el !== "C" || (to != null && atoms[to].el !== "C")) return CHARGE;
    if (ringsOf[on].some(aromatic)) return CHARGE;
    return to != null && !around[on].some((e) => e.to !== i && lends(e.to)) && around[to].some((e) => e.to !== on && oxo(e.to)) ? CHARGE : UNHELD;
  };
  /** Whether a ring of five or six is aromatic as its double bonds stand: each atom with one in a ring, or - one, in a ring of five - with a pair to lend. */
  const aromatic = (k: number): boolean => {
    if (rings[k].length !== 5 && rings[k].length !== 6) return false;
    const lending = rings[k].filter((x) => !around[x].some((e) => inRing[e.bond] && o[e.bond] === 2));
    return lending.length === 6 - rings[k].length && lending.every(lends);
  };

  type Run = { atoms: number[]; bonds: number[] };
  /** What the first or last atom of a run is after its bonds there are `by` (1 more, -1 fewer): done, and undone by the answer; null, where it cannot be. */
  const ending = (i: number, by: 1 | -1): (() => void) | null => {
    if (atoms[i].el === "C" && open[i]) {
      if (by === 1 && (!h[i] || doubles(i).length)) return null;
      return () => void (h[i] -= by);
    }
    if (atoms[i].el === "N" && Math.abs(c[i] + by) <= 1 && (by === -1 || c[i] < 0 || around[i].length >= 3) && !(by === 1 && doubles(i).length)) return () => void (c[i] += by);
    if (atoms[i].el === "O" && around[i].length === 1 && (by === 1 ? c[i] === -1 : c[i] === 0)) return () => void (c[i] += by);
    return null;
  };
  /** Each rival's run, once: from an open carbon, bonds single and double in turn. */
  const runs = (): Run[] => {
    const out: Run[] = [];
    const seen = new Set<string>();
    const walk = (at: number[], on: number[], next: 1 | 2) => {
      const here = at[at.length - 1];
      for (const { to, bond } of around[here]) {
        if (o[bond] !== next || at.includes(to)) continue;
        const run = { atoms: [...at, to], bonds: [...on, bond] };
        const key = [...run.bonds].sort((p, q) => p - q).join(" ");
        if (!seen.has(key) && ending(to, next === 1 ? 1 : -1) && !(run.bonds.length === 1 && atoms[to].el !== "C")) {
          seen.add(key);
          out.push(run);
        }
        if (run.bonds.length < LONGEST) walk(run.atoms, run.bonds, next === 1 ? 2 : 1);
      }
    };
    atoms.forEach((a, i) => {
      if (a.el !== "C" || !open[i]) return;
      for (const first of [1, 2] as const) if (ending(i, first === 1 ? 1 : -1)) walk([i], [], first);
    });
    return out;
  };
  const flip = ({ atoms: at, bonds: on }: Run) => {
    const [first, last] = [o[on[0]] === 1 ? 1 : -1, o[on[on.length - 1]] === 1 ? 1 : -1] as (1 | -1)[];
    const ends = [ending(at[0], first)!, ending(at[at.length - 1], last)!];
    ends.forEach((e) => e());
    on.forEach((k) => (o[k] = o[k] === 1 ? 2 : 1));
  };
  /** How much worse a rival fits than the reading as it stands; and whether it has a double bond, of no aromatic ring, as long as a single one (`never`): told, never taken. */
  const compared = (run: Run) => {
    const near = new Set(run.atoms.flatMap((i) => [i, ...around[i].map((e) => e.to)]));
    const touched = new Set([...near].flatMap((i) => around[i].map((e) => e.bond)));
    const ringsBy = new Set(run.atoms.flatMap((i) => ringsOf[i]));
    const cost = () => [...touched].reduce((sum, k) => sum + bondCost(k), 0) + run.atoms.reduce((sum, i) => sum + atomCost(i), 0) + [...near].reduce((sum, i) => sum + chargeCost(i), 0) - AROMATIC_LOST * [...ringsBy].filter(aromatic).length;
    const [c0, h0, o0, before] = [[...c], [...h], [...o], cost()];
    flip(run);
    const after = cost();
    const never = run.bonds.some((k) => {
      const usual = LENGTHS[[atoms[bonds[k].a].el, atoms[bonds[k].b].el].sort().join(" ")];
      return o[k] === 2 && !!usual && length[k] > usual.shared[1] + DOUBLE_OVER && !ringsOf[bonds[k].a].some((x) => rings[x].includes(bonds[k].b) && aromatic(x));
    });
    c.splice(0, n, ...c0);
    h.splice(0, n, ...h0);
    o.splice(0, o.length, ...o0);
    return { run, worse: after - before, never };
  };

  let doubtful: number[] = [];
  let margin = Infinity;
  for (let round = 0; round < 12; round++) {
    spread = spreadNow();
    const by = runs().map(compared);
    const best = by.reduce<(typeof by)[number] | null>((p, q) => (!q.never && (!p || q.worse < p.worse) ? q : p), null);
    margin = Math.min(...by.map((x) => x.worse));
    doubtful = [...new Set(by.filter((x) => x.worse < MARGIN).flatMap((x) => x.run.atoms))].sort((p, q) => p - q);
    if (!best || best.worse >= 0 || round === 11) break;
    flip(best.run);
  }
  return { orders: o, charges: c, doubtful, margin };
}
