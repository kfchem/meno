import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { LAYING_SAID_AFTER_MS, layingLines, useLayingOut, useSinceAMoment, type Laying } from "./layingOut";

// What is being laid out, said on the page once it takes longer than a moment: how many structures are to come, a Clean-up, a drawing made
// flat, each with its Stop; and everything let go of as the page closes.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

const unmounts: (() => Promise<void>)[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(async () => {
  for (const u of unmounts.splice(0)) await u();
  vi.useRealTimers();
});

/** What `use` gives, as a component that runs it has it; `again` runs it with something else. */
async function running<P, T>(use: (p: P) => T, first: P) {
  const out: { now?: T } = {};
  function Probe({ p }: { p: P }) {
    out.now = use(p);
    return null;
  }
  const none = () => undefined;
  const canvas = { style: {}, width: 10, height: 10, addEventListener: none, removeEventListener: none } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  const gl = new Proxy({ render: none, getPixelRatio: () => 1, domElement: { style: {}, addEventListener: none, removeEventListener: none }, xr: { enabled: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } }, {
    get: (t, k) => (k in t ? (t as Record<string | symbol, unknown>)[k] : k === "then" ? undefined : none),
  });
  await act(async () => {
    await root.configure({ gl: gl as never, size: { width: 10, height: 10, top: 0, left: 0 }, frameloop: "never" });
    root.render(<Probe p={first} />);
  });
  const close = () => act(async () => void root.unmount());
  unmounts.push(close);
  return { now: () => out.now!, again: (p: P) => act(async () => void root.render(<Probe p={p} />)), close };
}
const gone = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

describe("what is being laid out", () => {
  it("is said once it has taken a moment, and no longer once it is done", async () => {
    const page = await running(() => useLayingOut(), null);
    const quick = page.now().begun({ what: "clean-up", stop: vi.fn() });
    await gone(LAYING_SAID_AFTER_MS - 10);
    expect(page.now().shown).toEqual([]);
    await act(async () => quick());
    await gone(1000);
    expect(page.now().shown).toEqual([]);
    const began = Date.now();
    const done = page.now().begun({ what: "clean-up", stop: vi.fn() });
    await gone(LAYING_SAID_AFTER_MS + 10);
    expect(layingLines(page.now().shown)).toMatchObject([{ what: "clean-up", said: "Cleaning up…", since: began }]);
    await act(async () => done());
    expect(page.now().shown).toEqual([]);
  });

  it("is no longer said once its Stop is pressed, whatever became of it - and what says it is done says nothing more", async () => {
    const page = await running(() => useLayingOut(), null);
    const stop = vi.fn();
    const done = page.now().begun({ what: "arriving", stop });
    const other = page.now().begun({ what: "arriving", stop: vi.fn(), elsewhere: () => true });
    await gone(LAYING_SAID_AFTER_MS + 10);
    // (its work never says that it has ended)
    await act(async () => layingLines(page.now().shown)[0].stop());
    expect(layingLines(page.now().shown)).toEqual([]);
    expect(page.now().shown).toHaveLength(1);
    await act(async () => (done(), other()));
    expect(page.now().shown).toEqual([]);
    expect(stop).toHaveBeenCalledTimes(1);
    await page.close();
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it("is let go of as the page closes, said or not yet - and not what was done before", async () => {
    const page = await running(() => useLayingOut(), null);
    const [early, late, before] = [vi.fn(), vi.fn(), vi.fn()];
    page.now().begun({ what: "arriving", stop: before })();
    page.now().begun({ what: "arriving", stop: early, elsewhere: () => true });
    await gone(LAYING_SAID_AFTER_MS + 10);
    page.now().begun({ what: "flat", stop: late });
    await page.close();
    expect([early, late, before].map((f) => f.mock.calls.length)).toEqual([1, 1, 0]);
  });

  it("has a line a kind: how many structures are to come, since the first of them, its Stop letting go of them all", () => {
    const one = (what: Laying["what"], since: number, elsewhere?: () => boolean) => ({ what, since, stop: vi.fn(), ...(elsewhere ? { elsewhere } : {}) });
    let inField = true;
    const [a, b, c, d] = [one("arriving", 20), one("flat", 5), one("arriving", 10), one("arriving", 1, () => inField)];
    expect(layingLines([a, b, c, d]).map((l) => [l.said, l.since])).toEqual([
      ["Laying out 2 structures…", 10],
      ["Drawing flat…", 5],
    ]);
    layingLines([a, b, c, d])[0].stop();
    expect([a, b, c, d].map((l) => l.stop.mock.calls.length)).toEqual([1, 0, 1, 0]);
    // (one that the field said, its Quick Add closed since: said here)
    inField = false;
    expect(layingLines([d]).map((l) => l.said)).toEqual(["Laying out the structure…"]);
  });

  it("is said under Quick Add's field since it began, after the same moment", async () => {
    const field = await running<boolean, number | null>((busy) => useSinceAMoment(busy), false);
    expect(field.now()).toBeNull();
    const began = Date.now();
    await field.again(true);
    await gone(LAYING_SAID_AFTER_MS - 10);
    expect(field.now()).toBeNull();
    await gone(20);
    expect(field.now()).toBe(began);
    await field.again(false);
    expect(field.now()).toBeNull();
  });
});
