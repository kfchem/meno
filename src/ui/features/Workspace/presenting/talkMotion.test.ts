/** What of the page is there while a talk goes over from one step to the next (docs/PRESENTING.md, *Steps*; ./talkMotion): the shares of the pictures it is a mix of. */
import { describe, expect, it } from "vitest";
import type { SlideStep, Thing } from "../store/types";
import { thingKeys } from "./slideSteps";
import { atRest, comesOver, comesTo, fadingIn, fadingOver, goingOn, goOver, isDone, isStepping, mixAt, sameAway, seenAt, standsAt, stepping, turnedAt, turnsTo, type Away, type Held, type Kept, type Motion, type Way } from "./talkMotion";
import { easeInOut } from "./zoomPath";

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
  const run = () => seenAt(stepping(atRest(before), 0, steps, 1, before, after, keyOf), 0);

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
    const m = seenAt(stepping(atRest(A), 0, twice, 1, A, [], keyOf), 0);
    expect(seen(m, 200, 1)).toBeCloseTo(0.5, 6);
    expect(seen(m, 200, 2)).toBeCloseTo(0.5, 6);
    expect(comesTo(m)).toEqual([]);
  });

  it("are pictures of the page few and different: those alike are one", () => {
    const alike = [step({ things: [the(1)], seconds: 0.5 }), step({ things: [the(2)], start: "with", seconds: 0.5 })];
    const mix = mixAt(seenAt(stepping(atRest(A), 0, alike, 1, A, [], keyOf), 0), 250);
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
    expect([comesOver(m), comesOver(seenAt(m, 2000))]).toEqual([true, false]);
    expect([isStepping(m, 1999), isStepping(m, 2000)]).toEqual([true, false]);
  });

  it("is not taken for the page whole, though nothing of either is away", () => {
    const m = seenAt(fadingIn(kept, [], 1000), 0);
    expect(mixAt(m, 500)).toHaveLength(2);
  });

  it("still under way, is gone on from as it is seen by then", () => {
    const m = seenAt(goOver(seenAt(fadingIn(kept, ["plus:1"], 1000), 0), [], 250), 500);
    expect(mixAt(m, 500).map((x) => x.share)).toEqual([0.5, 0.5]);
    expect(comesOver(m)).toBe(true);
    expect(mixAt(m, 500).filter((x) => x.kept).map((x) => x.kept)).toEqual([kept]);
    expect(seenAt(m, 750)).toEqual(atRest([]));
  });
});

describe("one thing becoming another", () => {
  // ("+" 1 the one, "+" 2 the other: any two things have keys)
  const before: Away = ["plus:2"];
  const after: Away = ["plus:1"];
  const becomes = (more: Partial<SlideStep> = {}) => step({ motion: "morph", things: [the(1)], into: the(2), seconds: 2, ...more });
  const run = (steps = [becomes()], way: Way | null = "drawn") => seenAt(stepping(atRest(before), 0, steps, 1, before, after, keyOf, () => way), 0);

  it("drawn between the two is on its way evenly in time, and neither of them is in any picture of the page meanwhile", () => {
    const m = run();
    expect([0, 500, 1000, 1999].map((t) => turnedAt(m, t).map((x) => [x.a, x.b, x.at]))).toEqual([0, 0.25, 0.5, 0.9995].map((at) => [["plus:1", "plus:2", at]]));
    for (const t of [0, 1, 500, 1000, 1999]) {
      expect([seen(m, t, 1), seen(m, t, 2)]).toEqual([0, 0]);
      expect(seen(m, t, 9)).toBeCloseTo(1, 9);
      expect(mixAt(m, t).map((x) => x.turned?.map((y) => [y.a, y.at, y.side]))).toEqual([[["plus:1", t / 2000, undefined]]]);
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
    const cross = run([becomes()], null);
    expect(turnedAt(cross, 1000)).toEqual([]);
    expect([seen(cross, 1000, 1), seen(cross, 1000, 2)]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6)]);
    expect(turnedAt(run([becomes(), step({ motion: "out", things: [the(2)], start: "with" })]), 100)).toEqual([]);
  });

  it("ended by a click goes the rest of its way in a moment, with no jump", () => {
    const m = run();
    const on = goingOn(m, 500, after);
    expect(on).toEqual([{ a: "plus:1", b: "plus:2", way: "drawn", is: 1 }]);
    const ended = seenAt(goOver(m, after, 100, turnsTo(m, 500, on, 100)), 500);
    expect(turnedAt(ended, 500)).toMatchObject([{ a: "plus:1", b: "plus:2", at: 0.25 }]);
    expect(turnedAt(ended, 550)[0].at).toBeCloseTo(0.625, 6);
    expect([seen(ended, 550, 1), seen(ended, 550, 2), isDone(ended, 600)]).toEqual([0, 0, true]);
    expect(mixAt(ended, 600)).toEqual([{ away: after, share: 1 }]);
  });

  it("taken back goes back the way it came, from where it was; and from the other, once that", () => {
    const m = run();
    const half = seenAt(goOver(m, before, 250, turnsTo(m, 1000, [{ a: "plus:1", b: "plus:2", way: "drawn", is: 0 }], 250)), 1000);
    expect([1000, 1125].map((t) => turnedAt(half, t)[0].at)).toEqual([0.5, 0.25]);
    expect(mixAt(half, 1250)).toEqual([{ away: before, share: 1 }]);
    const rest = seenAt(m, 5000);
    const whole = seenAt(goOver(rest, before, 250, turnsTo(rest, 5000, [{ a: "plus:1", b: "plus:2", way: "drawn", is: 0 }], 250)), 5000);
    expect([5000, 5125].map((t) => turnedAt(whole, t)[0].at)).toEqual([1, 0.5]);
  });

  it("taken back before it has begun stays as it is, and what is on its way goes back", () => {
    const steps = [step({ things: [the(3)], seconds: 1 }), becomes({ start: "after" })];
    const m = seenAt(stepping(atRest(["plus:2", "plus:3"]), 0, steps, 1, ["plus:2", "plus:3"], ["plus:1"], keyOf, () => "drawn"), 0);
    const pair = { a: "plus:1", b: "plus:2", way: "drawn", is: 0 } as const;
    expect([500, 1500, 5000].map((t) => standsAt(m, t, pair))).toEqual([0, 0.25, 1]);
    expect(turnsTo(m, 500, [pair], 250)).toEqual([]);
    const back = seenAt(goOver(m, ["plus:2", "plus:3"], 250, turnsTo(m, 500, [pair], 250)), 500);
    for (const t of [500, 510, 625, 749, 750]) expect([seen(back, t, 1), seen(back, t, 2)]).toEqual([expect.closeTo(1, 9), 0]);
    expect([seen(back, 500, 3), seen(back, 750, 3)]).toEqual([expect.closeTo(0.5, 6), 0]);
  });

  it("asked for again while it goes back goes on from where it is", () => {
    const back = seenAt(goOver(run(), before, 250, [{ a: "plus:1", b: "plus:2", way: "drawn", from: 0, to: 250, was: 0.5, is: 0 }]), 1000);
    const again = seenAt(stepping(back, 1125, [becomes()], 1, before, after, keyOf, () => "drawn"), 1125);
    expect([1125, 2125].map((t) => turnedAt(again, t)[0].at)).toEqual([0.25, 0.625]);
  });

  it("fades as the other comes where that is still going, or the one is not whole yet: nothing is gone or there at once", () => {
    // (a talk begun, all on the page and "+" 2 going: a click a moment after)
    const begun = seenAt(goOver(atRest([]), before, 250), 0);
    const on = seenAt(stepping(begun, 125, [becomes()], 1, before, after, keyOf, () => "drawn"), 125);
    expect([seen(begun, 125, 2), seen(on, 125, 2), turnedAt(on, 200)]).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6), []]);
    expect(mixAt(on, 2125)).toEqual([{ away: after, share: 1 }]);
    // (gone by the time the pair sets out, they go over)
    expect(turnedAt(seenAt(stepping(begun, 125, [step({ things: [the(3)], motion: "out", seconds: 1 }), becomes({ start: "after" })], 1, before, ["plus:1", "plus:3"], keyOf, () => "drawn"), 125), 1625)).toMatchObject([{ at: 0.25 }]);
    // (the one still coming)
    const comes = seenAt(goOver(atRest(["plus:1", "plus:2"]), before, 100), 0);
    const pair = { a: "plus:1", b: "plus:2", is: 1 };
    expect([50, 100].map((t) => standsAt(comes, t, pair))).toEqual([null, 0]);
    // (of two on two slides, what there is of the other is not seen)
    expect([standsAt(atRest([]), 0, pair), standsAt(atRest([]), 0, pair, true), standsAt(atRest(["plus:1"]), 0, pair, true)]).toEqual([null, 0, 1]);
  });

  it("left on its way for something else fades from where it was", () => {
    const m = seenAt(goOver(run(), ["plus:1", "plus:2"], 250), 1000);
    expect(turnedAt(m, 1000)).toMatchObject([{ a: "plus:1", b: "plus:2", at: 0.5 }]);
    expect(turnedAt(m, 1125)).toMatchObject([{ a: "plus:1", b: "plus:2", at: 0.5625 }]);
    // (in as much of the picture as is left of what it was in)
    expect(mixAt(m, 1125)).toMatchObject([{ away: ["plus:1", "plus:2"], share: expect.closeTo(0.5, 6), turned: [{ at: 0.5625 }] }, { away: ["plus:1", "plus:2"], share: expect.closeTo(0.5, 6) }]);
    expect(mixAt(m, 1125)[1].turned).toBeUndefined();
    expect(turnedAt(m, 1250)).toEqual([]);
  });

  it("mixed is the one in as much of the picture as is left to go, and the other in the rest; each on its way", () => {
    const m = run([becomes()], "mixed");
    for (const t of [200, 500, 1000, 1700]) {
      const u = easeInOut(t / 2000);
      expect(mixAt(m, t)).toMatchObject([
        { away: ["plus:2"], share: expect.closeTo(1 - u, 6), turned: [{ a: "plus:1", b: "plus:2", at: t / 2000, side: 0 }] },
        { away: ["plus:1"], share: expect.closeTo(u, 6), turned: [{ a: "plus:1", b: "plus:2", at: t / 2000, side: 1 }] },
      ]);
    }
    expect([seen(m, 0, 1), seen(m, 0, 2), mixAt(m, 2000)]).toEqual([1, 0, [{ away: after, share: 1 }]]);
    // (drawn between, and mixed for what is joined to them: as many pictures, neither of the two in any)
    expect(mixAt(run([becomes()], "both"), 1000)).toMatchObject([
      { away: ["plus:1", "plus:2"], share: expect.closeTo(0.5, 6), turned: [{ side: 0 }] },
      { away: ["plus:1", "plus:2"], share: expect.closeTo(0.5, 6), turned: [{ side: 1 }] },
    ]);
  });

  it("two pairs mixed are each as much there as it is far, however the pictures are parted", () => {
    const two = [becomes(), step({ motion: "morph", things: [the(3)], into: the(4), start: "with", seconds: 1 }), step({ things: [the(5)], start: "with", seconds: 4 })];
    const [b, a]: Away[] = [["plus:2", "plus:4", "plus:5"], ["plus:1", "plus:3"]];
    const m = seenAt(stepping(atRest(b), 0, two, 1, b, a, keyOf, () => "mixed"), 0);
    for (const t of [100, 500, 900, 1500, 1990, 3000]) {
      expect(shares(m, t)).toBeCloseTo(1, 9);
      expect([1, 2, 3, 4, 5].map((n) => seen(m, t, n).toFixed(2))).toEqual([1 - easeInOut(t / 2000), easeInOut(t / 2000), 1 - easeInOut(t / 1000), easeInOut(t / 1000), easeInOut(t / 4000)].map((v) => v.toFixed(2)));
      expect(mixAt(m, t).length).toBeLessThanOrEqual(4);
    }
  });

  it("goes back mixed as it came, and left on its way for something else is there no more than it was", () => {
    const m = run([becomes()], "mixed");
    const back = seenAt(goOver(m, before, 250, turnsTo(m, 1000, [{ a: "plus:1", b: "plus:2", way: "mixed", is: 0 }], 250)), 1000);
    expect([1000, 1125, 1250].map((t) => [seen(back, t, 1).toFixed(3), seen(back, t, 2).toFixed(3)])).toEqual([0.5, 0.25, 0].map((at) => [(1 - easeInOut(at)).toFixed(3), easeInOut(at).toFixed(3)]));
    const left = seenAt(goOver(m, ["plus:1", "plus:2"], 250), 1000);
    expect(seen(left, 1125, 1) + seen(left, 1125, 2)).toBeCloseTo(0.5, 6);
    expect(mixAt(left, 1250)).toEqual([{ away: ["plus:1", "plus:2"], share: 1 }]);
  });

  it("sent back and on again while its slide still comes by a fade, is there as much as it was at each of them", () => {
    // (a slide that has "+" 1 and not 2 come half over a picture kept, "+" 1 becoming 2 taken back and asked for again)
    const kept: Kept = { kept: "page" };
    const pair = { a: "plus:1", b: "plus:2", way: "mixed" } as const;
    const both = (m: Motion, t: number) => [1, 2].map((n) => mixAt(m, t).reduce((s, x) => s + (x.kept || x.away.includes(`plus:${n}`) ? 0 : x.share), 0));
    const fade = seenAt(fadingIn(kept, after, 1000), 0);
    const back = seenAt(goOver(fade, before, 250, turnsTo(fade, 400, [{ ...pair, is: 0 }], 250)), 400);
    const on = seenAt(goOver(back, after, 250, turnsTo(back, 480, [{ ...pair, is: 1 }], 250)), 480);
    // (at 0.68 of its way: "+" 1 in 0.131 of the page, "+" 2 in the rest of what is not the picture kept)
    const [one, two] = both(back, 480);
    expect([one, two]).toEqual([expect.closeTo(1 - easeInOut(0.68), 6), expect.closeTo(1 - mixAt(back, 480).find((x) => x.kept)!.share - one, 6)]);
    expect(both(on, 480)).toEqual([expect.closeTo(one, 6), expect.closeTo(two, 6)]);
    // (and evenly from there, to the end)
    const all = Array.from({ length: 63 }, (_, i) => both(on, 480 + 4 * i));
    for (const [i, x] of all.entries()) if (i) expect(Math.max(...x.map((v, n) => Math.abs(v - all[i - 1][n])))).toBeLessThan(0.06);
    expect(both(on, 730)).toEqual([0, 1]);
    // (and the picture kept is as it was: neither of them in it)
    expect(mixAt(on, 500).filter((x) => x.kept)).toEqual([{ away: [], share: expect.any(Number), kept }]);
  });

  it("on its way in some of what is seen and not in the rest, fades from there", () => {
    // (left for the page with the other whole, a moment ago: asked to go back, the two are not on their way in what has come since)
    const m = seenAt(goOver(run(), after, 250), 200);
    const pair = { a: "plus:1", b: "plus:2", way: "drawn", is: 0 } as const;
    expect([200, 325].map((t) => standsAt(m, t, pair))).toEqual([0.1, null]);
    const back = seenAt(goOver(m, before, 250, turnsTo(m, 325, [pair], 250)), 325);
    expect(mixAt(back, 325).map((x) => [x.share, x.turned?.length])).toEqual(mixAt(m, 325).map((x) => [x.share, x.turned?.length]));
  });

  it("of two slides, both there all along, goes from the one to the other", () => {
    const pair = { a: "plus:1", b: "plus:2", way: "mixed" } as const;
    const sides = (m: Motion, t: number) => [0, 1].map((side) => mixAt(m, t).reduce((s, x) => s + (x.turned?.[0].side === side ? x.share : 0), 0).toFixed(3));
    for (const is of [1, 0] as const) {
      const m = seenAt(goOver(atRest([]), [], 250, turnsTo(atRest([]), 0, [{ ...pair, is }], 900, true)), 0);
      const way = [0, 300, 600].map((t) => (is ? [1 - easeInOut(t / 900), easeInOut(t / 900)] : [easeInOut(t / 900), 1 - easeInOut(t / 900)]).map((v) => v.toFixed(3)));
      expect([0, 300, 600].map((t) => sides(m, t))).toEqual(way);
    }
  });

  it("goes with a slide that comes by a fade over the page as it was seen: in what is seen of each", () => {
    const held: Held = { x: 1, y: 2, zoom: 3, black: null };
    const from = (way: Way) => seenAt(fadingOver(atRest(["plus:3"]), held, [], 1000, [{ a: "plus:1", b: "plus:2", way, from: 0, to: 1000, was: 0, is: 1 }]), 0);
    const m = from("drawn");
    expect(comesOver(m)).toBe(true);
    expect(mixAt(m, 500).map((x) => [x.held, x.away, x.turned?.length])).toEqual([[held, ["plus:1", "plus:2", "plus:3"], 1], [undefined, ["plus:1", "plus:2"], 1]]);
    expect(turnedAt(m, 500)).toMatchObject([{ a: "plus:1", b: "plus:2", at: 0.5 }]);
    // (mixed, as far as the slide is: the one on the slide left, the other on the one that comes, and nothing drawn twice)
    expect(mixAt(from("mixed"), 300).map((x) => [x.held, x.away, x.turned?.[0].side])).toEqual([[held, ["plus:2", "plus:3"], 0], [undefined, ["plus:1"], 1]]);
    expect(mixAt(m, 1000)).toEqual([{ away: [], share: 1 }]);
  });
});
