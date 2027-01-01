/** A charge is clear of its own label's letters: where the H's stand over the symbol, their count, set low, does not lie under it. */
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { buildTextLabels, labelHulls, labelSetOf, markCircle, placeLabel, type Atom, type Bond, type LayoutOptions, type TextItem } from "./layout2d";
import { STYLE_PRESETS } from "./style";
import { editorLayoutOptions } from "../../ui/features/Workspace/layoutOptions";

type Pt = { x: number; y: number };
const offSegment = (c: Pt, p: Pt, q: Pt) => {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const u = Math.min(1, Math.max(0, ((c.x - p.x) * d.x + (c.y - p.y) * d.y) / (d.x * d.x + d.y * d.y || 1)));
  return Math.hypot(c.x - p.x - u * d.x, c.y - p.y - u * d.y);
};
const within = (c: Pt, hull: readonly Pt[]) => new Set(hull.map((p, k) => Math.sign((hull[(k + 1) % hull.length].x - p.x) * (c.y - p.y) - (hull[(k + 1) % hull.length].y - p.y) * (c.x - p.x))).filter((s) => s)).size === 1;
const offHull = (c: Pt, hull: readonly Pt[]) => (within(c, hull) ? 0 : Math.min(...hull.map((p, k) => offSegment(c, p, hull[(k + 1) % hull.length]))));

/** An atom at the origin, bonds at `degs` from it to carbons. */
function withBonds(atom: Partial<Atom>, degs: readonly number[]): [Atom[], Bond[]] {
  const ends = degs.map((d) => ({ x: L * Math.cos((d * Math.PI) / 180), y: L * Math.sin((d * Math.PI) / 180), el: "C" }) as Atom);
  return [[{ x: 0, y: 0, ...atom } as Atom, ...ends], ends.map((_, i) => ({ a1: 0, a2: i + 1, order: 1 }) as Bond)];
}
const world = (more: Partial<LayoutOptions> = {}): LayoutOptions => ({ ...acsWorldOptions([], [], { units: "world" }), ...more });

/** Atom 0's charge as drawn: its signs' middles from the atom, in ems, whether they are set beside the label, the label, and their ink's gaps, in ems, to every letter and to the bonds' middle lines. */
function chargeOf([atoms, bonds]: [Atom[], Bond[]], as = world()) {
  const em = as.fontPx;
  const labels = buildTextLabels(atoms, as, bonds);
  const hullsOf = (t: TextItem, tail: boolean) => labelHulls(t, em, labelSetOf(as), tail).map((h) => h.map((p) => ({ x: t.x + p.x, y: t.y + p.y })));
  const own = labels.filter((t) => (t.atom ?? t.markOf) === 0);
  // (a sign in its circle, or a dot in its place; a plain sign by its corners, a point each)
  const signs = own.flatMap((t) =>
    placeLabel(t, em, labelSetOf(as)).flatMap((run) => (run.mark ? [markCircle(run)] : t.beside ? hullsOf(t, true).flat().map((c) => ({ c, r: 0 })) : [])),
  );
  const hulls = labels.flatMap((t) => (t.beside ? [] : hullsOf(t, false)));
  const gap = (to: (c: Pt) => number) => Math.min(...signs.map((m) => to(m.c) - m.r)) / em;
  const mid = (of: readonly number[]) => (Math.min(...of) + Math.max(...of)) / 2 / em;
  return {
    x: mid(signs.map(({ c }) => c.x)),
    y: mid(signs.map(({ c }) => c.y)),
    beside: own.some((t) => t.beside),
    label: labels.find((t) => t.atom === 0)!,
    letters: gap((c) => Math.min(...hulls.map((h) => offHull(c, h)))),
    lines: gap((c) => Math.min(...bonds.map((b) => offSegment(c, atoms[b.a1], atoms[b.a2])))),
  };
}
/** The two bonds of a chain's atom, or of a ring's at the top; and of a ring's at its foot. */
const FALLING = [-150, -30];
const RISING = [150, 30];

describe("a charge at an atom whose H's stand over it", () => {
  it.each([
    ["NH2+", { el: "N", charge: 1 }],
    ["PH2+", { el: "P", charge: 1 }],
    ["SH2 2+", { el: "S", charge: 2 }],
    ["BH2-", { el: "B", charge: -1 }],
  ])("goes on past their count, on the symbol's right at the height it is written at: %s, in each style, in a circle or plain", (_, atom) => {
    for (const { id, style } of STYLE_PRESETS) for (const circleCharges of [true, false]) {
      const q = chargeOf(withBonds(atom, FALLING), { ...editorLayoutOptions(style), units: "world", circleCharges });
      expect(q.label.stack, id).toBe("above");
      expect(q.label.text, id).toMatch(/H2$/);
      expect(q.letters, id).toBeGreaterThan(0.08);
      expect(q.lines, id).toBeGreaterThan(0.2);
      expect(q.x, id).toBeGreaterThan(1);
      expect(q.x, id).toBeLessThan(1.5);
      expect(q.y, id).toBeGreaterThan(0.2);
      expect(q.y, id).toBeLessThan(0.4);
    }
  });

  it("does so with its H's set over it by hand, and with an unpaired electron's dot after it", () => {
    const three = chargeOf(withBonds({ el: "N", charge: 1, labelSide: "above" }, [-90]));
    expect([three.label.text, three.label.stack]).toEqual(["NH3", "above"]);
    const two = chargeOf(withBonds({ el: "N", charge: 1, radical: "doublet", labelSide: "above" }, [-90]));
    expect([two.label.text, two.label.stack]).toEqual(["NH2", "above"]);
    for (const q of [three, two]) {
      expect(q.letters).toBeGreaterThan(0.1);
      expect(q.x).toBeGreaterThan(1);
      expect(q.y).toBeCloseTo(0.29, 6);
    }
  });

  it("goes to the symbol's left where another atom's letters, or its bond, are on its right, and not onto them", () => {
    const [atoms, bonds] = withBonds({ el: "N", charge: 1 }, FALLING);
    const free = chargeOf([atoms, bonds]);
    const em = world().fontPx;
    // (a chloride there; and a bond of two carbons running up past the N, that has nothing to do with it)
    const cl = { x: free.x * em, y: free.y * em, el: "Cl", charge: 0 } as Atom;
    const passing = [-0.4, 1.2].map((y) => ({ x: free.x * em, y: y * L, el: "C" }) as Atom);
    for (const q of [chargeOf([[...atoms, cl], bonds]), chargeOf([[...atoms, ...passing], [...bonds, { a1: 3, a2: 4, order: 1 } as Bond]])]) {
      expect(q.letters).toBeGreaterThan(0.1);
      expect(q.lines).toBeGreaterThan(0.05);
      expect(q.x).toBeLessThan(-0.5);
      expect(q.x).toBeGreaterThan(-1);
      expect(q.y).toBeCloseTo(free.y, 6);
    }
  });
});

describe("a charge that is clear of its label's letters", () => {
  // (each as it was drawn before a charge was kept off its own label's letters)
  it.each([
    ["NH+, one H over it", { el: "N", charge: 1 }, [-160, -90, -20], false, 0.669, 0.29],
    ["OH+", { el: "O", charge: 1 }, FALLING, false, 0.697, 0.29],
    ["an N- with no H", { el: "N", charge: -1 }, FALLING, false, 0.669, 0.29],
    ["NH2+ at a ring's foot, its H's under it", { el: "N", charge: 1 }, RISING, true, 1.138, -1.138],
    ["NH2+ with a bond where its charge is written", { el: "N", charge: 1 }, [0, -120], true, 0.417, 1.554],
  ])("stays: %s", (_, atom, degs, beside, x, y) => {
    const q = chargeOf(withBonds(atom, degs));
    expect(q.beside).toBe(beside);
    expect(q.letters).toBeGreaterThan(0.1);
    expect(q.x).toBeCloseTo(x, 2);
    expect(q.y).toBeCloseTo(y, 2);
  });

  it("stays where a hand put it, on the count itself", () => {
    const at = { x: 0.66, y: 0.29 };
    const q = chargeOf(withBonds({ el: "N", charge: 1, chargeAt: at }, FALLING));
    expect(q.x).toBeCloseTo(at.x, 9);
    expect(q.y).toBeCloseTo(at.y, 9);
  });
});
