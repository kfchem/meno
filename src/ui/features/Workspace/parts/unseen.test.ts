// What is not drawn is not selected with the rest (docs/ARCHITECTURE.md, *A part fetched when it is needed*): a conversation on a page that
// has none of what draws one is left by every gesture that takes all it comes over.
import { expect, it } from "vitest";
import { conversationsIn } from "../conversation/selected";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { give, type Doors } from "./registry";

it("Select all and Delete, a box and a lasso leave a conversation that is not drawn, and take one that is", () => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const at = () => store.getState();
  at().addConversation({ x0: 0, y0: 0, x1: 60, y1: 40 });
  at().addCaption("a word", 5, 5);
  const kept = at().conversations;
  expect(kept).toHaveLength(1);
  const round = [{ x: -1e4, y: -1e4 }, { x: 1e4, y: -1e4 }, { x: 1e4, y: 1e4 }, { x: -1e4, y: 1e4 }];
  const taken = () => [conversationsIn(kept, "box", [round[0], round[2]]), conversationsIn(kept, "lasso", round)];
  at().selectAll();
  expect([at().selCaptions.size, at().selConversations.size]).toEqual([1, 0]);
  at().deleteSelection();
  expect([at().captions, at().conversations]).toEqual([[], kept]);
  expect(taken()).toEqual([[], []]);
  give("conversations", { joinedThere: () => false } as unknown as Doors["conversations"]);
  at().selectAll();
  expect(at().selConversations.size).toBe(1);
  expect(taken()).toEqual([[kept[0].id], [kept[0].id]]);
});
