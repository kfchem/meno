import { afterEach, describe, expect, it } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import type { Box, PageObject } from "../../../../lib/pdf/figures";
import type { PageText } from "../../../../lib/pdf/text";
import { identitiesAsked, identityKnown } from "../chem/identityOff";
import type { CompoundSource, Model } from "../store/types";
import { structureInputOf } from "../workflow/entries";
import { forgetIndex, indexPlaces, labelsRead } from "./compoundIndex";
import { compoundRows, regionText, rowNumbers, rowPdfs, rowsRead, type CompoundRow, type Named, type RowRead, type StructureRead } from "./compoundSet";
import { numbersNamed, rowsJoined, sameNumber, type PdfRead } from "./compoundsJoined";
import { filledSaid } from "./filledMarks";
import { figureRead } from "./structuresRead";
import pdf from "./fixtures/compound-set-pages.json";

/** The PDFs of these tests, by a letter: "a", the paper's; "b", its supporting information's; "c", another. */
const sha = (p: string) => p.repeat(64);
const NAMES: Record<string, string> = { a: "paper.pdf", b: "SI.pdf", c: "data.pdf" };
const model = (el: string, said?: string): Model => ({ atoms: [{ id: 1, el, x: 0, y: 0, r: 0.3, ...(said ? { unsure: { said: [said], as: "" } as never } : {}) }], bonds: [] });

let place = 0;
/** A row of PDF `p` drawing structure `is` on page `page` (from 1) under `labels` - or, none, with no number: `filled`, its family's drawing with a group put in. */
function row(p: string, is: string, page: number, labels: string[], filled?: string): RowRead {
  const at = regionText(sha(p), page - 1, [10, (place += 30), 60, place + 20]);
  const sources: CompoundSource[] = labels.length ? labels.map((label) => ({ at, label })) : [{ at }];
  return { key: is, model: model(is, filled && filledSaid("R", filled, page)), sources, shownFilled: !!filled, filledFor: new Map(filled ? sources.map((s) => [s, `R = ${filled} filled in (p. ${page})`]) : []) };
}
const named = (p: string, label: string, page: number): Named => ({ label, at: { pdf: sha(p), page: page - 1, box: [5, 5, 20, 15] } });
const read = (p: string, rows: RowRead[], numbers: Named[] = [], gone = true): PdfRead => ({ sha256: sha(p), name: NAMES[p], rows, numbers, gone });
/** What rows say, whichever order they are in: each one's numbers, the places it has by PDF, and why it is to check. */
const said = (rows: readonly CompoundRow[]) =>
  rows
    .map((r) => [[...rowNumbers(r.sources)].sort().join(","), rowPdfs(r.sources).map((p) => `${NAMES[p.pdf[0]]} ${p.pages.join(",")}`).sort().join("; "), [...new Set(r.sources.flatMap((s) => s.unsure ?? []))].sort().join(" | ")].join(" @ ").replace(/ @ $/, ""))
    .sort();
/** The same rows from the PDFs in every order. */
function inEveryOrder(of: PdfRead[], held: CompoundSource[][] = []): string[] {
  const orders = of.length < 2 ? [of] : of.flatMap((p, i) => permuted([...of.slice(0, i), ...of.slice(i + 1)]).map((rest) => [p, ...rest]));
  const all = orders.map((o) => said(rowsJoined(o, held)));
  for (const other of all) expect(other).toEqual(all[0]);
  return all[0];
}
const permuted = <T,>(of: T[]): T[][] => (of.length < 2 ? [of] : of.flatMap((p, i) => permuted([...of.slice(0, i), ...of.slice(i + 1)]).map((rest) => [p, ...rest])));

describe("the compounds of several PDFs as one set's rows", () => {
  it("makes one row of the same structure under the same number, with both places; the same structure under other numbers stays two rows, each saying so", () => {
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["1"]), row("a", "acetone", 3, ["2"])]), read("b", [row("b", "ethanol", 4, ["1"]), row("b", "acetone", 7, ["S3"])])])).toEqual([
      "1 @ SI.pdf 4; paper.pdf 2",
      "2 @ paper.pdf 3 @ the same structure is also S3 (SI.pdf, p. 7)",
      "S3 @ SI.pdf 7 @ the same structure is also 2 (paper.pdf, p. 3)",
    ]);
  });

  it("keeps a number under two structures two rows, each to check, each saying which PDF has the other", () => {
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["3"])]), read("b", [row("b", "acetone", 5, ["3"])])])).toEqual([
      "3 @ SI.pdf 5 @ 3 also numbers a different structure (paper.pdf, p. 2)",
      "3 @ paper.pdf 2 @ 3 also numbers a different structure (SI.pdf, p. 5)",
    ]);
  });

  it("joins three PDFs' rows through a number each shares with another, in every order", () => {
    const three = [read("a", [row("a", "ethanol", 1, ["1"])]), read("b", [row("b", "ethanol", 2, ["1", "2"])]), read("c", [row("c", "ethanol", 3, ["2"])])];
    expect(inEveryOrder(three)).toEqual(["1,2 @ SI.pdf 2; data.pdf 3; paper.pdf 1"]);
  });

  it("puts a drawing with no number on the one row of its structure - and, of a structure on two rows, on a row of its own", () => {
    expect(inEveryOrder([read("a", [row("a", "ethanol", 1, ["1"])]), read("b", [row("b", "ethanol", 2, [])]), read("c", [row("c", "ethanol", 3, [])])])).toEqual(["1 @ SI.pdf 2; data.pdf 3; paper.pdf 1"]);
    expect(inEveryOrder([read("a", [row("a", "ethanol", 1, ["1"])]), read("b", [row("b", "ethanol", 2, ["S4"])]), read("c", [row("c", "ethanol", 3, [])])])).toEqual([
      " @ data.pdf 3 @ the same structure is also 1 (paper.pdf, p. 1) and S4 (SI.pdf, p. 2)",
      "1 @ paper.pdf 1 @ the same structure is also S4 (SI.pdf, p. 2) and drawn with no number (data.pdf, p. 3)",
      "S4 @ SI.pdf 2 @ the same structure is also 1 (paper.pdf, p. 1) and drawn with no number (data.pdf, p. 3)",
    ]);
  });

  it("puts a number one PDF names, drawing no structure for it, on the row another sets it on: where it is first named - and on none where two rows have it", () => {
    const si = read("b", [], [named("b", "1", 6), named("b", "1", 9), named("b", "3", 7), named("b", "8", 8)]);
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["1"])]), si])).toEqual(["1 @ SI.pdf 6; paper.pdf 2"]);
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["3"])]), si, read("c", [row("c", "acetone", 5, ["3"])])]).filter((r) => r.includes("SI.pdf"))).toEqual([]);
    // (one that draws a structure under the number too: its own row's, never where it is named)
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["1"])]), read("b", [row("b", "acetone", 3, ["1"])], [named("b", "1", 6)])]).join()).not.toContain("SI.pdf 6");
    expect(inEveryOrder([read("a", [row("a", "ethanol", 2, ["1"])], [named("a", "1", 9)]), read("b", [row("b", "ethanol", 3, ["1"])], [named("b", "1", 6)])])).toEqual(["1 @ SI.pdf 3; paper.pdf 2"]);
  });

  it("puts a number that may be a page's or a heading's on its row to check, where nothing names it more surely", () => {
    const may = (n: Named) => ({ ...n, doubt: true as const });
    const paper = read("a", [row("a", "ethanol", 2, ["1"])]);
    expect(inEveryOrder([paper, { ...read("b", []), numbers: [may(named("b", "1", 4))] }])).toEqual(["1 @ SI.pdf 4; paper.pdf 2 @ 1 may be a page's or a heading's number there (SI.pdf, p. 4)"]);
    expect(inEveryOrder([paper, { ...read("b", []), numbers: [may(named("b", "1", 4)), named("b", "1", 6)] }])).toEqual(["1 @ SI.pdf 6; paper.pdf 2"]);
  });

  it("joins a number spaced apart, or with another prime or dash; never one with an S, another letter or another case", () => {
    expect(["12 a", "12\u2032", "(\u2212)-12", "S 12"].map(sameNumber)).toEqual(["12a", "12'", "(-)-12", "S12"]);
    expect(inEveryOrder([read("a", [row("a", "ethanol", 1, ["12a"])]), read("b", [row("b", "ethanol", 2, ["12 a"])])])).toHaveLength(1);
    for (const other of ["S12a", "12b", "12A", "12"]) expect(inEveryOrder([read("a", [row("a", "ethanol", 1, ["12a"])]), read("b", [row("b", "ethanol", 2, [other])])])).toHaveLength(2);
  });

  it("shows a compound as the PDF that draws it whole does, not as its family's drawing filled in; one filled in in each says from which PDF", () => {
    const drawn = rowsJoined([read("a", [row("a", "ethanol", 1, ["4a"], "Me")]), read("b", [row("b", "ethanol", 2, ["4a"])])]);
    expect(drawn).toHaveLength(1);
    expect(drawn[0].model.atoms[0].unsure).toBeUndefined();
    expect(drawn[0].sources.every((s) => !s.unsure)).toBe(true);
    const filled = rowsJoined([read("a", [row("a", "ethanol", 3, ["4a"], "Me")]), read("b", [])]);
    expect(filled[0].model.atoms[0].unsure!.said).toEqual(["Filled in: R = Me (paper.pdf, p. 3)"]);
    // (drawn whole under another number alone: 4a's tie is what was filled in, to check)
    const other = rowsJoined([read("a", [{ ...row("a", "ethanol", 3, ["4a"], "Me"), shownFilled: false }]), read("b", [])]);
    expect(other[0].sources[0].unsure).toBe("4a with R = Me filled in (paper.pdf, p. 3)");
  });

  it("holds back, while pages are still to be read, what one to come may join or draw whole - and gives the rest", () => {
    const of = (gone: boolean) => [
      read("a", [row("a", "ethanol", 1, ["1"]), row("a", "acetone", 2, ["2"]), row("a", "water", 3, ["4a"], "H")], [], true),
      read("b", [row("b", "ethanol", 1, ["1"]), row("b", "acetone", 2, [])], [named("b", "2", 3)], gone),
    ];
    expect(said(rowsJoined(of(false)))).toEqual(["1 @ SI.pdf 1; paper.pdf 1"]);
    expect(said(rowsJoined(of(false), [], false))).toEqual(["1 @ SI.pdf 1; paper.pdf 1", "2 @ SI.pdf 2; paper.pdf 2", "4a @ paper.pdf 3"]);
    expect(said(rowsJoined(of(true)))).toEqual(["1 @ SI.pdf 1; paper.pdf 1", "2 @ SI.pdf 2,3; paper.pdf 2", "4a @ paper.pdf 3"]);
  });

  it("counts a number the set holds from a PDF no longer read as set there: the other row still to check, its own row not", () => {
    const paper = row("a", "ethanol", 2, ["3"]);
    const theirs: CompoundSource[] = [{ at: regionText(sha("b"), 4, [1, 2, 3, 4]), label: "3" }];
    expect(said(rowsJoined([read("a", [paper])], [theirs]))).toEqual(["3 @ paper.pdf 2 @ 3 also numbers a different structure (a PDF no longer on the page, p. 5)"]);
    expect(said(rowsJoined([read("a", [paper])], [[...paper.sources, ...theirs]]))).toEqual(["3 @ paper.pdf 2"]);
  });
});

/** Words as a page sets them, bold where between asterisks, each letter 5 wide, its lines 12 apart. */
function page(words: string): PageText {
  const codes: number[] = [];
  const bold: number[] = [];
  const boxes: number[] = [];
  let [x, y] = [0, 10];
  let on = 0;
  for (const c of words) {
    if (c === "*") {
      on = 1 - on;
      continue;
    }
    codes.push(c.codePointAt(0)!);
    bold.push(on);
    boxes.push(x, y, x + 5, y + 8);
    [x, y] = c === "\n" ? [0, y + 12] : [x + 5, y];
  }
  return { codes: Uint32Array.from(codes), bold: Uint8Array.from(bold), boxes: Float32Array.from(boxes) };
}

describe("the numbers a PDF's text surely names", () => {
  const labels = (words: string) => numbersNamed(sha("b"), 0, page(words)).map((n) => n.label);
  it("takes a number whose letter stands apart as the one number, where both are bold; neither where it cannot be told", () => {
    expect(labels("Ester *12 a*: white solid.")).toEqual(["12a"]);
    expect(labels("Ester *12* a white solid.")).toEqual(["12"]);
    expect(labels("*Synthesis of 12 a new ester*")).toEqual([]);
    expect(labels("The compound 12 a was made.")).toEqual([]);
    expect(labels("Ester *12a* and *S12*.")).toEqual(["12a", "S12"]);
    // (its region reaches over the letter)
    expect(numbersNamed(sha("b"), 0, page("*12 a*: solid"))[0].at.box).toEqual([0, 10, 20, 18]);
  });
  it("takes no number that counts something else, nor a piece of another", () => {
    for (const words of ["*Step 1:* To a flask", "*General procedure 2*", "*Method 2.* As above", "*Page 3*", "*Section 3*", "*3 of 20*", "*3.1 Synthesis*", "Shift *7.26* ppm", "In *96:4* e.r.", "*1,3-diene*", "As before *[12]*."]) expect([words, labels(words)]).toEqual([words, []]);
    expect(labels("Ester *12*, ketone *13*.")).toEqual(["12", "13"]);
  });
  it("says of a heading's number, and of one at the end of a page's first or last line, that it may be another's", () => {
    const doubted = (words: string) => numbersNamed(sha("b"), 0, page(words)).map((n) => `${n.label}${n.doubt ? "?" : ""}`);
    // (a heading's, wherever it stands on the page)
    for (const heading of ["*2. General remarks*", "*2) General remarks*", "*2 General remarks*"]) expect(doubted(`A first line\n${heading}\nA last line`)).toEqual(["2?"]);
    // (the page's own, at its top or its foot, on its own or at the end of a running line)
    expect(doubted("*12*\nSome words\nA last line")).toEqual(["12?"]);
    expect(doubted("A first line\nSome words\n*S12*")).toEqual(["S12?"]);
    expect(doubted("Supporting information *12*\nSome words")).toEqual(["12?"]);
    // (a compound's: on a line of its own within the page, before what is said of it, within a page's first line, or named one at its end)
    expect(doubted("A first line\n*12*\nA last line")).toEqual(["12"]);
    expect(doubted("A first line\n*12* was a white solid\nA last line")).toEqual(["12"]);
    expect(doubted("Ester *12* was a white solid\nA last line")).toEqual(["12"]);
    expect(doubted("This gave the compound *12*\nA last line")).toEqual(["12"]);
  });
  it("takes no journal's volume for a number", () => {
    expect(labels("J. Made Up 2010, *12*, 345.")).toEqual([]);
    expect(labels("In 2010 the ester *12* was made.")).toEqual(["12"]);
  });
});

/** Each page of a made-up PDF (./compoundSetPdf.test.ts says what each draws) as a PDF of its own, read by the app's own reader. */
async function pagesApart(): Promise<PdfRead[]> {
  const out: PdfRead[] = [];
  for (const [k, p] of pdf.pages.entries()) {
    const own = sha("abc"[k]);
    const text: PageText = { codes: Uint32Array.from(p.text.codes), boxes: Float32Array.from(p.text.boxes), bold: Uint8Array.from(p.text.bold) };
    const kept = new Map<string, { model: Model; box: Box }>();
    (p.figures as Box[]).forEach((figure, f) => {
      const r = figureRead({ objects: p.objects as PageObject[], text, figures: [...(p.figures as Box[])], k: f, drawn: p.drawn[f] as unknown as FigureDrawn, sha256: own, page: 0 });
      for (const s of r.structures) if ("model" in s.read) kept.set(`${figure.join(",")}:${s.key}`, { model: s.read.model, box: s.box });
      labelsRead(own, 0, figure, r.labels);
    });
    await identitiesAsked([...kept.values()].map((s) => structureInputOf(s.model).input));
    const readOf = (at: { figure: Box; key: string }): StructureRead | null => {
      const s = kept.get(`${at.figure.join(",")}:${at.key}`);
      const found = s && identityKnown(structureInputOf(s.model).input);
      return s ? { ...s, identity: found?.complete ? found.text : null } : null;
    };
    const places = indexPlaces(own);
    const { rows } = rowsRead(own, places, readOf, true);
    // (on its own, as a set of the one PDF has it)
    expect(rows.map((r) => r.key)).toEqual(compoundRows(own, places, readOf, true).rows.map((r) => r.key));
    out.push({ sha256: own, name: NAMES["abc"[k]], rows, numbers: numbersNamed(own, 0, text), gone: true });
  }
  return out;
}
afterEach(() => ["a", "b", "c"].forEach((p) => forgetIndex(sha(p))));

describe("three made-up PDFs read by the app's reader", () => {
  it("gives the ketone 1 of two of them one row, and the two acids both numbered 3 a row each to check, in every order", async () => {
    const rows = inEveryOrder(await pagesApart());
    expect(rows.filter((r) => /^[123] /.test(r))).toEqual([
      "1 @ SI.pdf 1; paper.pdf 1",
      "2 @ paper.pdf 1",
      "3 @ SI.pdf 1 @ 3 also numbers a different structure (data.pdf, p. 1)",
      "3 @ data.pdf 1 @ 3 also numbers a different structure (SI.pdf, p. 1)",
    ]);
    expect(rows).toHaveLength(7);
  });
});
