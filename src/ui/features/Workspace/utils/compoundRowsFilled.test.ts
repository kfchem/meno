/**
 * A family's generic drawing filled in with the groups the PDF states for each number (docs/PDF.md, *A PDF's compounds as a set*, *A
 * family's generic drawing*), from the PDF made of Meno's own drawings (./compoundSetPdf.test says what is on its pages), its rows worked
 * out as the set asks for them (./compoundRowsNow).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import type { Box, PageObject } from "../../../../lib/pdf/figures";
import { pageTextFrom, type PageText } from "../../../../lib/pdf/text";
import type { Model } from "../store/types";
import type { CompoundRow } from "./compoundSet";
import pdf from "./fixtures/compound-set-pages.json";

const sha = pdf.sha256;
const structures = new Map<string, { read: { model: Model }; box: Box }>();
let texts: PageText[] = [];
vi.mock("./pdfStructures", () => ({
  pdfPageLabels: () => () => Promise.resolve([]),
  pickedStructure: (_sha: string, at: { page: number; figure: Box; key: string }) => structures.get(`${at.page}:${at.figure.join(",")}:${at.key}`) ?? null,
  structuresKept: () => [],
}));
vi.mock("../../../../lib/pdf/text", async (real) => ({ ...(await real<object>()), textOf: (_sha: string, page: number) => Promise.resolve(texts[page]) }));

const { figureRead } = await import("./structuresRead");
const { forgetIndex, indexPdf, labelsRead } = await import("./compoundIndex");
const { compoundRowsNow, forgetNamed } = await import("./compoundRowsNow");
const { rowNumbers } = await import("./compoundSet");
const { compoundSetAdded, compoundsFilled } = await import("./compoundSetPage");
const { rowCheck } = await import("./rowCheck");
const { drawnSmiles } = await import("../chem/drawnSmiles");
const { drawnFromSmiles } = await import("./smilesDrawn");
const { identity } = await import("../../../../lib/chem/identity");
const { emptyWorkspaceDocument, setAtomChemistry, setFigureChecked } = await import("../document");
const { setMembers, structureInputOf } = await import("../workflow/entries");
const { findSet } = await import("../workflow/flow");
const { createWorkspaceDocument } = await import("../document");
const { exportedDrawn } = await import("../fileActions");
const { structureFileText } = await import("../exportMade");
const { connectStoreToDocument, storeOf } = await import("../store");
const { chosenDrawn } = await import("./compoundsExported");
const { partOf } = await import("../chem/structuresIn");
const { readStructures } = await import("../../../../lib/io/structures");

/** Each page's figures read: their structures kept, their numbers in the index. */
function figuresTaken() {
  pdf.pages.forEach((p, page) => {
    const figures = p.figures as Box[];
    figures.forEach((figure, k) => {
      const r = figureRead({ objects: p.objects as PageObject[], text: texts[page], figures: [...figures], k, drawn: p.drawn[k] as unknown as FigureDrawn, sha256: sha, page });
      for (const s of r.structures) if ("model" in s.read) structures.set(`${page}:${figure.join(",")}:${s.key}`, { read: { model: s.read.model }, box: s.box });
      labelsRead(sha, page, figure, r.labels);
    });
  });
}
const now = (go: () => void) => go();
/** The PDF gone through whole, and its rows. */
async function read() {
  figuresTaken();
  await indexPdf(sha, 3, () => Promise.resolve([]), now, now);
  return compoundRowsNow(sha, 3);
}
/** The structure a drawing is, its groups written out: Meno's identity of it. */
const structure = (m: Model) => identity(structureInputOf(m).input).text;
const said = (rows: readonly CompoundRow[]) => rows.map((r) => [rowNumbers(r.sources).join(","), drawnSmiles(r.model)]);

beforeEach(() => {
  texts = pdf.pages.map((p) => ({ codes: Uint32Array.from(p.text.codes), boxes: Float32Array.from(p.text.boxes), bold: Uint8Array.from(p.text.bold) }));
});
afterEach(() => {
  forgetIndex(sha);
  forgetNamed();
  structures.clear();
});

describe("a family's generic drawing, its R filled in for each number", () => {
  /** The rows the PDF's other compounds are, on every reading: none of them a family's. */
  const OTHERS = [
    ["1", "O(C)C=1C=CC(C(C)=O)=CC1"],
    ["2", "O(C)C=1C=CC(C(C)O)=CC1"],
    ["3", "O(C)C=1C=CC(C(O)=O)=CC1"],
    ["3", "OC=1C=CC(C(O)=O)=CC1"],
  ];
  const TOLYL = "CC=1C=CC(C=2C=CC(C=O)=CC2)=CC1";
  const CHLORO = "ClC=1C=CC(C=2C=CC(C=O)=CC2)=CC1";
  const NITRILE = "*C=1C=CC(C#N)=CC1";
  /** The page's text with a line of words more, set in 8-point letters 4 points wide under all else. */
  const withLine = (t: PageText, line: string): PageText => {
    const extra = pageTextFrom(line, [...line].map((c, i) => (c === " " ? null : [74 + 4 * i, 700, 78 + 4 * i, 708] as const)));
    const joined = <T extends Uint32Array | Float32Array | Uint8Array>(a: T, b: T): T => {
      const out = new (a.constructor as new (n: number) => T)(a.length + b.length);
      out.set(a);
      out.set(b, a.length);
      return out;
    };
    const end = pageTextFrom("\r\n", [null, null]);
    return { codes: joined(joined(t.codes, end.codes), extra.codes), boxes: joined(joined(t.boxes, end.boxes), extra.boxes), bold: joined(joined(t.bold, end.bold), extra.bold) };
  };

  it("makes each number's row its own structure by its own line, and leaves the family's drawing where the PDF says no group", async () => {
    const { rows } = await read();
    // ("4a, R = Me" and "4b, R = Cl"; 5a and 5b only named)
    expect(said(rows)).toEqual([...OTHERS, ["4a", TOLYL], ["4b", CHLORO], ["5a", NITRILE], ["5b", NITRILE]]);
    expect([rows[4], rows[5]].map((r) => structure(r.model))).toEqual(["Cc1ccc(-c2ccc(C=O)cc2)cc1", "Clc1ccc(-c2ccc(C=O)cc2)cc1"].map((s) => structure(drawnFromSmiles(s))));
    // (the drawing the figure has, not a new one: each atom where it was read, the group in the R's place alone marked)
    const [a, , five] = rows.slice(4);
    expect(a.model.atoms.every((x) => x.seen)).toBe(true);
    expect(a.model.atoms.filter((x) => x.unsure).map((x) => [x.el, x.unsure!.said])).toEqual([["Me", ["Filled in: R = Me (p. 3)"]]]);
    expect(five.model.atoms.some((x) => x.el === "R")).toBe(true);
  });

  it("fills a number in by its own line as soon as its page is read, and one its line says nothing of only once every page is", async () => {
    texts[2] = { ...texts[2], codes: texts[2].codes.slice() };
    // ("4b, R = Cl" printed as "4b, R = ??")
    const letters = String.fromCodePoint(...texts[2].codes);
    const at = letters.indexOf("4b, R = Cl") + 8;
    texts[2].codes.set([63, 63], at);
    figuresTaken();
    // (the index still going through the PDF, its last page not answered yet)
    let answer: () => void = () => undefined;
    const last = new Promise<[]>((go) => (answer = () => go([])));
    const going = indexPdf(sha, 3, (p) => (p === 2 ? last : Promise.resolve([])), now, now);
    const fours = async () => said((await compoundRowsNow(sha, 3)).rows).filter(([n]) => n.startsWith("4"));
    expect(await fours()).toEqual([["4a", TOLYL]]);
    answer();
    await going;
    expect(await fours()).toEqual([
      ["4a", TOLYL],
      ["4b", "*C=1C=CC(C=2C=CC(C=O)=CC2)=CC1"],
    ]);
  });

  it("fills in what the text states anywhere for a number its own line says nothing of, and nothing where two places disagree", async () => {
    texts[0] = withLine(texts[0], "Nitriles 5a (R = OMe) and 5b (R = CF3) were made.");
    const [a, b] = (await read()).rows.slice(6);
    expect([a, b].map((r) => rowNumbers(r.sources))).toEqual([["5a"], ["5b"]]);
    expect([a, b].map((r) => structure(r.model))).toEqual(["COc1ccc(C#N)cc1", "FC(F)(F)c1ccc(C#N)cc1"].map((s) => structure(drawnFromSmiles(s))));
    expect(a.model.atoms.flatMap((x) => x.unsure?.said ?? [])).toEqual(["Filled in: R = OMe (p. 1)"]);
    forgetNamed();
    texts[1] = withLine(texts[1], "Data of 5b (R = Et) follow.");
    const again = (await compoundRowsNow(sha, 3)).rows.slice(6);
    expect(structure(again[0].model)).toBe(structure(a.model));
    expect(said(again)[1]).toEqual(["5b", NITRILE]);
  });

  it.each([
    ["before it", 0],
    ["after it", 2],
  ])("is one row with a drawing of the same structure under another number, %s in the PDF, its own number to check", async (_where, page) => {
    const { rows } = await read();
    const drawn = rows.find((r) => rowNumbers(r.sources).includes("4a"))!;
    // (the same structure drawn whole, under a number of its own)
    const place = { page, figure: (page ? [0, 900, 10, 910] : [0, 0, 10, 10]) as Box, key: "0:9" };
    structures.set(`${page}:${place.figure.join(",")}:0:9`, { read: { model: { ...drawn.model, atoms: drawn.model.atoms.map(({ unsure: _u, ...a }) => a) } }, box: page ? [1, 901, 9, 909] : [1, 1, 9, 9] });
    labelsRead(sha, page, place.figure, [{ label: "7", key: "0:9", box: page ? [2, 902, 4, 904] : [2, 2, 4, 4] }]);
    const again = (await compoundRowsNow(sha, 3)).rows;
    const one = again.filter((r) => rowNumbers(r.sources).some((n) => n === "7" || n === "4a"));
    expect(one.map((r) => rowNumbers(r.sources).sort())).toEqual([["4a", "7"]]);
    // (shown as it is drawn whole; its number 4a told only by what was filled in)
    expect(one[0].model.atoms.some((a) => a.unsure)).toBe(false);
    expect(one[0].sources.map((s) => [s.label, s.unsure]).sort()).toEqual([["4a", "4a with R = Me filled in (p. 3)"], ["7", undefined]]);
  });

  it("stands under To check, saying what was filled in, until it is looked at or put right", async () => {
    const { rows } = await read();
    const doc = compoundsFilled(compoundSetAdded(emptyWorkspaceDocument(), { x: 0, y: 0 }, { name: "invented.pdf", sha256: sha }), 1, rows);
    const check = (d: typeof doc) => {
      const held = setMembers(d, findSet(d, 1)!);
      return Object.fromEntries(held.structures.map((ids, k) => [`${held.records[k]!.sources!.map((s) => s.label).join(",")}`, rowCheck(d.model, ids, held.records[k]!.sources!)]));
    };
    expect(check(doc)["4a"]).toBe("R = Me filled in (p. 3)");
    expect(check(doc)["4b"]).toBe("R = Cl filled in (p. 3)");
    const held = setMembers(doc, findSet(doc, 1)!);
    const ids = held.structures[held.records.findIndex((r) => r?.sources?.[0].label === "4a")];
    // (said to be checked against the figure)
    expect(check(setFigureChecked(doc, ids, true))["4a"]).toBeNull();
    // (the group made another by hand: that part is the chemist's)
    const me = ids.find((id) => doc.model.atoms.find((a) => a.id === id)!.el === "Me")!;
    expect(check(setAtomChemistry(doc, me, { el: "Et" }))["4a"]).toBeNull();
    // (read again, the rows as they were: none put twice, none changed)
    expect(compoundsFilled(doc, 1, rows)).toBe(doc);
  });

  it("goes on whole into an SD file, its groups written out in atoms: each record read back, by known answers", async () => {
    texts[0] = withLine(texts[0], "Nitriles 5a (R = CO2Me) and 5b (R = H) were made.");
    const { rows } = await read();
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    doc.edit("compounds as a set", (d) => compoundsFilled(compoundSetAdded(d, { x: 0, y: 0 }, { name: "invented.pdf", sha256: sha }), 1, rows));
    const set = findSet(doc.getState(), 1)!;
    const { structures: held, records } = setMembers(doc.getState(), set);
    const chosen = held.map((ids, k) => ({ ids, record: records[k] })).slice(4);
    const text = structureFileText(exportedDrawn(store.getState(), chosenDrawn(store.getState(), set, chosen)), "/x/compounds.sdf");
    // (the elements by a record's columns alone: C14H12O, C13H9ClO, C9H7NO2 and C7H5N, their hydrogens but one left to the reader)
    const elements = text.split("$$$$\n").slice(0, -1).map((record) => {
      const lines = record.split("\n");
      const all = lines.slice(4, 4 + Number(lines[3].slice(0, 3))).map((l) => l.slice(31, 34).trim());
      return [lines[0], [...new Set(all)].sort().map((e) => `${e}${all.filter((x) => x === e).length}`).join(" ")];
    });
    expect(elements).toEqual([["4a", "C14 O1"], ["4b", "C13 Cl1 O1"], ["5a", "C9 N1 O2"], ["5b", "C7 H1 N1"]]);
    // (the structures by Meno's own reader)
    const known = ["Cc1ccc(-c2ccc(C=O)cc2)cc1", "Clc1ccc(-c2ccc(C=O)cc2)cc1", "COC(=O)c1ccc(C#N)cc1", "N#Cc1ccccc1"];
    const back = readStructures("sdf", "compounds.sdf", text);
    expect(back.records!.map((r) => structure(partOf(back.model, new Set(r.atoms))))).toEqual(known.map((x) => structure(drawnFromSmiles(x))));
  });
});
