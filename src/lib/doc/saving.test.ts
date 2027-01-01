/**
 * Which tab says "Saving…", and when (./saving): from a moment after its
 * save has begun until it has ended, however it ends, and not while the
 * chemist is asked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAVING_SAID_AFTER_MS, SAVING_SAID_FOR_MS, savingSaid, savingTab, watchSaving } from "./saving";

/** Something waited for, ended from outside. */
function gate<T>() {
  let open!: (v: T) => void;
  let fail!: (e: Error) => void;
  const passed = new Promise<T>((o, f) => ((open = o), (fail = f)));
  return { passed, open, fail };
}
/** `ms` on by the clock, what waits on it done. */
const on = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("a tab saying that it is being saved", () => {
  let changes = 0;
  let stop = () => {};
  beforeEach(() => {
    vi.useFakeTimers();
    changes = 0;
    stop = watchSaving(() => void changes++);
  });
  afterEach(async () => {
    await on(10_000);
    expect(["a", "b"].map(savingSaid)).toEqual([false, false]);
    stop();
    vi.useRealTimers();
  });

  it("says nothing of a save that takes a moment", async () => {
    const g = gate<string>();
    const saved = savingTab("a", () => g.passed);
    await on(SAVING_SAID_AFTER_MS - 1);
    expect(savingSaid("a")).toBe(false);
    g.open("saved");
    expect(await saved).toBe("saved");
    await on(10_000);
    expect(changes).toBe(0);
  });

  it("says it of one that takes longer, from a moment after it began until it has ended", async () => {
    const g = gate<string>();
    const saved = savingTab("a", () => g.passed);
    await on(SAVING_SAID_AFTER_MS);
    expect(savingSaid("a")).toBe(true);
    await on(200_000);
    expect(savingSaid("a")).toBe(true);
    g.open("saved");
    expect(await saved).toBe("saved");
    await on(0);
    expect(savingSaid("a")).toBe(false);
    expect(changes).toBe(2);
  });

  it("is said for long enough to be read, where the save ends as soon as it is said", async () => {
    const g = gate<void>();
    const saved = savingTab("a", () => g.passed);
    await on(SAVING_SAID_AFTER_MS + 10);
    g.open();
    await saved;
    await on(SAVING_SAID_FOR_MS - 11);
    expect(savingSaid("a")).toBe(true);
    await on(1);
    expect(savingSaid("a")).toBe(false);
  });

  it.each<[string, (g: ReturnType<typeof gate<boolean>>) => void]>([
    ["fails", (g) => g.fail(new Error("the disk is full"))],
    ["is refused or cancelled", (g) => g.open(false)],
  ])("is no longer said once the save %s", async (_, end) => {
    const g = gate<boolean>();
    const saved = savingTab("a", () => g.passed).then(
      (v) => v,
      (e: Error) => e.message,
    );
    await on(5_000);
    expect(savingSaid("a")).toBe(true);
    end(g);
    expect([false, "the disk is full"]).toContain(await saved);
    await on(0);
    expect(savingSaid("a")).toBe(false);
  });

  it("is not said while the chemist is asked, and again once the answer has the save go on", async () => {
    const [asked, written] = [gate<string>(), gate<void>()];
    const saved = savingTab("a", async (asking) => {
      const answer = await asking(asked.passed);
      await written.passed;
      return answer;
    });
    await on(60_000);
    expect(savingSaid("a")).toBe(false);
    asked.open("all");
    await on(SAVING_SAID_AFTER_MS);
    expect(savingSaid("a")).toBe(true);
    written.open();
    expect(await saved).toBe("all");
  });

  it("is said of each tab by itself, two being saved at once", async () => {
    const [a, b] = [gate<void>(), gate<void>()];
    const saves = [savingTab("a", () => a.passed), savingTab("b", () => b.passed)];
    await on(1_000);
    expect(["a", "b"].map(savingSaid)).toEqual([true, true]);
    a.open();
    await saves[0];
    await on(0);
    expect(["a", "b"].map(savingSaid)).toEqual([false, true]);
    b.open();
    await saves[1];
    await on(0);
    expect(["a", "b"].map(savingSaid)).toEqual([false, false]);
  });

  it("is said on without a break where the next save of the tab begins as one ends", async () => {
    const [first, next] = [gate<void>(), gate<void>()];
    const both = savingTab("a", () => first.passed).then(() => savingTab("a", () => next.passed));
    await on(1_000);
    first.open();
    await on(1_000);
    expect(savingSaid("a")).toBe(true);
    next.open();
    await both;
    await on(0);
    expect(savingSaid("a")).toBe(false);
    expect(changes).toBe(2);
  });

  it("marks nothing for a save of no tab", async () => {
    expect(await savingTab(undefined, async (asking) => asking(Promise.resolve(3)))).toBe(3);
    await on(1_000);
    expect(changes).toBe(0);
  });
});
