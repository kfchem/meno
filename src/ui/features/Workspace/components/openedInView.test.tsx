/**
 * What a file opened onto an empty page puts there is all in the view it
 * leaves (docs/WORKSPACE.md, *Putting things down*): through the parts that
 * move the view as the page has them - FitToContent2D told of a fit by the
 * canvas it is in, which hears of it from the page round it, PanZoom2D by the
 * store - and the frames that follow, on a canvas that draws nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { Part, PointerPage } from "../../../../test/pointerPage";
import { currentForm, RECORD } from "../../../../lib/fileForms";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, EditorProvider, storeOf, useEditor } from "../store";
import { readRecord } from "../utils/copyPaste";
import { processFileContent } from "../utils/io";
import { openGiven, putOpened, putStructure } from "../utils/readEach";
import type { Drawn } from "../store/types";
import FitToContent2D from "./FitToContent2D";
import { PanZoom2D } from "./PanZoom2D";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

type Store = ReturnType<typeof storeOf>;
const gone: (() => Promise<void>)[] = [];
let win: PointerPage;
beforeEach(() => {
  win = new PointerPage();
  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", Part);
});
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  vi.unstubAllGlobals();
});

/** A renderer that draws nothing, on `domElement`. */
function nothingDrawn(domElement: object): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

/** An empty page, 800 by 600 px at 20 px to a unit, its middle at 0, 0. */
async function page() {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const root = async () => {
    const box = Object.assign(win.part(), { querySelectorAll: () => [] });
    const part = Object.assign(win.part(box), { width: 800, height: 600 });
    const made = createRoot(part as never);
    await act(async () => void (await made.configure({ gl: nothingDrawn(part) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } })));
    gone.push(() => act(async () => void made.unmount()));
    return { made, state: () => _roots.get(part as never)!.store.getState() };
  };
  const [round, canvas] = [await root(), await root()];
  // (as Canvas does: what is in it drawn by a root of its own, given anew once the page round it has been)
  const Round = () => {
    const trigger = useEditor((s) => s.fitNonce);
    useLayoutEffect(() => {
      canvas.made.render(
        <EditorProvider tabId="t" document={doc}>
          <FitToContent2D trigger={trigger} />
          <PanZoom2D />
        </EditorProvider>,
      );
    });
    return null;
  };
  await act(async () => {
    round.made.render(
      <EditorProvider tabId="t" document={doc}>
        <Round />
      </EditorProvider>,
    );
  });
  let t = 0;
  /** Two seconds of frames: any move of the view done. */
  const rest = () => act(async () => {
    for (let k = 0; k < 120; k++) canvas.state().advance((t += 1 / 60));
  });
  await rest();
  const seen = () => {
    const cam = canvas.state().camera as THREE.OrthographicCamera;
    const { x, y } = cam.position;
    return { x0: x - 400 / cam.zoom, x1: x + 400 / cam.zoom, y0: y - 300 / cam.zoom, y1: y + 300 / cam.zoom, zoom: cam.zoom };
  };
  return { store, rest, seen, put: async (f: () => void) => (await act(async () => f()), await rest()) };
}

/** Two atoms 1.8 apart, and words far to their right: twenty capital Ms, their middle 30 units from the first atom. */
const drawing = readRecord(
  JSON.stringify({
    format: "meno-structure",
    version: currentForm(RECORD),
    bondPt: 28.8,
    labelPt: 20,
    atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: 1.8, y: 0, el: "C" }],
    bonds: [{ id: 1, a: 1, b: 2, order: 1 }],
    captions: [{ id: 1, x: 30, y: 2, text: "M".repeat(20), size: 20 }],
  }),
) as Drawn;
/** Half as wide as the words are, by hand: an M is 0.833 of the letters' size wide, so twenty at 20 pt are 333.2 pt, 1.8 units to 28.8 pt. */
const HALF = (0.833 * 20 * 20 * (1.8 / 28.8)) / 2;

describe("a file opened onto an empty page", () => {
  it.each([
    ["opened with Open", (store: Store) => putOpened(store, drawing, { x: 0, y: 0 }, true)],
    ["a canvas starts with", (store: Store) => openGiven(store, drawing)],
  ] as const)("a drawing's, %s, its words far to the right of its atoms: the words' whole box is in the view, and the atoms", async (_, open) => {
    const { store, put, seen } = await page();
    await put(() => open(store));
    const { model, captions } = store.getState();
    const [words] = captions;
    expect(words.x - model.atoms[0].x).toBeCloseTo(30, 6);
    const view = seen();
    expect(view.x1).toBeGreaterThan(words.x + HALF);
    expect(view.x0).toBeLessThan(model.atoms[0].x);
    // (as high as a line of 20 pt at most)
    expect(view.y1).toBeGreaterThan(words.y + 20 * (1.8 / 28.8));
    expect(view.y0).toBeLessThan(model.atoms[0].y);
    // (no closer to one side than to the other: what is there in the middle of the view)
    expect(view.x1 - (words.x + HALF)).toBeCloseTo(model.atoms[0].x - view.x0, 0);
  });

  it("a structure's: the view as it has been, its middle where the page's was", async () => {
    const { store, put, seen } = await page();
    const mol = ["", "  made up", "", "  3  2  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", "    1.5000    0.0000    0.0000 C   0  0", "    1.5000    1.5000    0.0000 O   0  0", "  1  2  1  0", "  2  3  1  0", "M  END", ""].join("\n");
    const result = await processFileContent("one.mol", mol, { id: "mol" } as never);
    await put(() => putStructure(store.getState(), result, { x: 0, y: 0 }, "opened"));
    const view = seen();
    expect([view.x0 + view.x1, view.y0 + view.y1]).toEqual([0, 0]);
    for (const a of store.getState().model.atoms) expect(a.x > view.x0 && a.x < view.x1 && a.y > view.y0 && a.y < view.y1).toBe(true);
  });
});
