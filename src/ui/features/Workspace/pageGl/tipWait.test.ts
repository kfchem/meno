import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TipWait } from "./tipWait";
import { TIP_WAIT_MS } from "../../../theme/motion";

describe("a tip's wait", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows nothing while the pointer crosses, and shows once it has rested for the wait", () => {
    let woke = 0;
    const w = new TipWait(TIP_WAIT_MS, () => woke++);
    w.follow("state:1");
    expect(w.shows("state:1")).toBe(false);
    vi.advanceTimersByTime(TIP_WAIT_MS - 1);
    expect(w.shows("state:1")).toBe(false);
    vi.advanceTimersByTime(1);
    expect(w.shows("state:1")).toBe(true);
    expect(woke).toBe(1);
  });

  it("shows nothing for a thing crossed before the wait is over, and starts afresh on another", () => {
    const w = new TipWait(TIP_WAIT_MS, () => {});
    w.follow("a");
    vi.advanceTimersByTime(TIP_WAIT_MS / 2);
    w.follow(null);
    vi.advanceTimersByTime(TIP_WAIT_MS);
    expect(w.shows("a")).toBe(false);
    w.follow("a");
    vi.advanceTimersByTime(TIP_WAIT_MS / 2);
    w.follow("b");
    vi.advanceTimersByTime(TIP_WAIT_MS / 2);
    expect(w.shows("b")).toBe(false);
    vi.advanceTimersByTime(TIP_WAIT_MS / 2);
    expect(w.shows("b")).toBe(true);
    expect(w.shows("a")).toBe(false);
    w.follow(null);
    expect(w.shows("b")).toBe(false);
  });

  it("waits 400 ms", () => expect(TIP_WAIT_MS).toBe(400));
});
