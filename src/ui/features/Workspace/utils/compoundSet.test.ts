import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import type { LabelPlace } from "./compoundIndex";
import { compoundRows, pagesSaid, regionOf, regionText, rowNumbers, rowPages, rowsCopied, sameSources, toCheck, type StructureRead } from "./compoundSet";

const sha = "a".repeat(64);
type B = [number, number, number, number];
const model = (el: string): Model => ({ atoms: [{ id: 1, el, x: 0, y: 0, r: 0.3 }], bonds: [] });

/** A number set by structure `key` of a figure on `page`: its box, and its caption's. */
const at = (label: string, page: number, key: string, extra: Partial<LabelPlace> = {}) => ({
  label,
  place: { page, figure: [0, 100 * page, 200, 100 * page + 80] as B, key, box: [10, 70, 16, 78] as B, caption: [10, 70, 40, 78] as B, ...extra },
});

describe("a PDF's compounds as rows", () => {
  it("leaves out a picture's numbers, says a structure not read, and keeps a drawing whose identity is not whole a row of its own", () => {
    const places = [at("1", 0, "0:0"), at("2", 0, "0:1", { picture: true }), at("3", 1, "0:0"), at("4", 1, "0:1")];
    const reads: Record<string, StructureRead | null> = {
      "0:0:0": { model: model("C"), box: [1, 2, 3, 4], identity: "methane" },
      "1:0:0": null,
      "1:0:1": { model: model("C"), box: [5, 6, 7, 8], identity: null },
    };
    const { rows, unread } = compoundRows(sha, places, (p) => reads[`${p.page}:${p.key}`] ?? null, true);
    expect(unread).toEqual([{ label: "3", page: 1 }]);
    expect(rows.map((r) => rowNumbers(r.sources))).toEqual([["1"], ["4"]]);
    // (the same structure by its drawing, not by identity: never taken for the methane of page 1)
    expect(rows[1].key).toBe(`drawn ${regionText(sha, 1, [5, 6, 7, 8])}`);
    expect(rows[0].sources).toEqual([{ at: regionText(sha, 0, [1, 2, 3, 4]), caption: regionText(sha, 0, [10, 70, 40, 78]), label: "1" }]);
  });

  it("keeps a row to check whose number shares its caption with another number - \"4a,b\" - its picture the whole line", () => {
    const places = [at("4a", 0, "0:0", { shared: true }), at("6", 0, "0:1")];
    const reads: Record<string, StructureRead | null> = {
      "0:0:0": { model: model("C"), box: [1, 2, 3, 4], identity: "methane" },
      "0:0:1": { model: model("N"), box: [5, 6, 7, 8], identity: "ammonia" },
    };
    const { rows } = compoundRows(sha, places, (p) => reads[`${p.page}:${p.key}`] ?? null, true);
    expect(rows.map((r) => toCheck(r.sources, false))).toEqual(["4a shares its caption with another number", null]);
    expect(rows[0].sources[0].caption).toBe(regionText(sha, 0, [10, 70, 40, 78]));
    // (and set under another structure too: both said)
    const twice = compoundRows(sha, [...places, at("4a", 1, "0:0")], (p) => (p.page === 1 ? { model: model("O"), box: [1, 2, 3, 4], identity: "water" } : (reads[`${p.page}:${p.key}`] ?? null)), true);
    expect(toCheck(twice.rows[0].sources, false)).toBe("4a shares its caption with another number; 4a also numbers a different structure (p. 2)");
  });

  it("puts in each structure drawn with no number: its place alone, joined to a numbered row of the same whole identity, one row for repeats, any other a row of its own", () => {
    const none = (page: number, key: string) => ({ label: "", place: at("", page, key).place });
    const places = [at("1", 0, "0:0"), none(0, "0:1"), none(1, "0:0"), none(1, "0:1"), none(2, "0:0"), none(2, "0:1"), none(2, "0:2")];
    const reads: Record<string, StructureRead | null> = {
      "0:0:0": { model: model("C"), box: [1, 2, 3, 4], identity: "methane" },
      // (the numbered compound drawn again with no number: one more place on its row)
      "0:0:1": { model: model("C"), box: [5, 6, 7, 8], identity: "methane" },
      // (a reagent drawn twice: one row, both places)
      "1:0:0": { model: model("N"), box: [1, 2, 3, 4], identity: "ammonia" },
      "2:0:0": { model: model("N"), box: [1, 2, 3, 4], identity: "ammonia" },
      // (identity not whole: rows of their own, never taken for another)
      "1:0:1": { model: model("C"), box: [5, 6, 7, 8], identity: null },
      "2:0:1": { model: model("C"), box: [5, 6, 7, 8], identity: null },
      // (not read: left out, not counted)
      "2:0:2": null,
    };
    const { rows, unread } = compoundRows(sha, places, (p) => reads[`${p.page}:${p.key}`] ?? null, true);
    expect(unread).toEqual([]);
    expect(rows.map((r) => [rowNumbers(r.sources), rowPages(r.sources)])).toEqual([
      [["1"], [1]],
      [[], [2, 3]],
      [[], [2]],
      [[], [3]],
    ]);
    expect(rows[0].sources[1]).toEqual({ at: regionText(sha, 0, [5, 6, 7, 8]) });
    expect(rows.slice(1).flatMap((r) => r.sources).every((s) => s.label == null && s.caption == null)).toBe(true);
  });

  it("writes each source's region as a lasting reference, its page from 1, and reads it back", () => {
    const text = regionText(sha, 2, [10.123, 20, 30.456, 40]);
    expect(text).toBe(`pdf:${sha}/3/10.12,20,30.46,40`);
    expect(regionOf(text)).toEqual({ pdf: sha, page: 2, box: [10.12, 20, 30.46, 40] });
    expect(regionOf("pdf:x/1/0,0,1,1")).toBeNull();
    expect(rowPages([{ at: text }, { at: regionText(sha, 0, [0, 0, 1, 1]) }, { at: text }])).toEqual([3, 1]);
  });

  it("says a row's pages, and why it is to be checked", () => {
    expect(pagesSaid([3])).toBe("p. 3");
    expect(pagesSaid([3, 7, 12])).toBe("p. 3 · also p. 7, p. 12");
    expect(pagesSaid([])).toBe("");
    const at = regionText(sha, 0, [0, 0, 1, 1]);
    expect(toCheck([{ at, label: "3" }], false)).toBeNull();
    expect(toCheck([{ at, label: "3", unsure: "3 also numbers a different structure (p. 5)" }], true)).toBe(
      "3 also numbers a different structure (p. 5); parts of its drawing were not read with certainty",
    );
  });

  it("copies rows as a line each, under a line naming the columns: numbers and pages joined", () => {
    expect(rowsCopied([{ numbers: ["1", "1'"], smiles: "CCO", pages: [1, 2] }, { numbers: ["2"], smiles: "CN", pages: [4] }])).toBe("Number\tSMILES\tPage\n1, 1'\tCCO\t1, 2\n2\tCN\t4");
  });

  it("says of a row copied whose drawing states stereo its SMILES does not write that it does, in a column where any row has some", () => {
    // (penta-2,3-diene drawn in an AND group, both hands: Meno's SMILES does not write them. Ethanol beside it states nothing)
    expect(
      rowsCopied([
        { numbers: ["1"], smiles: "CC=C=CC", left: true, pages: [1] },
        { numbers: ["2"], smiles: "CCO", left: false, pages: [2, 3] },
      ]),
    ).toBe("Number\tSMILES\tstereo in the drawing\tPage\n1\tCC=C=CC\tstereo drawn, not written here\t1\n2\tCCO\t\t2, 3");
  });

  it("tells two lists of sources alike only where every place, number and mark is", () => {
    const at = regionText(sha, 0, [0, 0, 1, 1]);
    expect(sameSources([{ at, label: "1" }], [{ at, label: "1" }])).toBe(true);
    expect(sameSources([{ at, label: "1" }], [{ at, label: "1", unsure: "x" }])).toBe(false);
    expect(sameSources(undefined, undefined)).toBe(true);
    expect(sameSources([], undefined)).toBe(false);
  });
});
