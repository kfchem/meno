import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import { DrawnLayoutContext, DrawnZoomContext, drawnZoomOf, type DrawnLayout } from "./drawnLayoutContext";
import { editorLayoutOptions } from "../layoutOptions";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import Captions2D from "./Captions2D";
import { IS_MAC } from "../../../../lib/doc/shortcuts";
import { longPressMs } from "../longPress";
import { heardOnMac } from "../../../../test/macCtrl";

// Words on the page pressed through the real component (Captions2D's own press, the pointer's moves on the window), as any thing on the
// page is: a click selects them, a click on them selected alone - or a double-click - writes them anew, the caret at the click; a drag
// moves them at once - alone, lined up with what is near, the selection left as it is, or the selection they are in with more.
// (docs/EDITOR-2D.md, *Text*)

// (the words' letters are drawn by a typeface loaded in the app: none here)
vi.mock("./Labels2D", () => ({ WholeTexts2D: () => null }));
// (nor a page to give the pointer to: a drag of their edge holds Meno's sideways one)
vi.mock("../../../theme/cursors", async (actual) => ({ ...(await actual<typeof import("../../../theme/cursors")>()), holdCursor: () => () => undefined }));

// (the system the press is on, whatever system the tests run on - on a Mac a Ctrl-press is the system's right-click)
const platform = vi.hoisted(() => ({ mac: null as boolean | null }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  const mac = () => platform.mac ?? real.IS_MAC;
  return {
    ...real,
    get IS_MAC() {
      return mac();
    },
    asksForMenu: (e: Parameters<typeof real.asksForMenu>[0], m = mac()) => real.asksForMenu(e, m),
    addsToSelection: (e: Parameters<typeof real.addsToSelection>[0], m = mac()) => real.addsToSelection(e, m),
    copiesOnDrag: (e: Parameters<typeof real.copiesOnDrag>[0], m = mac()) => real.copiesOnDrag(e, m),
  };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

/** A renderer that draws nothing: every call answered, nothing done. */
function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = {
    render: none,
    getPixelRatio: () => 1,
    domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) },
    xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none },
  };
  return new Proxy(own, handler);
}

type Listener = (e: { clientX: number; clientY: number; pointerId: number; button: number }) => void;
const listeners = new Map<string, Set<Listener>>();
/** A press as the page hears it, on the system it is on. */
const pressed = (e: Record<string, unknown>) => (platform.mac ? heardOnMac()("pointerdown", e)! : e);
const fire = (type: string, x: number, y: number) => {
  for (const f of [...(listeners.get(type) ?? [])]) f({ clientX: x, clientY: y, pointerId: 1, button: 0 });
};
/** A key pressed or let go, as the window hears it; whether it was kept from anyone else. */
const fireKey = (type: string, key: string) => {
  let kept = false;
  const e = { type, key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, preventDefault: () => undefined, stopPropagation: () => void (kept = true) };
  for (const f of [...(listeners.get(type) ?? [])]) (f as unknown as (k: typeof e) => void)(e);
  return kept;
};
const mounted: (() => Promise<void>)[] = [];
const was = (globalThis as { window?: unknown }).window;
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
  platform.mac = null;
});

// (1 unit is 40 px on the screen, the page's middle at the screen's: 400, 300)
const PX = 40;
const screenOf = (x: number, y: number) => ({ x: 400 + x * PX, y: 300 - y * PX });

async function page() {
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    requestAnimationFrame: (f: (t: number) => void) => (f(0), 1),
    cancelAnimationFrame: () => undefined,
    setTimeout: (f: () => void, ms: number) => globalThis.setTimeout(f, ms),
    clearTimeout: (h: number) => globalThis.clearTimeout(h),
  };
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const st = () => store.getState();
  // (free words, other words on their line further along; well away from them - nothing to line up with - a structure of two atoms
  //  with its number under it, and an arrow with words over it)
  const free = st().addCaption("heat", 0, 0);
  const other = st().addCaption("then", 6, 0);
  const a = st().addAtom(-30, -30, "C");
  const b = st().addAtom(-28.5, -30, "O");
  st().addBond(a, b);
  const number = st().addCaption("1", -29.25, -32, undefined, undefined, undefined, undefined, { of: { atom: a } });
  const arrow = st().addArrow(30, 30);
  const over = st().addCaption("Pd(PPh3)4", 30, 31, arrow);
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const layout = { atoms: [], bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout;
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={layout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(1)}>
            <Captions2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  mounted.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): { scene: THREE.Scene; camera: THREE.OrthographicCamera } } }>).get(canvas)!.store.getState();
  three.camera.zoom = PX;
  three.camera.updateProjectionMatrix();
  three.camera.updateMatrixWorld();
  /** The press of the words `id`: their hold's handler, found where they stand. */
  const downOf = (id: number) => {
    const c = st().captions.find((x) => x.id === id)!;
    let down: ((e: unknown) => void) | null = null;
    three.scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
      if (!h || down || o.type !== "Group" || !o.parent) return;
      if (Math.abs(o.parent.position.x - c.x) < 1e-9 && Math.abs(o.parent.position.y - c.y) < 1e-9) down = h;
    });
    expect(down).not.toBeNull();
    return down!;
  };
  const press = async (id: number, at: { x: number; y: number }, keys: Partial<PointerEvent> = {}) => {
    const down = downOf(id);
    await act(async () => down({ stopPropagation: () => undefined, nativeEvent: pressed({ clientX: at.x, clientY: at.y, button: 0, buttons: 1, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...keys }) }));
  };
  /** The right edge of the words `id`, the pointer on them, dragged 80 px further right, `keys` held; how wide they are set then. */
  const widen = async (id: number, keys: Partial<PointerEvent> = {}) => {
    await act(async () => st().setHoveredCaption(id));
    const c = st().captions.find((x) => x.id === id)!;
    let edge: { x: number; down: (e: unknown) => void } | null = null;
    three.scene.traverse((o) => {
      const h = (o as unknown as { __r3f?: { handlers?: { onPointerDown?: (e: unknown) => void } } }).__r3f?.handlers?.onPointerDown;
      const at = o.parent?.position;
      if (h && at && o.position.x > 0 && Math.abs(at.x - c.x) < 1e-9 && Math.abs(at.y - c.y) < 1e-9) edge = { x: o.position.x, down: h };
    });
    expect(edge).not.toBeNull();
    const from = screenOf(c.x + edge!.x, c.y);
    await act(async () => edge!.down({ stopPropagation: () => undefined, nativeEvent: pressed({ clientX: from.x, clientY: from.y, button: 0, buttons: 1, pointerId: 1, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...keys }) }));
    await act(async () => fire("pointermove", from.x + 80, from.y));
    await act(async () => fire("pointerup", from.x + 80, from.y));
    return st().captions.find((x) => x.id === id)!.width ?? null;
  };
  /** A click on the words `id`, `dx` pixels right of their middle, `keys` held. */
  const click = async (id: number, dx = 0, keys: Partial<PointerEvent> = {}) => {
    const c = st().captions.find((x) => x.id === id)!;
    const at = screenOf(c.x, c.y);
    await press(id, { x: at.x + dx, y: at.y }, keys);
    await act(async () => fire("pointerup", at.x + dx, at.y));
  };
  /** A drag from the middle of the words `id` by `dx`, `dy` pixels, in two moves. */
  const drag = async (id: number, dx: number, dy: number) => {
    const c = st().captions.find((x) => x.id === id)!;
    const at = screenOf(c.x, c.y);
    await press(id, at);
    await act(async () => fire("pointermove", at.x + dx / 2, at.y + dy / 2));
    await act(async () => fire("pointermove", at.x + dx, at.y + dy));
    const guides = st().guides;
    await act(async () => fire("pointerup", at.x + dx, at.y + dy));
    return guides;
  };
  /** A drag of the words `id` begun, by `dx`, `dy` pixels, and held. */
  const lead = async (id: number, dx: number, dy: number, keys: Partial<PointerEvent> = {}) => {
    const c = st().captions.find((x) => x.id === id)!;
    const from = screenOf(c.x, c.y);
    await press(id, from, keys);
    await act(async () => fire("pointermove", from.x + dx, from.y + dy));
    return from;
  };
  const at = (id: number) => {
    const c = st().captions.find((x) => x.id === id)!;
    return { x: c.x, y: c.y };
  };
  /** A press on the middle of the words `id`, `keys` held, held still past a long press and let go - or, `dx` given, dragged from there by it. */
  const hold = async (id: number, keys: Partial<PointerEvent> = {}, dx = 0) => {
    const c = st().captions.find((x) => x.id === id)!;
    const from = screenOf(c.x, c.y);
    vi.useFakeTimers();
    try {
      await press(id, from, keys);
      await act(async () => void vi.advanceTimersByTime(longPressMs() + 20));
      if (dx) {
        await act(async () => fire("pointermove", from.x + dx / 2, from.y));
        await act(async () => fire("pointermove", from.x + dx, from.y));
      }
      await act(async () => fire("pointerup", from.x + dx, from.y));
    } finally {
      vi.useRealTimers();
    }
  };
  return { doc, st, a, b, number, free, other, arrow, over, click, drag, hold, lead, widen, at };
}

describe("a click on words", () => {
  it("selects them alone, at once, and writes nothing; the selection is no undo step", async () => {
    const { doc, st, a, free, click } = await page();
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    const depth = doc.history().undoDepth;
    await click(free);
    expect([...st().selCaptions]).toEqual([free]);
    expect(st().sel.atoms.size).toBe(0);
    expect(st().captionEdit).toBeNull();
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("again, they selected alone: written anew, the caret where it was pressed - their selection let go", async () => {
    const { st, free, click } = await page();
    await click(free);
    // (12 px right of their middle: 0.3 units)
    await click(free, 12);
    const c = st().captions.find((x) => x.id === free)!;
    expect(st().captionEdit).toMatchObject({ id: free, at: { x: c.x, y: c.y } });
    expect(st().captionEdit?.press?.at.x).toBeCloseTo(c.x + 0.3, 6);
    expect(st().captionEdit?.press?.at.y).toBeCloseTo(c.y, 6);
    expect(st().captionEdit?.press?.client).toEqual({ x: 412, y: 300 });
    expect(st().captionEdit?.press?.drag).toBe(false);
    expect(st().selCaptions.size).toBe(0);
  });

  it("twice, not selected - a double-click: written anew at the second, as the words over an arrow and a structure's number are", async () => {
    for (const which of ["free", "over", "number"] as const) {
      const p = await page();
      const id = p[which];
      await p.click(id);
      expect(p.st().captionEdit).toBeNull();
      await p.click(id, -8);
      expect(p.st().captionEdit?.id).toBe(id);
      expect(p.st().captionEdit?.press?.at.x).toBeCloseTo(p.at(id).x - 0.2, 6);
    }
  });

  it("on them selected with more - other words, or carried with a structure selected - selects them alone and writes nothing", async () => {
    const { st, a, b, number, free, other, click } = await page();
    st().selectCaptions([free, other]);
    await click(free);
    expect([...st().selCaptions]).toEqual([free]);
    expect(st().captionEdit).toBeNull();
    // (the number among its structure's atoms selected)
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    await click(number);
    expect([...st().selCaptions]).toEqual([number]);
    expect(st().sel.atoms.size).toBe(0);
    expect(st().captionEdit).toBeNull();
    // (then again: written anew)
    await click(number);
    expect(st().captionEdit?.id).toBe(number);
  });

  it("with Shift: as with no key - selects, then writes; with Ctrl or Cmd: added to the selection, or taken out, never written", async () => {
    const { st, free, click } = await page();
    const shift = { shiftKey: true };
    await click(free, 0, shift);
    expect([...st().selCaptions]).toEqual([free]);
    await click(free, 0, shift);
    expect(st().captionEdit?.id).toBe(free);
    const p = await page();
    const add = IS_MAC ? { metaKey: true } : { ctrlKey: true };
    await p.click(p.free, 0, add);
    await p.click(p.other, 0, add);
    expect([...p.st().selCaptions].sort()).toEqual([p.free, p.other].sort());
    await p.click(p.free, 0, add);
    expect([...p.st().selCaptions]).toEqual([p.other]);
    await p.click(p.other, 0, add);
    expect(p.st().selCaptions.size).toBe(0);
    expect(p.st().captionEdit).toBeNull();
  });
});

describe("words dragged", () => {
  it("not selected: they move alone at once, the selection left as it is, lined up with the words beside them; one undo step", async () => {
    const { doc, st, a, free, drag, at } = await page();
    st().setSel({ atoms: new Set([a]), bonds: new Set() });
    const depth = doc.history().undoDepth;
    // (1 unit along, 4 px down: within the guides' reach of the line of words beside them - put back on it)
    const guides = await drag(free, 40, 4);
    expect(at(free).x).toBeCloseTo(1, 6);
    expect(at(free).y).toBeCloseTo(0, 6);
    expect(guides).not.toBeNull();
    expect([...st().sel.atoms]).toEqual([a]);
    expect(st().selCaptions.size).toBe(0);
    expect(st().model.atoms.find((x) => x.id === a)!.x).toBe(-30);
    expect(st().captionEdit).toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(st().guides).toBeNull();
  });

  it("out of the guides' reach: where the pointer put them", async () => {
    const { free, drag, at } = await page();
    await drag(free, 40, 40);
    expect(at(free).x).toBeCloseTo(1, 6);
    expect(at(free).y).toBeCloseTo(-1, 6);
  });

  it("selected alone: they move, still selected; no letters selected, nothing written", async () => {
    const { doc, st, free, drag, at } = await page();
    st().selectCaptions([free]);
    const depth = doc.history().undoDepth;
    await drag(free, 80, 40);
    expect(at(free)).toEqual({ x: expect.closeTo(2, 6), y: expect.closeTo(-1, 6) });
    expect([...st().selCaptions]).toEqual([free]);
    expect(st().captionEdit).toBeNull();
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("selected with more: the selection moves, as one undo step", async () => {
    const { doc, st, free, other, drag, at } = await page();
    st().selectCaptions([free, other]);
    const depth = doc.history().undoDepth;
    await drag(free, 80, 40);
    expect(at(free).x).toBeCloseTo(2, 6);
    expect(at(other).x).toBeCloseTo(8, 6);
    expect(at(other).y).toBeCloseTo(-1, 6);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("a structure's number, its structure selected: the structure moves with it", async () => {
    const { st, a, b, number, drag, at } = await page();
    st().setSel({ atoms: new Set([a, b]), bonds: new Set() });
    await drag(number, 80, 0);
    expect(at(number).x).toBeCloseTo(-27.25, 6);
    expect(st().model.atoms.find((x) => x.id === a)!.x).toBeCloseTo(-28, 6);
  });

  it("a structure's number, nothing selected: it alone, still its structure's", async () => {
    const { st, a, number, drag, at } = await page();
    await drag(number, 0, 40);
    expect(at(number).y).toBeCloseTo(-33, 6);
    expect(st().model.atoms.find((x) => x.id === a)!.y).toBe(-30);
    expect(st().captions.find((x) => x.id === number)!.of).toEqual({ atom: a });
  });

  it("over an arrow: they go alone, the arrow where it stands - put down well away, words of their own; near it, over it again", async () => {
    const { st, over, arrow, drag, at } = await page();
    // (5 units up)
    await drag(over, 0, -200);
    expect(at(over).y).toBeCloseTo(36, 6);
    expect(st().captions.find((x) => x.id === over)!.arrow).toBeUndefined();
    expect(st().arrows.find((x) => x.id === arrow)).toMatchObject({ x: 30, y: 30 });
    // (back down by it: over it again)
    await drag(over, 0, 190);
    expect(st().captions.find((x) => x.id === over)!.arrow).toBe(arrow);
    expect(st().arrows.find((x) => x.id === arrow)).toMatchObject({ x: 30, y: 30 });
  });
});

describe("a long press on words (docs/EDITOR-2D.md, *What a long press takes*)", () => {
  it("over an arrow: the arrow and all its words, whatever was selected let go; a drag from there moves them all, one undo step", async () => {
    const { doc, st, free, arrow, over, hold, at } = await page();
    const under = st().addCaption("rt", 30, 29, arrow);
    st().selectCaptions([free]);
    const depth = doc.history().undoDepth;
    await hold(over);
    expect([[...st().selArrows], [...st().selCaptions].sort((x, y) => x - y)]).toEqual([[arrow], [over, under].sort((x, y) => x - y)]);
    // (taking a selection is no step)
    expect(doc.history().undoDepth).toBe(depth);
    await hold(over, {}, 80);
    // (80 px, 2 units, on all three; the free words let go stay)
    expect([st().arrows.find((x) => x.id === arrow)!.x, at(over).x, at(under).x]).toEqual([32, 32, 32]);
    expect(at(free).x).toBe(0);
    expect(doc.history().undoDepth).toBe(depth + 1);
  });

  it("a structure's number: it and its structure; free words: themselves", async () => {
    const { st, a, b, number, free, hold } = await page();
    await hold(number);
    expect([[...st().sel.atoms].sort((x, y) => x - y), [...st().selCaptions]]).toEqual([[a, b].sort((x, y) => x - y), [number]]);
    await hold(free);
    expect([st().sel.atoms.size, [...st().selCaptions]]).toEqual([0, [free]]);
  });

  it("with Shift, Ctrl or Cmd, or Option or Alt held: no long press - nothing taken with them", async () => {
    const { st, arrow, over, hold } = await page();
    for (const keys of [{ shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
      st().clearSel();
      await hold(over, keys);
      expect(st().selArrows.has(arrow)).toBe(false);
    }
  });
});

describe("words being dragged, let go by Escape - which an undo sends", () => {
  it("are back over their arrow, no step left; the pointer led on moves nothing, and the button coming up is no click", async () => {
    const { doc, st, over, arrow, lead, at } = await page();
    const was = at(over);
    const depth = doc.history().undoDepth;
    const from = await lead(over, 200, 160);
    expect(at(over).x).toBeCloseTo(was.x + 5, 6);
    expect(st().captions.find((c) => c.id === over)!.arrow ?? null).toBeNull();
    let kept = false;
    await act(async () => void (kept = fireKey("keydown", "Escape")));
    expect(kept).toBe(true);
    expect(at(over)).toEqual(was);
    expect(st().captions.find((c) => c.id === over)!.arrow).toBe(arrow);
    expect(doc.history().undoDepth).toBe(depth);
    await act(async () => fire("pointermove", from.x + 300, from.y));
    await act(async () => fire("pointerup", from.x + 300, from.y));
    expect(at(over)).toEqual(was);
    expect(doc.history().undoDepth).toBe(depth);
    expect(st().selCaptions.size).toBe(0);
    expect(st().panHold.active).toBe(false);
  });
});

describe("a Ctrl-press on words", () => {
  it("on a Mac is the right press's: a click selects nothing of its own and a drag moves nothing", async () => {
    platform.mac = true;
    const { doc, st, free, click, lead, at } = await page();
    const was = at(free);
    const depth = doc.history().undoDepth;
    await click(free, 0, { ctrlKey: true });
    expect(st().selCaptions.size).toBe(0);
    expect(st().panHold.active).toBe(false);
    const from = await lead(free, 80, 0, { ctrlKey: true });
    await act(async () => fire("pointerup", from.x + 80, from.y));
    expect(at(free)).toEqual(was);
    expect(doc.history().undoDepth).toBe(depth);
  });

  it("on a Mac sets no width by their edge, and leaves no undo step; off a Mac it does, as the main press", async () => {
    platform.mac = true;
    const mac = await page();
    const depth = mac.doc.history().undoDepth;
    expect(await mac.widen(mac.free, { ctrlKey: true })).toBeNull();
    expect(mac.doc.history().undoDepth).toBe(depth);
    platform.mac = false;
    const off = await page();
    expect(await off.widen(off.free, { ctrlKey: true })).toBeGreaterThan(1);
  });

  it("off a Mac is the main press it was: they are added to the selection", async () => {
    platform.mac = false;
    const { st, free, click } = await page();
    await click(free, 0, { ctrlKey: true });
    expect([...st().selCaptions]).toEqual([free]);
  });
});
