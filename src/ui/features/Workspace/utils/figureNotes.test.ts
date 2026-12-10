import { describe, expect, it } from "vitest";
import type { Bond, Model } from "../store/types";
import { emptyWorkspaceDocument, setFigureChecked } from "../document";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { drawnBox } from "../../../../utils/importers";
import { figureNotePlaces, figureNotePointer, figureNoteShown, readMarksShown, figureNotesKey, figureNoteSource, figureNotesOf, figureNoteText, figureNoteTitle, roomWithNote, type NotePlaces } from "./figureNotes";
import { atomAs, bondAs, readMarks } from "./figures";
import { pageLength } from "./pageScale";
import { pageHtmlStyle } from "../components/pageHtmlStyle";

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

  it("says to check it, and how many parts are unsure; where the pointer is on it, where it was read from and how to say it was checked", () => {
    expect([figureNoteText(0), figureNoteText(1), figureNoteText(2)]).toEqual(["Read from a figure: check it", "Read from a figure: check it · 1 part unsure", "Read from a figure: check it · 2 parts unsure"]);
    expect([figureNoteSource("paper.pdf", 2), figureNoteSource("figure.png")]).toEqual(["From paper.pdf, p. 3", "From figure.png"]);
    expect(figureNoteTitle("paper.pdf", 2)).toBe("From paper.pdf, p. 3, read as drawn there. Check it against the figure; right-click it to say it was checked.");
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

  it("takes room with its structure, over its ink and about its middle, where it stands at all times: a structure without one takes its ink's", () => {
    const m = model();
    const read: Model = { atoms: m.atoms.filter((a) => a.id < 10), bonds: m.bonds };
    const ink = drawnBox(read);
    const room = roomWithNote(read);
    const tall = pageLength(22);
    // (up to the note's top: half a bond over the ink, and its height; down to the ink's foot)
    expect(room.y1).toBeCloseTo(ink.maxY + NOMINAL_BOND_LENGTH / 2 + tall);
    expect(room.y0).toBe(ink.minY);
    const at = figureNotePlaces(read, figureNotesOf(read), new Map()).get(1)!;
    expect(at.y + tall).toBeLessThanOrEqual(room.y1 + 1e-9);
    // (as wide as its words - wider than the ethanol - about the ink's middle)
    expect(room.x1 - room.x0).toBeGreaterThan(pageLength(figureNoteText(1).length * 6));
    expect((room.x0 + room.x1) / 2).toBeCloseTo((ink.minX + ink.maxX) / 2);
    // (none over it: put right, or drawn by hand)
    const sure: Model = { ...read, atoms: read.atoms.map((a) => (a.id === 3 ? { ...a, unsure: undefined } : a)) };
    const box = drawnBox(sure);
    expect(roomWithNote(sure)).toEqual({ x0: box.minX, x1: box.maxX, y0: box.minY, y1: box.maxY });
    const byHand: Model = { atoms: m.atoms.filter((a) => a.id === 10), bonds: [] };
    const own = drawnBox(byHand);
    expect(roomWithNote(byHand)).toEqual({ x0: own.minX, x1: own.maxX, y0: own.minY, y1: own.maxY });
  });

  it("takes the pointer on the note alone, shown and not quiet nor going - never in the HTML it is laid in, so as to leave a set's port beside its structure the press", () => {
    expect(figureNotePointer(false, false)).toEqual({ layer: "none", note: "auto" });
    expect(figureNotePointer(false, true)).toEqual({ layer: "none", note: "none" });
    expect(figureNotePointer(true, false)).toEqual({ layer: "none", note: "none" });
    // (the HTML the page lays it in, so styled: passing the pointer through - not taking it, as HTML on the page otherwise does)
    expect(pageHtmlStyle({ style: { pointerEvents: figureNotePointer(false, false).layer } })).toEqual({ pointerEvents: "none" });
    expect(pageHtmlStyle({})).toEqual({ pointerEvents: "auto" });
  });
});
