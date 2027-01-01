/**
 * What is placed on the page by something that moves (PagePlaced): drawn while it is given, by its key - one key at a time for one thing.
 * Drawn into a scene without WebGL, the words it gives counted.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, useEditor, useEditorStore, type EditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { PageText } from "./texts";
import type { Region } from "./hits";
import PagePlaced, { usePlaced } from "./PagePlaced";
import type { SeenBox } from "../components/keepInView";

const words = vi.hoisted(() => ({ layers: [] as { text: string; opacity?: number }[][] }));
vi.mock("./PageTexts", () => ({
  default: ({ items, order }: { items: { text: string }[]; order: number }) => {
    // (the page's own layer: what is raised over it holds nothing here)
    if (order < 50) words.layers.push(items);
    return null;
  },
}));
vi.mock("./PageShapes", async (whole) => ({ ...(await whole<object>()), PAGE_GL_ORDER: 40, default: () => null }));
vi.mock("./PagePolys", () => ({ default: () => null }));
vi.mock("./PageIcons", () => ({ default: () => null }));
const hits = vi.hoisted(() => ({ now: [] as readonly { key: string }[] }));
vi.mock("./PageHits", () => ({ usePageHits: (regions: readonly { key: string }[]) => void (hits.now = regions) }));
vi.mock("../components/PageTip", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0)) await f();
  words.layers.length = 0;
  vi.restoreAllMocks();
});

let store: EditorStore;
/** A page that has nothing of what was placed on the one before. */
const GONE_ON = "another without it";
const ANCHOR = new THREE.Object3D();
/** What of the page was in view, each time the chip was drawn. */
const seen: (SeenBox | null)[] = [];
/** A chip saying `says`, under the key `k`; none, where it says nothing. */
function Chip({ k, says }: { k: string; says: string | null }) {
  store = useEditorStore();
  const goes = useEditor((s) => s.pageKey === GONE_ON);
  usePlaced(says == null || goes ? null : { key: k, anchor: ANCHOR, eased: "whole", draw: (at, view) => (seen.push(view.seen ?? null), { shapes: [], regions: [{ key: k } as unknown as Region], texts: [{ key: k, x: at.x, y: at.y, text: says } as unknown as PageText] }) });
  return null;
}

/** The words on the page once `chip` stands there. */
async function page() {
  const none = () => undefined;
  const gl = { render: none, getPixelRatio: () => 1, setPixelRatio: none, setSize: none, domElement: {}, shadowMap: {}, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  const canvas = { style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const document = createWorkspaceDocument();
  await act(async () => root.configure({ gl: gl as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true }));
  gone.push(() => act(async () => void root.unmount()));
  return async (chip: { k: string; says: string | null } | null) => {
    await act(async () => void root.render(<EditorProvider tabId="t" document={document}><PagePlaced>{chip ? <Chip key="chip" {...chip} /> : null}</PagePlaced></EditorProvider>));
    await frame();
    return words.layers[words.layers.length - 1].map((t) => t.text);
  };
}
/** How strong each of the words drawn last is, and a frame more, a sixtieth of a second on. */
const strong = () => words.layers[words.layers.length - 1].map((t) => [t.text, Math.round((t.opacity ?? 1) * 1000) / 1000]);
const frame = async () => {
  const st = [..._roots.values()].pop()!.store.getState();
  await act(async () => st.advance(st.clock.elapsedTime + 1 / 60, true));
};
/** The page another than it was opened: its molecules changed, as an edit, an undo or a step's results change them. */
const edited = () => act(async () => store.setState({ molecules3d: [] }));
/** As many frames as one takes to go, and more. */
const gonePast = async () => {
  for (let k = 0; k < 12; k++) await frame();
};
/** A while gone by. */
const aWhile = () => vi.spyOn(performance, "now").mockReturnValue(performance.now() + 1000);

describe("a thing placed on the page", () => {
  it("whose key becomes another - a stack's chip, as its stack shows its next - stands there once, and is gone with it", async () => {
    const put = await page();
    expect(await put({ k: "stack:1", says: "1 / 3" })).toEqual(["1 / 3"]);
    expect(await put({ k: "stack:2", says: "2 / 3" })).toEqual(["2 / 3"]);
    await put(null);
    await gonePast();
    expect(strong()).toEqual([]);
  });

  it("is gone while it gives nothing, and back as it gives something", async () => {
    const put = await page();
    await put({ k: "a", says: "here" });
    await put({ k: "a", says: null });
    await gonePast();
    expect(strong()).toEqual([]);
    expect(await put({ k: "a", says: "again" })).toEqual(["again"]);
  });

  it("is told what of the page is in view as it is drawn, to find its room there", async () => {
    const put = await page();
    await put({ k: "a", says: "here" });
    // (a camera at the page's middle, a pixel a unit)
    expect(seen[seen.length - 1]).toEqual({ x0: -400, x1: 400, y0: -300, y1: 300 });
  });

  it("comes and goes evenly, the same share in every frame, and takes the pointer from the first till it goes", async () => {
    const put = await page();
    await put({ k: "a", says: null });
    await edited();
    await put({ k: "a", says: "1 / 3" });
    const share = 1 / 60 / 0.16;
    const from = strong()[0][1] as number;
    expect(from).toBeLessThanOrEqual(0.105);
    expect(hits.now).toHaveLength(1);
    for (let k = 1; k <= 3; k++) {
      await frame();
      expect(strong()[0][1]).toBeCloseTo(from + k * share, 2);
    }
    for (let k = 0; k < 8; k++) await frame();
    expect(strong()).toEqual([["1 / 3", 1]]);
    await put(null);
    const to = strong()[0][1] as number;
    expect(to).toBeGreaterThan(0.89);
    expect(hits.now).toHaveLength(0);
    for (let k = 1; k <= 3; k++) {
      await frame();
      expect(strong()[0][1]).toBeCloseTo(to - k * share, 2);
    }
    // (put back in the middle of it: on from as strong as it is drawn)
    const now = strong()[0][1] as number;
    await put({ k: "a", says: "1 / 3" });
    expect(strong()).toHaveLength(1);
    expect(Math.abs((strong()[0][1] as number) - now)).toBeLessThan(0.11);
    await put(null);
    for (let k = 0; k < 12; k++) await frame();
    expect(strong()).toEqual([]);
  });

  it("whose key becomes another while the page is looked at stays as strong as it is, and stands there once", async () => {
    const put = await page();
    await put({ k: "stack:1", says: "1 / 3" });
    await edited();
    await put({ k: "stack:2", says: "2 / 3" });
    expect(strong()).toEqual([["2 / 3", 1]]);
  });

  it("is there at once with the page it is on", async () => {
    const put = await page();
    await put({ k: "a", says: "here" });
    expect(strong()).toEqual([["here", 1]]);
  });

  it("is there at once with the page it is on however late it comes, and eased once the page is changed", async () => {
    const put = await page();
    await put({ k: "a", says: null });
    aWhile();
    await put({ k: "a", says: "late" });
    expect(strong()).toEqual([["late", 1]]);
    await put({ k: "b", says: null });
    await gonePast();
    await edited();
    await put({ k: "b", says: "made" });
    expect(strong()[0][1]).toBeLessThan(0.2);
  });

  it("is gone at once with the page it was on, in the middle of its going too", async () => {
    const put = await page();
    await put({ k: "a", says: "1 / 3" });
    aWhile();
    await put({ k: "a", says: null });
    await frame();
    expect(strong()[0][0]).toBe("1 / 3");
    await act(async () => store.setState({ pageKey: "another" }));
    await frame();
    expect(strong()).toEqual([]);
  });

  it("is gone at once as another page is opened without it", async () => {
    const put = await page();
    await put({ k: "a", says: "1 / 3" });
    await act(async () => store.setState({ pageKey: GONE_ON }));
    await frame();
    expect(strong()).toEqual([]);
  });
});
