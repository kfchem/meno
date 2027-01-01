import { describe, expect, it } from "vitest";
import { ColumnOver, strengths } from "./columnOver";

// What the column shows going over from one tab to another, whatever draws each: every case is worked out here as a screen has it - each
// thing laid over what is under it, as strong as it is drawn - and what is seen is compared with what is to be seen.

type Seen = Record<string, number>;
const F = 1 / 60;
/** What is seen of a thing as strong as `s` over `under`. */
const laid = (thing: Seen, s: number, under: Seen): Seen => {
  const out: Seen = {};
  for (const k of new Set([...Object.keys(thing), ...Object.keys(under)])) out[k] = s * (thing[k] ?? 0) + (1 - s) * (under[k] ?? 0);
  return out;
};

/** A column with a canvas: tables (t…) are the page's HTML, all else the canvas's. */
function column(draws = true) {
  const over = new ColumnOver();
  let asked = 0;
  over.drawnBy({ draws: () => draws, ask: () => void asked++ });
  const html = new Map<string, number>();
  const log: string[] = [];
  let live = "";
  let kept: Seen | null = null;
  const canvas = () => (kept ? laid(kept, over.picture(), { [live]: 1 }) : { [live]: 1 });
  const seen = (): Seen => {
    let s: Seen = canvas();
    for (const [k, strength] of html) s = laid({ [k]: 1 }, strength, s);
    return Object.fromEntries(Object.entries(s).filter(([, v]) => v > 1e-9));
  };
  /** A tab pressed; `leaves`: what the canvas draws once a table is over it. */
  const press = (key: string, leaves = live) => {
    const onCanvas = !key.startsWith("t");
    if (!onCanvas && !html.has(key)) {
      html.set(key, 0);
      over.came(key, { covers: true, draw: (s) => void html.set(key, s ?? 1), gone: () => void (html.delete(key), over.left(key), log.push(`${key} gone`)) });
    }
    const next = onCanvas ? key : leaves;
    if (next !== live) {
      if (over.canvasSeen()) {
        const was = canvas();
        over.keep(() => void log.push("picture dropped"));
        kept = was;
      }
      live = next;
    }
    over.choose(key);
  };
  return { over, press, seen, log, asked: () => asked };
}

/** The most any one thing changes by from one to the other. */
const step = (a: Seen, b: Seen) => Math.max(...[...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0))));

describe("what the column shows, another tab chosen", () => {
  it("is there at once as the column opens, and in a column no canvas draws", () => {
    const c = column();
    c.press("a");
    expect(c.over.going).toBe(false);
    expect(c.seen()).toEqual({ a: 1 });
    const still = column(false);
    still.press("a");
    still.press("t1");
    still.press("t2");
    expect(still.over.going).toBe(false);
    expect(still.seen()).toEqual({ t2: 1 });
    expect(still.log).toEqual(["t1 gone"]);
  });

  it("goes over by the same share in every frame in 120 ms, whatever draws the two", () => {
    for (const [from, to] of [["a", "b"], ["a", "t1"], ["t1", "a"], ["t1", "t2"]]) {
      const c = column();
      if (from !== "a") c.press("a");
      c.press(from);
      while (c.over.going) c.over.step(F);
      c.press(to);
      expect(c.asked(), `${from} ${to}`).toBeGreaterThan(0);
      expect(c.seen(), `${from} ${to}, nothing changed by the press itself`).toEqual({ [from]: 1 });
      const shares: number[] = [];
      // (the first frame came late: the press took 80 ms)
      for (let i = 0; i < 20 && c.over.going; i++) {
        c.over.step(i ? F : 0.08);
        shares.push(c.seen()[to] ?? 0);
      }
      // (120 ms is 7.2 frames: a seventh and a bit less in each, the first too)
      expect(shares.map((s) => +s.toFixed(3)), `${from} ${to}`).toEqual([0.139, 0.278, 0.417, 0.556, 0.694, 0.833, 0.972, 1]);
      expect(c.seen()).toEqual({ [to]: 1 });
    }
  });

  it("goes on from what is seen to the last one pressed, pressed quickly through several, with one picture kept at most", () => {
    const c = column();
    c.press("a");
    let was = c.seen();
    for (const key of ["b", "t1", "c", "t2", "t1", "a"]) {
      c.press(key, key === "t2" ? "b" : undefined);
      expect(step(was, c.seen()), key).toBeLessThan(1e-9);
      for (let i = 0; i < 3; i++) {
        was = c.seen();
        c.over.step(F);
        const now = c.seen();
        expect(step(was, now), key).toBeLessThan(0.1390001);
        // (the one pressed is never less seen, and all that is seen is the whole)
        expect(now[key] ?? 0).toBeGreaterThanOrEqual(was[key] ?? 0);
        expect(Object.values(now).reduce((s, v) => s + v, 0)).toBeCloseTo(1, 9);
        was = now;
      }
    }
    // (of the last one pressed, 120 ms and no more)
    for (let i = 0; i < 5; i++) c.over.step(F);
    expect(c.over.going).toBe(false);
    expect(c.seen()).toEqual({ a: 1 });
    // (b, c, b under t2, and a: each taken as the canvas went on to another; each let go)
    expect(c.log.filter((l) => l === "picture dropped").length).toBe(4);
    expect(c.over.picture()).toBe(0);
  });

  it("is done as its page is put away on the way, the picture let go, and nothing of it is left to go on", () => {
    const c = column();
    c.press("a");
    c.press("b");
    c.over.step(F);
    expect(c.over.picture()).toBeGreaterThan(0);
    c.over.putAway();
    expect(c.over.going).toBe(false);
    expect(c.over.picture()).toBe(0);
    expect(c.log.filter((l) => l === "picture dropped").length).toBe(1);
    expect(c.over.step(F)).toBe(false);
  });

  it("begins anew once the column has shut, and is done as its canvas goes", () => {
    const c = column();
    c.press("a");
    c.press("t1");
    c.over.step(F);
    c.over.drawnBy(null);
    expect(c.over.going).toBe(false);
    expect(c.seen()).toEqual({ t1: 1 });
    c.over.shut();
    expect(c.over.canvasSeen()).toBe(false);
  });

  it("draws what the canvas is seen through as strong as its share, and hides nothing by it", () => {
    expect(strengths([{ covers: true, share: 0.7 }, { covers: false, share: 0.3 }])).toEqual([0.7, 0.3]);
    // (0.3 on top; under it 0.7 of the rest is let through, so that 0.35 of all is half of that)
    const [low, high] = strengths([{ covers: true, share: 0.35 }, { covers: true, share: 0.3 }]);
    expect(high).toBe(0.3);
    expect(low).toBeCloseTo(0.5, 12);
  });
});
