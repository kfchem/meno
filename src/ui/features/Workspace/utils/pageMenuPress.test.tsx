/**
 * A Mac's Ctrl-press on the page is its right-click, whatever it lands on:
 * told as one before anything on the page hears it (./ctrlPress), what is
 * drawn in the scene (./pageEvents) and the page's regions, the sets', the
 * steps' and the conversations' (pageGl/PageHits), hear of it what they hear
 * of the right button and nothing else - no click, no double-click - and the
 * menu it asks for comes. Off a Mac a Ctrl-press is a press, as it was.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { macWindow } from "../../../../test/macCtrl";
import { type PageEvent, type Part, PointerPage, type PressedAs } from "../../../../test/pointerPage";
import PageHits, { usePageHits } from "../pageGl/PageHits";
import { pageEvents } from "./pageEvents";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  vi.useRealTimers();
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
  const xr = { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr }, handler);
}

/** A set's tab, as the page's regions have one: left of the page's middle. */
function Tab({ heard }: { heard: string[] }) {
  usePageHits([{ key: "set:1", part: "tab", rect: { x0: -8, y0: -1, x1: -4, y1: 1 } }], {
    down: () => heard.push("down"),
    menu: () => heard.push("menu"),
  });
  return null;
}

const THING = 400;
const TAB = 280;

/** A thing drawn in the middle of the page (at `THING`, 300) and a set's tab (at `TAB`, 300), on a Mac or not, noting what each hears. */
async function page(mac: boolean) {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const was = g.window;
  g.window = win;
  gone.push(() => void (g.window = was));
  const thing: string[] = [];
  const tab: string[] = [];
  const host = win.part(win.part());
  const canvas = win.part(host);
  if (mac) gone.push(macWindow(win, host));
  const hear = (what: string) => (e: { button: number; ctrlKey: boolean }) => void thing.push(`${what} ${e.button}${e.ctrlKey ? " Ctrl" : ""}`);
  const box = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(box);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <PageHits>
        <Tab heard={tab} />
        <mesh onPointerDown={hear("down")} onPointerUp={hear("up")} onClick={hear("click")} onDoubleClick={hear("double")}>
          <planeGeometry args={[2, 2]} />
        </mesh>
      </PageHits>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const three = _roots.get(box)!.store.getState();
  await act(async () => {
    three.scene.updateMatrixWorld(true);
    three.events.connect?.(host as never);
  });
  /** A press on what is at `x`, and what it heard; what of the press came to the page's own listeners, on the window. */
  const at = (x: number, as: PressedAs) => {
    thing.length = tab.length = went.length = 0;
    act(() => void win.press(canvas, x, 300, as));
    // (as time passes: the press is over)
    vi.runAllTimers();
    return x === THING ? [...thing] : [...tab];
  };
  const went: string[] = [];
  for (const type of ["pointerdown", "contextmenu", "click"]) win.addEventListener(type, (e: PageEvent) => void went.push(`${e.type} ${e.button}`));
  return { at, went, thing };
}

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));

describe("a Ctrl-press on the page, on a Mac", () => {
  it("is to a thing drawn on it what the right button's is - no click of it - and goes on, for the menu", async () => {
    const p = await page(true);
    const right = p.at(THING, "right");
    expect(right).toEqual(["down 2", "up 2"]);
    expect(p.at(THING, "ctrl")).toEqual(right);
    expect(p.went).toEqual(["pointerdown 2", "contextmenu 2"]);
  });

  it("and leaves the press after it what it is", async () => {
    const p = await page(true);
    p.at(THING, "ctrl");
    expect(p.at(THING, "main")).toEqual(["down 0", "up 0", "click 0"]);
  });

  it("opens the menu of a set's tab, and presses nothing", async () => {
    const p = await page(true);
    expect(p.at(TAB, "right")).toEqual(["menu"]);
    expect(p.at(TAB, "ctrl")).toEqual(["menu"]);
    expect(p.at(TAB, "main")).toEqual(["down"]);
    expect(p.thing).toEqual([]);
  });
});

describe("a Ctrl-press on the page, off a Mac", () => {
  it("is a press with Ctrl: a thing drawn hears it, and a set's tab", async () => {
    const p = await page(false);
    expect(p.at(THING, "ctrl")).toEqual(["down 0 Ctrl", "up 0 Ctrl", "click 0 Ctrl"]);
    expect(p.at(TAB, "ctrl")).toContain("down");
  });
});
