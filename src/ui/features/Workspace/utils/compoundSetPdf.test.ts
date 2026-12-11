import { afterEach, describe, expect, it } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import type { Box, PageObject } from "../../../../lib/pdf/figures";
import { marksBetween, type PageText } from "../../../../lib/pdf/text";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import { drawnSmiles } from "../chem/drawnSmiles";
import type { Model } from "../store/types";
import { structureInputOf } from "../workflow/entries";
import { forgetIndex, indexPlaces, labelsRead, type LabelPlace } from "./compoundIndex";
import { compoundRows, mentionedOn, rowNumbers, rowPages, rowsCopied, type CompoundRow, type StructureRead } from "./compoundSet";
import { drawnFromSmiles } from "./smilesDrawn";
import { figureRead } from "./structuresRead";
import { emptyWorkspaceDocument, setFigureChecked } from "../document";
import { setMembers } from "../workflow/entries";
import { findSet, inputOf, TO_CHECK } from "../workflow/flow";
import { addStep, connect } from "../workflow/model";
import { compoundSetAdded, compoundsFilled, compoundsName } from "./compoundSetPage";
import { rowCheck } from "./rowCheck";
import pdf from "./fixtures/compound-set-pages.json";

/**
 * A PDF of three pages made from Meno's own drawings (scripts/figure: each
 * figure drawn by the figure script from molfiles Meno wrote, the pages
 * printed with their words kept as words and joined into one PDF), its
 * words invented, its figures set at seven tenths of the size the figure
 * script draws them, as a journal prints a scheme, read by the app's own
 * PDF reader: what that reader
 * answered for each page (fixtures/compound-set-pages.json) - its things
 * and their boxes, its letters, its figures as lib/pdf/figures finds them,
 * and each figure as the reader draws it.
 *
 * - Page 1, "Scheme 1": 4-methoxyacetophenone "1", an arrow, the alcohol "2".
 * - Page 2, "Scheme 2": the same ketone "1" again, an arrow, 4-methoxybenzoic acid "3".
 * - Page 3, "Scheme 3": 4-hydroxybenzoic acid, also "3"; "Scheme 4": a biphenyl carbaldehyde with an R group over the lines
 *   "4a, R = Me" and "4b, R = Cl", and a benzonitrile with an R group over "5" alone; and the line of text "The nitriles, compounds 5a
 *   and 5b, were made the same way."
 */
const SMILES = { ketone: "COc1ccc(C(C)=O)cc1", alcohol: "COc1ccc(C(C)O)cc1", anisic: "COc1ccc(C(=O)O)cc1", hydroxy: "Oc1ccc(C(=O)O)cc1" };
const sha = pdf.sha256;

type PageFixture = (typeof pdf.pages)[number];
const textOf = (p: PageFixture): PageText => ({ codes: Uint32Array.from(p.text.codes), boxes: Float32Array.from(p.text.boxes), bold: Uint8Array.from(p.text.bold) });

/** The PDF's pages read as the app reads them: each figure's numbers into the PDF's index, each structure kept by where it is. */
async function readPdf(): Promise<{ places: ReturnType<typeof indexPlaces>; readOf: (p: LabelPlace) => StructureRead | null; named: ReturnType<typeof mentionedOn> }> {
  const structures = new Map<string, { model: Model; box: Box }>();
  const named: ReturnType<typeof mentionedOn> = [];
  pdf.pages.forEach((p, page) => {
    const text = textOf(p);
    const figures = p.figures as Box[];
    figures.forEach((figure, k) => {
      const read = figureRead({ objects: p.objects as PageObject[], text, figures: [...figures], k, drawn: p.drawn[k] as unknown as FigureDrawn, sha256: sha, page });
      for (const s of read.structures) if ("model" in s.read) structures.set(`${page}:${figure.join(",")}:${s.key}`, { model: s.read.model, box: s.box });
      labelsRead(sha, page, figure, read.labels);
    });
    named.push(...mentionedOn(sha, page, text));
  });
  const places = indexPlaces(sha);
  // (each identity as the set asks for it: worked out in place where there are no workers)
  const asked = [...structures.values()].map((s) => structureInputOf(s.model));
  await identitiesAsked(asked.map((a) => a.input));
  const readOf = (place: LabelPlace): StructureRead | null => {
    const s = structures.get(`${place.page}:${place.figure.join(",")}:${place.key}`);
    if (!s) return null;
    const a = structureInputOf(s.model);
    const found = identityKnown(a.input);
    return { ...s, identity: found?.complete && !a.unread.length ? found.text : null };
  };
  return { places, readOf, named };
}

/** A structure's identity, as the set takes two drawings for one compound. */
async function identityOf(m: Model): Promise<string> {
  const a = structureInputOf(m);
  await identitiesAsked([a.input]);
  return identityKnown(a.input)!.text;
}

const rowsOf = (rows: readonly CompoundRow[], label: string) => rows.filter((r) => rowNumbers(r.sources).includes(label));

afterEach(() => forgetIndex(sha));

describe("a PDF's compounds as a set, from a PDF made of Meno's own drawings", () => {
  it("reads each figure's numbers as printed, the family's members on their own lines and the generic number alone", async () => {
    const { places } = await readPdf();
    expect(places.map((p) => [p.label, p.place.page + 1])).toEqual([
      ["1", 1],
      ["2", 1],
      ["1", 2],
      ["3", 2],
      ["3", 3],
      ["4a", 3],
      ["4b", 3],
      ["5", 3],
    ]);
    expect(places.filter((p) => p.place.generic).map((p) => p.label)).toEqual(["5"]);
  });

  it("gives a compound drawn on two pages one row, with both places as its sources", async () => {
    const { places, readOf, named } = await readPdf();
    const { rows, unread } = compoundRows(sha, places, readOf, true, () => named);
    expect(unread).toEqual([]);
    const one = rowsOf(rows, "1");
    expect(one).toHaveLength(1);
    expect(one[0].sources.map((s) => s.label)).toEqual(["1", "1"]);
    expect(rowPages(one[0].sources)).toEqual([1, 2]);
    expect(one[0].sources.every((s) => !s.unsure)).toBe(true);
    // (the row's drawing is the ketone drawn)
    expect(await identityOf(one[0].model)).toBe(await identityOf(drawnFromSmiles(SMILES.ketone)));
  });

  it("gives one number set under two different structures two rows, each to check", async () => {
    const { places, readOf, named } = await readPdf();
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const three = rowsOf(rows, "3");
    expect(three).toHaveLength(2);
    expect(three.map((r) => rowPages(r.sources))).toEqual([[2], [3]]);
    expect(three.map((r) => r.sources[0].unsure)).toEqual(["3 also numbers a different structure (p. 3)", "3 also numbers a different structure (p. 2)"]);
    expect(await identityOf(three[0].model)).toBe(await identityOf(drawnFromSmiles(SMILES.anisic)));
    expect(await identityOf(three[1].model)).toBe(await identityOf(drawnFromSmiles(SMILES.hydroxy)));
    // (no other row is to check)
    expect(rows.filter((r) => r.sources.some((s) => s.unsure))).toEqual(three);
  });

  it("gives a family's generic drawing a row for each number set under it, the same drawing on each", async () => {
    const { places, readOf, named } = await readPdf();
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const family = ["4a", "4b"].map((l) => rowsOf(rows, l));
    expect(family.map((f) => f.length)).toEqual([1, 1]);
    expect(family.map((f) => rowNumbers(f[0].sources))).toEqual([["4a"], ["4b"]]);
    expect(new Set(family.map((f) => f[0].model)).size).toBe(1);
    expect(new Set(family.map((f) => f[0].sources[0].at)).size).toBe(1);
  });

  it("cuts each member's caption to its own line: 4a's region holds only the line \"4a, R = Me\", 4b's only \"4b, R = Cl\"", async () => {
    const { places, readOf, named } = await readPdf();
    // (where the PDF sets each line: found by its letters on page 3)
    const t = textOf(pdf.pages[2]);
    const letters = String.fromCodePoint(...t.codes);
    const lineOf = (said: string): Box => {
      const a = letters.indexOf(said);
      expect(a).toBeGreaterThanOrEqual(0);
      return marksBetween(t, a, a + said.length)[0];
    };
    const lines = { "4a": lineOf("4a, R = Me"), "4b": lineOf("4b, R = Cl") };
    const middle = (b: Box) => (b[1] + b[3]) / 2;
    for (const [label, own, other] of [
      ["4a", lines["4a"], lines["4b"]],
      ["4b", lines["4b"], lines["4a"]],
    ] as const) {
      const place = places.find((p) => p.label === label)!.place;
      // (the whole of its own line's letters, across and from its middle's height, and nothing of the other's)
      expect(place.caption[0]).toBeLessThanOrEqual(own[0] + 1);
      expect(place.caption[2]).toBeGreaterThanOrEqual(own[2] - 1);
      expect(place.caption[1] <= middle(own) && middle(own) <= place.caption[3]).toBe(true);
      expect(place.caption[1]).toBeGreaterThanOrEqual(own[1] - 0.5);
      expect(place.caption[3]).toBeLessThanOrEqual(own[3] + 0.5);
      expect(place.caption[1] <= middle(other) && middle(other) <= place.caption[3]).toBe(false);
      expect(place.shared).toBeUndefined();
    }
    // (so each row's caption is a region of its own, and neither row is to check for it)
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const [a, b] = ["4a", "4b"].map((l) => rowsOf(rows, l)[0].sources[0]);
    expect(a.caption).not.toBe(b.caption);
    expect([a.unsure, b.unsure]).toEqual([undefined, undefined]);
  });

  it("gives a number alone under a generic drawing a row for each member the text names, once the whole PDF is read", async () => {
    const { places, readOf, named } = await readPdf();
    // (pages still to read: none yet - a member may yet be drawn, or named, further on)
    expect(rowsOf(compoundRows(sha, places, readOf, false, () => named).rows, "5")).toEqual([]);
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const members = rows.filter((r) => r.sources.some((s) => s.named));
    expect(members.map((r) => rowNumbers(r.sources))).toEqual([["5a"], ["5b"]]);
    // (each with the figure's drawing as its source, and the place the text names it)
    expect(members.every((r) => r.sources[0].named?.startsWith(`pdf:${sha}/3/`))).toBe(true);
    expect(rowsOf(rows, "5")).toEqual([]);
  });

  it("copies rows as their numbers, their SMILES and their pages", async () => {
    const { places, readOf, named } = await readPdf();
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const copied = rowsCopied(rows.map((r) => ({ numbers: rowNumbers(r.sources), smiles: drawnSmiles(r.model), pages: rowPages(r.sources) })));
    const [head, ...lines] = copied.split("\n");
    expect(head).toBe("Number\tSMILES\tPage");
    // (a line for each row: 1, 2, the two 3s, 4a and 4b, 5a and 5b)
    expect(lines.map((l) => [l.split("\t")[0], l.split("\t")[2]])).toEqual([
      ["1", "1, 2"],
      ["2", "1"],
      ["3", "2"],
      ["3", "3"],
      ["4a", "3"],
      ["4b", "3"],
      ["5a", "3"],
      ["5b", "3"],
    ]);
    // (each SMILES read back is the compound drawn: its identity the one of the SMILES the page was drawn from)
    const smilesOf = (i: number) => lines[i].split("\t")[1];
    for (const [i, drawn] of [
      [0, SMILES.ketone],
      [1, SMILES.alcohol],
      [2, SMILES.anisic],
      [3, SMILES.hydroxy],
    ] as const)
      expect(await identityOf(drawnFromSmiles(smilesOf(i)))).toBe(await identityOf(drawnFromSmiles(drawn)));
    // (a family's members: the generic drawing's SMILES, its R group as "*")
    expect(smilesOf(4)).toBe(smilesOf(5));
    expect(smilesOf(4)).toContain("*");
  });

  it("sets aside, wired from its To check, the rows its table signs - all but 1 - and 1 alone from the set's own port; each said checked against the figure goes on with 1", async () => {
    const { places, readOf, named } = await readPdf();
    const { rows } = compoundRows(sha, places, readOf, true, () => named);
    const before = emptyWorkspaceDocument();
    const set = before.nextWorkflowId ?? 1;
    let doc = compoundsFilled(compoundSetAdded(before, { x: 20, y: 0 }, compoundsName("schemes.pdf")), set, rows, new Set());
    const passed = doc.nextWorkflowId!;
    doc = addStep(doc, "duplicates", 400, 0, undefined, "meno");
    const checking = doc.nextWorkflowId!;
    doc = addStep(doc, "duplicates", 400, -200, undefined, "meno");
    doc = connect(connect(doc, { set }, passed), { set, exit: TO_CHECK }, checking);
    const numbers = (d: typeof doc, step: number) => (inputOf(d, step)?.records ?? []).map((r) => `${rowNumbers(r?.sources ?? []).join(",")} p. ${rowPages(r?.sources ?? []).join(",")}`);
    // (the table's signs: before every number but 1 - the two 3s for their number, the rest for parts of their drawings read unsure)
    const { structures, records } = setMembers(doc, findSet(doc, set)!);
    expect(structures.map((ids, k) => !!rowCheck(doc.model, ids, records[k]?.sources ?? []))).toEqual([false, true, true, true, true, true, true, true]);
    expect(numbers(doc, checking)).toEqual(["2 p. 1", "3 p. 2", "3 p. 3", "4a p. 3", "4b p. 3", "5a p. 3", "5b p. 3"]);
    expect(numbers(doc, passed)).toEqual(["1 p. 1,2"]);
    // (2, and the 3 of page 2, looked at against their figures and said checked: they go on with 1, the others stay)
    const of = (n: string, page: number) => structures[records.findIndex((r) => rowNumbers(r?.sources ?? [])[0] === n && rowPages(r?.sources ?? [])[0] === page)];
    const checked = setFigureChecked(setFigureChecked(doc, of("2", 1), true), of("3", 2), true);
    expect(numbers(checked, checking)).toEqual(["3 p. 3", "4a p. 3", "4b p. 3", "5a p. 3", "5b p. 3"]);
    expect(numbers(checked, passed)).toEqual(["1 p. 1,2", "2 p. 1", "3 p. 2"]);
  });
});
