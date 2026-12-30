/**
 * What a menu's row puts down is seen once the menu has shut (docs/
 * WORKSPACE.md, *Putting things down*; docs/EDITOR-2D.md, *Menus on the
 * page*): the view a menu moved for itself goes back as it shuts, so what is
 * asked to be shown meanwhile is shown from where the view goes back to.
 * Through the component that moves the view (FitToContent2D), on a canvas
 * that draws nothing.
 */
import { afterEach, describe, expect, it } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { _roots, createRoot, extend } from "@react-three/fiber";
import { EditorProvider, storeOf } from "../store";
import { createWorkspaceDocument } from "../document";
import FitToContent2D from "./FitToContent2D";
import { letViewGoalGo, viewGoalOf } from "./viewGoal";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const gone: (() => void | Promise<void>)[] = [];
afterEach(async () => {
  for (const f of gone.splice(0).reverse()) await f();
});

/** A renderer that draws nothing. */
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
  const dom = { style: {}, parentElement: null, addEventListener: none, removeEventListener: none };
  return new Proxy({ render: none, getPixelRatio: () => 1, domElement: dom, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, handler);
}

/** An empty page, 800 by 600 px at 20 px to a unit: from -20 to 20 across, -15 to 15 up; `cover` px of its right side under the column. */
async function page(cover = 0) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never", orthographic: true, camera: { zoom: 20, position: [0, 0, 5] } });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <FitToContent2D />
      </EditorProvider>,
    );
  });
  gone.push(() => act(async () => void root.unmount()));
  const cam = _roots.get(canvas)!.store.getState().camera as THREE.OrthographicCamera;
  // (the column open and come to rest: the canvas follows it by its own part, not mounted here)
  if (cover) await act(async () => (store.setState({ columnWidth: cover, textsOpen: true, pdfShown: 1 }), store.getState().setCover(cover)));
  const ask = (f: (s: ReturnType<typeof store.getState>) => void) => act(async () => f(store.getState()));
  /** The view where it was sent, the ease done - or a `share` of the way there, the ease still on. */
  const arrive = (share = 1) => {
    const g = viewGoalOf(cam);
    if (!g) return;
    cam.position.x += (g.x - cam.position.x) * share;
    cam.position.y += (g.y - cam.position.y) * share;
    if (share === 1) letViewGoalGo(cam);
  };
  /** Whether `box` is all in the view as it stands, beside the column. */
  const sees = (box: { x0: number; x1: number; y0: number; y1: number }) => {
    const { x, y } = cam.position;
    return box.x0 >= x - 20 && box.x1 <= x + 20 - cover / 20 && box.y0 >= y - 15 && box.y1 <= y + 15;
  };
  return { cam, ask, arrive, sees };
}

// (seen only in the view as the menu moved it, 15 units to the right)
const RIGHT = { x0: 24, x1: 30, y0: -3, y1: 3 };

describe("what a menu's row puts down", () => {
  it("is in view once the menu has shut, though the view moved for the menu showed it already", async () => {
    const { cam, ask, arrive, sees } = await page();
    await ask((s) => s.requestPan(-300, 0));
    arrive();
    expect(cam.position.x).toBe(15);
    expect(sees(RIGHT)).toBe(true);
    await ask((s) => s.requestShow(RIGHT));
    await ask((s) => s.requestPanBack());
    arrive();
    expect(sees(RIGHT)).toBe(true);
    // (by as little as takes it in, from where the view was before the menu)
    expect(cam.position.x).toBeCloseTo(30 + 48 / 20 - 20, 6);
  });

  it("is in view beside an open column too, and where it is shown as the view goes back", async () => {
    const { ask, arrive, sees } = await page(320);
    await ask((s) => s.requestPan(-300, 0));
    arrive();
    await ask((s) => s.requestPanBack());
    arrive(0.1);
    const box = { x0: 6, x1: 12, y0: -3, y1: 3 };
    expect(sees(box)).toBe(true);
    await ask((s) => s.requestShow(box));
    arrive();
    expect(sees(box)).toBe(true);
  });

  it("leaves the view to go back where it was, where that shows it - at once, where it is not seen as the menu has the view", async () => {
    const { cam, ask, arrive } = await page();
    // (seen both ways)
    await ask((s) => s.requestPan(-300, 0));
    arrive();
    await ask((s) => s.requestShow({ x0: 5, x1: 10, y0: -3, y1: 3 }));
    expect(viewGoalOf(cam)).toBeUndefined();
    await ask((s) => s.requestPanBack());
    arrive();
    expect(cam.position.x).toBe(0);
    // (seen only where the view was)
    await ask((s) => s.requestPan(-300, 0));
    arrive();
    await ask((s) => s.requestShow({ x0: -15, x1: -10, y0: -3, y1: 3 }));
    expect(viewGoalOf(cam)!.x).toBe(0);
    await ask((s) => s.requestPanBack());
    arrive();
    expect(cam.position.x).toBe(0);
  });

  it("with no menu, moves the view as little as takes it in, and not where it is seen", async () => {
    const { cam, ask, arrive } = await page();
    await ask((s) => s.requestShow({ x0: 5, x1: 10, y0: -3, y1: 3 }));
    expect(viewGoalOf(cam)).toBeUndefined();
    await ask((s) => s.requestShow(RIGHT));
    arrive();
    expect(cam.position.x).toBeCloseTo(12.4, 6);
  });
});

describe("what is pasted where the pointer is", () => {
  it("larger than the view, has it ease out till all of it is seen, and stay there", async () => {
    for (const cover of [0, 320]) {
      const { cam, ask } = await page(cover);
      await ask((s) => s.requestShow({ x0: -10, x1: 50, y0: -4, y1: 4 }, true));
      // (48 px kept clear either side, its middle in the middle of what the column leaves)
      const zoom = (800 - cover - 96) / 60;
      const goal = viewGoalOf(cam)!;
      expect(goal.zoom).toBeCloseTo(zoom, 6);
      expect(goal.x).toBeCloseTo(20 + cover / 2 / zoom, 6);
      expect(goal.y).toBeCloseTo(0, 6);
    }
  });

  it("no larger than the view, moves nothing, though some of it lies outside", async () => {
    const { cam, ask } = await page();
    await ask((s) => s.requestShow({ x0: 10, x1: 45, y0: -3, y1: 3 }, true));
    expect(viewGoalOf(cam)).toBeUndefined();
    // (tall, beside the column)
    const beside = await page(320);
    await beside.ask((s) => s.requestShow({ x0: 0, x1: 23, y0: -14, y1: 14 }, true));
    expect(viewGoalOf(beside.cam)).toBeUndefined();
    await beside.ask((s) => s.requestShow({ x0: 0, x1: 25, y0: -14, y1: 14 }, true));
    expect(viewGoalOf(beside.cam)!.zoom).toBeCloseTo(384 / 25, 6);
  });
});
