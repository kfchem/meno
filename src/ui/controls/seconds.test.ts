import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { everySecond, secondsFrom } from "./seconds";

// One timer for all that says how long it has gone on, standing only while anything does.
describe("the page's one clock", () => {
  beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => void vi.useRealTimers());

  it("tells each as its own whole second passes, by one timer, and none is left once none is told", () => {
    expect(vi.getTimerCount()).toBe(0);
    const at: Record<string, number[]> = { a: [], b: [] };
    const start = Date.now();
    const stopA = everySecond(start, () => at.a.push(Date.now() - start));
    const stopB = everySecond(start - 300, () => at.b.push(Date.now() - start));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(14_000);
    expect(vi.getTimerCount()).toBe(1);
    // (every whole second of each told as it passes)
    for (let s = 1; s <= 14; s++) expect([at.a.includes(s * 1000), at.b.includes(s * 1000 - 300)]).toEqual([true, true]);
    stopA();
    expect(vi.getTimerCount()).toBe(1);
    stopB();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("counts whole seconds, none before its beginning", () => {
    expect([secondsFrom(0, 999), secondsFrom(0, 1000), secondsFrom(0, 17_400), secondsFrom(5000, 0)]).toEqual([0, 1, 17, 0]);
  });
});
