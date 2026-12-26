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
import { tableText } from "../../../../lib/chem/tableWords";
import { pageEvents } from "../utils/pageEvents";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { drawingSvg } from "../fileActions";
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
// (what is set, where it is drawn: told drawn at once)
vi.mock("./Labels2D", async () => {
  const { useLayoutEffect, createElement } = await import("react");
  return {
    WholeTexts2D: ({ texts, onDrawn }: { texts: readonly TextItem[]; onDrawn?: (t: readonly TextItem[]) => void }) => {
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
  /** Where the middle of the light round a table being typed in is. */
  const lit = () => {
    let at: number[] | null = null;
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 5 && o.position.z === 0.04) at = [o.position.x, o.position.y];
    });
    return at as number[] | null;
  };
  return { doc, st, id, frames, lit, strengths, texts, table: () => st().captions.find((c) => c.id === id)!, field: () => io.fields[io.fields.length - 1] as Opened & { key: (e: object) => boolean } };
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
