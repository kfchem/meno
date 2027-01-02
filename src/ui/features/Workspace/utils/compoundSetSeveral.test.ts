/**
 * Several PDFs' compounds as one set, on the page (docs/PDF.md, *A paper and its supporting information*): asked for of PDFs selected
 * together, or of one more PDF for a set there is; undone; a PDF taken off the page; saved and opened. The figures' reading is played.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Box } from "../../../../lib/pdf/figures";
import type { PageText } from "../../../../lib/pdf/text";
import type { Model } from "../store/types";
import type { CompoundLabel } from "./pageStructures";
import { drawnFromSmiles } from "./smilesDrawn";

/** What a PDF's page draws, by PDF and page: each structure's SMILES, and its number - none, drawn with none. */
const drawn = new Map<string, { smiles: string; label?: string }[]>();
/** What its text says. */
const words = new Map<string, string>();
const FIGURE: Box = [100, 100, 500, 250];
const boxAt = (k: number): Box => [120 + 100 * k, 120, 200 + 100 * k, 180];
const models = new Map<string, Model>();
const structure = (sha: string, page: number, k: number) => {
  const it = drawn.get(`${sha}:${page}`)?.[k];
  // (none read, for one that cannot be)
  if (!it?.smiles) return null;
  const id = `${sha}:${page}:${k}`;
  return { read: { model: models.get(id) ?? models.set(id, drawnFromSmiles(it.smiles)).get(id)! }, box: boxAt(k) };
};
/** Pages whose reading waits till let go. */
const waits = new Map<string, Promise<void>>();
vi.mock("./pdfStructures", () => ({
  pdfPageLabels: (sha: string) => async (page: number) => {
    await waits.get(sha);
    return [{ figure: FIGURE, labels: (drawn.get(`${sha}:${page}`) ?? []).flatMap((d, k): CompoundLabel[] => (d.label ? [{ label: d.label, key: `0:${k}`, box: [150, 200, 160, 210] }] : [])) }];
  },
  pickedStructure: (sha: string, at: { page: number; key: string }) => structure(sha, at.page, Number(at.key.slice(2))),
  structuresKept: (sha: string, page: number) => (drawn.get(`${sha}:${page}`) ?? []).map((_d, k) => ({ ...structure(sha, page, k)!, key: `0:${k}` })),
}));
vi.mock("../../../../lib/pdf/text", async (real) => ({
  ...(await real<object>()),
  textOf: async (sha: string, page: number): Promise<PageText> => {
    const said = words.get(`${sha}:${page}`) ?? "";
    const codes = [...said].map((c) => c.codePointAt(0)!);
    return { codes: Uint32Array.from(codes), bold: new Uint8Array(codes.length), boxes: Float32Array.from(codes.flatMap((_c, i) => [i * 5, 10, i * 5 + 5, 18])) };
  },
}));

const { connectStoreToDocument, documentOf, storeOf } = await import("../store");
const { createWorkspaceDocument } = await import("../document");
const { compoundsAsSet, forgetCompoundFills } = await import("./compoundSetFill");
const { fillOf, fillReading, fillStopped, useCompoundFills } = await import("./compoundFills");
const { forgetIndex, indexGoing, stopIndex } = await import("./compoundIndex");
const { rowNumbers, rowPdfs } = await import("./compoundSet");
const { compoundRowsIn, readCompounds } = await import("./compoundRowsNow");
const { compoundsThere } = await import("./compoundSetPage");
const { compoundItems } = await import("./compoundItems");
const { holdsCompounds, rowCheck } = await import("./rowCheck");
const { findSet } = await import("../workflow/flow");
const { readWorkflow } = await import("../workflow/saved");

const PAPER = "a".repeat(64);
const SI = "b".repeat(64);
const DATA = "c".repeat(64);
const names: Record<string, string> = { [PAPER]: "paper.pdf", [SI]: "SI.pdf", [DATA]: "data.pdf" };
const A4: [number, number] = [595, 842];

/** A workspace with PDFs side by side, left to right as named. */
function workspace(...shas: string[]) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  shas.forEach((sha256, k) => store.getState().addPdfs([{ name: names[sha256], sha256, pages: [A4, A4] }], { x: 100 * k, y: 0 }));
  const idOf = (sha: string) => store.getState().pdfs.find((p) => p.sha256 === sha)!.id;
  const set = (id: number) => findSet(documentOf(store)!.getState(), id)!;
  /** Each row: its numbers, its places by PDF, and why it is to check. */
  const rows = (id: number) => {
    const d = documentOf(store)!.getState();
    return (set(id).members ?? [])
      .flatMap((m) => ("structure" in m ? [m] : []))
      .map((m) => {
        const sources = m.record?.sources ?? [];
        const why = rowCheck(d.model, m.structure, sources);
        return `${rowNumbers(sources).join(",")}: ${rowPdfs(sources).map((p) => `${names[p.pdf]} ${p.pages.join(",")}`).sort().join("; ")}${why ? ` - ${why}` : ""}`;
      })
      .sort();
  };
  const read = (id: number) => vi.waitFor(() => expect([fillOf(useCompoundFills.getState().fills, documentOf(store), id)!].flatMap((f) => [f, ...(f.rest ?? [])]).every((f) => !f.reading && f.read === f.of)).toBe(true));
  return { store, doc, idOf, set, rows, read };
}

afterEach(() => {
  forgetCompoundFills();
  [PAPER, SI, DATA].forEach(forgetIndex);
  for (const m of [drawn, words, waits, models]) m.clear();
});

/** A paper of three compounds, and its supporting information: 1 drawn again, another 2, S1 of its own, and 3's data under its number alone. */
function paperAndSi() {
  drawn.set(`${PAPER}:0`, [{ smiles: "CCO", label: "1" }, { smiles: "CC(C)=O", label: "2" }]);
  drawn.set(`${PAPER}:1`, [{ smiles: "CC#N", label: "3" }]);
  drawn.set(`${SI}:0`, [{ smiles: "CCO", label: "1" }, { smiles: "CCC", label: "2" }]);
  drawn.set(`${SI}:1`, [{ smiles: "CC(C)=O", label: "S1" }]);
  words.set(`${SI}:1`, "The compound 3 was a colourless oil.");
}
const JOINED = [
  "1: SI.pdf 1; paper.pdf 1",
  // (acetone, 2 in the one and S1 in the other: two rows, each saying so)
  "2: SI.pdf 1 - 2 also numbers a different structure (paper.pdf, p. 1)",
  "2: paper.pdf 1 - the same structure is also S1 (SI.pdf, p. 2); 2 also numbers a different structure (SI.pdf, p. 1)",
  "3: SI.pdf 2; paper.pdf 2",
  "S1: SI.pdf 2 - the same structure is also 2 (paper.pdf, p. 1)",
];

describe("several PDFs' compounds as one set", () => {
  it("gives a paper and its supporting information one table: a compound in both one row, one number's two structures both to check, whichever stands first", async () => {
    for (const order of [[PAPER, SI], [SI, PAPER]]) {
      paperAndSi();
      const { store, idOf, set, rows, read } = workspace(...order);
      const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
      await read(id);
      await vi.waitFor(() => expect(rows(id)).toEqual(JOINED));
      expect(documentOf(store)!.getState().sets).toHaveLength(1);
      // (in the order they are on the page: the set named so, and filled from them so)
      expect(set(id).compounds!.pdfs).toEqual(order);
      expect(set(id).name).toBe(`Compounds of ${names[order[0]]} and ${names[order[1]]}`);
      // (an SD file says each row's PDFs, and the pages in each)
      const three = set(id).members!.flatMap((m) => ("structure" in m && rowNumbers(m.record!.sources!).includes("3") ? [m.record!.sources!] : []))[0];
      expect(compoundItems(three, names)).toEqual([["Number", "3"], ["Pages", "2\n2"], ["PDF", "paper.pdf\nSI.pdf"]]);
      // (asked for again, the same set, as it was)
      const was = set(id).members;
      expect(compoundsAsSet(store, [idOf(SI), idOf(PAPER)])).toBe(id);
      await read(id);
      expect(set(id).members).toEqual(was);
      forgetCompoundFills();
      [PAPER, SI].forEach(forgetIndex);
    }
  });

  it("is one step: undone, the set is gone, rows and all; redone, it is back filled", async () => {
    paperAndSi();
    const { store, doc, idOf, set, rows, read } = workspace(PAPER, SI);
    const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(JOINED));
    doc.undo();
    expect(set(id)).toBeUndefined();
    expect(doc.getState().model.atoms).toEqual([]);
    doc.redo();
    expect(rows(id)).toEqual(JOINED);
  });

  it("begins no PDF at its turn that the person stopped meanwhile, and says so", async () => {
    paperAndSi();
    let go = () => {};
    const wait = new Promise<void>((done) => (go = done));
    waits.set(PAPER, wait);
    waits.set(SI, wait);
    const { store, idOf } = workspace(PAPER, SI);
    const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
    // (read for a number's card before its turn, and stopped there)
    void readCompounds(SI, "SI.pdf", 2);
    await Promise.resolve();
    stopIndex(SI);
    go();
    const fill = () => fillOf(useCompoundFills.getState().fills, documentOf(store), id);
    await vi.waitFor(() => expect(fill()).toMatchObject({ read: 2, reading: false }));
    await vi.waitFor(() => expect(indexGoing(SI)).toBe(false));
    for (let k = 0; k < 5; k++) await new Promise((done) => setTimeout(done, 0));
    expect(fillStopped(fill())).toMatch(/^analysis of SI\.pdf stopped at (0|50) %$/);
  });

  it("reads one PDF after another, saying which: the second's rows are awaited, the first's own there", async () => {
    paperAndSi();
    let go = () => {};
    waits.set(SI, new Promise((done) => (go = done)));
    const { store, idOf, rows, read } = workspace(PAPER, SI);
    const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
    const said = () => fillReading(fillOf(useCompoundFills.getState().fills, documentOf(store), id));
    expect(said()).toBe("analyzing paper.pdf, 0 %");
    await vi.waitFor(() => expect(said()).toBe("analyzing SI.pdf, 0 %"));
    await vi.waitFor(() => expect(rows(id)).toEqual(["1: paper.pdf 1", "2: paper.pdf 1", "3: paper.pdf 2"]));
    go();
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(JOINED));
  });

  it("adds a PDF to the set of another: one step, undone with its rows; a row taken out stays out, an edited name stays", async () => {
    paperAndSi();
    const { store, doc, idOf, set, rows, read } = workspace(PAPER, SI);
    const id = compoundsAsSet(store, idOf(PAPER))!;
    await read(id);
    const alone = ["1: paper.pdf 1", "2: paper.pdf 1", "3: paper.pdf 2"];
    await vi.waitFor(() => expect(rows(id)).toEqual(alone));
    expect(set(id).name).toBe("Compounds of paper.pdf");
    expect(compoundsAsSet(store, [idOf(PAPER), idOf(SI)])).toBe(id);
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(JOINED));
    expect(set(id).name).toBe("Compounds of paper.pdf and SI.pdf");
    doc.undo();
    expect(rows(id)).toEqual(alone);
    expect(set(id).compounds!.pdfs).toEqual([PAPER]);
    doc.redo();
    expect(rows(id)).toEqual(JOINED);
  });

  it("asked for of three, takes the third into the set of two", async () => {
    paperAndSi();
    drawn.set(`${DATA}:0`, [{ smiles: "CC#N", label: "3" }]);
    const { store, idOf, set, rows, read } = workspace(PAPER, SI, DATA);
    const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
    await read(id);
    expect(compoundsAsSet(store, [PAPER, SI, DATA].map(idOf))).toBe(id);
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(JOINED.map((r) => (r.startsWith("3") ? "3: SI.pdf 2; data.pdf 1; paper.pdf 2" : r))));
    expect(set(id).name).toBe("Compounds of paper.pdf and 2 more PDFs");
  });

  it("keeps a PDF's rows, and what they make the others say, once it is off the page - asked for again of the PDF left, saved and opened too", async () => {
    paperAndSi();
    const first = workspace(PAPER, SI);
    const id = compoundsAsSet(first.store, [first.idOf(PAPER), first.idOf(SI)])!;
    await first.read(id);
    await vi.waitFor(() => expect(first.rows(id)).toEqual(JOINED));
    first.store.getState().removePdf(first.idOf(SI));
    expect(first.rows(id)).toEqual(JOINED);
    // (as a file holds it: its sets read back as data)
    const was = first.doc.getState();
    const sets = readWorkflow(JSON.parse(JSON.stringify({ sets: was.sets, steps: [], wires: [] })))!.sets;
    forgetCompoundFills();
    [PAPER, SI].forEach(forgetIndex);
    // (opened: the set says its two PDFs still, and the one on the page opens it)
    const doc = createWorkspaceDocument();
    doc.edit("opened", () => ({ ...was, sets }));
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    const opened = findSet(doc.getState(), id)!;
    expect(opened.compounds!.pdfs).toEqual([PAPER, SI]);
    expect(holdsCompounds(opened)).toBe(true);
    expect(compoundsAsSet(store, store.getState().pdfs.map((p) => p.id))).toBe(id);
    await vi.waitFor(() => expect(fillOf(useCompoundFills.getState().fills, documentOf(store), id)).toMatchObject({ read: 2, reading: false }));
    await new Promise((done) => setTimeout(done, 50));
    const whys = findSet(doc.getState(), id)!.members!.flatMap((m) => ("structure" in m ? [`${rowNumbers(m.record!.sources!)}: ${m.record!.sources!.flatMap((s) => s.unsure ?? [])}`] : []));
    expect(whys.sort()).toEqual(["1: ", "2: 2 also numbers a different structure (a PDF no longer on the page, p. 1)", "2: 2 also numbers a different structure (paper.pdf, p. 1)", "3: ", "S1: the same structure is also 2 (paper.pdf, p. 1)"]);
  });

  it("gives a conversation asking for one of them the rows as the set has them: put again, nothing in it changes", async () => {
    paperAndSi();
    const { store, doc, idOf, rows, read } = workspace(PAPER, SI);
    const id = compoundsAsSet(store, [idOf(PAPER), idOf(SI)])!;
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(JOINED));
    const si = store.getState().pdfs.find((p) => p.sha256 === SI)!;
    const asked = (await compoundRowsIn(doc.getState(), id, si)).rows;
    expect(asked.map((r) => rowNumbers(r.sources).join()).sort()).toEqual(["1", "2", "3", "S1"]);
    expect(compoundsThere(doc.getState(), id, asked)).toBe(true);
    // (on its own, in no set: its own rows alone)
    expect((await compoundRowsIn(doc.getState(), null, si)).rows.flatMap((r) => r.sources.flatMap((s) => s.unsure ?? []))).toEqual([]);
  });

  /** The rows of `shas`' set, its PDFs added to it one at a time in this order - or, `atOnce`, all selected together. */
  async function filled(shas: string[], atOnce = false) {
    const { store, idOf, rows, read } = workspace(...shas);
    let id = 0;
    for (const k of atOnce ? [shas.length] : shas.map((_s, i) => i + 1)) {
      id = compoundsAsSet(store, shas.slice(0, k).map(idOf))!;
      await read(id);
      await new Promise((done) => setTimeout(done, 60));
    }
    const out = rows(id);
    forgetCompoundFills();
    shas.forEach(forgetIndex);
    return out;
  }
  const ORDERS = [[PAPER, SI, DATA], [PAPER, DATA, SI], [SI, PAPER, DATA], [SI, DATA, PAPER], [DATA, PAPER, SI], [DATA, SI, PAPER]];

  it("gives the same rows whichever order PDFs are added in, one at a time or all together: a drawing with no number, and a number only named", async () => {
    // (ethanol drawn with no number, as 1 and as S4: three rows; acetonitrile and propane both 3, which the paper's text only names)
    drawn.set(`${PAPER}:0`, [{ smiles: "CCO" }]);
    words.set(`${PAPER}:1`, "The compound 3 was a colourless oil.");
    drawn.set(`${SI}:0`, [{ smiles: "CCO", label: "1" }, { smiles: "CC#N", label: "3" }]);
    drawn.set(`${DATA}:0`, [{ smiles: "CCO", label: "S4" }, { smiles: "CCC", label: "3" }]);
    const once = await filled(ORDERS[0], true);
    expect(once.map((r) => r.split(" - ")[0])).toEqual(["1: SI.pdf 1", "3: SI.pdf 1", "3: data.pdf 1", ": paper.pdf 1", "S4: data.pdf 1"]);
    // (why each is to check, the PDFs named in the order they were added)
    const words_ = (of: string[]) => of.map((r) => r.split(/ - | and /).sort());
    for (const order of ORDERS) expect([order, words_(await filled(order))]).toEqual([order, words_(once)]);
  }, 20_000);

  it("says on both rows that they have the same places, where a third PDF shows two rows there to be one compound", async () => {
    drawn.set(`${PAPER}:0`, [{ smiles: "CCO", label: "1" }]);
    drawn.set(`${SI}:0`, [{ smiles: "CCO", label: "S1" }]);
    drawn.set(`${DATA}:0`, [{ smiles: "CCO", label: "1" }, { smiles: "CCO", label: "S1" }]);
    expect(await filled(ORDERS[0], true)).toEqual(["1,S1: SI.pdf 1; data.pdf 1; paper.pdf 1"]);
    const two = "1,S1: SI.pdf 1; data.pdf 1; paper.pdf 1 - another row of this set has the same places";
    expect(await filled(ORDERS[0])).toEqual([two, two].map((r, k) => (k ? r.replace("1,S1", "S1,1") : r)));
  });

  it("never puts the place a PDF names a number at on another PDF's structure where it draws one it could not read under that number", async () => {
    drawn.set(`${PAPER}:0`, [{ smiles: "CCO", label: "1" }]);
    drawn.set(`${SI}:0`, [{ smiles: "", label: "1" }]);
    words.set(`${SI}:1`, "The compound 1 was a colourless oil.");
    expect(await filled([PAPER, SI], true)).toEqual(["1: paper.pdf 1"]);
  });

  it("waits for a PDF not begun yet too: two rows that one of its pages shows to be one compound come as one", async () => {
    const acetone = "CC(C)=O";
    drawn.set(`${PAPER}:0`, [{ smiles: acetone, label: "2" }, { smiles: "CCO", label: "1" }]);
    drawn.set(`${SI}:0`, [{ smiles: acetone, label: "S1" }]);
    drawn.set(`${DATA}:1`, [{ smiles: acetone, label: "2" }, { smiles: acetone, label: "S1" }]);
    let go = () => {};
    waits.set(DATA, new Promise((done) => (go = done)));
    const { store, idOf, rows, read } = workspace(PAPER, SI, DATA);
    const id = compoundsAsSet(store, [PAPER, SI, DATA].map(idOf))!;
    await vi.waitFor(() => expect(fillReading(fillOf(useCompoundFills.getState().fills, documentOf(store), id))).toBe("analyzing data.pdf, 0 %"));
    await new Promise((done) => setTimeout(done, 50));
    expect(rows(id).filter((r) => r.startsWith("1"))).toEqual(["1: paper.pdf 1"]);
    go();
    await read(id);
    await vi.waitFor(() => expect(rows(id)).toEqual(["1: paper.pdf 1", "2,S1: SI.pdf 1; data.pdf 2; paper.pdf 1"]));
  });
});
