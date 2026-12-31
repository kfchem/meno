/**
 * The numbers MMFF94 has for every bond, angle, torsion and pair of a molecule: looked up by numeric type, then by the plainer types that
 * stand for it (T. A. Halgren, J. Comput. Chem. 1996, 17, 490, p. 513 and note 68), then made by a rule (./rules). Each says which.
 */
import { bondClass } from "./charges";
import { angleByRule, bendByRule, lengthByRule, stretchByRule, torsionByRule } from "./rules";
import { levels, numbers, once, properties } from "./tables";
import { ANGLES } from "./tables/text/angles";
import { BONDS } from "./tables/text/bonds";
import { OUT_OF_PLANE } from "./tables/text/outOfPlane";
import { OUT_OF_PLANE_STATIC } from "./tables/text/outOfPlaneStatic";
import { STRETCH_BEND_RULE } from "./tables/text/stretchBendRule";
import { STRETCH_BENDS } from "./tables/text/stretchBends";
import { TORSIONS } from "./tables/text/torsions";
import { TORSIONS_STATIC } from "./tables/text/torsionsStatic";
import { VAN_DER_WAALS } from "./tables/text/vanDerWaals";
import { VAN_DER_WAALS_RULE } from "./tables/text/vanDerWaalsRule";
import type { Typed } from "./types";

/** Where a number comes from: the level of the look-up that found it (1 for the types themselves), or a rule; `constant` where the table has an angle's size alone. */
export type From = 1 | 2 | 3 | 4 | 5 | "rule" | "constant by rule";
type Atoms<N extends number> = readonly number[] & { length: N };
export type BondTerm = { atoms: Atoms<2>; kind: number; length: number; constant: number; from: From };
/** `linear`: at an atom whose bonds lie in line, where the energy is another function. */
export type AngleTerm = { atoms: Atoms<3>; kind: number; size: number; constant: number; linear: boolean; from: From };
/** The constants of the first and of the second bond. */
export type StretchBendTerm = { atoms: Atoms<3>; kind: number; first: number; second: number; from: From };
/** The second atom is the centre. */
export type OutOfPlaneTerm = { atoms: Atoms<4>; constant: number; from: From };
export type TorsionTerm = { atoms: Atoms<4>; kind: number; v1: number; v2: number; v3: number; from: From };
/** The distance (A) and the depth (kcal/mol) of the lowest point of two atoms' van der Waals energy; `near`: three bonds apart. */
export type PairTerm = { atoms: Atoms<2>; distance: number; depth: number; near: boolean };

export type Parameters = { bonds: BondTerm[]; angles: AngleTerm[]; stretchBends: StretchBendTerm[]; outOfPlane: OutOfPlaneTerm[]; torsions: TorsionTerm[]; pairs: PairTerm[] };
/** What has no number in the tables and none by a rule: each a sentence, and the atoms it is for. */
export type Lacking = { refused: readonly string[]; atoms: readonly number[] };

const keyed = (text: string, key: number) => once(() => new Map(numbers(text).map((r) => [r.slice(0, key).join(" "), r.slice(key)])));
const bondTable = keyed(BONDS, 3);
const angleTable = keyed(ANGLES, 4);
const stretchBendTable = keyed(STRETCH_BENDS, 4);
const stretchBendRule = keyed(STRETCH_BEND_RULE, 3);
const outOfPlaneTable = { MMFF94: keyed(OUT_OF_PLANE, 4), MMFF94s: keyed(OUT_OF_PLANE_STATIC, 4) };
const torsionTable = { MMFF94: keyed(TORSIONS, 5), MMFF94s: keyed(TORSIONS_STATIC, 5) };
const vanDerWaals = once(() => new Map(numbers(VAN_DER_WAALS).map(([type, polarisability, electrons, a, g, role]) => [type, { polarisability, electrons, a, g, role }])));
const vanDerWaalsRule = once(() => { const [[power, widen, steep, closer, shallower]] = numbers(VAN_DER_WAALS_RULE); return { power, widen, steep, closer, shallower }; });

const level = (type: number, at: number) => levels().get(type)![at - 1];
/** The row of the periodic table, hydrogen's 0. */
const period = (element: number) => (element < 3 ? 0 : element < 11 ? 1 : element < 19 ? 2 : element < 37 ? 3 : 4);

const between = (p: number, q: number, kind: number) => bondTable().get(`${kind} ${Math.min(p, q)} ${Math.max(p, q)}`);

function angleRow(kind: number, i: number, j: number, k: number): { row: number[]; from: 1 | 2 | 3 | 4 | 5 } | null {
  for (const at of [1, 2, 3, 4, 5] as const) {
    const [p, q] = [level(i, at), level(k, at)];
    const row = angleTable().get(`${kind} ${Math.min(p, q)} ${level(j, 2)} ${Math.max(p, q)}`);
    if (row) return { row, from: at };
  }
  return null;
}

function outOfPlaneRow(variant: Variant, j: number, others: readonly number[]): { constant: number; from: 1 | 2 | 3 | 4 | 5 } | null {
  for (const at of [1, 2, 3, 4, 5] as const) {
    const [i, k, l] = others.map((t) => level(t, at)).sort((p, q) => p - q);
    const row = outOfPlaneTable[variant]().get(`${i} ${level(j, 2)} ${k} ${l}`);
    if (row) return { constant: row[0], from: at };
  }
  return null;
}

const torsionRow = (variant: Variant, kind: number, i: number, j: number, k: number, l: number) =>
  torsionTable[variant]().get((j < k || (j === k && i <= l) ? [kind, i, j, k, l] : [kind, l, k, j, i]).join(" "));

function torsionLookUp(variant: Variant, kind: number, t: readonly number[]): { row: number[]; from: 1 | 2 | 3 | 4 | 5 } | null {
  // (from the lower of the middle types: the third and the fourth level take one end, then the other, as anything)
  const [i, j, k, l] = t[1] < t[2] || (t[1] === t[2] && t[0] <= t[3]) ? t : [t[3], t[2], t[1], t[0]];
  const STAGES = [[1, 1], [2, 2], [3, 5], [5, 3], [5, 5]] as const;
  for (const [n, [p, q]] of STAGES.entries()) {
    const row = torsionRow(variant, kind, level(i, p), level(j, 2), level(k, 2), level(l, q));
    if (row) return { row, from: (n + 1) as 1 | 2 | 3 | 4 | 5 };
  }
  return null;
}

/** Two types' van der Waals distance and depth (paper II, 17, 520, equations 2 to 5 and p. 522). */
export function contact(p: number, q: number): { distance: number; depth: number } {
  const { power, widen, steep, closer, shallower } = vanDerWaalsRule();
  const [a, b] = [vanDerWaals().get(p)!, vanDerWaals().get(q)!];
  const [r, s] = [a.a * a.polarisability ** power, b.a * b.polarisability ** power];
  const gamma = (r - s) / (r + s);
  const donor = a.role === 1 || b.role === 1;
  const distance = 0.5 * (r + s) * (1 + (donor ? 0 : widen * (1 - Math.exp(-steep * gamma * gamma))));
  const depth = (181.16 * a.g * b.g * a.polarisability * b.polarisability) / (Math.sqrt(a.polarisability / a.electrons) + Math.sqrt(b.polarisability / b.electrons)) / distance ** 6;
  return a.role + b.role === 3 ? { distance: closer * distance, depth: shallower * depth } : { distance, depth };
}

export type Variant = "MMFF94" | "MMFF94s";

export function mmffParameters(typed: Typed, variant: Variant): Parameters | Lacking {
  const { types, rings, drawn } = typed;
  const n = types.length;
  const near = drawn.links.map((ls) => ls.map((l) => l.to));
  const bonded = near.map((ls) => new Set(ls));
  const told = new Set<string>();
  const without = new Set<number>();
  const lack = (what: string, atoms: readonly number[]) => {
    told.add(`${variant} has no published ${what} ${atoms.map((i) => `${drawn.el[i]}${i + 1}`).join("-")}.`);
    for (const i of atoms) without.add(i);
  };
  const inAromatic = (i: number, j: number) => rings.aromatic.some((r) => r.includes(i) && r.includes(j) && bonded[i].has(j));

  const bonds: BondTerm[] = [];
  const bondOf = new Map<number, BondTerm>();
  drawn.links.forEach((ls, i) => {
    for (const { to: j, order } of ls) {
      if (j < i) continue;
      const kind = bondClass(typed, i, j, order);
      const row = between(types[i], types[j], kind);
      const length = row ? row[1] : lengthByRule(types[i], types[j], order, inAromatic(i, j));
      const constant = row ? row[0] : length === undefined ? undefined : stretchByRule(types[i], types[j], length);
      if (length === undefined || constant === undefined) lack("length for the bond", [i, j]);
      const bond: BondTerm = { atoms: [i, j], kind, length: length ?? 1, constant: constant ?? 0, from: row ? 1 : "rule" };
      bonds.push(bond);
      bondOf.set(i * n + j, bond);
      bondOf.set(j * n + i, bond);
    }
  });
  const bond = (i: number, j: number) => bondOf.get(i * n + j)!;

  const angles: AngleTerm[] = [];
  const stretchBends: StretchBendTerm[] = [];
  const outOfPlane: OutOfPlaneTerm[] = [];
  near.forEach((ls, j) => {
    const centre = properties().get(types[j])!;
    ls.forEach((i, a) => {
      for (const k of ls.slice(a + 1)) {
        const ring = bonded[i].has(k) ? 3 : near[i].some((l) => l !== j && bonded[l].has(k)) ? 4 : 0;
        const singles = bond(i, j).kind + bond(j, k).kind;
        const kind = ring === 3 ? [3, 5, 6][singles] : ring === 4 ? [4, 7, 8][singles] : singles;
        const found = angleRow(kind, types[i], types[j], types[k]);
        const size = found ? found.row[1] : angleByRule(types[j], ring);
        const constant = found?.row[0] || bendByRule(types[i], types[j], types[k], size, bond(i, j).length, bond(j, k).length, ring);
        if (constant === undefined) lack("force constant for the angle", [i, j, k]);
        angles.push({ atoms: [i, j, k], kind, size, constant: constant ?? 0, linear: centre.linear, from: !found ? "rule" : found.row[0] ? found.from : "constant by rule" });
        if (centre.linear) continue;
        // (of two bonds unlike in class, which of them is the single one between two multiple ones has a class of its own)
        const [f, g] = [bond(i, j).kind, bond(j, k).kind];
        const both = { 0: 0, 1: f ? 1 : 2, 2: 3, 3: 5, 4: 4, 5: f ? 6 : 7, 6: 8, 7: f ? 9 : 10, 8: 11 }[kind]!;
        const turned = types[i] > types[k] || (types[i] === types[k] && f < g);
        const swapped = { 1: 2, 2: 1, 6: 7, 7: 6, 9: 10, 10: 9 }[both] ?? both;
        const listed = stretchBendTable().get(turned ? `${swapped} ${types[k]} ${types[j]} ${types[i]}` : `${both} ${types[i]} ${types[j]} ${types[k]}`);
        const [p, q, r] = [i, j, k].map((x) => period(properties().get(types[x])!.element));
        const back = listed ? turned : p > r;
        const row = listed ?? stretchBendRule().get(`${Math.min(p, r)} ${q} ${Math.max(p, r)}`);
        if (!row) lack("stretch-bend constants for the angle", [i, j, k]);
        const [first, second] = row ?? [0, 0];
        stretchBends.push({ atoms: [i, j, k], kind: both, first: back ? second : first, second: back ? first : second, from: listed ? 1 : "rule" });
      }
    });
    // (a sulfonyl's sulfur on one double bond has the type of one with four neighbours, which has no such term)
    if (ls.length !== 3 || centre.neighbours !== 3) return;
    const [i, k, l] = ls;
    const found = outOfPlaneRow(variant, types[j], [types[i], types[k], types[l]]);
    if (!found) lack("out-of-plane constant for the atoms", [j, i, k, l]);
    else outOfPlane.push({ atoms: [i, j, k, l], ...found });
  });

  const torsions: TorsionTerm[] = [];
  for (const { atoms: [j, k], kind: middle } of bonds) {
    if (properties().get(types[j])!.linear || properties().get(types[k])!.linear) continue;
    const order = drawn.links[j].find((l) => l.to === k)!.order;
    for (const i of near[j])
      for (const l of near[k]) {
        if (i === k || l === j || i === l) continue;
        // (a ring of four with a bond across it is two of three)
        const four = bonded[i].has(l) && !bonded[i].has(k) && !bonded[j].has(l);
        // (a wing's class counts beside a single bond alone: the tables have no row of it for a double or an aromatic one between)
        const wing = order === 1 && !inAromatic(j, k) && (bond(i, j).kind || bond(k, l).kind);
        // (a ring's own numbers are for a turn that has none of these: the tables have none in it about a bond of class 1)
        const five = !middle && !wing && [i, j, k, l].some((x) => types[x] === 1) && near[i].some((m) => m !== j && m !== k && bonded[m].has(l));
        const kind = four ? 4 : middle ? 1 : wing ? 2 : five ? 5 : 0;
        const found = torsionLookUp(variant, kind, [types[i], types[j], types[k], types[l]]);
        const row = found ? found.row : torsionByRule(types[j], types[k], order, inAromatic(j, k));
        if (!row) lack("torsion constants for the atoms", [i, j, k, l]);
        const [v1, v2, v3] = row ?? [0, 0, 0];
        torsions.push({ atoms: [i, j, k, l], kind, v1, v2, v3, from: found ? found.from : "rule" });
      }
  }

  const pairs: PairTerm[] = [];
  const made = new Map<number, { distance: number; depth: number }>();
  for (let i = 0; i < n; i++) {
    const second = new Set(near[i].flatMap((j) => near[j]));
    const third = new Set([...second].flatMap((j) => near[j]));
    for (let j = i + 1; j < n; j++) {
      if (bonded[i].has(j) || second.has(j)) continue;
      const key = Math.min(types[i], types[j]) * 100 + Math.max(types[i], types[j]);
      let numbersOf = made.get(key);
      if (!numbersOf) made.set(key, (numbersOf = contact(types[i], types[j])));
      pairs.push({ atoms: [i, j], ...numbersOf, near: third.has(j) });
    }
  }
  if (told.size) return { refused: [...told], atoms: [...without] };
  return { bonds, angles, stretchBends, outOfPlane, torsions, pairs };
}
