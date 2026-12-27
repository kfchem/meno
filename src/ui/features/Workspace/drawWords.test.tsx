/**
 * *Draw as structure* on the menu of words on the page (docs/EDITOR-2D.md, *Text*; utils/drawWords): the field Space pressed twice opens,
 * beside the words, with them in it, and entered once - one reading of names and SMILES, the field's; nothing goes out by itself.
 */
import { container, FakeNode } from "../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "./document";
import QuickAdd from "./QuickAdd";
import { connectStoreToDocument, createEditorStore } from "./store";
import type { Model } from "./store/types";
import { styleOf } from "../../../lib/chem/style";
import { editorLayoutOptions } from "./layoutOptions";
import { captionBox } from "./utils/extent";
import { drawWordsOffered, wordsForField } from "./utils/drawWords";
import { putDownSmiles } from "./utils/quickAddSmiles";
import { structureFromSmiles } from "./chem/fromSmiles";
import { resolve } from "./chem/resolve";

// (a plugin that looks names up, where a test asks for one; and what it is sent)
const online = vi.hoisted(() => ({ takes: "", sent: [] as string[] }));
vi.mock("./chem/nameLookup", async (own) => ({
  ...(await own<object>()),
  fitting: (text: string) => (online.takes && text.trim() === online.takes ? [{ id: "names", name: "A service", roles: [] }] : []),
}));
vi.mock("./quickAddSmiles", async (own) => ({ ...(await own<object>()), sendLookUp: async (name: string) => void online.sent.push(name) }));

const none = () => {};
let root: Root;
let host: FakeNode;
beforeEach(() => {
  host = container();
  // (its rows of readings brought into view as they are chosen: nothing to scroll here)
  vi.stubGlobal("HTMLElement", class {});
  Object.defineProperty(FakeNode.prototype, "children", { configurable: true, get: () => [] });
  root = createRoot(host as unknown as Element);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  delete (FakeNode.prototype as { children?: unknown }).children;
});
const all = (n: FakeNode): FakeNode[] => [n, ...n.childNodes.flatMap(all)];

/** The card's own style: one not seen lets the pointer through. */
const card = () => all(host).find((n) => n.attributes.role === "toolbar")!.style;
const isSeen = () => card().pointerEvents !== "none";

/** The field opened with `given`: what it drew by a SMILES, what by a name of the dictionary, and what it shows. */
async function opened(given?: string, refuse?: string, drawing?: Promise<void>) {
  const [smiles, named] = [vi.fn(async (_: string) => (refuse ? Promise.reject(new Error(refuse)) : drawing)), vi.fn(async (_: string) => {})];
  await act(async () => {
    root.render(<QuickAdd x={400} y={300} within={{ width: 800, height: 600 }} steps={[]} typed given={given} onChoose={none} onChain={none} onArrow={none} onShape={none} onSmiles={smiles} onNamed={named} onFound={online.takes ? async () => {} : undefined} onStep={none} onClose={none} />);
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 20));
  });
  return { smiles: smiles.mock.calls.map((c) => c[0]), named: named.mock.calls.map((c) => c[0]), field: String((all(host).find((n) => n.nodeName === "INPUT") as unknown as { value: string }).value), says: host.textContent ?? "" };
}

function pageWith(text: string) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), captions: [{ id: 7, x: 0, y: 0, text }] as never, nextId: 100 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}
const canvas = (at: { x: number; y: number }) => ({ x: 400 + at.x, y: 300 - at.y, within: { width: 800, height: 600 } });

describe("the field opened with words", () => {
  it("reads them once, as typed and entered: a SMILES drawn, a name of the dictionary drawn from it", async () => {
    expect(await opened("CC(=O)OC")).toMatchObject({ smiles: ["CC(=O)OC"], named: [], field: "CC(=O)OC" });
  });

  it("draws a name the dictionary has without asking anything of anyone", async () => {
    const r = await opened("DMAP");
    expect([r.smiles, r.named]).toEqual([[], ["DMAP"]]);
  });

  it("draws a peptide's line of symbols from its SMILES", async () => {
    const r = await opened("H-Ala-Gly-OH");
    expect([r.smiles.length, r.named]).toEqual([1, []]);
    expect(resolve(r.smiles[0], "molecule").readings[0]).toMatchObject({ as: "smiles", formula: "C5H10N2O3" });
  });

  it("takes one-letter symbols alone, which may be a name, for no peptide by itself: EDTA waits for Enter", async () => {
    const r = await opened("EDTA");
    expect([r.smiles, r.named, r.field]).toEqual([[], [], "EDTA"]);
  });

  it("nor where a plugin looks names up: TNT waits, and is not sent", async () => {
    online.takes = "TNT";
    const name = await opened("TNT").finally(() => (online.takes = ""));
    expect([name.smiles, name.named, name.field, online.sent]).toEqual([[], [], "TNT", []]);
  });

  it("takes none of several readings by itself: NBS waits for the choice", async () => {
    const r = await opened("NBS");
    expect([r.smiles, r.named, r.field]).toEqual([[], [], "NBS"]);
    expect(r.says).toContain("N-bromosuccinimide");
  });

  it("sends no name out by itself: one only a look-up reads waits for Enter", async () => {
    online.takes = "strychnine";
    const r = await opened("strychnine").finally(() => (online.takes = ""));
    expect([r.smiles, r.named, r.field, online.sent]).toEqual([[], [], "strychnine", []]);
  });

  it("says what cannot be read as the field says it, the words still in it", async () => {
    vi.spyOn(console, "warn").mockImplementation(none);
    const r = await opened("CC(C", "It could not be laid out.");
    expect([r.smiles, r.field]).toEqual([["CC(C"], "CC(C"]);
    expect(r.says).toContain("It could not be laid out.");
  });

  it("opened by Space twice, enters nothing", async () => {
    expect(await opened()).toMatchObject({ smiles: [], named: [], field: "" });
    expect(isSeen()).toBe(true);
  });

  it("is not seen where the words are drawn at once, nor eased in and out again", async () => {
    await opened("CC(=O)OC");
    expect([isSeen(), card().opacity]).toEqual([false, 0]);
  });

  it("is seen where there is something to say or to choose from, or once drawing takes more than a moment", async () => {
    vi.spyOn(console, "warn").mockImplementation(none);
    await opened("NBS");
    expect(isSeen()).toBe(true);
    await act(async () => root.unmount());
    root = createRoot(host as unknown as Element);
    await opened("CC(C", "It could not be laid out.");
    expect(isSeen()).toBe(true);
    await act(async () => root.unmount());
    root = createRoot(host as unknown as Element);
    // (how long it has been going is told by the window's clock)
    Object.assign(window, { setInterval, clearInterval });
    await opened("CC(=O)OCC", undefined, new Promise(none));
    expect(isSeen()).toBe(false);
    await act(async () => void (await new Promise((r) => setTimeout(r, 650))));
    expect(isSeen()).toBe(true);
  });

  it("stands beside the words, from their right edge on; opened by Space twice, about its point", async () => {
    await opened("NBS");
    expect(parseFloat(card().left)).toBeGreaterThan(400);
    await act(async () => root.unmount());
    root = createRoot(host as unknown as Element);
    await opened();
    expect(parseFloat(card().left)).toBeLessThan(400);
  });
});

describe("Draw as structure, on words", () => {
  it("opens the field with the words on one line, beside them; none for no words, or empty ones", () => {
    expect(wordsForField("  ethyl\nacetate ")).toBe("ethyl acetate");
    // (a SMILES broken over two lines, the break none of it; two SMILES on two lines are two)
    expect(wordsForField("CC(=O)Oc1cccc\nc1C(=O)O\n")).toBe("CC(=O)Oc1ccccc1C(=O)O");
    expect(wordsForField("CCO\nCCN")).toBe("CCO CCN");
    const { store } = pageWith("CCO");
    drawWordsOffered(store, 7, canvas)!();
    const q = store.getState().quickAdd!;
    expect(q).toMatchObject({ typed: true, given: "CCO", aim: { at: q.at }, within: { width: 800, height: 600 } });
    expect(q.at.x).toBeGreaterThan(0);
    // (the field from the words' right edge on, what is drawn past it)
    const words = captionBox(store.getState().captions[0], editorLayoutOptions(styleOf(store.getState().docStyle)));
    expect(q.x).toBeCloseTo(400 + words.x1, 6);
    expect(q.at.x).toBeGreaterThan(words.x1);
    expect(q.at.y).toBeCloseTo(0, 6);
    expect(drawWordsOffered(store, 8, canvas)).toBeUndefined();
    expect(drawWordsOffered(pageWith(" ").store, 7, canvas)).toBeUndefined();
  });

  it("draws beside the words, which stay, in one step to undo", async () => {
    const { doc, store } = pageWith("CC(=O)OCC");
    drawWordsOffered(store, 7, canvas)!();
    const q = store.getState().quickAdd;
    expect(putDownSmiles(store, q, (await structureFromSmiles(q!.given!)) as Model)).toBe(true);
    const st = store.getState();
    expect([st.model.atoms.length, st.captions.map((c) => c.text), st.quickAdd, doc.history().undoDepth]).toEqual([6, ["CC(=O)OCC"], null, 1]);
    // (ten characters about the page's middle: nothing of the drawing on them)
    expect(Math.min(...st.model.atoms.map((a) => a.x))).toBeGreaterThan(0);
    doc.undo();
    expect([store.getState().model.atoms, store.getState().captions.length]).toEqual([[], 1]);
  });
});
