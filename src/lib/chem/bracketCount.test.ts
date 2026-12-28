import { describe, expect, it } from "vitest";
import { bracketedGroups, labelBox, labelSetOf, layoutMolecule, type LayoutOptions, type TextItem } from "./layout2d";
import { ACS_1996 } from "./style";
import { editorLayoutOptions } from "../../ui/features/Workspace/layoutOptions";

// A zigzag chain of four, its middle two a repeat unit there three times, head to tail, its bonds 1.5 long; the last atom `el`, the lower
// (`down`) or the higher of its two rows.
type Atom = Parameters<typeof layoutMolecule>[0][number];
type Bond = Parameters<typeof layoutMolecule>[1][number];
const L = 1.5;
const opts: LayoutOptions = editorLayoutOptions(ACS_1996);
function unit(el: string, down: boolean) {
  const mark = { id: 1, type: "SRU", label: "3", connect: "HT" as const };
  const at = (k: number) => ({ x: k * L * Math.cos(Math.PI / 6), y: (k % 2 === 1) === down ? -L / 2 : 0 });
  const atoms = [0, 1, 2, 3].map((k) => ({ ...at(k), el: k === 3 ? el : "C", ...(k === 1 || k === 2 ? { sgroups: [mark] } : {}) })) as Atom[];
  const bonds = [0, 1, 2].map((k) => ({ a1: k, a2: k + 1, order: 1 })) as Bond[];
  const { texts } = layoutMolecule(atoms, bonds, opts, 1);
  const [group] = bracketedGroups(atoms, bonds, opts, 1);
  const box = (t: TextItem) => {
    const b = labelBox(t, t.fontPx ?? opts.fontPx, labelSetOf(opts));
    return { x0: t.x - b.left, x1: t.x + b.right, y0: t.y - b.bottom, y1: t.y + b.top };
  };
  const heights = group.lines.map((l) => Math.max(...l.map((p) => p.y)) - Math.min(...l.map((p) => p.y)));
  return { texts, group, box, heights, label: texts.find((t) => t.atom === 3) };
}
type Box = { x0: number; x1: number; y0: number; y1: number };
const apart = (a: Box, b: Box) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);

describe("a repeat unit's count beside a label", () => {
  it("stands clear of it, by the end of a bracket as much taller, both brackets alike", () => {
    for (const el of ["Et", "Ph", "OMe", "NHBoc"])
      for (const down of [true, false]) {
        const { group, box, heights, label } = unit(el, down);
        for (const t of [group.text!, group.connect!]) expect(apart(box(t), box(label!)), `${t.text} by ${el}`).toBeGreaterThan(0.05 * L);
        expect(heights[0]).toBeCloseTo(heights[1], 9);
        expect(heights[0]).toBeGreaterThan(1.1 * L);
        expect(heights[0]).toBeLessThan(2 * L);
        // (level with the end of its bracket, not left behind under the label)
        expect(group.text!.y).toBeCloseTo(Math.min(...group.lines[1].map((p) => p.y)), 9);
      }
  });

  it("leaves the brackets a bond tall where nothing is in its way", () => {
    const { heights, label } = unit("C", true);
    expect(label).toBeUndefined();
    for (const h of heights) expect(h).toBeCloseTo(L, 9);
  });

  it("is where the drawing has it for the pointer too", () => {
    const { texts, group } = unit("Et", true);
    expect(texts.find((t) => t.text === "3")).toMatchObject({ x: group.text!.x, y: group.text!.y });
  });
});
