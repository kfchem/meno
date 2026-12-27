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
import { drawnAsSaid } from "../../../../lib/chem/abbreviationPlace";
import { captionPlace, captionRuns, wordsSet } from "../../../../lib/chem/captions";
import type { GroupStructure } from "../../../../lib/chem/ligands";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { styleOf } from "../../../../lib/chem/style";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { resolve } from "../chem/resolve";
import { groupTyped } from "./quickAddSmiles";
import { justOver, plainlyWords, wordsTyped } from "./wordsTyped";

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
    for (const [text, row] of [["Ph", "Ph \u00b7 C6H6"], ["TES", "TES \u00b7 C6H16Si"], ["TMS", "tetramethylsilane \u00b7 C4H12Si"], ["CO2-", "CO2- \u00b7 CHO2"], ["CH2NMe3+", "CH2NMe3+ \u00b7 C4H12N"], ["*[N+](C)(C)C", "SMILES \u00b7 C3H10N"]]) {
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
