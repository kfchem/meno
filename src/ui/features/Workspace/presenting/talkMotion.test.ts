/** What of the page is there while a talk goes over from one step to the next (docs/PRESENTING.md, *Steps*; ./talkMotion): the shares of the pictures it is a mix of. */
import { describe, expect, it } from "vitest";
import type { SlideStep, Thing } from "../store/types";
import { thingKeys } from "./slideSteps";
import { atRest, comesTo, goOver, isStepping, mixAt, sameAway, seenAt, stepping, type Away, type Motion } from "./talkMotion";

const the = (id: number): Thing => ({ thing: "plus", id });
const keyOf = thingKeys({ atoms: [], bonds: [] });
let id = 1;
const step = (s: Partial<SlideStep>): SlideStep => ({ id: id++, motion: "in", things: [the(1)], start: "click", seconds: 0.5, ...s }) as SlideStep;
/** How much of "+" `n` is seen: the shares of the pictures it is in. */
const seen = (m: Motion, now: number, n: number) => mixAt(m, now).reduce((s, x) => s + (x.away.includes(`plus:${n}`) ? 0 : x.share), 0);
const shares = (m: Motion, now: number) => mixAt(m, now).reduce((s, x) => s + x.share, 0);

const A: Away = ["plus:1", "plus:2"];

describe("the page going over", () => {
  it("begins as it is first seen, comes evenly and slows, and is at rest once there", () => {
    const m = seenAt(goOver(atRest(["plus:1"]), [], 500), 1000);
    expect(seen(m, 1000, 1)).toBe(0);
    expect(seen(m, 1250, 1)).toBeCloseTo(0.5, 6);
    expect(seen(m, 1100, 1)).toBeLessThan(0.1);
    expect(seen(m, 1400, 1)).toBeGreaterThan(0.9);
    expect(mixAt(m, 1500)).toEqual([{ away: [], share: 1 }]);
    expect(seenAt(m, 1500)).toEqual(atRest([]));
    // (what is not of it is whole all along)
    for (const t of [1000, 1111, 1250, 1499]) {
      expect(shares(m, t)).toBeCloseTo(1, 9);
      expect(seen(m, t, 9)).toBeCloseTo(1, 9);
    }
  });

  it("sent elsewhere on its way, goes on from what it was then, with no jump", () => {
    const m = seenAt(goOver(atRest(["plus:1"]), [], 500), 0);
    const at = seen(m, 200, 1);
    const back = seenAt(goOver(m, ["plus:1"], 250), 200);
    expect(seen(back, 200, 1)).toBeCloseTo(at, 6);
    expect(seen(back, 216, 1)).toBeGreaterThan(at * 0.95);
    expect(mixAt(back, 450)).toEqual([{ away: ["plus:1"], share: 1 }]);
  });
});

describe("the steps of a click", () => {
  const steps = [
    step({ things: [the(1)], seconds: 0.4 }),
    step({ things: [the(2)], start: "with", seconds: 1 }),
    step({ things: [the(3)], start: "after", motion: "out", seconds: 0.5 }),
    step({ things: [the(4)] }),
  ];
  const before: Away = ["plus:1", "plus:2", "plus:4"];
  const after: Away = ["plus:3", "plus:4"];
  const run = () => seenAt(stepping(atRest(before), steps, 1, before, after, keyOf), 0);

  it("run each for its own time: one with the one before from the same moment, one after it once all before is over", () => {
    const m = run();
    expect([1, 2, 3, 4].map((n) => seen(m, 0, n))).toEqual([0, 0, 1, 0]);
    expect(seen(m, 200, 1)).toBeCloseTo(0.5, 6);
    expect(seen(m, 400, 1)).toBeCloseTo(1, 6);
    expect(seen(m, 500, 2)).toBeCloseTo(0.5, 6);
    expect(seen(m, 999, 3)).toBeCloseTo(1, 6);
    expect(seen(m, 1250, 3)).toBeCloseTo(0.5, 6);
    expect(seen(m, 1250, 2)).toBeCloseTo(1, 6);
    expect(seen(m, 1250, 4)).toBe(0);
    expect(mixAt(m, 1500)).toEqual([{ away: after, share: 1 }]);
  });

  it("are ended by the next click, and are nothing to end once done, nor is going to another slide", () => {
    const m = run();
    expect([0, 700, 1499, 1500].map((t) => isStepping(m, t))).toEqual([true, true, true, false]);
    expect(isStepping(seenAt(goOver(atRest(before), after, 250), 0), 100)).toBe(false);
    const ended = seenAt(goOver(m, comesTo(m), 100), 700);
    expect(mixAt(ended, 800)).toEqual([{ away: after, share: 1 }]);
  });

  it("bring a thing named by two of them as the last of them does", () => {
    const twice = [step({ things: [the(1)], seconds: 0.2 }), step({ things: [the(1), the(2)], start: "with", seconds: 0.4 })];
    const m = seenAt(stepping(atRest(A), twice, 1, A, [], keyOf), 0);
    expect(seen(m, 200, 1)).toBeCloseTo(0.5, 6);
    expect(seen(m, 200, 2)).toBeCloseTo(0.5, 6);
    expect(comesTo(m)).toEqual([]);
  });

  it("are pictures of the page few and different: those alike are one", () => {
    const alike = [step({ things: [the(1)], seconds: 0.5 }), step({ things: [the(2)], start: "with", seconds: 0.5 })];
    const mix = mixAt(seenAt(stepping(atRest(A), alike, 1, A, [], keyOf), 0), 250);
    expect(mix.length).toBe(2);
    expect(sameAway(mix[0].away, A)).toBe(true);
    expect(mix[1]).toEqual({ away: [], share: expect.closeTo(0.5, 6) });
  });
});
