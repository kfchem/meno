import { describe, expect, it } from "vitest";
import type { ConfigurationNote, Model } from "../store/types";
import { notesAfter, notesShown, tiedToStructures, type NotesSeen } from "./configurationNotes";

/** Two chains of three carbons: atoms 1-3 (bonds 11, 12) and 4-6 (bonds 14, 15). */
const two = (): Model => ({
  atoms: [1, 2, 3, 4, 5, 6].map((id) => ({ id, x: id, y: id > 3 ? 5 : 0, r: 0.9, el: "C" })),
  bonds: [
    { id: 11, a: 1, b: 2, order: 1 },
    { id: 12, a: 2, b: 3, order: 1 },
    { id: 14, a: 4, b: 5, order: 1 },
    { id: 15, a: 5, b: 6, order: 1 },
  ],
});
const moved = (m: Model, id: number): Model => ({ ...m, atoms: m.atoms.map((a) => (a.id === id ? { ...a, x: a.x + 1 } : a)) });

describe("the notes of the changes of configuration, as the drawing changes", () => {
  it("ties a note to the whole structure that holds its unit, and none to a structure no longer drawn", () => {
    const m = two();
    const tied = tiedToStructures([{ text: "C2: R, now S", atoms: [2] }, { text: "gone", atoms: [9] }], m);
    expect(tied.map((t) => [t.text, [...t.tie.ids].sort()])).toEqual([["C2: R, now S", [1, 2, 3]]]);
    expect(tied[0].tie.hidden).toBe(false);
  });

  it("says a note while its structure is as it was: out of sight once any atom of it is edited, back as an undo gives that drawing back", () => {
    const m = two();
    const notes: ConfigurationNote[] = tiedToStructures([{ text: "C2: R, now S", atoms: [2] }], m).map((n) => ({ ...n, id: 1 }));
    const seen: NotesSeen = new Map();
    // (the other structure edited: still said - the very list, nothing to tell the page)
    const other = moved(m, 5);
    expect(notesAfter(notes, other, seen, false)).toBe(notes);
    // (an end atom of its own moved: out of sight)
    const edited = moved(other, 3);
    const hidden = notesAfter(notes, edited, seen, false);
    expect(notesShown(hidden)).toEqual([]);
    // (undone: back)
    const back = notesAfter(hidden, other, seen, true);
    expect(notesShown(back).map((n) => n.text)).toEqual(["C2: R, now S"]);
  });

  it("looks again at a note out of sight only for an undo or a redo, as only these give a drawing back as it was", () => {
    const m = two();
    const notes: ConfigurationNote[] = tiedToStructures([{ text: "C2: R, now S", atoms: [2] }], m).map((n) => ({ ...n, id: 1 }));
    const seen: NotesSeen = new Map();
    const hidden = notesAfter(notes, moved(m, 1), seen, false);
    const tie = seen.get(1);
    expect(tie?.hidden).toBe(true);
    // (an edit: not looked at)
    expect(notesAfter(hidden, moved(m, 5), seen, false)).toBe(hidden);
    expect(seen.get(1)).toBe(tie);
    // (gone back to the drawing it was said of, by a travel: looked at, and said)
    expect(notesShown(notesAfter(hidden, m, seen, true))).toHaveLength(1);
  });

  it("lets go what it saw of notes no longer kept", () => {
    const m = two();
    const notes: ConfigurationNote[] = tiedToStructures([{ text: "a", atoms: [2] }, { text: "b", atoms: [5] }], m).map((n, k) => ({ ...n, id: k + 1 }));
    const seen: NotesSeen = new Map();
    notesAfter(notes, moved(m, 6), seen, false);
    expect([...seen.keys()]).toEqual([1, 2]);
    notesAfter(notes.slice(1), moved(m, 4), seen, false);
    expect([...seen.keys()]).toEqual([2]);
  });
});
