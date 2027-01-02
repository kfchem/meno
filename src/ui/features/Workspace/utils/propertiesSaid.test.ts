import { describe, expect, it, vi } from "vitest";
import { rowsChip, rowsMeasured } from "../pageGl/chips";
import { PAGE_PX } from "./pageScale";
import type { Model } from "../store/types";
import { formulaRuns, propertiesReader, propertyRows } from "./propertiesSaid";

const atom = (id: number, el: string, x: number, more: object = {}) => ({ id, el, x, y: 0, r: 0.2, ...more });
/** Ethanol `k`, far from the others, its properties shown or not. */
const ethanol = (k: number, shown: boolean): Model =>
  ({
    atoms: [atom(10 * k + 1, "C", 9 * k, shown ? { propertiesShown: true } : {}), atom(10 * k + 2, "C", 9 * k + 1), atom(10 * k + 3, "O", 9 * k + 2)],
    bonds: [{ id: 10 * k + 1, a: 10 * k + 1, b: 10 * k + 2, order: 1 }, { id: 10 * k + 2, a: 10 * k + 2, b: 10 * k + 3, order: 1 }],
  }) as unknown as Model;
const said = (runs: { text: string; set?: string }[]) => runs.map((r) => (r.set ? `${r.set}(${r.text})` : r.text)).join("");

describe("what a structure's chip says", () => {
  it("is a row each: ethanol, its digits low and the charges of its ions high", () => {
    const rows = propertyRows(ethanol(0, true));
    expect(rows.map((r) => `${said(r.label)} | ${said(r.value)}`)).toEqual([
      "Formula | Clow(2)Hlow(6)O",
      "Mol. wt. | 46.07",
      "Exact mass | 46.0419",
      "Anal. | Calcd: C, 52.14; H, 13.13; O, 34.73",
      "[M+H]high(+) | 47.0491",
      "[M+Na]high(+) | 69.0311",
      "[M\u2212H]high(\u2212) | 45.0346",
    ]);
    expect(rows[0].copy).toEqual({ name: "Copy formula", text: "C2H6O" });
    expect(rows[2].copy).toEqual({ name: "Copy exact mass", text: "46.0419" });
    expect(rows[6].line).toBe("m/z [M\u2212H]\u2212: 45.0346");
  });
  it("sets a charge high and a count low, and a nuclide's number high", () => {
    expect(said(formulaRuns("C2H3O2-"))).toBe("Clow(2)Hlow(3)Olow(2)high(\u2212)");
    expect(said(formulaRuns("C5[13C]H12O6"))).toBe("Clow(5)[high(13)C]Hlow(12)Olow(6)");
  });
  it("sets a charge of two as it is drawn, the number before the sign, the last atom's count still low", () => {
    expect(said(formulaRuns("O4S-2"))).toBe("Olow(4)Shigh(2\u2212)");
    expect(said(formulaRuns("Ca+2"))).toBe("Cahigh(2+)");
    expect(said(formulaRuns("CO3-2"))).toBe("COlow(3)high(2\u2212)");
  });
  it("has no analysis of an ion alone, and has it of a salt that is one structure, for the whole", () => {
    const sodium = atom(5, "Na", 9, { charge: 1 });
    const acetate = [atom(1, "C", 0), atom(2, "C", 1), atom(3, "O", 2), atom(4, "O", 3, { charge: -1 })];
    const bonds = [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 2 }, { id: 3, a: 2, b: 4, order: 1 }];
    const rows = (atoms: object[], of: object[]) => propertyRows({ atoms, bonds: of } as unknown as Model).map((r) => r.line);
    expect(rows(acetate, bonds)).toEqual(["Formula: C2H3O2\u2212", "Mol. wt.: 59.04", "Exact mass: 59.0139", "m/z M\u2212: 59.0139"]);
    expect(rows([sodium], [])).toEqual(["Formula: Na+", "Mol. wt.: 22.99", "Exact mass: 22.9892", "m/z M+: 22.9892"]);
    expect(rows([...acetate, sodium], bonds).slice(0, 4)).toEqual(["Formula: C2H3NaO2", "Mol. wt.: 82.03", "Exact mass: 82.0031", "Anal. Calcd: C, 29.28; H, 3.69; Na, 28.02; O, 39.01"]);
  });
  it("is one row with the reason where the structure has no numbers, and nothing of it is copied as a value", () => {
    const rows = propertyRows({ atoms: [atom(1, "C", 0), atom(2, "R#", 1)], bonds: [{ id: 1, a: 1, b: 2, order: 1 }] } as unknown as Model);
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toEqual([]);
    expect(rows[0].copy).toBeUndefined();
  });
});

describe("when the numbers are asked for", () => {
  /** 200 structures, 20 with a chip. */
  const page = (): Model => {
    const all = Array.from({ length: 200 }, (_, k) => ethanol(k, k % 10 === 0));
    return { atoms: all.flatMap((m) => m.atoms), bonds: all.flatMap((m) => m.bonds) };
  };
  it("is once a structure, not at all on a drag's frames, and again only for the structure edited", () => {
    const rowsOf = vi.fn(propertyRows);
    const read = propertiesReader(rowsOf);
    let model = page();
    // (each ethanol has ids of its own, so each is asked once)
    const first = read(model);
    expect(first).toHaveLength(20);
    expect(rowsOf).toHaveBeenCalledTimes(20);
    for (let f = 0; f < 60; f++) {
      model = { ...model, atoms: model.atoms.map((a) => (a.id < 10 ? { ...a, x: a.x + 0.1 } : a)) };
      // (the very chips: the structures are not told apart again)
      expect(read(model)).toBe(first);
    }
    expect(rowsOf).toHaveBeenCalledTimes(20);
    const edited = { ...model, atoms: model.atoms.map((a) => (a.id === 3 ? { ...a, el: "S" } : a)) };
    expect(said(read(edited)[0].rows[0].value)).toBe("Clow(2)Hlow(6)S");
    expect(rowsOf).toHaveBeenCalledTimes(21);
    const other = { ...edited, atoms: edited.atoms.map((a) => (a.id === 13 ? { ...a, el: "S" } : a)) };
    read(other);
    expect(rowsOf).toHaveBeenCalledTimes(21);
  });
});

describe("a chip of rows", () => {
  it("hangs from its top, a line and a region a row, the low digit smaller and lower than its line", () => {
    const rows = propertyRows(ethanol(0, true));
    const size = rowsMeasured(rows);
    const drawn = rowsChip("k", rows, { x: 0, y: 0 }, size, { opacity: 1, fill: 1 });
    expect(drawn.box.y1).toBe(0);
    expect(drawn.box.y0).toBeCloseTo(-size.height * PAGE_PX, 9);
    expect(size.height).toBe(10 + 7 * 18);
    expect(drawn.regions.map((r) => r.part)).toEqual(["chip", ...rows.map((r) => r.key)]);
    const [c, two] = drawn.texts.filter((t) => t.key.startsWith("k:formula:v"));
    expect(two.sizePx).toBeLessThan(c.sizePx);
    expect(two.y).toBeLessThan(c.y);
  });
});
