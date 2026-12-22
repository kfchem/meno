import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { LookUpsGoingOn } from "./LookUpsGoingOn";
import { GOES_ON_MS, goesOnSaid } from "../lookUpUnderWay";
import type { LookUpUnderWay } from "../quickAddSmiles";

/** A look-up under way, and its end. */
function under(name = "aspirin", since = Date.now()) {
  let end!: () => void;
  let fail!: (e: Error) => void;
  const done = new Promise<void>((r, no) => ((end = r), (fail = no)));
  return { u: { name, services: ["Names Service"], since, stop: vi.fn(), done } satisfies LookUpUnderWay, end, fail };
}

describe("a look-up going on once its Quick Add has closed", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const page = () => {
    let all: readonly LookUpUnderWay[] = [];
    let set = 0;
    return { all: () => all.map((u) => u.name), sets: () => set, change: (f: (a: readonly LookUpUnderWay[]) => readonly LookUpUnderWay[]) => void ((all = f(all)), set++) };
  };

  it("is said on the page after a moment, till it ends - answered or failed", async () => {
    const p = page();
    const [a, b] = [under("aspirin"), under("caffeine")];
    goesOnSaid(a.u, p.change);
    goesOnSaid(b.u, p.change);
    await vi.advanceTimersByTimeAsync(GOES_ON_MS - 1);
    expect(p.all()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(p.all()).toEqual(["aspirin", "caffeine"]);
    a.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.all()).toEqual(["caffeine"]);
    b.fail(new Error("no"));
    await vi.advanceTimersByTimeAsync(0);
    expect(p.all()).toEqual([]);
  });

  it("answered within that moment, is never said", async () => {
    const p = page();
    const a = under();
    goesOnSaid(a.u, p.change);
    a.end();
    await vi.advanceTimersByTimeAsync(GOES_ON_MS * 4);
    expect(p.all()).toEqual([]);
    expect(p.sets()).toBe(1);
  });
});

describe("what the page says of them", () => {
  const html = (us: LookUpUnderWay[]) => renderToString(<LookUpsGoingOn goingOn={us} right={12} bottom={12} />).replace(/<!-- -->/g, "");
  it("the name, of whom, how long and Stop - a long name shortened, the words about it whole", () => {
    const said = html([under("aspirin", Date.now() - 7100).u]);
    expect(said.replace(/<[^>]+>/g, "")).toBe("Looking up \u201caspirin\u201d at Names Service\u20267 sStop");
    expect(said).toContain('<span class="truncate">aspirin</span>');
    expect(said).toContain('role="status"');
  });
  it("each in a pill of its own; none, and nothing is there", () => {
    expect(html([under("aspirin", 1).u, under("caffeine", 2).u]).match(/role="status"/g)).toHaveLength(2);
    expect(html([])).not.toContain("status");
  });
});
