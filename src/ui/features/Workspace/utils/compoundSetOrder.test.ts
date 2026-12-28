/** The order the rows of a PDF's compounds lie in on the page (docs/PDF.md, *A PDF's compounds as a set*): the PDF's, whatever order its pages were read in - and a person's own, once they have one. */
import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { CompoundSource, Model } from "../store/types";
import { memberBoxes } from "../workflow/fitFrames";
import { setMembers } from "../workflow/entries";
import { findSet } from "../workflow/flow";
import { inPdfOrder, regionText, type CompoundRow } from "./compoundSet";
import { compoundSetAdded, compoundsFilled } from "./compoundSetPage";

const sha = "c".repeat(64);

/** A chain of `n` carbons ending in an oxygen, drawn about naught. */
const chain = (n: number): Model => ({
  atoms: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, el: i < n ? "C" : "O", x: i - n / 2, y: (i % 2) * 0.5, r: 0.3 })),
  bonds: Array.from({ length: n }, (_, i) => ({ id: i + 1, a: i + 1, b: i + 2, order: 1 as const })),
});
/** Where compound `label` is drawn: on page `page`, from 0, `x` across and `y` down it. */
const at = (label: string, page: number, x: number, y: number): CompoundSource => ({ at: regionText(sha, page, [x, y, x + 60, y + 40]), label });
const row = (n: number, ...sources: CompoundSource[]): CompoundRow => ({ key: sources[0].at + sources[0].label, model: chain(n), sources });

/** Three pages' rows, of several widths, in no order: 5 and 6 side by side on the last page, 1 over 2 on the first. */
const PAGES: Record<number, CompoundRow[]> = {
  0: [row(6, at("2", 0, 50, 300)), row(2, at("1", 0, 50, 100))],
  1: [row(11, at("4", 1, 300, 100)), row(4, at("3", 1, 50, 100))],
  2: [row(3, at("6", 2, 300, 100)), row(7, at("5", 2, 50, 100)), row(5, at("7", 2, 50, 400))],
};

function made(): { doc: WorkspaceDocument; id: number } {
  const before = emptyWorkspaceDocument();
  return { doc: compoundSetAdded(before, { x: 20, y: 0 }, { name: "paper.pdf", sha256: sha }), id: before.nextWorkflowId ?? 1 };
}
/** The set filled as its pages are read in `order`, one after another: each fill given all the rows read so far. */
function filled(order: readonly number[], pages = PAGES): { doc: WorkspaceDocument; id: number } {
  const { doc, id } = made();
  let out = doc;
  order.forEach((_, k) => (out = compoundsFilled(out, id, order.slice(0, k + 1).flatMap((p) => pages[p]))));
  return { doc: out, id };
}
/** Each row of the set as it lies: its number and its box, to a thousandth. */
function lies(doc: WorkspaceDocument, id: number): string[] {
  const set = findSet(doc, id)!;
  const boxes = memberBoxes(doc, set, undefined)!;
  return setMembers(doc, set).records.map((r, k) => `${r!.sources![0].label} ${[boxes[k].x0, boxes[k].y1].map((v) => (Math.round(v * 1000) / 1000 || 0).toFixed(3)).join(",")}`);
}
const numbers = (doc: WorkspaceDocument, id: number) => lies(doc, id).map((s) => s.split(" ")[0]);
/** The set's frame and each row's box, side by side, as numbers. */
const placed = (doc: WorkspaceDocument, id: number): number[] => [findSet(doc, id)!, ...memberBoxes(doc, findSet(doc, id)!, undefined)!].flatMap(({ x0, y0, x1, y1 }) => [x0, y0, x1, y1]);
/** `doc` with the row numbered `label` moved. */
function moved(doc: WorkspaceDocument, id: number, label: string, dx: number, dy: number): WorkspaceDocument {
  const { structures, records } = setMembers(doc, findSet(doc, id)!);
  const own = new Set(structures[records.findIndex((r) => r!.sources![0].label === label)]);
  return { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (own.has(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) } };
}
const rowsOf = (...pages: number[]) => pages.flatMap((p) => PAGES[p]);

describe("the order of a PDF's compounds on the page", () => {
  it("is the PDF's - by page, then down and across it - and each lies in the same place, whatever order its pages were read in", () => {
    const once = made();
    const all = compoundsFilled(once.doc, once.id, rowsOf(0, 1, 2));
    expect(numbers(all, once.id)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
    for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      const { doc, id } = filled(order);
      expect(numbers(doc, id), order.join()).toEqual(numbers(all, once.id));
      const [there, here] = [placed(all, once.id), placed(doc, id)];
      expect(here).toHaveLength(there.length);
      here.forEach((v, k) => expect(v, order.join()).toBeCloseTo(there[k], 6));
    }
  });

  it("takes two side by side from the left, though the right one's drawing begins higher - together, or the one read after the other", () => {
    const [one, two] = [row(4, at("1", 0, 50, 104)), row(5, at("2", 0, 300, 100))];
    const { doc, id } = made();
    expect(numbers(compoundsFilled(doc, id, [two, one]), id)).toEqual(["1", "2"]);
    expect(numbers(compoundsFilled(compoundsFilled(doc, id, [two]), id, [two, one]), id)).toEqual(["1", "2"]);
    // (of two PDFs, the first's before the other's)
    const other: CompoundSource = { at: regionText("d".repeat(64), 0, [0, 0, 60, 40]), label: "S1" };
    expect(inPdfOrder([[other], two.sources, one.sources], [sha, "d".repeat(64)])).toEqual([2, 1, 0]);
  });

  it("takes a compound to the first page that draws it, read after another that does", () => {
    const later = [row(3, at("8", 2, 50, 50))];
    const { doc, id } = made();
    const first = compoundsFilled(doc, id, [...PAGES[1], ...later]);
    expect(numbers(first, id)).toEqual(["3", "4", "8"]);
    const both = [row(3, at("8", 0, 50, 50), later[0].sources[0])];
    expect(numbers(compoundsFilled(first, id, [...PAGES[1], ...both]), id)).toEqual(["8", "3", "4"]);
  });

  it("puts a family's rows, drawn once, by their numbers", () => {
    const drawn = (label: string) => [at(label, 0, 50, 100)];
    const family = [drawn("12c"), drawn("12a"), drawn("12b")];
    expect(inPdfOrder(family).map((k) => family[k][0].label)).toEqual(["12a", "12b", "12c"]);
  });

  it("holds where the set is moved, and where it is saved and opened again", () => {
    const { doc, id } = filled([2, 0]);
    const round = (v: number) => Math.round(v * 1e4) / 1e4;
    const away: WorkspaceDocument = {
      ...doc,
      model: { ...doc.model, atoms: doc.model.atoms.map((a) => ({ ...a, x: round(a.x + 7), y: round(a.y - 3) })) },
      sets: doc.sets!.map((b) => ({ ...b, x0: b.x0 + 7, x1: b.x1 + 7, y0: b.y0 - 3, y1: b.y1 - 3 })),
    };
    expect(numbers(compoundsFilled(away, id, rowsOf(0, 1, 2)), id)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });
});

describe("a person's own order of them", () => {
  /** The set as a person left it, filled with the page left: what it held lies as it lay, and the new rows, in the PDF's order, under it. */
  const kept = (doc: WorkspaceDocument, id: number, order: string[]) => {
    const was = lies(doc, id);
    const next = compoundsFilled(doc, id, rowsOf(0, 1, 2));
    expect(lies(next, id).slice(0, was.length)).toEqual(was);
    expect(numbers(next, id)).toEqual(order);
    const boxes = memberBoxes(next, findSet(next, id)!, undefined)!;
    const lowest = Math.min(...boxes.slice(0, was.length).map((b) => b.y0));
    for (const b of boxes.slice(was.length)) expect(b.y1).toBeLessThan(lowest);
  };
  const { doc, id } = filled([1, 2]);

  it("stays, with a row moved", () => {
    kept(moved(doc, id, "4", 0, -6), id, ["3", "4", "5", "6", "7", "1", "2"]);
  });

  it("stays, with a row taken out - and that one stays out", () => {
    const { structures, records } = setMembers(doc, findSet(doc, id)!);
    for (const label of ["3", "5", "7"]) {
      const k = records.findIndex((r) => r!.sources![0].label === label);
      const gone = new Set(structures[k]);
      const model = { ...doc.model, atoms: doc.model.atoms.filter((a) => !gone.has(a.id)), bonds: doc.model.bonds.filter((b) => !gone.has(b.a)) };
      const out = { ...doc, model, sets: doc.sets!.map((b) => ({ ...b, members: b.members!.filter((_, i) => i !== k) })) };
      kept(out, id, [...["3", "4", "5", "6", "7"].filter((l) => l !== label), "1", "2"]);
    }
  });

  it("stays, with a structure of their own put in, or a row drawn on to another size", () => {
    // (one standing where a row would: a member that names no place in a PDF)
    const four = PAGES[1][0];
    const own: WorkspaceDocument = { ...doc, sets: doc.sets!.map((b) => ({ ...b, members: b.members!.map((m, k) => (k === 1 && "structure" in m ? { structure: m.structure } : m)), compounds: { ...b.compounds!, put: b.compounds!.put.filter((p) => !p.startsWith(four.sources[0].at)) } })) };
    const mine = compoundsFilled(own, id, rowsOf(0, 1, 2).filter((r) => r !== four));
    expect(findSet(mine, id)!.members).toHaveLength(7);
    expect(memberBoxes(mine, findSet(mine, id)!, undefined)!.slice(0, 5)).toEqual(memberBoxes(doc, findSet(doc, id)!, undefined)!);
    const end = Math.max(...doc.model.atoms.map((a) => a.x));
    kept({ ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (a.x === end ? { ...a, y: a.y + 3 } : a)) } }, id, ["3", "4", "5", "6", "7", "1", "2"]);
  });

  it("stays, with rows a conversation puts in: they come under it", () => {
    const next = compoundsFilled(doc, id, PAGES[0], { again: true });
    expect(lies(next, id).slice(0, 5)).toEqual(lies(doc, id));
    expect(numbers(next, id)).toEqual(["3", "4", "5", "6", "7", "1", "2"]);
  });

  it("stays, with words written beside a row that would move; words elsewhere on the page change nothing", () => {
    const set = findSet(doc, id)!;
    const words = (x: number, y: number): WorkspaceDocument => ({ ...doc, captions: [{ id: 1, x, y, text: "active" }] });
    kept(words((set.x0 + set.x1) / 2, (set.y0 + set.y1) / 2), id, ["3", "4", "5", "6", "7", "1", "2"]);
    expect(numbers(compoundsFilled(words(set.x1 + 30, set.y1), id, rowsOf(0, 1, 2)), id)).toEqual(["1", "2", "3", "4", "5", "6", "7"]);
  });
});
