import { describe, expect, it } from "vitest";
import { giveWay, pageComing, tellPageComing } from "./pageComing";

// What gives way to a structure coming onto the page (the empty page's line) goes exactly as the structure comes: told by the drawing how
// strong it is drawn, at each frame.

const page = (atoms: number[]) => ({ getState: () => ({ model: { atoms: atoms.map((id) => ({ id })), bonds: [] } }) as never });
const never = () => expect.unreachable("it goes as they come, not by itself");

describe("what a page tells of what is coming onto it", () => {
  it("has structures or none", () => {
    expect(pageComing(page([1, 2])).any()).toBe(true);
    expect(pageComing(page([])).any()).toBe(false);
  });
  it("tells those who hear as the strength changes, and no longer once they stop; each page its own", () => {
    const a = page([1]);
    const b = page([1]);
    const heard: number[] = [];
    const stop = pageComing(a).hear(() => heard.push(pageComing(a).strength()));
    expect(pageComing(a).strength()).toBe(0);
    tellPageComing(a, 0.2);
    tellPageComing(a, 0.2);
    tellPageComing(b, 0.4);
    tellPageComing(a, 0.5);
    stop();
    tellPageComing(a, 0.8);
    expect(heard).toEqual([0.2, 0.5]);
  });
});

describe("giving way to it", () => {
  it("is left, at each frame, what the structure is short of whole - and gone, once, as it is whole", () => {
    const p = page([1]);
    const left: number[] = [];
    let gone = 0;
    giveWay(pageComing(p), (k) => left.push(Math.round(k * 100) / 100), () => gone++, never);
    // (not drawn yet: all of it left)
    expect(left).toEqual([1]);
    for (const s of [0.22, 0.5, 0.65, 1]) tellPageComing(p, s);
    expect(left).toEqual([1, 0.78, 0.5, 0.35, 0]);
    expect(gone).toBe(1);
    tellPageComing(p, 0.3);
    expect(left).toHaveLength(5);
    expect(gone).toBe(1);
  });
  it("begins from the frame drawn already", () => {
    const p = page([1]);
    tellPageComing(p, 0.5);
    const left: number[] = [];
    const stop = giveWay(pageComing(p), (k) => left.push(k), () => undefined, never);
    tellPageComing(p, 1);
    expect(left).toEqual([0.5, 0]);
    stop();
  });
  it("goes by itself, once, where the structure is there whole at once: told of before, or as it is drawn", () => {
    for (const before of [true, false]) {
      const p = page([1]);
      const left: number[] = [];
      let gone = 0;
      let alone = 0;
      if (before) tellPageComing(p, 1);
      giveWay(pageComing(p), (k) => left.push(k), () => gone++, () => alone++);
      tellPageComing(p, 1);
      tellPageComing(p, 0);
      expect(alone).toBe(1);
      expect(gone).toBe(0);
      expect(left).toEqual(before ? [] : [1]);
    }
  });
  it("stays whole as long as the structure is held and not drawn", () => {
    const p = page([1]);
    tellPageComing(p, 0);
    const left: number[] = [];
    const stop = giveWay(pageComing(p), (k) => left.push(k), () => undefined, never);
    expect(left).toEqual([1]);
    stop();
    tellPageComing(p, 0.5);
    expect(left).toEqual([1]);
  });
});
