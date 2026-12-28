/**
 * A label that is a piece of a chain, both its ends open: OCH2O, OCH2CH2O, CH2OCH2, C(O)O, CONH, O(CH2)3O. Between two atoms - of a
 * ring, a methylenedioxy; of a chain, an ester - its first atom is bonded to the one on its left and its last to the one on its right,
 * as the label reads there. On one bond it is words: its other end would be open.
 *
 * Each of its atoms takes two bonds in the chain and is written with its H: O, S, NH, CH2, CO or C(O), SO2, and what stands in brackets
 * with a count. An ester's or an acid's O's may stand together: CO2 and COO are C(O)O, O2C and OOC the same from its O. What could be
 * read two ways is none: OCO - its C with an =O, or with its H left out -, COC(O) - two C=O, or an ester's O on a C -, an S beside an O that is no SO2's, three O in a row. Nor is
 * a name of a compound or a ligand (NHS). Atoms that carry groups (OCMe2O) are not read here.
 */
import { abbreviationOf } from "./abbreviations";
import type { GroupStructure } from "./ligands";
import { reagentOf } from "./reagents";
import * as ownMath from "../ownMath";

type P = { x: number; y: number };
type Unit = "O" | "S" | "NH" | "CH2" | "CO" | "SO2";

/** How a label writes one or two atoms of a chain, the longest first: what they are, and the same written from the other end. */
const WRITTEN: readonly { re: RegExp; units: readonly Unit[]; back: string }[] = [
  { re: /^CO2(?!\d)/, units: ["CO", "O"], back: "O2C" },
  { re: /^COO/, units: ["CO", "O"], back: "OOC" },
  { re: /^O2C(?![a-zH(])/, units: ["O", "CO"], back: "CO2" },
  { re: /^OOC(?![a-zH(])/, units: ["O", "CO"], back: "COO" },
  { re: /^C\(O\)/, units: ["CO"], back: "C(O)" },
  { re: /^S\(O\)2(?!\d)/, units: ["SO2"], back: "S(O)2" },
  { re: /^SO2(?!\d)/, units: ["SO2"], back: "SO2" },
  { re: /^CH2(?!\d)/, units: ["CH2"], back: "CH2" },
  { re: /^CO(?!\d)/, units: ["CO"], back: "CO" },
  { re: /^NH(?!\d)/, units: ["NH"], back: "NH" },
  { re: /^O(?!\d)/, units: ["O"], back: "O" },
  { re: /^S(?![a-z\d])/, units: ["S"], back: "S" },
];

/** The most atoms a chain written so has. */
const MOST = 24;

/** The atoms `text` writes, end to end, and the text from its other end; null where it writes no such chain. */
function chainWritten(text: string): { units: Unit[]; back: string } | null {
  const units: Unit[] = [];
  let back = "";
  for (let rest = text; rest; ) {
    const held = /^\(((?:[A-Z0-9]|\(O\))+)\)(\d{1,2})/.exec(rest);
    const inner = held && Number(held[2]) > 1 ? chainWritten(held[1]) : null;
    if (held && inner) {
      for (let k = 0; k < Number(held[2]); k++) units.push(...inner.units);
      back = `(${inner.back})${held[2]}${back}`;
      rest = rest.slice(held[0].length);
    } else {
      const w = WRITTEN.find(({ re }) => re.test(rest));
      if (!w) return null;
      units.push(...w.units);
      back = w.back + back;
      rest = rest.slice(w.re.exec(rest)![0].length);
    }
    if (units.length > MOST) return null;
  }
  return { units, back };
}

/** A piece of a chain (`linkerOf`): its atoms and bonds, `attach` its two ends in the order it is written, and whether it is the same from both. */
export type Linker = { s: GroupStructure & { chain: number[] }; same: boolean; back: string; /** Its last O an acid's: CO2, OSO2O. */ acid: boolean };

const read = new Map<string, Linker | null>();

/** The piece of a chain a label writes, or null. */
export function linkerOf(label: string): Linker | null {
  const text = label.trim();
  // (every letter of one is among these: asked of each label of a page, as each frame of a drag is drawn)
  if (text.length < 2 || !/^[COSNH()\d]+$/.test(text)) return null;
  const known = read.get(text);
  if (known !== undefined) return known;
  if (read.size > 500) read.clear();
  const l = linkerWritten(text);
  read.set(text, l);
  return l;
}

const READ_TWO_WAYS = /^(?:OCO|COC\(O\)|C\(O\)CO)$/;

function linkerWritten(text: string): Linker | null {
  const chain = READ_TWO_WAYS.test(text) ? null : chainWritten(text);
  if (!chain || chain.units.length < 2) return null;
  const { units, back } = chain;
  const beside = (a: Unit, b: Unit) => units.some((u, i) => i > 0 && ((u === a && units[i - 1] === b) || (u === b && units[i - 1] === a)));
  if (beside("S", "O") || units.some((u, i) => u === "O" && units[i + 1] === "O" && (units[i + 2] === "O" || units[i - 1] === "CO" || units[i + 2] === "CO"))) return null;
  // (a name - NHS -, not a formula)
  const named = abbreviationOf(text);
  if (named && (named.kind === "ligand" || (named.kind === "reagent" && !reagentOf(text)?.reagent.formula))) return null;
  const atoms: GroupStructure["atoms"] = [];
  const bonds: GroupStructure["bonds"] = [];
  const along: number[] = [];
  for (const u of units) {
    const at = atoms.length;
    atoms.push({ el: u === "SO2" ? "S" : u[0], hs: u === "CH2" ? 2 : u === "NH" ? 1 : 0 });
    if (along.length) bonds.push({ a1: along[along.length - 1], a2: at, order: 1 });
    along.push(at);
    for (let k = 0; k < (u === "CO" ? 1 : u === "SO2" ? 2 : 0); k++) {
      atoms.push({ el: "O", hs: 0 });
      bonds.push({ a1: at, a2: atoms.length - 1, order: 2 });
    }
  }
  const n = units.length;
  return {
    s: { atoms, bonds, attach: [along[0], along[n - 1]], chain: along },
    same: units.every((u, i) => u === units[n - 1 - i]),
    back,
    acid: units[n - 1] === "O" && (units[n - 2] === "CO" || units[n - 2] === "SO2"),
  };
}

/**
 * The atoms of a piece of a chain between the two its label is bonded to, `from` and `to` from the label's own place: on an arc from the
 * one to the other, on the side the label is on, each bond `bond` long - of a methylenedioxy on two neighbours of a ring, the regular
 * five-membered ring. No end atom leaves its neighbour by more than 60 degrees from where the label's bond went, so that it passes none
 * of that neighbour's other bonds. Two atoms too far apart for that: evenly along the label's two bonds.
 */
export function placedBetween(s: GroupStructure & { chain: number[] }, from: P, to: P, bond: number): P[] {
  const at = new Map<number, P>();
  arc(from, to, { x: 0, y: 0 }, s.chain.length, bond).forEach((p, k) => at.set(s.chain[k], p));
  // (an =O, or two, away from the chain at its atom)
  s.chain.forEach((c, k) => {
    const p = at.get(c)!;
    const [a, b] = [k ? at.get(s.chain[k - 1])! : from, k + 1 < s.chain.length ? at.get(s.chain[k + 1])! : to];
    const u = [a, b].map((q) => unit({ x: q.x - p.x, y: q.y - p.y }));
    const sum = { x: -u[0].x - u[1].x, y: -u[0].y - u[1].y };
    const out = ownMath.hypot(sum.x, sum.y) > 1e-6 ? unit(sum) : { x: -u[0].y, y: u[0].x };
    const held = s.bonds.flatMap((x) => (x.a1 === c && !s.chain.includes(x.a2) ? [x.a2] : []));
    held.forEach((h, i) => {
      const w = turned(out, held.length < 2 ? 0 : i ? -Math.PI / 5 : Math.PI / 5);
      at.set(h, { x: p.x + w.x * bond, y: p.y + w.y * bond });
    });
  });
  return s.atoms.map((_, i) => at.get(i)!);
}

const unit = (v: P): P => {
  const l = ownMath.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
};
const turned = (v: P, by: number): P => ({ x: v.x * ownMath.cos(by) - v.y * ownMath.sin(by), y: v.x * ownMath.sin(by) + v.y * ownMath.cos(by) });

/** `n` places from `from` to `to`, `bond` from each to the next, on the side of `by`. */
function arc(from: P, to: P, by: P, n: number, bond: number): P[] {
  if (n < 1) return [];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const d = ownMath.hypot(dx, dy);
  const way = d > 1e-9 ? { x: dx / d, y: dy / d } : { x: 1, y: 0 };
  // (which side, and how far from the chord the label's own bond goes at each end)
  const side = way.x * (by.y - from.y) - way.y * (by.x - from.x) < 0 ? -1 : 1;
  const angle = (e: P, w: P) => ownMath.acos(Math.max(-1, Math.min(1, ((by.x - e.x) * w.x + (by.y - e.y) * w.y) / (ownMath.hypot(by.x - e.x, by.y - e.y) || 1))));
  if (d >= (n + 1) * bond) {
    const [a, b] = [ownMath.hypot(by.x - from.x, by.y - from.y), ownMath.hypot(to.x - by.x, to.y - by.y)];
    return Array.from({ length: n }, (_, k) => {
      const t = ((k + 1) / (n + 1)) * (a + b);
      const [p, q, f] = t <= a ? [from, by, t / (a || 1)] : [by, to, (t - a) / (b || 1)];
      return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f };
    });
  }
  // (the turn from each bond to the next: that of the regular polygon's side where the chord is one of its own bonds)
  let [low, high] = [0, (2 * Math.PI) / (n + 1)];
  for (let i = 0; i < 60; i++) {
    const t = (low + high) / 2;
    if (ownMath.sin(((n + 1) * t) / 2) * bond > d * ownMath.sin(t / 2)) low = t;
    else high = t;
  }
  const turn = (low + high) / 2;
  const start = (turn * n) / 2;
  const most = Math.PI / 3;
  const [first, last] = [Math.min(start, angle(from, way) + most), Math.min(start, angle(to, { x: -way.x, y: -way.y }) + most)];
  const go = (e: P, w: P, by: number) => {
    const v = turned(w, by);
    return { x: e.x + v.x * bond, y: e.y + v.y * bond };
  };
  if (n > 2 && (first < start - 1e-9 || last < start - 1e-9)) {
    const [a, b] = [go(from, way, side * first), go(to, { x: -way.x, y: -way.y }, -side * last)];
    const mid = { x: (a.x + b.x) / 2 - way.y * side * bond, y: (a.y + b.y) / 2 + way.x * side * bond };
    return [a, ...arc(a, b, mid, n - 2, bond), b];
  }
  const out: P[] = [];
  for (let k = 0, p = from; k < n; k++) out.push((p = go(p, way, side * (start - k * turn))));
  return out;
}
