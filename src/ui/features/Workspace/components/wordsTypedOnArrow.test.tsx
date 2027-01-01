/**
 * Words typed with a reaction arrow chosen (docs/EDITOR-2D.md, *Words typed in the field*): the key opens the field *Add text* opens
 * over that arrow, what it gives in it already. Through the components and the field they type through, each key sent as a browser
 * sends it: heard down from the window to what has the keys, and written by what has them then, unless it was taken.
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
import { wordsSet } from "../../../../lib/chem/captions";
import { arrowLines, headLines, wordsHead, wordsLines } from "../../../../lib/chem/arrowBranches";
import { labelSetOf, type TextItem } from "../../../../lib/chem/layout2d";
import { CARET } from "../../../theme/colors";
import { pageEvents } from "../utils/pageEvents";
import { wordsAsLaid } from "../utils/arrowWords";
import { openedOver } from "../utils/wordsTyped";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import { letViewGoalGo, viewGoalOf } from "./viewGoal";
import BondsPick2D from "./BondsPick2D";
import CaptionTyping2D from "./CaptionTyping2D";
import LabelTyping2D from "./LabelTyping2D";

// (where the pointer is, LabelTyping2D hears of from the window there is as it is read: what it listens with, kept, to be told)
const moved = vi.hoisted(() => {
  const heard: ((e: unknown) => void)[] = [];
  vi.stubGlobal("window", { addEventListener: (type: string, f: (e: unknown) => void) => void (type === "pointermove" && heard.push(f)), removeEventListener: () => undefined, navigator: { userAgent: "", platform: "", maxTouchPoints: 0 } });
  return (clientX: number, clientY: number) => heard.forEach((f) => f({ clientX, clientY }));
});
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

// (a Mac, whose Option gives signs, wherever this runs)
vi.mock("../../../../lib/doc/shortcuts", async (actual) => ({ ...(await actual<typeof import("../../../../lib/doc/shortcuts")>()), IS_MAC: true }));

extend(THREE as never);
const acts = (on: boolean) => void ((globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = on);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  acts(true);
  for (const f of gone.splice(0).reverse()) await f();
  vi.unstubAllGlobals();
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

/** What has the keys: a box, or (null) the page. */
let has: Area | null = null;
const give = (to: Area | null) => void (has = to);
/** A text box as far as the field uses one: what it holds and has selected, and the keys, which it gets and loses as a browser has it. */
class Area extends Part {
  readonly tagName = "TEXTAREA";
  value = "";
  selectionStart = 0;
  selectionEnd = 0;
  setSelectionRange(a: number, b: number) {
    [this.selectionStart, this.selectionEnd] = [a, b];
  }
  focus() {
    give(this);
    this.dispatchEvent(pageEvent("focus", { bubbles: false }));
  }
  remove() {
    if (has === this) give(null);
  }
  /** `text` written at its caret, as its own key does. */
  write(text: string) {
    this.value = this.value.slice(0, this.selectionStart) + text + this.value.slice(this.selectionEnd);
    this.selectionStart = this.selectionEnd = this.selectionStart + text.length;
    this.dispatchEvent(pageEvent("input", {}));
  }
}

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
const ZOOM = 20;

/** A page with a level reaction arrow in its middle, chosen alone, and ethane (atoms 1-2) well under it. */
async function page() {
  has = null;
  const win = new PointerPage(800, 600);
  vi.stubGlobal("window", win);
  vi.stubGlobal("HTMLElement", Part);
  vi.stubGlobal("HTMLTextAreaElement", Area);
  vi.stubGlobal("PointerEvent", function PointerEvent(type: string, init: Record<string, unknown>) {
    return pageEvent(type, init);
  });
  Object.assign(win, { setInterval: () => 0, clearInterval: () => undefined });
  const host = win.part();
  Object.assign(host, { appendChild: () => undefined });
  vi.stubGlobal("document", { body: host, createElement: (tag: string) => (tag === "textarea" ? new Area(win, host) : { getContext: () => null }), get activeElement() { return has; }, addEventListener: () => undefined, removeEventListener: () => undefined });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const atoms = [
    { id: 1, x: -1, y: -9, el: "C" },
    { id: 2, x: 1, y: -9, el: "C" },
  ];
  st().pasteModel({ atoms, bonds: [{ id: 3, a: 1, b: 2, order: 1 }] } as unknown as never);
  st().addArrow(0, 0);
  const arrow = st().arrows[0].id;
  st().clearSel();
  st().selectArrows([arrow]);
  const canvas = new Part(win, host);
  const el = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(el);
  acts(true);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: ZOOM, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <DrawnLayoutContext.Provider value={{ atoms, bonds: [], opts, layout: { texts: [], lines: [] }, laidAt: 1 } as unknown as DrawnLayout}>
          <DrawnZoomContext.Provider value={drawnZoomOf(ZOOM)}>
            <BondsPick2D />
            <LabelTyping2D />
            <CaptionTyping2D />
          </DrawnZoomContext.Provider>
        </DrawnLayoutContext.Provider>
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = (_roots as unknown as Map<HTMLCanvasElement, { store: { getState(): RootState } }>).get(el)!.store.getState();
  const cam = three.camera as THREE.OrthographicCamera;
  let t = 0;
  const frame = () => act(async () => three.advance((t += 1 / 60), true));
  const placeOf = (o: THREE.Object3D) => {
    const p = { x: 0, y: 0 };
    for (let q: THREE.Object3D | null = o; q; q = q.parent) [p.x, p.y] = [p.x + q.position.x, p.y + q.position.y];
    return p;
  };
  /** Each word written, as it is drawn: a line set whole, by its first. */
  const drawn = () => {
    const out: { text: string; x: number; y: number; opacity?: number }[] = [];
    three.scene.traverse((o) => {
      const p = o.userData.texts && placeOf(o);
      for (const i of (o.userData.texts as TextItem[] | undefined) ?? []) out.push({ text: i.text, x: p!.x + i.x, y: p!.y + i.y, ...(i.opacity != null ? { opacity: i.opacity } : {}) });
    });
    return out;
  };
  /** Where the caret is drawn. */
  const caret = () => {
    let at: { x: number; y: number } | null = null;
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 32 && (o.material as THREE.MeshBasicMaterial).color.equals(new THREE.Color(CARET.color))) at = placeOf(o);
    });
    return at!;
  };
  /** One key, the page's own microtasks run before it writes - as a browser runs them after each listener -: heard by what has the keys, then written by what has them. */
  const pressed = async (key: string, more: Record<string, unknown> = {}) => {
    const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : /^\d$/.test(key) ? `Digit${key}` : "";
    const e = pageEvent("keydown", { key, code, keyCode: 0, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, repeat: false, isComposing: false, ...more });
    win.propagate(has, e);
    for (let i = 0; i < 5; i++) await Promise.resolve();
    if (!e.defaultPrevented && has && [...key].length === 1) has.write(key);
    return e;
  };
  const key = (k: string, more?: Record<string, unknown>) => act(async () => pressed(k, more));
  const keys = async (text: string) => {
    for (const k of text) await key(k);
  };
  const boxes = () => wordsAsLaid(st(), opts).map((c) => ({ ...c, ...wordsSet(c, opts, labelSetOf(opts)) }));
  /** The room lit round the words. */
  const light = () => {
    let room: number[] = [];
    three.scene.traverse((o) => {
      if (o instanceof THREE.Mesh && o.renderOrder === 5) room = [placeOf(o).x, placeOf(o).y, (o.geometry as THREE.PlaneGeometry).parameters.width, (o.geometry as THREE.PlaneGeometry).parameters.height];
    });
    return room;
  };
  return { doc, store, st, arrow, cam, frame, drawn, caret, light, key, keys, pressed, boxes, steps: () => doc.history().undoDepth, does: (f: () => void) => act(async () => f()) };
}
type Page = Awaited<ReturnType<typeof page>>;

/** The words on the page: what they say, where they lie, and whose they are. */
const words = (w: Page) => w.st().captions.map(({ text, marks, x, y, arrow }) => ({ text, marks, x, y, arrow }));
/** The same words put over the arrow by its menu's *Add text*, right-clicked at (0, 0), and typed. */
async function byAddText(w: Page, text: string) {
  await w.does(() => w.st().setCaptionEdit({ id: null, at: openedOver(w.st(), w.st().arrows[0], { x: 0, y: 0 }) }));
  await w.keys(text);
  await w.key("Enter");
}

describe("a letter, a digit or a sign typed with a reaction arrow chosen", () => {
  it("opens words over it, the first letter in them, and they are kept by Enter as Add text keeps them: one step to undo", async () => {
    for (const text of ["K2CO3, DMF", "80 C, 2 h", "(5 mol%)", "-78dc", "\u5BA4\u6E29"]) {
      const w = await page();
      const steps = w.steps();
      const e = await w.key(text[0]);
      expect([e.defaultPrevented, w.st().captionEdit?.id, has?.value]).toEqual([true, null, text[0]]);
      await w.keys(text.slice(1));
      expect(w.st().captions).toEqual([]);
      await w.key("Enter");
      expect([w.st().captionEdit, w.steps()]).toEqual([null, steps + 1]);
      const other = await page();
      await byAddText(other, text);
      expect(words(w)).toEqual(words(other));
      expect([words(w)[0].arrow, words(w)[0].y > 0]).toEqual([w.arrow, true]);
      w.doc.undo();
      expect(w.st().captions).toEqual([]);
    }
  });

  it("loses nothing typed fast: the field has the keys before the next key comes, no frame between", async () => {
    const w = await page();
    acts(false);
    for (const k of "Pd/C, H2") await w.pressed(k);
    expect(has?.value).toBe("Pd/C, H2");
    // (what React had put off, done before the rest is waited for by `act`)
    await new Promise((done) => setTimeout(done, 0));
    acts(true);
    await w.key("Enter");
    expect(words(w).map((c) => c.text)).toEqual(["Pd/C, H2"]);
  });

  it("is let go by Escape, nothing on the page and no step", async () => {
    const w = await page();
    const steps = w.steps();
    await w.keys("rt");
    await w.key("Escape");
    expect([w.st().captionEdit, w.st().captions, w.steps(), has]).toEqual([null, [], steps, null]);
    // (the arrow still chosen: typed again, begun again)
    await w.key("r");
    expect(has?.value).toBe("r");
  });

  it("starts with the key pressed where an input method has it, Shift's letter a capital", async () => {
    for (const [e, first] of [[{ key: "Process", code: "KeyK", shiftKey: true }, "K"], [{ key: "\u3057", code: "KeyR" }, "r"], [{ key: "Process", code: "Digit8" }, "8"]] as const) {
      const w = await page();
      await w.key(e.key, { ...e, keyCode: 229 });
      expect(has?.value).toBe(first);
    }
  });

  it("is a sign typed with Option too: the bullet of its key, in the words from the first", async () => {
    const w = await page();
    await w.key("\u2022", { altKey: true, code: "Digit8" });
    await w.keys("HCl");
    await w.key("Enter");
    expect(words(w).map((c) => c.text)).toEqual(["\u2022HCl"]);
  });

  it("goes over the words there already, clear of them, as Add text does - never on them, nor on in them", async () => {
    for (const there of [["PCC"], ["K2CO3, Pd(PPh3)4, DMF, H2O, 80 C, 12 h"], ["1) NaH\n2) MeI"], ["PCC", "CH2Cl2"]]) {
      const [w, other] = [await page(), await page()];
      for (const p of [w, other]) await p.does(() => there.forEach((t, i) => p.st().addCaption(t, 0, 1 + 1.6 * i, p.arrow)));
      await w.keys("rt");
      await w.key("Enter");
      await byAddText(other, "rt");
      expect(words(w)).toEqual(words(other));
      expect(words(w).map((c) => c.text)).toEqual([...there, "rt"]);
      const all = w.boxes();
      const mine = all[all.length - 1];
      for (const c of all.slice(0, -1)) expect(Math.abs(mine.y - c.y)).toBeGreaterThan(mine.halfH + c.halfH - 1e-6);
    }
  });

  it("in a conversation's frame lies where Add text has it", async () => {
    const [w, other] = [await page(), await page()];
    for (const p of [w, other]) await p.does(() => void p.doc.edit("frame", (d) => ({ ...d, conversations: [{ id: 1, x0: -3, y0: -2, x1: 3, y1: 2 }] as never })));
    await w.keys("NaBH4, MeOH, 0 C");
    await w.key("Enter");
    await byAddText(other, "NaBH4, MeOH, 0 C");
    expect(words(w)).toHaveLength(1);
    expect(words(w)).toEqual(words(other));
  });

  it("is of the head pointed at, of an arrow with several - by the shaft with the pointer elsewhere", async () => {
    for (const head of [null, 0, 1]) {
      const w = await page();
      await w.does(() => w.st().addArrowHead(w.arrow));
      const { line } = headLines(w.st().arrows[0]).find((l) => l.head === head)!;
      await w.does(() => {
        w.st().setHoveredArrow(head == null ? null : w.arrow);
        if (head == null) moved(700, 550);
        else moved(400 + ZOOM * line.x, 300 - ZOOM * line.y);
      });
      await w.keys("rt");
      await w.key("Enter");
      expect([w.st().captions[0].arrow, wordsHead(w.st().arrows[0], w.st().captions[0])]).toEqual([w.arrow, head]);
    }
  });

  it("near the canvas's edge has the view ease to its caret at once, and back as it is let go", async () => {
    const w = await page();
    await w.does(() => w.st().updateArrow(w.arrow, { x: 25 }));
    await w.key("r");
    const to = viewGoalOf(w.cam);
    expect(to!.x).toBeGreaterThan(2);
    w.cam.position.x = to!.x;
    letViewGoalGo(w.cam);
    await w.key("Escape");
    expect(viewGoalOf(w.cam)).toMatchObject({ x: 0, y: 0 });
  });
});

describe("with a reaction arrow chosen, as before", () => {
  /** What a key does there: whether words were begun, a label, and the page as it was. */
  const does = async (w: Page, key: string, more?: Record<string, unknown>) => {
    const [arrows, captions] = [w.st().arrows, w.st().captions];
    await w.key(key, more);
    return { words: w.st().captionEdit != null, label: w.st().labelEdit.active, same: w.st().arrows === arrows && w.st().captions === captions };
  };
  const NOTHING = { words: false, label: false, same: true };

  it("Space, Delete, Enter, Escape, the arrow keys, and any key with Ctrl or Cmd write nothing; nor does a key held and coming again", async () => {
    const w = await page();
    for (const k of [" ", "Delete", "Backspace", "Enter", "Escape", "Tab", "ArrowLeft", "ArrowUp", "F5", "Shift", "Dead"]) expect(await does(w, k)).toEqual(NOTHING);
    for (const held of ["ctrlKey", "metaKey"]) for (const k of ["c", "1", "+"]) for (const altKey of [false, true]) expect(await does(w, k, { [held]: true, altKey })).toEqual(NOTHING);
    expect(await does(w, "r", { repeat: true })).toEqual(NOTHING);
  });

  it("a letter with the pointer on an atom is that atom's label, and 1, 2, 3, + and - there and on a bond keep their own meaning", async () => {
    const on = async (what: { atom?: number; bond?: number }) => {
      const w = await page();
      await w.does(() => (what.atom ? w.st().setHoveredFromId(what.atom) : w.store.setState({ hovered: { atomId: null, bondId: what.bond! } as never })));
      return w;
    };
    expect(await does(await on({ atom: 1 }), "N")).toMatchObject({ words: false, label: true });
    // (a "(" too, typed on and kept as the group it is)
    const group = await on({ atom: 1 });
    expect(await does(group, "(")).toMatchObject({ words: false, label: true });
    await group.keys("MeO)2CH");
    await group.key("Enter");
    expect(group.st().model.atoms.map((a) => a.el)).toEqual(["CH(OMe)2", "C"]);
    for (const k of ["1", "2", "3", "+", "-"]) expect(await does(await on({ atom: 1 }), k)).toMatchObject({ words: false, label: false });
    const w = await on({ bond: 3 });
    expect(await does(w, "2")).toMatchObject({ words: false, label: false });
    expect(w.st().model.bonds[0].order).toBe(2);
    // (what means nothing there: the arrow's words)
    expect(await does(await on({ atom: 1 }), "5")).toMatchObject({ words: true, label: false });
    expect(await does(await on({ bond: 3 }), "+")).toMatchObject({ words: true, label: false });
  });

  it("two arrows chosen, an arrow with anything else, a dipole arrow, an electron-pushing one, or none: nothing", async () => {
    const chosen: ((w: Page) => void)[] = [
      (w) => (w.st().addArrow(0, 8), w.st().selectArrows(w.st().arrows.map((a) => a.id))),
      (w) => w.st().selectCaptions([w.st().addCaption("rt", 0, 1, w.arrow)], true),
      // (a box drawn in a PDF, still there as an arrow is added to what is chosen)
      (w) => w.store.setState({ pdfBox: { id: 9, page: 0, x0: 0, y0: 0, x1: 1, y1: 1 } as never }),
      (w) => w.st().setArrowForm([w.arrow], { kind: "dipole" }),
      (w) => (w.st().clearSel(), w.store.setState({ selPushes: new Set([1]) })),
      (w) => w.st().clearSel(),
    ];
    for (const choose of chosen) {
      const w = await page();
      await w.does(() => choose(w));
      expect(await does(w, "r")).toEqual(NOTHING);
    }
    // (an equilibrium's, a retrosynthetic one and one crossed out are arrows between structures)
    for (const kind of ["equilibrium", "retrosynthetic", "noReaction"] as const) {
      const w = await page();
      await w.does(() => w.st().setArrowForm([w.arrow], { kind }));
      expect(await does(w, "r")).toMatchObject({ words: true });
    }
  });

  it("a talk under way, the pen in hand, Quick Add open or something dragged: nothing; and a key typed into a box is the box's", async () => {
    for (const now of [{ presenting: { at: 0 } }, { inkMode: "pen" }, { quickAdd: { at: { x: 0, y: 0 }, x: 0, y: 0 } }, { wireDrag: {} }]) {
      const w = await page();
      await w.does(() => w.store.setState(now as never));
      expect(await does(w, "r")).toEqual(NOTHING);
    }
    const w = await page();
    has = new Area(window as never, null);
    expect(await does(w, "r")).toEqual(NOTHING);
    expect(has.value).toBe("r");
  });
});

describe("words over an arrow as they are being written", () => {
  /** How far words clear of an arrow are from its line, in ems, whichever way it runs - half an em, a caret drawn a little lower than its line -, and the middle of a line over a level one. */
  const CLEAR = 0.45;
  const LEVEL = 0.94;
  /** Arrows of every form words go over, by what is made of a level one. */
  const FORMS: Record<string, (w: Page) => void> = {
    level: () => undefined,
    slanted: (w) => w.st().updateArrow(w.arrow, { angle: 0.5 }),
    "slanted the other way": (w) => w.st().updateArrow(w.arrow, { angle: Math.PI - 0.4 }),
    upright: (w) => w.st().updateArrow(w.arrow, { angle: Math.PI / 2 }),
    "with a corner": (w) => w.st().updateArrow(w.arrow, { length: 8, corners: [{ along: 0.6, across: 2 }] }),
    "with two heads": (w) => w.st().addArrowHead(w.arrow),
  };
  /** Words opened over it, none typed: as its menu's *Add text* does, clicked where its words go by. */
  const opened = (w: Page) => w.does(() => w.st().setCaptionEdit({ id: null, at: openedOver(w.st(), w.st().arrows[0], wordsLines(w.st().arrows[0])[0]) }));
  /** How far a point is from the arrow's line, in ems. */
  const offLine = (w: Page, p: { x: number; y: number }) => {
    const { line, branches } = arrowLines(w.st().arrows[0]);
    let least = Infinity;
    for (const l of [line, ...branches])
      l.slice(1).forEach((b, i) => {
        const a = l[i];
        const k = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y) ** 2));
        least = Math.min(least, Math.hypot(p.x - a.x - k * (b.x - a.x), p.y - a.y - k * (b.y - a.y)));
      });
    return least / opts.fontPx;
  };
  const settled = async (w: Page) => {
    for (let i = 0; i < 60; i++) await w.frame();
  };
  /** What an input method has composed so far, `value` what the field then holds. */
  const composed = (value: string) =>
    act(async () => {
      has!.value = value;
      has!.selectionStart = has!.selectionEnd = value.length;
      has!.dispatchEvent(pageEvent("input", {}));
    });
  const composition = (type: "start" | "end") => act(async () => void has!.dispatchEvent(pageEvent(`composition${type}`, {})));
  const RT = "\u5BA4\u6E29\u3067\u4E00\u6669";
  const near = (all: { text: string; x: number; y: number }[]) => all.map((d) => ({ text: d.text, x: expect.closeTo(d.x, 6), y: expect.closeTo(d.y, 6) }));

  it("stand clear of its line from the first letter, the caret there before any, and where they are kept by Enter, whichever way it runs", async () => {
    for (const [form, make] of Object.entries(FORMS))
      for (const text of ["K", "K2CO3", "K2CO3, DMF"]) {
        const w = await page();
        await w.does(() => make(w));
        await opened(w);
        expect(offLine(w, w.caret()), form).toBeGreaterThan(CLEAR);
        await w.keys(text);
        const [there] = w.drawn();
        expect([there.text, offLine(w, there) > CLEAR, offLine(w, w.caret()) > CLEAR], form).toEqual([text, true, true]);
        await w.key("Enter");
        expect(w.drawn(), form).toEqual(near([there]));
        // (as its words are drawn from then on)
        const [kept] = w.boxes();
        expect({ x: kept.items[0].x, y: kept.items[0].y }, form).toEqual({ x: expect.closeTo(there.x, 6), y: expect.closeTo(there.y, 6) });
      }
  });

  it("begun by a letter typed with it chosen, stand there too; and beyond the words it has", async () => {
    const w = await page();
    await w.keys("r");
    expect(offLine(w, w.drawn()[0])).toBeGreaterThan(CLEAR);
    const other = await page();
    await other.does(() => other.st().addCaption("PCC", 0, opts.fontPx, other.arrow));
    await other.keys("r");
    expect(other.drawn()[0].y).toBeGreaterThan(w.drawn()[0].y + opts.fontPx);
  });

  it("stand there while an input method composes them, the first of them too", async () => {
    for (const make of [FORMS.level, FORMS.slanted]) {
      const w = await page();
      await w.does(() => make(w));
      await opened(w);
      await composition("start");
      for (let i = 1; i <= RT.length; i++) {
        await composed(RT.slice(0, i));
        expect([w.drawn()[0].text, offLine(w, w.drawn()[0]) > CLEAR, offLine(w, w.caret()) > CLEAR]).toEqual([RT.slice(0, i), true, true]);
      }
      const there = w.drawn();
      await composition("end");
      expect(w.drawn()).toEqual(near(there));
      await w.key("Enter");
      expect(w.drawn()).toEqual(near(there));
      // (and opened again, some composed at their end)
      const [kept] = w.st().captions;
      await w.does(() => w.st().captionShown(kept.id));
      await w.does(() => w.st().setCaptionEdit({ id: kept.id, at: kept }));
      await w.does(() => has!.setSelectionRange(RT.length, RT.length));
      await composition("start");
      await composed(RT + RT);
      const on = w.drawn();
      await composition("end");
      expect(w.drawn()).toEqual(near(on));
    }
  });

  it("keep the field on their line, for an input method's own window, while what it composes goes under the arrow", async () => {
    const w = await page();
    await w.keys("Pd(PPh3)4, K2CO3, ");
    expect(w.drawn()).toHaveLength(1);
    const { top } = has!.style;
    await composition("start");
    await composed(`Pd(PPh3)4, K2CO3, ${RT}${RT}`);
    await settled(w);
    expect(w.drawn().map((d) => d.y > 0)).toEqual([true, false]);
    expect(w.caret().y).toBeLessThan(0);
    expect(has!.style.top).toBe(top);
  });

  it("opened again and written on, stand where they will be kept", async () => {
    for (const [form, make] of Object.entries(FORMS)) {
      const w = await page();
      await w.does(() => make(w));
      await opened(w);
      await w.keys("K2CO3");
      await w.key("Enter");
      const [kept] = w.st().captions;
      const lay = w.drawn();
      // (drawn as the page's words are)
      await w.does(() => w.st().captionShown(kept.id));
      await w.does(() => w.st().setCaptionEdit({ id: kept.id, at: kept }));
      expect(w.drawn(), form).toEqual(near(lay));
      await w.does(() => has!.setSelectionRange(5, 5));
      await w.keys(", DMF");
      const there = w.drawn();
      expect(offLine(w, there[0]), form).toBeGreaterThan(CLEAR);
      await w.key("Enter");
      expect(w.drawn(), form).toEqual(near(there));
    }
  });

  it("go over into two lines as they come to be too long for one, each word on its side of the arrow from where it was, one for its other side fading there as it comes, none on the line, and stay there at Enter", async () => {
    const text = "Pd(PPh3)4, K2CO3, dioxane, H2O, reflux, 12 h";
    const w = await page();
    let one: { text: string; x: number; y: number }[] = [];
    let [at, lit] = [0, w.light()];
    for (; at < text.length; at++) {
      await w.key(text[at]);
      if (w.drawn().length > 1) break;
      [one, lit] = [w.drawn(), w.light()];
      expect(one[0].y).toBeGreaterThan(opts.fontPx * LEVEL);
    }
    expect(at).toBeGreaterThan(20);
    // (as the letter comes, all seen on their one line, a word where it began: those for the arrow's other side not there yet)
    const line = one[0].y;
    const words = w.drawn();
    const seen = words.filter((d) => d.opacity !== 0);
    expect(seen.map((d) => d.y)).toEqual(seen.map(() => expect.closeTo(line, 6)));
    expect(seen[0].x).toBeCloseTo(one[0].x, 6);
    expect(words.filter((d) => d.opacity === 0).length).toBeGreaterThan(0);
    expect(w.light()).toEqual(lit.map((v) => expect.closeTo(v, 6)));
    // (the caret where the word it is in comes)
    expect(w.caret().y).toBeLessThan(0);
    const strong: number[] = [];
    for (let i = 0; i < 60; i++) {
      await w.frame();
      const now = w.drawn();
      // (none ever on the arrow's line, or near it)
      for (const d of now) expect(Math.abs(d.y)).toBeGreaterThan(LEVEL * opts.fontPx);
      if (now.length === words.length) strong.push(now.find((d) => d.y < 0)!.opacity!);
    }
    // (eased: no more than half come at one frame, ever stronger)
    expect(strong.length).toBeGreaterThan(5);
    expect(strong[0]).toBeGreaterThan(0);
    expect(strong[0]).toBeLessThan(0.5);
    strong.forEach((k, i) => expect(k).toBeGreaterThanOrEqual(i ? strong[i - 1] : 0));
    const there = w.drawn();
    expect(there).toHaveLength(2);
    expect(w.light()[1]).toBeCloseTo((there[0].y + there[1].y) / 2, 6);
    await w.key("Enter");
    expect(w.drawn()).toEqual(near(there));
    expect(w.st().captions.map((c) => c.text)).toEqual([text.slice(0, at + 1).trim()]);
  });

  it("make room for a line started by Shift+Enter, eased, all over it", async () => {
    const w = await page();
    await w.keys("rt");
    const [rt] = w.drawn();
    const yOf = (word: string) => w.drawn().find((d) => d.text === word)!.y;
    const caret = w.caret();
    await w.key("Enter", { shiftKey: true });
    expect(w.caret()).toEqual({ x: expect.closeTo(caret.x, 6), y: expect.closeTo(caret.y, 6) });
    await w.keys("2");
    expect([yOf("rt"), yOf("2")]).toEqual([expect.closeTo(rt.y, 6), expect.closeTo(rt.y, 6)]);
    await w.frame();
    const y = yOf("rt");
    expect(y).toBeGreaterThan(rt.y);
    // (a third while they are on their way: on from where each is)
    await w.key("Enter", { shiftKey: true });
    await w.keys("3");
    expect(yOf("rt")).toBeCloseTo(y, 6);
    for (let i = 0; i < 60; i++) {
      await w.frame();
      expect(Math.min(...w.drawn().map((d) => d.y))).toBeGreaterThan(LEVEL * opts.fontPx);
    }
    const there = w.drawn();
    expect(there.map((d) => d.text)).toEqual(["rt", "2", "3"]);
    expect(there[0].y).toBeGreaterThan(y);
    // (two of them made one again: each word from the line it was on)
    await w.does(() => has!.setSelectionRange(2, 3));
    await w.keys(" ");
    expect(["rt", "2", "3"].map(yOf)).toEqual(there.map((d) => expect.closeTo(d.y, 6)));
    await settled(w);
    const joined = w.drawn();
    expect(joined.map((d) => d.text)).toEqual(["rt 2", "3"]);
    await w.key("Enter");
    expect(w.drawn()).toEqual(near(joined));
  });

  it("typed with no arrow by them, are where they were opened, and in their lines at once", async () => {
    const w = await page();
    await w.does(() => w.st().setCaptionEdit({ id: null, at: { x: 0, y: 9 } }));
    await w.keys("rt");
    expect(w.drawn()[0].y).toBeCloseTo(9, 9);
    await w.key("Enter", { shiftKey: true });
    await w.keys("2");
    const there = w.drawn();
    await settled(w);
    expect(w.drawn()).toEqual(there);
    expect((there[0].y + there[1].y) / 2).toBeCloseTo(9, 9);
  });

  it("written long by an arrow that turns, are laid by its arms with no word leaping as a letter is typed", async () => {
    const w = await page();
    await w.does(() => w.st().updateArrow(w.arrow, { length: 8, corners: [{ along: 0.35, across: 3 }, { along: 0.65, across: 3 }] }));
    await opened(w);
    const by = new Set<string | undefined>();
    let was: { x: number; y: number } | null = null;
    for (const k of "Pd(PPh3)4, K2CO3, dioxane, H2O, reflux, 12 h") {
      await w.key(k);
      const [now] = w.drawn();
      // (a letter at the most, as they are kept about their middle and clear of a slanting arm)
      if (was) expect(Math.hypot(now.x - was.x, now.y - was.y)).toBeLessThan(opts.fontPx);
      by.add(wordsAsLaid({ ...w.st(), captions: [w.st().wordsWriting!.words] }, opts)[0].by);
      await settled(w);
      [was] = w.drawn();
    }
    // (laid by an arm in more ways than one)
    expect(by.size).toBeGreaterThan(1);
  });

  it("typed a little out of an arrow's reach, go over it from where they were as a second line has them reach it", async () => {
    const w = await page();
    await w.does(() => w.st().setCaptionEdit({ id: null, at: { x: 0, y: 3.2 * opts.fontPx } }));
    await w.keys("rt");
    const [rt] = w.drawn();
    expect(rt.y).toBeCloseTo(3.2 * opts.fontPx, 6);
    await w.key("Enter", { shiftKey: true });
    await w.keys("2");
    expect(w.drawn().find((d) => d.text === "rt")).toEqual(near([rt])[0]);
    await settled(w);
    const there = w.drawn();
    expect(there.map((d) => d.y < rt.y)).toEqual([true, true]);
    await w.key("Enter");
    expect(w.drawn()).toEqual(near(there));
    expect(w.st().captions[0].arrow).toBe(w.arrow);
  });
});
