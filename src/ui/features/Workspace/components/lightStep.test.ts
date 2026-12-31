import { describe, expect, it } from "vitest";
import { ALPHA } from "../../../theme/colors";
import { markStrength } from "./blueMark";
import { RING_OUT, easeOutBack, easeOutCubic, lightStep, lit, unlit } from "./ringTiming";

const F = 1 / 60;
/** How strong a light is after each of `n` frames, come or gone. */
const over = (l: ReturnType<typeof unlit>, inward: boolean, n: number) => Array.from({ length: n }, () => lightStep(l, inward, F).s);
const last = (a: readonly number[]) => a[a.length - 1];
const steps = (from: number, to: readonly number[]) => to.map((s, i) => (i ? to[i - 1] : from) - s);

describe("a light of the pointer's (components/ringTiming `lightStep`)", () => {
  it("comes on the ring's own curve, and is whole at the end of its time", () => {
    const l = unlit();
    for (let i = 1; i <= 7; i++) expect(lightStep(l, true, F).s).toBeCloseTo(easeOutCubic((i * F) / RING_OUT), 9);
    expect(lightStep(l, true, F)).toEqual(lit());
    expect(markStrength(l.s)).toBe(ALPHA.highlight);
  });

  it.each([1, 2, 4, 20])("goes out evenly over its time from the strength it has, after %i frames of coming", (n) => {
    const l = unlit();
    const had = last(over(l, true, n));
    const down = steps(had, over(l, false, Math.ceil(RING_OUT / F) + 1));
    // (`quick` at 60 frames a second: 7.2 of them, each the same share, the last what is left)
    for (const d of down.slice(0, 7)) expect(d).toBeCloseTo((had * F) / RING_OUT, 9);
    expect(l).toEqual(unlit());
  });

  it.each([1, 2, 4, 20])("loses at most a quarter of what is seen of an atom's ring in a frame, its size and its strength together, after %i frames of coming", (n) => {
    const l = unlit();
    // (a ring's light: its area by its strength)
    const seen = () => easeOutBack(l.u) ** 2 * l.s;
    over(l, true, n);
    const had = seen();
    const left = Array.from({ length: 9 }, () => (lightStep(l, false, F), seen()));
    expect(Math.max(...steps(had, left)) / had).toBeLessThan(0.25);
    expect(last(left)).toBe(0);
  });

  it("goes on from as it is drawn when it is turned round, either way", () => {
    const l = lit();
    const low = last(over(l, false, 3));
    const wide = l.u;
    lightStep(l, true, 1e-9);
    expect(l.s).toBeCloseTo(low, 6);
    expect(l.u).toBeCloseTo(wide, 6);
    const up = over(l, true, 8);
    expect(up.every((s, i) => s >= (i ? up[i - 1] : low))).toBe(true);
    expect(last(up)).toBe(1);
    // (no more of the way in a frame than a light from nothing takes at that strength)
    expect(up[0]).toBeCloseTo(1 - (Math.cbrt(1 - low) - F / RING_OUT) ** 3, 6);
    lightStep(l, false, 1e-9);
    expect(l.s).toBeCloseTo(1, 6);
  });
});
