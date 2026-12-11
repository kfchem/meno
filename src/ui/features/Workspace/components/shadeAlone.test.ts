import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { layoutMolecule } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Bond, Model } from "../store/types";
import type { DrawnLayout } from "./drawnLayoutContext";
import { BAND_SETTLED, BAND_THICKNESS, bandWidth, bondBand, bondIn, shadeAlone } from "./hoverBand";
import { selectedParts } from "./selectionParts";

// A bond selected without its atoms is shaded in the shape its highlight under the pointer has, at rest: the same outline, from the
// same code - a band with round ends round the bond as it is drawn, a double bond's second line and a wedge's broad end inside it.

type P = { x: number; y: number };
const atom = (id: number, x: number, y: number) => ({ id, x: x * L, y: y * L, r: 0.9, el: "C" });

/** Pent-2-ene's first four carbons and a wedge: C1-C2 plain (11), C2=C3 double (12), C3-C4 a wedge from C3 (13), C3-C5 plain (14). */
const MODEL: Model = {
  atoms: [atom(1, 0, 0), atom(2, 0.866, 0.5), atom(3, 1.732, 0), atom(4, 2.598, 0.5), atom(5, 1.732, -1)],
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 2, b: 3, order: 2 },
    { id: 13, a: 3, b: 4, order: 1, stereo: "up", narrow: 3 },
    { id: 14, a: 3, b: 5, order: 1 },
  ] as Bond[],
};

/** `m` laid out as the canvas lays it out, at a zoom of 40. */
function drawnOf(m: Model): DrawnLayout {
  const atoms = m.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el }));
  const bonds = layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])));
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE), { minLinePx: 0 });
  return { atoms, bonds, opts, layout: layoutMolecule(atoms, bonds, opts, 40), laidAt: 40 };
}

const bondOf = (id: number) => MODEL.bonds.find((b) => b.id === id)!;
const placeOf = (id: number) => MODEL.atoms.find((a) => a.id === id)!;

/** How far the outline reaches either side of the bond `id`'s line, `t` of the way from its first atom: [right, left], each >= 0. */
function across(outline: readonly P[], id: number, t: number): [number, number] {
  const b = bondOf(id);
  const p = placeOf(b.a);
  const q = placeOf(b.b);
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
  const local = outline.map((v) => ({ s: (v.x - p.x) * u.x + (v.y - p.y) * u.y, n: -(v.x - p.x) * u.y + (v.y - p.y) * u.x }));
  const at = t * len;
  const ns: number[] = [];
  for (let i = 0; i < local.length; i++) {
    const a = local[i];
    const c = local[(i + 1) % local.length];
    if ((a.s - at) * (c.s - at) > 0 || a.s === c.s) continue;
    ns.push(a.n + ((at - a.s) * (c.n - a.n)) / (c.s - a.s));
  }
  return [-Math.min(...ns), Math.max(...ns)];
}

/** How far the outline reaches along the bond `id` past each of its atoms: [before its first, after its second]. */
function past(outline: readonly P[], id: number): [number, number] {
  const b = bondOf(id);
  const p = placeOf(b.a);
  const q = placeOf(b.b);
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const s = outline.map((v) => ((v.x - p.x) * (q.x - p.x) + (v.y - p.y) * (q.y - p.y)) / len);
  return [-Math.min(...s), Math.max(...s) - len];
}

describe("a bond selected without its atoms is shaded as its highlight under the pointer", () => {
  const drawn = drawnOf(MODEL);
  const shade = (id: number) => shadeAlone(drawn, MODEL.bonds, bondOf(id), bondIn(drawn, bondOf(id)))!;
  const hover = (id: number) => bondBand(drawn, MODEL.bonds, bondOf(id), bondIn(drawn, bondOf(id)), bandWidth(1, 0))!;

  it("is that outline, point for point, for a plain bond, a double bond and a wedge", () => {
    for (const id of [11, 12, 13, 14]) {
      expect(shade(id).outlines()).toEqual(hover(id).outlines());
      expect(shade(id).key).toBe(hover(id).key);
    }
    // (the highlight come in and not pulsing: 0.16 of a bond, 1.35 times)
    expect(bandWidth(1, 0)).toBeCloseTo(BAND_THICKNESS * BAND_SETTLED * L, 12);
  });

  it("is shaded so wherever only a bond is selected - with one of its atoms, or none - and as a band where both are", () => {
    const keys = (atoms: number[], bonds: number[]) => [...selectedParts(MODEL, new Set(atoms), new Set(bonds)).entries()].map(([k, v]) => [k, v.bond?.alone ?? null]);
    expect(keys([], [11, 12])).toEqual([["b11~alone", 11], ["b12~alone", 12]]);
    expect(keys([1], [11])).toEqual([["a1", null], ["b11~alone", 11]]);
    expect(keys([1, 2], [11])).toEqual([["a1", null], ["a2", null], ["b11", null]]);
  });

  it("round a plain bond: as wide as the settled highlight, round ends a little past each atom - no square corner", () => {
    const [o] = shade(11).outlines();
    const half = bandWidth(1) / 2;
    const [right, left] = across(o, 11, 0.5);
    expect(right).toBeCloseTo(half, 3);
    expect(left).toBeCloseTo(half, 3);
    // (each end reaching 0.04 of a bond past its atom, and round: narrower just short of its tip than across the middle)
    for (const end of past(o, 11)) expect(end).toBeCloseTo(0.04 * L, 3);
    const nearTip = across(o, 11, (-0.04 * L * 0.9) / Math.hypot(0.866 * L, 0.5 * L));
    expect(nearTip[0] + nearTip[1]).toBeLessThan(half);
  });

  it("round a double bond, its second line inside it: wider on that side than a plain bond's", () => {
    const [plainR, plainL] = across(shade(11).outlines()[0], 11, 0.5);
    const [r, l] = across(shade(12).outlines()[0], 12, 0.5);
    // (C2=C3's second line drawn on one side - the shade reaching past it there, as wide as a plain bond's the other side)
    expect(Math.max(r, l)).toBeGreaterThan(Math.max(plainR, plainL) + 0.05 * L);
    expect(Math.min(r, l)).toBeCloseTo(Math.min(plainR, plainL), 3);
  });

  it("round a wedge, widening with it to its broad end", () => {
    const [o] = shade(13).outlines();
    const narrow = across(o, 13, 0.1);
    const broad = across(o, 13, 0.9);
    expect(broad[0] + broad[1]).toBeGreaterThan(narrow[0] + narrow[1] + 0.05 * L);
  });
});
