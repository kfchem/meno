/**
 * What is placed on the page by something that moves (PagePlaced): drawn while it is given, by its key - one key at a time for one thing.
 * Drawn into a scene without WebGL, the words it gives counted.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider } from "../store";
import { createWorkspaceDocument } from "../document";
import type { PageText } from "./texts";
import PagePlaced, { usePlaced } from "./PagePlaced";
import type { SeenBox } from "../components/keepInView";

const words = vi.hoisted(() => ({ layers: [] as { text: string }[][] }));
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
vi.mock("./PageHits", () => ({ usePageHits: () => {} }));
vi.mock("../components/PageTip", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0)) await f();
  words.layers.length = 0;
});

const ANCHOR = new THREE.Object3D();
/** What of the page was in view, each time the chip was drawn. */
const seen: (SeenBox | null)[] = [];
/** A chip saying `says`, under the key `k`; none, where it says nothing. */
function Chip({ k, says }: { k: string; says: string | null }) {
  usePlaced(says == null ? null : { key: k, anchor: ANCHOR, draw: (at, view) => (seen.push(view.seen ?? null), { shapes: [], texts: [{ key: k, x: at.x, y: at.y, text: says } as unknown as PageText] }) });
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
    await act(async () => _roots.get(canvas)!.store.getState().advance(1, true));
    return words.layers[words.layers.length - 1].map((t) => t.text);
  };
}

describe("a thing placed on the page", () => {
  it("whose key becomes another - a stack's chip, as its stack shows its next - stands there once, and is gone with it", async () => {
    const put = await page();
    expect(await put({ k: "stack:1", says: "1 / 3" })).toEqual(["1 / 3"]);
    expect(await put({ k: "stack:2", says: "2 / 3" })).toEqual(["2 / 3"]);
    expect(await put(null)).toEqual([]);
  });

  it("is gone while it gives nothing, and back as it gives something", async () => {
    const put = await page();
    await put({ k: "a", says: "here" });
    expect(await put({ k: "a", says: null })).toEqual([]);
    expect(await put({ k: "a", says: "again" })).toEqual(["again"]);
  });

  it("is told what of the page is in view as it is drawn, to find its room there", async () => {
    const put = await page();
    await put({ k: "a", says: "here" });
    // (a camera at the page's middle, a pixel a unit)
    expect(seen[seen.length - 1]).toEqual({ x0: -400, x1: 400, y0: -300, y1: 300 });
  });
});
