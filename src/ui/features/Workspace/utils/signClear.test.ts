// Where a curved arrow's sign stands: off the letters and the lines of the drawing, near its corner. The sign is a box of 15 page pixels that
// hangs 6 to the right of its place, its top level with it (components/NotesMark3D); the places are worked out by hand.
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { labelHulls, labelSetOf, layoutMolecule, type Atom, type Bond } from "../../../../lib/chem/layout2d";
import { NOTES_MARK_GAP_PX, NOTES_MARK_PX } from "./molecule3d";
import { PAGE_PX } from "./pageScale";
import { signBox, signClear } from "./signClear";

const [SIGN, GAP] = [NOTES_MARK_PX * PAGE_PX, NOTES_MARK_GAP_PX * PAGE_PX];
/** A box of ink, its corners in order round. */
const block = (x0: number, y0: number, x1: number, y1: number) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
/** The box the sign of a place takes. */
const signAt = (p: { x: number; y: number }) => ({ x0: p.x + GAP, x1: p.x + GAP + SIGN, y0: p.y - SIGN, y1: p.y });

describe("the sign of a curved arrow", () => {
  const at = { x: 0, y: 0 };
  it("stands at the curve's corner where nothing is", () => {
    expect(signClear(at, { letters: [], lines: [] })).toEqual(at);
    expect(signClear(at, { letters: [block(-L, -L, -L / 2, -L / 2)], lines: [] })).toEqual(at);
  });

  it("goes the least way out or up that has it off a letter there", () => {
    // (a letter that reaches a third of the sign up from its foot: up past it; one that reaches a third of it across: out past it)
    const up = signClear(at, { letters: [block(GAP - L, -2 * SIGN, GAP + 2 * SIGN, -SIGN * (2 / 3))], lines: [] });
    expect(up.x).toBe(0);
    expect(up.y).toBeGreaterThan(SIGN / 3);
    expect(up.y).toBeLessThan(SIGN * (1 / 3 + 1 / 4));
    const out = signClear(at, { letters: [block(-L, -2 * SIGN, GAP + SIGN / 3, 2 * SIGN)], lines: [] });
    expect(out.y).toBe(0);
    expect(out.x).toBeGreaterThan(SIGN / 3);
    expect(out.x).toBeLessThan(SIGN * (1 / 3 + 1 / 4));
  });

  it("knows a letter wider than itself, whose edges it crosses nowhere", () => {
    const p = signClear(at, { letters: [block(0, -2 * SIGN, GAP + 1.2 * SIGN, SIGN / 4)], lines: [] });
    expect(signAt(p).y0 > SIGN / 4 || signAt(p).x0 > GAP + 1.2 * SIGN).toBe(true);
  });

  it("keeps off lines too, and off the letters first where it cannot keep off both; where neither can be, it stays", () => {
    const line = { x1: -L, y1: -SIGN / 2, x2: 3 * L, y2: -SIGN / 2 };
    expect(signClear(at, { letters: [], lines: [line] }).y).toBeGreaterThan(SIGN / 2);
    const grid = Array.from({ length: 40 }, (_, k) => ({ x1: -L, y1: (k / 4 - 5) * SIGN, x2: 3 * L, y2: (k / 4 - 5) * SIGN }));
    const letter = block(0, -2 * SIGN, GAP + SIGN / 3, 2 * SIGN);
    expect(signAt(signClear(at, { letters: [letter], lines: grid })).x0).toBeGreaterThan(GAP + SIGN / 3);
    expect(signClear(at, { letters: [block(-9, -9, 9, 9)], lines: [] })).toEqual(at);
  });

  it("is off the sign that stands there already", () => {
    const first = signClear(at, { letters: [], lines: [] });
    const next = signClear(at, { letters: [signBox(first)], lines: [] });
    expect(signAt(next).x0 >= signAt(first).x1 || signAt(next).y0 >= signAt(first).y1).toBe(true);
  });

  it("goes past a whole letter beside it, and no further than two of its own size", () => {
    // (a letter as high as the sign and four fifths more, and wide: only up past it; one of twice and a half: nowhere, so it stays)
    expect(signAt(signClear(at, { letters: [block(-L, -2 * SIGN, 9 * SIGN, 0.8 * SIGN)], lines: [] })).y0).toBeGreaterThan(0.8 * SIGN);
    expect(signClear(at, { letters: [block(-L, -2 * SIGN, 9 * SIGN, 1.5 * SIGN)], lines: [] })).toEqual(at);
  });

  it("is off the O a carbonyl's curved arrow ends at", () => {
    // (C=O upright, its O up; a curve from the middle of the bond, out on its left, back to the O's left side: its corner beside the letter)
    const atoms = [{ id: 0, x: 0, y: 0, el: "C" }, { id: 1, x: 0, y: L, el: "O" }] as Atom[];
    const bonds = [{ a1: 0, a2: 1, order: 2, stereo: "none" }] as Bond[];
    const opts = acsWorldOptions(atoms, bonds, { units: "world" });
    const layout = layoutMolecule(atoms, bonds, opts, 1);
    const letters = layout.texts.flatMap((t) => labelHulls(t, opts.fontPx, labelSetOf(opts)).map((hull) => hull.map((p) => ({ x: t.x + p.x, y: t.y + p.y }))));
    const corner = { x: -0.22 * L, y: 1.1 * L };
    const on = (p: { x: number; y: number }) => letters.some((hull) => hull.some((q) => q.x > signAt(p).x0 && q.x < signAt(p).x1 && q.y > signAt(p).y0 && q.y < signAt(p).y1));
    expect(on(corner)).toBe(true);
    const moved = signClear(corner, { letters, lines: layout.lines });
    expect(on(moved)).toBe(false);
    expect(Math.hypot(moved.x - corner.x, moved.y - corner.y)).toBeLessThan(1.5 * SIGN * Math.SQRT2);
  });
});
