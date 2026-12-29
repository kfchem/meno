import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorState } from "../store/types";
import { turnedByItself } from "./turnedByItself";

/** Frames asked of the browser, by their numbers; and what tells of the element's sight, its attribute and the visitor's wish for less motion. */
let frames = new Map<number, (now: number) => void>();
let sight: (seen: boolean) => void = () => {};
let changed: () => void = () => {};
let less: EventTarget & { matches: boolean };

beforeEach(() => {
  frames = new Map();
  let asked = 0;
  less = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("requestAnimationFrame", (f: (now: number) => void) => (frames.set(++asked, f), asked));
  vi.stubGlobal("cancelAnimationFrame", (n: number) => frames.delete(n));
  vi.stubGlobal("matchMedia", () => less);
  vi.stubGlobal("IntersectionObserver", class { constructor(told: (all: { isIntersecting: boolean }[]) => void) { sight = (isIntersecting) => told([{ isIntersecting }]); } observe() {} disconnect() {} });
  vi.stubGlobal("MutationObserver", class { constructor(told: () => void) { changed = told; } observe() {} disconnect() {} });
});
afterEach(() => vi.unstubAllGlobals());

function turning() {
  const on: { attribute: string | null } = { attribute: "on" };
  const el = Object.assign(new EventTarget(), { getAttribute: () => on.attribute });
  const state = {
    molecules3d: [{ id: 1 }, { id: 2 }],
    stacksShown: {},
    turns3d: { 2: [1, 0, 0, 0] } as Record<number, number[]>,
    setTurn3d: (id: number, turn: number[]) => void (state.turns3d = { ...state.turns3d, [id]: turn }),
  };
  const it = turnedByItself(el as unknown as HTMLElement, "turning", { getState: () => state as unknown as EditorState });
  /** The frames asked for, drawn at `now`: how many. */
  const draw = (now: number) => {
    const due = [...frames.values()];
    frames.clear();
    for (const f of due) f(now);
    return due.length;
  };
  return { it, el, on, state, draw };
}

describe("molecules turning by themselves", () => {
  it("go once round in 20 seconds about the upright, each from as it stood", () => {
    const { it, state, draw } = turning();
    it.drawn(true);
    sight(true);
    // (a quarter of the way round, 5 s, in steps of 20 ms)
    for (let now = 1000; now <= 6000; now += 20) draw(now);
    const half = Math.SQRT1_2;
    state.turns3d[1].forEach((v, i) => expect(v).toBeCloseTo([0, half, 0, half][i], 9));
    // (half a turn about x, then a quarter about y)
    state.turns3d[2].forEach((v, i) => expect(v).toBeCloseTo([half, 0, -half, 0][i], 9));
  });

  it("ask for no frame out of sight, with their page not drawn, where less motion is asked for, or where the author does not ask", () => {
    const { it, on, draw } = turning();
    expect(draw(0)).toBe(0);
    it.drawn(true);
    expect(draw(0)).toBe(0);
    sight(true);
    expect(draw(20)).toBe(1);
    for (const [off, back] of [
      [() => sight(false), () => sight(true)],
      [() => it.drawn(false), () => it.drawn(true)],
      [() => ((less.matches = true), less.dispatchEvent(new Event("change"))), () => ((less.matches = false), less.dispatchEvent(new Event("change")))],
      [() => ((on.attribute = null), changed()), () => ((on.attribute = "on"), changed())],
    ]) {
      off();
      expect(draw(40)).toBe(0);
      back();
      expect(draw(60)).toBe(1);
    }
    it.gone();
    expect(draw(80)).toBe(0);
  });

  it.each(["pointerdown", "keydown", "wheel"])("stop for good at the visitor's first %s in the element", (type) => {
    const { it, el, draw } = turning();
    it.drawn(true);
    sight(true);
    expect(draw(20)).toBe(1);
    el.dispatchEvent(new Event(type));
    it.drawn(false);
    it.drawn(true);
    sight(true);
    changed();
    expect(draw(40)).toBe(0);
  });

  it("go on from where they stood after a frame long in coming, by no leap", () => {
    const { it, state, draw } = turning();
    it.drawn(true);
    sight(true);
    draw(10);
    draw(1010);
    draw(9010);
    expect(2 * Math.asin(state.turns3d[1][1])).toBeCloseTo((2 * Math.PI * 100) / 20_000, 9);
  });
});
