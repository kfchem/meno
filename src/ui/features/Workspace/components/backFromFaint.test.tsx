import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act, useLayoutEffect } from "react";
import { _roots, advance, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { goneOf } from "../conversation/changesSaid";
import { DrawnLayoutProvider } from "./DrawnLayout";
import { useDrawnLayout, type DrawnLayout } from "./drawnLayoutContext";
import { strengthOf } from "../utils/appear";
import type { TextItem } from "../../../../lib/chem/layout2d";
import type { Drawn } from "../store/types";
import ConversationGone2D from "./ConversationGone2D";
import { useWayWith } from "./wayWith";

// What a conversation deleted is drawn faint while it waits (./ConversationGone2D). Discarded, it is the page's again: drawn faint where
// it was till its letters are set, then from as faint as that to whole, at its size all the way - through the real provider, the real
// faint drawing and the canvas's own frames, each told by what it shows. Its letters are asked for as the labels ask, in the commit that
// brings it back, and drawn a few frames later.

// (the letters of the faint drawing: what they are, and how strong)
vi.mock("./Labels2D", async () => {
  const { createElement } = await import("react");
  const Letters = ({ texts, opacity }: { texts: readonly TextItem[]; opacity?: { current: number } }) => createElement("group", { userData: { texts, opacity } });
  return { Texts2D: Letters, WholeTexts2D: Letters };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const FAINT = 0.28;

/** A renderer that draws nothing, but tells each time it is asked to draw a frame. */
function counted(onFrame: () => void): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const domElement = { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  return new Proxy({ render: onFrame, getPixelRatio: () => 1, domElement, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

/** Made up: an amine, and a chloride that stays as the amine is deleted, and "a word" by it. */
const drawing = {
  atoms: [
    { id: 1, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 2, x: 1.3, y: 0.75, r: 0.9, el: "C" },
    { id: 3, x: 2.6, y: 0, r: 0.9, el: "N" },
    { id: 4, x: 20, y: 0, r: 0.9, el: "C" },
    { id: 5, x: 21.3, y: 0.75, r: 0.9, el: "Cl" },
  ],
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
    { id: 3, a: 4, b: 5, order: 1 },
  ],
  arrows: [],
  pluses: [],
} as unknown as Drawn;

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  vi.restoreAllMocks();
});

/** What a frame showed of what was deleted: how strong the page draws it, how large, and how strong the faint drawing does - its letters, and the words by it; naught, not at all. */
type Shown = { page: number; size: number; faint: number; words: number; pageWords: number };

/** A page with the drawing on it and in view; `slow`, how many frames letters asked for take. */
async function page(slow: number) {
  let wall = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => wall);
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  await act(async () => {
    st().pasteModel(drawing);
    st().addCaption("a word", 1.3, -3);
  });
  const ids = doc.getState().model.atoms.map((a) => a.id);
  const amine = ids.slice(0, 3);
  wall += 20000;
  const latest: { drawn?: DrawnLayout; way?: ReturnType<ReturnType<typeof useWayWith>> } = {};
  /** The labels as they ask for their letters: those of an atom new to the drawing, in the commit that brings it. */
  let due = Infinity;
  let had = new Set<number>();
  let frames = 0;
  function Seen() {
    const drawn = useDrawnLayout();
    const wayWith = useWayWith();
    useLayoutEffect(() => {
      latest.drawn = drawn;
      latest.way = wayWith(`caption:${st().captions[0]?.id}`, { x: 0, y: 0 });
      const now = new Set(drawn.atoms.map((a) => a.id));
      const labels = drawn.atoms.filter((a) => a.el !== "C" && !had.has(a.id)).map((a) => a.id);
      had = now;
      if (!labels.length || !slow) return;
      due = frames + slow;
      drawn.letters!.set(new Set(labels));
    });
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const seen: Shown[] = [];
  const three = () => (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene } } }>).get(canvas)!.store.getState();
  const onFrame = () => {
    const d = latest.drawn!;
    const n = d.atoms.find((a) => a.id === amine[2]);
    const shown: Shown = { page: n && !d.leaving?.has(n.id) ? strengthOf(n.id, d.growing, d.held) : 0, size: n?.magnified ?? 1, faint: 0, words: 0, pageWords: st().captions.length ? (latest.way?.strength ?? 1) : 0 };
    three().scene.traverse((o) => {
      const { texts, opacity } = o.userData as { texts?: readonly TextItem[]; opacity?: { current: number } };
      if (!texts?.length || !opacity) return;
      if (texts.some((t) => t.text === "a word" || t.text === "a")) shown.words = opacity.current;
      else shown.faint = opacity.current;
    });
    seen.push(shown);
  };
  await act(async () => {
    await root.configure({ gl: counted(onFrame) as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutProvider>
          <Seen />
          <ConversationGone2D />
        </DrawnLayoutProvider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  let t = 0;
  const frame = async (n = 1) => {
    for (let i = 0; i < n; i++) {
      t += 1 / 60;
      wall += 1000 / 60;
      frames++;
      if (frames >= due) {
        due = Infinity;
        await act(async () => latest.drawn!.letters!.set(new Set()));
      }
      await act(async () => void advance(t, true, three() as never));
    }
  };
  await frame(10);
  /** The amine and the word deleted by a conversation, its change waiting; then a second gone by. */
  const deleted = async () => {
    const was = doc.getState();
    await act(async () => {
      doc.edit("a deletion", (d) => ({ ...d, model: { atoms: d.model.atoms.filter((a) => !amine.includes(a.id)), bonds: d.model.bonds.filter((b) => !amine.includes(b.a)) }, captions: [] }));
      store.setState({ talking: { 1: { running: false, changed: "1", gone: goneOf(was as never, doc.getState() as never) } } as never });
    });
    await frame(60);
  };
  /** Taken back, the change waiting no more - or, by an undo of the person's own, waiting on. */
  const discarded = async (waits = false) => {
    await act(async () => {
      doc.undo();
      if (!waits) store.setState({ talking: { 1: { running: false } } as never });
    });
  };
  return { st, store, doc, frame, seen, deleted, discarded };
}

describe("what a conversation deleted, discarded", () => {
  for (const [slow, waits] of [[0, false], [3, false], [20, false], [3, true]] as const) {
    it(`goes from faint to whole where it stood, never out of view nor small, its letters ${slow} frames on their way${waits ? ", an undo's as well" : ""}`, async () => {
      const { frame, seen, deleted, discarded } = await page(slow);
      await deleted();
      expect(seen[seen.length - 1]).toMatchObject({ page: 0, faint: FAINT, words: FAINT, pageWords: 0 });
      const from = seen.length;
      await discarded(waits);
      await frame(45);
      // (by one drawing or the other in every frame, never by both, and no fainter than it was)
      const back = seen.slice(from);
      for (const s of back) {
        expect(Math.min(s.page, s.faint)).toBe(0);
        expect(Math.max(s.page, s.faint)).toBeGreaterThan(FAINT - 1e-6);
        expect(Math.min(s.pageWords, s.words)).toBe(0);
        expect(Math.max(s.pageWords, s.words)).toBeGreaterThan(FAINT - 1e-6);
        expect(s.size).toBe(1);
      }
      // (stronger from frame to frame, by no more than a fifth of the way at once - 0.28, 0.5, 0.65 ... - and there in the time a put-down takes)
      const strong = back.map((s) => Math.max(s.page, s.faint));
      for (let i = 1; i < strong.length; i++) {
        expect(strong[i]).toBeGreaterThanOrEqual(strong[i - 1] - 1e-9);
        expect(strong[i] - strong[i - 1]).toBeLessThan(0.25);
      }
      expect(strong.findIndex((s) => s === 1)).toBeLessThanOrEqual(slow + 16);
      expect(seen[seen.length - 1]).toEqual({ page: 1, size: 1, faint: 0, words: 0, pageWords: 1 });
    });
  }
});
