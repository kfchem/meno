/**
 * A Mac's Ctrl-press on the page is its right-click (lib/doc/shortcuts
 * `asksForMenu`), whatever it lands on: what hears a press on the page - the
 * things drawn in the scene (./pageEvents) and the page's regions, the sets',
 * the steps' and the conversations' (pageGl/PageHits) - hears nothing of it,
 * no press, no click, no double-click, and the menu it asks for comes. Off a
 * Mac a Ctrl-press is a press, as it was.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { Part, PointerPage, pageEvent } from "../../../../test/pointerPage";
import PageHits, { usePageHits } from "../pageGl/PageHits";
import { pageEvents } from "./pageEvents";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

// (the system the press is on, whatever system the tests run on)
const platform = vi.hoisted(() => ({ mac: true }));
vi.mock("../../../../lib/doc/shortcuts", async (actual) => ({
  ...(await actual<typeof import("../../../../lib/doc/shortcuts")>()),
  get IS_MAC() {
    return platform.mac;
  },
}));

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
  platform.mac = true;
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

/** A thing drawn in the middle of the page (at `THING`, 300) and a set's tab (at `TAB`, 300), noting what each hears. */
async function page() {
  const win = new PointerPage(800, 600);
  const g = globalThis as Record<string, unknown>;
  const was = g.window;
  g.window = win;
  gone.push(() => void (g.window = was));
  const thing: string[] = [];
  const tab: string[] = [];
  const host = win.part(win.part());
  const canvas = win.part(host);
  const box = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(box);
  await act(async () => {
    await root.configure({ gl: nothingDrawn(canvas) as never, events: pageEvents, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <PageHits>
        <Tab heard={tab} />
        <mesh onPointerDown={() => void thing.push("down")} onPointerUp={() => void thing.push("up")} onClick={() => void thing.push("click")} onDoubleClick={() => void thing.push("double")}>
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
  const at = (x: number, down: object, up: object = down) =>
    act(() => {
      const send = (type: string, more: object) => {
        const e = pageEvent(type, { button: 0, clientX: x, clientY: 300, offsetX: x, offsetY: 300, ctrlKey: false, ...more });
        canvas.dispatchEvent(e);
        return e;
      };
      win.pointer("pointerdown", canvas, x, 300, { offsetX: x, offsetY: 300, ...down });
      if ("ctrlKey" in down && platform.mac) send("contextmenu", down);
      win.pointer("pointerup", canvas, x, 300, { offsetX: x, offsetY: 300, ...up });
      send("click", up);
      send("dblclick", up);
    });
  return { win, host, thing, tab, at };
}

describe("a Ctrl-press on the page, on a Mac", () => {
  it("is nothing to a thing drawn on it, but goes on, for the menu", async () => {
    const p = await page();
    const menus: string[] = [];
    for (const type of ["pointerdown", "contextmenu"]) p.win.addEventListener(type, () => menus.push(type));
    p.at(THING, { ctrlKey: true });
    expect(p.thing.filter((x) => x !== "up")).toEqual([]);
    expect(menus).toEqual(["pointerdown", "contextmenu"]);
  });

  it("and leaves the press after it, and one let go with Ctrl down, what they are", async () => {
    const p = await page();
    p.at(THING, { ctrlKey: true });
    p.thing.length = 0;
    p.at(THING, {});
    expect(p.thing).toEqual(["down", "up", "click", "double"]);
    p.thing.length = 0;
    p.at(THING, {}, { ctrlKey: true });
    expect(p.thing).toEqual(["down", "up", "click", "double"]);
  });

  it("opens the menu of a set's tab, and presses nothing", async () => {
    const p = await page();
    p.at(TAB, { ctrlKey: true });
    expect(p.tab).toEqual(["menu"]);
    p.at(TAB, {});
    expect(p.tab).toEqual(["menu", "down"]);
    expect(p.thing).toEqual([]);
  });
});

describe("a Ctrl-press on the page, off a Mac", () => {
  it("is a press: a thing drawn hears it, and a set's tab", async () => {
    platform.mac = false;
    const p = await page();
    p.at(THING, { ctrlKey: true });
    expect(p.thing).toEqual(["down", "up", "click", "double"]);
    p.at(TAB, { ctrlKey: true });
    expect(p.tab).toEqual(["down"]);
  });
});
