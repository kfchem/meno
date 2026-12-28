import { describe, expect, it, vi } from "vitest";
import type * as THREE from "three";
import { markLocked } from "../../../../lib/doc/locked";
import { CLOSED_AFTER_MS, FADE_MS, levelFor, OVERSAMPLE, Pictures, PREVIEWS_AHEAD, QUICK, PREVIEW_PX, TILE, UNDER_MOST, type Pic, type TileAsk } from "./pdfPictures";
import { measured } from "../../../../testing/timeouts";

// (the reader: a tile drawn at once - or, while `hold` is set, never)
const reader = vi.hoisted(() => ({ hold: false, fail: null as "reject" | "none" | null, asked: [] as { page: number; nearness: number }[], made: 0, open: 0, count: 0 }));
vi.mock("../../../../lib/pdf/reader", () => ({
  drawPart: (a: { page: number; w?: number; h?: number }, nearness: () => number = () => 0) => {
    reader.asked.push({ page: a.page, nearness: nearness() });
    if (reader.fail === "reject") return Promise.reject(new Error("the page could not be drawn"));
    if (reader.fail === "none") return Promise.resolve(null);
    if (reader.hold) return new Promise(() => {});
    reader.made++;
    reader.open++;
    const count = reader.count;
    return Promise.resolve({ bitmap: { width: a.w ?? 360, height: a.h ?? 360, close: () => void (count === reader.count && reader.open--) }, w: a.w ?? 360, h: a.h ?? 360, ms: 1 });
  },
}));

describe("the level a page is drawn at", () => {
  it("is none where the page's small picture is enough: drawn at least twice as finely as the screen shows it", () => {
    expect(levelFor((PREVIEW_PX / 612) * 0.45, 612)).toBe(0);
    // (shown at more than half its pixels, it is too light: tiles, twice as fine)
    expect(levelFor((PREVIEW_PX / 612) * 0.6, 612)).toBeGreaterThan(0);
    expect(levelFor((PREVIEW_PX / 612) * 0.6, 612)).toBeGreaterThanOrEqual((PREVIEW_PX / 612) * 0.6 * OVERSAMPLE);
  });

  it("is twice the screen's scale, within a sixteenth of a doubling: as dark at every zoom", () => {
    expect(levelFor(1, 612)).toBe(2);
    expect(levelFor(2, 612)).toBe(4);
    for (const want of [0.9, 1.3, 2.2, 3.1, 4.7, 6.5, 9.9]) {
      const l = levelFor(want, 612) / OVERSAMPLE;
      expect(l).toBeGreaterThanOrEqual(want);
      expect(l / want).toBeLessThanOrEqual(Math.pow(2, 1 / 16) + 1e-9);
    }
    // (a view stopped a hair from where it was: the same level, the tiles it has)
    expect(levelFor(2.2, 612)).toBe(levelFor(2.21, 612));
    expect(levelFor(100, 612)).toBe(32);
  });
});

describe("a page's tiles drawn", () => {
  /** A tile come at `born`, of a full tile's size. */
  const pic = (born: number): Pic => ({ tex: { image: { width: TILE, height: TILE } } as unknown as THREE.Texture, born });

  it("are the level's own, over those of another kept under until the level's own over them have come and faded in", () => {
    const pics = new Pictures();
    // (a level-2 tile from before a zoom; the level wanted now 4: its part is the level's tiles (0,0) to (1,1))
    pics.tiles.set("p:0:2:0:0", pic(0));
    pics.tiles.set("p:0:4:0:0", pic(1000));
    const now = 1000 + FADE_MS / 2;
    let drawn = pics.tilesOf("p", 0, 4, now);
    expect(drawn.map((t) => [t.key, !!t.under])).toEqual([
      ["p:0:2:0:0", true],
      ["p:0:4:0:0", false],
    ]);
    // (kept, as wanted, while it is drawn so)
    expect(pics.wanted.get("p:0:2:0:0")).toBe(now);
    // (the level's four tiles over it come and faded in: it is drawn no more)
    for (const k of ["0:1", "1:0", "1:1"]) pics.tiles.set(`p:0:4:${k}`, pic(1000));
    drawn = pics.tilesOf("p", 0, 4, 1000 + FADE_MS);
    expect(drawn.every((t) => !t.under)).toBe(true);
    expect(drawn).toHaveLength(4);
  });

  it("keep a finer level's tiles under, after a zoom out, where the coarser level's have not come", () => {
    const pics = new Pictures();
    pics.tiles.set("p:0:4:0:0", pic(0));
    const drawn = pics.tilesOf("p", 0, 2, 10);
    expect(drawn.map((t) => [t.key, !!t.under])).toEqual([["p:0:4:0:0", true]]);
  });
});

describe("a page's tiles kept", () => {
  const settle = (pics: Pictures) => new Promise((r) => setTimeout(r, 0)).then(() => pics.reveal(Infinity));
  /** What the canvas asks of a page 3000 points square: the part seen, a screen of 2560 by 1600 pixels, its top left at (x, y) points. */
  const asked = (level: number, x: number, y: number): TileAsk => ({
    sha256: "p",
    page: 0,
    size: [3000, 3000],
    level,
    part: { x0: x, y0: y, x1: x + 2560 / level, y1: y + 1600 / level },
    nearness: () => 0,
    stillSince: () => 0,
  });

  it("keep what is drawn under a zoom made after the view stood still a long while, until the new level's tiles come", async () => {
    reader.hold = false;
    const pics = new Pictures();
    const t0 = performance.now();
    pics.ask(asked(2, 0, 0), t0);
    await settle(pics);
    const had = [...pics.tiles.keys()];
    expect(had.length).toBeGreaterThan(0);
    // (still for ten seconds, then zoomed in: the new level's tiles on their way)
    reader.hold = true;
    const later = t0 + 10_000;
    pics.ask(asked(2.83, 0, 0), later);
    pics.letGo(later);
    for (const k of had) expect(pics.tiles.has(k)).toBe(true);
    expect(pics.tilesOf("p", 0, 2.83, later).filter((t) => t.under).map((t) => t.key).sort()).toEqual(had.sort());
    reader.hold = false;
  });

  it("stay few however long the view is panned and zoomed: none kept under for parts not seen", async () => {
    reader.hold = false;
    const pics = new Pictures();
    const levels = [2, 2.83, 4, 5.66, 4, 2.83];
    let now = performance.now();
    let most = 0;
    for (let step = 0; step < 240; step++) {
      const level = levels[step % levels.length];
      // (wandering over the page, a little further each time)
      const x = (step * 137) % 2400;
      const y = (step * 89) % 2600;
      pics.ask(asked(level, x, y), now);
      await settle(pics);
      pics.tilesOf("p", 0, level, now);
      pics.letGo(now);
      most = Math.max(most, pics.tiles.size);
      now += 400;
    }
    // (the tiles of a screen at each of the levels seen in the last few seconds, and those kept under: tens, not hundreds)
    expect(most).toBeLessThan(10 * 12 + UNDER_MOST);
  }, measured(430));
});

describe("the level a page's part seen is drawn at now", () => {
  const settle = (pics: Pictures) => new Promise((r) => setTimeout(r, 0)).then(() => pics.reveal(Infinity));
  const part = { x0: 0, y0: 0, x1: 300, y1: 200 };
  const ask = (level: number): TileAsk => ({ sha256: "q", page: 0, size: [612, 792], level, part, nearness: () => 0, stillSince: () => 0 });

  it("is the quick one first, then the fine one once the quick one's tiles have come, kept after they are let go", async () => {
    reader.hold = false;
    const pics = new Pictures();
    const want = 2.2;
    const quick = levelFor(want, 612, QUICK);
    const fine = levelFor(want, 612, OVERSAMPLE);
    expect(quick).toBeLessThan(fine);
    let now = performance.now() + 1000;
    expect(pics.levelNow("q", 0, [612, 792], part, want, now)).toBe(quick);
    pics.ask(ask(quick), now);
    const before = performance.now();
    await settle(pics);
    // (come, but not yet faded in - none came before it was asked for: still the quick one)
    expect(pics.levelNow("q", 0, [612, 792], part, want, before + FADE_MS - 1)).toBe(quick);
    now = performance.now() + FADE_MS;
    expect(pics.levelNow("q", 0, [612, 792], part, want, now)).toBe(fine);
    pics.ask(ask(fine), now);
    await settle(pics);
    // (the fine one come, the quick one's let go: the fine one still)
    // (asked for again each frame the view is still, as the canvas does)
    now = performance.now() + FADE_MS + 10_000;
    pics.ask(ask(fine), now);
    pics.tilesOf("q", 0, fine, now);
    pics.letGo(now);
    const kept = [...pics.tiles.keys()];
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.every((k) => k.startsWith(`q:0:${fine}:`))).toBe(true);
    expect(pics.levelNow("q", 0, [612, 792], part, want, now)).toBe(fine);
  });
});

describe("tiles come while the view moves", () => {
  /**
   * `run` with the clock standing still within a frame and moved a frame's worth by each `nextFrame`: a runner that stalls between two calls
   * of one frame - a CI machine can, past the gap - does not make them two frames. Never ahead of the real clock, so the tests after find
   * the gap behind them.
   */
  const inFrames = async (run: (nextFrame: () => Promise<void>) => Promise<void>) => {
    let clock = performance.now();
    const time = vi.spyOn(performance, "now").mockImplementation(() => clock);
    try {
      await run(async () => {
        await new Promise((r) => setTimeout(r, 20));
        clock += 20;
      });
    } finally {
      time.mockRestore();
    }
  };

  it("are shown one a frame, so that they are put on the graphics card a frame apart", async () => {
    reader.hold = false;
    // (the gap is the page's: an earlier test's upload must be a frame behind)
    await new Promise((r) => setTimeout(r, 20));
    await inFrames(async (nextFrame) => {
      const pics = new Pictures();
      // (a part of four tiles asked for at once - and another PDF's, on the same page, its pictures come too)
      pics.ask({ sha256: "r", page: 0, size: [3000, 3000], level: 2, part: { x0: 0, y0: 0, x1: 1000, y1: 1000 }, nearness: () => 0, stillSince: () => 0 }, performance.now());
      const other = new Pictures();
      other.ask({ sha256: "s", page: 0, size: [3000, 3000], level: 2, part: { x0: 0, y0: 0, x1: 1000, y1: 1000 }, nearness: () => 0, stillSince: () => 0 }, performance.now());
      await new Promise((r) => setTimeout(r, 0));
      const shown = () => [...pics.tiles.values()].filter((t) => t !== "asked").length;
      expect(shown()).toBe(0);
      expect(pics.fading(performance.now())).toBe(true);
      // (one frame: what draws calls these one after another, with no wait between - none here either, so the frame is the same frame
      //  however slow the machine's timers are; a wait between them was the test's, and on Windows it could pass the gap)
      expect(pics.reveal(1)).toBe(true);
      expect(shown()).toBe(1);
      // (the other view asking in the same frame: it puts none - one picture a frame, however many views draw)
      expect(pics.reveal(1)).toBe(false);
      expect(shown()).toBe(1);
      // (and another PDF's pictures, drawn in the same frame, put none either: the gap is the page's, not each PDF's)
      expect(other.reveal(1)).toBe(false);
      // (the next frame)
      await nextFrame();
      pics.reveal(1);
      expect(shown()).toBe(2);
      pics.reveal(Infinity);
      expect(shown()).toBe(4);
      expect(pics.reveal(1)).toBe(false);
      // (and the other PDF, a frame later: it had a picture all along, held back only by the page's gap)
      await nextFrame();
      expect(other.reveal(1)).toBe(true);
    });
  });

  it("puts a page's small picture on the graphics card the same way: with the tiles, a frame at a time, never all in the frame they came in", async () => {
    reader.hold = false;
    await new Promise((r) => setTimeout(r, 20));
    await inFrames(async (nextFrame) => {
      const pics = new Pictures();
      const pages = { sha256: "p", pages: [[612, 792], [612, 792], [612, 792]] as const };
      for (let page = 0; page < 3; page++) pics.preview(pages, page);
      await new Promise((r) => setTimeout(r, 0));
      // (come, but not shown: none is had until it is revealed)
      expect(pics.preview(pages, 0)).toBeNull();
      const had = () => [0, 1, 2].filter((page) => pics.previews.get(`p:${page}`) && pics.previews.get(`p:${page}`) !== "asked").length;
      expect(had()).toBe(0);
      const uploaded: unknown[] = [];
      pics.reveal(1, (t) => uploaded.push(t));
      expect(uploaded).toHaveLength(1);
      expect(pics.reveal(1, (t) => uploaded.push(t))).toBe(false);
      expect(had()).toBe(1);
      await nextFrame();
      pics.reveal(1, (t) => uploaded.push(t));
      await nextFrame();
      pics.reveal(1, (t) => uploaded.push(t));
      expect(had()).toBe(3);
    });
  });
});

describe("the small pictures of the pages either side, drawn ahead", () => {
  const pdf = { sha256: "q", pages: Array.from({ length: 40 }, (): [number, number] => [612, 792]) };

  it("asks the nearest pages' first, a couple at a time, after what is seen: a fast scroll comes to a page drawn small", async () => {
    reader.asked.length = 0;
    reader.hold = true;
    const pics = new Pictures();
    pics.previewsAround(pdf, 10);
    // (two at once, the pages next to it; behind every tile of what is seen in the reader's queue - theirs under 1)
    expect(reader.asked.map((a) => a.page)).toEqual([11, 9]);
    expect(reader.asked.every((a) => a.nearness >= 1)).toBe(true);
    // (asked again while those are on their way: nothing more)
    pics.previewsAround(pdf, 10);
    expect(reader.asked).toHaveLength(2);
    reader.hold = false;
  });

  it("goes on outward as each comes, as far as PREVIEWS_AHEAD either way, and no further, never past the PDF's ends", async () => {
    reader.asked.length = 0;
    const pics = new Pictures();
    for (let k = 0; k < 40; k++) {
      pics.previewsAround(pdf, 3);
      await Promise.resolve();
      await Promise.resolve();
    }
    const pages = reader.asked.map((a) => a.page);
    expect(new Set(pages).size).toBe(pages.length);
    expect([...pages].sort((a, b) => a - b)).toEqual([0, 1, 2, ...Array.from({ length: PREVIEWS_AHEAD }, (_, d) => 4 + d)]);
    // (nearer ones first)
    expect(pages.slice(0, 4).sort((a, b) => a - b)).toEqual([1, 2, 4, 5]);
  });

  it("goes on past a page whose reading fails - an error or nothing drawn - its place freed, the page not asked ahead again but asked when it is seen", async () => {
    for (const fail of ["reject", "none"] as const) {
      reader.asked.length = 0;
      reader.fail = fail;
      const pics = new Pictures();
      pics.previewsAround(pdf, 10);
      expect(reader.asked.map((a) => a.page), fail).toEqual([11, 9]);
      await new Promise((r) => setTimeout(r, 0));
      // (neither kept as asked)
      expect(pics.previews.has(`${pdf.sha256}:11`), fail).toBe(false);
      expect(pics.previews.has(`${pdf.sha256}:9`), fail).toBe(false);
      reader.fail = null;
      reader.hold = true;
      pics.previewsAround(pdf, 10);
      // (the next two, not the two that failed)
      expect(reader.asked.slice(2).map((a) => a.page), fail).toEqual([12, 8]);
      // (seen, the one that failed is asked again, first in the queue)
      pics.preview(pdf, 11);
      expect(reader.asked[reader.asked.length - 1], fail).toEqual({ page: 11, nearness: -1 });
      reader.hold = false;
    }
  });

  it("never asks past the PDF's last page, nor anything of a PDF locked with a password", async () => {
    reader.asked.length = 0;
    const pics = new Pictures();
    for (let k = 0; k < 40; k++) {
      pics.previewsAround(pdf, 38);
      await Promise.resolve();
      await Promise.resolve();
    }
    expect(Math.max(...reader.asked.map((a) => a.page))).toBe(39);
    // (from page 38 of 40: the one page after it, and the twelve before it)
    expect([...reader.asked.map((a) => a.page)].sort((a, b) => a - b)).toEqual([...Array.from({ length: PREVIEWS_AHEAD }, (_, d) => 26 + d), 39]);
    reader.asked.length = 0;
    const locked = { ...pdf, sha256: "locked-pdf" };
    markLocked(locked.sha256);
    new Pictures().previewsAround(locked, 10);
    expect(reader.asked).toEqual([]);
  });

  it("asks twelve pages either way, a nearer page before a farther one, and every one after a page asked as it is seen", async () => {
    expect(PREVIEWS_AHEAD).toBe(12);
    reader.asked.length = 0;
    reader.hold = true;
    const pics = new Pictures();
    for (let k = 0; k < 15; k++) {
      pics.previewsAround(pdf, 20);
      (pics as unknown as { aheadAsked: Set<string> }).aheadAsked.clear();
    }
    const near = reader.asked.find((a) => a.page === 21)!.nearness;
    const far = reader.asked.find((a) => a.page === 32)!.nearness;
    expect(near).toBeLessThan(far);
    pics.preview(pdf, 5);
    const seen = reader.asked[reader.asked.length - 1];
    expect(seen.page).toBe(5);
    expect(reader.asked.slice(0, -1).every((a) => seen.nearness < a.nearness)).toBe(true);
    reader.hold = false;
  });
});

describe("the bitmaps a PDF's pages are drawn from", () => {
  const PDF = { sha256: "b", pages: [[612, 792]] as [number, number][] };
  const ask = (x0: number, y0: number): TileAsk => ({ sha256: "b", page: 0, size: [612, 792], level: 8, part: { x0, y0, x1: x0 + 200, y1: y0 + 200 }, nearness: () => 0, stillSince: () => 0 });
  const come = () => new Promise((r) => setTimeout(r, 0));
  /** Counted from here on: what an earlier test left to be closed a while later is not. */
  const counted = () => {
    reader.count++;
    reader.made = reader.open = 0;
  };

  it("are closed with the tiles let go, and all of them with the workspace: those shown, those come and not shown, those on their way", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const pics = new Pictures();
      counted();
      let told = 0;
      pics.listen(() => void told++);
      const flush = async () => {
        for (let i = 0; i < 5; i++) await Promise.resolve();
      };
      // (scrolled down the page: what was seen long before let go at each step)
      let now = 0;
      for (let y = 0; y < 600; y += 200) {
        now += 10_000;
        pics.preview(PDF, 0);
        pics.ask(ask(0, y), now);
        await flush();
        pics.reveal(Infinity);
        const before = told;
        const had = pics.tiles.size;
        pics.letGo(now);
        // (who draws them is told, so that none is drawn once closed; and none is closed before that)
        if (pics.tiles.size < had) expect(told).toBe(before + 1);
        const open = reader.open;
        vi.advanceTimersByTime(CLOSED_AFTER_MS - 1);
        expect(reader.open).toBe(open);
        vi.advanceTimersByTime(1);
        expect(reader.open).toBe(pics.tiles.size + pics.previews.size);
      }
      expect(reader.made).toBeGreaterThan(reader.open);
      pics.ask(ask(400, 0), now);
      await flush();
      pics.ask(ask(400, 400), now);
      pics.dispose();
      await flush();
      vi.advanceTimersByTime(CLOSED_AFTER_MS);
      expect(reader.open).toBe(0);
    } finally {
      vi.useRealTimers();
    }
    await come();
  });

  it("are closed where they come for a tile no longer asked for", async () => {
    const pics = new Pictures();
    counted();
    pics.ask(ask(0, 0), 0);
    await come();
    expect(reader.open).toBeGreaterThan(0);
    for (const key of [...pics.tiles.keys()]) pics.tiles.delete(key);
    pics.reveal(Infinity);
    expect(reader.open).toBe(0);
  });
});
