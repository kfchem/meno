/**
 * The letters' sheet, kept where its context is taken away (./letterSheet):
 * its letters are drawn again on another canvas, which what draws the
 * letters goes on using as its own, and every page is drawn again once they
 * are. The sheet is made here as troika-three-text makes it: a canvas of
 * its own, letters drawn on it by the context it asks the canvas for each
 * time, and all of them again when it hears the context is back.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { FakeCanvas, FakeWindow, type FakeContext } from "../../test/fakeWebGL";
import { keepLetterSheet } from "./letterSheet";

const invalidate = vi.hoisted(() => vi.fn());
vi.mock("@react-three/fiber", () => ({ invalidate }));

let win: FakeWindow;
beforeEach(() => {
  win = new FakeWindow();
  vi.stubGlobal("document", win.document);
  vi.useFakeTimers();
  invalidate.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A sheet as troika makes one; `letter` draws one on it, as `drawn` says: nothing, while it waits for its context. */
function made() {
  const canvas = new FakeCanvas(win);
  canvas.width = 2048;
  canvas.height = 256;
  const sheet = new THREE.Texture(canvas);
  const letters: string[] = [];
  let waits = false;
  const put = () => {
    const context = canvas.getContext("webgl") as FakeContext;
    if (!context.lost) context.canvas.holds = letters.join("");
    sheet.needsUpdate = true;
  };
  canvas.addEventListener("webglcontextlost", () => (waits = true));
  canvas.addEventListener("webglcontextrestored", () => {
    waits = false;
    // (all again, a while later)
    setTimeout(put, 120);
  });
  return {
    canvas,
    sheet,
    letter: (l: string) => {
      letters.push(l);
      if (!waits) put();
    },
    /** What the pages read their letters from. */
    drawn: () => (sheet.image as unknown as FakeCanvas).holds,
  };
}

describe("the letters' sheet", () => {
  it("lost, is drawn again on another canvas, as large, and every page after it", () => {
    const s = made();
    s.letter("a");
    keepLetterSheet(s.sheet);
    s.letter("b");
    win.contexts[0].take();
    expect(s.sheet.image).not.toBe(s.canvas);
    expect([s.sheet.image.width, s.sheet.image.height]).toEqual([2048, 256]);
    vi.advanceTimersByTime(60);
    expect(invalidate).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(s.drawn()).toBe("ab");
    expect(invalidate).toHaveBeenCalledTimes(1);
    // (and a letter new since goes on it too)
    s.letter("c");
    expect(s.drawn()).toBe("abc");
    expect(win.live).toBe(1);
  });

  it("made taller by what draws the letters, is so on the canvas there is now", () => {
    const s = made();
    s.letter("a");
    keepLetterSheet(s.sheet);
    win.contexts[0].take();
    s.canvas.height = 512;
    expect([s.sheet.image.height, s.canvas.height, s.canvas.width]).toEqual([512, 512, 2048]);
  });

  it("lost again, is drawn again, as often as it is", () => {
    const s = made();
    s.letter("a");
    keepLetterSheet(s.sheet);
    keepLetterSheet(s.sheet);
    for (let i = 0; i < 3; i++) {
      win.contexts[win.contexts.length - 1].take();
      vi.advanceTimersByTime(300);
      expect(s.drawn()).toBe("a");
    }
    // (one canvas for each time: told of the sheet twice, it is kept once)
    expect(win.contexts).toHaveLength(4);
    expect(invalidate).toHaveBeenCalledTimes(3);
  });

  it("is tried again where no context is to be had for now", () => {
    const s = made();
    s.letter("a");
    keepLetterSheet(s.sheet);
    win.refusing = true;
    win.contexts[0].take();
    vi.advanceTimersByTime(3000);
    expect(s.sheet.image).toBe(s.canvas);
    win.refusing = false;
    vi.advanceTimersByTime(9000);
    expect(s.drawn()).toBe("a");
  });

  it("is none, of a text whose letters are not set", () => {
    expect(() => keepLetterSheet(undefined)).not.toThrow();
  });
});
