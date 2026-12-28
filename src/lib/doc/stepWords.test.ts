import { describe, expect, it } from "vitest";
import { createDocument } from "./document";
import { editMenuState } from "./editMenu";
import { menuWords, stepWords } from "./stepWords";

describe("a step said by name", () => {
  it("is said in the menus' words where its edit's name is not theirs, else as it is, begun with a capital", () => {
    expect(["move atoms", "move PDF", "clean up", "delete selection", "separate structures", "make 3D structure again", "add bond"].map(stepWords)).toEqual(["Move", "Move", "Clean-up", "Delete", "Separate", "3D structure", "Add bond"]);
    expect(stepWords("clean up: a centre is left open")).toBe("Clean-up: a centre is left open");
    expect(stepWords("constructor")).toBe("Constructor");
  });

  it("in a menu's line is short: its note left out, a conversation's by what it did, by whose it is only where that is not known, cut where long; none where it has no name", () => {
    expect(menuWords("move atom: a centre is inverted")).toBe("Move");
    expect(menuWords("put down a structure", "a session outside Meno")).toBe("Put down a structure");
    expect(menuWords("conversation", "a conversation")).toBe("A conversation");
    expect(menuWords("conversation", "a".repeat(60))).toBe(`A${"a".repeat(36)}...`);
    expect(menuWords("")).toBeUndefined();
    expect(menuWords(undefined)).toBeUndefined();
  });

  it("is what the app menu is told Undo and Redo would do, neither named in a field that keeps its own undo", () => {
    const doc = createDocument(0);
    doc.edit("move atoms", () => 1);
    doc.edit("clean up", () => 2);
    const page = { tagName: "BODY" };
    expect(editMenuState(doc.history(), page)).toEqual({ undo: true, redo: false, undoName: "Clean-up" });
    doc.undo();
    expect(editMenuState(doc.history(), page)).toEqual({ undo: true, redo: true, undoName: "Move", redoName: "Clean-up" });
    expect(editMenuState(doc.history(), { tagName: "INPUT" })).toEqual({ undo: true, redo: true });
  });
});
