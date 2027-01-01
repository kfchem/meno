/**
 * A table on the page, through the real component and the real typing (docs/EDITOR-2D.md, *A table*): its cells and lines drawn, its lines
 * chosen, eased as they change; kept in a workspace's file, drawn in a picture; typed in, cell by cell.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend, _roots, type RootState } from "@react-three/fiber";
import { connectStoreToDocument, createEditorStore, EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Caption, Drawn } from "../store/types";
import { DrawnClock, DrawnClockContext, DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { ACS_1996, DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import type { TextItem } from "../../../../lib/chem/layout2d";
import { columnGap, tableLaid, tableText } from "../../../../lib/chem/tableWords";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { pageEvents } from "../utils/pageEvents";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawingSvg } from "../fileActions";
import { changeTable } from "../utils/tableMenu";
import type { WordsEditor } from "../utils/wordsEditor";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { runTextMenu, useTextMenu, wordsTarget } from "../../TextEditor/textMenu";
import CaptionTyping2D from "./CaptionTyping2D";
import Captions2D from "./Captions2D";
import { heard } from "./pressHeld";
import { EDGE_STRENGTH } from "./TableEdges2D";

type Opened = { ed: WordsEditor; keep: () => void; letGo: () => void; saved: () => void };
// (`waits`: what is told once letters are drawn, kept, where a test has them drawn later)
const io = vi.hoisted(() => ({ fields: [] as unknown[], waits: null as (() => void)[] | null }));
// (the words' own text field is a box in the browser's document, which this page has none of: what it is given kept)
vi.mock("./pageField", async (original) => ({
  ...(await original<typeof import("./pageField")>()),
  pageField: (_canvas: unknown, ed: unknown, o: object) => {
    io.fields.push({ ed, ...o });
    return { field: new Proxy({}, { get: () => () => undefined }), dispose: () => undefined };
  },
}));
// (what is set, where it is drawn: told drawn at once)
vi.mock("./Labels2D", async () => {
  const { useLayoutEffect, useRef, createElement } = await import("react");
  return {
    WholeTexts2D: ({ texts, opacity, onDrawn, seenAs }: { texts: readonly TextItem[]; opacity?: { current: number }; onDrawn?: (t: readonly TextItem[]) => void; seenAs?: { current: number } }) => {
      // (those given, and those seen: the ones before, until they are drawn)
      const seen = useRef(texts);
      const told = useRef(onDrawn);
      told.current = onDrawn;
      const drawn = () => {
        seen.current = texts;
        if (seenAs) seenAs.current = 1;
        told.current?.(texts);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each set of letters
      useLayoutEffect(() => void (io.waits ? io.waits.push(drawn) : drawn()), [JSON.stringify(texts)]);
      return createElement("group", { userData: { texts, opacity, seen } });
    },
  };
});
vi.mock("./Letters2D", () => import("./lettersGiven.fixture"));

// (nor a page to give the pointer to: a drag of their edge holds Meno's sideways one)
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<typeof import("../../../theme/cursors")>()), holdCursor: () => () => undefined, setCursor: (el: { dataset: Record<string, unknown> }, name: string | null) => void (el.dataset.cursor = name) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  io.fields.length = 0;
  io.waits = null;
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
const ROWS = [["entry", "Ar", "yield (%)"], ["1", "Ph", "92"], ["2", "4-MeOC6H4", "88"]];

/** Every cell selected, as the keys to the table's start, and with Shift to its end, select them. */
const wholeTable = (ed: WordsEditor) => {
  ed.command({ kind: "move", unit: "all", dir: -1, extend: false }, true);
  ed.command({ kind: "move", unit: "all", dir: 1, extend: true }, true);
};

/** A page with a table of `rows` at (2, 1). */
async function page(rows = ROWS, grid: NonNullable<Caption["grid"]> = {}) {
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
  // (the button held, heard first, as the window of the app hears it)
  for (const type of ["pointerdown", "pointermove", "pointerup"]) win.addEventListener(type, (e) => heard(e as never), true);
  Object.assign(win, { setTimeout: () => 0, clearTimeout: () => undefined, setInterval: () => 0, clearInterval: () => undefined });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const id = st().addCaption(tableText(rows), 2, 1, undefined, undefined, undefined, undefined, { grid });
  const canvas = win.part(win.part(win.part()));
  // (what the page's moves are drawn by, told of each frame before it is drawn, as components/DrawnLayout does)
  const moves = new DrawnClock();
  const el = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(el);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <DrawnClockContext.Provider value={moves}>
              <Captions2D />
              <CaptionTyping2D />
            </DrawnClockContext.Provider>
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  let t = 0;
  await act(async () => three.events.connect?.(canvas));
  /** A pointer event at a place on the page: the main button held but as it is brought there (`over`) or let go. */
  const pointer = async (type: string, x: number, y: number, fields: Record<string, unknown> = {}) => {
    three.scene.updateMatrixWorld(true);
    clock += 16;
    await act(async () => void win.pointer(type, canvas, 400 + 20 * x, 300 - 20 * y, fields));
  };
  const over = (x: number, y: number) => pointer("pointermove", x, y, { buttons: 0 });
  /** How strongly each of the columns' edges is seen. */
  const edges = () => {
    const out: number[] = [];
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 6) out.push((o.material as THREE.Material).visible ? (o.material as THREE.Material).opacity : 0);
    });
    return out;
  };
  /** How far the lines drawn reach on the page: left, right, top and foot. */
  const reach = () => {
    const box = new THREE.Box3();
    three.scene.updateMatrixWorld(true);
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry.getAttribute("middle")) box.expandByObject(o);
    });
    return { x0: box.min.x, x1: box.max.x, y1: box.max.y, y0: box.min.y };
  };
  const frames = async (n: number) => {
    for (let i = 0; i < n; i++) {
      clock += 1000 / 60;
      t += 1 / 60;
      await act(async () => void (moves.tick(1 / 60, false) && moves.tell()));
      await act(async () => three.advance(t, true));
    }
  };
  /** How strong each line drawn is: its first corner's strength. */
  const strengths = () => {
    const out: number[] = [];
    three.scene.traverse((o) => {
      const c = o instanceof THREE.Mesh && o.geometry.getAttribute("middle") && o.geometry.getAttribute("color");
      if (c) for (let i = 0; i < c.count; i += 4) out.push(c.getW(i));
    });
    return out;
  };
  /** Each text drawn, where it is on the page - or, `seen`, as it is seen until what is given is drawn. */
  const texts = (seen = false) => {
    const out: { text: string; x: number; y: number }[] = [];
    three.scene.traverseVisible((o) => {
      const items = (seen ? (o.userData.seen as { current: TextItem[] } | undefined)?.current : o.userData.texts) as TextItem[] | undefined;
      const p = { x: 0, y: 0 };
      for (let q: THREE.Object3D | null = o; items && q; q = q.parent) [p.x, p.y] = [p.x + q.position.x, p.y + q.position.y];
      for (const i of items ?? []) out.push({ text: i.text, x: p.x + i.x, y: p.y + i.y });
    });
    return out;
  };
  /** How strong the letters on their way out are. */
  const fading = () => {
    const out: number[] = [];
    three.scene.traverse((o) => void (o.userData.opacity && out.push((o.userData.opacity as { current: number }).current)));
    return out;
  };
  /** Where the middle of the light round a table being typed in is. */
  const lit = () => {
    let at: number[] | null = null;
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 5 && o.position.z === 0.04) at = [o.position.x, o.position.y];
    });
    return at as number[] | null;
  };
  return { doc, st, id, store, frames, lit, fading, pointer, over, edges, reach, strengths, texts, table: () => st().captions.find((c) => c.id === id)!, field: () => io.fields[io.fields.length - 1] as Opened & { key: (e: object) => boolean } };
}

describe("a table on the page", () => {
  it("is drawn as its cells and three lines, and with other lines once they are chosen: those that go fade, those that come come", async () => {
    const p = await page();
    await p.frames(60);
    expect(p.texts().map((t) => t.text)).toEqual(ROWS.flat());
    expect(p.strengths()).toEqual([1, 1, 1]);
    await act(async () => p.st().updateCaption(p.id, { grid: { ...p.table().grid, lines: "all" } }));
    await p.frames(3);
    const way = p.strengths();
    expect(way).toHaveLength(4 + 4);
    expect(way.filter((s) => s === 1)).toHaveLength(3);
    expect(way.filter((s) => s > 0 && s < 1)).toHaveLength(5);
    await p.frames(60);
    expect(p.strengths()).toEqual(new Array(8).fill(1));
    await act(async () => p.st().updateCaption(p.id, { grid: { ...p.table().grid, lines: "none" } }));
    await p.frames(60);
    expect(p.strengths()).toEqual([]);
    // (each a step of its own to undo)
    await act(async () => p.doc.undo());
    expect(p.table().grid).toEqual({ lines: "all" });
    await act(async () => (p.doc.undo(), p.doc.undo()));
    expect(p.st().captions).toEqual([]);
  });

  it("goes over to its new places as its cells change: none at once", async () => {
    const p = await page();
    await p.frames(60);
    const at = () => p.texts().find((t) => t.text === "92")!.x;
    const was = at();
    await act(async () => p.st().updateCaption(p.id, { text: p.table().text.replace("entry", "entry and its number") }));
    await p.frames(1);
    const soon = at();
    await p.frames(90);
    const now = at();
    expect(now - was).toBeGreaterThan(0.5);
    expect(soon - was).toBeLessThan(0.5 * (now - was));
  });

  it("is a table again in a workspace's file, and as it was; one with a grid that does not read is words", async () => {
    const p = await page(ROWS, { lines: "all" });
    const text = workspaceText(p.st());
    const doc = createWorkspaceDocument();
    const other = createEditorStore(doc);
    connectStoreToDocument(other, doc);
    other.getState().openWorkspace(readWorkspace(text)!, true);
    expect(other.getState().captions).toEqual(p.st().captions);
    const read = readWorkspace(text.replace(/"grid":\s*\{[^}]*\}/, '"grid": 3'))!.drawn.captions!;
    expect(read[0].text).toBe(p.table().text);
    expect(read[0].grid).toBeUndefined();
  });

  it("is in a picture as it is on the page: its cells as text, its lines as lines", async () => {
    const p = await page();
    const part = (lines: "three" | "all" | "none"): Drawn => ({ atoms: [], bonds: [], captions: [{ ...p.table(), grid: { lines } }] });
    const svg = (lines: "three" | "all" | "none") => drawingSvg(part(lines), { aromaticEnabled: false, aromaticRings: {} }, ACS_1996);
    const count = (s: string) => (s.match(/<(line|polyline|path)\b/g) ?? []).length;
    expect([count(svg("none")), count(svg("three")), count(svg("all"))]).toEqual([0, 3, 8]);
    expect(svg("three")).toContain(">entry<");
  });
});

describe("a column's edge on the page", () => {
  const SAID = [["entry", "what was seen of it"], ["1", "a pale yellow oil"]];
  /** Where the table's columns' and rows' edges are on the page now, and how wide its columns are given. */
  const now = (p: Awaited<ReturnType<typeof page>>) => {
    const c = p.table();
    const laid = tableLaid({ ...c, grid: c.grid! }, opts.fontPx, labelSetOf(opts));
    return { xs: laid.xs.map((x) => c.x - laid.w / 2 + x), top: c.y + laid.h / 2, foot: c.y - laid.h / 2, middle: c.y, widths: c.grid!.widths };
  };
  const opened = async (rows = SAID) => {
    const p = await page(rows);
    await p.frames(60);
    const was = now(p);
    await p.over(2, 1);
    await p.over(was.xs[2], was.middle);
    return { ...p, was };
  };
  const steps = (p: { doc: ReturnType<typeof createWorkspaceDocument>; table: () => Caption }) => {
    let n = 0;
    for (; p.table().grid!.widths; n++) p.doc.undo();
    return n;
  };

  it("is seen while the pointer is on it, eased, and no other; none once it is off", async () => {
    const p = await opened();
    await p.frames(1);
    const [first, second] = p.edges();
    expect(first).toBe(0);
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(EDGE_STRENGTH);
    await p.frames(30);
    expect(p.edges()).toEqual([0, EDGE_STRENGTH]);
    await p.over(p.was.xs[1], p.was.middle);
    await p.frames(30);
    expect(p.edges()).toEqual([EDGE_STRENGTH, 0]);
    // (on the words between them, then off the table: none left to take hold of either)
    await p.over((p.was.xs[1] + p.was.xs[2]) / 2, p.was.middle);
    await p.frames(30);
    expect(p.edges()).toEqual([0, 0]);
    await p.over(p.was.xs[2], p.was.middle);
    await p.over(p.was.xs[2] + 8, p.was.middle + 8);
    await p.frames(30);
    expect(p.edges()).toEqual([]);
  });

  it("dragged, makes its column as wide as to the pointer, one step: its words broken, the left edge and the top where they were", async () => {
    const p = await opened();
    const { xs, middle, top } = p.was;
    const y = () => p.texts().find((t) => t.text === "1")!.y;
    const [before, room] = [y(), xs[2] - xs[1]];
    await p.pointer("pointerdown", xs[2], middle);
    // (a hand not quite still sets nothing)
    await p.pointer("pointermove", xs[2] - 0.1, middle);
    expect(p.table().grid).toEqual({});
    await p.pointer("pointermove", xs[2] - 0.2 * room, middle);
    await p.pointer("pointermove", xs[2] - 0.45 * room, middle);
    const soon = now(p);
    expect(soon.widths![0]).toBeNull();
    expect(soon.widths![1]).toBeCloseTo(0.55 * room - columnGap(opts.fontPx), 6);
    expect(soon.xs[0]).toBeCloseTo(xs[0], 6);
    expect(soon.top).toBeCloseTo(top, 6);
    expect(soon.foot).toBeLessThan(p.was.foot - 0.5 * opts.fontPx);
    // (its lines: across with the pointer at once, down on their way; the row under them too)
    const [width, drawn] = [opts.lineWidthPx / 2, p.reach()];
    expect(drawn.x0).toBeCloseTo(xs[0] - width, 4);
    expect(drawn.x1).toBeCloseTo(soon.xs[2] + width, 4);
    expect(drawn.y1).toBeCloseTo(top, 1);
    expect(drawn.y0).toBeGreaterThan(p.was.foot - 0.1);
    expect(y()).toBeCloseTo(before, 6);
    // (seen as it goes, however far off the pointer)
    await p.pointer("pointermove", xs[2] - 0.45 * room, middle + 9);
    await p.frames(60);
    expect(p.edges()).toEqual([0, EDGE_STRENGTH]);
    expect(p.reach().y0).toBeCloseTo(soon.foot, 1);
    expect(y()).toBeLessThan(before - 0.4 * opts.fontPx);
    await p.pointer("pointerup", xs[2] - 0.45 * room, middle);
    expect(now(p).xs[2]).toBeCloseTo(soon.xs[2], 6);
    expect(steps(p)).toBe(1);
    expect(now(p)).toMatchObject({ top, middle });
  });

  it("takes the columns after its own along at once, their words with them", async () => {
    const p = await opened();
    const [x, { xs, middle }] = [() => p.texts().find((t) => t.text === "a pale yellow oil")!.x, p.was];
    const was = x();
    await p.pointer("pointerdown", xs[1], middle);
    await p.pointer("pointermove", xs[1] + 1.5, middle);
    expect(x()).toBeCloseTo(was + 1.5, 6);
    await p.pointer("pointerup", xs[1] + 1.5, middle);
    // (taken back: eased)
    await act(async () => p.doc.undo());
    expect(x()).toBeCloseTo(was + 1.5, 6);
    await p.frames(60);
    expect(x()).toBeCloseTo(was, 6);
  });

  it("goes no narrower than a letter's room, and comes to another column's width near it, the guides held off by their key", async () => {
    // (the second column's words are no wider than the first column: none of them would break there)
    const p = await opened([["entry", "Ar"], ["1", "Ph"], ["2", "a b"]]);
    const { xs, middle } = p.was;
    const first = xs[1] - xs[0];
    await p.pointer("pointerdown", xs[2], middle);
    await p.pointer("pointermove", xs[0] - 5, middle);
    expect(p.table().grid!.widths![1]).toBeCloseTo(opts.fontPx, 6);
    await p.pointer("pointermove", xs[1] + first + 0.1, middle);
    expect(now(p).xs[2] - xs[1]).toBeCloseTo(first, 6);
    expect(p.st().guides?.marks).toHaveLength(1);
    // (over that column, which stays where it is)
    expect(p.st().guides!.marks[0].x1).toBeCloseTo(xs[0], 6);
    await p.pointer("pointermove", xs[1] + first + 0.1, middle, { altKey: true, metaKey: true });
    expect(now(p).xs[2] - xs[1]).toBeCloseTo(first + 0.1, 6);
    await p.pointer("pointerup", xs[1] + first + 0.1, middle);
    expect(p.st().guides ?? null).toBeNull();
  });

  it("shows the column it is as wide as where that column is now, gone along with the edge", async () => {
    const p = await page([["1", "what was seen of it", "a pale yellow oil"]]);
    await p.frames(60);
    const { xs, middle, top } = now(p);
    const wide = (k: number) => xs[k + 1] - xs[k];
    await p.over((xs[1] + xs[2]) / 2, middle);
    await p.over(xs[1], middle);
    await p.pointer("pointerdown", xs[1], middle);
    // (near the last column's width, and that one further on by as much as this has grown)
    await p.pointer("pointermove", xs[0] + wide(2) - 0.1, middle);
    const at = now(p).xs;
    expect(at[1] - at[0]).toBeCloseTo(wide(2), 6);
    expect(at[2] - xs[2]).toBeGreaterThan(3);
    const [mark, ...more] = p.st().guides!.marks;
    expect(more).toEqual([]);
    expect(mark.x1).toBeCloseTo(at[2], 6);
    expect(mark.x2).toBeCloseTo(at[3], 6);
    expect(mark.y1).toBeGreaterThan(top);
    expect(mark.y1).toBeLessThan(top + 1);
    await p.pointer("pointerup", xs[0] + wide(2) - 0.1, middle);
  });

  it("double-clicked, lets its column fit again, eased, as one step; clicked once, the table is selected, and where nothing was given no more", async () => {
    const p = await opened();
    const { xs, middle, top } = p.was;
    const click = async (x: number) => (await p.pointer("pointerdown", x, middle), await p.pointer("pointerup", x, middle));
    await click(xs[2]);
    await click(xs[2]);
    expect(p.table().grid).toEqual({});
    // (the table selected by the first, as by a click on it anywhere - and not written by the second, which is the edge's)
    expect([[...p.st().selCaptions], p.st().captionEdit]).toEqual([[p.id], null]);
    await p.pointer("pointerdown", xs[2], middle);
    await p.pointer("pointermove", xs[2] + 3, middle);
    await p.pointer("pointerup", xs[2] + 3, middle);
    await p.frames(60);
    const wide = now(p).xs[2];
    expect(wide).toBeCloseTo(xs[2] + 3, 1);
    await p.over(wide, middle);
    await p.over(wide, middle);
    await p.frames(30);
    expect(p.edges()).toEqual([0, EDGE_STRENGTH]);
    await click(wide);
    expect(now(p).xs[2]).toBe(wide);
    // (long after: another click)
    await p.frames(60);
    await click(wide);
    expect(now(p).xs[2]).toBe(wide);
    await click(wide);
    expect(p.table().grid).toEqual({});
    expect(now(p).xs[2]).toBeCloseTo(xs[2], 6);
    expect(now(p).top).toBeCloseTo(top, 6);
    // (its lines on their way, from where they were; then there. Its edge no longer under the pointer, and not seen)
    expect(p.reach().x1).toBeCloseTo(wide, 1);
    expect(p.reach().x0).toBeCloseTo(xs[0], 1);
    await p.frames(60);
    expect(p.reach().x1).toBeCloseTo(xs[2], 1);
    expect(p.edges()).toEqual([0, 0]);
    await act(async () => p.doc.undo());
    expect(now(p).xs[2]).toBeCloseTo(wide, 6);
  });
});

describe("a row or a column taken out", () => {
  it("leaves its letters where they stood, fading as the rest goes over; they are gone at the end, and stand on the page whatever the table does", async () => {
    const p = await page();
    await p.frames(60);
    const of = (t: string) => p.texts().filter((x) => x.text === t);
    const [ph, below] = [of("Ph")[0], of("88")[0]];
    await act(async () => void changeTable(p.store, p.id, "deleteRow", { row: 1, column: 0 }));
    await p.frames(2);
    expect(of("Ph")).toHaveLength(1);
    expect(of("Ph")[0].x).toBeCloseTo(ph.x, 6);
    expect(of("Ph")[0].y).toBeCloseTo(ph.y, 6);
    expect(of("88")[0].y).toBeGreaterThan(below.y);
    const [k] = p.fading();
    expect(k).toBeGreaterThan(0);
    expect(k).toBeLessThan(1);
    // (the table moved meanwhile: they stay)
    await act(async () => p.st().updateCaption(p.id, { x: p.table().x + 3 }));
    expect(of("Ph")[0].x).toBeCloseTo(ph.x, 6);
    await p.frames(90);
    expect(of("Ph")).toEqual([]);
    expect(p.fading()).toEqual([]);
    expect(of("88")).toHaveLength(1);
    expect(p.texts()).toHaveLength(6);
  });
});

describe("a row or a column brought back", () => {
  const strength = (p: Awaited<ReturnType<typeof page>>) => (p.fading().length === 1 ? p.fading()[0] : null);

  it("has its letters come where they are to be as the rest goes over, and then stand among them", async () => {
    const p = await page();
    await p.frames(60);
    const of = (t: string) => p.texts().filter((x) => x.text === t);
    for (const [what, letters, about] of [["deleteRow", ["1", "Ph", "92"], "88"], ["deleteColumn", ["Ar", "Ph", "4-MeOC6H4"], "92"]] as const) {
      const was = new Map(p.texts().map((t) => [t.text, t]));
      await act(async () => void changeTable(p.store, p.id, what, { row: 1, column: 1 }));
      await p.frames(90);
      expect(of("Ph")).toEqual([]);
      const from = of(about)[0];
      await act(async () => p.doc.undo());
      const seen = [strength(p)!];
      for (let i = 0; i < 8; i++) {
        await p.frames(1);
        seen.push(strength(p)!);
      }
      // (from nothing, more at each frame, none there all at once)
      expect(seen[0]).toBe(0);
      for (let i = 2; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]);
      expect(seen[8]).toBeLessThan(1);
      for (const t of letters) {
        expect(of(t), t).toHaveLength(1);
        expect(of(t)[0].x, t).toBeCloseTo(was.get(t)!.x, 6);
        expect(of(t)[0].y, t).toBeCloseTo(was.get(t)!.y, 6);
      }
      const on = of(about)[0];
      expect(Math.hypot(on.x - from.x, on.y - from.y)).toBeGreaterThan(0.1);
      expect(Math.hypot(on.x - was.get(about)!.x, on.y - was.get(about)!.y)).toBeGreaterThan(0.01);
      await p.frames(90);
      expect(p.fading()).toEqual([]);
      expect(p.texts().map((t) => t.text).sort()).toEqual([...was.keys()].sort());
      for (const t of p.texts()) expect(t.x, t.text).toBeCloseTo(was.get(t.text)!.x, 6);
    }
  });

  it("taken out again on its way, and brought back on its way out, turns round from as strong as it is", async () => {
    const p = await page();
    await p.frames(60);
    const ph = () => p.texts().filter((t) => t.text === "Ph").length;
    await act(async () => void changeTable(p.store, p.id, "deleteRow", { row: 1, column: 0 }));
    await p.frames(90);
    await act(async () => p.doc.undo());
    await p.frames(5);
    const half = strength(p)!;
    await act(async () => p.doc.redo());
    expect([strength(p), ph()]).toEqual([half, 1]);
    await p.frames(2);
    const less = strength(p)!;
    expect(less).toBeLessThan(half);
    expect(less).toBeGreaterThan(0);
    await act(async () => p.doc.undo());
    expect([strength(p), ph()]).toEqual([less, 1]);
    await p.frames(2);
    expect(strength(p)).toBeGreaterThan(less);
    await p.frames(90);
    expect([p.fading(), ph()]).toEqual([[], 1]);
    expect(p.texts()).toHaveLength(9);
  });

  it("is seen until its own letters are drawn among the rest", async () => {
    const p = await page();
    await p.frames(60);
    await act(async () => void changeTable(p.store, p.id, "deleteRow", { row: 1, column: 0 }));
    await p.frames(90);
    await act(async () => p.doc.undo());
    await p.frames(3);
    io.waits = [];
    await p.frames(90);
    expect(strength(p)).toBe(1);
    expect(p.texts(true).filter((t) => t.text === "Ph")).toHaveLength(1);
    const due = io.waits;
    // (a set given on the way there drawn: not yet)
    await act(async () => due[0]());
    expect(strength(p)).toBe(1);
    io.waits = null;
    await act(async () => due.forEach((f) => f()));
    await p.frames(2);
    expect(p.fading()).toEqual([]);
    expect(p.texts(true).filter((t) => t.text === "Ph")).toHaveLength(1);
    // (and, drawn late themselves, they come then: not all at once among the rest)
    await act(async () => p.doc.redo());
    await p.frames(90);
    io.waits = [];
    await act(async () => p.doc.undo());
    await p.frames(90);
    expect(p.fading()).toEqual([0]);
    expect(p.texts().filter((t) => t.text === "Ph")).toHaveLength(1);
  });
});

describe("a table changed, its letters not drawn anew yet", () => {
  it("leaves every letter where it is, whatever is taken out, put in or widened; a table moved takes them along at once", async () => {
    const p = await page();
    await p.frames(60);
    /** Where each letter is seen, of those given and those before them. */
    const seen = () => new Map(p.texts(true).map((t) => [t.text, t]));
    const due = async () => {
      const all = io.waits ?? [];
      io.waits = null;
      await act(async () => all.forEach((f) => f()));
      await p.frames(90);
    };
    const changes: (() => void)[] = (["deleteRow", "deleteColumn", "rowAbove", "columnLeft"] as const).map((what) => () => void changeTable(p.store, p.id, what, { row: 1, column: 1 }));
    changes.push(() => p.doc.undo(), () => p.doc.undo(), () => p.doc.undo(), () => p.doc.undo(), () => p.doc.redo(), () => p.doc.redo());
    for (const [i, change] of changes.entries()) {
      const before = seen();
      const at = { x: p.table().x, y: p.table().y };
      io.waits = [];
      await act(async () => change());
      // (its middle moved, as it is kept by it)
      expect(Math.hypot(p.table().x - at.x, p.table().y - at.y), `${i}`).toBeGreaterThan(0.1);
      for (const t of p.texts(true)) {
        const was = before.get(t.text);
        if (!was) continue;
        expect(t.x, `${i} ${t.text}`).toBeCloseTo(was.x, 6);
        expect(t.y, `${i} ${t.text}`).toBeCloseTo(was.y, 6);
      }
      expect([...before.keys()].every((t) => seen().has(t)), `${i}`).toBe(true);
      await due();
      // (there: as the table is laid now)
      const c = p.table();
      const laid = tableLaid({ ...c, grid: c.grid! }, opts.fontPx, labelSetOf(opts));
      for (const t of laid.items) {
        expect(seen().get(t.text)!.x, `${i} ${t.text}`).toBeCloseTo(c.x - laid.w / 2 + t.x, 6);
        expect(seen().get(t.text)!.y, `${i} ${t.text}`).toBeCloseTo(c.y + laid.h / 2 + t.y, 6);
      }
    }
    const [before, x] = [seen(), p.table().x];
    io.waits = [];
    await act(async () => p.st().updateCaption(p.id, { x: x + 3 }));
    for (const t of p.texts(true)) expect(t.x).toBeCloseTo(before.get(t.text)!.x + 3, 6);
  });

  it("with a row put in, has a compound's number in it written anew where it lies, and the rest where they were", async () => {
    const p = await page([["entry", "product"], ["1", "5a"]]);
    const text = p.table().text;
    let number = 0;
    await act(async () => {
      const of = p.st().addAtom(200, 200, "O");
      number = p.st().addCaption("5a", 200, 190, undefined, undefined, undefined, undefined, { of: { atom: of } });
      p.st().updateCaption(p.id, { marks: [{ from: text.length - 2, to: text.length, of }] });
    });
    await act(async () => void changeTable(p.store, p.id, "rowAbove", { row: 1, column: 0 }));
    await p.frames(90);
    const own = () => p.texts().filter((t) => t.x < 100);
    const was = new Map(own().map((t) => [t.text, t]));
    await act(async () => p.st().updateCaption(number, { text: "6a" }));
    expect(p.table().text).toBe("entry\tproduct\n\t\n1\t6a");
    await p.frames(2);
    const now = own();
    // (its a the same letter all the way, its figure one going as the other comes; the page's texts are placed by their first letter's middle, those on their way by its start)
    expect(now.map((t) => t.text).sort()).toEqual(["1", "5", "6", "a", "entry", "product"]);
    const at = (text: string) => now.find((t) => t.text === text)!;
    expect(at("6").x).toBeCloseTo(at("5").x, 2);
    const off = at("1").x - was.get("1")!.x;
    for (const text of ["1", "entry", "product"]) expect(Math.abs(at(text).x - was.get(text)!.x), text).toBeLessThan(0.5);
    expect(at("5").x - was.get("5a")!.x).toBeCloseTo(off, 1);
    for (const [text, stood] of [["6", "5a"], ["entry", "entry"], ["product", "product"]]) expect(at(text).y - at("1").y, text).toBeCloseTo(was.get(stood)!.y - was.get("1")!.y, 6);
  });
});

describe("letters taken out, not drawn by themselves yet", () => {
  it("are drawn where they were among the rest, none of which goes before", async () => {
    const p = await page();
    await p.frames(60);
    const said = () => p.texts().map((t) => t.text).sort();
    const [all, below] = [said(), p.texts().find((t) => t.text === "88")!.y];
    io.waits = [];
    await act(async () => void changeTable(p.store, p.id, "deleteRow", { row: 1, column: 0 }));
    await p.frames(5);
    expect(said()).toEqual([...all, ...ROWS[1]].sort());
    expect(p.texts().find((t) => t.text === "88")!.y).toBeCloseTo(below, 6);
    expect(p.fading()).toEqual([1]);
    const due = io.waits;
    io.waits = null;
    await act(async () => due.forEach((f) => f()));
    await p.frames(2);
    expect(said()).toEqual(all);
    expect(p.fading()[0]).toBeLessThan(1);
  });
});

describe("a table typed in", () => {
  const key = (k: string, more: object = {}) => ({ key: k, code: k, keyCode: 0, isComposing: false, shiftKey: false, altKey: false, metaKey: false, ctrlKey: false, ...more });
  const opened = async (rows = [["a", "b"], ["c", "d"]]) => {
    const p = await page(rows);
    await act(async () => p.st().setCaptionEdit({ id: p.id, at: { x: 2, y: 1 } }));
    const { ed } = p.field();
    const press = (k: string, more?: object) => act(async () => void p.field().key(key(k, more)));
    const type = (t: string) => act(async () => ed.replaceSelection(t));
    const erase = (dir: -1 | 1) => act(async () => ed.command({ kind: "delete", unit: "letter", dir } as never, true));
    const caret = (at: number) => act(async () => void (ed.sel = { anchor: at, head: at }));
    const keep = () => act(async () => p.field().keep());
    return { ...p, ed, press, type, erase, caret, keep };
  };

  it("goes from cell to cell with Tab, and on to a row put in from the last; down with Enter, and no further than the last row", async () => {
    const p = await opened();
    await p.caret(0);
    await p.press("Tab");
    expect(p.ed.selectedText()).toBe("b");
    await p.type("H2O");
    await p.press("Enter");
    expect(p.ed.selectedText()).toBe("d");
    await p.press("Tab", { shiftKey: true });
    expect(p.ed.selectedText()).toBe("c");
    // (Enter in the last row is not the table's: the field keeps it, as it keeps words)
    expect(p.field().key(key("Enter"))).toBe(false);
    await p.press("Tab");
    await p.press("Tab");
    await p.type("e");
    await p.press("Enter", { shiftKey: true });
    await p.type("f");
    expect(p.ed.text).toBe("a\tH2O\nc\td\ne\u2028f\t");
    // (its lines and cells drawn as they are typed: a formula's count low)
    await p.frames(60);
    expect(p.texts().map((t) => t.text)).toEqual(["a", "H2O", "c", "d", "e", "f"]);
    await p.keep();
    expect(p.table().text).toBe("a\tH2O\nc\td\ne\u2028f\t");
    expect(p.table().grid).toEqual({});
    // (one step, as words are)
    await act(async () => p.doc.undo());
    expect(p.table().text).toBe("a\tb\nc\td");
  });

  it("has what is in the cell written selected by Select all, by the key and by the words' menu, and only that typed over", async () => {
    for (const by of ["key", "menu"]) {
      const p = await opened();
      await p.press("Tab", { shiftKey: true });
      await p.type("two words");
      if (by === "key") await act(async () => p.ed.command({ kind: "selectAll" }, true));
      else await runTextMenu("selectAll", wordsTarget(p.ed, () => null));
      expect(p.ed.selectedText()).toBe("two words");
      await p.type("e");
      expect(p.ed.text).toBe("a\tb\ne\td");
      // (with several cells selected, the caret's; again, no more)
      await act(async () => (wholeTable(p.ed), p.ed.command({ kind: "selectAll" }, true), p.ed.command({ kind: "selectAll" }, true)));
      expect(p.ed.selectedText()).toBe("d");
      await p.erase(-1);
      expect(p.ed.text).toBe("a\tb\ne\t");
    }
  });

  it("keeps its cells apart whatever is deleted or put in, and lets an empty row go", async () => {
    const p = await opened();
    await p.caret(2);
    await p.erase(-1);
    expect(p.ed.text).toBe("a\tb\nc\td");
    await act(async () => wholeTable(p.ed));
    await p.type("x\ty\nz");
    expect(p.ed.text).toBe("x y\u2028z\t\n\t");
    await p.caret(p.ed.text.length - 1);
    await p.erase(-1);
    expect(p.ed.text).toBe("x y\u2028z\t");
    await act(async () => p.ed.undo());
    expect(p.ed.text).toBe("x y\u2028z\t\n\t");
  });

  it("just put down, stays with no letter in it, in a file too; written in, keeps the rows it had, and a row put in after them goes where it is empty", async () => {
    const EMPTY = [["", "", ""], ["", "", ""], ["", "", ""]];
    const left = await opened(EMPTY);
    const steps = left.doc.history().undoDepth;
    await left.keep();
    expect(left.table().text).toBe("\t\t\n\t\t\n\t\t");
    expect(left.doc.history().undoDepth).toBe(steps);
    const read = readWorkspace(workspaceText(left.st()))!.drawn.captions!;
    expect(read.map((c) => c.text)).toEqual(["\t\t\n\t\t\n\t\t"]);
    const p = await opened(EMPTY);
    await p.caret(0);
    await p.type("Entry");
    await p.caret(p.ed.text.length);
    await p.press("Tab");
    expect(p.ed.text.split("\n")).toHaveLength(4);
    await p.keep();
    expect(p.table().text).toBe("Entry\t\t\n\t\t\n\t\t");
  });

  it("just put down, is let go by Escape with no letter in it: nothing on the page, no step - and stays once written in, changed, saved or left", async () => {
    const EMPTY = [["", "", ""], ["", "", ""], ["", "", ""]];
    /** A table put down as Quick Add puts one, the caret in it: what it was before, and its field. */
    const put = async () => {
      const p = await page([["a", "b"]]);
      const [was, steps] = [p.doc.getState(), p.doc.history().undoDepth];
      let id = 0;
      await act(async () => {
        id = p.st().addCaption(tableText(EMPTY), 4, -3, undefined, undefined, undefined, undefined, { grid: {}, put: true });
        p.st().selectCaptions([id]);
        p.st().setCaptionEdit({ id, at: { x: 4, y: -3 }, put: true });
      });
      const letGo = () => act(async () => p.field().letGo());
      return { ...p, id, was, letGo, ed: () => p.field().ed, there: () => p.st().captions.some((c) => c.id === id), steps: () => p.doc.history().undoDepth - steps };
    };
    const p = await put();
    expect([p.there(), p.steps()]).toEqual([true, 1]);
    await p.letGo();
    expect([p.there(), p.steps(), p.st().captionEdit, [...p.st().selCaptions]]).toEqual([false, 0, null, []]);
    expect(p.doc.getState()).toBe(p.was);
    expect(p.doc.history().redoDepth).toBe(0);
    // (a letter in the caret's cell goes with Escape, and the table with it; one in a cell before keeps both)
    const typed = await put();
    await act(async () => typed.ed().replaceSelection("Entry"));
    await typed.letGo();
    expect([typed.there(), typed.steps()]).toEqual([false, 0]);
    const kept = await put();
    await act(async () => (kept.ed().replaceSelection("Entry"), kept.ed().indent(1)));
    await kept.letGo();
    expect([kept.there(), kept.steps()]).toEqual([true, 2]);
    // (its lines changed while it was open: the chemist's own step, on a table that stays)
    const lined = await put();
    await act(async () => lined.st().updateCaption(lined.id, { grid: { lines: "all" } }));
    await lined.letGo();
    expect([lined.there(), lined.steps()]).toEqual([true, 2]);
    // (saved meanwhile, it is in the file; and one left empty before, opened again, is no new one)
    const saved = await put();
    await act(async () => saved.field().saved());
    await saved.letGo();
    expect([saved.there(), saved.steps()]).toEqual([true, 1]);
    const left = await put();
    await act(async () => left.field().keep());
    await act(async () => left.st().setCaptionEdit({ id: left.id, at: { x: 4, y: -3 } }));
    await left.letGo();
    expect([left.there(), left.steps()]).toEqual([true, 1]);
  });

  it("keeps its top left corner as it grows, and goes where every cell is empty", async () => {
    const p = await opened();
    const corner = () => p.texts().find((t) => t.text === "a")!;
    const was = corner();
    // (and a press past its first edge is one beside it still, its last edge gone on)
    const among = () => p.ed.layout!.places.cells!.map((c) => [c.x0, c.x1]);
    const [first, second] = among();
    await p.caret(3);
    await p.type("bbbbbbbbbbbbbbbb");
    expect(corner()).toEqual(was);
    expect(among()[0]).toEqual(first);
    expect(among()[1][1]).toBeGreaterThan(second[1]);
    // (lit round where it is now)
    expect(p.lit()![0]).toBeCloseTo((first[0] + among()[1][1]) / 2, 6);
    await p.keep();
    await p.frames(90);
    expect(corner().x).toBeCloseTo(was.x, 6);
    expect(corner().y).toBeCloseTo(was.y, 6);
    await act(async () => p.st().setCaptionEdit({ id: p.id, at: { x: 2, y: 1 } }));
    const { ed } = p.field();
    await act(async () => (wholeTable(ed), ed.replaceSelection("")));
    await p.keep();
    expect(p.st().captions).toEqual([]);
  });

  it("let go, is without what was typed in the cell the caret is in, and keeps the cells before it: one step, undone and done again", async () => {
    const letGo = (p: Awaited<ReturnType<typeof opened>>) => act(async () => p.field().letGo());
    const p = await opened();
    const steps = p.doc.history().undoDepth;
    for (let i = 0; i < 3; i++) await p.press("Tab", { shiftKey: true });
    await p.type("NaH");
    await p.press("Tab");
    await p.type("72");
    await p.press("Tab");
    await p.type("x");
    await p.type("y");
    await letGo(p);
    expect(p.table().text).toBe("NaH\t72\nc\td");
    expect(p.st().captionEdit).toBeNull();
    expect(p.doc.history().undoDepth).toBe(steps + 1);
    await act(async () => p.doc.undo());
    expect(p.table().text).toBe("a\tb\nc\td");
    await act(async () => p.doc.redo());
    expect(p.table().text).toBe("NaH\t72\nc\td");
    // (its letters' look too; and nothing written, no step)
    const q = await opened();
    const at = q.doc.history().undoDepth;
    await q.press("Tab", { shiftKey: true });
    await act(async () => q.ed.toggle("bold"));
    await letGo(q);
    expect(q.table().marks).toBeUndefined();
    expect(q.doc.history().undoDepth).toBe(at);
    // (typed over from another cell on: all of that is let go with it)
    const all = await opened();
    await all.type("e");
    await act(async () => wholeTable(all.ed));
    await all.type("z");
    await all.type("z");
    await letGo(all);
    expect(all.table().text).toBe("a\tb\nc\tde");
    // (what was undone does not come back with it)
    const back = await opened();
    await back.press("Tab", { shiftKey: true });
    await back.type("e");
    await back.press("Tab");
    await back.press("Tab", { shiftKey: true });
    await act(async () => back.ed.undo());
    await letGo(back);
    expect(back.table().text).toBe("a\tb\nc\td");
    // (a row taken away in it stays so)
    const row = await opened([["a", "b"], ["", ""], ["c", "d"]]);
    await row.press("Tab", { shiftKey: true });
    await row.press("Tab", { shiftKey: true });
    await row.erase(-1);
    await letGo(row);
    expect(row.table().text).toBe("a\tb\nc\td");
    const first = await opened([["", ""], ["c", "d"]]);
    for (let i = 0; i < 3; i++) await first.press("Tab", { shiftKey: true });
    await first.erase(1);
    await letGo(first);
    expect(first.table().text).toBe("c\td");
    // (just put down, as it was)
    const EMPTY = [["", ""], ["", ""]];
    const bare = await opened(EMPTY);
    const were = bare.doc.history().undoDepth;
    await bare.type("e");
    await letGo(bare);
    expect(bare.table().text).toBe("\t\n\t");
    expect(bare.doc.history().undoDepth).toBe(were);
  });

  it("has its column's edge dragged while it is typed in, the caret where it is: a step of its own, and what is typed kept as before", async () => {
    // (the first column's words no wider than the second is: none of them would break there)
    const p = await opened([["no.", "yield"], ["1", "92"]]);
    await p.frames(3);
    await p.press("Tab", { shiftKey: true });
    await p.type("a bit of it all");
    const cells = () => p.ed.layout!.places.cells!;
    const [{ x0, x1, y0, y1 }] = cells();
    const sel = p.ed.sel;
    // (at the edge of the column as it is typed, wider than the one kept)
    await p.over((x0 + x1) / 2, (y0 + y1) / 2);
    await p.over(x1, (y0 + y1) / 2);
    await p.frames(30);
    expect(p.edges()).toEqual([EDGE_STRENGTH, 0]);
    const steps = p.doc.history().undoDepth;
    await p.pointer("pointerdown", x1, (y0 + y1) / 2);
    // (come to the other column's width, the mark is over that one as it is while written)
    const other = cells()[1].x1 - cells()[1].x0;
    await p.pointer("pointermove", x0 + other + 0.1, (y0 + y1) / 2);
    expect(p.st().guides!.marks[0].x1).toBeCloseTo(cells()[1].x0, 6);
    await p.pointer("pointermove", x1 - 2, (y0 + y1) / 2);
    await p.frames(3);
    expect(cells()[0].x1).toBeCloseTo(x1 - 2, 6);
    expect([cells()[0].x0, cells()[0].y1]).toEqual([x0, y1]);
    await p.pointer("pointerup", x1 - 2, (y0 + y1) / 2);
    expect(p.ed.sel).toBe(sel);
    expect(p.st().captionEdit).not.toBeNull();
    expect(p.doc.history().undoDepth).toBe(steps + 1);
    // (a right-click among them: their menu, standing on the page)
    await p.pointer("contextmenu", (x0 + cells()[0].x1) / 2, (y0 + y1) / 2, { button: 2 });
    expect(useTextMenu.getState().at?.onPage).toBe(true);
    useTextMenu.getState().close();
    // (a press on the words still puts the caret there)
    await p.over(cells()[1].x1 - 1, (y0 + y1) / 2);
    await p.pointer("pointerdown", cells()[1].x1 - 1, (y0 + y1) / 2);
    await p.pointer("pointerup", cells()[1].x1 - 1, (y0 + y1) / 2);
    expect(p.ed.sel.head).toBe(p.ed.text.indexOf("\n"));
    await p.type("s");
    await p.keep();
    const wide = p.table().grid!.widths![0];
    expect(wide).toBeCloseTo(x1 - 2 - x0 - columnGap(opts.fontPx), 6);
    expect(p.table().text).toBe("no.\tyields\na bit of it all\t92");
    await act(async () => p.doc.undo());
    expect([p.table().text, p.table().grid!.widths![0]]).toEqual(["no.\tyield\n1\t92", wide]);
    await act(async () => p.doc.undo());
    expect(p.table().grid!.widths).toBeUndefined();
  });

  it("saved with the keys in it, is let go back to as it was saved", async () => {
    const p = await opened();
    await p.press("Tab", { shiftKey: true });
    await p.type("60dc");
    await act(async () => (p.field() as unknown as { saved: () => void }).saved());
    expect(p.table().text).toBe("a\tb\n60 °C\td");
    const steps = p.doc.history().undoDepth;
    await act(async () => p.field().ed.replaceSelection("f"));
    expect(p.field().ed.text).toBe("a\tb\n60dcf\td");
    await act(async () => p.field().letGo());
    expect(p.table().text).toBe("a\tb\n60 °C\td");
    expect(p.doc.history().undoDepth).toBe(steps);
  });

  it("goes up and down in its column, to the line nearest in the next row", async () => {
    const p = await opened([["ab", "c\nd"], ["ef", "g"]]);
    const down = (dir: -1 | 1) => act(async () => p.ed.command({ kind: "move", unit: "line", dir, extend: false } as never, true));
    // (from "c", its cell's second line, then the row below; and back)
    await p.caret(3);
    await down(1);
    expect(p.ed.sel.head).toBe(5);
    await down(1);
    expect(p.ed.text.slice(p.ed.sel.head)).toBe("g");
    await down(-1);
    expect(p.ed.sel.head).toBe(5);
    await act(async () => p.ed.command({ kind: "move", unit: "all", dir: -1, extend: false } as never, true));
    await down(1);
    expect(p.ed.text.slice(p.ed.sel.head)).toBe("ef\tg");
    // (in the last row too, from line to line of its cell)
    const last = await opened([["a"], ["b\nc"]]);
    await last.caret(2);
    await act(async () => last.ed.command({ kind: "move", unit: "line", dir: 1, extend: false } as never, true));
    expect(last.ed.sel.head).toBe(4);
  });

  it("typed in, the caret in a cell's number tied to a compound says which: none elsewhere, nor once it is kept", async () => {
    const p = await page([["entry", "product"], ["1", "5a"]]);
    const text = p.table().text;
    let of = 0;
    await act(async () => {
      of = p.st().addAtom(20, 20, "O");
      p.st().addCaption("5a", 20, 17, undefined, undefined, undefined, undefined, { of: { atom: of } });
      p.st().updateCaption(p.id, { marks: [{ from: text.length - 2, to: text.length, of }] });
    });
    await act(async () => p.st().setCaptionEdit({ id: p.id, at: { x: 2, y: 1 } }));
    await p.frames(3);
    const { ed } = p.field();
    const caretAt = (at: number) => act(async () => ((ed.sel = { anchor: at, head: at }), ed.onChange()));
    await caretAt(2);
    expect(p.st().writtenNumbers).toEqual([]);
    await caretAt(text.length - 1);
    expect(p.st().writtenNumbers).toEqual([of]);
    await act(async () => p.field().keep());
    await p.frames(3);
    expect(p.st().writtenNumbers).toEqual([]);
  });
});
