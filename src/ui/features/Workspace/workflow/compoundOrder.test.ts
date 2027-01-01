import { describe, expect, it } from "vitest";
import type { CompoundSource } from "../store/types";
import { placesInPdf, regionText, rowNumberKey } from "../utils/compoundSet";
import { COMPOUND_ORDER, compoundOrder, orderPressed } from "./compoundOrder";

const sha = "f".repeat(64);

/** A source on page `page` (from 0), its region's top left at (`left`, `top`) in points from the page's top left, numbered `label`. */
const source = (page: number, label?: string, top = 100, left = 50): CompoundSource => ({ at: regionText(sha, page, [left, top, left + 80, top + 60]), ...(label != null ? { label } : {}) });
const row = (sources: CompoundSource[], smiles = "C") => ({ sources, smiles });
/** The rows' numbers in `order` (each row's first). */
const numbersIn = (rows: ReturnType<typeof row>[], order: number[]) => order.map((k) => rowNumberKey(rows[k].sources));

describe("the order of a PDF's compounds in their table", () => {
  it("opens in number order, up - the one default, in one place", () => {
    expect(COMPOUND_ORDER).toEqual({ by: "number", down: false });
  });

  it("puts numbers in natural order: 2 before 10, 4a before 4b before 5 - rows alike in the set's order, a row with no number after the rest", () => {
    const labels = ["10", "4b", undefined, "3", "1", "5b", "3", "2", "4a", "5a"];
    const rows = labels.map((l, k) => row([source(k, l)]));
    const order = compoundOrder(rows, COMPOUND_ORDER);
    expect(numbersIn(rows, order)).toEqual(["1", "2", "3", "3", "4a", "4b", "5a", "5b", "10", null]);
    // (the two 3s as the set holds them)
    expect(order.filter((k) => labels[k] === "3")).toEqual([3, 6]);
    // (down: the other way, the row with no number still last)
    expect(numbersIn(rows, compoundOrder(rows, { by: "number", down: true }))).toEqual(["10", "5b", "5a", "4b", "4a", "3", "3", "2", "1", null]);
  });

  it("takes a row by the first of its numbers in that order, wherever the PDF prints it first", () => {
    expect(rowNumberKey([source(4, "12"), source(1, "3a"), source(2, "3")])).toBe("3");
    expect(rowNumberKey([source(0)])).toBeNull();
    const rows = [row([source(0, "12"), source(5, "2")]), row([source(1, "3")])];
    expect(compoundOrder(rows, COMPOUND_ORDER)).toEqual([0, 1]);
  });

  it("puts the rows with no number after the numbered, in the PDF's order - by page, then top down and left to right - up or down", () => {
    const rows = [row([source(3, undefined, 100, 50)]), row([source(0, "2")]), row([source(1, undefined, 400, 50)]), row([source(1, undefined, 100, 300)]), row([source(0, "1")])];
    const order = compoundOrder(rows, COMPOUND_ORDER);
    expect(order).toEqual([4, 1, 3, 2, 0]);
    expect(compoundOrder(rows, { by: "number", down: true })).toEqual([1, 4, 3, 2, 0]);
  });

  it("puts sources by page, then by place on the page - top down, then left to right - a row with no place after the rest", () => {
    const rows = [
      row([source(2, "a", 300, 50)]),
      row([source(0, "b", 500, 300)]),
      row([source(2, "c", 120, 400)]),
      row([source(2, "d", 120, 60)]),
      row([{ at: "not a place", label: "e" }]),
      row([source(9, "f", 10, 10), source(1, "f", 700, 500)]),
    ];
    const order = compoundOrder(rows, { by: "source", down: false });
    expect(order.map((k) => rows[k].sources[0].label)).toEqual(["b", "f", "d", "c", "a", "e"]);
    // (a row by the first place that draws it: page 2 of 10, not page 10)
    const places = placesInPdf(rows.map((r) => r.sources));
    expect(places[5]).toBeLessThan(places[0]!);
    expect(places[4]).toBeNull();
  });

  it("takes two of one row from the left by source, and with no number, though the right one begins higher", () => {
    const rows = [row([source(0, undefined, 100, 300)]), row([source(0, undefined, 106, 50)])];
    expect(compoundOrder(rows, { by: "source", down: false })).toEqual([1, 0]);
    expect(compoundOrder(rows, COMPOUND_ORDER)).toEqual([1, 0]);
  });

  it("puts SMILES as a reader sorts text - case aside, a digit before a letter - one with none after the rest", () => {
    const rows = [row([source(0, "1")], "CCO"), row([source(0, "2")], "c1ccccc1"), row([source(0, "3")], "CC"), row([source(0, "4")], "")];
    expect(compoundOrder(rows, { by: "smiles", down: false })).toEqual([1, 2, 0, 3]);
  });

  it("sorts by a column's name pressed, up - pressed again, down, and again up", () => {
    const a = orderPressed(COMPOUND_ORDER, "source");
    expect(a).toEqual({ by: "source", down: false });
    expect(orderPressed(a, "source")).toEqual({ by: "source", down: true });
    expect(orderPressed(orderPressed(a, "source"), "source")).toEqual({ by: "source", down: false });
    expect(orderPressed(COMPOUND_ORDER, "number")).toEqual({ by: "number", down: true });
  });

  it("puts several PDFs' places by PDF in the set's order, then by page", () => {
    const [paper, si] = ["a", "b"].map((c) => c.repeat(64));
    const at = (pdf: string, page: number) => ({ sources: [{ at: regionText(pdf, page, [1, 1, 2, 2]) }], smiles: "" });
    const rows = [at(si, 0), at(paper, 8), at(paper, 1), at(si, 120)];
    expect(compoundOrder(rows, { by: "source", down: false }, [paper, si])).toEqual([2, 1, 0, 3]);
    expect(compoundOrder(rows, { by: "source", down: false }, [si, paper])).toEqual([0, 3, 2, 1]);
  });
});
