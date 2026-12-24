import { container } from "../../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CLEANING_SHOWN_AFTER_MS, useCleanUpUnderWay } from "./useCleanUpUnderWay";

let now: ReturnType<typeof useCleanUpUnderWay>;
let root: Root;
function Page() {
  now = useCleanUpUnderWay();
  return null;
}
beforeEach(async () => {
  vi.useFakeTimers();
  root = createRoot(container() as unknown as Element);
  await act(async () => root.render(<Page />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
});
const after = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe("a Clean-up under way", () => {
  it("is said once it has gone on for a second, since when it began, until it ends", async () => {
    const began = Date.now();
    await act(async () => void now.begin());
    await after(CLEANING_SHOWN_AFTER_MS - 1);
    expect(now.shown).toBeNull();
    await after(1);
    expect(now.shown).toBe(began);
    await act(async () => now.end());
    expect(now.shown).toBeNull();
  });

  it("is never said where it ends within the second, nor a moment after", async () => {
    await act(async () => void now.begin());
    await after(CLEANING_SHOWN_AFTER_MS / 2);
    await act(async () => now.end());
    await after(CLEANING_SHOWN_AFTER_MS * 3);
    expect(now.shown).toBeNull();
  });

  it("is stopped by *Stop*, that one and not the next", async () => {
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    expect(signal.aborted).toBe(false);
    await act(async () => now.stop());
    expect(signal.aborted).toBe(true);
    await act(async () => now.end());
    await act(async () => now.stop());
    await act(async () => void (signal = now.begin()));
    expect(signal.aborted).toBe(false);
  });
});
