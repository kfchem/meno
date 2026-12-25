/** What of the page is there while a talk goes over from one step to the next (docs/PRESENTING.md, *Steps*; ./talkMotion): the shares of the pictures it is a mix of. */
import { describe, expect, it } from "vitest";
import type { SlideStep, Thing } from "../store/types";
import { thingKeys } from "./slideSteps";
import { atRest, comesTo, fadingIn, goingOn, goOver, isDone, isStepping, keptOf, mixAt, sameAway, seenAt, stepping, turnedAt, turnsTo, type Away, type Kept, type Motion } from "./talkMotion";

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

describe("a slide coming by a fade", () => {
  const kept: Kept = { kept: "page" };

  it("is what was seen before going as the page there comes, the two adding up to one, and nothing of what was seen once there", () => {
    const m = seenAt(fadingIn(kept, ["plus:1"], 2000), 0);
    expect(mixAt(m, 0)).toEqual([{ away: [], share: 1, kept }]);
    const half = mixAt(m, 1000);
    expect(half.map((x) => [x.kept === kept, x.away, Math.round(x.share * 1e6) / 1e6])).toEqual([[true, [], 0.5], [false, ["plus:1"], 0.5]]);
    for (const t of [1, 333, 1000, 1990]) expect(shares(m, t)).toBeCloseTo(1, 9);
    expect(mixAt(m, 2000)).toEqual([{ away: ["plus:1"], share: 1 }]);
    expect([keptOf(m), keptOf(seenAt(m, 2000))]).toEqual([kept, null]);
    expect([isStepping(m, 1999), isStepping(m, 2000)]).toEqual([true, false]);
  });

  it("is not taken for the page whole, though nothing of either is away", () => {
    const m = seenAt(fadingIn(kept, [], 1000), 0);
    expect(mixAt(m, 500)).toHaveLength(2);
  });

  it("still under way, is gone on from as it is seen by then", () => {
    const m = seenAt(goOver(seenAt(fadingIn(kept, ["plus:1"], 1000), 0), [], 250), 500);
    expect(mixAt(m, 500).map((x) => x.share)).toEqual([0.5, 0.5]);
    expect(keptOf(m)).toBe(kept);
    expect(seenAt(m, 750)).toEqual(atRest([]));
  });
});

describe("one structure becoming another", () => {
  // ("+" 1 the one, "+" 2 the other: any two things have keys)
  const before: Away = ["plus:2"];
  const after: Away = ["plus:1"];
  const becomes = (more: Partial<SlideStep> = {}) => step({ motion: "morph", things: [the(1)], into: the(2), seconds: 2, ...more });
  const run = (steps = [becomes()], can = true) => seenAt(stepping(atRest(before), steps, 1, before, after, keyOf, () => can), 0);

  it("is drawn on its way, whole and evenly in time, and is in no picture of the page meanwhile", () => {
    const m = run();
    expect([0, 500, 1000, 1999].map((t) => turnedAt(m, t).map((x) => [x.a, x.b, x.at, x.much]))).toEqual([0, 0.25, 0.5, 0.9995].map((at) => [["plus:1", "plus:2", at, 1]]));
    for (const t of [0, 1, 500, 1000, 1999]) {
      expect([seen(m, t, 1), seen(m, t, 2)]).toEqual([0, 0]);
      expect(seen(m, t, 9)).toBeCloseTo(1, 9);
      expect(mixAt(m, t)).toHaveLength(1);
    }
    expect([turnedAt(m, 2000), mixAt(m, 2000)]).toEqual([[], [{ away: after, share: 1 }]]);
  });

  it("waits for what goes before it, there as it was, and stands as the other while others still come", () => {
    const m = run([step({ things: [the(3)], seconds: 1 }), becomes({ start: "after", seconds: 1 }), step({ things: [the(4)], start: "with", seconds: 2 })]);
    expect([seen(m, 500, 1), seen(m, 500, 2), turnedAt(m, 500)]).toEqual([1, 0, []]);
    expect([seen(m, 1500, 1), seen(m, 1500, 2), turnedAt(m, 1500)[0].at]).toEqual([0, 0, 0.5]);
    expect([seen(m, 2500, 1), turnedAt(m, 2500)]).toEqual([0, []]);
    expect(seen(m, 2500, 2)).toBeCloseTo(1, 6);
  });

  it("fades as the other comes where the two are not ready, or more is done to one of them by the same click", () => {
    const cross = run([becomes()], false);
    expect(turnedAt(cross, 1000)).toEqual([]);
    expect([seen(cross, 1000, 1), seen(cross, 1000, 2)]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6)]);
    expect(turnedAt(run([becomes(), step({ motion: "out", things: [the(2)], start: "with" })]), 100)).toEqual([]);
  });

  it("ended by a click goes the rest of its way in a moment, with no jump", () => {
    const m = run();
    const on = goingOn(m, 500, after);
    expect(on).toEqual([{ a: "plus:1", b: "plus:2", is: 1 }]);
    const ended = seenAt(goOver(m, after, 100, turnsTo(m, 500, on, 100)), 500);
    expect(turnedAt(ended, 500)).toEqual([{ a: "plus:1", b: "plus:2", at: 0.25, much: 1 }]);
    expect(turnedAt(ended, 550)[0].at).toBeCloseTo(0.625, 6);
    expect([seen(ended, 550, 1), seen(ended, 550, 2), isDone(ended, 600)]).toEqual([0, 0, true]);
    expect(mixAt(ended, 600)).toEqual([{ away: after, share: 1 }]);
  });

  it("taken back goes back the way it came, from where it was; and from the other, once that", () => {
    const m = run();
    const half = seenAt(goOver(m, before, 250, turnsTo(m, 1000, [{ a: "plus:1", b: "plus:2", is: 0 }], 250)), 1000);
    expect([1000, 1125].map((t) => turnedAt(half, t)[0].at)).toEqual([0.5, 0.25]);
    expect(mixAt(half, 1250)).toEqual([{ away: before, share: 1 }]);
    const rest = seenAt(m, 5000);
    const whole = seenAt(goOver(rest, before, 250, turnsTo(rest, 5000, [{ a: "plus:1", b: "plus:2", is: 0 }], 250)), 5000);
    expect([5000, 5125].map((t) => turnedAt(whole, t)[0].at)).toEqual([1, 0.5]);
  });

  it("left on its way for something else fades from where it was", () => {
    const m = seenAt(goOver(run(), ["plus:1", "plus:2"], 250), 1000);
    expect(turnedAt(m, 1000)).toEqual([{ a: "plus:1", b: "plus:2", at: 0.5, much: 1 }]);
    expect(turnedAt(m, 1125)[0]).toEqual({ a: "plus:1", b: "plus:2", at: 0.5625, much: expect.closeTo(0.5, 6) });
    expect(turnedAt(m, 1250)).toEqual([]);
  });

  it("goes with a slide that comes by a fade: not in what is seen of the page there, on its way over both", () => {
    const m = seenAt(fadingIn({ kept: "page" }, [], 1000, [{ a: "plus:1", b: "plus:2", from: 0, to: 1000, was: 0, is: 1 }]), 0);
    expect(mixAt(m, 500).map((x) => [!!x.kept, x.away])).toEqual([[true, []], [false, ["plus:1", "plus:2"]]]);
    expect(turnedAt(m, 500)).toEqual([{ a: "plus:1", b: "plus:2", at: 0.5, much: 1 }]);
  });
});
