import { afterEach, describe, expect, it, vi } from "vitest";
import { afterPaint, undoEndsMaking } from "./making3d";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("afterPaint", () => {
  it("lets a frame come before it resolves", async () => {
    vi.useFakeTimers();
    const frames: (() => void)[] = [];
    vi.stubGlobal("requestAnimationFrame", (f: () => void) => frames.push(f));
    let resolved = false;
    void afterPaint().then(() => (resolved = true));
    await vi.advanceTimersByTimeAsync(50);
    expect(resolved).toBe(false);
    frames[0]();
    await vi.advanceTimersByTimeAsync(1);
    expect(resolved).toBe(true);
  });

  it("goes through on a timer where no frame ever comes", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", () => 0);
    let resolved = false;
    void afterPaint().then(() => (resolved = true));
    await vi.advanceTimersByTimeAsync(200);
    expect(resolved).toBe(true);
  });
});

describe("undoEndsMaking", () => {
  it("ends the making on a step back and says the steps are not to be taken", () => {
    const end = vi.fn();
    expect(undoEndsMaking(-1, end)).toBe(true);
    expect(end).toHaveBeenCalledTimes(1);
  });
  it("leaves a step forward to the document", () => {
    const end = vi.fn();
    expect(undoEndsMaking(1, end)).toBe(false);
    expect(end).not.toHaveBeenCalled();
  });
  it("leaves a step back to the document where nothing is being made", () => {
    expect(undoEndsMaking(-1, null)).toBe(false);
  });
});
