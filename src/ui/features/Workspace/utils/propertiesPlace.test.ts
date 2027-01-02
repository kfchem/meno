/** The room a structure's chip of properties takes: what is put down by itself, or at a point, is not put on it (docs/WORKSPACE.md, *Properties under a structure*). */
import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Drawn, Model, Molecule3D } from "../store/types";
import { style3dOf } from "../style3dOf";
import { seenFrame } from "../workflow/selectionSet";
import { styleOf } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Box } from "./extent";
import { drawnFoot, freeRoomFor, pageBoxes, roomByItself, takenBy3d } from "./freePlace";
import { CHIP_CLEAR, IN_LINE, propertiesBoxes } from "./propertiesPlace";
import { labelBoxes } from "./labelBoxes";
import { sheetRoom } from "./textSheets";

const STYLE = styleOf(createEditorStore(createWorkspaceDocument()).getState().docStyle);
/** Methanol, its middle at (0, 0), its properties shown or not. */
const methanol = (shown: boolean) =>
  ({ atoms: [{ id: 1, el: "C", x: -L / 2, y: 0, r: 0.2, ...(shown ? { propertiesShown: true } : {}) }, { id: 2, el: "O", x: L / 2, y: 0, r: 0.2 }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] }) as unknown as Model;
function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model, nextId: 20 }));
  return store.getState();
}
const SMALL: Box = { x0: -L / 2, y0: -L / 2, x1: L / 2, y1: L / 2 };
const over = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const moved = (b: Box, p: { x: number; y: number }): Box => ({ x0: b.x0 + p.x, x1: b.x1 + p.x, y0: b.y0 + p.y, y1: b.y1 + p.y });

describe("the room a chip of properties takes", () => {
  const shown = page(methanol(true));
  const [chip] = propertiesBoxes(shown, STYLE);
  const middle = { x: (chip.x0 + chip.x1) / 2, y: (chip.y0 + chip.y1) / 2 };

  it("is one box under each structure that shows them, and none else", () => {
    expect(propertiesBoxes(page(methanol(false)), STYLE)).toEqual([]);
    expect(propertiesBoxes(shown, STYLE)).toHaveLength(1);
    expect(Math.abs(middle.x)).toBeLessThan(L / 2);
    expect(chip.y1).toBeLessThan(0);
  });

  it("is kept clear by what is put down at a point of it, or comes by itself, and free where the chip is not shown", () => {
    for (const place of [freeRoomFor, roomByItself]) {
      expect(place(page(methanol(false)), SMALL, middle, STYLE)).toEqual(middle);
      const at = place(shown, SMALL, middle, STYLE);
      expect(at).not.toEqual(middle);
      expect(over(moved(SMALL, at), chip)).toBe(false);
    }
    expect(pageBoxes(shown, STYLE)).toContainEqual(chip);
  });

  it("is kept clear by a molecule in 3D made beside the structure", () => {
    expect(takenBy3d(shown, STYLE, [{ atoms: [1, 2], part: shown.model }])).toContainEqual(chip);
  });

  it("is counted with a structure that comes by itself and brings its chip, as a molecule in 3D's frames chip is", () => {
    const drawn = methanol(true) as Drawn;
    expect(drawnFoot(drawn, { x: 0, y: 0 }, STYLE, true).y0).toBeCloseTo(chip.y0, 6);
    expect(drawnFoot(drawn, { x: 0, y: 0 }, STYLE)).toEqual(drawnFoot(methanol(false) as Drawn, { x: 0, y: 0 }, STYLE));
  });
});

describe("a chip of properties beside its neighbours", () => {
  type At = [el: string, x: number, y: number];
  /** Structures of atoms (`x`, `y` in bond lengths) and bonds by their places, the first atom of each saying whether it shows its properties. */
  const drawn = (...parts: { atoms: At[]; bonds: [number, number, number?][]; shown?: boolean }[]) => {
    let id = 0;
    const atoms: object[] = [];
    const bonds: object[] = [];
    for (const p of parts) {
      const first = id + 1;
      p.atoms.forEach(([el, x, y], i) => atoms.push({ id: ++id, el, x: x * L, y: y * L, r: 0.2, ...(p.shown !== false && !i ? { propertiesShown: true } : {}) }));
      for (const [a, b, order = 1] of p.bonds) bonds.push({ id: 1000 + bonds.length, a: first + a, b: first + b, order });
    }
    return { atoms, bonds } as unknown as Model;
  };
  const ethanol = (x: number, y = 0, shown = true) => ({ atoms: [["C", x - 0.87, y], ["C", x, y + 0.5], ["O", x + 0.87, y]] as At[], bonds: [[0, 1], [1, 2]] as [number, number][], shown });
  /** Imatinib mesylate's near end and its partner, as they are put down: the acid beside the pyridine, whose N stands lower. */
  const pyridine = { atoms: [["C", 0, 1], ["C", 0.87, 0.5], ["C", 0.87, -0.5], ["N", 0, -1], ["C", -0.87, -0.5], ["C", -0.87, 0.5]] as At[], bonds: [[0, 1, 2], [1, 2], [2, 3, 2], [3, 4], [4, 5, 2], [5, 0]] as [number, number, number][], shown: false };
  const acid = { atoms: [["C", 1.62, 0.84], ["S", 2.62, 0.84], ["O", 2.62, 1.84], ["O", 3.62, 0.84], ["O", 2.62, -0.16]] as At[], bonds: [[0, 1], [1, 2, 2], [1, 3, 2], [1, 4]] as [number, number, number?][] };
  const gapX = (a: Box, b: Box) => Math.max(b.x0 - a.x1, a.x0 - b.x1);
  const gapY = (a: Box, b: Box) => Math.max(b.y0 - a.y1, a.y0 - b.y1);
  const alone = (m: Parameters<typeof drawn>[0]) => propertiesBoxes({ model: drawn(m) }, STYLE)[0];

  it("goes aside from the pyridine's N, by the least that clears the ring, and stays under its acid", () => {
    const model = drawn(pyridine, acid);
    const [chip] = propertiesBoxes({ model }, STYLE);
    const before = alone(acid);
    const [n] = labelBoxes(drawn(pyridine), STYLE);
    expect(over(before, n)).toBe(true);
    expect(over(chip, n)).toBe(false);
    expect(chip.y1).toBeCloseTo(before.y1, 6);
    expect(chip.x0).toBeGreaterThan(before.x0);
    // (the ring's lowest corner at the right, 0.87 bond lengths out, is the nearest line beside it)
    expect(chip.x0).toBeLessThanOrEqual(0.87 * L + CHIP_CLEAR + 1e-6);
    expect(gapX(chip, n)).toBeGreaterThanOrEqual(CHIP_CLEAR - 1e-6);
    const inLine = Math.min(chip.x1, 4 * L) - Math.max(chip.x0, 1.62 * L);
    expect(inLine).toBeGreaterThan(IN_LINE * 2 * L);
  });

  it("is where it was with nothing in the way, a neighbour close by but not met included", () => {
    const [a] = propertiesBoxes({ model: drawn(ethanol(0), ethanol(0, 3, false), ethanol(9, 0, false)) }, STYLE);
    expect(a).toEqual(alone(ethanol(0)));
    const near = { id: 90, x: a.x0 - 1.02 * L, y: (a.y0 + a.y1) / 2, text: "a" };
    expect(propertiesBoxes({ model: drawn(ethanol(0)), captions: [near] as never }, STYLE)[0]).toEqual(a);
  });

  it("goes down where no place aside is still under its structure, under the middle, by the least", () => {
    const wide = alone(ethanol(0));
    const line = (wide.y0 + wide.y1) / 2;
    const bar = { atoms: [["C", -9, line / L], ["C", 9, line / L]] as At[], bonds: [[0, 1]] as [number, number][], shown: false };
    const [chip] = propertiesBoxes({ model: drawn(ethanol(0), bar) }, STYLE);
    expect(chip.x0).toBeCloseTo(wide.x0, 6);
    expect(chip.y1).toBeCloseTo(line - CHIP_CLEAR, 6);
  });

  it("is clear of a structure far along under a long one, too", () => {
    const row = (x0: number, x1: number, y: number, shown: boolean) => ({ atoms: [["C", x0, y], ["C", x1, y]] as At[], bonds: [[0, 1]] as [number, number][], shown });
    const long = row(-30, 30, 0, true);
    const b = alone(long);
    const line = (b.y0 + b.y1) / 2 / L;
    const [chip] = propertiesBoxes({ model: drawn(long, row(-15, 15, line, false), row(16, 22, line, false)) }, STYLE);
    expect(chip.x1).toBeCloseTo(-15 * L - CHIP_CLEAR, 6);
  });

  it("keeps clear of a bond by its line, not by the box round it", () => {
    const b = alone(ethanol(0));
    // (a long bond falling away from over the chip's right: its box holds the chip, its line does not touch it)
    const slant = { atoms: [["C", b.x0 / L - 1, b.y0 / L - 6], ["C", b.x1 / L + 6, b.y1 / L + 0.2]] as At[], bonds: [[0, 1]] as [number, number][], shown: false };
    expect(propertiesBoxes({ model: drawn(ethanol(0), slant) }, STYLE)[0]).toEqual(b);
  });

  it("stands clear of words on the page, but not of its own number", () => {
    const b = alone(ethanol(0));
    const words = (of?: object) => [{ id: 90, x: b.x0, y: (b.y0 + b.y1) / 2, text: "70%", ...of }] as never;
    const [chip] = propertiesBoxes({ model: drawn(ethanol(0)), captions: words() }, STYLE);
    expect(chip.x0).toBeGreaterThan(b.x0);
    expect(propertiesBoxes({ model: drawn(ethanol(0)), captions: words({ of: { atom: 1 } }) }, STYLE)[0].x0).toBeCloseTo(b.x0, 6);
  });

  it("stands clear of a sheet of text, a molecule in 3D and the chip of a stack", () => {
    const b = alone(ethanol(0));
    const middle = (b.y0 + b.y1) / 2;
    const model = drawn(ethanol(0));
    const sheet = { id: 90, at: { x: b.x0 - 2 * L, y: b.y1 }, text: "As it was run on the larger scale." };
    const [byText] = propertiesBoxes({ model, texts: [sheet] as never }, STYLE);
    const room = sheetRoom(sheet)!;
    expect(over(b, room)).toBe(true);
    expect(Math.max(gapX(byText, room), gapY(byText, room))).toBeGreaterThanOrEqual(CHIP_CLEAR - 1e-6);

    const hcn = { id: 91, at: { x: b.x0, y: middle }, atoms: [{ el: "H", x: -1.066, y: 0, z: 0 }, { el: "C", x: 0, y: 0, z: 0 }, { el: "N", x: 1.153, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3 }] } as unknown as Molecule3D;
    const [by3d] = propertiesBoxes({ model, molecules3d: [hcn] }, STYLE);
    const seen = seenFrame(hcn, style3dOf({}));
    expect(over(b, seen)).toBe(true);
    expect(Math.max(gapX(by3d, seen), gapY(by3d, seen))).toBeGreaterThanOrEqual(CHIP_CLEAR - 1e-6);

    // (a stack beside the structure, at its height: its one line of a chip is met, where there are two records, and its structure is not)
    const record = (n: number) => drawn(ethanol(0)).atoms.map((a) => ({ ...a, id: a.id + 50 + 10 * n, x: a.x + b.x0 + 0.3 * L, propertiesShown: undefined, stack: { id: 1, record: n } }));
    const bonds = model.bonds.map((c) => ({ ...c, id: c.id + 50, a: c.a + 50, b: c.b + 50 }));
    const of = (...atoms: object[]) => ({ atoms: [...model.atoms, ...atoms], bonds: [...model.bonds, ...bonds] }) as unknown as Model;
    const [alongside] = propertiesBoxes({ model: of(...record(0)) }, STYLE);
    const [byStack] = propertiesBoxes({ model: of(...record(0)), fullModel: of(...record(0), ...record(1)) as never }, STYLE);
    expect(alongside).toEqual(b);
    expect(byStack.x0).toBeGreaterThan(b.x0);
  });

  it("is placed after those to its left and above it, whichever was drawn first", () => {
    const w = alone(ethanol(0));
    const d = (0.8 * (w.x1 - w.x0)) / L;
    const inOrder = propertiesBoxes({ model: drawn(ethanol(0), ethanol(d), ethanol(2 * d)) }, STYLE);
    expect(inOrder[0]).toEqual(w);
    for (const [i, j] of [[0, 1], [1, 2], [0, 2]]) expect(Math.max(gapX(inOrder[i], inOrder[j]), gapY(inOrder[i], inOrder[j]))).toBeGreaterThanOrEqual(CHIP_CLEAR - 1e-6);
    const backward = propertiesBoxes({ model: drawn(ethanol(2 * d), ethanol(d), ethanol(0)) }, STYLE);
    backward.reverse().forEach((b, i) => (["x0", "x1", "y0", "y1"] as const).forEach((k) => expect(b[k]).toBeCloseTo(inOrder[i][k], 6)));
    // (the upper of two first, though it is the one to the right)
    const [low, high] = propertiesBoxes({ model: drawn(ethanol(0, -0.5), ethanol(d)) }, STYLE);
    expect(high).toEqual(alone(ethanol(d)));
    expect(low.x0).toBeLessThan(alone(ethanol(0, -0.5)).x0);
  });

  it("is kept clear, where it now stands, by what is put down there", () => {
    const st = page(drawn(pyridine, acid));
    const [chip] = propertiesBoxes(st, STYLE);
    const middle = { x: chip.x1 - L / 2, y: (chip.y0 + chip.y1) / 2 };
    // (a place free as the chip stood before it gave way)
    expect(over(moved(SMALL, middle), alone(acid))).toBe(false);
    expect(over(moved(SMALL, middle), chip)).toBe(true);
    expect(over(moved(SMALL, freeRoomFor(st, SMALL, middle, STYLE)), chip)).toBe(false);
  });

  it("is found for 20 chips among 200 structures without going through all of them for each step of each", () => {
    const many = Array.from({ length: 200 }, (_, i) => ethanol((i % 20) * 3, -Math.floor(i / 20) * 3, i % 10 === 0));
    const model = drawn(...many);
    propertiesBoxes({ model }, STYLE);
    const took = Array.from({ length: 9 }, () => {
      const t = performance.now();
      propertiesBoxes({ model }, STYLE);
      return performance.now() - t;
    });
    // (a bound for a busy machine, not the time it takes: some 20 ms on a quiet one. The least of nine, since other work only ever adds to it)
    expect(Math.min(...took)).toBeLessThan(150);
  });
});
