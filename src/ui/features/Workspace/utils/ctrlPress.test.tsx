/**
 * A Mac's Ctrl-press on the page, told as a right press (./ctrlPress): every
 * event of it, heard after the one listener that tells it, is the right
 * button's, and its click is heard by nothing - so what its menu chose is
 * not let go of by the page's own click (hooks/useStructureEvents). The
 * presses are given with the events a Mac's web view gives (test/pointerPage
 * `press`): the click at the end of a Ctrl-press above all.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { pageEvent, PointerPage, type PageEvent, type PressedAs } from "../../../../test/pointerPage";
import { PAGE_TOUCH } from "../components/pageTouches";
import { createWorkspaceDocument } from "../document";
import { useStructureEvents } from "../hooks/useStructureEvents";
import { connectStoreToDocument, EditorProvider, storeOf } from "../store";
import { watchReleases } from "../store/gesture";
import { tellCtrlPresses } from "./ctrlPress";

// (the page's own click is a Mac's here, whatever system the tests run on: with Ctrl, elsewhere, it adds to the selection)
vi.mock("../../../../lib/doc/shortcuts", async (actual) => {
  const real = await actual<typeof import("../../../../lib/doc/shortcuts")>();
  return { ...real, IS_MAC: true, addsToSelection: (e: Parameters<typeof real.addsToSelection>[0], mac = true) => real.addsToSelection(e, mac) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("../../../../lib/doc/shortcuts");
  vi.resetModules();
});

const HEARD = ["pointerdown", "mousedown", "contextmenu", "pointermove", "mousemove", "pointerup", "pointercancel", "mouseup", "click", "auxclick", "dblclick"];
const said = (e: PageEvent) => `${e.type} button ${e.button} buttons ${e.buttons}${e.ctrlKey ? " Ctrl" : ""}${e.metaKey ? " Cmd" : ""}`;

/** A window with the page's canvas in it and a menu beside, a Ctrl-press on the page told as a right one (unless `mac` is false), and what the canvas and the menu each hear. */
function page(mac = true) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const win = new PointerPage(800, 600);
  if (mac) gone.push(tellCtrlPresses(win as never));
  const box = win.part();
  box.setAttribute(PAGE_TOUCH);
  const canvas = win.part(box);
  const menu = win.part();
  const heard: string[] = [];
  const inMenu: string[] = [];
  for (const type of HEARD) {
    canvas.addEventListener(type, (e: PageEvent) => void heard.push(said(e)));
    menu.addEventListener(type, (e: PageEvent) => void inMenu.push(said(e)));
  }
  const of = (as: PressedAs, more?: Parameters<PointerPage["press"]>[4]) => {
    heard.length = 0;
    win.press(canvas, 400, 300, as, more);
    vi.runAllTimers();
    return [...heard];
  };
  return { win, box, canvas, menu, heard, inMenu, of };
}
/** What a right press's events are, but for the auxclick it ends in: there is none in its place. */
const but = (events: string[], type: string) => events.filter((x) => !x.startsWith(type));

describe("a Ctrl-press on the page, on a Mac", () => {
  it.each([
    ["let go where it is", undefined],
    ["dragged", { to: { x: 460, y: 345 } }],
    ["dragged, Ctrl let go of before the button", { to: { x: 460, y: 345 }, letCtrlGo: true }],
  ])("%s: is heard as the right button's, event for event, and no click of it", (_, more) => {
    const p = page();
    const right = p.of("right", more);
    expect(right).toContain("contextmenu button 2 buttons 2");
    expect(right).toHaveLength(more?.to ? 18 : 6);
    expect(p.of("ctrl", more)).toEqual(but(right, "auxclick"));
  });

  it("leaves the presses after it what they are, one straight after it too", () => {
    const p = page();
    const main = page(false).of("main");
    expect(p.of("main")).toEqual(main);
    p.of("ctrl");
    expect(p.of("main")).toEqual(main);
    p.win.press(p.canvas, 400, 300, "ctrl");
    p.heard.length = 0;
    p.win.press(p.canvas, 400, 300, "main");
    expect(p.heard).toEqual(main);
  });

  it("and its release, where none comes and one is made of the next move, is the right button's too", () => {
    const p = page();
    gone.push(watchReleases(p.win as never, (init) => pageEvent("pointerup", { ...init }) as never));
    p.win.pointer("pointerdown", p.canvas, 400, 300, { ctrlKey: true });
    p.heard.length = 0;
    p.win.pointer("pointermove", p.canvas, 420, 300, { buttons: 0 });
    expect(p.heard[0]).toBe("pointerup button 2 buttons 0");
  });

  it("only of a mouse's main button with Ctrl: not with Cmd, nor a pen's, a finger's or the right button's own", () => {
    for (const [as, keys] of [["main", { metaKey: true }], ["ctrl", { pointerType: "pen" }], ["ctrl", { pointerType: "touch" }], ["right", { ctrlKey: true }]] as const)
      expect(page().of(as, { keys })).toEqual(page(false).of(as, { keys }));
  });

  it("only on the page: in its menu, with Ctrl still held, a row is clicked", () => {
    const p = page();
    p.win.press(p.canvas, 400, 300, "ctrl");
    vi.runAllTimers();
    p.win.press(p.menu, 420, 320, "ctrl");
    expect(p.inMenu).toEqual(["pointerdown button 0 buttons 1 Ctrl", "mousedown button 0 buttons 1 Ctrl", "contextmenu button 0 buttons 1 Ctrl", "pointerup button 0 buttons 0 Ctrl", "mouseup button 0 buttons 0 Ctrl", "click button 0 buttons 0 Ctrl"]);
  });

  it("a menu asked for by a key, with no press, is as it was", () => {
    const p = page();
    p.of("ctrl");
    p.heard.length = 0;
    p.canvas.dispatchEvent(pageEvent("contextmenu", { button: 0, buttons: 0, ctrlKey: false }));
    expect(p.heard).toEqual(["contextmenu button 0 buttons 0"]);
  });
});

describe("what the page's own click does at the end of a press on an arrow, whose menu chose it", () => {
  /** The page with its own click on it, an arrow chosen by the menu a press asks for; which arrows are chosen after the press. */
  async function chosen(as: PressedAs, mac: boolean) {
    const p = page(mac);
    vi.stubGlobal("window", p.win);
    const doc = createWorkspaceDocument();
    const store = storeOf(doc);
    connectStoreToDocument(store, doc);
    const arrow = store.getState().addArrow(0, 0, 0, 4.8);
    store.getState().clearSel();
    let events!: ReturnType<typeof useStructureEvents>;
    const Page = () => ((events = useStructureEvents()), null);
    const none = () => undefined;
    const drawn: object = new Proxy({ render: none, getPixelRatio: () => 1, domElement: p.canvas, xr: { addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, { get: (t, k) => (k === "then" || typeof k === "symbol" ? undefined : k in t ? (t as Record<string, unknown>)[k as string] : new Proxy(none, { get: () => none, apply: none })) });
    const root = createRoot({ style: {}, width: 800, height: 600, addEventListener: none, removeEventListener: none } as never);
    await act(async () => {
      await root.configure({ gl: drawn as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true });
      root.render(
        <EditorProvider tabId="t" document={doc}>
          <Page />
        </EditorProvider>,
      );
    });
    gone.push(() => act(async () => void root.unmount()));
    events.domRef.current = p.canvas as never;
    p.box.addEventListener("contextmenu", () => store.getState().selectArrows([arrow]));
    p.box.addEventListener("click", (e: PageEvent) => events.handleWrapperClick(e as never));
    act(() => void p.win.press(p.canvas, 400, 300, as));
    return [...store.getState().selArrows].length;
  }

  it("the right button's leaves it chosen, and so does a Mac's Ctrl-press - which, not told as one, would let go of it", async () => {
    expect(await chosen("right", true)).toBe(1);
    expect(await chosen("ctrl", true)).toBe(1);
    expect(await chosen("ctrl", false)).toBe(0);
  });
});

describe("the listener that tells it", () => {
  /** What the module main.tsx imports puts on the window, on the system said. */
  async function putOn(mac: boolean) {
    const win = new PointerPage();
    vi.stubGlobal("window", win);
    vi.resetModules();
    vi.doMock("../../../../lib/doc/shortcuts", async (actual) => ({ ...(await actual<object>()), IS_MAC: mac }));
    await import("../../../../ctrlPressFirst");
    return [...win.listeners.keys()];
  }

  it("is on the window on a Mac, and nothing is on Windows and Linux: Ctrl and a press is the main button's there", async () => {
    expect(await putOn(true)).toContain("pointerdown");
    expect(await putOn(false)).toEqual([]);
  });

  it("is put on before any other that looks at a press's button: by the module main.tsx imports second, before what makes a lost release", () => {
    const importsOf = (path: string) => [...readFileSync(new URL(path, import.meta.url), "utf8").matchAll(/^\s*import\s[^;]*?["']([^"']+)["']/gm)].map((m) => m[1]);
    expect(importsOf("../../../../main.tsx").slice(0, 3)).toEqual(["./touchesFirst", "./ctrlPressFirst", "./releasesFirst"]);
    // (and nothing it imports has a listener of its own, or imports a module that could)
    expect(importsOf("../../../../ctrlPressFirst.ts")).toEqual(["./lib/doc/shortcuts", "./ui/features/Workspace/utils/ctrlPress"]);
    expect(importsOf("./ctrlPress.ts")).toEqual(["../../../../lib/doc/shortcuts", "../../../../lib/page/heardAt", "../components/pageTouches"]);
    expect(importsOf("../../../../lib/page/heardAt.ts")).toEqual([]);
    expect(importsOf("../../../../lib/doc/shortcuts.ts")).toEqual([]);
    expect(importsOf("../components/pageTouches.ts")).toEqual([]);
  });
});
