// A document is never harmed by a part that is not there (docs/ARCHITECTURE.md, *A part fetched when it is needed*): a file with a
// conversation in it opened, worked on and saved with the conversations' part never fetched.
import { expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import type { Said } from "../conversation/types";
import { connectStoreToDocument, createEditorStore } from "../store";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { tableOfText } from "../../../../lib/table";
import { addSlideStep, changeToSlide } from "../presenting/slideSteps";
import { centredAt } from "../utils/copyPaste";
import { partTaken } from "../utils/partTaken";
import type { FlowParts } from "../workflow/parts";
import { giveLater, part } from "./registry";

const FRAME = { x0: 0, y0: 0, x1: 60, y1: 40 };
const SAID: Said[] = [
  { by: "person", text: "Which is the acid?", at: 1 },
  { by: "model", text: "The *second*, with `pKa` 4.8.", at: 2 },
];

/** A page with a drawing and a conversation, as a file of it is. */
function file(): string {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const id = store.getState().addConversation(FRAME)!;
  doc.edit("said", (d) => ({ ...d, conversations: d.conversations!.map((c) => (c.id === id ? { ...c, said: SAID } : c)) }));
  return workspaceText(store.getState());
}

it("a conversation is opened, moved, deleted, each undone, and saved to the byte, its part neither there nor asked for", () => {
  const fetched = vi.fn(() => new Promise<never>(() => {}));
  giveLater("conversations", fetched);
  const given = file();
  expect(given).toContain("The *second*, with `pKa` 4.8.");
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const at = () => store.getState();
  at().openWorkspace(readWorkspace(given)!, true);
  const saved = workspaceText(at());
  expect(saved).toBe(given);
  const [c] = at().conversations;
  const back = () => {
    doc.undo();
    expect(workspaceText(at())).toBe(saved);
  };
  at().moveConversation(c.id, 5, -3);
  expect(at().conversations[0]).toMatchObject({ x0: c.x0 + 5, y0: c.y0 - 3, said: SAID });
  back();
  at().selectConversations([c.id]);
  at().deleteSelection();
  expect(at().conversations).toEqual([]);
  back();
  at().updateConversation(c.id, { rights: { read: false } } as Parameters<ReturnType<typeof at>["updateConversation"]>[1]);
  at().updateConversation(c.id, { rights: c.rights });
  at().keepConversationChanges(c.id);
  expect(at().discardConversationChanges(c.id)).toBe("none");
  expect(workspaceText(at())).toBe(saved);
  expect(fetched).not.toHaveBeenCalled();
  // (only words sent need it: kept till it comes, and nothing of the page changed meanwhile)
  void at().sendToConversation(c.id, "And the base?");
  expect([fetched.mock.calls.length, part("conversations")]).toEqual([1, null]);
  expect(workspaceText(at())).toBe(saved);
});

it("texts and their sheets are opened, moved, deleted, each undone, and saved to the byte, their part neither there nor asked for", () => {
  const fetched = vi.fn(() => new Promise<never>(() => {}));
  giveLater("column", fetched);
  const page = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, at: store.getState };
  };
  const [a, b] = [{ id: 1, name: "notes.md", text: "# Notes\n\n- one\n- **two**\n", markdown: true as const, at: { x: 0, y: 0 } }, { id: 2, name: "a.log", text: "as it is\n", at: { x: 300, y: 20 }, reading: false as const }];
  // (a file keeps a text's words by their hash)
  const written = (state: Parameters<typeof workspaceText>[0]) => workspaceText(state, undefined, ["a".repeat(64), "b".repeat(64)]);
  const given = written({ ...page().at(), texts: [a, b] });
  const { doc, at } = page();
  const ws = readWorkspace(given)!;
  at().openWorkspace({ ...ws, texts: ws.texts.map((t, i) => ({ ...t, text: [a, b][i].text })) }, true);
  const saved = written(at());
  expect(JSON.parse(saved).texts).toEqual(JSON.parse(given).texts);
  expect(at().texts.map((t) => t.text)).toEqual([a.text, b.text]);
  const back = () => {
    doc.undo();
    // (which of them the column shows is the view's)
    expect(JSON.stringify(JSON.parse(written(at())).texts)).toBe(JSON.stringify(JSON.parse(saved).texts));
  };
  const ids = at().texts.map((t) => t.id);
  at().selectTexts(ids);
  at().moveAtoms([], "drag", { texts: ids.map((id) => ({ id, x: 40, y: 40 })) });
  expect(at().texts.map((t) => t.at)).toEqual([{ x: 40, y: 40 }, { x: 40, y: 40 }]);
  back();
  at().removeTexts(ids);
  expect(at().texts).toEqual([]);
  back();
  expect(part("column")).toBeNull();
  expect(fetched).not.toHaveBeenCalled();
});

it("a step with what it gave is opened, moved, wired, put down again, deleted, each undone, and saved to the byte, what runs it and what draws it neither there nor asked for", () => {
  const fetched = vi.fn(() => new Promise<never>(() => {}));
  giveLater("calculations", fetched);
  giveLater("workflow", fetched);
  const page = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, at: store.getState };
  };
  const made = page();
  const table = made.at().placeTable(tableOfText("a.csv", "n,E\n1,-3.2\n2,-4.1")!, { x: 0, y: 0 }, "Energies");
  const id = made.at().addStep("chart", "meno", 400, 0, { set: table });
  made.doc.edit("ran", (d) => ({ ...d, steps: d.steps!.map((s) => ({ ...s, ran: { at: 1, ok: true, said: "2 points", input: "a", kind: s.kind } })) }));
  const given = workspaceText(made.at());
  const { doc, at } = page();
  at().openWorkspace(readWorkspace(given)!, true);
  const saved = workspaceText(at());
  expect(JSON.parse(saved)).toEqual(JSON.parse(given));
  expect(at().steps[0].ran).toMatchObject({ ok: true, said: "2 points" });
  const back = () => {
    doc.undo();
    expect(workspaceText(at())).toBe(saved);
  };
  const step = at().steps.find((s) => s.id === id)!;
  at().moveStep(id, step.x + 50, step.y - 20);
  expect(at().steps[0]).toMatchObject({ x: step.x + 50, y: step.y - 20 });
  back();
  at().moveSet(table, 10, 10);
  back();
  at().updateStep(id, { options: { title: "Energies" } });
  back();
  const had = [at().sets.length, at().steps.length];
  expect(at().placeProcedure({ sets: at().sets, steps: at().steps, wires: at().wires } as FlowParts, 900, 0)).not.toBeNull();
  expect([at().sets.length, at().steps.length]).toEqual(had.map((n) => 2 * n));
  back();
  at().removeStep(id, true);
  expect(at().steps).toEqual([]);
  back();
  at().removeSet(table, true);
  back();
  expect(at().jobsKept(at().steps[0])).toBe(false);
  expect([part("calculations"), part("workflow")]).toEqual([null, null]);
  expect(fetched).not.toHaveBeenCalled();
});

it("slides with their steps, a print frame and a column are opened, moved, copied, reordered, deleted, each undone and done again, and saved to the byte as with their part, which is neither there nor asked for", async () => {
  const fetched = vi.fn(() => new Promise<never>(() => {}));
  giveLater("presenting", fetched);
  const page = () => {
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    return { doc, at: store.getState };
  };
  const made = page();
  made.at().addBondedPair({ x: 0, y: 0 }, { x: 2, y: 0 });
  made.at().addBondedPair({ x: 60, y: 0 }, { x: 62, y: 0 });
  const [one, , two] = made.at().model.atoms.map((a) => ({ structure: a.id }));
  const [first, second] = [made.at().addSlide({ x: 0, y: 0, w: 32, h: 18 })!, made.at().addSlide({ x: 60, y: 0, w: 32, h: 18, around: true })!];
  made.at().addSlide({ x: 0, y: 90, w: 30, h: 42, paper: { size: "a4" } });
  made.at().addSlide({ x: 0, y: 160, w: 30, h: 20, paper: { width: 84 } });
  made.doc.edit("steps", (d) => changeToSlide(addSlideStep(d, first, { motion: "in", things: [one] }), second, { fade: 0.5, pairs: [{ from: one, into: two }] }));
  made.at().noteSlide(second, "Said here.");
  const given = workspaceText(made.at());
  expect(given).toContain("Said here.");
  /** All that is done with them on a page of their file: what the file would be after each, and again as each is undone and done again. */
  const way = (): string[] => {
    const { doc, at } = page();
    at().openWorkspace(readWorkspace(given)!, true);
    const out = [workspaceText(at())];
    const told = (act: () => unknown) => {
      act();
      out.push(workspaceText(at()));
      const [was, is] = out.slice(-2);
      expect(is).not.toBe(was);
      doc.undo();
      // (but the number the next thing would have: one taken back leaves its own unused)
      const numbered = (text: string) => text.replace(/"nextId":\d+/, "");
      expect(numbered(workspaceText(at()))).toBe(numbered(was));
      doc.redo();
      expect(workspaceText(at())).toBe(is);
    };
    told(() => at().updateSlide(first, { x: 5, y: -3 }));
    told(() => at().orderSlide(second, 0));
    // (what a copy takes of a slide with what lies on it, put down beside it)
    at().selectOnSlide(first);
    const { part: taken } = partTaken(at())!;
    expect(taken.slides).toHaveLength(1);
    told(() => at().pasteModel(centredAt(taken, { x: 0, y: 60 })));
    told(() => at().removeSlide(second));
    at().selectAll();
    told(() => at().deleteSelection());
    expect(at().slides).toEqual([]);
    return out;
  };
  const without = way();
  expect(JSON.parse(without[0])).toEqual(JSON.parse(given));
  expect(part("presenting")).toBeNull();
  expect(fetched).not.toHaveBeenCalled();
  await import("../../../../testing/slidesThere");
  expect(part("presenting")).not.toBeNull();
  expect(way()).toEqual(without);
});
