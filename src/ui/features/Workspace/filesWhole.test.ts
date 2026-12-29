/**
 * A workspace's file written and opened by a page alone (docs/ARCHITECTURE.md, *Files in any page*): where the shell adds nothing to what it
 * writes, the page puts what the workspace keeps into the file; and opened on a page with no tabs it takes the place of all there is, one step.
 */
import { expect, it } from "vitest";
import { readMenoFile } from "../../../lib/doc/menoFile";
import { workspaceIn } from "../../views/openFile";
import { createWorkspaceDocument } from "./document";
import { connectStoreToDocument, storeOf } from "./store";
import { openSaved } from "./utils/readEach";
import { keptNamedIn, workspaceFile } from "./utils/workspace";
import { piecesPutIn } from "./workflow/keptJobs";

const WORDS = "What was done.\nWhat was seen: 1 \u00c5.";

function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

async function written() {
  const { store } = page();
  store.getState().addCaption("free words", 0, 0);
  store.getState().addTexts([{ name: "notes.txt", text: WORDS }], { x: 20, y: 0 });
  const file = await workspaceFile(store.getState());
  return { file, whole: await piecesPutIn(file.bytes, [file]) };
}

it("the page puts the workspace's own files into it, each as it was, and what it lists is there", async () => {
  const { file, whole } = await written();
  const [bare, kept] = [file.bytes, whole].map((bytes) => readMenoFile(bytes, keptNamedIn));
  const [{ sha256, name }] = kept.files;
  expect([kept.files.length, name, bare.data(sha256), new TextDecoder().decode(kept.data(sha256)!)]).toEqual([1, "notes.txt", null, WORDS]);
  expect(kept.workspace).toBe(bare.workspace);
});

it("one no longer held is said, not left out unseen", async () => {
  const { file } = await written();
  await expect(piecesPutIn(file.bytes, [{ ...file, pending: file.pending.map((p) => ({ ...p, read: async () => null })) }])).rejects.toThrow("notes.txt could not be kept");
});

it("opened over a page it takes the place of all there is, one step to undo, its text read from its file", async () => {
  const { whole } = await written();
  const { doc, store } = page();
  store.getState().addCaption("before", 0, 0);
  const steps = doc.getState();
  expect(await openSaved(store, workspaceIn("whole.meno", whole)!, false)).toBeNull();
  const words = () => store.getState().captions.map((c) => c.text);
  expect([words(), store.getState().texts.map((t) => t.text)]).toEqual([["free words"], [WORDS]]);
  doc.undo();
  expect([words(), doc.getState().texts?.length ?? 0]).toEqual([["before"], steps.texts?.length ?? 0]);
});

it("what is no workspace is none, and one that does not read says so by its name", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  expect(workspaceIn("notes.txt", bytes("some words"))).toBeNull();
  expect(() => workspaceIn("cut.meno", bytes("PK cut short"))).toThrow(/^cut\.meno could not be read: /);
});
