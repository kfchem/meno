import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { leftSaid, lettersLeft, numbersFound, schemeCorner, schemesLeft } from "../utils/numbersFound";
import { numbersLit } from "../utils/numbersLit";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { WordsEditor } from "../utils/wordsEditor";
import { numberRow } from "../utils/mentions";
import { readWorkspace, workspaceText } from "../utils/workspace";

/** Six compounds in a row, each of two atoms, an arrow between each and the next; the first `drawn` numbered as `names`. */
function page(names = ["1", "2", "3", "4", "5a", "5b"]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const els = ["C", "O", "N", "S", "F", "Cl"];
  const atoms = els.flatMap((el, i) => [{ x: 11 * i, y: 0, r: 0.9, el: "C" }, { x: 11 * i + 1.56, y: 0.9, r: 0.9, el }]).map((a, i) => ({ id: i + 1, ...a }));
  const bonds = els.map((_, i) => ({ id: 100 + i, a: 2 * i + 1, b: 2 * i + 2, order: 1 }));
  st().putRead({ atoms, bonds } as never, { arrows: [0, 1, 2, 3, 4].map((i) => ({ x: 11 * i + 6.3, y: 0.45, angle: 0, length: 4 })), pluses: [], captions: [] });
  st().clearSel();
  const ids = st().model.atoms.map((a) => a.id);
  const compounds = els.map((_, i) => ids.slice(2 * i, 2 * i + 2));
  names.forEach((text, i) => text && st().addCaption(text, 11 * i, -3, undefined, undefined, undefined, undefined, { of: { atom: compounds[i][0] } }));
  const words = (text: string, more?: object) => st().addCaption(text, 0, 20, undefined, undefined, undefined, undefined, more as never);
  const said = (id: number) => st().captions.find((c) => c.id === id)!;
  const now = () => ({ ...st(), style: st().docStyle });
  const scheme = () => st().arrows.map((a) => a.id);
  const found = () => numbersFound(now(), scheme());
  const foundSaid = () => found().map((m) => `${said(m.caption).text.slice(m.from, m.to)} in ${said(m.caption).text.split("\n")[0]}`);
  const marked = () => schemesLeft(now()).map((s) => leftSaid(s.left));
  return { doc, st, compounds, words, said, now, scheme, found, foundSaid, marked };
}

const TABLE = "Entry\tProduct\tTime (h)\n1\t4a\t2\n2\t4b\t3\n3\t4c\t4\n4\t4d\t5";
/** The page of a scheme with a title, a footnote, a table and conditions. */
function whole(names?: string[]) {
  const p = page(names);
  const title = p.words("from 1 to the alcohols 5a and 5b");
  const four = p.words("4");
  const table = p.words(TABLE, { grid: {} });
  const foot = p.words("the aryl of 3");
  const plain = [p.words("1.2 equiv, 2 h, 3 steps"), p.words("72-90%"), p.words("Table 3, entry 2")];
  return { ...p, title, four, table, foot, plain };
}

describe("numbers in words that could name a scheme's compounds", () => {
  it("are exactly those of the title, the arrow's end, the table's compounds and the footnote", () => {
    const p = whole();
    expect(p.foundSaid()).toEqual(["1 in from 1 to the alcohols 5a and 5b", "5a in from 1 to the alcohols 5a and 5b", "5b in from 1 to the alcohols 5a and 5b", "4 in 4", ...Array(4).fill("4 in Entry\tProduct\tTime (h)"), "3 in the aryl of 3"]);
  });

  it("tied, follow the scheme, in one step to tie and one to number; nothing else is touched", () => {
    const p = whole();
    const depth = p.doc.history().undoDepth;
    p.st().tieFound(p.found());
    expect(p.doc.history().undoDepth).toBe(depth + 1);
    expect(p.said(p.title).text).toBe("from 1 to the alcohols 5a and 5b");
    expect(p.found()).toEqual([]);
    p.st().numberCompounds(p.scheme(), 2);
    expect([p.title, p.four, p.foot].map((id) => p.said(id).text)).toEqual(["from 2 to the alcohols 6a and 6b", "5", "the aryl of 4"]);
    expect(p.said(p.table).text).toBe("Entry\tProduct\tTime (h)\n1\t5a\t2\n2\t5b\t3\n3\t5c\t4\n4\t5d\t5");
    expect(p.plain.map((id) => p.said(id).text)).toEqual(["1.2 equiv, 2 h, 3 steps", "72-90%", "Table 3, entry 2"]);
    expect(p.marked()).toEqual([]);
    p.doc.undo();
    p.doc.undo();
    expect(p.doc.history().undoDepth).toBe(depth);
    expect(p.said(p.title).marks).toBeUndefined();
  });

  it("not tied, are left as they are and said in the scheme's mark; tied afterwards, read rightly", () => {
    const p = whole();
    expect(p.marked()).toEqual([]);
    p.st().numberCompounds(p.scheme(), 2);
    expect(p.said(p.title).text).toBe("from 1 to the alcohols 5a and 5b");
    expect(p.said(p.foot).text).toBe("the aryl of 3");
    expect(p.marked()).toEqual([["9 numbers in words were left as they were: 1, 3, 4, 5a, 5b"]]);
    // (the 3 of the footnote is what is 4 now, not what is 3 now)
    p.st().tieFound(p.found());
    expect([p.title, p.four, p.foot].map((id) => p.said(id).text)).toEqual(["from 2 to the alcohols 6a and 6b", "5", "the aryl of 4"]);
    expect(p.said(p.table).text).toContain("5a\t2\n2\t5b");
    expect(p.marked()).toEqual([]);
    p.st().numberCompounds(p.scheme(), 1);
    expect(p.said(p.foot).text).toBe("the aryl of 3");
  });

  it("numbered back, or undone, are left no more", () => {
    const p = whole();
    p.st().numberCompounds(p.scheme(), 2);
    p.st().numberCompounds(p.scheme(), 1);
    expect(p.marked()).toEqual([]);
    p.st().numberCompounds(p.scheme(), 7);
    expect(p.marked()).toHaveLength(1);
    p.doc.undo();
    expect(p.marked()).toEqual([]);
  });

  it("said to be words, are not read again, nor marked; let go by hand, neither", () => {
    const p = page();
    const id = p.words("the aryl of 3");
    p.st().numberCompounds(p.scheme(), 2);
    p.st().foundAreWords(schemesLeft(p.now())[0].left);
    expect(p.marked()).toEqual([]);
    expect(p.found()).toEqual([]);
    p.st().numberCompounds(p.scheme(), 1);
    expect([p.found(), p.marked()]).toEqual([[], []]);
    expect(p.said(id).text).toBe("the aryl of 3");
    p.doc.undo();
    p.doc.undo();
    expect(p.marked()).toHaveLength(1);
  });

  it("a tied number let go by its row is words from then on", () => {
    const p = page();
    const id = p.words("the aryl of 3");
    p.st().tieFound(p.found());
    const ed = new WordsEditor(p.said(id).text, p.said(id).marks);
    ed.sel = { anchor: 12, head: 13 };
    const row = numberRow(p.st(), ed);
    if (row && "run" in row) row.run();
    p.st().updateCaption(id, { text: ed.text, marks: ed.marks() });
    expect(row?.name).toBe("Not a compound number");
    expect(p.found()).toEqual([]);
  });

  it("left, and copied with its compound, whose own number is gone, names the copy", () => {
    const p = page();
    const id = p.words("the aryl of 3");
    p.st().numberCompounds(p.scheme(), 2);
    p.st().removeCaption(p.st().captions.find((c) => c.number && c.text === "4")!.id);
    p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set(p.st().model.bonds.filter((b) => b.a === p.compounds[2][0]).map((b) => b.id)) });
    p.st().selectCaptions([id], true);
    p.st().pasteModel(centredAt(readRecord(recordText(partTaken(p.st())!.part))!, { x: 0, y: 60 }));
    const [was, copy] = lettersLeft(p.st().captions).map((l) => l.maybe);
    expect(was).toBe(p.compounds[2][0]);
    expect(copy).toBe(p.st().model.atoms[12].id);
  });

  it("their compound deleted, tied ones are plain words, said to have lost it until written over; undo ties them again", () => {
    const p = whole();
    p.st().tieFound(p.found());
    p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set() });
    p.st().deleteSelection();
    expect(p.said(p.foot).text).toBe("the aryl of 3");
    expect(p.marked()).toEqual([["1 number in words has lost its compound: 3"]]);
    expect(p.found().some((m) => m.caption === p.foot)).toBe(false);
    p.doc.undo();
    expect(p.marked()).toEqual([]);
    p.doc.redo();
    p.st().updateCaption(p.foot, { text: "the aryl", marks: [] });
    expect(p.marked()).toEqual([]);
  });

  it("a number two compounds have names neither; a name, no compound's, or its own number under a structure, is none", () => {
    const p = page(["1", "2", "2", "A", "5a", "5b"]);
    p.words("from 2 and A to 1 and 7");
    expect(p.foundSaid()).toEqual(["1 in from 2 and A to 1 and 7"]);
  });

  it("an older file opens with nothing tied or marked; what was left is saved and read back; copied, it names the copy or nothing", () => {
    const p = whole();
    const reopened = (text: string) => readWorkspace(text)!.drawn;
    const saved = workspaceText(p.st());
    expect(saved).not.toContain("maybe");
    const old = reopened(saved);
    expect(old.captions!.some((c) => c.marks?.some((m) => m.of != null || m.maybe != null))).toBe(false);
    expect(schemesLeft({ ...p.now(), captions: old.captions as never })).toEqual([]);
    p.st().numberCompounds(p.scheme(), 2);
    const again = reopened(workspaceText(p.st()));
    expect(lettersLeft(again.captions)).toHaveLength(9);
    expect(lettersLeft(again.captions)).toEqual(lettersLeft(p.st().captions));
    // (the footnote alone, on another page, is words)
    p.st().selectCaptions([p.foot]);
    const other = page();
    other.st().pasteModel(centredAt(readRecord(recordText(partTaken(p.st())!.part))!, { x: 0, y: 60 }));
    expect(other.st().captions).toHaveLength(7);
    expect(lettersLeft(other.st().captions)).toEqual([]);
    // (all of it copied: what was left names the copies)
    p.st().selectAll();
    p.st().pasteModel(centredAt(readRecord(recordText(partTaken(p.st())!.part))!, { x: 0, y: 60 }));
    const its = lettersLeft(p.st().captions).map((l) => l.maybe);
    expect(its).toHaveLength(18);
    expect(new Set(its).size).toBe(10);
  });

  it("offered, are lit with their compounds while the line that offers them is pointed at", () => {
    const p = whole();
    const s = p.st();
    const lit = numbersLit(s, { atoms: new Set(), captions: new Set(), hovered: null, pointed: null, written: [], offered: p.found() });
    expect(lit.letters.get(p.title)).toBe("5-6 23-25 30-32");
    expect(lit.atoms.size).toBe(10);
    expect(numbersLit(s, { atoms: new Set(), captions: new Set(), hovered: null, pointed: null, written: [], offered: [] }).letters.size).toBe(0);
  });

  it("the mark stands at the top right of the scheme, not of the words about it", () => {
    const p = whole();
    p.st().numberCompounds(p.scheme(), 2);
    const at = schemeCorner(p.now(), schemesLeft(p.now())[0]);
    expect(at.x).toBeGreaterThan(56.5);
    expect(at.x).toBeLessThan(60);
    expect(at.y).toBeGreaterThan(0.9);
    expect(at.y).toBeLessThan(4);
  });
});
