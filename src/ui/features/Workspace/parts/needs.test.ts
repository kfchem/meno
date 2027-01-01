// What a document needs of the parts with a door before it is shown (./needs): nothing of what a page was given comes later than the rest.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { SRC } from "../../../../testing/importsReached";
import { EVERY_PART, partsHere } from "../pageParts";
import { page } from "../../../../lib/platform/page";
import { allThere, needsOf, PartLost } from "./needs";
import { giveLater, type Doors } from "./registry";
import { createEditorStore } from "../store";

const asked: { come: (door: Doors["conversations"]) => void; fail: (why: unknown) => void }[] = [];
beforeEach(() => {
  asked.length = 0;
  giveLater("conversations", () => new Promise((come, fail) => asked.push({ come, fail })));
});

const bare = createWorkspaceDocument().getState();
const talked = (() => {
  const doc = createWorkspaceDocument();
  createEditorStore(doc).getState().addConversation({ x0: 0, y0: 0, x1: 60, y1: 40 });
  return doc.getState();
})();

it("a document needs the parts that draw what it holds, of those the page has", () => {
  expect(talked.conversations).toHaveLength(1);
  expect(needsOf(bare, EVERY_PART)).toEqual([]);
  expect(needsOf(talked, EVERY_PART)).toEqual(["conversations"]);
  // (a text, on a page given without the column too: its sheet is drawn there; a PDF, where it is read in the column)
  expect(needsOf({ ...bare, texts: [{ id: 1, name: "a.txt", text: "a", at: { x: 0, y: 0 } }] }, new Set(["drawing"]))).toEqual(["column"]);
  const pdf = { id: 1, name: "a.pdf", sha256: "a", pages: [[600, 800]], page: 0, x: 0, y: 0 } as unknown as NonNullable<typeof bare.pdfs>[number];
  expect([needsOf({ ...bare, pdfs: [pdf] }, EVERY_PART), needsOf({ ...bare, pdfs: [{ ...pdf, reading: { at: 0, zoom: 1 } }] }, EVERY_PART)]).toEqual([[], ["column"]]);
  // (a set or a step, on a page given without the steps too: it is drawn there)
  const flowed = (() => {
    const doc = createWorkspaceDocument();
    const st = createEditorStore(doc).getState();
    st.addSet({ x0: 0, y0: -8, x1: 8, y1: 0 });
    const set = doc.getState();
    st.addStep("filter", "meno", 20, 0);
    return [set, { ...doc.getState(), sets: [] }];
  })();
  expect(flowed.map((d) => [d.sets!.length, d.steps?.length ?? 0])).toEqual([[1, 0], [0, 1]]);
  for (const doc of flowed) expect(needsOf(doc, new Set(["drawing"]))).toEqual(["workflow"]);
  // (a slide or a print frame, on a page given without the slides too: it is drawn there)
  const framed = [{}, { paper: { size: "a4" as const } }].map((of) => {
    const doc = createWorkspaceDocument();
    createEditorStore(doc).getState().addSlide({ x: 0, y: 0, w: 32, h: 18, ...of });
    return doc.getState();
  });
  for (const doc of framed) expect(needsOf(doc, new Set(["drawing"]))).toEqual(["presenting"]);
  // (a browser's page has no conversations: kept, not drawn, and nothing asked for)
  expect(needsOf(talked, partsHere("all", page()))).toEqual([]);
  expect(needsOf(talked, partsHere("drawing"))).toEqual([]);
});

it("it is shown once all it needs is there: at once where it needs nothing, and not at all where a part does not come, asked for again by the next", async () => {
  await allThere(bare, EVERY_PART);
  expect(asked).toHaveLength(0);
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
  const lost = allThere(talked, EVERY_PART);
  asked[0].fail("no file");
  await expect(lost).rejects.toBeInstanceOf(PartLost);
  await expect(lost).rejects.toMatchObject({ code: "part", message: "A part of Meno could not be loaded, so the structure is not shown." });
  expect(warned).toHaveBeenCalledWith("no file");
  let shown = false;
  const there = allThere(talked, EVERY_PART).then(() => void (shown = true));
  await new Promise((r) => setTimeout(r));
  expect([asked.length, shown]).toEqual([2, false]);
  asked[1].come({} as Doors["conversations"]);
  await there;
  expect(shown).toBe(true);
});

it("the page that is not Meno's waits for them before anything of it is drawn", () => {
  const editor = readFileSync(join(SRC, "web/workspace/editor.tsx"), "utf8");
  const at = (words: string) => editor.indexOf(words);
  expect(at("await allThere(doc.getState(), partsHere(parts));")).toBeGreaterThan(at("openStructure("));
  expect(at("createRoot(inner)")).toBeGreaterThan(at("await allThere("));
});
