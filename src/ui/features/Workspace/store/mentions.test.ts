import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { numberRow } from "../utils/mentions";
import { partTaken } from "../utils/partTaken";
import { WordsEditor } from "../utils/wordsEditor";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawingSvg, drawnOf } from "../fileActions";
import { letterBoxes, numberAtPoint, numbersLit, placesAbout, type Chosen } from "../utils/numbersLit";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { ACS_1996, DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { captionSet, wordsSet } from "../../../../lib/chem/captions";
import { ACS_LABEL_SET, labelSetOf } from "../../../../lib/chem/layout2d";

/** Four one-step compounds in a row - ethane, ethanol, ethylamine, ethanethiol - with three arrows between them, numbered 1, 2, 3a, 3b. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const els = ["C", "O", "N", "S"];
  const atoms = els.flatMap((el, i) => [{ x: 11 * i, y: 0, r: 0.9, el: "C" }, { x: 11 * i + 1.56, y: 0.9, r: 0.9, el }]).map((a, i) => ({ id: i + 1, ...a }));
  const bonds = els.map((_, i) => ({ id: 100 + i, a: 2 * i + 1, b: 2 * i + 2, order: 1 }));
  st().putRead({ atoms, bonds } as never, { arrows: [0, 1, 2].map((i) => ({ x: 11 * i + 6.3, y: 0.45, angle: 0, length: 4 })), pluses: [], captions: [] });
  st().clearSel();
  const ids = st().model.atoms.map((a) => a.id);
  const compounds = els.map((_, i) => ids.slice(2 * i, 2 * i + 2));
  ["1", "2", "3a", "3b"].forEach((text, i) => st().addCaption(text, 11 * i, -3, undefined, undefined, undefined, undefined, { of: { atom: compounds[i][0] }, marks: [{ from: 0, to: text.length, bold: true }] }));
  const scheme = st().arrows.map((a) => a.id);
  const words = (text: string, more?: object) => st().addCaption(text, 0, 20, undefined, undefined, undefined, undefined, more as never);
  const said = (id: number) => st().captions.find((c) => c.id === id)!;
  /** Letters `part` of the words `id` selected, and their menu's row pressed. */
  const row = (id: number, part: string, press?: string) => {
    const c = said(id);
    const ed = new WordsEditor(c.text, c.marks);
    const from = c.text.indexOf(part);
    ed.sel = { anchor: from, head: from + part.length };
    const r = numberRow(st(), ed);
    if (r && "run" in r) r.run();
    else if (r) r.pick.find((o) => o.name === press)?.run();
    st().updateCaption(id, { text: ed.text, marks: ed.marks() });
    return r;
  };
  const numbers = () => compounds.map((a) => st().captions.find((c) => c.number && c.of && "atom" in c.of && a.includes(c.of.atom))?.text);
  return { doc, st, compounds, scheme, words, said, row, numbers };
}

describe("compounds' numbers in words, tied by the chemist", () => {
  it("follow Number compounds in its one step; what was not tied is left: yields, equivalents, temperatures, locants, solvents, entries", () => {
    const p = page();
    const title = p.words("from 2 to the amines 3a and 3b");
    p.row(title, "2");
    p.row(title, "3a and 3b");
    const plain = ["3 steps, 2 h, 1.2 equiv, 90%", "2-MeTHF, 0 to 2 °C", "4-MeOC6H4, 2,6-lutidine", "Entry 1 2 3a 3b"].map((t) => [p.words(t), t] as const);
    const depth = p.doc.history().undoDepth;
    p.st().numberCompounds(p.scheme, 9);
    expect(p.numbers()).toEqual(["9", "10", "11a", "11b"]);
    expect(p.said(title).text).toBe("from 10 to the amines 11a and 11b");
    for (const [id, t] of plain) expect(p.said(id).text).toBe(t);
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    p.doc.undo();
    expect([p.said(title).text, p.numbers()[1]]).toEqual(["from 2 to the amines 3a and 3b", "2"]);
    p.doc.redo();
    expect(p.said(title).text).toBe("from 10 to the amines 11a and 11b");
  });

  it("keep the look of the letters they replace, and the words about them; look as they were typed", () => {
    const p = page();
    const id = p.words("ent-3a (gold)", { size: 14, marks: [{ from: 4, to: 5, bold: true }, { from: 5, to: 6, italic: true }] });
    const was = p.said(id);
    p.row(id, "3a");
    const set = (c: typeof was) => captionSet(c.text, 0, 0, 10, ACS_LABEL_SET, undefined, undefined, c.marks);
    expect(set(p.said(id))).toEqual(set(was));
    p.st().numberCompounds(p.scheme, 8);
    const of = p.compounds[2][0];
    expect(p.said(id)).toMatchObject({ text: "ent-10a (gold)", size: 14, x: was.x, marks: [{ from: 4, to: 6, bold: true, of }, { from: 6, to: 7, italic: true, of }] });
  });

  it("4a-d is 4a and 4d: the letter alone stays a letter", () => {
    const p = page();
    const id = p.words("amines 3a-b");
    expect(p.row(id, "3a-b")).toMatchObject({ name: "Numbers of compounds 3a and 3b" });
    p.st().numberCompounds(p.scheme, 4);
    expect(p.said(id).text).toBe("amines 6a-b");
  });

  it("are let go by the same row, and offered the page's numbers where no compound has the number selected", () => {
    const p = page();
    const id = p.words("the thiol 7");
    expect(p.row(id, "thiol")).toBeNull();
    expect(p.row(id, "7", "3b")).toMatchObject({ name: "Compound number", pick: [{ name: "1" }, { name: "2" }, { name: "3a" }, { name: "3b" }] });
    expect(p.said(id).text).toBe("the thiol 3b");
    p.st().numberCompounds(p.scheme, 2);
    expect(p.said(id).text).toBe("the thiol 4b");
    expect(p.row(id, "4b")).toMatchObject({ name: "Not a compound number" });
    p.st().numberCompounds(p.scheme, 1);
    expect(p.said(id).text).toBe("the thiol 4b");
  });

  it("read as a name typed over the number does; the number deleted, they keep their letters and follow the next one", () => {
    const p = page();
    const id = p.words("of 2");
    p.row(id, "2");
    const number = () => p.st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === p.compounds[1][0])!.id;
    p.st().updateCaption(number(), { text: "A" });
    expect(p.said(id).text).toBe("of A");
    p.st().removeCaption(number());
    expect(p.said(id).text).toBe("of A");
    p.st().numberCompounds(p.scheme, 5);
    expect(p.said(id).text).toBe("of 6");
  });

  it("their compound deleted, are plain words in that step, tied again by undo", () => {
    const p = page();
    const id = p.words("of 2 and 3a");
    p.row(id, "2 and 3a");
    p.st().setSel({ atoms: new Set(p.compounds[1]), bonds: new Set() });
    p.st().deleteSelection();
    expect(p.st().model.atoms).toHaveLength(6);
    expect(p.said(id).marks).toEqual([{ from: 3, to: 4, maybe: "lost" }, { from: 9, to: 11, of: p.compounds[2][0] }]);
    expect(p.said(id).text).toBe("of 2 and 3a");
    p.doc.undo();
    expect(p.said(id).marks).toHaveLength(2);
  });

  it("tie words a structure had as its own, a name too, as its number; a compound drawn twice, its first deleted, is the other", () => {
    const p = page();
    const numberOf = (i: number) => p.st().captions.find((c) => c.of && "atom" in c.of && c.of.atom === p.compounds[i][0])!;
    p.st().removeCaption(numberOf(1).id);
    p.st().addCaption("A", 11, -3, undefined, undefined, undefined, undefined, { of: { atom: p.compounds[1][0] } });
    expect(numberOf(1).number).toBeUndefined();
    const id = p.words("of A and 3a");
    p.row(id, "A");
    expect(numberOf(1)).toMatchObject({ text: "A", number: true });
    p.st().updateCaption(numberOf(3).id, { text: "3a" });
    p.row(id, "3a");
    p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set() });
    p.st().deleteSelection();
    expect(p.said(id).marks!.map((m) => m.of)).toEqual([p.compounds[1][0], p.compounds[3][0]]);
  });

  it("written into, or their words written over, are words", () => {
    const ed = new WordsEditor("of 2 and", [{ from: 3, to: 4, of: 7 }]);
    ed.edit({ from: 4, to: 4, insert: "x" });
    expect([ed.text, ed.marks()]).toEqual(["of 2x and", [{ from: 3, to: 4, of: 7 }]]);
    const two = new WordsEditor("of 3a", [{ from: 3, to: 5, of: 7 }]);
    two.edit({ from: 4, to: 5, insert: "" });
    expect([two.text, two.marks()]).toEqual(["of 3", []]);
    const p = page();
    const id = p.words("of 2");
    p.row(id, "2");
    p.st().updateCaption(id, { text: "in 12 h" });
    p.st().numberCompounds(p.scheme, 4);
    expect(p.said(id).text).toBe("in 12 h");
  });

  it("in a table's cell, are written with its corner kept", () => {
    const p = page();
    const id = p.words("Entry\tProduct\n1\t2", { grid: { lines: "three" } });
    p.row(id, "\t2".trim());
    expect(p.said(id).marks).toHaveLength(1);
    const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
    const corner = () => {
      const c = p.said(id);
      const s = wordsSet(c, opts, labelSetOf(opts));
      return [c.x - s.halfW, c.y + s.halfH, s.halfW];
    };
    // (numbers wider than the head over them, so that the table grows)
    p.st().numberCompounds(p.scheme, 10000000);
    const [x, y, wide] = corner();
    p.doc.undo();
    const was = corner();
    expect(wide).toBeGreaterThan(was[2]);
    expect(x).toBeCloseTo(was[0], 9);
    expect(y).toBeCloseTo(was[1], 9);
    p.st().numberCompounds(p.scheme, 100);
    expect(p.said(id).text).toBe("Entry\tProduct\n1\t101");
  });

  it("are saved and read back; copied with their compound, name the copy; without it, are plain words", () => {
    const p = page();
    const id = p.words("of 2");
    p.row(id, "2");
    const of = p.compounds[1][0];
    const back = readWorkspace(workspaceText(p.st()))!;
    expect(back.drawn.captions!.find((c) => c.text === "of 2")!.marks).toEqual([{ from: 3, to: 4, of }]);
    // (the whole page copied, and pasted on it: the copy's words name the copy's compound)
    const all = drawnOf(p.st());
    p.st().pasteModel(centredAt(readRecord(recordText(all))!, { x: 0, y: 60 }));
    const [copy] = p.st().captions.filter((c) => c.text === "of 2" && c.id !== id);
    const there = new Set(p.st().model.atoms.map((a) => a.id));
    const named = copy.marks![0].of!;
    expect([there.has(named), p.compounds.flat().includes(named)]).toEqual([true, false]);
    expect(p.said(id).marks).toEqual([{ from: 3, to: 4, of }]);
    // (the words alone, on another page)
    const q = page();
    const alone = { ...all, atoms: [], bonds: [], arrows: [], captions: all.captions!.filter((c) => c.id === id) };
    q.st().pasteModel(centredAt(readRecord(recordText(alone))!, { x: 0, y: 60 }));
    const [plain] = q.st().captions.filter((c) => c.text === "of 2");
    expect(plain.marks).toBeUndefined();
  });
});

describe("words copied without a compound a number in them is tied to", () => {
  type P = ReturnType<typeof page>;
  /** What is selected copied as the clipboard has it. */
  const copied = (p: P) => recordText(partTaken(p.st())!.part);
  /** `record` pasted on `p`, and the words it brought. */
  const pasted = (p: P, record: string) => {
    const had = new Set(p.st().captions.map((c) => c.id));
    p.st().pasteModel(centredAt(readRecord(record)!, { x: 0, y: 60 }));
    return p.st().captions.filter((c) => !had.has(c.id));
  };
  /** "of 2 and 3a (2)" on a page, the first 2 and the 3a tied, and the words selected. */
  const written = () => {
    const p = page();
    const id = p.words("of 2 and 3a (2)");
    p.row(id, "2");
    p.row(id, "3a");
    p.st().clearSel();
    p.st().selectCaptions([id]);
    return { p, id };
  };
  const ties = (p: P, text = "of 2 and 3a (2)") => ({ text, marks: [{ from: 3, to: 4, of: p.compounds[1][0] }, { from: 9, to: 11, of: p.compounds[2][0] }] });

  it("on the same page they stay tied, and follow; one step to undo; on another page, its atoms of the same ids, they are plain", () => {
    const { p, id } = written();
    const record = copied(p);
    const depth = p.doc.history().undoDepth;
    const [copy, ...more] = pasted(p, record);
    expect(more).toEqual([]);
    expect(copy).toMatchObject(ties(p));
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    p.st().numberCompounds(p.scheme, 5);
    expect([p.said(copy.id).text, p.said(id).text]).toEqual(["of 6 and 7a (2)", "of 6 and 7a (2)"]);
    p.doc.undo();
    p.doc.undo();
    expect(p.st().captions.some((c) => c.id === copy.id)).toBe(false);
    p.doc.redo();
    expect(p.said(copy.id)).toMatchObject(ties(p));
    // (a page with the very same compounds and ids)
    const q = page();
    expect(q.compounds).toEqual(p.compounds);
    const [plain] = pasted(q, record);
    expect(plain.text).toBe("of 2 and 3a (2)");
    expect(plain.marks).toBeUndefined();
    // (and the page itself once another drawing is opened in its place)
    p.st().replaceModel({ ...p.st().model });
    expect(pasted(p, record)[0]?.marks).toBeUndefined();
  });

  it("numbered again since they were copied, they read as the compounds do now, in the letters' own look", () => {
    const { p, id } = written();
    p.st().updateCaption(id, { marks: [...p.said(id).marks!.slice(0, 1), { from: 9, to: 10, of: p.compounds[2][0], color: "#ff0000" }, { from: 10, to: 11, of: p.compounds[2][0] }] });
    const record = copied(p);
    p.st().numberCompounds(p.scheme, 9);
    const [copy] = pasted(p, record);
    expect(copy.text).toBe("of 10 and 11a (2)");
    expect(copy.marks).toEqual([
      { from: 3, to: 5, of: p.compounds[1][0] },
      { from: 10, to: 12, of: p.compounds[2][0], color: "#ff0000" },
      { from: 12, to: 13, of: p.compounds[2][0] },
    ]);
  });

  it("the compound gone, deleted or its drawing undone, that number is letters, the other still tied", () => {
    const { p } = written();
    const record = copied(p);
    p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set() });
    p.st().deleteSelection();
    expect(pasted(p, record)[0]).toMatchObject({ text: "of 2 and 3a (2)", marks: [{ from: 3, to: 4, of: p.compounds[1][0] }] });
    // (undone, the compound is another by the same formula: its atom's id is not given again)
    const q = page();
    const atom = q.st().addAtom(0, 40, "C");
    q.st().addCaption("17", 0, 37, undefined, undefined, undefined, undefined, { of: { atom } });
    const id = q.words("as 17");
    q.row(id, "17");
    q.st().selectCaptions([id]);
    const taken = copied(q);
    while (q.st().model.atoms.some((a) => a.id === atom)) q.doc.undo();
    q.st().addCaption("17", 0, 37, undefined, undefined, undefined, undefined, { of: { atom: q.st().addAtom(0, 40, "C") } });
    const [other] = pasted(q, taken);
    expect([other.text, other.marks]).toEqual(["as 17", undefined]);
  });

  it("with one of their compounds, name its copy, and the other compound still", () => {
    const { p, id } = written();
    p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set() });
    p.st().selectCaptions([id], true);
    const copy = pasted(p, copied(p)).find((c) => c.text === "of 2 and 3a (2)")!;
    const [two, three] = copy.marks!.map((m) => m.of!);
    expect(two).toBe(p.compounds[1][0]);
    expect(p.compounds.flat()).not.toContain(three);
    expect(p.st().model.atoms.some((a) => a.id === three)).toBe(true);
  });

  it("cut and pasted on the page, or dragged off as a copy, they stay tied", () => {
    const { p, id } = written();
    const taken = partTaken(p.st())!;
    const record = recordText(taken.part);
    p.st().deleteDrawn(taken.cut ?? taken.part, taken.ids3d, { ...taken, page: p.st() } as never);
    expect(p.st().captions.some((c) => c.id === id)).toBe(false);
    expect(pasted(p, record)[0]).toMatchObject(ties(p));
    p.st().pasteModel(taken.part);
    expect(p.st().captions.filter((c) => c.text === "of 2 and 3a (2)").map((c) => c.marks)).toEqual([ties(p).marks, ties(p).marks]);
  });

  it("a record whose ties do not read is read for its words", () => {
    const { p } = written();
    const record = JSON.parse(copied(p));
    expect(record.numbersLeft.of).toHaveLength(2);
    for (const numbersLeft of [null, 3, { page: 1, of: [] }, { page: p.st().pageKey, of: [null, 4, { caption: 1 }, { ...record.numbersLeft.of[0], from: 4, to: 3 }] }, { page: p.st().pageKey, of: [{ ...record.numbersLeft.of[0], to: 99 }] }]) {
      const [plain] = pasted(p, JSON.stringify({ ...record, numbersLeft }));
      expect([plain.text, plain.marks]).toEqual(["of 2 and 3a (2)", undefined]);
    }
  });
});

describe("a compound and its numbers in words, one of them chosen", () => {
  type P = ReturnType<typeof page>;
  /** What is lit as the page and the view are now, `more` besides: each lit number's words and letters, and the compounds lit, by their places in the row. */
  const lit = (p: P, more: Partial<Chosen> = {}) => {
    const s = p.st();
    const l = numbersLit(s, { atoms: s.sel.atoms, captions: s.selCaptions, hovered: s.hoveredCaption, pointed: s.hoveredNumber, written: s.writtenNumbers, ...more });
    const letters = [...l.letters].flatMap(([id, at]) => at.split(" ").map((r) => r.split("-").map(Number)).map(([a, b]) => `${p.said(id).text}: ${p.said(id).text.slice(0, a).length} ${p.said(id).text.slice(a, b)}`));
    const compounds = p.compounds.flatMap((atoms, i) => (atoms.every((a) => l.atoms.has(a)) ? [i] : atoms.some((a) => l.atoms.has(a)) ? [NaN] : []));
    expect(l.bonds.size).toBe(compounds.length);
    return { letters, compounds };
  };
  /** A title and a footnote tied, a "2" that is not, and a table's cell. */
  const written = () => {
    const p = page();
    const title = p.words("from 2 to 3a, 2 again");
    p.row(title, "2");
    p.row(title, "3a");
    const note = p.words("of 2");
    p.row(note, "2");
    const table = p.words("Entry\tProduct\n2\t2", { grid: { lines: "three" } });
    const c = p.said(table);
    p.st().updateCaption(table, { marks: [{ from: c.text.length - 1, to: c.text.length, of: p.compounds[1][0] }] });
    p.words("2 h, 2 equiv");
    p.st().clearSel();
    const numberOf = (i: number) => p.st().captions.find((x) => x.number && x.of && "atom" in x.of && x.of.atom === p.compounds[i][0])!.id;
    return { p, title, note, table, numberOf };
  };
  const TWOS = ["from 2 to 3a, 2 again: 5 2", "of 2: 3 2", "Entry\tProduct\n2\t2: 16 2"];

  it("nothing is lit with nothing chosen; a compound selected whole, its number selected, or the pointer on it lights its tied numbers, and no other 2", () => {
    const { p, numberOf } = written();
    expect(lit(p)).toEqual({ letters: [], compounds: [] });
    p.st().setSel({ atoms: new Set([p.compounds[1][0]]), bonds: new Set() });
    expect(lit(p)).toEqual({ letters: [], compounds: [] });
    p.st().setSel({ atoms: new Set(p.compounds[1]), bonds: new Set() });
    expect(lit(p)).toEqual({ letters: TWOS, compounds: [] });
    p.st().clearSel();
    p.st().selectCaptions([numberOf(1)]);
    expect(lit(p)).toEqual({ letters: TWOS, compounds: [] });
    p.st().selectCaptions([]);
    p.st().setHoveredCaption(numberOf(1));
    expect(lit(p)).toEqual({ letters: TWOS, compounds: [] });
    p.st().setHoveredCaption(numberOf(0));
    expect(lit(p)).toEqual({ letters: [], compounds: [] });
  });

  it("a tied number lights its compound: the pointer on it, with its own letters; the caret in it; its words selected, each compound they name", () => {
    const { p, title, note } = written();
    p.st().setHoveredCaption(title);
    expect(lit(p)).toEqual({ letters: [], compounds: [] });
    p.st().setHoveredNumber({ caption: title, from: 10, to: 12, of: p.compounds[2][0] });
    expect(lit(p)).toEqual({ letters: ["from 2 to 3a, 2 again: 10 3a"], compounds: [2] });
    // (gone with the pointer, and with the number)
    p.st().numberCompounds(p.scheme, 5);
    expect(p.st().hoveredNumber).not.toBeNull();
    p.st().numberCompounds(p.scheme, 98);
    expect(p.st().hoveredNumber).toBeNull();
    p.doc.undo();
    p.doc.undo();
    p.st().setHoveredCaption(title);
    p.st().setHoveredNumber({ caption: title, from: 10, to: 12, of: p.compounds[2][0] });
    p.st().setHoveredCaption(null);
    expect(p.st().hoveredNumber).toBeNull();
    const ed = new WordsEditor(p.said(title).text, p.said(title).marks);
    const at = (anchor: number, head = anchor) => ((ed.sel = { anchor, head }), ed.numbersAtCaret());
    expect([at(4), at(5), at(6), at(7), at(14), at(0, 11), at(6, 10)]).toEqual([[], [p.compounds[1][0]], [p.compounds[1][0]], [], [], [p.compounds[1][0], p.compounds[2][0]], []]);
    expect(lit(p, { written: at(5) })).toEqual({ letters: [], compounds: [1] });
    p.st().selectCaptions([title]);
    expect(lit(p).compounds).toEqual([1, 2]);
    p.st().selectCaptions([note]);
    expect(lit(p)).toEqual({ letters: [], compounds: [1] });
  });

  it("drawn twice, both drawings are lit, and either lights its numbers; another compound of the same number is not", () => {
    const { p, note, numberOf } = written();
    // (ethanol again, a quarter turned, and ethylamine, each numbered 2)
    const two = (x: number, el: string) => {
      const [a, b] = [p.st().addAtom(x, 40, "C"), p.st().addAtom(x + 0.9, 41.56, el)];
      p.st().addBond(a, b);
      const id = p.st().addCaption("2", x, 36, undefined, undefined, undefined, undefined, { of: { atom: a } });
      return { atoms: [a, b], id };
    };
    const [again, other] = [two(0, "O"), two(20, "N")];
    p.st().clearSel();
    p.st().setHoveredCaption(note);
    p.st().setHoveredNumber({ caption: note, from: 3, to: 4, of: p.compounds[1][0] });
    const s = p.st();
    const l = numbersLit(s, { atoms: new Set(), captions: new Set(), hovered: null, pointed: s.hoveredNumber, written: [] });
    expect([...l.atoms].sort((a, b) => a - b)).toEqual([...p.compounds[1], ...again.atoms].sort((a, b) => a - b));
    p.st().setHoveredCaption(null);
    expect(lit(p, { atoms: new Set(again.atoms) }).letters).toEqual(TWOS);
    expect(lit(p, { atoms: new Set(other.atoms) }).letters).toEqual([]);
    expect(lit(p, { hovered: again.id }).letters).toEqual(TWOS);
    expect(lit(p, { hovered: other.id }).letters).toEqual([]);
    expect(numberOf(1)).not.toBe(again.id);
  });

  it("is the view's: not in the file, nor in a picture written out", () => {
    const { p, title } = written();
    const out = () => [workspaceText(p.st()), drawingSvg(drawnOf(p.st()), {} as never, ACS_1996)];
    const was = out();
    expect(was[1]).toContain("<svg");
    p.st().setHoveredCaption(title);
    p.st().setHoveredNumber({ caption: title, from: 5, to: 6, of: p.compounds[1][0] });
    p.st().setWrittenNumbers([p.compounds[0][0]]);
    p.st().setSel({ atoms: new Set(p.compounds[1]), bonds: new Set() });
    expect(lit(p).letters).toEqual(TWOS);
    expect(out()).toEqual(was);
  });

  it("where its letters are: a number at a point, the nearest of two, none away from them", () => {
    const { p, title } = written();
    const c = p.said(title);
    const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
    const [set, s] = [labelSetOf(opts), wordsSet(c, opts, labelSetOf(opts))];
    const places = placesAbout(c, opts.fontPx, set, { w: s.halfW, h: s.halfH });
    const [box] = letterBoxes(places, "10-12", opts.fontPx);
    expect([box.x0, box.x1]).toEqual([places.at[10].x, places.at[12].x]);
    const at = (x: number, y = box.y) => numberAtPoint(c, places, opts.fontPx, x, y);
    expect(at((box.x0 + box.x1) / 2)).toEqual({ caption: title, from: 10, to: 12, of: p.compounds[2][0] });
    expect(at(places.at[5].x + 0.01)).toMatchObject({ from: 5, to: 6 });
    expect(at((places.at[7].x + places.at[8].x) / 2)).toBeNull();
    expect(at((box.x0 + box.x1) / 2, box.y + opts.fontPx)).toBeNull();
    // (the "2" that is not tied)
    expect(at((places.at[14].x + places.at[15].x) / 2)).toBeNull();
  });
});
