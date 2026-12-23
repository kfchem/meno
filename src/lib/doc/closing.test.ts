import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WindowClosing } from "../update";
import { allWritten, beingWritten, namesBeingWritten, tabsBeingWritten, type Asking } from "./beingWritten";
import { closingOf, stillSaved, unsavedElsewhere, waitSaid, WAIT_SHOWN_AFTER_MS, writingSaid, type ClosingWindow } from "./closing";
import { oneAtATime } from "./saveTurns";

/** A promise, answered when told. */
function later<T>() {
  let done!: (v: T) => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<T>((y, n) => ([done, fail] = [y, n]));
  return { promise, done, fail };
}

/** A save of tab `tab` to `path`, under way till told how it ends: saved, `changed` since it began or not; or not. */
function saveOf(path: string, tab?: string) {
  const end = later<boolean>();
  let ask!: Asking;
  const over = beingWritten(path, (asking) => ((ask = asking), end.promise), tab).then(
    () => {},
    () => {},
  );
  return { over, ended: async (ok = true) => (end.done(ok), await over), failed: async () => (end.fail(new Error("the disk is full")), await over), asks: <T,>(a: Promise<T>) => ask(a) };
}

/** A window with tabs whose changes are not saved, all that was done to it written down - and, of each time it asked, which tabs its question was about: those whose jobs it says are stopped (App `unsavedOf`). */
function windowWith(...unsaved: string[]) {
  const did: string[] = [];
  const askedAbout: string[][] = [];
  const again = new Set<string>();
  const w: ClosingWindow = {
    unsaved: () => [...unsaved],
    show: (what) => {
      did.push(`shows ${what ?? "nothing"}`);
      if (what === "ask") askedAbout.push(unsavedElsewhere(unsaved));
    },
    changedSince: (id) => again.has(id),
    save: async (id) => {
      did.push(`saves ${id}`);
      unsaved.splice(unsaved.indexOf(id), 1);
      return true;
    },
    stopJobs: async (ids) => void did.push(`stops the jobs of ${ids.join(", ") || "none"}`),
    kept: (why) => void did.push(why.how === "asks" ? "kept: asks" : `kept: ${why.name} of ${why.tab}`),
    giveUp: async () => void did.push("gives up"),
    left: (how: WindowClosing) => void did.push(`left: ${how}`),
  };
  return { w, closing: closingOf(w), did, unsaved, askedAbout, again };
}

const settle = () => vi.advanceTimersByTimeAsync(5);
const aWhile = () => vi.advanceTimersByTimeAsync(WAIT_SHOWN_AFTER_MS + 5);

describe("closing Meno's window", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    expect(namesBeingWritten()).toEqual([]);
    vi.useRealTimers();
  });

  it("ends at once with nothing unsaved and nothing being written, and asks where a tab has changes, as ever", async () => {
    const none = windowWith();
    none.closing.asked();
    await settle();
    expect(none.did).toEqual(["shows nothing", "left: none"]);
    const some = windowWith("a");
    some.closing.asked();
    await settle();
    expect(some.did).toEqual(["shows ask"]);
    some.closing.cancel();
    expect(some.did.slice(1)).toEqual(["shows nothing", "left: cancelled"]);
  });

  it("waits for a save under way, says so, and closes by itself once it is written", async () => {
    // (the tab being saved holds changes till then: none that the save does not have)
    const { closing, did, unsaved } = windowWith("a");
    const save = saveOf("C:/w/Large.meno", "a");
    closing.asked();
    await settle();
    expect(did).toEqual([]);
    await aWhile();
    expect(did).toEqual(["shows wait"]);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(did).toEqual(["shows wait"]);
    unsaved.pop();
    await save.ended();
    await settle();
    expect(did).toEqual(["shows wait", "shows nothing", "left: none"]);
  });

  it("shows nothing of a save that ends in a moment, and closes", async () => {
    const { closing, did } = windowWith();
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    await settle();
    await save.ended();
    await aWhile();
    expect(did).toEqual(["shows nothing", "left: none"]);
  });

  it("asks about what was changed since the save waited for began", async () => {
    const { closing, did } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    await aWhile();
    await save.ended();
    await settle();
    expect(did).toEqual(["shows wait", "shows ask"]);
  });

  it("asks at once about another tab's changes, and waits for the save under way whichever the answer", async () => {
    for (const answer of ["discard", "save"] as const) {
      const { closing, did, unsaved } = windowWith("a", "b");
      const save = saveOf("C:/w/a.meno", "a");
      closing.asked();
      expect(did).toEqual(["shows ask"]);
      expect(unsavedElsewhere(unsaved)).toEqual(["b"]);
      void closing[answer]();
      await aWhile();
      expect(did.slice(1)).toEqual(answer === "save" ? ["shows nothing", "saves b", "shows wait"] : ["shows nothing", "shows wait"]);
      unsaved.splice(unsaved.indexOf("a"), 1);
      await save.ended();
      await settle();
      expect(did.slice(answer === "save" ? 4 : 3)).toEqual(answer === "save" ? ["shows nothing", "left: saved"] : ["stops the jobs of b", "shows nothing", "left: discarded"]);
    }
  });

  it("asks about what was changed since the save waited for began, whatever was answered about another tab, no job stopped till then", async () => {
    for (const answer of ["discard", "save"] as const) {
      const { closing, did, unsaved, askedAbout } = windowWith("a", "b");
      const save = saveOf("C:/w/a.meno", "a");
      closing.asked();
      void closing[answer]();
      await aWhile();
      await save.ended();
      await settle();
      expect(did[did.length - 1], answer).toBe("shows ask");
      expect(did.join(), answer).not.toMatch(/stops|left/);
      // (the first question of b alone, the next of a too, which b's changes let go do not answer for)
      expect(askedAbout, answer).toEqual([["b"], answer === "save" ? ["a"] : ["a", "b"]]);
      await closing.discard();
      expect(did.slice(-3), answer).toEqual([`stops the jobs of ${unsaved.join(", ")}`, "shows nothing", "left: discarded"]);
      expect(askedAbout).toHaveLength(2);
    }
  });

  it("asks about a tab changed for the first time while a file was waited for, its job not stopped unasked", async () => {
    const { closing, did, unsaved, askedAbout } = windowWith("b");
    const save = saveOf("C:/w/figure.png");
    closing.asked();
    void closing.discard();
    await aWhile();
    unsaved.push("c");
    await save.ended();
    await settle();
    expect(did[did.length - 1]).toBe("shows ask");
    expect(askedAbout).toEqual([["b"], ["b", "c"]]);
  });

  it("never asks twice about a tab it has just saved where only a job's result came since, but does where it was changed since", async () => {
    for (const changed of [false, true]) {
      const { w, closing, did, again } = windowWith("a", "b");
      // (saved, and changed while the other was being saved - the first time)
      let edits = changed ? 1 : 0;
      w.save = async (id) => {
        again.delete(id);
        if (id === "b" && edits-- > 0) again.add("a");
        return true;
      };
      closing.asked();
      await closing.save();
      expect(did, `${changed}`).toEqual(["shows ask", "shows nothing", ...(changed ? ["shows ask"] : ["shows nothing", "left: saved"])]);
      if (changed) await closing.save();
      expect(did[did.length - 1]).toBe("left: saved");
    }
  });

  it("stays, and says so, where the file waited for is not written", async () => {
    for (const how of ["failed", "ended"] as const) {
      const { closing, did } = windowWith("a");
      const save = saveOf("C:/w/a.meno", "a");
      closing.asked();
      await aWhile();
      await (how === "failed" ? save.failed() : save.ended(false));
      await aWhile();
      expect(did).toEqual(["shows wait", "shows nothing", "left: unsaved", "kept: a.meno of a"]);
    }
  });

  it("names the tab whose save it was, though the file's own writing, inside that save, is what failed first; an export has none", async () => {
    for (const tab of ["a", undefined]) {
      const { closing, did } = windowWith("a");
      let fails: (why: Error) => void = () => undefined;
      const end = new Promise<void>((_, no) => (fails = no));
      const inside = () => beingWritten("C:/w/a.meno", () => end);
      const save = (tab ? beingWritten("C:/w/a.meno", inside, tab) : inside()).catch(() => undefined);
      closing.asked();
      if (!tab) void closing.discard();
      await aWhile();
      fails(new Error("made up: the disk is full"));
      await save;
      await aWhile();
      expect(did[did.length - 1]).toBe(`kept: a.meno of ${tab}`);
    }
  });

  it("stays where a save asked for as it closes is not made", async () => {
    const { w, closing, did } = windowWith("a", "b");
    w.save = async (id) => (did.push(`saves ${id}`), false);
    await closing.save();
    expect(did).toEqual(["shows nothing", "saves a", "left: unsaved"]);
  });

  it("makes way for what the save asks, and does not wait for one that is asking already", async () => {
    const { closing, did } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    await aWhile();
    const answer = later<string>();
    const asked = save.asks(answer.promise);
    await settle();
    expect(did).toEqual(["shows wait", "shows nothing", "left: unsaved", "kept: asks"]);
    // (asked again to close, the save's question still open: the tab's changes are in no save yet)
    closing.asked();
    expect(did[did.length - 1]).toBe("shows ask");
    closing.cancel();
    answer.done("all");
    expect(await asked).toBe("all");
    expect(namesBeingWritten()).toEqual(["a.meno"]);
    await save.ended();
  });

  it("goes nowhere once called off, however the save ends, and closes when asked again", async () => {
    const { closing, did, unsaved } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    await aWhile();
    closing.cancel();
    unsaved.pop();
    await save.ended();
    await aWhile();
    expect(did).toEqual(["shows wait", "shows nothing", "left: cancelled"]);
    closing.asked();
    await settle();
    expect(did[did.length - 1]).toBe("left: none");
  });

  it("goes nowhere once called off while the jobs are being stopped, or a tab is being saved", async () => {
    for (const [way, step] of [
      ["discard", "stopJobs"],
      ["atOnce", "stopJobs"],
      ["save", "save"],
    ] as const) {
      for (const ok of [true, false]) {
        const { w, did } = windowWith("a");
        const held = later<boolean>();
        w[step] = () => held.promise as Promise<never>;
        const closing = closingOf(w);
        closing.asked();
        void closing[way]();
        await settle();
        closing.cancel();
        const till = did.length;
        expect(did[till - 1]).toBe("left: cancelled");
        held.done(ok);
        await aWhile();
        expect(did.slice(till), `${way} ${ok}`).toEqual([]);
      }
    }
  });

  it("closes once, asked twice while it waits", async () => {
    const { closing, did } = windowWith();
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    closing.asked();
    await aWhile();
    await save.ended();
    await aWhile();
    expect(did).toEqual(["shows wait", "shows nothing", "left: none"]);
  });

  it("left at once, gives the save up first, stops the jobs no file has, and goes", async () => {
    const { closing, did } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a");
    closing.asked();
    await aWhile();
    await closing.atOnce();
    expect(did).toEqual(["shows wait", "gives up", "stops the jobs of a", "shows nothing", "left: discarded"]);
    // (and the save failing as Meno goes says nothing more)
    await save.failed();
    await aWhile();
    expect(did).toHaveLength(5);
  });

  it("waits for every file, a tab's next save in its turn and an exported one too", async () => {
    const { closing, did } = windowWith();
    const turns = oneAtATime();
    const [first, second] = [later<boolean>(), later<boolean>()];
    void turns("save", () => beingWritten("C:/w/a.meno", () => first.promise, "a"));
    await settle();
    void turns("save", () => beingWritten("C:/w/a.meno", () => second.promise, "a"));
    const picture = saveOf("C:\\w\\figure.png");
    expect(namesBeingWritten()).toEqual(["a.meno", "figure.png"]);
    expect([...tabsBeingWritten()]).toEqual(["a"]);
    closing.asked();
    await aWhile();
    await picture.ended();
    first.done(true);
    await aWhile();
    expect(did).toEqual(["shows wait"]);
    second.done(true);
    await settle();
    expect(did).toEqual(["shows wait", "shows nothing", "left: none"]);
  });

  it("tells of one lost at once, another still being written: the window stays then, not once the other is done", async () => {
    const { closing, did } = windowWith();
    const [a, b] = [saveOf("/w/route.meno", "a"), saveOf("/w/large.meno", "b")];
    closing.asked();
    await settle();
    await a.failed();
    await settle();
    expect(did[did.length - 1]).toBe("kept: route.meno of a");
    expect(namesBeingWritten()).toEqual(["large.meno"]);
    await b.ended();
  });

  it("knows a file by its name once, and as not being written while its save asks", async () => {
    const answer = later<string>();
    const inner = later<boolean>();
    // (a tab's save and, within it, its file's own writing)
    const over = beingWritten("/w/route.meno", async (asking) => (await asking(answer.promise)) === "all" && beingWritten("/w/route.meno", () => inner.promise), "a");
    expect([namesBeingWritten(), [...tabsBeingWritten()]]).toEqual([[], []]);
    answer.done("all");
    await settle();
    expect([namesBeingWritten(), [...tabsBeingWritten()]]).toEqual([["route.meno"], ["a"]]);
    inner.done(true);
    expect(await over).toBe(true);
    expect([...tabsBeingWritten()]).toEqual([]);
  });

  it("tells of one lost before it was asked about nothing", async () => {
    await saveOf("C:/w/a.meno", "a").failed();
    expect(await Promise.race([allWritten(), vi.advanceTimersByTimeAsync(5)])).toEqual({ how: "written" });
  });

  it("says in plain words what is waited for, and what leaving at once loses", () => {
    expect(writingSaid(["Large.meno"])).toBe("Large.meno is");
    expect(writingSaid(["a.meno", "b.meno"])).toBe("2 files are");
    expect(stillSaved(["Large.meno"])).toBe("Large.meno is still being saved: Meno closes once it is.");
    expect(stillSaved(["a", "b"])).toBe("2 files are still being saved: Meno closes once they are.");
    expect(waitSaid(["Large.meno"], true, 0)).toBe("Meno closes by itself as soon as it is saved. Leave at once, and it is not saved: the file stays as it was, and the changes since are lost.");
    expect(waitSaid(["figure.png"], false, 0)).toBe("Meno closes by itself as soon as it is saved. Leave at once, and it is not saved: the file stays as it was.");
    expect(waitSaid(["a", "b"], true, 2)).toBe("Meno closes by itself as soon as they are saved. Leave at once, and they are not saved: the files stay as they were, and the changes since are lost. The 2 jobs running are stopped.");
    expect(waitSaid(["a"], true, 1)).toMatch(/lost\. The job running is stopped\.$/);
  });
});
