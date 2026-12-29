/** A slide's notes in the workspace (docs/PRESENTING.md, *Notes*): typed, undone, in a file and in a copy. */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { centredAt, readRecord, recordText } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import { readWorkspace, workspaceText } from "../utils/workspace";
import "../../../../testing/slidesThere";

const SLIDE = { w: 32, h: 18 };
const NOTES = 'Say why it is slow.\n\nThen: 2 - 3 h, "at reflux" & no longer.';

/** Two slides and a print frame, an ethane on the first. */
function editor(more: Partial<WorkspaceDocument> = {}) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [1, 2].map((id) => ({ id, el: "C", x: id, y: 0, r: 0.3 })), bonds: [{ id: 3, a: 1, b: 2, order: 1 as const }] },
    nextId: 10,
    slides: [{ id: 1, x: 0, y: 0, ...SLIDE }, { id: 2, x: 50, y: 0, ...SLIDE }, { id: 3, x: 100, y: 0, ...SLIDE, paper: { size: "a4" as const } }],
    nextSlideId: 4,
    ...more,
  }));
  const state = () => store.getState();
  return { doc, state, notes: () => state().slides.map((s) => s.notes) };
}
const undos = (e: ReturnType<typeof editor>) => e.doc.history().undoDepth;
const typed = (e: ReturnType<typeof editor>, slide: number, words: string) => {
  for (let i = 1; i <= words.length; i++) e.state().noteSlide(slide, words.slice(0, i));
};

describe("a slide's notes", () => {
  it("are its words as they are typed, and none once there are no words; a print frame has none", () => {
    const e = editor();
    const before = e.state().slides;
    typed(e, 1, NOTES);
    expect(e.notes()).toEqual([NOTES, undefined, undefined]);
    e.state().noteSlide(3, "on paper");
    expect(e.notes()[2]).toBeUndefined();
    e.state().noteSlide(1, "");
    expect(e.state().slides).toEqual(before);
    expect("notes" in e.state().slides[0]).toBe(false);
  });

  it("a run of typing is one step to undo, each slide's its own; the same words again, none", () => {
    const e = editor();
    const was = undos(e);
    typed(e, 1, "First");
    typed(e, 2, "Second");
    expect(undos(e)).toBe(was + 2);
    e.state().noteSlide(2, "Second");
    expect(undos(e)).toBe(was + 2);
    e.doc.undo();
    expect(e.notes()).toEqual(["First", undefined, undefined]);
    e.doc.undo();
    expect(e.notes()).toEqual([undefined, undefined, undefined]);
    e.doc.redo();
    expect(e.notes()).toEqual(["First", undefined, undefined]);
  });

  it("stay as the slide is moved, made larger, put elsewhere in the talk and given a change, and come through a file", () => {
    const e = editor();
    e.state().noteSlide(1, NOTES);
    e.state().updateSlide(1, { x: 3, w: 40, around: true });
    e.state().orderSlide(1, 1);
    e.state().changeToSlide(1, { fade: 1 });
    expect(e.notes()).toEqual([undefined, NOTES, undefined]);
    const back = editor();
    back.state().openWorkspace(readWorkspace(workspaceText(e.state()))!, true);
    // (numbered anew, in the talk's order)
    expect(back.state().slides).toEqual(e.state().slides.map((s, i) => ({ ...s, id: i + 1 })));
  });

  it("a file has them only where there are any, and what is no words is none", () => {
    const e = editor();
    const text = workspaceText(e.state());
    expect(text).not.toContain('"notes"');
    const file = JSON.parse(text) as { slides: Record<string, unknown>[] };
    for (const notes of [7, null, ["a"], ""]) {
      const read = readWorkspace(JSON.stringify({ ...file, slides: file.slides.map((s) => ({ ...s, notes })) }))!;
      expect(read.drawn.slides!.some((s) => "notes" in s)).toBe(false);
      expect(read.drawn.slides).toHaveLength(3);
    }
  });

  it("go with the slide as it is copied, and as it is duplicated", () => {
    const e = editor();
    e.state().noteSlide(1, NOTES);
    e.state().selectOnSlide(1);
    e.state().pasteModel(centredAt(readRecord(recordText(partTaken(e.state())!.part))!, { x: 0, y: 100 }));
    expect(e.notes()).toEqual([NOTES, undefined, undefined, NOTES]);
    e.state().duplicateSlide(1);
    expect(e.notes()).toEqual([NOTES, NOTES, undefined, undefined, NOTES]);
    // (each its own from then on)
    e.state().noteSlide(1, "Others");
    expect(e.notes()).toEqual(["Others", NOTES, undefined, undefined, NOTES]);
  });
});
