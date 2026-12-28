import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { pageEvents } from "../utils/pageEvents";
import type { WordsEditor } from "../utils/wordsEditor";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import CaptionTyping2D from "./CaptionTyping2D";
import { captionBox, type Box } from "../utils/extent";

type Opened = { ed: WordsEditor; keep: () => void; letGo: () => void; saved?: () => void };
const io = vi.hoisted(() => ({ fields: [] as unknown[] }));
// (the words' own text field is a box in the browser's document, which this page has none of: what it is given kept, and told as the box would tell it)
vi.mock("./pageField", async (original) => ({
  ...(await original<typeof import("./pageField")>()),
  pageField: (_canvas: unknown, ed: unknown, o: object) => {
    io.fields.push({ ed, ...o });
    return { field: new Proxy({}, { get: () => () => undefined }), dispose: () => undefined };
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  io.fields.length = 0;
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
  return new Proxy(
    { render: none, getPixelRatio: () => 1, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } },
    handler,
  );
}

/**
 * Words being typed on the page as the workspace is saved (Ctrl/Cmd+S;
 * docs/FILE-IO.md, *The save keys*): in what is saved, as leaving them
 * would have put them there - and typed in on, their caret where it was.
 */
async function page() {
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
  const st = () => store.getState();
  const canvas = win.part(win.part(win.part()));
  const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms: [], bonds: [], opts: editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE)), layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(20)}>
            <CaptionTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  /** The field the words are typed in now. */
  const field = () => io.fields[io.fields.length - 1] as Opened;
  const type = (text: string) =>
    act(async () => {
      const { ed } = field();
      const at = ed.sel.head;
      ed.edit({ from: at, to: at, insert: text });
    });
  return {
    st,
    field,
    type,
    open: (id: number | null, of?: { atom: number }, at = { x: 0, y: 0 }) => act(async () => st().setCaptionEdit({ id, at, ...(of ? { of } : {}) })),
    framed: (box: Box) => act(async () => void doc.edit("frame", (d) => ({ ...d, conversations: [{ id: 1, ...box }] as never }))),
    saved: () => act(async () => field().saved?.()),
    keep: () => act(async () => field().keep()),
    letGo: () => act(async () => field().letGo()),
    texts: () => st().captions.map((c) => c.text),
    steps: () => doc.history().undoDepth,
  };
}

describe("words being typed as the workspace is saved", () => {
  it("are in it, and typed in on where the caret was - the space just typed still there", async () => {
    const w = await page();
    await w.open(null);
    await w.type("reflux ");
    await w.saved();
    expect(w.texts()).toEqual(["reflux"]);
    expect(w.st().captionEdit?.id).toBe(w.st().captions[0].id);
    expect([w.field().ed.text, w.field().ed.sel]).toEqual(["reflux ", { anchor: 7, head: 7 }]);
    await w.type("2 h");
    await w.keep();
    // (the one caption, written on: none beside it)
    expect(w.texts()).toEqual(["reflux 2 h"]);
    expect(w.st().captionEdit).toBeNull();
  });
  it("saved again with nothing typed since: no change, no step to undo", async () => {
    const w = await page();
    await w.open(null);
    await w.type("reflux");
    await w.saved();
    const steps = w.steps();
    await w.saved();
    await w.saved();
    await w.keep();
    expect([w.texts(), w.steps()]).toEqual([["reflux"], steps]);
  });
  it("undone in their field after a save, to what was typed before it", async () => {
    const w = await page();
    await w.open(null);
    await w.type("reflux");
    await w.saved();
    await act(async () => w.field().ed.undo());
    expect(w.field().ed.text).toBe("");
    await act(async () => w.field().ed.redo());
    expect(w.field().ed.text).toBe("reflux");
  });
  it("let go after a save with Escape: as they were saved", async () => {
    const w = await page();
    await w.open(null);
    await w.type("reflux");
    await w.saved();
    await w.type(" 2 h");
    await w.letGo();
    expect(w.texts()).toEqual(["reflux"]);
  });
  it("none typed yet: nothing put on the page, and their field still open", async () => {
    const w = await page();
    await w.open(null);
    await w.saved();
    expect(w.texts()).toEqual([]);
    await w.type("reflux");
    await w.keep();
    expect(w.texts()).toEqual(["reflux"]);
  });
});

describe("a compound's number typed under its structure", () => {
  const bold = (text: string) => [{ from: 0, to: text.length, bold: true }];
  const under = async (text: string, before?: (w: Awaited<ReturnType<typeof page>>) => Promise<void>) => {
    const w = await page();
    const atom = w.st().addAtom(0, 3, "C");
    await w.open(null, { atom });
    if (before) await before(w);
    await w.type(text);
    await w.keep();
    return { w, atom, c: w.st().captions[0] };
  };

  it("is set as Number compounds sets one, bold: 4, 5a, S3, A, IV", async () => {
    for (const text of ["4", "5a", "S3", "A", "IV", "7'"]) {
      const { c, atom } = await under(text);
      expect([c.text, c.marks, c.of]).toEqual([text, bold(text), { atom }]);
      // (one of digits is its compound's number at once; a name is words)
      expect(c.number).toBe(/^\d/.test(text) ? true : undefined);
    }
  });

  it("a name, a yield or words beside a number stay as they are typed", async () => {
    for (const text of ["PhMe", "94%", "4, 94%", "5 mg", "2,6-lutidine", "Ar"]) expect((await under(text)).c.marks).toBeUndefined();
  });

  it("free on the page, a number is words as any; set bold and made plain after, it stays plain", async () => {
    const w = await page();
    await w.open(null);
    await w.type("4");
    await w.keep();
    expect(w.st().captions[0].marks).toBeUndefined();
    const { w: v, c } = await under("4");
    await act(async () => v.st().updateCaption(c.id, { marks: [] }));
    await v.open(c.id);
    await v.type("a");
    await v.keep();
    expect([v.st().captions[0].text, v.st().captions[0].marks]).toEqual(["4a", undefined]);
  });

  it("saved as it is typed, and written on to a name: no letter of it left bold", async () => {
    const { w, c } = await under("-epi", async (page) => {
      await page.type("4");
      await page.saved();
      expect(page.st().captions[0].marks).toEqual(bold("4"));
    });
    expect([w.texts(), c.marks]).toEqual([["4-epi"], undefined]);
  });
});

describe("words typed in a conversation's frame", () => {
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const FRAME = { x0: -20, y0: -10, x1: 20, y1: 10 };
  it("beside its edge lie inside it, new and written on; those over its edge before stay where they are, and so do words beside it", async () => {
    const w = await page();
    await w.framed(FRAME);
    await w.open(null, undefined, { x: 19, y: 0 });
    await w.type("solvent and base");
    await w.keep();
    const first = w.st().captions[0];
    const box = captionBox(first, opts);
    expect(box.x1).toBeCloseTo(20 - opts.fontPx / 2, 6);
    expect(first.y).toBe(0);
    // (written on: longer, and inside still)
    await w.open(first.id, undefined, { x: first.x, y: first.y });
    await w.type(" and time");
    await w.keep();
    const longer = captionBox(w.st().captions[0], opts);
    expect(longer.x1).toBeCloseTo(20 - opts.fontPx / 2, 6);
    expect(longer.x1 - longer.x0).toBeGreaterThan(box.x1 - box.x0);
    // (put over the edge by hand, then written on: left there)
    await act(async () => w.st().updateCaption(first.id, { x: 19, y: 3 }));
    await w.open(first.id, undefined, { x: 19, y: 3 });
    await w.type("!");
    await w.keep();
    expect(w.st().captions[0]).toMatchObject({ x: 19, y: 3 });
    await w.open(null, undefined, { x: 21, y: -5 });
    await w.type("solvent and base");
    await w.keep();
    expect(w.st().captions[1]).toMatchObject({ x: 21, y: -5 });
  });
});
