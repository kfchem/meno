import { container } from "../../../../test/fakeDom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAYING_SAID_AFTER_MS, layingLines, useLayingOut, type LayingLine } from "../layingOut";
import { CLEANING_SHOWN_AFTER_MS, useCleanUpUnderWay } from "./useCleanUpUnderWay";

let now: ReturnType<typeof useCleanUpUnderWay> & { lines: LayingLine[]; begun: ReturnType<typeof useLayingOut>["begun"] };
let root: Root;
/** What the page's corner says, as the page has it. */
function Page() {
  const { shown, begun } = useLayingOut();
  now = { ...useCleanUpUnderWay(begun), lines: layingLines(shown), begun };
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
    expect(now.lines).toEqual([]);
    await after(1);
    expect(now.lines).toMatchObject([{ said: "Cleaning up…", since: began }]);
    await act(async () => now.end());
    expect(now.lines).toEqual([]);
  });

  it("is said so whether a Clean-up or a drawing made flat, once, beside a structure to come, which is said sooner", async () => {
    await act(async () => void now.begin("flat"));
    await act(async () => void now.begun({ what: "arriving", stop: () => undefined }));
    await after(LAYING_SAID_AFTER_MS);
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…"]);
    await after(CLEANING_SHOWN_AFTER_MS - LAYING_SAID_AFTER_MS);
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…", "Drawing flat…"]);
    await act(async () => now.end());
    expect(now.lines.map((l) => l.said)).toEqual(["Laying out the structure…"]);
  });

  it("is never said where it ends within the second, nor a moment after", async () => {
    await act(async () => void now.begin());
    await after(CLEANING_SHOWN_AFTER_MS / 2);
    await act(async () => now.end());
    await after(CLEANING_SHOWN_AFTER_MS * 3);
    expect(now.lines).toEqual([]);
  });

  it("is stopped by *Stop*, that one and not the next", async () => {
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    expect(signal.aborted).toBe(false);
    await after(CLEANING_SHOWN_AFTER_MS);
    const [{ stop }] = now.lines;
    await act(async () => stop());
    expect(signal.aborted).toBe(true);
    await act(async () => now.end());
    await act(async () => void (signal = now.begin()));
    await act(async () => stop());
    expect(signal.aborted).toBe(false);
  });

  it("is let go of as the page closes", async () => {
    let signal!: AbortSignal;
    await act(async () => void (signal = now.begin()));
    await act(async () => root.unmount());
    expect(signal.aborted).toBe(true);
    root = createRoot(container() as unknown as Element);
  });
});
