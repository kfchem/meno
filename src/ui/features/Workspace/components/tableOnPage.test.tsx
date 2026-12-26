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
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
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
import CaptionTyping2D from "./CaptionTyping2D";
import Captions2D from "./Captions2D";
import { heard } from "./pressHeld";
import { EDGE_STRENGTH } from "./TableEdges2D";

type Opened = { ed: WordsEditor; keep: () => void; letGo: () => void };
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
  const { useLayoutEffect, createElement } = await import("react");
  return {
    WholeTexts2D: ({ texts, opacity, onDrawn }: { texts: readonly TextItem[]; opacity?: { current: number }; onDrawn?: (t: readonly TextItem[]) => void }) => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each set of letters
      useLayoutEffect(() => void (io.waits ? io.waits.push(() => onDrawn?.(texts)) : onDrawn?.(texts)), [JSON.stringify(texts)]);
      return createElement("group", { userData: { texts, opacity } });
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
  /** Each text drawn, where it is on the page. */
  const texts = () => {
    const out: { text: string; x: number; y: number }[] = [];
    three.scene.traverse((o) => {
      const items = o.userData.texts as TextItem[] | undefined;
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
  const opened = async () => {
    const p = await page(SAID);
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
    const p = await opened();
    const { xs, middle } = p.was;
    const first = xs[1] - xs[0];
    await p.pointer("pointerdown", xs[2], middle);
    await p.pointer("pointermove", xs[0] - 5, middle);
    expect(p.table().grid!.widths![1]).toBeCloseTo(opts.fontPx, 6);
    await p.pointer("pointermove", xs[1] + first + 0.1, middle);
    expect(now(p).xs[2] - xs[1]).toBeCloseTo(first, 6);
    expect(p.st().guides?.marks).toHaveLength(1);
    await p.pointer("pointermove", xs[1] + first + 0.1, middle, { altKey: true, metaKey: true });
    expect(now(p).xs[2] - xs[1]).toBeCloseTo(first + 0.1, 6);
    await p.pointer("pointerup", xs[1] + first + 0.1, middle);
    expect(p.st().guides ?? null).toBeNull();
  });

  it("double-clicked, lets its column fit again, eased, as one step; clicked once, or where nothing was given, does nothing", async () => {
    const p = await opened();
    const { xs, middle, top } = p.was;
    const click = async (x: number) => (await p.pointer("pointerdown", x, middle), await p.pointer("pointerup", x, middle));
    await click(xs[2]);
    await click(xs[2]);
    expect(p.table().grid).toEqual({});
    // (nor is it a click on the words under it)
    expect([p.st().selCaptions.size, p.st().captionEdit]).toEqual([0, null]);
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

  it("keeps its cells apart whatever is deleted or put in, and lets an empty row go", async () => {
    const p = await opened();
    await p.caret(2);
    await p.erase(-1);
    expect(p.ed.text).toBe("a\tb\nc\td");
    await act(async () => p.ed.command({ kind: "selectAll" } as never, true));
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
    await act(async () => (ed.command({ kind: "selectAll" } as never, true), ed.replaceSelection("")));
    await p.keep();
    expect(p.st().captions).toEqual([]);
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
