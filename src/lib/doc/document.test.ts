import { describe, expect, it, vi } from "vitest";
import { amendedState, amendsOf, quietlyAmended, changeSet, goneOn, createDocument, DEFAULT_COALESCE_MS, DEFAULT_HISTORY_LIMIT, gestureStep } from "./document";

type Doc = { atoms: string[]; title: string };

const initial: Doc = { atoms: [], title: "untitled" };

/** Document with a clock we control, so coalescing is testable. */
function withClock(start = 1000) {
  let t = start;
  const doc = createDocument<Doc>(initial, { now: () => t });
  return { doc, tick: (ms: number) => (t += ms) };
}

const addAtom = (el: string) => (d: Doc) => ({ ...d, atoms: [...d.atoms, el] });

describe("createDocument", () => {
  it("starts clean with no history", () => {
    const doc = createDocument(initial);
    expect(doc.getState()).toBe(initial);
    expect(doc.history()).toEqual({
      undoDepth: 0,
      redoDepth: 0,
      undoLabel: undefined,
      redoLabel: undefined,
      dirty: false,
    });
    expect(doc.undo()).toBe(false);
    expect(doc.redo()).toBe(false);
  });

  it("records an edit and reports what undo would take back", () => {
    const doc = createDocument(initial);
    expect(doc.edit("add C", addAtom("C"))).toBe(true);
    expect(doc.getState().atoms).toEqual(["C"]);
    expect(doc.history()).toMatchObject({
      undoDepth: 1,
      redoDepth: 0,
      undoLabel: "add C",
      dirty: true,
    });
  });

  it("ignores an updater that changes nothing", () => {
    const doc = createDocument(initial);
    const listener = vi.fn();
    doc.subscribe(listener);
    expect(doc.edit("no-op", (d) => d)).toBe(false);
    expect(doc.history().undoDepth).toBe(0);
    expect(listener).not.toHaveBeenCalled();
  });

  it("walks back and forth through history", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    doc.edit("add O", addAtom("O"));

    expect(doc.undo()).toBe(true);
    expect(doc.getState().atoms).toEqual(["C"]);
    expect(doc.history()).toMatchObject({
      undoDepth: 1,
      redoDepth: 1,
      undoLabel: "add C",
      redoLabel: "add O",
    });

    expect(doc.undo()).toBe(true);
    expect(doc.getState()).toBe(initial);
    expect(doc.undo()).toBe(false);

    expect(doc.redo()).toBe(true);
    expect(doc.redo()).toBe(true);
    expect(doc.getState().atoms).toEqual(["C", "O"]);
    expect(doc.redo()).toBe(false);
  });

  it("drops the redo stack once a new edit is made", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    doc.undo();
    doc.edit("add N", addAtom("N"));
    expect(doc.history().redoDepth).toBe(0);
    expect(doc.getState().atoms).toEqual(["N"]);
  });

  it("merges edits that share a key inside the window", () => {
    const { doc, tick } = withClock();
    doc.edit("move", (d) => ({ ...d, title: "a" }), { coalesceKey: "move:1" });
    tick(DEFAULT_COALESCE_MS - 1);
    doc.edit("move", (d) => ({ ...d, title: "b" }), { coalesceKey: "move:1" });
    tick(DEFAULT_COALESCE_MS - 1);
    doc.edit("move", (d) => ({ ...d, title: "c" }), { coalesceKey: "move:1" });

    expect(doc.getState().title).toBe("c");
    // one step for the whole gesture
    expect(doc.history().undoDepth).toBe(1);
    doc.undo();
    expect(doc.getState().title).toBe("untitled");
  });

  it("starts a new step after the window, or for a different key", () => {
    const { doc, tick } = withClock();
    doc.edit("move", (d) => ({ ...d, title: "a" }), { coalesceKey: "move:1" });
    tick(DEFAULT_COALESCE_MS + 1);
    doc.edit("move", (d) => ({ ...d, title: "b" }), { coalesceKey: "move:1" });
    expect(doc.history().undoDepth).toBe(2);

    doc.edit("move other", (d) => ({ ...d, title: "c" }), {
      coalesceKey: "move:2",
    });
    expect(doc.history().undoDepth).toBe(3);

    // no key at all: never merged
    doc.edit("plain", (d) => ({ ...d, title: "d" }));
    doc.edit("plain", (d) => ({ ...d, title: "e" }));
    expect(doc.history().undoDepth).toBe(5);
  });

  it("merges a gesture's edits into one step however long it is held still", () => {
    const { doc, tick } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    tick(10 * DEFAULT_COALESCE_MS);
    doc.edit("drag", (d) => ({ ...d, title: "b" }), gestureStep("drag:1"));
    expect(doc.history().undoDepth).toBe(1);
    // (another gesture is a step of its own, however soon)
    doc.edit("drag", (d) => ({ ...d, title: "c" }), gestureStep("drag:2"));
    expect(doc.history().undoDepth).toBe(2);
    doc.undo();
    doc.undo();
    expect(doc.getState().title).toBe("untitled");
  });

  it("joins an edit that follows a gesture to the gesture's step: one undo for both, whatever the gesture's key or how long ago", () => {
    const { doc, tick } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    doc.edit("drag", (d) => ({ ...d, title: "b" }), gestureStep("drag:1"));
    tick(100 * DEFAULT_COALESCE_MS);
    expect(doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true })).toBe(true);
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoLabel: "drag" });
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "b" });
    doc.undo();
    expect(doc.getState()).toBe(initial);
    expect(doc.history()).toMatchObject({ undoDepth: 0, redoDepth: 1 });
    doc.redo();
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "b" });
  });

  it("joins an edit to a plain step on top where it says it settles that very step (`onto`): one undo for both - and not once that step is gone", () => {
    const { doc } = withClock();
    doc.edit("type", (d) => ({ ...d, title: "a" }));
    const typed = doc.getState();
    expect(doc.edit("keep", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true, onto: typed })).toBe(true);
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoLabel: "type" });
    doc.undo();
    expect(doc.getState()).toBe(initial);
    // (the step on top no longer the one named: a step of its own)
    doc.edit("type", (d) => ({ ...d, title: "b" }));
    const stale = doc.getState();
    doc.edit("type", (d) => ({ ...d, title: "c" }));
    doc.edit("keep", (d) => ({ ...d, atoms: ["N"] }), { joinTop: true, onto: stale });
    expect(doc.history()).toMatchObject({ undoDepth: 3, undoLabel: "keep" });
  });

  it("makes a step of its own of an edit that joins nothing: no gesture on top, or one by another maker", () => {
    const { doc } = withClock();
    // (nothing yet: a step of its own)
    doc.edit("fit", (d) => ({ ...d, title: "a" }), { joinTop: true });
    expect(doc.history().undoDepth).toBe(1);
    // (a plain step on top, no key: not a gesture)
    doc.edit("type", (d) => ({ ...d, title: "b" }));
    doc.edit("fit", (d) => ({ ...d, title: "c" }), { joinTop: true });
    expect(doc.history()).toMatchObject({ undoDepth: 3, undoLabel: "fit" });
    // (a gesture made by another)
    doc.edit("drag", (d) => ({ ...d, title: "d" }), { ...gestureStep("drag:1"), by: "a conversation" });
    doc.edit("fit", (d) => ({ ...d, title: "e" }), { joinTop: true });
    expect(doc.history()).toMatchObject({ undoDepth: 5, undoLabel: "fit" });
    expect(doc.history().undoBy).toBeUndefined();
  });

  it("leaves no step where the joining edit changes nothing", () => {
    const { doc } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    const before = doc.getState();
    expect(doc.edit("fit", (d) => d, { joinTop: true })).toBe(false);
    expect(doc.getState()).toBe(before);
    expect(doc.history().undoDepth).toBe(1);
  });

  it("an edit that says its state has settled already is not settled again, and is a step like any", () => {
    const seen: string[] = [];
    const doc = createDocument<Doc>(initial, { settle: (next) => (seen.push(next.title), { ...next, title: next.title.toUpperCase() }) });
    const copy = doc.fork();
    copy.edit("name", (d) => ({ ...d, title: "one" }));
    expect(doc.edit("name", () => copy.getState(), { settled: true })).toBe(true);
    expect([doc.getState().title, seen, doc.history().undoLabel]).toEqual(["ONE", ["one"], "name"]);
    doc.undo();
    expect(doc.getState()).toEqual(initial);
  });

  it("a joining edit is settled like any, and clears what was to redo", () => {
    const doc = createDocument<Doc>(initial, { settle: (next) => ({ ...next, title: next.title.toUpperCase() }) });
    doc.edit("one", (d) => ({ ...d, title: "a" }), gestureStep("g"));
    doc.edit("two", (d) => ({ ...d, title: "b" }), gestureStep("g2"));
    doc.undo();
    expect(doc.history().redoDepth).toBe(1);
    doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "A" });
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 0 });
  });

  it("keeps the joined step the gesture's: its label, key, maker and time - a further edit of the gesture's own key within its window still joins it", () => {
    const { doc, tick } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), { coalesceKey: "drag:1", by: "a conversation" });
    tick(DEFAULT_COALESCE_MS - 100);
    doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true, by: "a conversation" });
    // (the step is the gesture's still: its label, its maker)
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoLabel: "drag", undoBy: "a conversation" });
    // (its time is the gesture's, not the join's: 200 ms on, past the window from the gesture's last edit, though inside it from the join)
    tick(200);
    doc.edit("drag", (d) => ({ ...d, title: "b" }), { coalesceKey: "drag:1", by: "a conversation" });
    expect(doc.history().undoDepth).toBe(2);
    // (and within the window of the gesture's time, with its key, one that does coalesce)
    const other = withClock();
    other.doc.edit("drag", (d) => ({ ...d, title: "a" }), { coalesceKey: "drag:1" });
    other.tick(100);
    other.doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
    other.tick(100);
    other.doc.edit("drag", (d) => ({ ...d, title: "b" }), { coalesceKey: "drag:1" });
    expect(other.doc.history()).toMatchObject({ undoDepth: 1, undoLabel: "drag" });
    expect(other.doc.getState()).toEqual({ atoms: ["C"], title: "b" });
  });

  it("never joins a change set's first edit to the step on top; and one that follows an unkeyed edit is a step of its own", () => {
    const { doc } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    expect(doc.history().undoDepth).toBe(1);
    // (a change set's first edit: a step of its own, whatever it asks)
    doc.actAs("turn", changeSet("turn:1", "a conversation"), () => {
      doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
      return undefined;
    });
    expect(doc.history()).toMatchObject({ undoDepth: 2, undoLabel: "turn", undoBy: "a conversation" });
    doc.undo();
    expect(doc.getState()).toEqual({ atoms: [], title: "a" });
    // (a gesture that ended in a plain edit: the join does not reach under it - two steps to undo)
    const plain = withClock();
    plain.doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    plain.doc.edit("type", (d) => ({ ...d, title: "b" }));
    plain.doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
    expect(plain.doc.history().undoDepth).toBe(3);
    plain.doc.undo();
    expect(plain.doc.getState()).toEqual({ atoms: [], title: "b" });
  });

  it("joins nothing where nothing is under the step on top: a step that was taken back to the start is not joined, and the edit is a step of its own", () => {
    const doc = createDocument<Doc>(initial);
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    // (a press let go of as a pinch: taken back to the start, the step on top the gesture's still, with nothing under it)
    expect(doc.takeBackTo(0, initial)).toBe(true);
    expect(doc.history().undoDepth).toBe(0);
    doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
    expect(doc.history().undoDepth).toBe(1);
    expect(doc.history().undoLabel).toBe("fit");
    doc.undo();
    expect(doc.getState()).toBe(initial);
  });

  it("counts what a joined step costs as it is now, not as it was: the history's budget is held to", () => {
    // (a step costs 10 where it changes the atoms, else nothing; 15 may be held: the first state costs 10)
    const doc = createDocument<Doc>(initial, { cost: (s, b) => (s.atoms === b?.atoms ? 0 : 10), budget: 15 });
    doc.edit("a", (d) => ({ ...d, title: "a" }));
    doc.edit("drag", (d) => ({ ...d, title: "b" }), gestureStep("drag:1"));
    expect(doc.history().undoDepth).toBe(2);
    // (joined, it changes the atoms: it costs 10 now, and the oldest step goes)
    doc.edit("fit", (d) => ({ ...d, atoms: ["C"] }), { joinTop: true });
    expect(doc.history().undoDepth).toBe(1);
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "b" });
  });

  it("keeps who made a step, where not the person, and never merges it with another's - whatever its key", () => {
    const { doc } = withClock();
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    // (the same key, made by another: a step of its own)
    doc.edit("drag", (d) => ({ ...d, title: "b" }), { ...gestureStep("drag:1"), by: "a conversation" });
    doc.edit("drag", (d) => ({ ...d, title: "c" }), { ...gestureStep("drag:1"), by: "a conversation" });
    // (and the person's after it, the same key again: of their own)
    doc.edit("drag", (d) => ({ ...d, title: "d" }), gestureStep("drag:1"));
    expect(doc.history()).toMatchObject({ undoDepth: 3, undoLabel: "drag" });
    expect(doc.history().undoBy).toBeUndefined();
    doc.undo();
    expect(doc.getState().title).toBe("c");
    expect(doc.history()).toMatchObject({ undoBy: "a conversation", redoDepth: 1 });
    expect(doc.history().redoBy).toBeUndefined();
    doc.undo();
    expect(doc.getState().title).toBe("a");
    expect(doc.history().redoBy).toBe("a conversation");
    expect(doc.history().undoBy).toBeUndefined();
  });

  it("takes every edit a change set makes as one step, by its label and who made it - whatever each was made with", () => {
    const { doc, tick } = withClock();
    doc.edit("add C", addAtom("C"), gestureStep("turn:1"));
    const made = doc.actAs("conversation", changeSet("turn:1", "a conversation, by a test model"), () => {
      doc.edit("add N", addAtom("N"));
      tick(10 * DEFAULT_COALESCE_MS);
      doc.edit("add O", addAtom("O"), gestureStep("drag:7"));
      // (one within it: part of it)
      expect(doc.actAs("inner", changeSet("turn:2", "another"), () => void doc.edit("title", (d) => ({ ...d, title: "x" })))).toBe(true);
      // (one that changes nothing makes nothing)
      doc.edit("nothing", (d) => d);
    });
    expect(made).toBe(true);
    expect(doc.getState()).toEqual({ atoms: ["C", "N", "O"], title: "x" });
    // (one step - never merged into the person's on top, its key alike as it is)
    expect(doc.history()).toMatchObject({ undoDepth: 2, undoLabel: "conversation", undoBy: "a conversation, by a test model" });
    // (the person's next edit, however soon and whatever its key, a step of its own)
    doc.edit("add S", addAtom("S"), gestureStep("turn:1"));
    expect(doc.history().undoDepth).toBe(3);
    doc.undo();
    doc.undo();
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "untitled" });
    // (nothing made: no step, and false)
    expect(doc.actAs("conversation", changeSet("turn:3", "a conversation"), () => void doc.edit("nothing", (d) => d))).toBe(false);
    expect(doc.history().undoDepth).toBe(1);
  });

  it("leaves what a change set made before it threw as one step, for its caller to take back", () => {
    const { doc } = withClock();
    expect(() =>
      doc.actAs("conversation", changeSet("turn:1", "a conversation"), () => {
        doc.edit("add N", addAtom("N"));
        doc.edit("add O", addAtom("O"));
        throw new Error("refused");
      }),
    ).toThrow("refused");
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoBy: "a conversation" });
    expect(doc.drop("turn:1")).toBe(true);
    expect(doc.getState().atoms).toEqual([]);
    // (and edits after it are the person's again)
    doc.edit("add C", addAtom("C"));
    expect(doc.history().undoBy).toBeUndefined();
  });

  it("keeps two change sets apart, the same maker's with the same key one after the other: one turn, one undo", () => {
    const { doc } = withClock();
    doc.actAs("conversation", changeSet("turn:1", "a conversation"), () => void doc.edit("add N", addAtom("N")));
    doc.actAs("conversation", changeSet("turn:1", "a conversation"), () => void doc.edit("add O", addAtom("O")));
    expect(doc.history().undoDepth).toBe(2);
  });

  it("holds a change set's edits as one step however far apart - its own key's, never a window its caller gave", () => {
    const { doc, tick } = withClock();
    doc.actAs("conversation", { ...changeSet("turn:1", "a conversation"), coalesceWithinMs: 10 }, () => {
      doc.edit("add N", addAtom("N"));
      tick(1000);
      doc.edit("add O", addAtom("O"));
      return undefined;
    });
    expect(doc.history().undoDepth).toBe(1);
  });

  it("refuses a change set that waits, as soon as it returns - what it made before it waited one step, to drop", async () => {
    const { doc } = withClock();
    // (refused by its type)
    // @ts-expect-error - a change set does its work at once
    const waits: Parameters<typeof doc.actAs>[2] = async () => {
      doc.edit("add N", addAtom("N"));
      await Promise.resolve();
    };
    // (and as it runs, whatever its type said)
    expect(() => doc.actAs("conversation", changeSet("turn:1", "a conversation"), waits)).toThrow("A change set does its work at once");
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoBy: "a conversation" });
    expect(doc.drop("turn:1")).toBe(true);
    expect(doc.getState().atoms).toEqual([]);
    await Promise.resolve();
  });

  it("refuses a change set that gives any thenable, not only a promise", () => {
    const { doc } = withClock();
    const waits = () => {
      doc.edit("add N", addAtom("N"));
      return { then() {} };
    };
    expect(() => doc.actAs("conversation", changeSet("turn:1", "a conversation"), waits as never)).toThrow("A change set does its work at once");
    expect(doc.history()).toMatchObject({ undoDepth: 1, undoBy: "a conversation" });
  });

  it("goes on with a change set across goes - one step - where the step on top is its own, and never after another", () => {
    const { doc } = withClock();
    doc.edit("add C", addAtom("C"));
    const meta = changeSet("turn:1", "a conversation");
    doc.actAs("conversation", meta, () => (doc.edit("add N", addAtom("N")), undefined));
    doc.actAs("conversation", goneOn(meta), () => (doc.edit("add O", addAtom("O")), undefined));
    expect(doc.history()).toMatchObject({ undoDepth: 2, undoBy: "a conversation" });
    // (the person's step between: the change set's next go a step of its own)
    doc.edit("add S", addAtom("S"));
    doc.actAs("conversation", goneOn(meta), () => (doc.edit("add P", addAtom("P")), undefined));
    expect(doc.history().undoDepth).toBe(4);
    // (and gone on with by another maker: its own step)
    doc.actAs("conversation", goneOn(changeSet("turn:1", "another")), () => (doc.edit("add B", addAtom("B")), undefined));
    expect(doc.history().undoDepth).toBe(5);
  });

  it("lets nothing of the history be gone back on while a change set runs", () => {
    const { doc } = withClock();
    doc.edit("add C", addAtom("C"));
    doc.edit("add S", addAtom("S"));
    doc.undo();
    for (const travel of [() => doc.undo(), () => doc.redo(), () => doc.drop("x"), () => doc.takeBackTo(0, doc.getState()), () => doc.reset(doc.getState())]) {
      expect(() =>
        doc.actAs("conversation", changeSet("turn:1", "a conversation"), () => {
          travel();
          return undefined;
        }),
      ).toThrow("Nothing of the history is gone back on");
    }
    // (the person's steps as they were: one to undo, one to redo)
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 1, undoLabel: "add C", redoLabel: "add S" });
    expect(doc.getState().atoms).toEqual(["C"]);
  });

  it("takes back a gesture's step when it is let go of, leaving nothing to redo", () => {
    const { doc } = withClock();
    doc.edit("add C", addAtom("C"));
    doc.edit("drag", (d) => ({ ...d, title: "a" }), gestureStep("drag:1"));
    doc.edit("drag", (d) => ({ ...d, title: "b" }), gestureStep("drag:1"));
    expect(doc.drop("drag:1")).toBe(true);
    expect(doc.getState()).toEqual({ atoms: ["C"], title: "untitled" });
    expect(doc.history().redoDepth).toBe(0);
    expect(doc.history().undoLabel).toBe("add C");
    // (a gesture that made no step - another's on top - takes nothing back)
    expect(doc.drop("drag:2")).toBe(false);
    expect(doc.getState().atoms).toEqual(["C"]);
  });

  it("leaves nothing to redo of a step dropped, what was done after it and undone among it", () => {
    const { doc } = withClock();
    doc.edit("add C", addAtom("C"));
    doc.actAs("conversation", changeSet("turn:1", "a conversation"), () => void doc.edit("add N", addAtom("N")));
    doc.edit("add O", addAtom("O"));
    doc.undo();
    expect(doc.history().redoDepth).toBe(1);
    expect(doc.drop("turn:1")).toBe(true);
    // (the undone O was drawn on the page with the N: put back, it would bring the N with it)
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 0, undoLabel: "add C" });
    expect(doc.peek("redo")).toBeUndefined();
    expect(doc.redo()).toBe(false);
    expect(doc.getState().atoms).toEqual(["C"]);
    // (what the person did before it, undone and redone as ever)
    doc.undo();
    expect(doc.getState().atoms).toEqual([]);
    doc.redo();
    expect(doc.getState().atoms).toEqual(["C"]);
    expect(doc.redo()).toBe(false);
  });

  it("says whose gesture the step on top is, if any's", () => {
    const { doc } = withClock();
    expect(doc.gestureOnTop()).toBeUndefined();
    doc.edit("drag", addAtom("C"), gestureStep("drag:1"));
    expect(doc.gestureOnTop()).toBe("drag:1");
    doc.edit("add O", addAtom("O"));
    expect(doc.gestureOnTop()).toBeUndefined();
    doc.undo();
    expect(doc.gestureOnTop()).toBe("drag:1");
    doc.undo();
    expect(doc.gestureOnTop()).toBeUndefined();
  });

  it("says what an undo or a redo would come to, without coming to it", () => {
    const { doc } = withClock();
    expect(doc.peek("undo")).toBeUndefined();
    doc.edit("add C", addAtom("C"));
    doc.edit("add O", addAtom("O"));
    expect(doc.peek("undo")?.atoms).toEqual(["C"]);
    expect(doc.getState().atoms).toEqual(["C", "O"]);
    doc.undo();
    expect(doc.peek("redo")?.atoms).toEqual(["C", "O"]);
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 1 });
  });

  it("keeps the history bounded, dropping the oldest steps", () => {
    const doc = createDocument<Doc>(initial, { limit: 3 });
    for (const el of ["C", "O", "N", "S", "P"]) doc.edit(`add ${el}`, addAtom(el));
    expect(doc.history().undoDepth).toBe(3);
    // only the last three steps can be taken back
    doc.undo();
    doc.undo();
    doc.undo();
    expect(doc.undo()).toBe(false);
    expect(doc.getState().atoms).toEqual(["C", "O"]);
  });

  it("says whether the state was gone back or forward to, or made", () => {
    const doc = createDocument<Doc>(initial);
    expect(doc.travelled()).toBe(false);
    doc.edit("add C", addAtom("C"));
    expect(doc.travelled()).toBe(false);
    doc.undo();
    expect(doc.travelled()).toBe(true);
    doc.redo();
    expect(doc.travelled()).toBe(true);
    doc.edit("add O", addAtom("O"), { coalesceKey: "drag" });
    expect(doc.travelled()).toBe(false);
    doc.drop("drag");
    expect(doc.travelled()).toBe(true);
    doc.amend((d) => ({ ...d, title: "learnt" }));
    expect(doc.travelled()).toBe(false);
  });

  it("keeps a thousand steps by default, the 1001st dropping the oldest", () => {
    expect(DEFAULT_HISTORY_LIMIT).toBe(1000);
    const doc = createDocument<Doc>(initial);
    for (let i = 1; i <= 1000; i++) doc.edit(`add ${i}`, addAtom(String(i)));
    expect(doc.history().undoDepth).toBe(1000);
    doc.edit("add 1001", addAtom("1001"));
    expect(doc.history().undoDepth).toBe(1000);
    // every step back but the first: as far as undo goes, the document holds atom 1
    while (doc.undo());
    expect(doc.getState().atoms).toEqual(["1"]);
    // and all of them forward again
    while (doc.redo());
    expect(doc.getState().atoms).toHaveLength(1001);
  });

  it("holds its history to what its steps cost, the oldest dropped first, the steps to redo kept whole", () => {
    // each step costs 10, and 45 may be held: the present and three before it
    const doc = createDocument<Doc>(initial, { cost: () => 10, budget: 45 });
    for (const el of ["C", "O", "N", "S", "P", "F"]) doc.edit(`add ${el}`, addAtom(el));
    expect(doc.history().undoDepth).toBe(3);
    while (doc.undo());
    expect(doc.getState().atoms).toEqual(["C", "O", "N"]);
    // all three to redo, though the budget was full
    expect(doc.history().redoDepth).toBe(3);
    while (doc.redo());
    expect(doc.getState().atoms).toEqual(["C", "O", "N", "S", "P", "F"]);
    // a step that costs more than all of it still leaves one to undo
    const big = createDocument<Doc>(initial, { cost: () => 1000, budget: 45 });
    big.edit("add C", addAtom("C"));
    big.edit("add O", addAtom("O"));
    expect(big.history().undoDepth).toBe(1);
    // and a step that copies nothing costs nothing: the thousand steps kept
    const free = createDocument<Doc>(initial, { cost: (s, b) => (s.atoms === b?.atoms ? 0 : 10), budget: 45 });
    free.edit("add C", addAtom("C"));
    for (let i = 0; i < 1100; i++) free.edit(`title ${i}`, (d) => ({ ...d, title: String(i) }));
    expect(free.history().undoDepth).toBe(1000);
  });

  it("tracks the saved state, including after an undo back to it", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    expect(doc.history().dirty).toBe(true);

    doc.markSaved();
    expect(doc.history().dirty).toBe(false);

    doc.edit("add O", addAtom("O"));
    expect(doc.history().dirty).toBe(true);

    doc.undo();
    // back at the saved snapshot: not dirty any more
    expect(doc.history().dirty).toBe(false);
  });

  it("is unsaved while another place that is to have it lacks something of it, whatever its file holds (`markBehind`)", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    let told = 0;
    doc.subscribe(() => told++);
    doc.markBehind(true);
    doc.markSaved();
    expect([doc.history().dirty, doc.history().behind, told]).toEqual([true, true, 2]);
    // (said again, nothing is told)
    doc.markBehind(true);
    expect(told).toBe(2);
    // (the other place has it: saved - and what its file lacks is unsaved all the same)
    doc.markBehind(false);
    expect([doc.history().dirty, doc.history().behind, told]).toEqual([false, undefined, 3]);
    doc.edit("add O", addAtom("O"));
    expect(doc.history().dirty).toBe(true);
    doc.undo();
    expect(doc.history().dirty).toBe(false);
  });

  it("marks saved the state that was written, where it changed while it was: what changed meanwhile is still unsaved", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    // (its writing begins: the state as it is)
    const written = doc.getState();
    // (typed on while it is written)
    doc.edit("add O", addAtom("O"));
    doc.markSaved(written);
    expect(doc.history().dirty).toBe(true);
    // (back at what was written: saved)
    doc.undo();
    expect(doc.history().dirty).toBe(false);
    // (nothing changed meanwhile: saved as it is)
    doc.edit("add N", addAtom("N"));
    doc.markSaved(doc.getState());
    expect(doc.history().dirty).toBe(false);
  });

  it("says what was saved, whatever came since: an edit, or a finding not saved yet, which it has become", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    doc.markSaved();
    const written = doc.getState();
    expect(doc.saved()).toBe(written);
    doc.amend(addAtom("found"), { unsaved: true });
    expect(doc.saved()).toBe(written);
    expect(amendedState(doc.saved())).toBe(doc.getState());
    doc.edit("add O", addAtom("O"));
    expect(doc.saved()).toBe(written);
    expect(amendedState(doc.saved())).not.toBe(doc.getState());
  });

  it("takes what was written as saved still where all that came of it meanwhile is no change to be saved", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    const written = doc.getState();
    doc.amend(addAtom("scrolled"));
    expect(quietlyAmended(written)).toBe(doc.getState());
    expect(amendsOf(written)).toEqual([]);
    doc.markSaved(written);
    expect([doc.history().dirty, doc.saved() === doc.getState()]).toEqual([false, true]);
    // (one that is a change, with one that is none before it and after)
    const again = doc.getState();
    doc.amend(addAtom("scrolled"));
    const scrolled = doc.getState();
    doc.amend(addAtom("found"), { unsaved: true });
    const found = doc.getState();
    doc.amend(addAtom("scrolled"));
    doc.markSaved(again);
    expect([doc.history().dirty, doc.saved() === scrolled, quietlyAmended(again) === scrolled, amendsOf(again)]).toEqual([true, true, true, [[scrolled, found]]]);
    // (and once more: what was saved is still known to have become what is there)
    doc.amend(addAtom("scrolled"));
    expect(amendedState(doc.saved())).toBe(doc.getState());
    expect(amendsOf(doc.saved())).toEqual([[scrolled, found]]);
    expect(doc.history().dirty).toBe(true);
  });

  it("is as saved as it was, gone back to what was written, only the count put on", () => {
    const doc = createDocument({ n: 0, next: 1 }, { onward: { of: (s) => s.next, to: (s, next) => ({ ...s, next }) } });
    doc.edit("one", () => ({ n: 1, next: 2 }));
    const written = doc.getState();
    doc.edit("two", () => ({ n: 2, next: 3 }));
    doc.undo();
    expect(doc.getState()).toEqual({ n: 1, next: 3 });
    doc.markSaved(written);
    expect(doc.history().dirty).toBe(false);
  });

  it("forgets history on reset and treats the new content as saved", () => {
    const doc = createDocument(initial);
    doc.edit("add C", addAtom("C"));
    const opened: Doc = { atoms: ["Fe"], title: "opened.mol" };
    doc.reset(opened, "open opened.mol");

    expect(doc.getState()).toBe(opened);
    expect(doc.history()).toMatchObject({
      undoDepth: 0,
      redoDepth: 0,
      dirty: false,
    });
    expect(doc.undo()).toBe(false);
  });

  it("notifies subscribers on edits, undo, redo and save, until they leave", () => {
    const doc = createDocument(initial);
    const listener = vi.fn();
    const unsubscribe = doc.subscribe(listener);

    doc.edit("add C", addAtom("C"));
    doc.undo();
    doc.redo();
    doc.markSaved();
    expect(listener).toHaveBeenCalledTimes(4);

    unsubscribe();
    doc.edit("add O", addAtom("O"));
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it("shares untouched parts between snapshots instead of copying", () => {
    const doc = createDocument<{ atoms: string[]; meta: { note: string } }>({
      atoms: [],
      meta: { note: "big object" },
    });
    const before = doc.getState();
    doc.edit("add C", (d) => ({ ...d, atoms: [...d.atoms, "C"] }));
    // `meta` was not part of the edit, so both snapshots point at one object
    expect(doc.getState().meta).toBe(before.meta);
  });
});

describe("amending a document", () => {
  it("changes every state it holds - past, present, future, saved - with no step of its own, the saved state still saved", () => {
    const doc = createDocument({ items: ["a"], note: "" });
    doc.edit("add b", (d) => ({ ...d, items: [...d.items, "b"] }));
    doc.markSaved();
    doc.edit("add c", (d) => ({ ...d, items: [...d.items, "c"] }));
    doc.undo();
    // (the present is the saved state; "add c" waits to be redone)
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 1, dirty: false });
    const heard = vi.fn();
    doc.subscribe(heard);
    doc.amend((d) => ({ ...d, note: "read" }));
    expect(heard).toHaveBeenCalledTimes(1);
    expect(doc.getState()).toEqual({ items: ["a", "b"], note: "read" });
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 1, dirty: false });
    doc.redo();
    expect(doc.getState()).toEqual({ items: ["a", "b", "c"], note: "read" });
    doc.undo();
    doc.undo();
    expect(doc.getState()).toEqual({ items: ["a"], note: "read" });
    expect(doc.history().dirty).toBe(true);
    doc.redo();
    expect(doc.history().dirty).toBe(false);
  });

  it("may leave the document unsaved - what it says to be kept when it is next saved - with still no step to undo", () => {
    const doc = createDocument({ items: ["a"], note: "" });
    doc.edit("add b", (d) => ({ ...d, items: [...d.items, "b"] }));
    doc.markSaved();
    doc.amend((d) => ({ ...d, note: "running" }), { unsaved: true });
    expect(doc.history()).toMatchObject({ undoDepth: 1, dirty: true });
    // (undo cannot take it back: the state before has it too)
    doc.undo();
    expect(doc.getState()).toEqual({ items: ["a"], note: "running" });
    doc.redo();
    doc.markSaved();
    expect(doc.history().dirty).toBe(false);
  });

  it("says nothing where nothing changed", () => {
    const doc = createDocument({ n: 1 });
    const heard = vi.fn();
    doc.subscribe(heard);
    doc.amend((d) => d);
    expect(heard).not.toHaveBeenCalled();
  });
});


describe("a step that may turn out never to have been", () => {
  type Kept = { items: string[]; off: boolean };
  const start: Kept = { items: [], off: false };
  const off = (d: Kept): Kept => (d.off ? d : { ...d, off: true });
  const on = (d: Kept): Kept => (d.off ? { ...d, off: false } : d);
  const add = (doc: ReturnType<typeof createDocument<Kept>>, item: string) => doc.edit(`add ${item}`, (d) => ({ ...d, items: [...d.items, item] }));

  it("is one step to undo until then, and taken out leaves the state before it, saved as it was, and what was there to redo", () => {
    const doc = createDocument(start);
    add(doc, "a");
    doc.markSaved();
    add(doc, "b");
    doc.undo();
    const was = doc.getState();
    const out = doc.trial("leave out", off, on);
    expect([doc.getState(), doc.history()]).toEqual([{ items: ["a"], off: true }, { undoDepth: 2, redoDepth: 0, undoLabel: "leave out", dirty: true }]);
    const heard = vi.fn();
    doc.subscribe(heard);
    out();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(doc.getState()).toBe(was);
    expect([doc.lastChange(), doc.travelled()]).toEqual(["travel", true]);
    expect(doc.history()).toEqual({ undoDepth: 1, redoDepth: 1, undoLabel: "add a", redoLabel: "add b", dirty: false });
    // (once only)
    add(doc, "c");
    out();
    expect(heard).toHaveBeenCalledTimes(2);
    expect(doc.getState().items).toEqual(["a", "c"]);
    // (saved with it in, the document is not as saved without it)
    const again = doc.trial("leave out", off, on);
    add(doc, "d");
    doc.markSaved();
    again();
    expect([doc.getState(), doc.history().dirty]).toEqual([{ items: ["a", "c", "d"], off: false }, true]);
    // (and one that changes nothing makes no step, and takes out none)
    doc.trial("leave out", (d) => d, on)();
    expect(doc.history().undoDepth).toBe(3);
  });

  it("taken out from under what was done since, is in no state undo or redo comes to", () => {
    const doc = createDocument(start);
    add(doc, "a");
    const out = doc.trial("leave out", off, on);
    add(doc, "b");
    add(doc, "c");
    doc.undo();
    out();
    expect(doc.lastChange()).toBe("amend");
    expect(doc.steps()).toEqual({ back: [{ label: "add b" }, { label: "add a" }], forward: [{ label: "add c" }] });
    expect([doc.getState(), doc.peek("undo"), doc.peek("redo")]).toEqual([{ items: ["a", "b"], off: false }, { items: ["a"], off: false }, { items: ["a", "b", "c"], off: false }]);
  });

  it("taken out of a full history, gives back the step it put out of it", () => {
    const doc = createDocument(start, { limit: 3 });
    for (const item of ["a", "b", "c"]) add(doc, item);
    const out = doc.trial("leave out", off, on);
    expect(doc.steps().back.map((s) => s.label)).toEqual(["leave out", "add c", "add b"]);
    // (and with it what was learnt of the document meanwhile)
    doc.amend((d) => ({ ...d, items: ["read", ...d.items] }));
    out();
    expect(doc.steps().back.map((s) => s.label)).toEqual(["add c", "add b", "add a"]);
    while (doc.undo());
    expect(doc.getState()).toEqual({ items: ["read"], off: false });
  });

  it("the oldest step of a full history by then, leaves the steps since, from a state without it", () => {
    for (const undone of [0, 1, 2]) {
      const doc = createDocument(start, { limit: 2 });
      const out = doc.trial("leave out", off, on);
      add(doc, "a");
      add(doc, "b");
      doc.travel(-undone);
      out();
      doc.travel(undone);
      expect(doc.steps()).toEqual({ back: [{ label: "add b" }, { label: "add a" }], forward: [] });
      expect([doc.getState(), doc.peek(-1), doc.peek(-2)]).toEqual([{ items: ["a", "b"], off: false }, { items: ["a"], off: false }, start]);
    }
  });

  it("made twice, one after the other, gives back what was there to redo and the step put out, once both are taken out, whichever first - unless an edit came between or since", () => {
    for (const first of [0, 1])
      for (const between of ["", "between", "since"]) {
        const doc = createDocument(start, { limit: 3 });
        for (const item of ["a", "b", "c", "d"]) add(doc, item);
        doc.undo();
        const [was, back] = [doc.getState(), doc.steps()];
        const outs = [doc.trial("leave out", off, on)];
        if (between === "between") add(doc, "e");
        outs.push(doc.trial("leave out too", (d) => ({ ...d, items: [...d.items, "too"] }), (d) => ({ ...d, items: d.items.filter((x) => x !== "too") })));
        if (between === "since") add(doc, "e");
        outs[first]();
        outs[1 - first]();
        if (between) expect([doc.getState(), doc.steps().forward, doc.steps().back[0]]).toEqual([{ items: ["a", "b", "c", "e"], off: false }, [], { label: "add e" }]);
        else expect([doc.getState(), doc.steps(), doc.peek("redo")]).toEqual([was, back, { items: ["a", "b", "c", "d"], off: false }]);
      }
  });

  it("takes back no count that undo does not", () => {
    const doc = createDocument({ off: false, next: 1 }, { onward: { of: (s) => s.next, to: (s, next) => ({ ...s, next }) } });
    const out = doc.trial("leave out", (d) => ({ ...d, off: true }), (d) => ({ ...d, off: false }));
    doc.edit("add", (d) => ({ ...d, next: 5 }));
    doc.undo();
    out();
    expect(doc.getState()).toEqual({ off: false, next: 5 });
  });

  it("gone from a full history itself, is taken out of every state there is - but of none of a document opened since", () => {
    const made = () => {
      const doc = createDocument(start, { cost: (s, b) => s.items.length - (b?.items.length ?? 0), budget: 1 });
      const out = doc.trial("leave out", off, on);
      doc.edit("add many", (d) => ({ ...d, items: ["a", "b", "c", "d"] }));
      add(doc, "e");
      add(doc, "f");
      expect(doc.steps().back.map((s) => s.label)).toEqual(["add f"]);
      return { doc, out };
    };
    const { doc, out } = made();
    out();
    expect([doc.getState().off, doc.peek("undo")!.off]).toEqual([false, false]);
    doc.edit("leave out", off);
    out();
    expect(doc.getState().off).toBe(true);
    const other = made();
    other.doc.reset({ items: ["other"], off: true });
    other.out();
    expect(other.doc.getState()).toEqual({ items: ["other"], off: true });
  });

  it("is marked before any is told of it: an edit made as it is heard is a step of its own, and stays", () => {
    const doc = createDocument(start);
    let once = true;
    doc.subscribe(() => {
      if (!once) return;
      once = false;
      doc.edit("settle", (d) => ({ ...d, items: ["settled"] }), { joinTop: true, onto: doc.getState() });
    });
    const out = doc.trial("leave out", off, on);
    expect(doc.history().undoDepth).toBe(2);
    out();
    expect([doc.getState(), doc.steps().back]).toEqual([{ items: ["settled"], off: false }, [{ label: "settle" }]]);
  });

  it("whatever is done, undone, redone and learnt between, leaves the document one that never made it has", () => {
    // (a made-up run of numbers, the same each time)
    let seed = 7;
    const below = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let [redone, older] = [0, 0];
    for (let run = 0; run < 2000; run++) {
      const limit = 3 + below(3);
      const [doc, never] = [createDocument(start, { limit }), createDocument(start, { limit })];
      const both = (act: (d: typeof doc) => unknown) => [doc, never].forEach(act);
      const some = (n: number, had: boolean) => {
        for (let i = 0; i < n; i++) {
          const what = below(5);
          // (the trial's own step, undone or redone: none of the other's)
          if (what === 0 && doc.history().undoLabel === "leave out") doc.undo();
          else if (what === 1 && doc.history().redoLabel === "leave out") doc.redo();
          else if (what === 0 && doc.history().undoDepth) both((d) => d.undo());
          else if (what === 1 && doc.history().redoDepth) both((d) => d.redo());
          else if (what === 2) both((d) => d.amend((s) => ({ ...s, items: [`read ${run}.${i}`, ...s.items] })));
          else if (what === 3 && !had) both((d) => d.markSaved());
          else if (what === 4) both((d) => add(d, `${run}.${i}.${had}`));
        }
      };
      some(8, false);
      const out = doc.trial("leave out", off, on);
      some(below(5), true);
      out();
      const at = (d: typeof doc) => [d.getState(), d.history().dirty, d.steps().forward, ...d.steps().forward.map((_, i) => d.peek(i + 1))];
      expect(at(doc)).toEqual(at(never));
      // (all of the steps back - but for the oldest of a full history, where something was done since)
      const back = (d: typeof doc) => d.steps().back.map((s, i) => [s.label, d.peek(-i - 1)]);
      expect(back(doc)).toEqual(back(never).slice(0, doc.history().undoDepth));
      expect(never.history().undoDepth - doc.history().undoDepth).toBeLessThanOrEqual(1);
      if (doc.history().redoDepth) redone++;
      if (never.history().undoDepth > doc.history().undoDepth) older++;
    }
    expect([redone > 100, older > 20]).toEqual([true, true]);
  });

  it("taken out is a change to be saved of each state since, where one was written with the step in it; and one that is none leaves both as they were", () => {
    const doc = createDocument(start);
    add(doc, "a");
    const out = doc.trial("leave out", off, on);
    // (written as it is with the step, and something named anew meanwhile that is no change to be saved)
    const written = doc.getState();
    doc.amend((d) => ({ ...d, items: [...d.items] }));
    const quiet = doc.getState();
    expect([quietlyAmended(written) === quiet, amendsOf(written)]).toEqual([true, []]);
    doc.markSaved(written);
    expect([doc.history().dirty, doc.saved() === quiet]).toEqual([false, true]);
    add(doc, "b");
    const since = doc.getState();
    out();
    // (what was changed since is there without the step, and is not what was written, or was so far)
    expect(doc.getState()).toEqual({ items: ["a", "b"], off: false });
    expect([doc.history().dirty, quietlyAmended(since) === since, amendsOf(since)]).toEqual([true, true, [[since, doc.getState()]]]);
    // (and what is no change to be saved, after it, leaves it so: what was written has the step still)
    doc.amend((d) => ({ ...d, items: [...d.items] }));
    expect([doc.history().dirty, doc.saved()]).toEqual([true, { items: ["a"], off: true }]);
  });
});

describe("a step named once it is done", () => {
  it("names the step undo would take back, while it is still the one that came to that state - never another", () => {
    const doc = createDocument({ n: 0 });
    doc.edit("add", (s) => ({ n: s.n + 1 }));
    const came = doc.getState();
    expect(doc.named("add: C3: R, now S", came)).toBe(true);
    expect(doc.history().undoLabel).toBe("add: C3: R, now S");
    // (another step since: that one not named)
    doc.edit("add", (s) => ({ n: s.n + 1 }));
    expect(doc.named("old", came)).toBe(false);
    expect(doc.history().undoLabel).toBe("add");
    // (undone: the step before is now the one undo would take back, and may be named; back at the start there is none)
    doc.undo();
    expect(doc.named("again", doc.getState())).toBe(true);
    doc.undo();
    expect(doc.named("none", doc.getState())).toBe(false);
  });
});

describe("what a document's last change was", () => {
  it("is an edit, a travel, the document put in anew, or its states rewritten in place", () => {
    const doc = createDocument({ n: 0 });
    expect(doc.lastChange()).toBe("reset");
    doc.edit("add", (s) => ({ n: s.n + 1 }));
    expect(doc.lastChange()).toBe("edit");
    doc.undo();
    expect(doc.lastChange()).toBe("travel");
    doc.redo();
    expect(doc.lastChange()).toBe("travel");
    doc.amend((s) => ({ n: s.n + 10 }));
    expect(doc.lastChange()).toBe("amend");
    doc.edit("add", (s) => ({ n: s.n + 1 }));
    doc.takeBackTo(1, { n: 0 });
    expect(doc.lastChange()).toBe("travel");
    doc.reset({ n: 5 });
    expect(doc.lastChange()).toBe("reset");
  });
});

describe("a document's steps, and going several at once", () => {
  const made = () => {
    let t = 0;
    const doc = createDocument({ n: 0 }, { now: () => (t += 10_000) });
    for (const label of ["add atom", "add bond", "draw chain"]) doc.edit(label, (s) => ({ n: s.n + 1 }));
    doc.actAs("conversation", changeSet("turn-1", "a conversation, by a test model"), () => {
      doc.edit("add structure", (s) => ({ n: s.n + 1 }));
      return undefined;
    });
    return doc;
  };

  it("names the steps to take back, the next first, and those to do again, the next first", () => {
    const doc = made();
    expect(doc.steps()).toEqual({
      back: [{ label: "conversation", by: "a conversation, by a test model" }, { label: "draw chain" }, { label: "add bond" }, { label: "add atom" }],
      forward: [],
    });
    doc.undo();
    doc.undo();
    expect(doc.steps().back.map((s) => s.label)).toEqual(["add bond", "add atom"]);
    expect(doc.steps().forward.map((s) => s.label)).toEqual(["draw chain", "conversation"]);
  });

  it("has no step to take back on a document as it was opened", () => {
    expect(createDocument({ n: 0 }).steps()).toEqual({ back: [], forward: [] });
  });

  it("goes n steps back in one change, as n undos end, told once", () => {
    const doc = made();
    const told = vi.fn();
    doc.subscribe(told);
    expect(doc.travel(-3)).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
    expect(doc.getState()).toEqual({ n: 1 });
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 3, undoLabel: "add atom", redoLabel: "add bond" });
    expect(doc.travelled()).toBe(true);
    expect(doc.lastChange()).toBe("travel");
    const step = made();
    step.undo();
    step.undo();
    step.undo();
    expect(step.getState()).toEqual(doc.getState());
    expect(step.steps()).toEqual(doc.steps());
  });

  it("goes n steps forward in one change, as n redos end", () => {
    const doc = made();
    doc.travel(-4);
    expect(doc.getState()).toEqual({ n: 0 });
    expect(doc.travel(2)).toBe(true);
    expect(doc.getState()).toEqual({ n: 2 });
    expect(doc.steps().back.map((s) => s.label)).toEqual(["add bond", "add atom"]);
    expect(doc.steps().forward.map((s) => s.label)).toEqual(["draw chain", "conversation"]);
    expect(doc.history().redoBy).toBeUndefined();
    doc.redo();
    expect(doc.history().redoBy).toBe("a conversation, by a test model");
  });

  it("does nothing beyond the history, nor for no step", () => {
    const doc = made();
    const told = vi.fn();
    doc.subscribe(told);
    expect(doc.travel(-5)).toBe(false);
    expect(doc.travel(1)).toBe(false);
    expect(doc.travel(0)).toBe(false);
    expect(told).not.toHaveBeenCalled();
    expect(doc.getState()).toEqual({ n: 4 });
  });

  it("is not gone on while a change set runs", () => {
    const doc = made();
    expect(() =>
      doc.actAs("conversation", changeSet("turn-2", "a conversation, by a test model"), () => {
        doc.travel(-1);
        return undefined;
      }),
    ).toThrow();
  });
});

describe("a count undo does not take back", () => {
  type Page = { items: number[]; next: number };
  const made = () =>
    createDocument<Page>({ items: [], next: 1 }, { onward: { of: (s) => s.next, to: (s, next) => ({ ...s, next }) } });
  const give = (doc: ReturnType<typeof made>) => {
    const id = doc.getState().next;
    doc.edit("add", (s) => ({ items: [...s.items, id], next: id + 1 }));
    return id;
  };

  it("gives nothing an undone step was given: after an undo, a redo, several at once and a step dropped", () => {
    const doc = made();
    const given = [give(doc), give(doc)];
    doc.undo();
    expect(doc.getState().items).toEqual([1]);
    expect(doc.getState().next).toBe(3);
    given.push(give(doc));
    doc.travel(-2);
    expect(doc.getState().items).toEqual([]);
    given.push(give(doc));
    doc.edit("add", (s) => ({ items: [...s.items, s.next], next: s.next + 1 }), { coalesceKey: "drag" });
    given.push(doc.getState().items[doc.getState().items.length - 1]);
    doc.drop("drag");
    given.push(give(doc));
    expect(new Set(given).size).toBe(given.length);
    expect(given).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("changes nothing else: a redo brings what was undone, the saved state stays saved, and a state's journal finds it", () => {
    const doc = made();
    const first = doc.getState();
    give(doc);
    doc.undo();
    // (the state gone back to is the first with the count past what was given: said to have become it)
    expect(doc.getState()).toEqual({ items: [], next: 2 });
    expect(amendedState(first)).toBe(doc.getState());
    expect(doc.history().dirty).toBe(false);
    doc.redo();
    expect(doc.getState()).toEqual({ items: [1], next: 2 });
  });

  it("starts again from the state a reset puts in", () => {
    const doc = made();
    give(doc);
    give(doc);
    doc.reset({ items: [], next: 1 });
    expect(give(doc)).toBe(1);
  });
});

describe("a fork", () => {
  it("holds the present state, settles as its document does, gives ids on from where it gives them, and changes nothing of it", () => {
    type Page = { items: number[]; next: number; count: number };
    const doc = createDocument<Page>(
      { items: [], next: 1, count: 0 },
      { settle: (s) => ({ ...s, count: s.items.length }), onward: { of: (s) => s.next, to: (s, next) => ({ ...s, next }) } },
    );
    const add = (s: Page) => ({ ...s, items: [...s.items, s.next], next: s.next + 1 });
    doc.edit("add", add);
    doc.edit("add", add);
    doc.undo();
    const before = doc.getState();
    const listener = vi.fn();
    doc.subscribe(listener);
    const copy = doc.fork();
    expect(copy.getState()).toEqual(before);
    expect(copy.history()).toMatchObject({ undoDepth: 0, redoDepth: 0, dirty: false });
    // (an edit there: settled as here, its id the one an edit here would give - none an undone step was given)
    copy.edit("add", add);
    expect(copy.getState()).toEqual({ items: [1, 3], next: 4, count: 2 });
    expect(doc.getState()).toBe(before);
    expect(doc.history()).toMatchObject({ undoDepth: 1, redoDepth: 1 });
    expect(listener).not.toHaveBeenCalled();
  });
});

describe("a file only opened onto an empty page (`markOpened`)", () => {
  const opened = () => {
    const made = withClock();
    made.doc.edit("add structure", addAtom("C"));
    expect(made.doc.history().dirty).toBe(true);
    made.doc.markOpened();
    return made;
  };
  it("is nothing unsaved, gone back from and forward to; an edit is", () => {
    const { doc } = opened();
    expect([doc.history().undoDepth, doc.history().dirty]).toEqual([1, false]);
    for (const go of [() => doc.undo(), () => doc.redo()]) expect([go(), doc.history().dirty]).toEqual([true, false]);
    doc.edit("add atom", addAtom("O"));
    expect(doc.history().dirty).toBe(true);
    doc.undo();
    expect(doc.history().dirty).toBe(false);
  });
  it("tells who listens, as a tab's mark does", () => {
    const { doc } = withClock();
    doc.edit("add structure", addAtom("C"));
    const heard: boolean[] = [];
    doc.subscribe(() => heard.push(doc.history().dirty));
    doc.markOpened();
    expect(heard).toEqual([false]);
  });
  it("stays so by what is learnt of it, and by what its own step states, kept in that step; not by a run begun, nor by an edit of the person's that joins the step", () => {
    const { doc } = opened();
    doc.amend((d) => ({ ...d, title: "read" }));
    expect(doc.history().dirty).toBe(false);
    doc.amend((d) => ({ ...d, title: "pages known" }), { unsaved: true, learnt: true });
    expect(doc.history().dirty).toBe(false);
    doc.edit("kept", (d) => ({ ...d, title: "kept" }), { joinTop: true, onto: doc.getState(), states: true });
    expect([doc.history().undoDepth, doc.history().dirty]).toEqual([1, false]);
    doc.amend((d) => ({ ...d, title: "running" }), { unsaved: true });
    expect(doc.history().dirty).toBe(true);
    const other = opened().doc;
    other.edit("typed", addAtom("N"), { joinTop: true, onto: other.getState() });
    expect([other.history().undoDepth, other.history().dirty]).toEqual([1, true]);
  });
  it("is over once the document is saved, or put in anew: only what the file holds is saved then", () => {
    const { doc } = opened();
    doc.edit("add atom", addAtom("O"));
    doc.markSaved();
    doc.undo();
    expect(doc.history().dirty).toBe(true);
  });
});
