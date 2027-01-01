import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WindowClosing } from "../update";
import { allWritten, beingWritten, namesBeingWritten, saveUnderWay, tabsBeingWritten, tabWrites, watchWriting, type Asking } from "./beingWritten";
import { closingOf, closingSaid, stillSaved, tabClosingSaid, unwrittenSaid, waitSaid, WAIT_SHOWN_AFTER_MS, writingSaid, type About, type ClosingWindow, type Goes } from "./closing";
import { writingTo } from "./savers";
import { oneAtATime } from "./saveTurns";

/** A promise, answered when told. */
function later<T>() {
  let done!: (v: T) => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<T>((y, n) => ([done, fail] = [y, n]));
  return { promise, done, fail };
}

/** A save of tab `tab` to `path`, writing `state` of it, under way till told how it ends: saved; not, as what it asked was answered so; or failed. */
function saveOf(path: string, tab?: string, state?: object) {
  const end = later<boolean>();
  let ask!: Asking;
  const over = beingWritten(path, (asking) => ((ask = asking), end.promise), tab).then(
    () => {},
    () => {},
  );
  if (state) tabWrites(tab, state);
  return { over, ended: async (ok = true) => (end.done(ok), await over), failed: async () => (end.fail(new Error("the disk is full")), await over), asks: <T,>(a: Promise<T>) => ask(a) };
}

/**
 * A window with tabs whose changes are not saved, all that was done to it written down - and which tabs each of its questions was
 * about. `change` changes a tab; `jobWentOn` is one whose change since its file is only how that file's jobs went on.
 */
function windowWith(...unsaved: string[]) {
  const did: string[] = [];
  const askedAbout: string[][] = [];
  const anews: number[] = [];
  const states = new Map<string, object>();
  const jobWentOn = new Set<string>();
  /** Tabs whose change, since they were let go of, is only that their jobs were stopped. */
  const jobStopped = new Set<string>();
  const stateOf = (id: string) => states.get(id) ?? states.set(id, {}).get(id)!;
  const change = (id: string) => {
    states.set(id, {});
    if (!unsaved.includes(id)) unsaved.push(id);
  };
  const w: ClosingWindow = {
    goes: () =>
      unsaved.flatMap((id): Goes[] => {
        const save = saveUnderWay(id);
        if (save && (!save.writes || save.writes.state === stateOf(id))) return [];
        return [{ id, state: stateOf(id), jobs: [], since: save, had: jobWentOn.has(id) }];
      }),
    nothingNew: (then, now) => then.state === now.state,
    onlyStopped: (_then, now) => jobStopped.has(now.id),
    unsaved: () => [...unsaved],
    watch: watchWriting,
    show: (what, anew) => {
      did.push(`shows ${what ?? "nothing"}`);
      if (anew) anews.push(did.length);
      if (what === "ask") askedAbout.push(closing.about().tabs.map((g) => g.id));
    },
    save: async (id) => {
      did.push(`saves ${id}`);
      unsaved.splice(unsaved.indexOf(id), 1);
      return true;
    },
    stopJobs: async (ids) => void did.push(`stops the jobs of ${ids.join(", ") || "none"}`),
    kept: (why) => void did.push(why.how === "asks" ? `kept: ${why.tab} asks` : `kept: ${why.name} of ${why.tab}`),
    giveUp: async (yes) => void did.push(yes ? "gives up" : "gives nothing up"),
    left: (how: WindowClosing) => void did.push(`left: ${how}`),
  };
  const closing = closingOf(w);
  /** Whether what is shown now came anew, as a question of its own. */
  const anew = () => anews.includes(did.length);
  return { w, closing, did, unsaved, askedAbout, anew, jobWentOn, jobStopped, stateOf, change };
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
      const { closing, did, unsaved, askedAbout } = windowWith("a", "b");
      const save = saveOf("C:/w/a.meno", "a");
      closing.asked();
      expect(did).toEqual(["shows ask"]);
      expect(askedAbout).toEqual([["b"]]);
      void closing[answer]();
      await aWhile();
      expect(did.slice(1)).toEqual(answer === "save" ? ["shows nothing", "saves b", "shows wait"] : ["shows nothing", "shows wait"]);
      unsaved.splice(unsaved.indexOf("a"), 1);
      await save.ended();
      await settle();
      expect(did.slice(answer === "save" ? 4 : 3)).toEqual(answer === "save" ? ["shows nothing", "left: saved"] : ["stops the jobs of b", "shows nothing", "left: discarded"]);
    }
  });

  it("names at once what was changed since the save under way began too, and does not ask about it again", async () => {
    for (const others of [[], ["b"]]) {
      for (const answer of ["discard", "save"] as const) {
        const { closing, did, unsaved, askedAbout, stateOf, change } = windowWith("a", ...others);
        const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
        change("a");
        closing.asked();
        expect(did).toEqual(["shows ask"]);
        expect(askedAbout).toEqual([["a", ...others]]);
        expect(closing.about().tabs[0].since?.name).toBe("a.meno");
        void closing[answer]();
        await aWhile();
        // (none of its jobs stopped while it is written)
        expect(did[did.length - 1]).toBe("shows wait");
        expect(did.join()).not.toMatch(/stops|left/);
        await save.ended();
        await settle();
        expect(askedAbout).toHaveLength(1);
        expect(did.slice(-3)).toEqual([answer === "discard" ? `stops the jobs of ${unsaved.join(", ")}` : "shows wait", "shows nothing", `left: ${answer === "discard" ? "discarded" : "saved"}`]);
        if (answer === "save") expect(did.filter((d) => d.startsWith("saves"))).toEqual(["a", ...others].map((id) => `saves ${id}`));
      }
    }
  });

  it("asks once more, of that alone, about what was changed after the answer, no job of it stopped till then", async () => {
    // (the tab being saved; the one let go of, or saved; one that had no changes)
    for (const which of ["a", "b", "c"]) {
      for (const answer of ["discard", "save"] as const) {
        const { closing, did, askedAbout, stateOf, change } = windowWith("a", "b");
        const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
        const unsaid = `${which} ${answer}`;
        closing.asked();
        void closing[answer]();
        await aWhile();
        change(which);
        await save.ended();
        // (what of `a` the save had is unsaved no longer, but as the window says it is: changed since)
        await settle();
        expect(did[did.length - 1], unsaid).toBe("shows ask");
        expect(did.join(), unsaid).not.toMatch(/stops|left/);
        expect(askedAbout[0], unsaid).toEqual(["b"]);
        expect(askedAbout[1], unsaid).toContain(which);
        expect(closing.about().again, unsaid).toBe(true);
        await closing.discard();
        expect(did[did.length - 1], unsaid).toBe("left: discarded");
        expect(askedAbout, unsaid).toHaveLength(2);
      }
    }
  });

  it("takes an answer for what the question showed, whatever came since it was drawn", async () => {
    const { closing, did, askedAbout, change } = windowWith("a", "b");
    closing.asked();
    const shown = closing.about();
    change("b");
    await closing.discard(shown);
    expect(did).toEqual(["shows ask", "shows nothing", "shows ask"]);
    expect(askedAbout).toEqual([["a", "b"], ["b"]]);
    // (saved, that one: the other stays let go)
    await closing.save();
    expect(did.slice(3)).toEqual(["shows nothing", "saves b", "stops the jobs of a", "shows nothing", "left: saved"]);
  });

  it("neither asks about, nor stops, the jobs a file names where only they went on since - but names them where nothing is being written, as ever", async () => {
    const { closing, did, jobWentOn, stateOf, change } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
    change("a");
    jobWentOn.add("a");
    closing.asked();
    await aWhile();
    expect(did).toEqual(["shows wait"]);
    await save.ended();
    await settle();
    expect(did).toEqual(["shows wait", "shows nothing", "left: none"]);
    closing.asked();
    expect(did[did.length - 1]).toBe("shows ask");
    await closing.discard();
    expect(did.slice(-3)).toEqual(["stops the jobs of a", "shows nothing", "left: discarded"]);
  });

  it("asks nothing more about a tab it has saved whose jobs alone went on while the next was being saved", async () => {
    const { w, closing, did, askedAbout, jobWentOn, change } = windowWith("a", "b");
    const saves = w.save;
    w.save = async (id) => {
      if (id === "b") {
        change("a");
        jobWentOn.add("a");
      }
      return saves(id);
    };
    closing.asked();
    await closing.save();
    expect(askedAbout).toEqual([["a", "b"]]);
    expect(did.slice(-4)).toEqual(["saves a", "saves b", "shows nothing", "left: saved"]);
  });

  it("stops no job of a tab let go of that was saved after all: its file names them", async () => {
    const { closing, did, jobWentOn, change } = windowWith("b");
    const save = saveOf("C:/w/figure.png");
    closing.asked();
    void closing.discard();
    await aWhile();
    change("b");
    jobWentOn.add("b");
    await save.ended();
    await settle();
    expect(did.slice(-3)).toEqual(["stops the jobs of none", "shows nothing", "left: discarded"]);
  });

  it("stops no job of a tab let go of, changed, and saved when that was asked about: its file names them", async () => {
    const { w, closing, did, jobWentOn, change } = windowWith("a");
    jobWentOn.add("a");
    closing.asked();
    const save = saveOf("C:/w/figure.png");
    void closing.discard();
    await aWhile();
    change("a");
    jobWentOn.delete("a");
    await save.ended();
    await settle();
    expect(did[did.length - 1]).toBe("shows ask");
    const saves = w.save;
    w.save = async (id) => {
      const done = await saves(id);
      change("a");
      jobWentOn.add("a");
      return done;
    };
    await closing.save();
    expect(did.slice(-3)).toEqual(["saves a", "shows nothing", "left: saved"]);
  });

  it("asks once more about what is changed while the jobs of the rest are being stopped", async () => {
    const { w, closing, did, askedAbout, anew, jobStopped, change } = windowWith("a");
    w.stopJobs = async (ids) => {
      jobStopped.add("a");
      did.push(`stops the jobs of ${ids.join()}`);
      // (the tab's own steps say that they were stopped; another tab is changed)
      change("a");
      change("b");
    };
    closing.asked();
    await closing.discard();
    expect(did).toEqual(["shows ask", "shows nothing", "stops the jobs of a", "shows ask"]);
    expect(anew()).toBe(true);
    expect(askedAbout[1]).toEqual(["b"]);
  });

  it("asks once more about a tab let go of that is changed while its own jobs are being stopped, and closes on the next answer", async () => {
    const { w, closing, did, askedAbout, anew, change } = windowWith("a");
    const stop = w.stopJobs;
    w.stopJobs = async (ids) => (change("a"), await stop(ids));
    closing.asked();
    await closing.discard();
    expect(did).toEqual(["shows ask", "shows nothing", "stops the jobs of a", "shows ask"]);
    expect([anew(), askedAbout]).toEqual([true, [["a"], ["a"]]]);
    w.stopJobs = stop;
    await closing.discard();
    expect(did.slice(4)).toEqual(["shows nothing", "stops the jobs of a", "shows nothing", "left: discarded"]);
  });

  it("waits for a file begun to be written while the jobs are being stopped, asking nothing more", async () => {
    const { w, closing, did, jobStopped, change } = windowWith("a");
    let exported!: ReturnType<typeof saveOf>;
    const stop = w.stopJobs;
    w.stopJobs = async (ids) => {
      exported ??= saveOf("C:/w/scheme.svg");
      jobStopped.add("a");
      change("a");
      await stop(ids);
    };
    closing.asked();
    void closing.discard();
    await aWhile();
    expect(did).toEqual(["shows ask", "shows nothing", "stops the jobs of a", "shows wait"]);
    await exported.ended();
    await settle();
    expect(did.filter((d) => d === "shows ask").length).toBe(1);
    expect(did[did.length - 1]).toBe("left: discarded");
  });

  it("never asks twice about a tab it has just saved, but where it was changed since", async () => {
    for (const changed of [false, true]) {
      const { w, closing, did, askedAbout, change } = windowWith("a", "b");
      const saves = w.save;
      let edits = changed ? 1 : 0;
      w.save = async (id) => {
        const done = await saves(id);
        if (id === "b" && edits-- > 0) change("a");
        return done;
      };
      closing.asked();
      await closing.save();
      expect(did.slice(-1), `${changed}`).toEqual([changed ? "shows ask" : "left: saved"]);
      if (changed) {
        expect(askedAbout).toEqual([["a", "b"], ["a"]]);
        await closing.save();
      }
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
    expect(did).toEqual(["shows wait", "shows nothing", "left: unsaved", "kept: a asks"]);
    // (asked again to close, the save's question still open: the tab's changes are in no save yet)
    closing.asked();
    expect(did[did.length - 1]).toBe("shows ask");
    closing.cancel();
    answer.done("all");
    expect(await asked).toBe("all");
    expect(namesBeingWritten()).toEqual(["a.meno"]);
    await save.ended();
  });

  it("is not held by what the save of a tab let go of asks, nor by how that is answered: it waits for the rest, and closes", async () => {
    for (const answered of [false, true]) {
      const { closing, did } = windowWith("a");
      const [asking, other] = [saveOf("C:/w/a.meno", "a"), saveOf("C:/w/b.meno", "b")];
      const answer = later<string>();
      const asked = asking.asks(answer.promise);
      closing.asked();
      expect(did).toEqual(["shows ask"]);
      void closing.discard();
      await aWhile();
      expect(did[did.length - 1]).toBe("shows wait");
      const cancelled = async () => (answer.done("cancel"), await asked, await asking.ended(false));
      if (answered) await cancelled();
      await other.ended();
      await settle();
      expect(did.slice(-3)).toEqual(["stops the jobs of a", "shows nothing", "left: discarded"]);
      if (!answered) await cancelled();
    }
  });

  it("keeps the window where a save comes to ask something, only what was changed since it began let go of - before the answer or after it - and not once the whole tab is", async () => {
    for (const asks of ["before", "after"]) {
      const { closing, did, askedAbout, stateOf, change } = windowWith("a");
      const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
      change("a");
      closing.asked();
      const drawn = closing.about();
      const answer = later<string>();
      let asked: Promise<string> | undefined;
      if (asks === "before") asked = save.asks(answer.promise);
      const at = did.length;
      void closing.discard(drawn);
      await aWhile();
      asked ??= save.asks(answer.promise);
      await settle();
      expect(did.slice(at), asks).toEqual(["shows nothing", ...(asks === "after" ? ["shows wait"] : []), "shows nothing", "left: unsaved", "kept: a asks"]);
      // (asked to close once more, its question unanswered: the whole tab is what is asked about, and let go of)
      closing.asked();
      expect([askedAbout[askedAbout.length - 1], closing.about().tabs[0].since]).toEqual([["a"], undefined]);
      await closing.discard();
      expect(did.slice(-3), asks).toEqual(["stops the jobs of a", "shows nothing", "left: discarded"]);
      answer.done("cancel");
      await asked;
      await save.ended(false);
    }
  });

  it("asks about the whole tab where its save failed before the answer about what was changed since came", async () => {
    const { closing, did, askedAbout, stateOf, change } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
    change("a");
    closing.asked();
    const drawn = closing.about();
    await save.failed();
    void closing.discard(drawn);
    await settle();
    expect([did[did.length - 1], askedAbout[askedAbout.length - 1]]).toEqual(["shows ask", ["a"]]);
    expect(did.join()).not.toMatch(/stops|left/);
    closing.cancel();
  });

  it("asks anew, naming it, where a file said to be still being saved comes not to be, or its save to ask something - not where it is written, nor once more of one named", async () => {
    const { closing, did, unsaved, anew, askedAbout, stateOf } = windowWith("b", "a");
    const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
    const other = saveOf("C:/w/figure.png");
    closing.asked();
    expect([askedAbout, closing.about().unwritten, anew()]).toEqual([[["b"]], [], false]);
    await other.ended();
    expect(did).toEqual(["shows ask"]);
    const answer = later<string>();
    const asked = save.asks(answer.promise);
    expect([did, askedAbout[1], closing.about().unwritten, anew()]).toEqual([["shows ask", "shows ask"], ["b", "a"], [{ name: "a.meno", asks: true }], true]);
    // (asked to close again as that stands: the same question)
    closing.asked();
    expect([did.length, closing.about().unwritten, anew()]).toEqual([3, [{ name: "a.meno", asks: true }], false]);
    answer.done("all");
    await asked;
    expect([did.length, closing.about().unwritten]).toEqual([3, []]);
    await save.failed();
    expect([did.length, askedAbout[3], closing.about().unwritten, anew()]).toEqual([4, ["b", "a"], [{ name: "a.meno", asks: false }], true]);
    // (saved again, written: named no more)
    const again = saveOf("C:/w/a.meno", "a", stateOf("a"));
    expect(closing.about().unwritten).toEqual([]);
    unsaved.pop();
    await again.ended();
    expect([did.length, closing.about().tabs.map((g) => g.id), closing.about().unwritten]).toEqual([4, ["b"], []]);
    closing.cancel();
    // (not asked any more: one that fails now is no question)
    await saveOf("C:/w/b.meno", "b").failed();
    expect(did.slice(4)).toEqual(["shows nothing", "left: cancelled"]);
  });

  it("names a save that fails once, though its file's own writing, to the file's one true path, fails first", async () => {
    const { closing, did } = windowWith("a", "b");
    const end = later<boolean>();
    const save = beingWritten(
      "C:/w/a.meno",
      async () => {
        const unclaim = writingTo("a", "C:/work/a.meno");
        try {
          return await beingWritten("C:/work/a.meno", () => end.promise);
        } finally {
          unclaim();
        }
      },
      "a",
    ).catch(() => undefined);
    closing.asked();
    end.fail(new Error("made up: the disk is full"));
    await save;
    expect([did, closing.about().unwritten]).toEqual([["shows ask", "shows ask"], [{ name: "a.meno", asks: false }]]);
    closing.cancel();
  });

  it("stays, and says so, where the save of a tab let go of fails: that was not asked about", async () => {
    const { closing, did, stateOf, change } = windowWith("a");
    const save = saveOf("C:/w/a.meno", "a", stateOf("a"));
    change("a");
    closing.asked();
    expect(did).toEqual(["shows ask"]);
    void closing.discard();
    await aWhile();
    await save.failed();
    await settle();
    expect(did.slice(-2)).toEqual(["left: unsaved", "kept: a.meno of a"]);
  });

  it("stays where a save whose question stood as its tab was let go of is answered to be made after all, and fails - and goes where it is called off", async () => {
    for (const answer of ["save", "cancel"]) {
      const { closing, did } = windowWith("a");
      const [answered, large] = [later<boolean>(), later<boolean>()];
      const save = beingWritten(
        "C:/w/a.meno",
        async (asking) => {
          if (!(await asking(answered.promise))) return false;
          throw new Error("made up: the disk is full");
        },
        "a",
      ).catch(() => undefined);
      const other = beingWritten("C:/w/Large.meno", () => large.promise);
      closing.asked();
      void closing.discard();
      await aWhile();
      expect(did[did.length - 1]).toBe("shows wait");
      answered.done(answer === "save");
      await save;
      await settle();
      large.done(true);
      await other;
      await settle();
      expect(did.slice(-2)).toEqual(answer === "save" ? ["left: unsaved", "kept: a.meno of a"] : ["shows nothing", "left: discarded"]);
    }
  });

  it("goes on to close where a file that was not written is written after all: saved again, or once more within its save", async () => {
    for (const how of ["again", "within"]) {
      const { closing, did } = windowWith();
      const [first, second] = [later<boolean>(), later<boolean>()];
      const write = (path: string, end: ReturnType<typeof later<boolean>>, tab?: string) => beingWritten(path, () => end.promise, tab);
      let over: Promise<unknown>;
      if (how === "again") {
        const turns = oneAtATime();
        const failed = turns("save", () => write("C:/w/a.meno", first, "a")).catch(() => undefined);
        await settle();
        over = Promise.all([failed, turns("save", () => write("C:/w/a.meno", second, "a"))]);
      } else {
        // (the save's own writing, to the file's one true path, not as it was asked for)
        const real = "C:/work/a.meno";
        over = beingWritten(
          "C:/w/a.meno",
          async () => {
            const unclaim = writingTo("a", real);
            await write(real, first).catch(() => undefined);
            await vi.advanceTimersByTimeAsync(50);
            await write(real, second);
            unclaim();
          },
          "a",
        );
      }
      closing.asked();
      await aWhile();
      first.fail(new Error("made up: the disk is full"));
      await aWhile();
      expect(did, how).toEqual(["shows wait"]);
      second.done(true);
      await over;
      await settle();
      expect(did, how).toEqual(["shows wait", "shows nothing", "left: none"]);
    }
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

  it("asks about a tab let go of again, where that was called off and Meno is asked to close anew", async () => {
    const { closing, did, askedAbout } = windowWith("a");
    const save = saveOf("C:/w/figure.png");
    closing.asked();
    void closing.discard();
    await aWhile();
    closing.cancel();
    closing.asked();
    expect([did[did.length - 1], askedAbout]).toEqual(["shows ask", [["a"], ["a"]]]);
    closing.cancel();
    await save.ended();
    expect(did[did.length - 1]).toBe("left: cancelled");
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
        const was = did.length;
        expect(did[was - 1]).toBe("left: cancelled");
        await settle();
        // (what was given up as Meno was to go at once, no longer)
        expect(did.slice(was), way).toEqual(way === "atOnce" ? ["gives nothing up"] : []);
        const till = did.length;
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

  it("takes back that what is being written is given up, where leaving at once is called off, and says so once", async () => {
    for (const way of ["asked", "cancel"] as const) {
      const { w, closing, did } = windowWith("a");
      const save = saveOf("C:/w/a.meno", "a");
      const stopped = later<void>();
      w.stopJobs = () => stopped.promise;
      closing.asked();
      await aWhile();
      void closing.atOnce();
      await settle();
      expect(did[did.length - 1]).toBe("gives up");
      closing[way]();
      closing.cancel();
      await settle();
      expect(did.filter((d) => d.startsWith("gives")), way).toEqual(["gives up", "gives nothing up"]);
      expect(new Set(did.filter((d) => d.startsWith("left"))), way).toEqual(new Set(["left: cancelled"]));
      const till = did.length;
      stopped.done();
      await save.ended();
      await aWhile();
      expect(did.slice(till), way).toEqual([]);
    }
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
    expect(waitSaid(["Large.meno"], true, 0)).toBe("Meno closes by itself as soon as it is saved. Leave at once, and the save is given up: unless it is just ending, the file stays as it was, and the changes since are lost.");
    expect(waitSaid(["figure.png"], false, 0)).toBe("Meno closes by itself as soon as it is saved. Leave at once, and the save is given up: unless it is just ending, the file stays as it was.");
    expect(waitSaid(["a", "b"], true, 2)).toBe("Meno closes by itself as soon as they are saved. Leave at once, and the saves are given up: unless they are just ending, the files stay as they were, and the changes since are lost. The 2 jobs running are stopped.");
    expect(waitSaid(["a"], true, 1)).toMatch(/lost\. The job running is stopped\.$/);
  });

  it("asks in plain words, everything that would go named", () => {
    const goes = (id: string, jobs = 0, since?: string): Goes => ({ id, state: {}, jobs: Array.from({ length: jobs }, (_, k) => `${id}${k}`), since: since === undefined ? undefined : { name: since, written: () => false }, had: false });
    const said = (tabs: Goes[], names: string[] = [], again = false, unwritten: About["unwritten"] = []) => closingSaid({ tabs, again, unwritten }, (id) => `${id}.meno`, names);
    // (nothing being written: as ever, one tab or more)
    expect(said([goes("a")])).toBe("Some tabs have changes that have not been saved. Closing the window throws them away.");
    expect(said([goes("a", 1)])).toBe("Some tabs have changes that have not been saved. Closing the window throws them away, and stops the job they are running - saved first, it goes on.");
    expect(said([goes("a", 1), goes("b", 1)])).toBe("Some tabs have changes that have not been saved. Closing the window throws them away, and stops the 2 jobs they are running - saved first, they go on.");
    expect(said([goes("b")], ["a.meno"])).toBe("Some tabs have changes that have not been saved. Closing the window throws them away. a.meno is still being saved: Meno closes once it is.");
    expect(said([goes("a", 1, "a.meno"), goes("b", 1)], ["a.meno"])).toBe(
      "Some tabs have changes that have not been saved, among them what was changed in a.meno since its save began. Closing the window throws them away, and stops the 2 jobs they are running - saved first, they go on. a.meno is still being saved: Meno closes once it is.",
    );
    expect(said([goes("a", 1, "a.meno")], ["a.meno"])).toBe(
      "What was changed in a.meno since its save began has not been saved. Closing the window throws it away, and stops the job it is running - saved first, it goes on. a.meno is still being saved: Meno closes once it is.",
    );
    expect(said([goes("a", 0, "a.meno"), goes("b", 0, "b.meno")], ["a.meno", "b.meno"])).toBe(
      "What was changed in 2 files since their saves began has not been saved. Closing the window throws it away. 2 files are still being saved: Meno closes once they are.",
    );
    expect(said([goes("a", 2)], [], true)).toBe("a.meno has changed since you were asked, and that has not been saved. Closing the window throws it away, and stops the 2 jobs it is running - saved first, they go on.");
    expect(said([goes("a"), goes("b")], [], true)).toBe("Some tabs have changed since you were asked, and that has not been saved. Closing the window throws it away.");
    // (a file that came not to be written as the question stood: said first)
    const [lost, asks] = [{ name: "a.meno", asks: false }, { name: "b.meno", asks: true }];
    expect(said([goes("a"), goes("b", 1)], ["c.meno"], false, [lost])).toBe(
      "a.meno was not saved. Some tabs have changes that have not been saved. Closing the window throws them away, and stops the job they are running - saved first, it goes on. c.meno is still being saved: Meno closes once it is.",
    );
    expect([[asks], [asks, asks], [asks, lost]].map(unwrittenSaid)).toEqual([
      "b.meno is not saved yet: its save asks something first. ",
      "2 files are not saved yet: their saves ask something first. ",
      "2 files were not saved. ",
    ]);
    expect(tabClosingSaid(0, false)).toBe("Its changes have not been saved. Closing it throws them away.");
    expect(tabClosingSaid(1, true)).toBe("What was changed in it since you were asked has not been saved. Closing it throws that away, and stops the job it is running - saved first, it goes on.");
  });
});
