import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { connectStoreToDocument, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { NOTHING_DRAWN_TO_PASTE, ONLY_DRAWN_PASTED, useClipboardActions } from "./clipboardActions";
import { partsHere, type PageParts } from "./pageParts";
import { EVERYTHING } from "../../../test/everyAbility";
import { readClipboard, writeClipboard } from "../../../lib/clipboard";
import { SEVERAL_SMILES } from "./chem/fromClipboard";
import { resolve } from "./chem/resolve";
import { namesRead } from "./chem/patternOff";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { styleOf } from "../../../lib/chem/style";
import { editorLayoutOptions } from "./layoutOptions";
import { PASTE_STEP, recordText } from "./utils/copyPaste";
import { captionBox } from "./utils/extent";
import { tooManyCells, tooManyLetters } from "./utils/textOnPage";
import type { CoordinateStructure } from "../../../lib/io/coordinates";
import type { SmilesList } from "./utils/smilesList";
import "../../../testing/cleaningThere";

// What text pasted on empty paper is (docs/EDITOR-2D.md, *Copy, cut and paste*): the hook mounted in a renderer that draws nothing, so
// that it runs as the page runs it, with Meno's own readers.

// (a picture on the clipboard is asked for, and none is made: this page has nothing to read one with)
const asked = vi.hoisted(() => ({ pictures: 0, slow: false }));
// (the reader of names, held where a test says so: a worker that has not started in time)
vi.mock("./chem/patternOff", async (original) => {
  const there = await original<typeof import("./chem/patternOff")>();
  return { ...there, namesRead: (...of: Parameters<typeof there.namesRead>) => (asked.slow ? new Promise(() => undefined) : there.namesRead(...of)) };
});
vi.mock("./utils/pictures", async (original) => ({
  ...(await original<typeof import("./utils/pictures")>()),
  pictureOnClipboard: async () => (asked.pictures++, new Uint8Array([137, 80, 78, 71])),
  pictureToAdd: async () => null,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (a paste waits a moment for a name and no longer: the words of names are made before, as by a worker that has started)
beforeAll(async () => void (await namesRead(["ethane"])));

const unmounts: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
});

/** What a paste of `text` at (3, 4) - or, of null, of what is on the clipboard - does to an empty page: its atoms, its words, the coordinates shown, and what is said. */
async function pasted(text: string | null, also: Parameters<typeof writeClipboard>[0] = [], seen?: () => { x0: number; y0: number; x1: number; y1: number }, parts: PageParts = "all") {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  const about: (readonly number[] | undefined)[][] = [];
  const shown: CoordinateStructure[] = [];
  const lists: { list: SmilesList; asText: () => void }[] = [];
  const out: { clip?: ReturnType<typeof useClipboardActions> } = {};
  function Probe() {
    out.clip = useClipboardActions(store, (m, at, lit) => (said.push(m), about.push([at, lit])), undefined, (s) => shown.push(...s), undefined, undefined, undefined, undefined, seen, (list, _at, asText) => lists.push({ list, asText }), partsHere(parts, EVERYTHING));
    return null;
  }
  const canvas = { style: {}, width: 10, height: 10, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const none = () => undefined;
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe />);
  });
  unmounts.push(() => act(async () => void root.unmount()));
  if (text !== null) await writeClipboard([...also, { flavor: "text", text }]);
  await act(async () => void (await out.clip!.paste({ x: 3, y: 4 })));
  const s = doc.getState();
  return { doc, store, said, about, shown, lists, clip: out.clip!, atoms: s.model.atoms.map((a) => a.el), captions: s.captions ?? [] };
}
const MOL = ["", "  hand-written", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", "    1.2990    0.7500    0.0000 C   0  0", "    2.5981    0.0000    0.0000 O   0  0", "  1  2  1  0", "  2  3  1  0", "M  END", ""].join("\n");

const NOTHING = "There is nothing on the clipboard that reads as a structure or a picture.";

describe("text meant as a structure, pasted on empty paper", () => {
  // (each as it went before a text was put on the page as words or a table)
  it.each([
    ["a SMILES", "CCO", "CCO"],
    ["one with spaces and a line end round it", "  c1ccccc1O\n", "CCCCCCO"],
    ["two structures in one SMILES", "CCO.CCN", "CCOCCN"],
    ["a MOL file", MOL, "CCO"],
    ["an SD file's record", `${MOL}> <name>\nx\n\n$$$$\n`, "CCO"],
  ])("%s is the structure", async (_what, text, atoms) => {
    const p = await pasted(text);
    expect([p.atoms.join(""), p.captions, p.said]).toEqual([atoms, [], []]);
  });

  it.each([
    ["a SMILES mistyped", "C1CC(C", "Paste failed: This SMILES could not be read: a ring is left open: 1 is opened and not closed."],
    ["a name of one word", "ryanodine", "Paste failed: Meno has no compound by the name “ryanodine”."],
    ["a complex's formula with a part not read", "[Cp*RhXq2]2", "Paste failed: Meno does not read \u201cXq\u201d in this formula."],
    ["a name with a slip in it", "4-nitrobenzaldehide", "Paste failed: Meno has no compound by the name “4-nitrobenzaldehide”."],
    ["a SMILES with a slip in it", "CCQ", "Paste failed: This SMILES could not be read: Q is not an element."],
    ["an InChI", "InChI=1S/CH4/h1H4", "Paste failed: This SMILES could not be read: h is not an element."],
    ["a SMILES with a tab and a name", "CCO\tethanol", NOTHING],
    ["a CSV with a column of them further on", "name;canonical_smiles\nethanol;CCO", NOTHING],
    ["a spreadsheet's column of them", "entry\tSMILES\tyield\n1\tCCO\t92", NOTHING],
  ])("%s is said, and nothing is put down", async (_what, text, said) => {
    const p = await pasted(text);
    expect([p.atoms, p.captions, p.said]).toEqual([[], [], [said]]);
  });

  it.each([
    ["one to a line", "CCO\nCCN\n", ["CCO", "CCN"], { text: "CCO\nCCN" }],
    ["with names after a tab", "CCO\tethanol\nCCN\tethylamine", ["CCO ethanol", "CCN ethylamine"], { text: "CCO\tethanol\nCCN\tethylamine", grid: { head: 0 } }],
    ["in a CSV", "SMILES,name\nCCO,ethanol\nCCN,ethylamine", ["CCO ethanol", "CCN ethylamine"], { text: "SMILES,name\nCCO,ethanol\nCCN,ethylamine" }],
    ["with methanol among them", "CO\nCCO", ["CO", "CCO"], { text: "CO\nCCO" }],
  ])("a list of SMILES %s is shown first, and nothing put down or said; as text, it is what other text is, one step to undo", async (_what, text, rows, words) => {
    const p = await pasted(text);
    expect([p.atoms, p.captions, p.said, p.lists.length]).toEqual([[], [], [], 1]);
    expect(p.lists[0].list.rows.map((r) => `${r.smiles} ${r.name}`.trim())).toEqual(rows);
    await act(async () => p.lists[0].asText());
    const put = p.doc.getState().captions ?? [];
    expect(put).toMatchObject([{ x: 3, y: 4, ...words }]);
    expect(put[0].grid).toEqual("grid" in words ? words.grid : undefined);
    expect([...p.store.getState().selCaptions]).toEqual([put[0].id]);
    p.doc.undo();
    expect(p.doc.getState().captions ?? []).toEqual([]);
    expect(p.said).toEqual([]);
  });

  it("a list given as SMILES is shown likewise, compounds chemists write so among them; lines of which none or one reads are not", async () => {
    const p = await pasted("", [{ flavor: "smiles", text: "CO\nNO hydroxylamine" }]);
    expect([p.said, p.lists[0]?.list.rows.map((r) => r.smiles)]).toEqual([[], ["CO", "NO"]]);
    expect(await pasted("", [{ flavor: "smiles", text: "CCO\nc1ccc" }])).toMatchObject({ lists: [], atoms: [], said: [`Paste failed: ${SEVERAL_SMILES}`] });
  });

  it("a name Quick Add's field draws is drawn, one step to undo, and nothing said; a reagent's other words are words", async () => {
    expect(resolve("toluene", "molecule").readings).toHaveLength(1);
    const { doc, said, atoms, captions } = await pasted("toluene");
    expect([atoms.join(""), captions, said]).toEqual(["CCCCCCC", [], []]);
    doc.undo();
    expect(doc.getState().model.atoms).toEqual([]);
    expect(await pasted("THF")).toMatchObject({ atoms: [], said: [], captions: [{ text: "THF" }] });
  });

  it("coordinates are shown first, with tabs between them too", async () => {
    const p = await pasted("O\t0.000\t0.000\t0.000\nH\t0.960\t0.000\t0.000\nH\t-0.240\t0.930\t0.000");
    expect([p.shown.length, p.captions, p.said]).toEqual([1, [], []]);
  });
});

describe("a name pasted on empty paper, read by Meno itself", () => {
  it("of one compound is drawn, whether or not its letters could be a SMILES's", async () => {
    for (const name of ["2-methylbutan-2-ol", "chlorocyclohexane", "N,N-diethylaniline"]) {
      const { atoms, captions, said, lists } = await pasted(name);
      expect([name, atoms.length > 5, captions, said, lists]).toEqual([name, true, [], [], []]);
    }
  });
  it("of several compounds, or on several lines, is shown as a list of them, said to be from names, and no compound is said to be missing", async () => {
    for (const [name, rows] of [["dichlorobenzene", 3], ["Dichlorobenzene", 3], ["dichloronitrobenzene", 6], ["pentan-2-ol\nhexan-3-one", 2]] as const) {
      const { atoms, captions, said, lists } = await pasted(name);
      expect([name, atoms, captions, said]).toEqual([name, [], [], []]);
      expect(lists.map(({ list }) => [list.rows.length, list.of])).toEqual([[rows, "names"]]);
    }
  });
  it("not read within the time a paste waits is words, and nothing is said of it", async () => {
    asked.slow = true;
    try {
      for (const name of ["dichlorobenzene", "N,N-diethylaniline", "pentan-2-ol\nhexan-3-one"]) {
        const began = performance.now();
        const { captions, said, lists } = await pasted(name);
        expect([captions.length, said, lists, performance.now() - began < 2000]).toEqual([1, [], [], true]);
      }
    } finally {
      asked.slow = false;
    }
  });
  it("read by nothing says so, as before", async () => {
    expect((await pasted("benzaldehide")).said.join()).toContain("no compound by the name");
  });
});

describe("other text pasted on empty paper", () => {
  const CELLS = "entry\tAr\tproduct\tyield (%)\r\n1\tPh\t4a\t92\r\n2\t4-MeOC6H4\t4b\t88\r\n3\t4-CF3C6H4\t4c\t71\r\n4\t2-naphthyl\t4d\t85\r\n";

  it("is a table where it has tabs, at the pointer, selected, one step to undo", async () => {
    const p = await pasted(CELLS);
    expect(p.said).toEqual([]);
    expect(p.captions).toMatchObject([{ x: 3, y: 4, grid: {}, text: CELLS.replace(/\r/g, "").trimEnd() }]);
    expect(p.captions[0].text.split("\n").map((r) => r.split("\t").length)).toEqual([4, 4, 4, 4, 4]);
    expect([...p.store.getState().selCaptions]).toEqual([p.captions[0].id]);
    p.doc.undo();
    expect(p.doc.getState().captions ?? []).toEqual([]);
  });

  it("has a cell's quotes and line ends read as a spreadsheet writes them, and rows as long as the longest", async () => {
    expect((await pasted('"a ""b""\nc"\td\ne')).captions[0].text).toBe('a "b"\u2028c\td\ne\t');
  });

  it("is a table of reagents and yields, though each reagent reads as a SMILES too", async () => {
    expect((await pasted("NBS\t45\nNCS\t30")).captions[0].grid).toEqual({ head: 0 });
  });

  it("is words where every line is a compound chemists write so, each a SMILES too", async () => {
    for (const text of ["CO", "NO", "NBS", "CO\nNO"]) expect(await pasted(text), text).toMatchObject({ atoms: [], said: [], captions: [{ text }] });
  });

  // (by hand: the atoms, and how many H the first has as drawn)
  it.each([["CO", "CO"], ["NO", "NO"], ["C", "C"], ["N", "N"], ["O", "O"], ["CS", "CS"], ["CCO", "CCO"]])("%s copied by Copy as SMILES is that structure pasted, and words again once other words are copied", async (smiles, atoms) => {
    const { store, clip } = await pasted("", [{ flavor: "smiles", text: smiles }]);
    const st = store.getState();
    expect(st.model.atoms.map((a) => a.el).join("")).toBe(atoms);
    st.setSel({ atoms: new Set(st.model.atoms.map((a) => a.id)), bonds: new Set(st.model.bonds.map((b) => b.id)) });
    await act(async () => void (await clip.copySmiles()));
    expect((await readClipboard(["text"]))!.text).toBe(smiles);
    const paste = async () => {
      const page = await pasted(null);
      return { atoms: page.atoms.join(""), words: page.captions.map((c) => c.text), said: page.said };
    };
    expect(await paste()).toEqual({ atoms, words: [], said: [] });
    // (the same letters copied since as text: Meno's word on them is gone with the copy before)
    if (["CO", "NO"].includes(smiles)) {
      await writeClipboard([{ flavor: "text", text: smiles }]);
      expect(await paste()).toEqual({ atoms: "", words: [smiles], said: [] });
    }
  });

  it("is words where it has none, as typed, and a list with its levels", async () => {
    for (const text of ["acetic acid, water", "Reagents and conditions: a) NaH, THF, 0 °C\nb) MeI, 2 h", "• one\n\t• two"]) {
      const p = await pasted(`${text}\n`);
      expect([p.said, p.captions.length, p.captions[0].text, p.captions[0].grid]).toEqual([[], 1, text, undefined]);
    }
  });

  it("goes into lines where one is wider than a column, or than what is seen of the page, that being narrower", async () => {
    const text = "The mixture was stirred for 12 h, cooled to room temperature and poured into ice water, and the layers were parted.";
    const wide = (await pasted(text)).captions[0];
    expect(wide).toMatchObject({ text, x: 3, y: 4, align: "left", width: expect.any(Number) });
    // (six units of the page seen, 6% from each side)
    const near = (await pasted(text, [], () => ({ x0: 0, x1: 6, y0: 0, y1: 5 }))).captions[0];
    expect([near.text, near.width]).toEqual([text, expect.closeTo(5.28, 6)]);
    expect(near.width!).toBeLessThan(wide.width!);
  });

  it("is a table before the picture a spreadsheet gives of its cells, and words only after one", async () => {
    asked.pictures = 0;
    expect((await pasted("a\tb")).captions).toHaveLength(1);
    expect(asked.pictures).toBe(0);
    expect((await pasted("yellow oil")).captions).toHaveLength(1);
    expect(asked.pictures).toBe(1);
  });

  it("puts nothing down of more cells or letters than the page takes at once, and says why; nor of blank text", async () => {
    const many = await pasted(Array.from({ length: 201 }, () => new Array(10).fill("a").join("\t")).join("\n"));
    expect([many.captions, many.said]).toEqual([[], [tooManyCells(201, 10)]]);
    expect((await pasted(Array.from({ length: 200 }, () => new Array(10).fill("a").join("\t")).join("\n"))).captions).toHaveLength(1);
    const long = await pasted("a b ".repeat(5001));
    expect([long.captions, long.said]).toEqual([[], [tooManyLetters(20003)]]);
    for (const blank of ["  \n", "\t\t\n\t\t"]) expect(await pasted(blank)).toMatchObject({ captions: [], said: [NOTHING] });
  });
});

describe("cells copied as HTML beside their text, pasted on empty paper", () => {
  const html = (table: string) => [{ flavor: "html" as const, text: `<html><head><style>.x1 {font-weight:700}</style></head><body><!--StartFragment-->${table}<!--EndFragment--></body></html>` }];
  const CELLS = "entry\tAr\tproduct\tyield (%)\r\n1\tPh\t4a\t92\r\n2\t4-MeOC6H4\t4b\t88\r\n";
  const TABLE =
    "<table><tr><td class=x1>entry</td><td class=x1><i>Ar</i></td><td class=x1>product</td><td class=x1>yield (%)</td></tr><tr><td>1</td><td>Ph</td><td>4a</td><td>92<sup>a</sup></td></tr>" +
    "<tr><td>2</td><td>4-MeOC<sub>6</sub>H<sub>4</sub></td><td>4b</td><td>88</td></tr></table>";

  it("are a table with their letters bold, in italics and raised, one step to undo; a count Meno sets low itself needs no saying", async () => {
    const p = await pasted(CELLS, html(TABLE));
    expect([p.said, p.captions.length]).toEqual([[], 1]);
    const c = p.captions[0];
    expect(c).toMatchObject({ x: 3, y: 4, grid: {}, text: "entry\tAr\tproduct\tyield (%)\n1\tPh\t4a\t92a\n2\t4-MeOC6H4\t4b\t88" });
    expect(c.marks!.map((m) => [c.text.slice(m.from, m.to), m.bold, m.italic, m.script])).toEqual([
      ["entry", true, undefined, undefined],
      ["Ar", true, true, undefined],
      ["product", true, undefined, undefined],
      ["yield (%)", true, undefined, undefined],
      ["a", undefined, undefined, "sup"],
    ]);
    p.doc.undo();
    expect(p.doc.getState().captions ?? []).toEqual([]);
  });

  it("are a table before the picture beside them, one column of them too, and with no text beside them", async () => {
    asked.pictures = 0;
    expect((await pasted("toluene\nhexane", html("<table><tr><td>toluene</td></tr><tr><td>hexane</td></tr></table>"))).captions).toMatchObject([{ text: "toluene\nhexane", grid: {} }]);
    expect((await pasted("", html("<table><tr><td>a</td><td>b</td></tr></table>"))).captions).toMatchObject([{ text: "a\tb", grid: {} }]);
    expect(asked.pictures).toBe(0);
  });

  it("change nothing of what is read as a structure, or lists them, and of coordinates", async () => {
    const cell = (text: string) => html(`<table><tr><td>${text}</td><td>x</td></tr></table>`);
    expect((await pasted("CCO", cell("CCO"))).atoms.join("")).toBe("CCO");
    expect((await pasted(MOL, cell("MOL"))).atoms.join("")).toBe("CCO");
    expect(await pasted("ryanodine", cell("ryanodine"))).toMatchObject({ captions: [], said: ["Paste failed: Meno has no compound by the name “ryanodine”."] });
    const list = html("<table><tr><td>CCO</td><td>ethanol</td></tr><tr><td>CCN</td><td>ethylamine</td></tr></table>");
    // (a list of SMILES, the text's or, where that is empty, the table's: shown first; as text, the table)
    for (const text of ["CCO\tethanol\nCCN\tethylamine", ""]) {
      const p = await pasted(text, list);
      expect([p.captions, p.said, p.lists[0].list.rows.map((r) => r.name)]).toEqual([[], [], ["ethanol", "ethylamine"]]);
      await act(async () => p.lists[0].asText());
      expect(p.doc.getState().captions).toMatchObject([{ text: "CCO\tethanol\nCCN\tethylamine", grid: {} }]);
    }
    const xyz = "O\t0.000\t0.000\t0.000\nH\t0.960\t0.000\t0.000\nH\t-0.240\t0.930\t0.000";
    const water = await pasted(xyz, html(`<table>${xyz.split("\n").map((l) => `<tr>${l.split("\t").map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`));
    expect([water.shown.length, water.captions]).toEqual([1, []]);
  });

  it("are what the text alone is, where the HTML holds no table, one cell alone, or a table among other words", async () => {
    for (const [text, piece] of [
      ["yellow oil", "<p>yellow <b>oil</b></p>"],
      ["yellow oil", "<table><tr><td><b>yellow oil</b></td></tr></table>"],
      ["see below\na\tb", "<p>see below</p><table><tr><td><b>a</b></td><td>b</td></tr></table>"],
      ["a\tb", "<table><tr><td>a</td><td>b"  + "x".repeat(4_000_000)],
    ]) {
      const [alone, beside] = [(await pasted(text)).captions, (await pasted(text, html(piece))).captions];
      expect(beside).toHaveLength(1);
      expect(beside).toEqual(alone);
    }
  });

  it("are not put down where they are more than the page takes at once, and it is said why; nor where they are all empty", async () => {
    const row = `<tr>${"<td>a</td>".repeat(10)}</tr>`;
    const many = await pasted("a\tb", html(`<table>${row.repeat(201)}</table>`));
    expect([many.captions, many.said]).toEqual([[], [tooManyCells(201, 10)]]);
    expect((await pasted("a\tb", html(`<table>${row.repeat(200)}</table>`))).captions).toHaveLength(1);
    expect(await pasted("\t", html("<table><tr><td>&nbsp;</td><td></td></tr></table>"))).toMatchObject({ captions: [], said: [NOTHING] });
  });
});

describe("a structure pasted where another stands", () => {
  type Page = Awaited<ReturnType<typeof pasted>>;
  const paste = (p: Page, at: { x: number; y: number }, unpointed?: boolean) => act(async () => void (await p.clip.paste(at, unpointed)));
  /** The structures drawn, each as its atoms, in the order they came: three atoms each. */
  const each = (p: Page) => {
    const { atoms } = p.doc.getState().model;
    return atoms.flatMap((_, i) => (i % 3 ? [] : [atoms.slice(i, i + 3)]));
  };
  const middle = (of: { x: number; y: number }[]) => ({ x: (Math.min(...of.map((a) => a.x)) + Math.max(...of.map((a) => a.x))) / 2, y: (Math.min(...of.map((a) => a.y)) + Math.max(...of.map((a) => a.y))) / 2 });
  const apart = (a: { x: number; y: number }[], b: { x: number; y: number }[]) => Math.min(...a.flatMap((p) => b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))));

  it("goes beside it with the pointer off the drawing, at the nearest free place to the view's middle; pasted again, a step on from there", async () => {
    // (ethanol, in the middle of the view)
    const p = await pasted("CCO");
    await paste(p, { x: 3.2, y: 4 }, true);
    const [first, second] = each(p);
    expect(apart(first, second)).toBeGreaterThan(NOMINAL_BOND_LENGTH);
    expect(Math.hypot(middle(second).x - 3.2, middle(second).y - 4)).toBeLessThan(5 * NOMINAL_BOND_LENGTH);
    await paste(p, { x: 3.2, y: 4 }, true);
    const third = each(p)[2];
    expect(middle(third).x - middle(second).x).toBeCloseTo(PASTE_STEP, 6);
    expect(middle(third).y - middle(second).y).toBeCloseTo(-PASTE_STEP, 6);
    // (nothing there: the middle itself)
    await paste(p, { x: 60, y: 40 }, true);
    expect(middle(each(p)[3])).toEqual({ x: expect.closeTo(60, 6), y: expect.closeTo(40, 6) });
  });

  it("and words with it: clear of it with the pointer off the drawing, and each pasted again clear of the last, one step to undo; where the pointer is, just there", async () => {
    const p = await pasted("CCO");
    await writeClipboard([{ flavor: "text", text: "acetic acid, water" }]);
    for (let n = 0; n < 3; n++) await paste(p, { x: 3, y: 4 }, true);
    const { captions, model } = p.doc.getState();
    const sizes = editorLayoutOptions(styleOf(p.store.getState().docStyle));
    const boxes = [...captions!.map((c) => captionBox(c, sizes)), { x0: Math.min(...model.atoms.map((a) => a.x)), x1: Math.max(...model.atoms.map((a) => a.x)), y0: Math.min(...model.atoms.map((a) => a.y)), y1: Math.max(...model.atoms.map((a) => a.y)) }];
    expect(boxes).toHaveLength(4);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0).toBe(true);
    await act(async () => p.doc.undo());
    expect(p.doc.getState().captions).toEqual(captions!.slice(0, 2));
    await paste(p, { x: 3, y: 4.2 });
    expect(p.doc.getState().captions!.slice(-1)[0]).toMatchObject({ x: 3, y: 4.2 });
  });

  it("goes where the pointer is, over what is there too", async () => {
    const p = await pasted("CCO");
    await paste(p, { x: 3.2, y: 4 });
    expect(middle(each(p)[1])).toEqual({ x: expect.closeTo(3.2, 6), y: expect.closeTo(4, 6) });
  });
});

describe("a table's Copy as text", () => {
  it("puts its text and an HTML table on the clipboard, and nothing else; pasted back it is an equal table", async () => {
    const text = "entry\tyield (%)\n1\t4-MeOC6H4\n2\t\"x\"";
    const p = await pasted("entry\tyield (%)\n1\t4-MeOC6H4\n2\t\"\"\"x\"\"\"");
    const was = p.captions[0];
    expect(was.text).toBe(text);
    const steps = p.doc.history().undoDepth;
    await act(async () => void (await p.clip.copyTable(was.id)));
    expect((await readClipboard(["text"]))!.text).toBe("entry\tyield (%)\n1\t4-MeOC6H4\n2\t\"\"\"x\"\"\"");
    expect((await readClipboard(["html"]))!.text).toContain("<td>4-MeOC<sub>6</sub>H<sub>4</sub></td>");
    expect(await readClipboard(["meno", "mol", "rxn", "gvml", "emf", "png"])).toBeNull();
    expect(p.doc.history().undoDepth).toBe(steps);
    await act(async () => void (await p.clip.paste({ x: 30, y: 4 })));
    const [, again] = p.doc.getState().captions!;
    expect(again).toEqual({ ...was, id: again.id, x: 30, y: 4 });
    expect(p.said).toEqual([]);
  });

  it("of what is no table leaves the clipboard as it was", async () => {
    const p = await pasted("yellow oil");
    await act(async () => void (await p.clip.copyTable(p.captions[0].id)));
    expect((await readClipboard(["text"]))!.text).toBe("yellow oil");
    expect(await readClipboard(["html"])).toBeNull();
  });
});

describe("what is said of a SMILES as it is pasted", () => {
  // (gone with the structure it is about: utils/tiedSaying, utils/opensSaid `aboutPutDown`)
  it.each([
    ["C[CH]1[CH]2[CH2][Pd]12Cl", "1 allyl end not specified", null, []],
    ["CC=CC", "1 double bond not specified", null, []],
    ["CC(O)CC", "1 stereocentre not specified", [1], [1]],
  ] as [string, string, number[] | null, number[]][])("%s: about the whole of it, but where it counts stereocentres alone, which are lit", async (smiles, words, about, lit) => {
    const p = await pasted(smiles);
    const ids = p.doc.getState().model.atoms.map((a) => a.id);
    expect([p.said, p.about]).toEqual([[words], [[about?.map((i) => ids[i]) ?? ids, lit.map((i) => ids[i])]]]);
  });

  it("what was left out of a copy is said whatever becomes of the rest: about none of it", async () => {
    const copy = { format: "meno-structure", version: 1, atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.5, y: 0, el: "O" }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }], arrows: [{ id: 4, kind: 7 }] };
    const p = await pasted("CO", [{ flavor: "meno", text: JSON.stringify(copy) }]);
    expect([p.said.length, p.about]).toEqual([1, [[[], []]]]);
    expect(p.said[0]).toMatch(/left out/);
  });
});

describe("a paste on a page of drawings alone (./pageParts)", () => {
  const text = { name: "Notes", text: "words", at: { x: 0, y: 0, w: 100, h: 100 } } as never;
  const carbon = { id: 1, x: 0, y: 0, el: "C" } as never;
  const record = (atoms: never[]) => [{ flavor: "meno" as const, text: recordText({ atoms, bonds: [], sheets: [text] }) }];

  it("takes the drawing out of a copy that holds more, and says that the rest was left out", async () => {
    await writeClipboard(record([carbon]));
    const p = await pasted(null, [], undefined, "drawing");
    expect(p.atoms).toHaveLength(1);
    expect(p.said).toEqual([ONLY_DRAWN_PASTED]);
  });

  it("takes nothing of a copy that holds no drawing, nor a picture, and says so", async () => {
    asked.pictures = 0;
    await writeClipboard(record([]));
    const p = await pasted(null, [], undefined, "drawing");
    expect([p.atoms.length, p.said]).toEqual([0, [NOTHING_DRAWN_TO_PASTE]]);
    await writeClipboard([]);
    const none = await pasted(null, [], undefined, "drawing");
    expect([none.said, asked.pictures]).toEqual([[NOTHING_DRAWN_TO_PASTE], 0]);
  });
});
