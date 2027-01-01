/**
 * Words over an arrow that are too long for it, through the real component and the real typing (docs/EDITOR-2D.md, *Text*): laid in lines
 * over the arrow and under it as something comes to stand beside them - each word going there from where it was -, written so, and pressed
 * so, while what is kept of them is what was typed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend, type RootState } from "@react-three/fiber";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { labelSetOf, type TextItem } from "../../../../lib/chem/layout2d";
import { captionPlace, wordsSet } from "../../../../lib/chem/captions";
import { SELECTION_SHADE } from "./selectionShade";
import { OVER_ALL } from "../pageGl/levels";
import { pageEvents } from "../utils/pageEvents";
import { arrowsAsLaid, wordsAsLaid, type Laid } from "../utils/arrowWords";
import type { WordsEditor } from "../utils/wordsEditor";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import CaptionTyping2D from "./CaptionTyping2D";
import Captions2D from "./Captions2D";

type Opened = { ed: WordsEditor; keep: () => void; letGo: () => void };
const io = vi.hoisted(() => ({ fields: [] as unknown[] }));
// (the words' own text field is a box in the browser's document, which this page has none of: what it is given kept)
vi.mock("./pageField", async (original) => ({
  ...(await original<typeof import("./pageField")>()),
  pageField: (_canvas: unknown, ed: unknown, o: object) => {
    io.fields.push({ ed, ...o });
    return { field: new Proxy({}, { get: () => () => undefined }), dispose: () => undefined };
  },
}));
// (what is set, where it is drawn: told drawn at once, as strong as `letters` says)
const letters = vi.hoisted(() => ({ strong: 1, told: undefined as undefined | { current: number; heard?: () => void }, opacity: undefined as undefined | { readonly current: number } }));
vi.mock("./Labels2D", async () => {
  const { useLayoutEffect, createElement } = await import("react");
  return {
    WholeTexts2D: ({ texts, onDrawn, seenAs, opacity }: { opacity?: { readonly current: number }; texts: readonly TextItem[]; onDrawn?: (t: readonly TextItem[]) => void; seenAs?: { current: number; heard?: () => void } }) => {
      letters.opacity = opacity;
      useLayoutEffect(() => {
        if (!seenAs) return;
        letters.told = seenAs;
        seenAs.current = letters.strong;
        seenAs.heard?.();
      }, [seenAs]);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each set of letters
      useLayoutEffect(() => onDrawn?.(texts), [JSON.stringify(texts)]);
      return createElement("group", { userData: { texts } });
    },
  };
});

// (nor a page to give the pointer to: a drag of their edge holds Meno's sideways one)
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<typeof import("../../../theme/cursors")>()), holdCursor: () => () => undefined }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  io.fields.length = 0;
  vi.restoreAllMocks();
});

/** A renderer that draws nothing, on `dom`. */
function nothingDrawn(dom: Part): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const em = opts.fontPx;
const LONG = "Pd(PPh3)4, K2CO3, dioxane, 100 °C";
/** Words an arrow is drawn out for whole, with nothing beside it. */
const FITTING = "Pd(PPh3)4, KF, dioxane, rt";

/** A page with an arrow, and `text` over it where it is put down there. */
async function page(text: string | null = LONG) {
  let clock = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const before = { window: g.window, HTMLElement: g.HTMLElement, PointerEvent: g.PointerEvent };
  g.window = win;
  g.HTMLElement = Part;
  g.PointerEvent = function PointerEvent(type: string, init: Record<string, unknown>) {
    return pageEvent(type, init);
  };
  gone.push(() => void Object.assign(g, before));
  Object.assign(win, { setTimeout: () => 0, clearTimeout: () => undefined, setInterval: () => 0, clearInterval: () => undefined });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const arrow = st().addArrow(0, 0, 0, 4);
  const [a] = st().arrows;
  const half = (t: string) => {
    const s = wordsSet({ text: t, x: 0, y: 0 }, opts, labelSetOf(opts));
    return { w: s.halfW, h: s.halfH };
  };
  const at = text ? captionPlace({ x: 0, y: em }, half(text), [a], em) : null;
  const words = text ? st().addCaption(text, at!.x, at!.y, arrow) : null;
  const canvas = win.part(win.part(win.part()));
  const el = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(el);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <Captions2D />
            <CaptionTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  let t = 0;
  const frame = async () => {
    clock += 1000 / 60;
    t += 1 / 60;
    await act(async () => three.advance(t, true));
  };
  const place = (o: THREE.Object3D) => {
    const p = { x: 0, y: 0 };
    for (let q: THREE.Object3D | null = o; q; q = q.parent) [p.x, p.y] = [p.x + q.position.x, p.y + q.position.y];
    return p;
  };
  /** Each text drawn, and where: from the top down, and across. */
  const drawn = () => {
    const out: { text: string; x: number; y: number; opacity?: number }[] = [];
    three.scene.traverse((o) => {
      const texts = o.userData.texts as TextItem[] | undefined;
      const p = texts && place(o);
      for (const i of texts ?? []) out.push({ text: i.text, x: p!.x + i.x, y: p!.y + i.y, opacity: i.opacity });
    });
    return out.sort((p, q) => q.y - p.y || p.x - q.x);
  };
  /** Whether a press at a place of the page is one on the words. */
  const pressed = (x: number, y: number) => {
    let on = false;
    three.scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: unknown } } }).__r3f?.handlers?.onPointerDown;
      if (!h) return;
      for (const m of o.children)
        if (m instanceof THREE.Mesh) {
          const p = place(m);
          if (Math.abs(x - p.x) <= m.scale.x / 2 && Math.abs(y - p.y) <= m.scale.y / 2) on = true;
        }
    });
    return on;
  };
  /** Where the page is shaded for what is selected, from the bottom up. */
  const shades = () => {
    const out: { x0: number; y0: number; x1: number; y1: number }[] = [];
    three.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData !== OVER_ALL || !(o.material as THREE.Material).visible) return;
      o.updateWorldMatrix(true, false);
      const box = new THREE.Box3().setFromObject(o);
      out.push({ x0: box.min.x, y0: box.min.y, x1: box.max.x, y1: box.max.y });
    });
    return out.sort((p, q) => p.y0 - q.y0);
  };
  const field = () => io.fields[io.fields.length - 1] as Opened;
  /** How strong the shade behind the words is: 0 the page's white, 1 what is selected at rest; none, not there. */
  const shadeStrong = () => {
    let k: number | null = null;
    three.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData !== OVER_ALL || !(o.material as THREE.Material).visible) return;
      const to = new THREE.Color(SELECTION_SHADE);
      k = (1 - (o.material as THREE.MeshBasicMaterial).color.r) / (1 - to.r);
    });
    return k;
  };
  return {
    shades,
    shadeStrong,
    st,
    words,
    arrow,
    drawn,
    pressed,
    frame,
    field,
    /** The caption as it is laid. */
    laid: (): Laid => wordsAsLaid(st(), opts)[0],
    /** A "+" put down on either side of the arrow, `far` bonds from its middle; what takes them away again. */
    beside: async (far = 3) => {
      const put = await act(async () => [st().addPlus(-far * 1.5, 0), st().addPlus(far * 1.5, 0)]);
      return () => act(async () => put.forEach((id) => st().removePlus(id)));
    },
    open: (id: number | null, y = 0) => act(async () => st().setCaptionEdit({ id, at: { x: 0, y } })),
    type: (insert: string, from?: number, to?: number) =>
      act(async () => {
        const { ed } = field();
        ed.edit({ from: from ?? ed.sel.head, to: to ?? from ?? ed.sel.head, insert });
      }),
    keep: () => act(async () => field().keep()),
    /** The words' line under the arrow pressed, and dragged by `dx`, `dy` on the page. */
    drag: async (dx: number, dy: number) => {
      const at = { x: 0, y: -em };
      let down: ((e: unknown) => void) | null = null;
      three.scene.traverse((o) => {
        const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
        if (h && o.position.z === 0.04) down = h;
      });
      const to = (x: number, y: number) => ({ clientX: 400 + 20 * x, clientY: 300 - 20 * y, pointerId: 1, button: 0, buttons: 1 });
      await act(async () => down!({ stopPropagation: () => undefined, nativeEvent: pageEvent("pointerdown", to(at.x, at.y)) }));
      for (const k of [0.5, 1]) await act(async () => void win.dispatchEvent(pageEvent("pointermove", to(at.x + k * dx, at.y + k * dy))));
      await act(async () => void win.dispatchEvent(pageEvent("pointerup", to(at.x + dx, at.y + dy))));
    },
    /** Words pressed at a place, and taken to another. */
    take: async (from: { x: number; y: number }, into: { x: number; y: number }) => {
      let down: ((e: unknown) => void) | null = null;
      three.scene.traverse((o) => {
        const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
        const on = (m: THREE.Object3D) => m instanceof THREE.Mesh && Math.abs(from.x - place(m).x) <= m.scale.x / 2 && Math.abs(from.y - place(m).y) <= m.scale.y / 2;
        if (h && o.children.some(on)) down = h;
      });
      const to = (p: { x: number; y: number }) => ({ clientX: 400 + 20 * p.x, clientY: 300 - 20 * p.y, pointerId: 1, button: 0, buttons: 1 });
      await act(async () => down!({ stopPropagation: () => undefined, nativeEvent: pageEvent("pointerdown", to(from)) }));
      for (const k of [0.5, 1]) await act(async () => void win.dispatchEvent(pageEvent("pointermove", to({ x: from.x + k * (into.x - from.x), y: from.y + k * (into.y - from.y) }))));
      await act(async () => void win.dispatchEvent(pageEvent("pointerup", to(into))));
    },
    /** The right edge of the words, the pointer on them, dragged to `x` on the page. */
    widen: async (id: number, x: number) => {
      await act(async () => st().setHoveredCaption(id));
      let edge: { at: number; down: (e: unknown) => void } | null = null;
      three.scene.traverse((o) => {
        const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
        if (h && o.position.x > 0 && o.position.z === 0.001) edge = { at: place(o).x, down: h };
      });
      const to = (at: number) => ({ clientX: 400 + 20 * at, clientY: 300, pointerId: 1, button: 0, buttons: 1 });
      await act(async () => edge!.down({ stopPropagation: () => undefined, nativeEvent: pageEvent("pointerdown", to(edge!.at)) }));
      await act(async () => void win.dispatchEvent(pageEvent("pointermove", to(x))));
      await act(async () => void win.dispatchEvent(pageEvent("pointerup", to(x))));
    },
    undo: () => doc.undo(),
    steps: () => doc.history().undoDepth,
  };
}
type Page = Awaited<ReturnType<typeof page>>;
/** Where each word is drawn: the first of its letters - a line set whole, its first word's. */
const byWord = (p: Page) => new Map(p.drawn().map((d) => [d.text.split(" ")[0], d]));
const settled = async (p: Page) => {
  for (let i = 0; i < 90; i++) await p.frame();
};

describe("words over an arrow as something comes to stand beside them", () => {
  it("have their arrow drawn as long as they are, and as it was made between its neighbours, nothing written", async () => {
    const p = await page(FITTING);
    const [made] = p.st().arrows;
    const long = () => arrowsAsLaid(p.st(), opts)[0].length;
    expect(long()).toBeGreaterThan(made.length + 1);
    const steps = p.steps();
    const back = await p.beside(2.2);
    expect(long()).toBe(made.length);
    await back();
    expect(long()).toBeGreaterThan(made.length + 1);
    expect(p.st().arrows[0]).toBe(made);
    expect(p.steps()).toBeGreaterThanOrEqual(steps);
  });

  it("go into lines from where they were, eased, and write nothing", async () => {
    const p = await page(FITTING);
    const kept = p.st().captions[0];
    const [line] = p.drawn();
    expect(p.drawn().map((d) => d.text)).toEqual([FITTING]);
    const back = await p.beside();
    const steps = p.steps();
    // (as the "+" is drawn: each word still where it was, on the one line - those that come under the arrow not seen there yet)
    const start = p.drawn().filter((d) => (d.opacity ?? 1) > 0);
    expect(start.map((d) => d.text)).toEqual(["Pd(PPh3)4,", "KF,", "dioxane,", "rt"]);
    start.forEach((d) => expect(d.y).toBeCloseTo(line.y, 9));
    expect(start[0].x).toBeCloseTo(line.x, 9);
    await p.frame();
    await p.frame();
    const under = p.drawn().filter((d) => d.text === "dioxane,");
    const on = byWord(p);
    await settled(p);
    const there = byWord(p);
    expect(p.drawn().map((d) => d.text)).toEqual(["Pd(PPh3)4,", "KF,", "dioxane,", "rt"].map((t) => expect.stringContaining(t.split(" ")[0])));
    expect(p.laid().apart).toBeDefined();
    // (on its way: between where it was and where it goes)
    const was = new Map(start.map((d) => [d.text, d]));
    const [a, m, b] = [was, on, there].map((at) => at.get("Pd(PPh3)4,")!.x);
    expect(Math.sign(m - a)).toBe(Math.sign(b - a));
    expect(Math.abs(m - a)).toBeGreaterThan(0);
    expect(Math.abs(m - a)).toBeLessThan(Math.abs(b - a));
    // (one that comes under the arrow: weaker where it was, as strong as that where it goes)
    expect(under.map((d) => d.y)).toEqual([expect.closeTo(was.get("dioxane,")!.y, 9), expect.closeTo(there.get("dioxane,")!.y, 9)]);
    expect(under[0].opacity).toBeGreaterThan(0);
    expect(under[1].opacity).toBeGreaterThan(0);
    expect(under[0].opacity! + under[1].opacity!).toBeCloseTo(1, 9);
    // (over the arrow and under it)
    expect(there.get("Pd(PPh3)4,")!.y).toBeGreaterThan(0);
    expect(there.get("dioxane,")!.y).toBeLessThan(0);
    expect(p.st().captions[0]).toBe(kept);
    expect(p.steps()).toBe(steps);
    // (gone again: back on their line)
    await back();
    await settled(p);
    expect(p.drawn()).toEqual([line]);
    expect(p.st().captions[0]).toBe(kept);
  });

  it("go through its line in no frame, there and back: one that comes to stand on its other side fades where it was as it comes there", async () => {
    const p = await page(FITTING);
    /** Every frame of a way: how near the arrow's line a word is drawn while it is seen, and how strongly each is drawn, all it is drawn as. */
    const way = async (begin: () => Promise<unknown>) => {
      const seen: { near: number; strong: Map<string, number> }[] = [];
      const look = () => {
        const strong = new Map<string, number>();
        let near = Infinity;
        for (const d of p.drawn()) {
          const o = d.opacity ?? 1;
          for (const w of d.text.split(" ")) strong.set(w, (strong.get(w) ?? 0) + o);
          if (o > 0.005) near = Math.min(near, Math.abs(d.y));
        }
        seen.push({ near, strong });
      };
      look();
      await begin();
      look();
      for (let i = 0; i < 60; i++) {
        await p.frame();
        look();
      }
      return seen;
    };
    let back = async () => {};
    const [there, again] = [await way(async () => (back = (await p.beside()) as typeof back)), await way(() => back())];
    for (const seen of [there, again]) {
      // (the words stand half an em clear of it, their middle at least half a letter further: 0.8 em and more)
      expect(Math.min(...seen.map((f) => f.near)) / em).toBeGreaterThan(0.8);
      // (and each is all there in every frame: as strong where it comes as it is weaker where it goes)
      for (const f of seen) {
        expect([...f.strong.keys()].sort()).toEqual(FITTING.split(" ").sort());
        for (const [w, o] of f.strong) expect(o, w).toBeCloseTo(1, 9);
      }
    }
  });

  it("turned back on their way, go on from where they are", async () => {
    const p = await page();
    const back = await p.beside();
    for (let i = 0; i < 4; i++) await p.frame();
    const on = byWord(p);
    await back();
    const turned = byWord(p);
    for (const w of ["Pd(PPh3)4,", "K2CO3,", "dioxane,"]) {
      expect(turned.get(w)!.x, w).toBeCloseTo(on.get(w)!.x, 9);
      expect(turned.get(w)!.y, w).toBeCloseTo(on.get(w)!.y, 9);
    }
  });

  it("are pressed over the arrow and under it, and its line between them is the arrow's", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    expect([em, -em, 0].map((y) => p.pressed(0, y))).toEqual([true, true, false]);
    for (const y of [0.15 * em, -0.15 * em]) expect(p.pressed(0, y)).toBe(false);
  });

  it("are shaded each half by itself while they are selected, the arrow and its head between them left as they are", async () => {
    const p = await page(FITTING);
    await act(async () => p.st().selectAlone("caption", p.st().captions[0].id));
    await settled(p);
    // (on the one line it is typed in: one shade, round all of it)
    expect(p.shades()).toHaveLength(1);
    await p.beside();
    await settled(p);
    const [low, up] = p.shades();
    expect(p.shades()).toHaveLength(2);
    // (the words stand half an em clear of the arrow; their shade reaches a tenth of one toward it, short of its head)
    expect(up.y0).toBeCloseTo(0.4 * em, 6);
    expect(low.y1).toBeCloseTo(-0.4 * em, 6);
    // (each round its own words, three tenths of an em beyond them on the other sides)
    const [above, below] = p.laid().parts!;
    const c = p.laid();
    expect([up.x0, up.x1, up.y1]).toEqual([c.x + above.x0 - 0.3 * em, c.x + above.x1 + 0.3 * em, c.y + above.y1 + 0.3 * em].map((v) => expect.closeTo(v, 6)));
    expect([low.x0, low.x1, low.y0]).toEqual([c.x + below.x0 - 0.3 * em, c.x + below.x1 + 0.3 * em, c.y + below.y0 - 0.3 * em].map((v) => expect.closeTo(v, 6)));
  });
});

describe("the shade behind words selected", () => {
  it("comes with their letters, in the same frame and as strong", async () => {
    letters.strong = 0;
    try {
      const p = await page(FITTING);
      await act(async () => p.st().selectAlone("caption", p.st().captions[0].id));
      await settled(p);
      // (their letters not there yet: no shade before them)
      expect(p.shadeStrong()).toBeNull();
      for (const strong of [0.3, 0.7, 1]) {
        Object.assign(letters.told!, { current: strong });
        letters.told!.heard!();
        expect(p.shadeStrong()).toBeCloseTo(strong, 6);
      }
    } finally {
      letters.strong = 1;
    }
  });

  it("does not go before them, taken off while they are selected: as strong as they are in every frame", async () => {
    const p = await page(FITTING);
    await act(async () => p.st().selectAlone("caption", p.st().captions[0].id));
    await settled(p);
    expect(p.shadeStrong()).toBeCloseTo(1, 6);
    await act(async () => p.st().removeCaption(p.st().captions[0].id));
    // (the drawing's clock stands still on this page, and the words with it: nothing of the shade goes by itself meanwhile)
    for (let i = 0; i < 12; i++) {
      await p.frame();
      expect(p.shadeStrong()).toBeCloseTo(letters.opacity!.current, 6);
    }
  });
});

describe("words over an arrow that is bent", () => {
  it("go over to the arm they come to stand by eased, and from then on with it by the frame", async () => {
    const p = await page();
    // (a level arm as long as its words, bent down at its middle, further and further)
    const wide = 2 * wordsSet({ text: LONG, x: 0, y: 0 }, opts, labelSetOf(opts)).halfW + 2;
    await act(async () => p.st().updateArrow(p.arrow, { length: wide }));
    const held = { arrow: p.st().arrows[0], words: p.st().captions.map((c) => ({ ...c })) };
    const bend = (y: number, along = 0.6) => act(async () => p.st().updateArrow(p.arrow, { corners: [{ along, across: y }] }, "corner", undefined, held));
    for (let k = 0; k < 3; k++) await p.frame();
    const [firstWord] = [...byWord(p).keys()].filter((w) => w.startsWith("Pd"));
    const at = () => byWord(p).get(firstWord)!;
    await bend(-0.1);
    const near = at();
    // (the line through them: by the longer arm, in lines - drawn from where they were, the point of the line they stood by 1.4 further down)
    await bend(-1.5);
    expect(p.laid().by).toBeDefined();
    expect(p.laid().breaks?.length).toBeGreaterThan(0);
    expect(Math.hypot(at().x - near.x, at().y - near.y)).toBeLessThan(1.4 + 1e-6);
    for (let k = 0; k < 60; k++) await p.frame();
    const there = at();
    expect(Math.hypot(there.x - near.x, there.y - near.y)).toBeGreaterThan(1);
    // (the corner taken a little on: they are there with it, no frame later)
    const was = p.laid();
    await bend(-1.8);
    const now = p.laid();
    expect(now.by).toBe(was.by);
    expect(now.breaks).toEqual(was.breaks);
    expect(at().x - there.x).toBeCloseTo(now.x - was.x, 6);
    expect(at().y - there.y).toBeCloseTo(now.y - was.y, 6);
    expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeGreaterThan(0.01);
    // (the other arm the longer: over to that, in the same lines, from where they were)
    const here = at();
    await bend(-1.8, 0.4);
    expect(p.laid().by).not.toBe(now.by);
    expect(p.laid().breaks).toEqual(now.breaks);
    expect(Math.hypot(at().x - here.x, at().y - here.y)).toBeLessThan(0.5);
    for (let k = 0; k < 60; k++) await p.frame();
    expect(at().x - here.x).toBeCloseTo(p.laid().x - now.x, 2);
    expect(p.laid().x - now.x).toBeGreaterThan(1);
  });
});

describe("words over an arrow dragged by a line under it", () => {
  it("come away as they lie, none of their letters moved by another, and put down over it again are where they were", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    const lay = p.drawn();
    const [kept] = p.st().captions;
    const apart = (all: { x: number; y: number }[]) => all.map((d) => [expect.closeTo(d.x - all[0].x, 6), expect.closeTo(d.y - all[0].y, 6)]);
    const was = apart(lay);
    await p.drag(0, 20);
    for (let i = 0; i < 2; i++) {
      expect(p.drawn().map((d) => d.text)).toEqual(lay.map((d) => d.text));
      expect(p.drawn().map((d) => [d.x - p.drawn()[0].x, d.y - p.drawn()[0].y])).toEqual(was);
      await settled(p);
    }
    expect([p.st().captions.length, p.st().captions[0].arrow]).toEqual([1, undefined]);
    await act(async () => p.undo());
    await settled(p);
    await p.drag(0.2, 0.5 * em);
    await settled(p);
    expect(p.st().captions).toEqual([kept]);
    expect(p.drawn().map((d) => d.text)).toEqual(lay.map((d) => d.text));
  });
});

describe("words put down by the part of an arrow drawn out for its words", () => {
  /** An arrow drawn out, and a place under it past its end as it was made. */
  const out = async () => {
    const p = await page(FITTING);
    await settled(p);
    const [half, seen] = [p.st().arrows[0].length / 2, arrowsAsLaid(p.st(), opts)[0].length / 2];
    expect(seen).toBeGreaterThan(half + 0.5);
    return { p, there: { x: (half + seen) / 2, y: -1.5 * em }, past: { x: seen + 0.5, y: -1.5 * em } };
  };

  it("are its, dragged there: under its middle - and free, past its end", async () => {
    const { p, there, past } = await out();
    const id = await act(async () => p.st().addCaption("93%", 0, -8));
    const own = () => p.st().captions.find((c) => c.id === id)!;
    await settled(p);
    await p.take({ x: 0, y: -8 }, past);
    expect([own().arrow, own().x]).toEqual([undefined, expect.closeTo(past.x, 6)]);
    await settled(p);
    await p.take(past, there);
    expect([own().arrow, own().x]).toEqual([p.arrow, 0]);
  });

  it("are its, typed there: under its middle as they are written, and as they are kept", async () => {
    const { p, there } = await out();
    await act(async () => p.st().setCaptionEdit({ id: null, at: there }));
    await p.type(LONG, 0);
    await settled(p);
    // (too long for it: in lines under it as they are written)
    const under = () => p.drawn().filter((d) => d.y < 0);
    const written = under();
    expect(written.length).toBeGreaterThan(1);
    await p.keep();
    const kept = p.st().captions[1];
    expect([kept.text, kept.arrow, kept.x]).toEqual([LONG, p.arrow, 0]);
    await settled(p);
    expect(under()).toEqual(written);
  });
});

describe("words over an arrow made a width by hand", () => {
  it("are all over it from then on, clear of it, as wide as they are made", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    await p.widen(p.words!, 3);
    await settled(p);
    const [c] = p.st().captions;
    expect(c.width).toBeGreaterThan(0);
    expect([c.text, "breaks" in c, "apart" in c]).toEqual([LONG, false, false]);
    expect(c.y - wordsSet(c, opts, labelSetOf(opts)).halfH).toBeCloseTo(0.5 * em, 6);
    expect(p.drawn().every((d) => d.y > 0)).toBe(true);
  });
});

describe("words over an arrow as they are written", () => {
  it("lie as they lay, and as they will lie: nothing moves as they open, nor as they are kept", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    const lay = p.drawn();
    await p.open(p.words);
    expect(p.drawn()).toEqual(lay);
    await p.type(", 12 h", LONG.length);
    await settled(p);
    const written = p.drawn();
    expect(written.length).toBeGreaterThan(lay.length);
    expect(written.filter((d) => d.y > 0).length - written.filter((d) => d.y < 0).length).toBe(written.length % 2);
    await p.keep();
    const now = p.drawn();
    expect(now.map((d) => d.text)).toEqual(written.map((d) => d.text));
    now.forEach((d, i) => expect([d.x, d.y]).toEqual([expect.closeTo(written[i].x, 6), expect.closeTo(written[i].y, 6)]));
    // (kept as they were typed: no break of the lines they are laid in)
    expect(p.st().captions[0].text).toBe(`${LONG}, 12 h`);
    expect(Object.keys(p.st().captions[0])).not.toEqual(expect.arrayContaining(["breaks"]));
  });

  it("lie clear of the arrow as another line is typed over it, where they will be kept", async () => {
    const p = await page("Ac2O");
    await p.open(p.words);
    await p.type("\nrt", 4);
    await settled(p);
    const written = p.drawn();
    expect(written.map((d) => d.text)).toEqual(["Ac2O", "rt"]);
    expect(written[1].y).toBeGreaterThanOrEqual(em - 1e-9);
    await p.keep();
    p.drawn().forEach((d, i) => expect([d.x, d.y]).toEqual([expect.closeTo(written[i].x, 6), expect.closeTo(written[i].y, 6)]));
  });

  it("take the caret from the lines over the arrow to those under it, down and up, and on from one to the next as they are read", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    await p.open(p.words);
    const { ed } = p.field();
    const lineOf = () => ed.layout!.places.at[ed.sel.head].line;
    const at = LONG.indexOf("K2CO3");
    await act(async () => ed.edit({ from: 0, to: 0, insert: "" }, { anchor: at, head: at }));
    const places = ed.layout!.places;
    const up = lineOf();
    expect(places.lines[up].y).toBeGreaterThan(0);
    expect(places.lines[up + 1].y).toBeLessThan(0);
    const key = async (unit: "line" | "letter", dir: -1 | 1) => act(async () => ed.command({ kind: "move", unit, dir, extend: false }, false));
    await key("line", 1);
    expect(lineOf()).toBe(up + 1);
    await key("line", -1);
    expect(lineOf()).toBe(up);
    // (on from the last letter over the arrow, past the space, to the first under it)
    const first = LONG.indexOf("dioxane");
    await act(async () => ed.edit({ from: 0, to: 0, insert: "" }, { anchor: first - 1, head: first - 1 }));
    expect(lineOf()).toBe(up);
    await key("letter", 1);
    expect([ed.sel.head, lineOf()]).toEqual([first, up + 1]);
    // (and a press on a line under the arrow has the caret there)
    expect(places.at[ed.pressAt({ x: 0, y: places.lines[up + 1].y }, 1, false).head].line).toBe(up + 1);
  });

  it("typed anew by an arrow, lie over it and under it as soon as they are too long, and stay there as they are kept", async () => {
    const p = await page(null);
    await p.beside();
    await p.open(null, em);
    await p.type("Pd(PPh3)4");
    // (over it from the first, clear of it: where they will be kept)
    const half = wordsSet({ text: "Pd(PPh3)4", x: 0, y: 0 }, opts, labelSetOf(opts)).halfH;
    expect(p.drawn().map((d) => [d.text, d.y])).toEqual([["Pd(PPh3)4", expect.closeTo(0.5 * em + half, 6)]]);
    await p.type(", K2CO3, dioxane, 100 °C");
    await settled(p);
    const written = p.drawn();
    expect(written.map((d) => d.y > 0)).toEqual([true, true, false, false]);
    await p.keep();
    p.drawn().forEach((d, i) => expect([d.text, d.x, d.y]).toEqual([written[i].text, expect.closeTo(written[i].x, 6), expect.closeTo(written[i].y, 6)]));
    expect(p.st().captions.map((c) => [c.text, c.arrow])).toEqual([[LONG, p.arrow]]);
  });

  it("have the arrow's other words make room as they are typed, not only once they are kept", async () => {
    const p = await page();
    await p.beside();
    await settled(p);
    await p.open(null, -em);
    await p.type("93%");
    await settled(p);
    const others = p.drawn().filter((d) => d.text !== "93%");
    expect(others.every((d) => d.y > 0)).toBe(true);
    await act(async () => p.field().letGo());
    await settled(p);
    expect(p.drawn().some((d) => d.y < 0)).toBe(true);
    expect(p.st().wordsWriting).toBeNull();
  });
});
