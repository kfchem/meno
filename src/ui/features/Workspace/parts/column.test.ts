// Texts and their column asked for before their part (./column) has come: kept and then done, once; not to be had, nothing is done and the page says so.
import { beforeEach, expect, it, vi } from "vitest";
import "../../../../test/pluginsInPlace";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, storeOf } from "../store";
import { putSheets } from "../utils/putRows";
import { openSaved, readOne } from "../utils/readEach";
import { sheetOfText } from "../utils/textSheets";
import { workspaceText } from "../utils/workspace";
import { saidOn } from "./asked";
import { giveLater, type Doors } from "./registry";

const LOST = "Texts and tables: a part of Meno could not be loaded, so nothing was done. Try again to load it once more.";
const SHOWN = "A part of Meno could not be loaded, so the structure is not shown.";
const MD = "# What was done\n\nStirred for **two** hours.\n";

const asked: { come: (door: Doors["column"]) => void; fail: (why: unknown) => void }[] = [];
const settled = () => new Promise((r) => setTimeout(r, 20));
const refuse = async () => {
  asked.pop()!.fail("no file");
  await settled();
};

beforeEach(() => {
  asked.length = 0;
  giveLater("column", () => new Promise((come, fail) => asked.push({ come, fail })));
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const pageOf = () => {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const said: string[] = [];
  saidOn(store, (words) => said.push(words));
  return { doc, store, said, st: store.getState };
};

// (one after another: the part comes in the last, and is there from then on)
it("a new text and the slides' steps are not begun where the part cannot be had, the page says so, and the next asks anew", async () => {
  const { doc, said, st } = pageOf();
  const before = doc.getState();
  st().newText({ x: 0, y: 0 });
  st().showStepList(true);
  expect(asked).toHaveLength(1);
  await refuse();
  expect(said).toEqual([LOST, LOST]);
  expect(doc.getState()).toBe(before);
  expect([st().textsOpen, st().stepListShown, st().textToWrite]).toEqual([false, false, null]);
  st().showStepList(false);
  expect(asked).toHaveLength(0);
  st().newText({ x: 0, y: 0 });
  expect(asked).toHaveLength(1);
  await refuse();
});

it("a text's file is not put down where the part cannot be had, and says why; a workspace that holds one is not opened", async () => {
  const { doc, store } = pageOf();
  const read = readOne(new File([MD], "notes.md"));
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  await refuse();
  expect(await read).toMatchObject({ kind: "failed", name: "notes.md", error: { message: LOST } });

  const before = doc.getState();
  const opened = openSaved(store, workspaceText({ ...pageOf().st(), texts: [{ id: 1, name: "a.txt", text: "as it is", at: { x: 0, y: 0 } }] }, undefined, ["a".repeat(64)]), true).catch((e: Error) => e.message);
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  await refuse();
  expect(await opened).toBe(SHOWN);
  expect(doc.getState()).toBe(before);
});

it("kept meanwhile, what was asked is done once as the part comes, in its order: a file's text on the page as large as it is formatted, a new one to be written in", async () => {
  const { doc, store, said, st } = pageOf();
  const reading = readOne(new File([MD], "notes.md")).then((read) => {
    if (read.kind !== "text") throw new Error(read.kind);
    putSheets(store, [{ name: read.file.name, text: read.text, markdown: true }], { x: 0, y: 0 });
  });
  await vi.waitFor(() => expect(asked).toHaveLength(1));
  st().newText();
  expect(doc.getState().texts ?? []).toEqual([]);
  // (its lines as they are written, till what sets them formatted is there: nothing is asked for by measuring it)
  const lines = sheetOfText({ text: MD, markdown: true });
  expect(lines.md).toBeUndefined();
  const { column } = await import("./column");
  asked[0].come(column);
  await reading;
  expect(asked).toHaveLength(1);
  expect(doc.getState().texts!.map((t) => t.name)).toEqual(["Untitled.txt", "notes.md"]);
  expect(sheetOfText(doc.getState().texts![1]).md).toBeDefined();
  expect(sheetOfText(doc.getState().texts![1]).w).not.toBe(lines.w);
  expect([st().textsOpen, st().textShown === doc.getState().texts![1].id, st().textToWrite === doc.getState().texts![0].id]).toEqual([true, true, true]);
  expect(said).toEqual([]);
  // (there now: done as it is asked, in the same turn, as in the app)
  st().showStepList(true);
  expect(st().stepListShown).toBe(true);
}, 30_000);
