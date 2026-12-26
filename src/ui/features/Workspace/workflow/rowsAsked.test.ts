import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, emptyWorkspaceDocument, setFigureChecked, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { CompoundSource, Model } from "../store/types";
import { regionText, rowNumbers, type CompoundRow } from "../utils/compoundSet";
import { compoundSetAdded, compoundsFilled, compoundsThere } from "../utils/compoundSetPage";
import { atomAs } from "../utils/figures";
import { rowCheck } from "../utils/rowCheck";
import { CHECKED } from "./answers";
import { EVERY } from "./asked";
import { ASKED_W, checkCardAt, CHECK_HIGH } from "./askedCard";
import { setMembers } from "./entries";
import { FIGURE, figureOf, figuresLaid, LETTERS, type FigureAsked } from "./figureAsked";
import { findSet, TO_CHECK, wiredMembers } from "./flow";
import { checkGives } from "./look";
import { placeCard } from "./place";
import { rowsAsked, rowsAnswered } from "./rowsAsked";
import { readWorkflow } from "./saved";

const sha = "d".repeat(64);

/** Ethanol read from page `page` of the PDF at `x`, `y` (points, its first carbon's), its bonds 14.4 long; its O marked, where `unsure`; `el`, that O drawn as another. */
function read(page: number, x: number, y: number, unsure?: string, el = "O"): Model {
  const seen = (dx: number, dy: number) => ({ sha256: sha, page, x: x + dx, y: y + dy, bond: 14.4 });
  const bonds: Model["bonds"] = [{ id: 1, a: 1, b: 2, order: 1 }, { id: 2, a: 2, b: 3, order: 1 }];
  const atoms: Model["atoms"] = [
    { id: 1, el: "C", x: -1, y: 0, r: 0.3, seen: seen(0, 0) },
    { id: 2, el: "C", x: 0, y: 0.5, r: 0.3, seen: seen(12.5, -7.2) },
    { id: 3, el, x: 1, y: 0, r: 0.3, seen: seen(25, 0) },
  ];
  if (unsure) atoms[2] = { ...atoms[2], unsure: { said: [unsure], as: atomAs(atoms[2], bonds) } };
  return { atoms, bonds };
}
const place = (page: number, x: number, y: number, label: string, unsure?: string): CompoundSource => ({ at: regionText(sha, page, [x - 2, y - 12, x + 32, y + 6]), caption: regionText(sha, page, [x + 10, y + 12, x + 18, y + 20]), label, ...(unsure ? { unsure } : {}) });
const also = (label: string, p: string) => `${label} also numbers a different structure (${p})`;

/** Five compounds: 1, sure; 2, its O in doubt; 3 on page 1 and 3 on page 2, two structures; 4, its caption shared with another. */
const ROWS: CompoundRow[] = [
  { key: "one", model: read(0, 100, 100), sources: [place(0, 100, 100, "1")] },
  { key: "two", model: read(0, 100, 200, "Read as O, as near to Q"), sources: [place(0, 100, 200, "2")] },
  { key: "three", model: read(0, 100, 300, undefined, "N"), sources: [place(0, 100, 300, "3", also("3", "p. 2")), place(2, 100, 300, "3", also("3", "p. 2"))] },
  { key: "other", model: read(1, 100, 100, undefined, "S"), sources: [place(1, 100, 100, "3", also("3", "p. 1"))] },
  { key: "four", model: read(1, 100, 200, undefined, "F"), sources: [place(1, 100, 200, "4", "4 shares its caption with another number")] },
];
function page(rows: readonly CompoundRow[] = ROWS): { doc: WorkspaceDocument; set: number } {
  const before = emptyWorkspaceDocument();
  const set = before.nextWorkflowId ?? 1;
  return { doc: compoundsFilled(compoundSetAdded(before, { x: 20, y: 0 }, { name: "made-up.pdf", sha256: sha }), set, rows), set };
}
const asked = (doc: WorkspaceDocument, set: number) => rowsAsked(doc, findSet(doc, set)!);
const sources = (doc: WorkspaceDocument, set: number) => setMembers(doc, findSet(doc, set)!).records.map((r) => r!.sources!);
const toCheck = (doc: WorkspaceDocument, set: number) => {
  const { structures, records } = setMembers(doc, findSet(doc, set)!);
  return structures.flatMap((ids, k) => (rowCheck(doc.model, ids, records[k]!.sources!) ? [k] : []));
};

describe("what a set of a PDF's compounds asks beside To check", () => {
  it("asks once of each row that exit gives, a number under two structures as one question, each beside its figure", () => {
    const { doc, set } = page();
    const { waiting, rows, of } = asked(doc, set);
    expect([rows, of]).toEqual([4, 5]);
    expect(wiredMembers(doc, { set, exit: TO_CHECK }, findSet(doc, set)!).structures).toHaveLength(4);
    expect(waiting.map((w) => [w.question.kind, w.named, w.question.said])).toEqual([
      ["reading", "2 \u00b7 p. 1", "Read as O, as near to Q"],
      ["number", "3", "Which structure is 3?"],
      ["reading", "4 \u00b7 p. 2", "4 shares its caption with another number"],
    ]);
    // (the doubted O lit, and its place in the figure; the figure has the number under it too)
    expect(waiting[0].question.atoms).toEqual([2]);
    expect(waiting[0].figures).toEqual([{ pdf: sha, page: 0, box: [98, 188, 132, 222], bond: 14.4, about: [[125, 200]] }]);
    expect(waiting[1].figures.map((f) => [f.page, f.called])).toEqual([[0, "This one \u00b7 p. 1 \u00b7 also p. 3"], [1, "That one \u00b7 p. 2"]]);
    expect([...waiting[1].drawn!.values()].map((c) => c.drawn().atoms[2].el)).toEqual(["N", "S"]);
    expect(waiting[0].question.choices).toEqual([]);
  });

  it("says a row is as its figure has it: it leaves To check, and that row alone", () => {
    const { doc, set } = page();
    const [q] = asked(doc, set).waiting;
    const next = rowsAnswered(doc, set, [{ key: q.question.key, choice: CHECKED }]);
    expect(toCheck(doc, set)).toEqual([1, 2, 3, 4]);
    expect(toCheck(next, set)).toEqual([2, 3, 4]);
    // (the same edit as the menu's own)
    expect(next).toEqual(setFigureChecked(doc, [...q.ids!], true));
    // (a choice there is not, a question of another set: nothing)
    expect(rowsAnswered(doc, set, [{ key: q.question.key, choice: "O" }])).toBe(doc);
    expect(rowsAnswered(doc, set, [{ key: "none", choice: CHECKED }])).toBe(doc);
  });

  it("gives a number to the one that has it, the other's structure staying without it; or to both - and the PDF read on changes neither", () => {
    const { doc, set } = page();
    const q = asked(doc, set).waiting[1].question;
    const [three, other] = q.choices;
    const labels = (d: WorkspaceDocument) => sources(d, set).map((s) => rowNumbers(s).join());
    const that = rowsAnswered(doc, set, [{ key: q.key, choice: other }]);
    expect(labels(that)).toEqual(["1", "2", "", "3", "4"]);
    expect(toCheck(that, set)).toEqual([1, 4]);
    expect(that.model).toBe(doc.model);
    const mine = rowsAnswered(doc, set, [{ key: q.key, choice: three }]);
    expect(labels(mine)).toEqual(["1", "2", "3", "", "4"]);
    const both = rowsAnswered(doc, set, [{ key: q.key, choice: EVERY }]);
    expect(labels(both)).toEqual(["1", "2", "3", "3", "4"]);
    expect(toCheck(both, set)).toEqual([1, 4]);
    expect(rowsAnswered(doc, set, [{ key: q.key, choice: "no row" }])).toBe(doc);
    for (const d of [that, mine, both]) {
      // (its pages gone through again: every row is there, and stays as it was said to be - a place found since comes on)
      expect(compoundsThere(d, set, ROWS)).toBe(true);
      const more = ROWS.map((r) => (r.key === "other" ? { ...r, sources: [...r.sources, place(3, 100, 100, "9")] } : r));
      const on = compoundsFilled(d, set, more);
      expect(findSet(on, set)!.members).toHaveLength(5);
      expect(sources(on, set)[3]).toHaveLength(2);
      expect(toCheck(on, set)).toEqual([1, 4]);
      // (and saved, and opened)
      const opened = readWorkflow(JSON.parse(JSON.stringify({ sets: d.sets, steps: [], wires: [] })))!;
      expect(opened.sets).toEqual(d.sets);
    }
  });

  it("is answered in one step to undo, however many rows it is of", () => {
    const { doc, set } = page();
    const held = createWorkspaceDocument();
    const store = createEditorStore(held);
    connectStoreToDocument(store, held);
    held.edit("a set of a PDF", () => doc);
    const now = () => held.getState();
    const { model, sets } = now();
    const [reading, number] = asked(now(), set).waiting.map((x) => x.question);
    store.getState().answerRows(set, [{ key: number.key, choice: number.choices[0] }]);
    expect(toCheck(now(), set)).toEqual([1, 4]);
    held.undo();
    expect([now().model, now().sets]).toEqual([model, sets]);
    store.getState().answerRows(set, [{ key: reading.key, choice: CHECKED }, { key: number.key, choice: EVERY }]);
    expect(toCheck(now(), set)).toEqual([4]);
    held.undo();
    expect([now().model, now().sets]).toEqual([model, sets]);
  });

  it("asks nothing of what was put right by hand, nor of a number whose other structure was taken out but whether it is so", () => {
    const { doc, set } = page();
    const mended = { ...doc, model: { ...doc.model, atoms: doc.model.atoms.map((a) => (a.unsure ? { ...a, el: "N" } : a)) } };
    expect(asked(mended, set).waiting.map((w) => w.named)).toEqual(["3", "4 \u00b7 p. 2"]);
    const alone = { ...doc, sets: doc.sets!.map((b) => ({ ...b, members: b.members!.filter((_, k) => k !== 3) })) };
    expect(asked(alone, set).waiting.map((w) => [w.question.kind, w.named])).toEqual([["reading", "2 \u00b7 p. 1"], ["reading", "3 \u00b7 p. 1 \u00b7 also p. 3"], ["reading", "4 \u00b7 p. 2"]]);
  });

  it("asks a number of three structures of all three, All of them the last choice", () => {
    const third: CompoundRow = { key: "third", model: read(2, 100, 100, undefined, "Cl"), sources: [place(3, 100, 100, "3", also("3", "p. 1, p. 2"))] };
    const { doc, set } = page([...ROWS, third]);
    const q = asked(doc, set).waiting[1];
    expect([q.question.choices.length, q.question.every, q.figures.map((f) => f.called)]).toEqual([3, 3, ["This one \u00b7 p. 1 \u00b7 also p. 3", "That one \u00b7 p. 2", "That one \u00b7 p. 4"]]);
    const one = rowsAnswered(doc, set, [{ key: q.question.key, choice: q.question.choices[2] }]);
    expect(sources(one, set).map((s) => rowNumbers(s).join())).toEqual(["1", "2", "", "", "4", "3"]);
  });

  it("stands clear of a card put on the page after it", () => {
    const { doc, set } = page();
    const at = checkCardAt(checkGives(findSet(doc, set)!));
    // (let go over it: under it; none to check, where it was let go)
    const put = placeCard(doc, at.x + ASKED_W / 2, at.y);
    expect(put.y).toBeLessThan(at.y - CHECK_HIGH);
    const answered = setFigureChecked(doc, doc.model.atoms.map((a) => a.id), true);
    expect(placeCard(answered, at.x + ASKED_W / 2, at.y).y).toBeCloseTo(at.y, 6);
  });

  it("is worked out in little time for two hundred rows of thirty-three atoms", () => {
    /** Its ethanol with a chain of thirty more on it. */
    const long = (m: Model): Model => ({
      atoms: [...m.atoms, ...Array.from({ length: 30 }, (_, i) => ({ ...m.atoms[0], id: i + 4, x: -2 - i }))],
      bonds: [...m.bonds, ...Array.from({ length: 30 }, (_, i) => ({ id: i + 3, a: i ? i + 3 : 1, b: i + 4, order: 1 as const }))],
    });
    const many = Array.from({ length: 200 }, (_, n): CompoundRow => ({ key: `r${n}`, model: long(read(n, 100, 100, "Read as O, as near to Q")), sources: [place(n, 100, 100, String(n + 1), n % 4 < 2 ? also(String(n + 1), "p. 9") : undefined)] }));
    const { doc, set } = page(many);
    asked(doc, set);
    const times = Array.from({ length: 9 }, () => {
      const fresh = { ...doc, model: { atoms: [...doc.model.atoms], bonds: [...doc.model.bonds] } };
      const from = performance.now();
      expect(asked(fresh, set).waiting).toHaveLength(200);
      return performance.now() - from;
    });
    console.info(`200 rows asked: ${Math.min(...times).toFixed(1)} ms`);
    expect(Math.min(...times)).toBeLessThan(60);
  });
});

describe("the page's own figure beside a question", () => {
  const fig = (w: number, h: number, more: Partial<FigureAsked> = {}): FigureAsked => ({ pdf: sha, page: 0, box: [0, 0, w, h], bond: 14.4, about: [], ...more });

  it("is shown whole with its letters read, no larger than need be, and round the doubt where all of it would be too small", () => {
    // (a figure of 100 by 60 points, letters of 10: 13 px tall, so 130 by 78)
    const [small] = figuresLaid([fig(100, 60)], 240).figures;
    expect([small.w, small.h, small.letters]).toEqual([130, 78, 13].map((v) => expect.closeTo(v, 6)));
    expect(small.x).toBeCloseTo(55, 6);
    // (one 600 wide would have letters of 4 px: as much round the place in doubt as fits with letters of 8, never past its edge)
    const [part] = figuresLaid([fig(600, 100, { about: [[590, 50]] })], 240).figures;
    expect([part.letters, part.box]).toEqual([expect.closeTo(LETTERS.least, 6), [300, 0, 600, 100].map((v) => expect.closeTo(v, 6))]);
    expect(part.w).toBeCloseTo(240, 6);
    expect(figuresLaid([fig(600, 600, { about: [[10, 300]] })], 240).figures[0].h).toBeCloseTo(FIGURE.most, 6);
  });

  it("stands beside another where the letters of both are read so, else over it", () => {
    const two = figuresLaid([fig(100, 60, { called: "This one" }), fig(100, 60, { called: "That one" })], 240);
    expect(two.figures.map((f) => f.top)).toEqual([0, 0]);
    expect(two.figures[1].x).toBeCloseTo(123, 6);
    expect(two.high).toBeCloseTo(117 * 0.6 + FIGURE.called + FIGURE.gap, 6);
    const over = figuresLaid([fig(200, 60, { called: "This one" }), fig(200, 60, { called: "That one" })], 240);
    expect(over.figures[1].top).toBeGreaterThan(over.figures[0].h);
  });

  it("is of the place the drawing was read from, and leaves out a number far from it", () => {
    const far = { ...place(1, 100, 100, "3"), caption: regionText(sha, 1, [100, 300, 110, 310]) };
    expect(figureOf([place(0, 100, 100, "3"), far], [{ sha256: sha, page: 1, x: 100, y: 100, bond: 12 }])).toEqual({ pdf: sha, page: 1, box: [98, 88, 132, 106], bond: 12, about: [] });
    expect(figureOf([{ at: "nowhere" }], [])).toBeNull();
  });
});
