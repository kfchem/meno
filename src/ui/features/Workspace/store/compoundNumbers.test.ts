import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { centredAt, partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawnOf } from "../fileActions";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { compoundNumbers, notNumberedSaid, numberedFrom, schemeArrows } from "../utils/compoundNumbers";
import { enterGives } from "../utils/menuKeys";
import { namedDrawn } from "../utils/quickAddSmiles";
import { compoundNumberTyped } from "../../../../lib/chem/reactionScheme";
import { tableNow } from "../utils/tableMenu";
import { drawnStructureBox } from "../utils/tiedCaptions";
import { wordsSet } from "../../../../lib/chem/captions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";

const FONT = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)).fontPx;

function editor() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, st: () => store.getState() };
}

const C = (x: number, y: number) => ({ x, y, r: 0.9, el: "C" });
const O = (x: number, y: number) => ({ x, y, r: 0.9, el: "O" });
const N = (x: number, y: number) => ({ x, y, r: 0.9, el: "N" });

// (a two-step scheme - ethanol to acetaldehyde to acetic acid - and, a row below, a step from ethanol to ethylamine)
function scheme() {
  const e = editor();
  const atoms = [
    C(0, 0), C(1.56, 0.9), O(3.12, 0),
    C(11, 0), C(12.56, 0.9), O(14.12, 0),
    C(22, 0), C(23.56, 0.9), O(25.12, 0), O(23.56, 2.7),
    C(0, -10), C(1.56, -9.1), O(3.12, -10),
    C(11, -10), C(12.56, -9.1), N(14.12, -10),
  ].map((a, i) => ({ id: i + 1, ...a }));
  const bond = (a: number, b: number, order = 1) => ({ a, b, order });
  const bonds = [
    bond(1, 2), bond(2, 3),
    bond(4, 5), bond(5, 6, 2),
    bond(7, 8), bond(8, 9, 2), bond(8, 10),
    bond(11, 12), bond(12, 13),
    bond(14, 15), bond(15, 16),
  ].map((b, i) => ({ id: 100 + i, ...b }));
  const arrow = (x: number, y: number) => ({ x, y, angle: 0, length: 4 });
  e.st().putRead({ atoms, bonds } as never, { arrows: [arrow(7, 0.45), arrow(18, 0.45), arrow(7, -9.55)], pluses: [], captions: [] });
  const ids = e.st().model.atoms.map((a) => a.id);
  const [A, B, Cc, A2, D] = [ids.slice(0, 3), ids.slice(3, 6), ids.slice(6, 10), ids.slice(10, 13), ids.slice(13, 16)];
  const [a1, a2, a3] = e.st().arrows.map((a) => a.id);
  e.st().clearSel();
  return { ...e, A, B, C: Cc, A2, D, a1, a2, a3 };
}

type St = ReturnType<ReturnType<typeof editor>["st"]>;
const numberOf = (st: () => St, ids: number[]) => st().captions.find((c) => c.number && c.of && "atom" in c.of && ids.includes(c.of.atom));

describe("a scheme's compounds numbered", () => {
  // (a table close below the second structure, its uppermost line and its head's words where the number would stand)
  it("stand clear of a table, at the nearest place that is", () => {
    const free = scheme();
    free.st().numberCompounds([free.a1, free.a2]);
    const at = (e: ReturnType<typeof scheme>, ids: number[]) => (({ x, y }) => ({ x, y }))(numberOf(e.st, ids)!);
    const s = scheme();
    const would = at(free, s.B);
    const id = s.st().addCaption("Entry\tYield\n1\t88", would.x + 2, would.y - 2.2, undefined, undefined, undefined, undefined, { grid: {} });
    const { c, laid } = tableNow({ getState: s.st } as never, id)!;
    const t = laid(c);
    s.st().numberCompounds([s.a1, s.a2]);
    expect([at(s, s.A), at(s, s.C)]).toEqual([at(free, s.A), at(free, s.C)]);
    const n = at(s, s.B);
    const { halfW, halfH } = wordsSet(numberOf(s.st, s.B)!, editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)));
    const meets = (p: { x: number; y: number }, b: { x0: number; x1: number; y0: number; y1: number }) => p.x - halfW < b.x1 && p.x + halfW > b.x0 && p.y - halfH < b.y1 && p.y + halfH > b.y0;
    const table = { x0: c.x - t.w / 2, x1: c.x + t.w / 2, y0: c.y - t.h / 2, y1: c.y + t.h / 2 };
    expect(meets(would, table)).toBe(true);
    // (off the table, off the structure it is of, and by it: no more than three of its letters from where it would stand)
    expect([meets(n, table), meets(n, drawnStructureBox(s.st().model, new Set(s.B))!)]).toEqual([false, false]);
    expect(Math.hypot(n.x - would.x, n.y - would.y)).toBeLessThan(3 * FONT);
    // (and once there, it stays: numbered again, nothing changes)
    const before = s.st().captions;
    s.st().numberCompounds([s.a1, s.a2]);
    expect(s.st().captions).toEqual(before);
    // (a structure in a cell of one has its number in that cell, off its lines)
    const inside = scheme();
    const cell = inside.st().addCaption("\t\n\t", would.x, would.y, undefined, undefined, undefined, undefined, { grid: { widths: [30, 30], lines: "all" } });
    const g = tableNow({ getState: inside.st } as never, cell)!;
    const grid = g.laid(g.c);
    // (the line down its middle where the number would stand, the table's top well over the structure)
    inside.st().updateCaption(cell, { y: would.y + grid.h / 2 - 1 });
    inside.st().numberCompounds([inside.a1, inside.a2]);
    const inCell = at(inside, inside.B);
    expect(Math.abs(inCell.x - would.x)).toBeGreaterThan(halfW);
    expect(inCell.y - halfH).toBeGreaterThan(would.y - 1);
    expect(Math.hypot(inCell.x - would.x, inCell.y - would.y)).toBeLessThan(2 * FONT);
  }, 20_000);
  it("are those of the scheme of the arrow asked on: the steps joined by a compound they share, or the arrows selected", () => {
    const { st, a1, a2, a3 } = scheme();
    expect(schemeArrows(st(), a1, new Set())).toEqual([a1, a2]);
    expect(schemeArrows(st(), a3, new Set())).toEqual([a3]);
    expect(schemeArrows(st(), a1, new Set([a1, a3]))).toEqual([a1, a3]);
  });

  it("are none by an arrow with no compound at either end, nor by resonance forms' two-headed arrow", () => {
    const { st } = scheme();
    const lone = st().addArrow(100, 100);
    expect(schemeArrows(st(), lone, new Set())).toEqual([]);
    const page = { ...st(), arrows: st().arrows.map((a) => ({ ...a, heads: 2 as const })) };
    expect(schemeArrows(page, page.arrows[0].id, new Set())).toEqual([]);
  });

  it("are 1, 2, 3 in reading order, bold, centred under each a line below it, belonging to it, in one step", () => {
    const { doc, st, A, B, C: Cc, a1, a2 } = scheme();
    const depth = doc.history().undoDepth;
    st().numberCompounds([a1, a2]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(doc.history().undoLabel).toBe("number compounds");
    for (const [ids, text] of [[A, "1"], [B, "2"], [Cc, "3"]] as const) {
      const words = numberOf(st, [...ids])!;
      const box = drawnStructureBox(st().model, new Set(ids), doc.getState().style)!;
      expect(words).toMatchObject({ text, number: true, marks: [{ from: 0, to: 1, bold: true }] });
      expect(words.x).toBeCloseTo((box.x0 + box.x1) / 2, 9);
      expect(words.y).toBeCloseTo(box.y0 - FONT, 9);
    }
    // (asked again with every number right: nothing, no step)
    st().numberCompounds([a1, a2]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(st().captions).toEqual([]);
  });

  it("go on to a compound that stands five to eight bonds past an arrow's point, in its line: a row put down by hand, not lined up yet", () => {
    // (the second arrow's point `off` bonds before the third compound)
    const row = (off: number) => {
      const s = scheme();
      const third = Math.min(...s.st().model.atoms.filter((a) => s.C.includes(a.id)).map((a) => a.x));
      const second = s.st().arrows.find((a) => a.id === s.a2)!;
      const by = off * NOMINAL_BOND_LENGTH - (third - (second.x + second.length / 2));
      s.doc.edit("move atoms", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (s.C.includes(a.id) ? { ...a, x: a.x + by } : a)) } }));
      return [s.a1, s.a2].every((id) => {
        const of = schemeArrows(s.st(), id, new Set());
        return compoundNumbers(s.st(), of).some((c) => c.ids.includes(s.C[0]) && c.text === "3");
      });
    };
    expect([2, 4.9, 5.1, 6, 7.9, 8.1, 12].map((off) => [off, row(off)])).toEqual([[2, true], [4.9, true], [5.1, true], [6, true], [7.9, true], [8.1, false], [12, false]]);
  });

  it("asked again, are written anew where they stand; a compound drawn twice has one number", () => {
    const { doc, st, A, A2, D, a1, a2, a3 } = scheme();
    st().numberCompounds([a3]);
    const was = numberOf(st, D)!;
    expect([numberOf(st, A2)!.text, was.text]).toEqual(["1", "2"]);
    st().numberCompounds([a1, a2, a3]);
    expect([numberOf(st, A)!.text, numberOf(st, A2)!.text]).toEqual(["1", "1"]);
    expect(numberOf(st, D)).toMatchObject({ id: was.id, x: was.x, y: was.y, text: "4", marks: [{ from: 0, to: 1, bold: true }] });
    expect(st().captions.filter((c) => c.number)).toHaveLength(5);
    doc.undo();
    expect(numberOf(st, D)!.text).toBe("2");
    expect(compoundNumbers(st(), [a1, a2, a3]).map((c) => c.number)).toEqual([1, 1, 2, 3, 4]);
  });

  it("are given to a metal's complex with several pi ligands too, one number to the one drawn twice", () => {
    const { st } = editor();
    const complex = namedDrawn("Ni(cod)2");
    const xs = complex.atoms.map((a) => a.x);
    const [left, wide] = [Math.min(...xs), Math.max(...xs) - Math.min(...xs)];
    // (the complex, an arrow, and the complex again, its atoms in the other order)
    const at = (first: number, x: number, order: <T>(xs: readonly T[]) => T[]) => ({
      atoms: order(complex.atoms).map((a) => ({ ...a, id: a.id + first, x: a.x - left + x })),
      bonds: complex.bonds.map((b) => ({ ...b, id: b.id + first, a: b.a + first, b: b.b + first, ...(b.endpoints ? { endpoints: b.endpoints.map((e) => e + first) } : {}) })),
    });
    const [one, two] = [at(0, 0, (ys) => [...ys]), at(1000, wide + 12, (ys) => [...ys].reverse())];
    const mid = (Math.max(...complex.atoms.map((a) => a.y)) + Math.min(...complex.atoms.map((a) => a.y))) / 2;
    st().putRead({ atoms: [...one.atoms, ...two.atoms], bonds: [...one.bonds, ...two.bonds] } as never, { arrows: [{ x: wide + 6, y: mid, angle: 0, length: 6 }] as never, pluses: [], captions: [] });
    st().numberCompounds(st().arrows.map((a) => a.id));
    expect(st().captions.map((w) => w.text)).toEqual(["1", "1"]);
  });

  it("go under words typed under a structure, and leave those as they are", () => {
    const { doc, st, C: Cc, a1, a2 } = scheme();
    const box = drawnStructureBox(st().model, new Set(Cc), doc.getState().style)!;
    const typed = st().addCaption("crude", (box.x0 + box.x1) / 2, box.y0 - FONT, undefined, undefined, undefined, undefined, { of: { atom: Cc[0] } });
    const before = st().captions.find((c) => c.id === typed)!;
    st().numberCompounds([a1, a2]);
    expect(st().captions.find((c) => c.id === typed)).toEqual(before);
    expect(numberOf(st, Cc)!.y).toBeLessThan(before.y);
  });

  it("go with their structures: moved, an atom deleted, copied and pasted, saved and read back", () => {
    const { st, B, C: Cc, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const three = numberOf(st, Cc)!;
    st().moveAtoms(st().model.atoms.filter((a) => Cc.includes(a.id)).map((a) => ({ id: a.id, x: a.x + 5, y: a.y })), "drag");
    expect(numberOf(st, Cc)).toMatchObject({ id: three.id, x: three.x + 5, y: three.y, text: "3" });
    // (its atom deleted, it belongs to another of the structure's, still its number)
    st().deleteAtom(Cc[0]);
    expect(numberOf(st, Cc.slice(1))).toMatchObject({ id: three.id, text: "3", number: true });
    // (copied with its structure and pasted: the copy's number)
    const part = partToCopy(drawnOf(st()), { atoms: new Set(), bonds: new Set() }, B[1])!;
    expect(part.captions).toEqual([expect.objectContaining({ text: "2", number: true })]);
    const before = new Set(st().model.atoms.map((a) => a.id));
    st().pasteModel(centredAt(readRecord(recordText(part))!, { x: 40, y: 0 }));
    const pasted = st().model.atoms.filter((a) => !before.has(a.id)).map((a) => a.id);
    expect(numberOf(st, pasted)).toMatchObject({ text: "2", number: true });
    // (saved and read back)
    const back = readWorkspace(workspaceText(st()))!;
    expect(back.drawn.captions?.filter((c) => c.number).map((c) => c.text).sort()).toEqual(["1", "2", "2", "3"]);
  });

  it("freed from its structure, is ordinary words, no longer its number", () => {
    const { doc, st, B, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const two = numberOf(st, B)!;
    st().freeCaption(two.id);
    expect(st().captions.find((c) => c.id === two.id)).not.toHaveProperty("number");
    expect(st().captions.find((c) => c.id === two.id)?.of).toBeUndefined();
    doc.undo();
    expect(numberOf(st, B)?.id).toBe(two.id);
  });

  it("stay when an arrow is deleted alone", () => {
    const { st, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    const before = st().captions;
    st().selectArrows([a2]);
    st().deleteSelection();
    expect(st().arrows.map((a) => a.id)).not.toContain(a2);
    expect(st().arrows).toHaveLength(2);
    expect(st().captions).toEqual(before);
  });
});

describe("a scheme's compounds numbered from a number chosen", () => {
  const texts = (st: () => St, ...compounds: number[][]) => compounds.map((ids) => numberOf(st, ids)?.text);

  it("from 5 are 5, 6, 7 in reading order, in one step, each where 1, 2, 3 would be", () => {
    const { doc, st, A, B, C: Cc, a1, a2 } = scheme();
    const depth = doc.history().undoDepth;
    st().numberCompounds([a1, a2], 5);
    expect(texts(st, A, B, Cc)).toEqual(["5", "6", "7"]);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(doc.history().undoLabel).toBe("number compounds");
    const box = drawnStructureBox(st().model, new Set(B), doc.getState().style)!;
    expect(numberOf(st, B)).toMatchObject({ number: true, marks: [{ from: 0, to: 1, bold: true }] });
    expect(numberOf(st, B)!.x).toBeCloseTo((box.x0 + box.x1) / 2, 9);
    expect(numberOf(st, B)!.y).toBeCloseTo(box.y0 - FONT, 9);
    doc.undo();
    expect(st().captions).toEqual([]);
  });

  it("from 5, give a compound drawn twice one number: the ethanol of either row 5, the ethylamine 8", () => {
    const { st, A, A2, B, C: Cc, D, a1, a2, a3 } = scheme();
    st().numberCompounds([a1, a2, a3], 5);
    expect(texts(st, A, A2, B, Cc, D)).toEqual(["5", "5", "6", "7", "8"]);
    expect(compoundNumbers(st(), [a1, a2, a3], 5).map((c) => c.number)).toEqual([5, 5, 6, 7, 8]);
  });

  it("start, asked again, where its numbers start now: 1 with none, 5 after 5, 6, 7 - and 5 still with a compound added before them", () => {
    const { st, a1, a2, a3 } = scheme();
    expect(numberedFrom(st(), [a1, a2])).toBe(1);
    st().numberCompounds([a1, a2], 5);
    expect(numberedFrom(st(), [a1, a2])).toBe(5);
    // (the row below - numbered with them - has no number yet: still 5)
    expect(numberedFrom(st(), [a1, a2, a3])).toBe(5);
    // (another scheme's numbers are not its own: the row below alone has none)
    expect(numberedFrom(st(), [a3])).toBe(1);
    // (the second step numbered alone from 5, then the first with it: the ethanol before them comes first, and the scheme still starts at 5)
    const again = scheme();
    again.st().numberCompounds([again.a2], 5);
    expect(texts(again.st, again.B, again.C)).toEqual(["5", "6"]);
    const from = numberedFrom(again.st(), [again.a1, again.a2]);
    expect(from).toBe(5);
    again.st().numberCompounds([again.a1, again.a2], from);
    expect(texts(again.st, again.A, again.B, again.C)).toEqual(["5", "6", "7"]);
  });

  it("start at the lowest of their numbers, a letter aside: 5a typed over 5 is read as 5", () => {
    const { st, A, B, a1, a2 } = scheme();
    st().numberCompounds([a1, a2], 5);
    st().updateCaption(numberOf(st, A)!.id, { text: "5a" });
    expect(numberOf(st, A)).toMatchObject({ text: "5a", number: true });
    expect(numberOf(st, B)!.text).toBe("6");
    expect(numberedFrom(st(), [a1, a2])).toBe(5);
  });

  it("asked again from 1, are written anew where they stand - 1, 2, 3 - in one step, which gives 5, 6, 7 back", () => {
    const { doc, st, A, B, C: Cc, a1, a2 } = scheme();
    st().numberCompounds([a1, a2], 5);
    const was = [A, B, Cc].map((ids) => numberOf(st, ids)!);
    const depth = doc.history().undoDepth;
    st().numberCompounds([a1, a2], 1);
    expect([A, B, Cc].map((ids) => numberOf(st, ids))).toEqual(was.map((c, i) => ({ ...c, text: String(i + 1) })));
    expect(st().captions).toHaveLength(3);
    expect(doc.history().undoDepth).toBe(depth + 1);
    doc.undo();
    expect(texts(st, A, B, Cc)).toEqual(["5", "6", "7"]);
  });

  it("are given by Enter alone, with a whole number typed; Escape gives nothing, and nothing is numbered", () => {
    const { doc, st, a1, a2 } = scheme();
    expect(enterGives("Enter", "5", compoundNumberTyped)).toBe(5);
    expect(enterGives("Enter", " 12 ", compoundNumberTyped)).toBe(12);
    for (const typed of ["0", "2.5", "5a", "-3", ""]) expect(enterGives("Enter", typed, compoundNumberTyped)).toBeNull();
    // (the field as the menu has it: what a key gives is numbered from, and nothing else is done)
    const depth = doc.history().undoDepth;
    const given = enterGives("Escape", "5", compoundNumberTyped);
    expect(given).toBeNull();
    if (given != null) st().numberCompounds([a1, a2], given);
    expect(st().captions).toEqual([]);
    expect(doc.history().undoDepth).toBe(depth);
  });
});

describe("compounds' numbers with letters, and numbers typed", () => {
  // (typed under a structure, as Add text keeps them)
  const typed = (st: () => St, ids: number[], text: string) => st().addCaption(text, 0, -5, undefined, undefined, undefined, undefined, { of: { atom: ids[0] }, marks: [{ from: 0, to: text.length, bold: true }] });

  it("are their compound's number as they are typed as its own words; a name, a yield and a mass are words", () => {
    const { st, A, B } = scheme();
    typed(st, A, "5a");
    expect(numberOf(st, A)).toMatchObject({ text: "5a", number: true });
    for (const text of ["A", "S3", "85%", "5mg", "2nd", "ethanal", "1.2"]) {
      const id = typed(st, B, text);
      expect(numberOf(st, B)).toBeUndefined();
      st().removeCaption(id);
    }
    // (over an arrow, or free: words)
    st().addCaption("4", 7, 2);
    expect(st().captions.filter((c) => c.number)).toHaveLength(1);
  });

  it("are one to a structure: a second number typed under it is words", () => {
    const { st, A } = scheme();
    typed(st, A, "3");
    const more = typed(st, A, "4");
    expect(st().captions.find((c) => c.id === more)!.number).toBeUndefined();
  });

  it("written over by a name stay its number, never written anew, and take no place; written over by words, are words", () => {
    const { st, A, B, C: Cc, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    st().updateCaption(numberOf(st, B)!.id, { text: "A" });
    st().numberCompounds([a1, a2], 4);
    expect([A, B, Cc].map((ids) => numberOf(st, ids)!.text)).toEqual(["4", "A", "5"]);
    const b = numberOf(st, B)!.id;
    st().updateCaption(b, { text: "ethanal, 85%" });
    st().numberCompounds([a1, a2], 1);
    expect(st().captions.find((c) => c.id === b)).toMatchObject({ text: "ethanal, 85%" });
    expect([A, B, Cc].map((ids) => numberOf(st, ids)!.text)).toEqual(["1", "2", "3"]);
  });

  it("are numbered on as one family: 5a and 5b become 2a and 2b, then 3a and 3b, their letters set as they were", () => {
    const { doc, st, A, B, C: Cc, A2, D, a1, a2, a3 } = scheme();
    // (ethanol 1, ethanal 5a, acetic acid 5b; a row below ethanol again and ethylamine)
    const id = typed(st, B, "5a");
    st().updateCaption(id, { marks: [{ from: 0, to: 1, bold: true }, { from: 1, to: 2, italic: true }], size: 14 });
    typed(st, Cc, "5b");
    const depth = doc.history().undoDepth;
    st().numberCompounds([a1, a2, a3], 1);
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect([A, B, Cc, A2, D].map((ids) => numberOf(st, ids)!.text)).toEqual(["1", "2a", "2b", "1", "3"]);
    expect(numberOf(st, B)).toMatchObject({ id, size: 14, marks: [{ from: 0, to: 1, bold: true }, { from: 1, to: 2, italic: true }] });
    st().numberCompounds([a1, a2, a3], 9);
    expect(numberOf(st, B)).toMatchObject({ text: "10a", marks: [{ from: 0, to: 2, bold: true }, { from: 2, to: 3, italic: true }] });
    doc.undo();
    expect([B, Cc].map((ids) => numberOf(st, ids)!.text)).toEqual(["2a", "2b"]);
  });
});

describe("a compound that carries a name of its own", () => {
  // (three rows: 1 to 4, then 4 > A > B, an equilibrium with C, and a branched arrow to 5a and 5b; A marked as its number, B, C, 5a and 5b words typed under them)
  it("keeps it and takes no number, whichever arrow leads to it, and is named once; a number typed under one is its number", () => {
    const { st } = editor();
    st().openWorkspace(readWorkspace(readFileSync(`${__dirname}/fixtures/threeRowScheme.json`, "utf8"))!, true);
    const under = () => st().captions.filter((c) => c.of && "atom" in c.of).map((c) => c.text);
    const was = under();
    expect(was).toEqual(["1", "2", "3", "4", "A", "B", "5a", "5b", "C"]);
    const scheme = schemeArrows(st(), st().arrows[0].id, new Set());
    st().numberCompounds(scheme, 1);
    expect(under()).toEqual(was);
    // (5a and 5b, which nothing marked so, are their compounds' numbers from now on)
    expect(st().captions.filter((c) => c.number).map((c) => c.text)).toEqual(["1", "2", "3", "4", "A", "5a", "5b"]);
    expect(notNumberedSaid(st(), scheme)).toBe("A, B and C keep their own names and have no number.");
    expect(numberedFrom(st(), scheme)).toBe(1);
    st().numberCompounds(scheme, 3);
    expect(under()).toEqual(["3", "4", "5", "6", "A", "B", "7a", "7b", "C"]);
    expect(st().captions.filter((c) => c.number).map((c) => c.text)).toEqual(["3", "4", "5", "6", "A", "7a", "7b"]);
    expect(numberedFrom(st(), scheme)).toBe(3);
  });

  it("is named alone, and none is where every compound has a number", () => {
    const { st, B, a1, a2 } = scheme();
    st().numberCompounds([a1, a2]);
    expect(notNumberedSaid(st(), [a1, a2])).toBeNull();
    st().updateCaption(numberOf(st, B)!.id, { text: "A" });
    expect(notNumberedSaid(st(), [a1, a2])).toBe("A keeps its own name and has no number.");
  });
});

describe("a compound a plus well off the middle leaves out of a step", () => {
  // (ethanol, a plus, ethanal, an arrow and ethyl acetate's acid: the plus midway, or by the ethanal)
  const page = (plus: number) => {
    const e = editor();
    const atoms = [C(-12, 0), C(-10.44, 0.9), O(-8.88, 0), C(4, 0), C(5.56, 0.9), O(7.12, 0), C(18, 0), C(19.56, 0.9), O(21.12, 0)].map((a, i) => ({ id: i + 1, ...a }));
    const bonds = [[1, 2], [2, 3], [4, 5], [5, 6], [7, 8], [8, 9]].map(([a, b], i) => ({ id: 100 + i, a, b, order: 1 }));
    e.st().putRead({ atoms, bonds } as never, { arrows: [{ x: 12.5, y: 0, angle: 0, length: 6 }], pluses: [{ x: plus, y: 0.45 }], captions: [] });
    const arrow = e.st().arrows[0].id;
    return { numbered: compoundNumbers(e.st(), [arrow]).length, said: notNumberedSaid(e.st(), [arrow]) };
  };

  it("has a number where it is joined; where it is not, it has none, and is named", () => {
    expect(page(-2.4)).toEqual({ numbered: 3, said: null });
    const off = page(1.5);
    expect(off.numbered).toBe(2);
    expect(off.said).toMatch(/^C2H6O could be one arrow's or another's, so it has no number\./);
  });
});

describe("a salt drawn as its ions, more than a bond apart", () => {
  it("has one number, under both", () => {
    // (acetate and sodium, an arrow, and chloroethane and chloride and sodium: sodium acetate 1, chloroethane 2, sodium chloride 3)
    const e = editor();
    const atoms = [C(0, 0), C(1.56, 0.9), O(3.12, 0), { ...O(1.56, 2.7), charge: -1 }, { x: 7, y: 0.9, r: 0.9, el: "Na", charge: 1 }, C(18, 0), C(19.56, 0.9), { ...C(21.12, 0), el: "Cl" }, { x: 27, y: 0.9, r: 0.9, el: "Cl", charge: -1 }, { x: 30.6, y: 0.9, r: 0.9, el: "Na", charge: 1 }].map((a, i) => ({ id: i + 1, ...a }));
    const bonds = [[1, 2, 1], [2, 3, 2], [2, 4, 1], [6, 7, 1], [7, 8, 1]].map(([a, b, order], i) => ({ id: 100 + i, a, b, order }));
    e.st().putRead({ atoms, bonds } as never, { arrows: [{ x: 12, y: 0.9, angle: 0, length: 6 }], pluses: [{ x: 24, y: 0.9 }], captions: [] });
    const ids = e.st().model.atoms.map((a) => a.id);
    e.st().numberCompounds([e.st().arrows[0].id]);
    expect(e.st().captions.map((c) => c.text)).toEqual(["1", "2", "3"]);
    expect([ids.slice(0, 5), ids.slice(5, 8), ids.slice(8)].map((of) => numberOf(e.st, of)?.text)).toEqual(["1", "2", "3"]);
  });
});
