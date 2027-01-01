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

describe("a repeat unit left by one bond, at a chain's end", () => {
  // A zigzag chain of `n`, its last three the unit, running `s` way, the last atom `el`.
  const ending = (el: string, s: 1 | -1) => {
    const mark = { id: 1, type: "SRU", label: "2" };
    const atoms = [0, 1, 2, 3, 4].map((k) => ({ x: s * k * L * Math.cos(Math.PI / 6), y: k % 2 ? L / 2 : 0, el: k === 4 ? el : "C", ...(k > 1 ? { sgroups: [mark] } : {}) })) as Atom[];
    const bonds = [0, 1, 2, 3].map((k) => ({ a1: k, a2: k + 1, order: 1 })) as Bond[];
    const { texts } = layoutMolecule(atoms, bonds, opts, 1);
    const [group] = bracketedGroups(atoms, bonds, opts, 1);
    const label = texts.find((t) => t.atom === 4);
    const size = (t: TextItem) => labelBox(t, t.fontPx ?? opts.fontPx, labelSetOf(opts));
    return { group, label: label && { x0: label.x - size(label).left, x1: label.x + size(label).right }, atoms };
  };
  const xs = (l: { x: number }[]) => l.map((p) => p.x);

  it("is closed by a second bracket past its far end, the count at the right one whichever way the chain runs", () => {
    for (const s of [1, -1] as const)
      for (const el of ["C", "OMe", "NHBoc"]) {
        const { group, label, atoms } = ending(el, s);
        expect(group.lines, `${el} ${s}`).toHaveLength(2);
        const [bond, end] = group.lines;
        const far = label ? (s > 0 ? label.x1 : -label.x0) : s * atoms[4].x;
        const near = Math.min(...xs(end).map((x) => s * x));
        // clear of the last atom, or of its label, its turned-in ends too, and by it
        expect(near - far, `${el} ${s}`).toBeGreaterThan(0.1 * L);
        expect(near - far, `${el} ${s}`).toBeLessThan(0.8 * L);
        const right = Math.max(...xs(s > 0 ? end : bond));
        expect(group.text!.x, `${el} ${s}`).toBeGreaterThan(right - 1e-9);
      }
  });
});
