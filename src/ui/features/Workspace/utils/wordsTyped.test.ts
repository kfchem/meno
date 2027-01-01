/**
 * Words typed in Quick Add's field (./wordsTyped; docs/EDITOR-2D.md, *Words typed in the field*): over the arrow chosen, or under the
 * pointer, any text is its words - first, but after a plain SMILES, a step to put in there -; at a point, a text that is no structure.
 */
import { describe, expect, it, onTestFinished } from "vitest";
import { createWorkspaceDocument } from "../document";
import { openedBySpace } from "../hooks/useSpaceTwice";
import { editorLayoutOptions } from "../layoutOptions";
import { enterDoes, fieldReadings, fieldRows, readingSaid } from "../quickAddSmiles";
import { connectStoreToDocument, createEditorStore } from "../store";
import { headLines, wordsHead } from "../../../../lib/chem/arrowBranches";
import { drawnAsSaid } from "../../../../lib/chem/abbreviationPlace";
import { captionPlace, captionRuns, wordsSet } from "../../../../lib/chem/captions";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { resolve } from "../chem/resolve";
import { groupTyped } from "./quickAddSmiles";
import { arrowsAsLaid } from "./arrowWords";
import { justOver, openedOver, pastedOver, plainlyWords, putDownWords, wordsTyped } from "./wordsTyped";

/** The view of the tests: 1000 by 600, ten to a unit, its middle at (50, 30) of the page. */
const [R, toWorld] = [{ left: 0, right: 1000, top: 0, bottom: 600, width: 1000, height: 600 }, (x: number, y: number) => ({ x: x / 10, y: y / 10 })];

/** A page with an arrow of six, level, its middle at (20, 10), and ethane well to its right. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  st().addArrow(20, 10);
  const arrow = st().arrows[0].id;
  const c = st().addAtom(40, 10, "C");
  st().addAtomBonded(c, 41.8, 10);
  st().clearSel();
  return { doc, store, st, arrow, c };
}
type Page = ReturnType<typeof page>;

/** The pointer on the arrow, and off everything. */
const ON = { x: 200, y: 100 };
const OFF = { x: 900, y: 500 };

/** Space pressed twice with the pointer at `pointer` of the screen, `text` typed: its rows, and Enter with the row `choice` chosen. */
function typed({ st, store, arrow }: Page, text: string, pointer: { x: number; y: number } | null, choice?: number) {
  // (over the arrow, as the canvas says what the pointer is on)
  store.setState({ hoveredArrow: pointer === ON ? arrow : null });
  const opened = openedBySpace(st(), R, toWorld, pointer)!;
  st().setQuickAdd(opened);
  const asked = st().quickAdd!;
  const on = wordsTyped(store, asked);
  const read = fieldReadings(text, true, groupTyped(store, asked), undefined, undefined, on);
  const rows = fieldRows(read.readings, false, read.group);
  const does = enterDoes(rows, choice ?? rows.first, false, read.group);
  const chosen = rows.offered[choice ?? rows.first];
  if (!read.refused && does === "words" && chosen.as === "words") on!.draw(chosen);
  return { opened, rows: rows.offered.map(readingSaid), does };
}

it("over an arrow too, has a reaction SMILES drawn, and one with a slip in it as the arrow's words", () => {
  const p = page();
  expect(typed(p, "CCO>>CC=O", ON)).toMatchObject({ rows: [], does: "smiles" });
  expect(typed(p, "CCO>>CC=O", OFF)).toMatchObject({ rows: [], does: "smiles" });
  expect(typed(p, ">>95%", ON).does).toBe("words");
});

/** How many atoms of a group, drawn whole, have an unpaired electron. */
const unpaired = (g: GroupStructure): number => drawnAsSaid(g).atoms.filter((a) => "radical" in a && a.radical).length;

describe("a group's ion typed at an empty place", () => {
  it.each(["NMe3+", "NMe3+ Cl-", "Cl- Me3N+", "PPh3+", "NH3+", "N2+", "O- Na+"])("%s is words there, its sign raised: nothing with an unpaired electron, that nobody wrote", (text) => {
    const p = page();
    const before = p.st().model;
    expect(typed(p, text, OFF)).toMatchObject({ rows: ["Text"], does: "words" });
    expect(p.st().model).toEqual(before);
    expect(p.st().captions.map((c) => c.text)).toEqual([text]);
    expect(captionRuns(text).filter((r) => r.sup).map((r) => r.text)).toEqual(text.match(/[+-]/g)!.map((s) => s.replace("-", "\u2212")));
    p.doc.undo();
    expect(p.st().captions).toEqual([]);
  });

  it("another group is drawn whole there as ever, with an H where its bond was - TMS as the compound it names -, and none has an unpaired electron", () => {
    for (const [text, row] of [["Ph", "Ph \u00b7 C6H6"], ["TES", "TES \u00b7 C6H16Si"], ["TMS", "tetramethylsilane \u00b7 C4H12Si"], ["CO2-", "CO2- \u00b7 CHO2-"], ["CH2NMe3+", "CH2NMe3+ \u00b7 C4H12N+"], ["*[N+](C)(C)C", "SMILES \u00b7 C3H10N+"]]) {
      const p = page();
      const opened = openedBySpace(p.st(), R, toWorld, OFF)!;
      p.st().setQuickAdd(opened);
      const { group } = fieldReadings(text, true, groupTyped(p.store, p.st().quickAdd!), undefined, undefined, wordsTyped(p.store, p.st().quickAdd!));
      expect(readingSaid(group!), text).toBe(row);
      expect(unpaired((group as { group: GroupStructure }).group), text).toBe(0);
    }
    // (a text that says one keeps it)
    for (const text of ["NO2", "NO", "TEMPO"]) expect(unpaired((resolve(text, "molecule").readings.find((r) => r.as === "label") as { group: GroupStructure }).group), text).toBe(1);
  });

  it("on an atom it is that atom's group, as before", () => {
    const p = page();
    p.st().setQuickAdd({ ...openedBySpace(p.st(), R, toWorld, OFF)!, aim: { atom: p.c } });
    const asked = p.st().quickAdd!;
    const { readings, group } = fieldReadings("NMe3+", true, groupTyped(p.store, asked), undefined, undefined, wordsTyped(p.store, asked));
    expect(readings.map((r) => r.as)).toEqual(["label"]);
    expect(group).toMatchObject({ as: "label", label: "NMe3+" });
  });
});

describe("words typed with an arrow chosen, or the pointer on it", () => {
  it("a text that is no structure is that arrow's words, over it, one step to undo, selected - and beyond those there already", () => {
    const p = page();
    p.st().selectArrows([p.arrow]);
    const before = p.doc.getState();
    const depth = p.doc.history().undoDepth;
    const got = typed(p, "(5 mol%), 80 C", OFF);
    expect([got.opened.arrow, got.rows, got.does]).toEqual([p.arrow, ["Text over the arrow"], "words"]);
    expect(p.st().quickAdd).toBeNull();
    const [words] = p.st().captions;
    expect(words).toMatchObject({ text: "(5 mol%), 80 C", arrow: p.arrow });
    expect(words.x).toBeCloseTo(20, 6);
    expect(words.y).toBeGreaterThan(10.5);
    expect([...p.st().selCaptions]).toEqual([words.id]);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    // (more, over them)
    p.st().clearSel();
    typed(p, "Pd/C", ON);
    const second = p.st().captions[1];
    expect([second.text, second.arrow]).toEqual(["Pd/C", p.arrow]);
    expect(second.y).toBeGreaterThan(words.y + 0.5);
    p.doc.undo();
    p.doc.undo();
    expect(p.doc.getState().captions ?? []).toEqual(before.captions ?? []);
  });

  it.each([
    ["K2CO3", ["Text over the arrow", "K2CO3"]],
    ["THF", ["Text over the arrow", "tetrahydrofuran \u00b7 C4H8O"]],
    ["DMF", ["Text over the arrow", "N,N-dimethylformamide \u00b7 C3H7NO"]],
    ["PCC", ["Text over the arrow", "pyridinium chlorochromate \u00b7 C5H6ClCrNO3", "SMILES \u00b7 C2H7P"]],
  ])("%s, a reagent, is words first, and its structure beside them", (text, rows) => {
    const p = page();
    p.st().selectArrows([p.arrow]);
    const got = typed(p, text, OFF);
    expect([got.rows.slice(0, rows.length), got.does]).toEqual([rows, "words"]);
    expect(p.st().captions.map((c) => [c.text, c.arrow])).toEqual([[text, p.arrow]]);
    // (the row under it chosen: what it was before)
    expect(["named", "smiles"]).toContain(typed(page(), text, ON, 1).does);
  });

  it("a SMILES stays the structure it is, a step to put in, and is words by the row beside it", () => {
    const p = page();
    const got = typed(p, "c1ccccc1", ON);
    expect([got.rows, got.does, p.st().captions]).toEqual([["SMILES \u00b7 C6H6", "Text over the arrow"], "smiles", []]);
    expect(typed(p, "c1ccccc1", ON, 1).does).toBe("words");
    expect(p.st().captions).toMatchObject([{ text: "c1ccccc1", arrow: p.arrow }]);
  });

  it("is written as words typed on the page are, and as typed with that setting off", () => {
    onTestFinished(() => useAppSettings.getState().setWords({ smart: true }));
    for (const [smart, text] of [[true, "NaH, 60 \u00b0C"], [false, "NaH, 60dc"]] as const) {
      useAppSettings.getState().setWords({ smart });
      const p = page();
      typed(p, "NaH, 60dc", ON);
      expect(p.st().captions.map((c) => c.text)).toEqual([text]);
    }
  });

  it("the arrow chosen is what is meant, not the atom under the pointer; an atom chosen, a group goes on it as ever", () => {
    const p = page();
    p.st().selectArrows([p.arrow]);
    p.store.setState({ hovered: { atomId: p.c, bondId: null } });
    const chosen = openedBySpace(p.st(), R, toWorld, { x: 400, y: 100 })!;
    expect([chosen.arrow, chosen.aim]).toEqual([p.arrow, { at: { x: 40, y: 10 } }]);
    // (none chosen: the atom under the pointer before an arrow's line it lies on)
    p.st().clearSel();
    p.store.setState({ hoveredArrow: p.arrow });
    expect(openedBySpace(p.st(), R, toWorld, ON)).toMatchObject({ aim: { atom: p.c } });
    expect(openedBySpace(p.st(), R, toWorld, ON)).not.toHaveProperty("arrow");
    const q = page();
    q.st().setSel({ ...q.st().sel, atoms: new Set([q.c]) });
    const got = typed(q, "OMe", ON);
    expect([got.opened.arrow, got.opened.aim, got.rows, got.does]).toEqual([undefined, { atom: q.c }, ["methoxy \u00b7 CH3O"], "group"]);
  });

  it("goes by an arrow's own line: under none, the side up the page, however the arrow lies", () => {
    for (const angle of [0, Math.PI, 0.6, -2.2, Math.PI / 2]) {
      const p = page();
      const a = { ...p.st().arrows[0], angle };
      const opts = editorLayoutOptions(styleOf(p.st().docStyle));
      const { halfW, halfH } = wordsSet({ text: "NaH", x: 0, y: 0 }, opts, labelSetOf(opts));
      const at = captionPlace(justOver(a), { w: halfW, h: halfH }, [a], opts.fontPx);
      expect(at.arrow).toBe(a.id);
      if (angle === Math.PI / 2) expect(at.x).toBeLessThan(a.x);
      else expect(at.y).toBeGreaterThan(a.y);
    }
  });
});

describe("words typed at a point", () => {
  it.each(["rt", "10%", "reflux", "overnight", "80 C", "0 \u00b0C to rt", "2 h", "(5 mol%), 80 C", "K2CO3, DMF, 80 C"])("%s is plainly no structure: one row, set there as words, no arrow's", (text) => {
    const p = page();
    const got = typed(p, text, { x: 600, y: 300 });
    expect([got.opened.arrow, got.rows, got.does]).toEqual([undefined, ["Text"], "words"]);
    expect(p.st().captions).toHaveLength(1);
    expect(p.st().captions[0]).not.toHaveProperty("arrow");
    expect(p.st().captions[0].x).toBeCloseTo(60, 6);
    expect(p.st().captions[0].y).toBeCloseTo(30, 6);
  });

  it("what reads as a structure, a name with a slip in it, and a SMILES with one, are read as before", () => {
    for (const text of ["K2CO3", "THF", "CCO", "8", "acetic acid"]) expect(typed(page(), text, { x: 600, y: 300 }).rows.filter((r) => r.startsWith("Text"))).toEqual([]);
    for (const text of ["acetic acd", "benzaldehide", "acetanilde", "cocane", "(R)-carvne", "CC(C", "CC(C C", "MeOX", "bonco", "CC-Q", "c1ccccc1foo", "c1cc[nH]c1x"]) {
      expect(plainlyWords(text), text).toBe(false);
      expect(typed(page(), text, { x: 600, y: 300 }), text).toMatchObject({ rows: [], does: "smiles" });
    }
  });

  it("are not offered of words of the page opened to be drawn, nor where a wire asks for a step", () => {
    const p = page();
    const at = { x: 60, y: 30 };
    const quickAdd = { at, x: 1, y: 1, within: { width: 9, height: 9 } };
    expect(wordsTyped(p.store, { ...quickAdd, typed: true, given: "rt", aim: { at } })).toBeUndefined();
    expect(wordsTyped(p.store, { ...quickAdd, wire: {} as never })).toBeUndefined();
    expect(wordsTyped(p.store, quickAdd)).toBeDefined();
  });
});

describe("words for one head of an arrow with several", () => {
  /** An arrow of twelve, level from (14, 10), its shaft four long, a head added under it; ten of the screen to a unit. */
  function branched(length = 12) {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    st().addArrow(20, 10);
    const arrow = st().arrows[0].id;
    doc.edit("long", (d) => ({ ...d, arrows: d.arrows.map((a) => ({ ...a, length })) }));
    st().addArrowHead(arrow);
    st().clearSel();
    const lines = headLines(st().arrows[0]);
    /** On the screen, a little off the middle of a line, nearer the start of it than its end. */
    const on = (head: number | null) => ((l) => ({ x: (l.x - 0.3 * l.length * Math.cos(l.angle)) * 10, y: (l.y - 0.3 * l.length * Math.sin(l.angle)) * 10 }))(lines.find((l) => l.head === head)!.line);
    return { doc, store, st, arrow, c: 0, lines, on };
  }
  type Branched = ReturnType<typeof branched>;
  /** Which head each of the page's words are by, and how far over its line. */
  const by = ({ st, lines }: Branched) => st().captions.map((c) => ((head) => [c.text, head, c.arrow === st().arrows[0].id, Math.sign(c.y - lines.find((l) => l.head === head)!.line.y)])(wordsHead(st().arrows[0], c)));
  /** Space pressed twice with the pointer at `pointer`, on the arrow's line where `over`, and `text` typed. */
  const space = ({ st, store, arrow }: Branched, text: string, pointer: { x: number; y: number }, over: boolean) => {
    // (words put down stay selected, and are then what is meant)
    if (st().selCaptions.size) st().clearSel();
    store.setState({ hoveredArrow: over ? arrow : null });
    st().setQuickAdd(openedBySpace(st(), R, toWorld, pointer));
    putDownWords(store, st().quickAdd, { typed: text, as: "words", over: true });
  };

  it("go over the line of the head the pointer is on, by Space twice, each to its own, and the second there beyond the first", () => {
    const p = branched();
    expect(p.lines.map((l) => l.head)).toEqual([null, 0, 1]);
    space(p, "HBr, -80 C", p.on(0), true);
    space(p, "HBr, 40 C", p.on(1), true);
    space(p, "1 h", p.on(1), true);
    expect(by(p)).toEqual([["HBr, \u221280 C", 0, true, 1], ["HBr, 40 C", 1, true, 1], ["1 h", 1, true, 1]]);
    const [, first, second] = p.st().captions;
    expect(second.y).toBeGreaterThan(first.y + 0.5);
    // (and to the shaft, on the shaft)
    space(p, "rt", p.on(null), true);
    expect(by(p)[3]).toEqual(["rt", null, true, 1]);
  });

  it("go to the head whose line was clicked, with the pointer gone from it - and to the one the pointer is on, where it is on another", () => {
    const p = branched();
    const click = (head: number | null) => {
      p.st().clearSel();
      p.st().selectArrows([p.arrow]);
      p.store.setState({ clickedHead: { arrow: p.arrow, head } });
    };
    click(1);
    space(p, "80 C", OFF, false);
    click(1);
    space(p, "25 C", p.on(0), true);
    expect(by(p).map((w) => w[1])).toEqual([1, 0]);
    // (a click on another arrow says nothing of this one)
    p.st().addArrow(60, 40);
    p.st().clearSel();
    p.st().selectArrows([p.arrow]);
    p.store.setState({ clickedHead: { arrow: p.st().arrows[1].id, head: 1 } });
    space(p, "1 h", OFF, false);
    expect(by(p)[2][1]).toBeNull();
    // (another head of its three taken away since: which one was clicked is not said any more)
    p.st().addArrowHead(p.arrow);
    click(1);
    p.st().removeArrowHead(p.arrow, 0);
    expect(p.st().clickedHead).toBeNull();
    // (left with one head: over it)
    click(1);
    p.st().removeArrowHead(p.arrow, 1);
    space(p, "rt", OFF, false);
    expect(p.st().captions[3].arrow).toBe(p.arrow);
  });

  it("go by the lines as they are seen, where long words under the shaft have moved on the place its heads part", () => {
    const p = branched(4);
    p.st().addCaption("a base, a ligand, a salt, slowly", p.lines[0].line.x, 9.2, p.arrow);
    const seen = () => arrowsAsLaid(p.st(), editorLayoutOptions(styleOf(p.st().docStyle)))[0];
    const line = (head: number | null) => headLines(seen()).find((l) => l.head === head)!.line;
    // (the middle of the first head's line as it was made is on the shaft now)
    expect(line(null).x + line(null).length / 2).toBeGreaterThan(p.lines[1].line.x);
    space(p, "rt", { x: line(0).x * 10, y: line(0).y * 10 }, true);
    const words = p.st().captions[1];
    expect([words.arrow, wordsHead(p.st().arrows[0], words)]).toEqual([p.arrow, 0]);
  });

  it("go there by *Add text*, opened over it, and by a paste with the pointer on it - not of a table, nor beside the arrow", () => {
    const p = branched();
    const a = () => p.st().arrows[0];
    for (const head of [null, 0, 1]) expect(wordsHead(a(), openedOver(p.st(), a(), toWorld(p.on(head).x, p.on(head).y)))).toBe(head);
    p.store.setState({ hoveredArrow: p.arrow });
    const at = toWorld(p.on(1).x, p.on(1).y);
    expect(pastedOver(p.st(), { text: "NBS, hv", marks: [{ from: 5, to: 7, italic: true }] }, at)).toBe(p.st().captions[0].id);
    expect(by(p)).toEqual([["NBS, hv", 1, true, 1]]);
    expect(p.st().captions[0].marks).toEqual([{ from: 5, to: 7, italic: true }]);
    expect(pastedOver(p.st(), { text: "a\tb", grid: {} }, at)).toBeNull();
    p.store.setState({ hoveredArrow: null });
    expect(pastedOver(p.st(), { text: "NBS" }, { x: 90, y: 50 })).toBeNull();
    expect(p.st().captions).toHaveLength(1);
  });

  it("dropped by a head's line, words are that head's", () => {
    const p = branched();
    for (const head of [0, 1]) {
      const { line } = p.lines.find((l) => l.head === head)!;
      const to = captionPlace({ x: line.x + 0.2, y: line.y - 0.6 }, { w: 1, h: 0.4 }, p.st().arrows, 1);
      expect([to.arrow, wordsHead(p.st().arrows[0], to), Math.sign(to.y - line.y)]).toEqual([p.arrow, head, -1]);
    }
  });
});
