import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAskedOnPage } from "../../network/askedOnPage";
import { GOES_ON_MS, goesOnSaid } from "./lookUpUnderWay";
import type { LookUpAsked } from "./chem/nameLookup";
import type { LookUpUnderWay } from "./quickAddSmiles";

const AT = (...names: string[]) => ({ where: `at ${names.join(" and ")}`, purposes: names.map((n) => `lookup:${n.toLowerCase()}@${n.toLowerCase()}.example.org`) });

/** A look-up under way, and its end. */
function under(name = "aspirin", asked: LookUpAsked = AT("Names")) {
  let end!: () => void;
  let fail!: (e: Error) => void;
  const done = new Promise<void>((r, no) => ((end = r), (fail = no)));
  return { u: { ...asked, name, since: Date.now(), stop: vi.fn(), done } satisfies LookUpUnderWay, end, fail };
}

/** What is said on the page now: the words, of each that goes on. */
const said = () =>
  useAskedOnPage
    .getState()
    .all.filter((a) => a.ended == null && !a.takenBack)
    .map((a) => a.said.before + a.said.name + a.said.after);

describe("a look-up going on once its Quick Add has closed", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAskedOnPage.setState({ all: [] });
  });
  afterEach(() => void vi.useRealTimers());

  it("is said on the page after a moment - the name, of whom - till it ends, answered or failed", async () => {
    const [a, b] = [under("aspirin"), under("caffeine", AT("Names", "More"))];
    goesOnSaid(a.u);
    goesOnSaid(b.u);
    await vi.advanceTimersByTimeAsync(GOES_ON_MS - 1);
    expect(said()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(said()).toEqual(["Looking up “aspirin” at Names…", "Looking up “caffeine” at Names and More…"]);
    expect(useAskedOnPage.getState().all[1].purposes).toEqual(["lookup:names@names.example.org", "lookup:more@more.example.org"]);
    a.end();
    await vi.advanceTimersByTimeAsync(0);
    expect(said()).toEqual(["Looking up “caffeine” at Names and More…"]);
    b.fail(new Error("no"));
    await vi.advanceTimersByTimeAsync(0);
    expect(said()).toEqual([]);
  });

  it("says a dictionary on this computer as what it is read in, going out for nothing", async () => {
    const a = under("aspirin", { where: "in Names dictionary", purposes: [] });
    goesOnSaid(a.u);
    await vi.advanceTimersByTimeAsync(GOES_ON_MS);
    expect(said()).toEqual(["Looking up “aspirin” in Names dictionary…"]);
    expect(useAskedOnPage.getState().all[0].purposes).toEqual([]);
  });

  it("answered within that moment, is never said", async () => {
    const a = under();
    goesOnSaid(a.u);
    a.end();
    await vi.advanceTimersByTimeAsync(GOES_ON_MS * 4);
    expect(useAskedOnPage.getState().all).toEqual([]);
  });

  it("stopped there, is let go of and taken back at once, before its plugin has let go", async () => {
    const [a, b] = [under("aspirin"), under("caffeine")];
    goesOnSaid(a.u);
    goesOnSaid(b.u);
    await vi.advanceTimersByTimeAsync(GOES_ON_MS);
    useAskedOnPage.getState().all[0].stop();
    expect(a.u.stop).toHaveBeenCalledTimes(1);
    expect(b.u.stop).not.toHaveBeenCalled();
    expect(useAskedOnPage.getState().all.map((x) => x.takenBack)).toEqual([true, undefined]);
  });
});
