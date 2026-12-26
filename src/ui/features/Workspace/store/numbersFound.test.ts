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
    const lettered = page(["1", "2", "3", "4", "5a", "5a"]);
    lettered.words("from 5a to 1");
    expect(lettered.foundSaid()).toEqual(["1 in from 5a to 1"]);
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

  describe("ranges, and letters read with the number before them", () => {
    /** The page with 1, 2, 4a, 4d, 5 and 6 - no 4b or 4c - and a line of words on it. */
    const ranges = (line: string, names = ["1", "2", "4a", "4d", "5", "6"]) => {
      const p = page(names);
      const id = p.words(line);
      const number = (text: string) => p.st().captions.find((c) => c.number && c.text === text)!.id;
      return { ...p, id, text: () => p.said(id).text, type: (was: string, now: string) => p.st().updateCaption(number(was), { text: now }), number };
    };

    it("4a-d with 4a and 4d drawn: found, tied in one step, and 5a-d after a shift by one; undone, as it was", () => {
      const p = ranges("Synthesis of 4a-d, then 4a,d and 4a\u20134d");
      const depth = p.doc.history().undoDepth;
      expect(p.found().map((m) => p.text().slice(m.from, m.to))).toEqual(["4a", "d", "4a", "d", "4a", "4d"]);
      p.st().tieFound(p.found());
      expect(p.doc.history().undoDepth).toBe(depth + 1);
      expect(p.text()).toBe("Synthesis of 4a-d, then 4a,d and 4a\u20134d");
      // (1, 2, 4a, 4d numbered from 1: one family is 3; from 3, it is 5)
      p.st().numberCompounds(p.scheme(), 3);
      expect(p.text()).toBe("Synthesis of 5a-d, then 5a,d and 5a\u20135d");
      expect(p.marked()).toEqual([]);
      p.doc.undo();
      p.doc.undo();
      expect(p.text()).toBe("Synthesis of 4a-d, then 4a,d and 4a\u20134d");
      expect(p.said(p.id).marks).toBeUndefined();
    });

    it("not tied, left as they are when numbered again, said whole; tied then, read rightly", () => {
      const p = ranges("4a-d, 3 h");
      p.st().numberCompounds(p.scheme(), 3);
      expect(p.text()).toBe("4a-d, 3 h");
      expect(p.marked()).toEqual([["2 numbers in words were left as they were: 4a-d"]]);
      p.st().tieFound(p.found());
      expect(p.text()).toBe("5a-d, 3 h");
      expect(p.marked()).toEqual([]);
      p.st().numberCompounds(p.scheme(), 1);
      expect(p.text()).toBe("3a-d, 3 h");
    });

    it("left, then numbered back, are left no more; said to be words, never read again", () => {
      const p = ranges("4a-d");
      p.st().numberCompounds(p.scheme(), 3);
      p.st().numberCompounds(p.scheme(), 2);
      expect(p.marked()).toEqual([]);
      p.st().numberCompounds(p.scheme(), 3);
      p.st().foundAreWords(schemesLeft(p.now())[0].left);
      expect([p.marked(), p.found()]).toEqual([[], []]);
      p.st().numberCompounds(p.scheme(), 2);
      expect(p.found()).toEqual([]);
    });

    it.each(["4a-d", "4a\u20134d", "4a,d", "4a, d"])("%s, one of its ends no longer of the family: left as it is and said, never written wrongly", (line) => {
      const p = ranges(line);
      p.st().tieFound(p.found());
      p.type("4d", "7");
      expect(p.text()).toBe(line);
      expect(p.marked()).toEqual([[`2 numbers in words were left as they were: ${line}`]]);
      // (nothing to tie it by, until its ends are one family again)
      expect(p.found()).toEqual([]);
      p.st().numberCompounds(p.scheme(), 5);
      expect(p.text()).toBe(line);
      p.type(p.st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === p.compounds[3][0])!.text, `${p.st().captions.find((c) => c.number && c.of && "atom" in c.of && c.of.atom === p.compounds[2][0])!.text.replace(/a$/, "")}d`);
      expect(p.found()).toHaveLength(2);
      p.st().tieFound(p.found());
      expect(p.text()).toBe(line.replace(/4/g, "7"));
      expect(p.marked()).toEqual([]);
    });

    it("its second end before its first by now, or an end a name: left as it is", () => {
      const p = ranges("4a-d");
      p.st().tieFound(p.found());
      p.type("4a", "4e");
      expect([p.text(), p.marked()]).toEqual(["4a-d", [["2 numbers in words were left as they were: 4a-d"]]]);
      const q = ranges("4a-d");
      q.st().tieFound(q.found());
      q.type("4d", "D");
      expect(q.text()).toBe("4a-d");
      expect(q.marked()).toHaveLength(1);
    });

    it("compounds 5-6 follow while they are the same compounds: with one put between, left and said", () => {
      const p = ranges("compounds 5-6");
      p.st().tieFound(p.found());
      p.st().numberCompounds(p.scheme(), 3);
      expect(p.text()).toBe("compounds 6-7");
      p.type("7", "9");
      expect(p.text()).toBe("compounds 6-7");
      expect(p.marked()).toEqual([["2 numbers in words were left as they were: 6-7"]]);
    });

    it("one of its compounds deleted: the whole said to have lost it, not written again by halves; undo ties it again", () => {
      const p = ranges("4a-4d");
      p.st().tieFound(p.found());
      p.st().setSel({ atoms: new Set(p.compounds[3]), bonds: new Set() });
      p.st().deleteSelection();
      expect(p.marked()).toEqual([["1 number in words has lost its compound: 4a-4d"]]);
      p.st().numberCompounds(p.scheme(), 7);
      expect(p.text()).toBe("4a-4d");
      expect(p.found()).toEqual([]);
      p.doc.undo();
      p.doc.undo();
      expect(p.marked()).toEqual([]);
      p.st().numberCompounds(p.scheme(), 3);
      expect(p.text()).toBe("5a-5d");
    });

    it("copied with one of its two compounds, it is words on another page, and stays the first two's on its own", () => {
      const p = ranges("4a-d");
      p.st().tieFound(p.found());
      p.st().setSel({ atoms: new Set(p.compounds[2]), bonds: new Set(p.st().model.bonds.filter((b) => b.a === p.compounds[2][0]).map((b) => b.id)) });
      p.st().selectCaptions([p.id, p.number("4a")], true);
      const copied = recordText(partTaken(p.st())!.part);
      const other = ranges("");
      const had = other.st().captions.length;
      other.st().pasteModel(centredAt(readRecord(copied)!, { x: 0, y: 60 }));
      expect(other.st().captions.slice(had).find((c) => c.text === "4a-d")!.marks).toBeUndefined();
      p.st().pasteModel(centredAt(readRecord(copied)!, { x: 0, y: 60 }));
      const copy = p.st().captions.filter((c) => c.text === "4a-d").slice(-1)[0];
      expect(copy.id).not.toBe(p.id);
      expect(copy.marks!.flatMap((m) => m.of ?? [])).toEqual([p.compounds[2][0], p.compounds[3][0]]);
    });

    it("copied with both, it names the copies; copied alone and pasted once its ends are no longer one family, it is words", () => {
      const p = ranges("4a-d");
      p.st().tieFound(p.found());
      const both = [...p.compounds[2], ...p.compounds[3]];
      p.st().setSel({ atoms: new Set(both), bonds: new Set(p.st().model.bonds.filter((b) => both.includes(b.a)).map((b) => b.id)) });
      p.st().selectCaptions([p.id, p.number("4a"), p.number("4d")], true);
      p.st().pasteModel(centredAt(readRecord(recordText(partTaken(p.st())!.part))!, { x: 0, y: 60 }));
      const copies = p.st().captions.filter((c) => c.text === "4a-d")[1].marks!.flatMap((m) => m.of ?? []);
      expect(copies).toHaveLength(2);
      expect(copies.some((id) => both.includes(id))).toBe(false);
      p.st().clearSel();
      p.st().selectCaptions([p.id]);
      const alone = recordText(partTaken(p.st())!.part);
      p.type("4d", "8d");
      p.st().pasteModel(centredAt(readRecord(alone)!, { x: 0, y: 90 }));
      const last = p.st().captions.filter((c) => c.text === "4a-d")[2];
      expect(last.marks).toBeUndefined();
    });

    it("each end still reading as it did, but of another family: said; one end alone numbered anew: both kept, said whole", () => {
      const p = ranges("4a-d");
      p.st().tieFound(p.found());
      p.type("4d", "8d");
      expect(p.text()).toBe("4a-d");
      expect(p.marked()).toEqual([["2 numbers in words were left as they were: 4a-d"]]);
      const q = ranges("compounds 3-5", ["1", "2", "3", "5", "6", "7"]);
      q.st().numberCompounds(q.scheme(), 1);
      expect(q.text()).toBe("compounds 3-5");
      expect(q.marked()).toEqual([["2 numbers in words were left as they were: 3-5"]]);
    });

    it("saved and opened: tied, or left, as it was", () => {
      const p = ranges("4a-d");
      p.st().tieFound(p.found());
      const marks = () => readWorkspace(workspaceText(p.st()))!.drawn.captions!.find((c) => c.text === "4a-d")!.marks;
      expect(marks()).toEqual(p.said(p.id).marks);
      p.type("4d", "7");
      expect(marks()).toEqual(p.said(p.id).marks);
      expect(lettersLeft(readWorkspace(workspaceText(p.st()))!.drawn.captions).map((l) => l.letters)).toEqual(["4a-d"]);
    });

    it("lit by both its ends while offered", () => {
      const p = ranges("4a-d");
      expect(numbersLit(p.st(), { atoms: new Set(), captions: new Set(), hovered: null, pointed: null, written: [], offered: p.found() }).letters.get(p.id)).toBe("0-2 3-4");
    });
  });

  describe("what a PDF numbers", () => {
    const [PDF, OTHER] = ["a".repeat(64), "b".repeat(64)];
    const from = (sha256: string) => ({ sha256, from: { page: 0, at: 0 }, to: { page: 0, at: 9 } });
    /** A page whose third and fourth compounds were put down from a PDF that numbers them `labels`. */
    const put = (labels: [string, string] = ["12a", "12c"], names = ["1", "2", "", "", "5", "6"]) => {
      const p = page(names);
      const st = p.st;
      // (put down as a structure dragged out of a figure is, each where the third and the fourth stood)
      const numbers = [2, 3].map((i, k) => {
        const was = st().model.atoms.filter((a) => p.compounds[i].includes(a.id));
        st().clearSel();
        st().setSel({ atoms: new Set(p.compounds[i]), bonds: new Set() });
        st().deleteSelection();
        const depth = p.doc.history().undoDepth;
        st().putRead({ atoms: was.map((a, n) => ({ ...a, id: n + 1 })), bonds: [{ id: 9, a: 1, b: 2, order: 1 }] } as never, { numbers: [{ sha256: PDF, label: labels[k], at: 0 }] });
        expect(p.doc.history().undoDepth).toBe(depth + 1);
        return st().captions[st().captions.length - 1];
      });
      const wordsOf = (text: string, sha256 = PDF) => st().addCaption(text, 0, 25, undefined, from(sha256));
      return { ...p, numbers, wordsOf };
    };

    it("a structure put down has its PDF's number as its own, under it and bold, in the same step", () => {
      const p = put();
      expect(p.numbers.map((c) => [c.text, c.number, c.paper])).toEqual([["12a", true, { sha256: PDF, label: "12a" }], ["12c", true, { sha256: PDF, label: "12c" }]]);
      const owner = (p.numbers[0].of as { atom: number }).atom;
      const at = p.st().model.atoms.find((a) => a.id === owner)!;
      expect(p.numbers[0].y).toBeLessThan(at.y);
      expect(p.numbers[0].marks).toEqual([{ from: 0, to: 3, bold: true }]);
      // (a name is no number: nothing comes)
      const had = p.st().captions.length;
      p.st().putRead({ atoms: [{ id: 1, x: 0, y: 50, r: 0.9, el: "C" }], bonds: [] } as never, { numbers: [{ sha256: PDF, label: "S3", at: 0 }] });
      expect(p.st().captions).toHaveLength(had);
    });

    it("words from that PDF name its compounds by its numbers, also once they are numbered anew; tied, they read as they do here", () => {
      const p = put();
      p.st().numberCompounds(p.scheme(), 1);
      expect(p.st().captions.filter((c) => c.paper).map((c) => c.text)).toEqual(["3a", "3c"]);
      const id = p.wordsOf("12a-c and 12c, then 3a, 5 and 1");
      expect(p.found().map((m) => p.said(id).text.slice(m.from, m.to))).toEqual(["12a", "c", "12c"]);
      p.st().tieFound(p.found());
      expect(p.said(id).text).toBe("3a-c and 3c, then 3a, 5 and 1");
      p.st().numberCompounds(p.scheme(), 2);
      expect(p.said(id).text).toBe("4a-c and 4c, then 3a, 5 and 1");
    });

    it("words from another PDF, and typed ones, never by that PDF's numbers; nor its words by this page's", () => {
      const p = put();
      p.st().numberCompounds(p.scheme(), 1);
      p.wordsOf("12a, 12c and 1", OTHER);
      p.words("12a and 12c");
      p.wordsOf("1, 2 and 3a");
      expect(p.found()).toEqual([]);
    });

    it("not tied, they are left as they are and said, and tied rightly then", () => {
      const p = put();
      const id = p.wordsOf("the amine 12a");
      expect(p.said(id).text).toBe("the amine 12a");
      p.st().numberCompounds(p.scheme(), 1);
      expect(p.said(id).text).toBe("the amine 12a");
      expect(p.marked()).toEqual([["1 number in words was left as it was: 12a"]]);
      p.st().tieFound(p.found());
      expect(p.said(id).text).toBe("the amine 3a");
    });

    it("a range of a PDF's words whose ends are no longer one family here is not offered; a number two of its compounds have, neither", () => {
      const p = put();
      p.st().updateCaption(p.numbers[1].id, { text: "9" });
      p.wordsOf("12a-c");
      expect(p.found()).toEqual([]);
      const q = put(["12a", "12a"]);
      q.wordsOf("the amine 12a");
      expect(q.found()).toEqual([]);
    });

    it("copied, saved and opened, the PDF's number goes with the structure; typed over, it stays; undone, gone with it", () => {
      const p = put();
      p.st().updateCaption(p.numbers[0].id, { text: "7" });
      const again = readWorkspace(workspaceText(p.st()))!.drawn.captions!;
      expect(again.filter((c) => c.paper).map((c) => [c.text, c.paper!.label])).toEqual([["7", "12a"], ["12c", "12c"]]);
      p.st().selectAll();
      p.st().pasteModel(centredAt(readRecord(recordText(partTaken(p.st())!.part))!, { x: 0, y: 60 }));
      expect(p.st().captions.filter((c) => c.paper)).toHaveLength(4);
      const q = page();
      const had = q.st().captions.length;
      q.st().putRead({ atoms: [{ id: 1, x: 0, y: 50, r: 0.9, el: "C" }], bonds: [] } as never, { numbers: [{ sha256: PDF, label: "8", at: 0 }] });
      expect(q.st().captions).toHaveLength(had + 1);
      q.doc.undo();
      expect(q.st().captions).toHaveLength(had);
    });
  });
});
