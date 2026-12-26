import { describe, expect, it } from "vitest";
import type { Bond, Model } from "../store/types";
import { emptyWorkspaceDocument, setFigureChecked } from "../document";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { magnifiedTo } from "../../../../lib/chem/magnified2d";
import { drawnBox } from "../../../../utils/importers";
import { figureNoteLines, figureNotePlaces, figureNoteSays, figureNoteShown, figureNotesKey, figureNoteSource, figureNotesOf, type NotePlaces } from "./figureNotes";
import { atomAs, bondAs, readMarks } from "./figures";
import { readMarksShown } from "./readMarks";
import { INFO_SIGN, NOTES_MARK_GAP_PX, NOTES_MARK_PX, NOTES_SIGN, noticeOf, notesTip } from "./molecule3d";
import { pageLength } from "./pageScale";

const SHA = "a".repeat(64);
/** Two structures: an ethanol read from page 3 of a PDF, its O marked unsure, and a methane drawn by hand. */
function model(): Model {
  const seen = (x: number) => ({ sha256: SHA, page: 2, x, y: 0, bond: 14.4 });
  const atoms: Model["atoms"] = [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C", seen: seen(0) },
    { id: 2, x: 1.5, y: 0, r: 0.9, el: "C", seen: seen(14) },
    { id: 3, x: 3, y: 0, r: 0.9, el: "O", seen: seen(28) },
    { id: 10, x: 10, y: 0, r: 0.9, el: "C" },
  ];
  const bonds: Model["bonds"] = [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ];
  atoms[2] = { ...atoms[2], unsure: { said: ["Drawn as O"], as: atomAs(atoms[2], bonds) } };
  return { atoms, bonds };
}

describe("the note over a structure read from a figure", () => {
  it("is over each structure read from a figure - none over one drawn by hand - with where it was read from and how many parts are unsure", () => {
    const notes = figureNotesOf(model());
    expect(notes.map((n) => [[...n.atoms], n.sha256, n.page, n.unsure])).toEqual([[[1, 2, 3], SHA, 2, 1]]);
  });

  it("says in its mark's tip to check it, and how many parts are unsure, a line each; where it was read from, quietly and in its menu", () => {
    expect([figureNoteLines(0), figureNoteLines(1), figureNoteLines(2)]).toEqual([["Read from a figure: check it"], ["Read from a figure: check it", "1 part unsure"], ["Read from a figure: check it", "2 parts unsure"]]);
    // (the tip's words, as a molecule's in 3D are: a line to a note)
    expect(notesTip(figureNoteLines(1))).toBe("Read from a figure: check it\n1 part unsure");
    expect([figureNoteSource("paper.pdf", 2), figureNoteSource("figure.png")]).toEqual(["From paper.pdf, p. 3", "From figure.png"]);
  });

  it("is one mark: the warning sign while parts are unsure, its tip saying so and then where it came from; checked, the grey ring, saying only where it came from", () => {
    const m = model();
    const unsure = figureNoteSays(figureNotesOf(m)[0], "paper.pdf");
    expect(unsure).toEqual({ warnings: ["Read from a figure: check it", "1 part unsure"], info: ["From paper.pdf, p. 3"] });
    expect(noticeOf(unsure.warnings, unsure.info)).toEqual({ sign: NOTES_SIGN, words: "Read from a figure: check it\n1 part unsure\nFrom paper.pdf, p. 3" });
    const checked = figureNotesOf(setFigureChecked({ ...emptyWorkspaceDocument(), model: m }, [1, 2, 3], true).model)[0];
    const says = figureNoteSays(checked, "paper.pdf");
    expect(says).toEqual({ warnings: [], info: ["From paper.pdf, p. 3"] });
    expect(noticeOf(says.warnings, says.info)).toEqual({ sign: INFO_SIGN, words: "From paper.pdf, p. 3" });
  });

  it("is shown over it only while parts of it are unsure: put right, or it said to be checked, one step, it goes - where it came from kept", () => {
    const m = model();
    expect(figureNotesOf(m).map(figureNoteShown)).toEqual([true]);
    // (the O changed by hand: its mark goes, and the note with it - where it came from still known)
    const edited: Model = { ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, el: "N" } : a)) };
    expect(figureNotesOf(edited).map((n) => [n.unsure, n.checked, figureNoteShown(n), n.sha256, n.page])).toEqual([[0, false, false, SHA, 2]]);
    const doc = { ...emptyWorkspaceDocument(), model: m };
    const checked = setFigureChecked(doc, [1, 2, 3], true);
    expect(figureNotesOf(checked.model).map((n) => [n.checked, figureNoteShown(n), n.sha256])).toEqual([[true, false, SHA]]);
    expect(checked.model.atoms.find((a) => a.id === 1)?.seen).toEqual({ sha256: SHA, page: 2, x: 0, y: 0, bond: 14.4, checked: true });
    // (and said not to be, again: back)
    expect(figureNotesOf(setFigureChecked(checked, [1, 2, 3], false).model).map(figureNoteShown)).toEqual([true]);
    // (nothing to say of a structure drawn by hand: the document as it was)
    expect(setFigureChecked(doc, [10], true)).toBe(doc);
  });

  it("stays when a structure said to be checked is bonded to one not: its count and where it was read from are of what is unchecked", () => {
    const m = model();
    const other = { sha256: "b".repeat(64), page: 0, x: 0, y: 0, bond: 14.4, checked: true as const };
    // (a methyl read from another figure and checked, bonded to the ethanol's first C)
    const joined: Model = {
      atoms: [...m.atoms, { id: 20, x: -1.5, y: 0, r: 0.9, el: "C", seen: other }],
      bonds: [...m.bonds, { id: 21, a: 20, b: 1, order: 1 }],
    };
    expect(figureNotesOf(joined).map((n) => [[...n.atoms].sort((a, b) => a - b), n.sha256, n.page, n.unsure])).toEqual([[[1, 2, 3, 20], SHA, 2, 1]]);
    // (the checked one first in the drawing: still the unchecked one's file and page)
    const first: Model = { ...joined, atoms: [joined.atoms[4], ...joined.atoms.slice(0, 4)] };
    expect(figureNotesOf(first).map((n) => [n.sha256, n.page])).toEqual([[SHA, 2]]);
    // (all of it checked: its note gone, where it came from kept)
    const doc = { ...emptyWorkspaceDocument(), model: joined };
    expect(figureNotesOf(setFigureChecked(doc, [1, 2, 3], true).model).map((n) => [figureNoteShown(n), n.checked])).toEqual([[false, true]]);
  });

  it("are not worked out again for what they do not depend on - an atom moved - and only the moved structure's place is", () => {
    const m = model();
    const moved: Model = { ...m, atoms: m.atoms.map((a) => (a.id <= 3 ? { ...a, x: a.x + 5 } : a.id === 10 ? { ...a, y: 4 } : a)) };
    expect(figureNotesKey(moved)).toBe(figureNotesKey(m));
    // (what they do depend on: checked, a part's mark, a bond of a read atom, an atom added)
    const doc = { ...emptyWorkspaceDocument(), model: m };
    const changed = [
      setFigureChecked(doc, [1, 2, 3], true).model,
      { ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, unsure: undefined } : a)) },
      { ...m, bonds: m.bonds.map((b) => (b.id === 5 ? { ...b, order: 2 as const } : b)) },
      { ...m, atoms: [...m.atoms, { id: 11, x: 12, y: 0, r: 0.9, el: "C" }] },
    ];
    for (const c of changed) expect(figureNotesKey(c)).not.toBe(figureNotesKey(m));
    // (nothing read from a figure: one key, whatever is drawn - there are no notes to work out)
    const byHand: Model = { atoms: m.atoms.map(({ seen: _s, ...a }) => a), bonds: m.bonds };
    expect([figureNotesKey(byHand), figureNotesKey({ ...byHand, bonds: [] })]).toEqual(["", ""]);
    const held: NotePlaces = new Map();
    const notes = figureNotesOf(m);
    const at = figureNotePlaces(m, notes, held).get(1)!;
    const kept = held.get(1);
    // (nothing of it moved: the very place it had)
    expect(figureNotePlaces({ ...m, atoms: m.atoms.map((a) => (a.id === 10 ? { ...a, y: 4 } : a)) }, notes, held).get(1)).toBe(at);
    expect(held.get(1)?.at).toBe(kept?.at);
    // (moved: its note with it)
    const there = figureNotePlaces(moved, notes, held).get(1)!;
    expect([there.x - at.x, there.y - at.y].map((d) => Math.round(d * 1e6) / 1e6)).toEqual([5, 0]);
    // (gone: let go)
    figureNotePlaces(m, [], held);
    expect(held.size).toBe(0);
  });

  it("are worked out again when an unsure bond is changed in any way its mark looks at - how it is shown, which way its stereo points - its count going down", () => {
    const m = model();
    const marked: Model = { ...m, bonds: m.bonds.map((b) => (b.id === 4 ? { ...b, stereo: "up" as const, unsure: { said: ["Drawn as a wedge"], as: bondAs({ ...b, stereo: "up" }) } } : b)) };
    expect(figureNotesOf(marked).map((n) => n.unsure)).toEqual([2]);
    for (const edit of [(_: Bond) => ({ display: "bold" as const }), (b: Bond) => ({ narrow: b.b })]) {
      const edited: Model = { ...marked, bonds: marked.bonds.map((b) => (b.id === 4 ? { ...b, ...edit(b) } : b)) };
      expect(figureNotesKey(edited)).not.toBe(figureNotesKey(marked));
      expect(figureNotesOf(edited).map((n) => n.unsure)).toEqual([1]);
    }
    // (and an unsure atom whose bonds change so its mark goes: the O's bond made double)
    const o: Model = { ...m, bonds: m.bonds.map((b) => (b.id === 5 ? { ...b, order: 2 as const } : b)) };
    expect(figureNotesKey(o)).not.toBe(figureNotesKey(m));
    expect(figureNotesOf(o).map((n) => n.unsure)).toEqual([0]);
  });

  it("are worked out again when a bond among atoms drawn by hand is put elsewhere: which atoms are the structure's, then, changed", () => {
    const m = model();
    // (two atoms drawn by hand bonded, then that bond put from one of them to the ethanol's O)
    const apart: Model = { atoms: [...m.atoms, { id: 11, x: 11.5, y: 0, r: 0.9, el: "C" }], bonds: [...m.bonds, { id: 12, a: 10, b: 11, order: 1 }] };
    const joined: Model = { ...apart, bonds: apart.bonds.map((b) => (b.id === 12 ? { ...b, a: 3, b: 10 } : b)) };
    expect(figureNotesKey(joined)).not.toBe(figureNotesKey(apart));
    expect(figureNotesOf(apart).map((n) => [...n.atoms].sort((a, b) => a - b))).toEqual([[1, 2, 3]]);
    expect(figureNotesOf(joined).map((n) => [...n.atoms].sort((a, b) => a - b))).toEqual([[1, 2, 3, 10]]);
  });

  it("has its parts' marks drawn only while they are not said to be checked: said checked, they go with the note; said not, they come back - kept all the while", () => {
    const m = model();
    // (the O unsure, and its bond to the C too)
    const both: Model = { ...m, bonds: m.bonds.map((b) => (b.id === 5 ? { ...b, unsure: { said: ["Drawn as a line"], as: bondAs(b) } } : b)) };
    const shown = (x: Model) => {
      const r = readMarksShown(x, readMarks(x));
      return [[...r.atoms.keys()], [...r.bonds.keys()]];
    };
    expect(shown(both)).toEqual([[3], [5]]);
    const doc = { ...emptyWorkspaceDocument(), model: both };
    const checked = setFigureChecked(doc, [1, 2, 3], true).model;
    expect(shown(checked)).toEqual([[], []]);
    expect([readMarks(checked).atoms.size, readMarks(checked).bonds.size]).toEqual([1, 1]);
    expect(shown(setFigureChecked({ ...doc, model: checked }, [1, 2, 3], false).model)).toEqual([[3], [5]]);
    // (a bond with an end not checked: drawn still, as it is counted)
    const half = { ...both, atoms: both.atoms.map((a) => (a.id === 2 && a.seen ? { ...a, seen: { ...a.seen, checked: true as const } } : a)) };
    expect(shown(half)).toEqual([[3], [5]]);
  });

  it("stands by the ink that is at the top right, where the corner of its box is empty: not out over a label lower down", () => {
    // (R at the top left of a six-membered ring, CHO at its lower right)
    const ring = [90, 30, -30, -90, -150, 150].map((d, i) => ({ id: i + 1, x: 1.5 * Math.cos((d * Math.PI) / 180), y: 1.5 * Math.sin((d * Math.PI) / 180), r: 0.9, el: "C" }));
    const atoms: Model["atoms"] = [
      ...ring,
      { id: 7, x: 1.5 * Math.cos((150 * Math.PI) / 180) * 2, y: 1.5, r: 0.9, el: "R" },
      { id: 8, x: 1.5 * Math.cos((-30 * Math.PI) / 180) * 2, y: -1.5, r: 0.9, el: "CHO" },
    ];
    const bond = (id: number, a: number, b: number, order: 1 | 2 = 1) => ({ id, a, b, order });
    const read: Model = { atoms: atoms.map((a) => ({ ...a, seen: { sha256: SHA, page: 0, x: 0, y: 0, bond: 14.4 } })), bonds: [1, 2, 3, 4, 5, 6].map((k) => bond(10 + k, k, (k % 6) + 1, k % 2 ? 2 : 1)).concat([bond(20, 6, 7), bond(21, 3, 8)]) };
    const ink = drawnBox(read);
    const mark = pageLength(NOTES_MARK_PX);
    const at = figureNotePlaces(read, figureNotesOf(read), new Map()).get(1)!;
    expect(at.y).toBeCloseTo(ink.maxY, 9);
    // (the CHO reaches far past the ring's right side: the mark stands over the ring's, clear of what is beside it)
    expect(ink.maxX).toBeGreaterThan(3);
    expect(at.x).toBeLessThan(1.4);
    expect(at.x).toBeGreaterThan(0);
    const beside = ring.slice(0, 2);
    const y = at.y - mark;
    const onBond = beside[0].x + ((beside[0].y - y) / (beside[0].y - beside[1].y)) * (beside[1].x - beside[0].x);
    expect(at.x).toBeGreaterThanOrEqual(onBond - 1e-9);
    // (drawn magnified, by its ink still, over the ring's right side: not out over the CHO)
    const large: Model = { ...read, atoms: magnifiedTo(read.atoms, read.bonds, new Set(read.atoms.map((a) => a.id)), 1.5) };
    const box = drawnBox(large);
    const there = figureNotePlaces(large, figureNotesOf(large), new Map()).get(1)!;
    expect(there.y).toBeCloseTo(box.maxY, 9);
    expect(box.maxX - ink.maxX).toBeGreaterThan(1);
    expect(box.maxX - there.x).toBeGreaterThan(ink.maxX - at.x);
  });

  it("stands at its structure's ink's top right corner, its labels and all - its mark beside it", () => {
    const m = model();
    const read: Model = { atoms: m.atoms.filter((a) => a.id < 10), bonds: m.bonds };
    const ink = drawnBox(read);
    // (the O's label reaches past the O itself: the corner is the ink's, not the atoms')
    expect(ink.maxX).toBeGreaterThan(3);
    const at = figureNotePlaces(read, figureNotesOf(read), new Map()).get(1)!;
    expect(at).toEqual({ x: ink.maxX, y: ink.maxY });
  });

  it("has its sign clear of a label at that corner: a nitrile's N, its top right atom - the sign beside the N's letter, its gap right of it, at its full size", () => {
    const L = NOMINAL_BOND_LENGTH;
    const seen = (x: number) => ({ sha256: SHA, page: 0, x, y: 0, bond: 14.4 });
    const atoms: Model["atoms"] = [
      { id: 1, x: 0, y: 0, r: 0.9, el: "C", seen: seen(0) },
      { id: 2, x: L * Math.cos(Math.PI / 6), y: L / 2, r: 0.9, el: "C", seen: seen(14) },
      { id: 3, x: 2 * L * Math.cos(Math.PI / 6), y: L, r: 0.9, el: "N", seen: seen(28) },
    ];
    const bonds: Model["bonds"] = [
      { id: 4, a: 1, b: 2, order: 1 },
      { id: 5, a: 2, b: 3, order: 3 },
    ];
    atoms[2] = { ...atoms[2], unsure: { said: ["Drawn as N"], as: atomAs(atoms[2], bonds) } };
    const read: Model = { atoms, bonds };
    const n = atoms[2];
    const ink = drawnBox(read);
    // (the corner is the N's letter's: it reaches past the N, right and up)
    expect(ink.maxX).toBeGreaterThan(n.x);
    expect(ink.maxY).toBeGreaterThan(n.y);
    const at = figureNotePlaces(read, figureNotesOf(read), new Map()).get(1)!;
    const sign = { x0: at.x + pageLength(NOTES_MARK_GAP_PX), x1: at.x + pageLength(NOTES_MARK_GAP_PX + NOTES_MARK_PX), y0: at.y - pageLength(NOTES_MARK_PX), y1: at.y };
    // (beside the letter, not over it: the two side by side, the sign's top level with the letter's, a gap between)
    expect(sign.y1).toBeCloseTo(ink.maxY, 9);
    expect(sign.y0).toBeLessThan(n.y);
    expect(sign.x0 - ink.maxX).toBeCloseTo(pageLength(NOTES_MARK_GAP_PX), 9);
    expect(sign.x0).toBeGreaterThan(ink.maxX);
    expect(sign.x1 - sign.x0).toBeCloseTo(pageLength(15), 9);
  });
});
