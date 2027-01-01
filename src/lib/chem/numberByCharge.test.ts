/**
 * An atom's number stands clear of all that is drawn at its own atom - its letters, its charge's circle, a radical's dots, a carbene's
 * pair, its bonds - as of all else (lib/chem/layout2d `atomNotes`): measured on the ink as it is drawn, in all five styles, each atom
 * turned right round.
 */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "./acs";
import { labelHulls, labelSetOf, layoutMolecule, unpairedDots, type Atom, type Bond, type LayoutOptions, type TextItem } from "./layout2d";
import { layoutOptionsFor, STYLE_PRESETS } from "./style";
import { measured } from "../../testing/timeouts";

type P = { x: number; y: number };
const ZOOM = 40;
const toSegment = (p: P, a: P, b: P) => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
const side = (a: P, b: P, c: P) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a: P, b: P, c: P, d: P) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
const apart = (a: P, b: P, c: P, d: P) => (crosses(a, b, c, d) ? 0 : Math.min(toSegment(a, c, d), toSegment(b, c, d), toSegment(c, a, b), toSegment(d, a, b)));
const holds = (h: readonly P[], p: P) => new Set(h.map((q, i) => Math.sign(side(q, h[(i + 1) % h.length], p))).filter(Boolean)).size === 1;
const edges = (h: readonly P[]) => h.map((p, i) => [p, h[(i + 1) % h.length]] as const);
const between = (p: readonly P[], q: readonly P[]) => (holds(p, q[0]) || holds(q, p[0]) ? 0 : Math.min(...edges(p).flatMap(([a, b]) => edges(q).map(([c, d]) => apart(a, b, c, d)))));

/** How near the number written at an atom comes to any other ink of the drawing, in bond lengths: 0 on it. */
function room(atoms: Atom[], bonds: Bond[], o: LayoutOptions, text: string): number {
  const layout = layoutMolecule(atoms, bonds, o, ZOOM);
  const set = labelSetOf(o);
  const ink = (t: TextItem) => labelHulls(t, t.fontPx, set).map((h) => h.map((p) => ({ x: t.x + p.x, y: t.y + p.y })));
  const number = layout.texts.find((t) => t.beside && t.markOf == null && t.text === text)!;
  const mine = ink(number);
  const letters = layout.texts.filter((t) => t !== number).flatMap(ink);
  const dots = layout.texts.flatMap((t) => unpairedDots(t, t.fontPx, set, 0)).map(({ c, r }) => Array.from({ length: 12 }, (_, k) => ({ x: c.x + r * Math.cos((k * Math.PI) / 6), y: c.y + r * Math.sin((k * Math.PI) / 6) })));
  let least = Infinity;
  for (const h of mine) {
    for (const other of [...letters, ...dots, ...layout.polys.map((p) => p.points)]) least = Math.min(least, between(h, other));
    for (const l of layout.lines) for (const [a, b] of edges(h)) least = Math.min(least, Math.max(0, apart(a, b, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }) - l.widthPx / ZOOM / 2));
  }
  return least / L;
}

/** An atom at the origin with bonds of these orders at these angles, the whole turned by `turn` degrees. */
const about = (more: Partial<Atom>, ways: readonly (readonly [angle: number, order?: Bond["order"]])[], turn: number) => ({
  atoms: [{ id: 1, x: 0, y: 0, ...more } as Atom, ...ways.map(([at], i) => ({ id: i + 2, x: L * Math.cos(((at + turn) * Math.PI) / 180), y: L * Math.sin(((at + turn) * Math.PI) / 180), el: "C" }) as Atom)],
  bonds: ways.map(([, order = 1], i): Bond => ({ a1: 0, a2: i + 1, order })),
});

const SHAPES: { of: string; ways: readonly (readonly [number, Bond["order"]?])[] }[] = [
  { of: "two bonds", ways: [[0], [120]] },
  { of: "two, one double", ways: [[0, 2], [120]] },
  { of: "three", ways: [[0], [120], [240]] },
  { of: "three, one double", ways: [[0, 2], [120], [240]] },
  { of: "three, a five-membered ring's", ways: [[0, 2], [126], [234]] },
  { of: "four, a cross", ways: [[0], [90], [180], [270]] },
  { of: "four, two of them a ring's", ways: [[0], [60], [150], [270]] },
];
const TURNS = Array.from({ length: 24 }, (_, k) => 15 * k);
/** Each case whose number lies nearer to other ink than `least`. */
function near(more: Partial<Atom>, numbers: readonly NonNullable<Atom["numberText"]>[], least: number): string[] {
  const out: string[] = [];
  for (const { name, style } of STYLE_PRESETS) {
    const o = layoutOptionsFor(style, L, { units: "world", minLinePx: 0 });
    for (const { of, ways } of SHAPES) for (const turn of TURNS) for (const numberText of numbers) {
      const { atoms, bonds } = about({ ...more, numberText }, ways, turn);
      const has = room(atoms, bonds, o, numberText.base + (numberText.sup ?? ""));
      if (has < least) out.push(`${name}, ${of}, turned ${turn}, ${numberText.base}: ${has.toFixed(3)}`);
    }
  }
  return out;
}
const NUMBERS = [{ base: "4" }, { base: "12" }];

describe("a number at an atom that has a charge", () => {
  it.each([["N", 1], ["O", -1], ["S", 1], ["P", 1], ["B", -1], ["C", -1], ["C", 1], ["N", 2]] as const)("%s %i: off the charge, the letters and the bonds", (el, charge) => {
    expect(near({ el, charge }, NUMBERS, 0.04)).toEqual([]);
  }, measured(1_850));
});

describe("a number at an atom whose charge was put by hand", () => {
  it.each([[0, 1.1], [0.9, 0.9], [-1.1, 0]])("at %d, %d ems from its nitrogen: off it", (x, y) => {
    expect(near({ el: "N", charge: 1, chargeAt: { x, y } }, NUMBERS, 0.04)).toEqual([]);
  }, measured(1_600));
});

describe("a number at an atom that has electrons of its own drawn", () => {
  it.each([
    ["a nitrogen's odd electron", { el: "N", radical: "doublet" as const }],
    ["a carbon's odd electron", { el: "C", radical: "doublet" as const }],
    ["a carbene's pair", { el: "C", radical: "singlet" as const }],
    ["a carbene's two", { el: "C", radical: "triplet" as const }],
    ["a radical cation's nitrogen", { el: "N", charge: 1, radical: "doublet" as const }],
  ])("%s: off its dots", (_name, more) => {
    expect(near(more, NUMBERS, 0.04)).toEqual([]);
  }, measured(1_700));
});
