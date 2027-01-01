// A page laid out in the screen's own pixels in a box shown larger or smaller; in a browser: scripts/browser/anyPage.ts.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fitsScreen, ownBox, scaleOf } from "./fitsScreen";
import { canvasSeen, type SeenFrom } from "./seenFrom";

let frames: (() => void)[] = [];
/** The frames asked for so far drawn, and what waits for them gone on. */
const drawn = async () => {
  for (const frame of frames.splice(0)) frame();
  await Promise.resolve();
};
beforeEach(() => {
  frames = [];
  vi.stubGlobal("requestAnimationFrame", (frame: () => void) => frames.push(frame));
  vi.stubGlobal("getComputedStyle", (el: { own: number }) => ({ width: `${el.own}px` }));
});
afterEach(() => void vi.unstubAllGlobals());

/** A box `own` px wide, shown `by` times as large from (x, y) on. */
const boxOf = (own: number, by: number, x = 0, y = 0) => ({ own, by, x, y, getBoundingClientRect: () => ({ left: x, top: y, width: own * by, height: own * by }) });

function pageIn(by: number) {
  const parent = boxOf(360, by, 20, 10);
  const place = { style: {} as Record<string, string>, parentElement: parent };
  // (what is fixed lies from the corner of what is transformed, moved by its own transform)
  const layer = {
    style: { transform: "" },
    getBoundingClientRect() {
      const [x, y] = (/translate\((.+)px, (.+)px\)/.exec(this.style.transform) ?? ["", "0", "0"]).slice(1).map(Number);
      return place.style.transform ? { left: 20 + x, top: 10 + y } : { left: x, top: y };
    },
  };
  const store = {};
  let from: SeenFrom = { x: 1, y: 2, zoom: 40 };
  canvasSeen(store, { get: () => from, set: (to) => void (from = to) });
  const told: number[] = [];
  const page = fitsScreen(place as never, layer as never, store, (scale) => told.push(scale));
  return { page, place, layer, told, seen: () => from, shown: (to: number) => void (place.parentElement = boxOf(360, to, 20, 10)) };
}

it("leaves a page as it is where nothing scales it, a layout's own rounding included", () => {
  for (const by of [1, 1 + 1 / 64 / 360]) {
    const { page, place, layer, told } = pageIn(by);
    expect(page.fit()).toBeNull();
    expect([place.style, layer.style.transform, told, page.scale()]).toEqual([{}, "", [], 1]);
  }
});

it("lays it out as large as it is seen, scales it back and puts its menus at the window's corner, the drawing staying where it is", async () => {
  const { page, place, layer, told, seen, shown } = pageIn(1.5);
  const fitted = page.fit();
  expect(place.style).toEqual({ inset: "0 auto auto 0", width: "150%", height: "150%", transform: `scale(${1 / 1.5})`, transformOrigin: "0 0" });
  expect([layer.style.transform, told, page.scale()]).toEqual(["translate(-20px, -10px)", [1.5], 1.5]);
  // (once its canvas has the new size)
  expect(seen().zoom).toBe(40);
  await drawn();
  expect(seen().zoom).toBe(40);
  await drawn();
  await fitted;
  expect(seen()).toEqual({ x: 1, y: 2, zoom: 60 });
  expect(page.fit()).toBeNull();
  // (two changes in one frame: the last counts, from where the first was going)
  shown(3);
  const first = page.fit();
  shown(1);
  const last = page.fit();
  await drawn();
  await drawn();
  await Promise.all([first, last]);
  expect(seen().zoom).toBeCloseTo(40);
  expect([place.style, layer.style.transform]).toEqual([{ inset: "", width: "", height: "", transform: "", transformOrigin: "" }, "translate(0px, 0px)"]);
});

it("takes a box that is not shown for one that nothing scales, and tells a box of the screen in its own pixels", () => {
  expect([boxOf(360, 0), boxOf(0, 1), boxOf(200, 0.5)].map((box) => scaleOf(box as never))).toEqual([1, 1, 0.5]);
  expect(ownBox({ left: 30, top: 15, width: 300, height: 150 }, 1.5)).toEqual({ left: 20, top: 10, width: 200, height: 100 });
});
