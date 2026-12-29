// A document is never harmed by a part that is not there (docs/ARCHITECTURE.md, *A part fetched when it is needed*): a file with a
// conversation in it opened, worked on and saved with the conversations' part never fetched.
import { expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import type { Said } from "../conversation/types";
import { connectStoreToDocument, createEditorStore } from "../store";
import { readWorkspace, workspaceText } from "../utils/workspace";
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
