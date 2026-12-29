import { describe, expect, it } from "vitest";
import { keptWhole, LEAST_OPENED, roomGoing, roomGone, roomScaled, seenWhole, viewInRoom, type Room, type RoomHeld } from "./viewRoom";

// (a canvas 1200 by 800 pixels at a zoom of 10: 120 by 80 of the page, its middle at the origin)
const view = { x: 0, y: 0, zoom: 10 };
const room: Room = { w: 1200, h: 800, cover: 0 };
const under = (cover: number): Room => ({ ...room, cover });
const beside = (px: number): Room => ({ ...room, w: 1200 - px });
type Box = { x0: number; x1: number; y0: number; y1: number };
/** Where `b` lies on the screen in `v`: its left and right edges, from the canvas's left. */
const onScreen = (b: Box, v: { x: number; zoom: number }, r: Room) => ({ left: (b.x0 - v.x) * v.zoom + r.w / 2, right: (b.x1 - v.x) * v.zoom + r.w / 2 });
const small: Box = { x0: -5, x1: 5, y0: -5, y1: 5 };
const wide: Box = { x0: -55, x1: 55, y0: -5, y1: 5 };

describe("the view, the room it is seen in changing", () => {
  it("keeps in the middle of the room what was in its middle: moved by half of what the column covers", () => {
    expect(viewInRoom(view, room, under(400), null)).toEqual({ x: 20, y: 0, zoom: 10 });
    expect(viewInRoom({ x: 20, y: 0, zoom: 10 }, under(400), room, null)).toEqual(view);
    // (beside a panel the canvas itself gives way, its middle with it)
    expect(viewInRoom(view, room, beside(400), null)).toEqual(view);
  });

  it("moves it no further for what stays whole so, and leaves its size", () => {
    expect(viewInRoom(view, room, under(400), small)).toEqual({ x: 20, y: 0, zoom: 10 });
  });

  it("moves it along to keep whole what would be cut, its size left where that is enough", () => {
    const right: Box = { x0: 40, x1: 55, y0: -5, y1: 5 };
    const v = viewInRoom(view, room, under(400), right);
    expect(v.zoom).toBe(10);
    // (whole, 16 pixels from the column)
    expect(onScreen(right, v, room).right).toBeCloseTo(1200 - 400 - 16);
  });

  it("makes it smaller only where it must, by as little as keeps all whole", () => {
    for (const r of [under(400), beside(400)]) {
      const v = viewInRoom(view, room, r, wide);
      const at = onScreen(wide, v, r);
      expect(v.zoom).toBeCloseTo((800 - 32) / 110);
      expect(at.left).toBeCloseTo(16);
      expect(at.right).toBeCloseTo(784);
    }
  });

  it("goes with the room without a jump, and is back where it was as the room is", () => {
    for (const keep of [small, wide, { x0: 30, x1: 59, y0: -39.5, y1: -20 }]) {
      let last = view;
      for (let c = 0; c <= 600; c++) {
        const v = viewInRoom(view, room, under(c), keep);
        // (a pixel of the column moves nothing seen by more than about a pixel)
        for (const x of [keep.x0, keep.x1]) expect(Math.abs((x - v.x) * v.zoom - (x - last.x) * last.zoom)).toBeLessThan(1.6);
        for (const y of [keep.y0, keep.y1]) expect(Math.abs((y - v.y) * v.zoom - (y - last.y) * last.zoom)).toBeLessThan(1.6);
        last = v;
      }
      expect(viewInRoom(view, room, under(0), keep)).toEqual(view);
    }
  });

  it("never makes the page less than half as large, nor ever larger", () => {
    for (let c = 0; c < 1200; c += 50) {
      const z = viewInRoom(view, room, under(c), wide).zoom;
      expect(z).toBeGreaterThanOrEqual(5);
      expect(z).toBeLessThanOrEqual(10);
    }
    expect(keptWhole(view, room, under(400), wide)).toBe(true);
    expect(keptWhole(view, room, under(900), wide)).toBe(false);
  });
});

describe("what is kept whole", () => {
  it("is all that was seen whole: nothing cut by an edge already, nor under the column", () => {
    const cut: Box = { x0: 50, x1: 70, y0: 0, y1: 5 };
    const right: Box = { x0: 40, x1: 50, y0: 0, y1: 5 };
    expect(seenWhole([small, cut, right], view, room)).toEqual({ x0: -5, x1: 50, y0: -5, y1: 5 });
    expect(seenWhole([small, right], view, under(200))).toEqual(small);
    expect(seenWhole([cut], view, room)).toBeNull();
  });

  it("is what is selected alone, where all cannot be whole; nothing, where that cannot either", () => {
    const wanted = [() => [wide, small], () => [small]];
    expect(roomGoing(null, view, room, under(400), wanted).keep).toEqual(wide);
    expect(roomGoing(null, view, room, under(900), wanted).keep).toEqual(small);
    expect(roomGoing(null, view, room, under(1200), wanted).keep).toBeNull();
  });
});

describe("the view given back", () => {
  const opened = roomGone(roomGoing(null, view, room, under(400), [() => [wide]]), under(400));

  it("is where it stood before the room changed, the column shut again", () => {
    expect(opened.ours.zoom).toBeLessThan(10);
    const shut = roomGone(roomGoing(opened, opened.ours, under(400), room, [() => [wide]]), room);
    expect(shut.ours).toEqual(view);
  });

  it("is where it has been moved to since, as that is in the room", () => {
    const moved = { ...opened.ours, x: opened.ours.x + 3 };
    const shut = roomGone(roomGoing(opened, moved, under(400), room, [() => []]), room);
    expect(shut.ours.zoom).toBe(moved.zoom);
    expect(shut.ours.x).toBeCloseTo(moved.x - 400 / 2 / moved.zoom);
  });

  it("is so too after the column has filled the workspace between, where nothing can be whole", () => {
    const filled = roomGone(roomGoing(opened, opened.ours, under(400), under(1200), [() => [wide]]), under(1200));
    // (no smaller for what is under the column all the same)
    expect(filled.ours.zoom).toBe(opened.ours.zoom);
    const back = roomGone(roomGoing(filled, filled.ours, under(1200), under(400), [() => [wide]]), under(400));
    expect(back.ours).toEqual(opened.ours);
    expect(roomGone(roomGoing(back, back.ours, under(400), room, [() => [wide]]), room).ours).toEqual(view);
  });

  it("is the same to the eye, the page laid again at another scale meanwhile", () => {
    const k = 1.25;
    const laid = roomScaled(opened, k);
    const shut: RoomHeld = roomGone(roomGoing(laid, laid.ours, under(400), room, [() => []]), room);
    expect(shut.ours).toEqual({ x: 0, y: 0, zoom: 8 });
  });

  it("is zoomed about the point the view is, what is held of it too: given back as it was where the view comes back", () => {
    const [k, about] = [1.25, { x: 3, y: -2 }];
    const laid = roomScaled(opened, k, about);
    // (each view as far from the point on the screen as it was)
    for (const [was, now] of [[opened.from, laid.from], [opened.ours, laid.ours]]) {
      expect((now.x - about.x) * now.zoom).toBeCloseTo((was.x - about.x) * was.zoom, 9);
      expect((now.y - about.y) * now.zoom).toBeCloseTo((was.y - about.y) * was.zoom, 9);
    }
    const back = roomScaled(laid, 1 / k, about);
    expect(back.from.x).toBeCloseTo(opened.from.x, 9);
    expect(back.from.zoom).toBeCloseTo(opened.from.zoom, 9);
  });
});

describe("what a canvas was made with, the column over it from the first", () => {
  const cover = under(900);
  const things = [() => [wide]];

  it("is whole in what little is left, and as large as it was once the column is shut", () => {
    const held = roomGone(roomGoing(null, view, room, cover, things, LEAST_OPENED), cover);
    const at = onScreen(wide, held.ours, cover);
    expect([at.left, at.right].map(Math.round)).toEqual([16, 300 - 16]);
    expect(roomGone(roomGoing(held, held.ours, cover, room, things), room).ours).toEqual(view);
    // (laid again at another scale meanwhile: held so still)
    expect(roomScaled(held, 1.25).least).toBe(LEAST_OPENED);
  });

  it("a page worked on is not made so small for it, nor what was opened where next to nothing is left", () => {
    expect(roomGone(roomGoing(null, view, room, cover, things), cover).ours.zoom).toBe(view.zoom);
    expect(roomGone(roomGoing(null, view, room, under(1200), things, LEAST_OPENED), under(1200)).ours.zoom).toBe(view.zoom);
  });
});
