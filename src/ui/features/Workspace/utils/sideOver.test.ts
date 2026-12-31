import { describe, expect, it } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import type { Atom, Bond, LineSeg } from "../../../../lib/chem/layout2d";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { LaidDrawing } from "./layoutOnWay";
import { SideOver } from "./sideOver";

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** But-1-ene's first three carbons, the double bond from (0, 0) to (1.5, 0), and the third atom dragged to `y`: the second line is on its side. */
const kept = structureLayouts();
const at = (y: number, x = 2.2): LaidDrawing => {
  const atoms = [[1, 0, 0], [2, 1.5, 0], [3, x, y]].map(([id, x, y]) => ({ id, el: "C", x, y }) as Atom);
  const bonds = [{ id: 1, a1: 0, a2: 1, order: 2, stereo: "none" }, { id: 2, a1: 1, a2: 2, order: 1, stereo: "none" }] as Bond[];
  return { atoms, bonds, layout: layoutByStructure(atoms, bonds, opts, 40, kept, [], true, new Map()) };
};
const level = (l: LineSeg) => Math.abs(l.y1 - l.y2) < 1e-6 && Math.max(l.x1, l.x2) < 1.6;
/** How far off the bond its second line is, and its first. */
const offs = (lines: readonly LineSeg[]) => lines.filter(level).map((l) => l.y1).sort((a, b) => Math.abs(a) - Math.abs(b));
/** The line to the atom that is dragged. */
const led = (lines: readonly LineSeg[]) => lines.filter((l) => !level(l));

describe("a double bond's second line, its neighbour dragged across", () => {
  const [up, down] = [offs(at(1.2).layout.lines)[1], offs(at(-1.2).layout.lines)[1]];

  it("goes to the other side in a tenth of a second or so, the bond's own line and the dragged atom's where the drag has them in every frame", () => {
    expect(up * down).toBeLessThan(0);
    const sides = new SideOver();
    expect(sides.drawn(at(1.2), at(1.3), 1000)).toEqual(at(1.2).layout);
    expect(sides.busy).toBe(false);
    let last = up;
    for (const [k, ms] of [0, 17, 50, 90].entries()) {
      const laid = at(-1.2 - 0.05 * k);
      const now = sides.drawn(laid, null, 1016 + ms).lines;
      expect(sides.busy).toBe(true);
      expect(led(now)).toEqual(led(laid.layout.lines));
      expect(offs(now)).toHaveLength(2);
      expect(now.filter(level).some((l) => Math.abs(l.y1) < 1e-9)).toBe(true);
      const its = now.filter(level).map((l) => l.y1).find((y) => Math.abs(y) > 1e-9)!;
      if (k) expect((its - last) * (down - up)).toBeGreaterThan(0);
      else expect(its).toBeCloseTo(up, 6);
      last = its;
    }
    const laid = at(-1.5);
    expect(sides.drawn(laid, null, 1016 + 121)).toBe(laid.layout);
    expect(sides.busy).toBe(false);
  });

  it("parts into two either side of the middle, and closes to the other side, each line the nearer way", () => {
    const sides = new SideOver();
    const mid = at(1.2);
    const w = Math.abs(up) / 2;
    const two = { ...mid, layout: { ...mid.layout, lines: mid.layout.lines.map((l) => (level(l) ? { ...l, y1: Math.abs(l.y1) < 1e-9 ? -w : w, y2: Math.abs(l.y2) < 1e-9 ? -w : w } : l)) } };
    sides.drawn(two, two, 0);
    const now = offs(sides.drawn(at(-1.2), null, 0).lines).sort((a, b) => a - b);
    expect(now).toEqual([expect.closeTo(-w, 6), expect.closeTo(w, 6)]);
    const next = offs(sides.drawn(at(-1.25), null, 40).lines).sort((a, b) => a - b);
    for (const [i, v] of next.entries()) expect(Math.abs(v - now[i])).toBeLessThan(w + 1e-6);
  });

  it("goes back from where it is, dragged back on the way; and nothing is on its way once the drag is over, nor where it stays on its side", () => {
    const sides = new SideOver();
    sides.drawn(at(1.2), at(1.2), 0);
    sides.drawn(at(-1.2), null, 16);
    const half = offs(sides.drawn(at(-1.25), null, 46).lines)[1];
    expect(Math.abs(half)).toBeLessThan(Math.abs(up) - 0.01);
    expect(offs(sides.drawn(at(1.2), null, 46).lines)[1]).toBeCloseTo(half, 6);
    sides.end();
    expect(sides.busy).toBe(false);
    for (const y of [1.3, 1.6, 2]) {
      const laid = at(y, 2.4);
      expect(sides.drawn(laid, at(1.2), 100 + y)).toBe(laid.layout);
    }
  });
});
