/**
 * How a tab and the window are left (ui/views/leaving), with the tabs' own
 * documents, their saves in their turns, and the words the chemist reads:
 * what the shell does with them is as the App does it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createInitialState, reducer, type Action, type State, type TabInstance } from "../../lib/core";
import { createDocument, type DocumentStore } from "../../lib/doc";
import { beingWritten, namesBeingWritten, tabWrites, type Asking } from "../../lib/doc/beingWritten";
import { saverOf, setDocumentSend, setSaver } from "../../lib/doc/savers";
import { turnsOf } from "../../lib/doc/saveTurns";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../features/Workspace/document";
import { storeOf } from "../features/Workspace/store";
import { setUnsent } from "../features/Workspace/conversation/unsent";
import { setRunning } from "../features/Workspace/workflow/model";
import { leavingOf, questionKey, type Leave, type LeavingAsked } from "./leaving";

// (what Meno is told, in the order it is told)
const app = vi.hoisted(() => ({ told: [] as string[], stops: undefined as undefined | (() => void) }));
vi.mock("../../lib/jobs", async (real) => ({ ...(await real<object>()), stopJob: async (id: string) => void (app.told.push(`stops ${id}`), app.stops?.()) }));
vi.mock("../../lib/update", async (real) => ({ ...(await real<object>()), windowLeft: async (how: string) => void app.told.push(`left: ${how}`) }));
vi.mock("../../lib/doc/unsavedWork", async (real) => ({ ...(await real<object>()), tellLeavingAtOnce: async (yes: boolean) => void app.told.push(yes ? "gives up" : "gives nothing up") }));

const undo: (() => void)[] = [];

/** A window with workspaces by name, each with the jobs it runs, saved as they are. */
function windowOf(tabs: Record<string, string[]>, office?: { of: string; id: number }) {
  let state: State = { ...createInitialState(), tabOrder: [], mountOrder: [], tabsById: {}, activeId: null };
  const dispatch = (action: Action) => void (state = reducer(state, action));
  const documents = new Map<string, { kind: string; doc: DocumentStore<any> }>();
  const seen = { shown: null as Leave | null, said: [] as string[], closed: [] as string[] };
  /** The saves asked for, each held as it writes till it is told how it ends. */
  const saves: Record<string, { end: (how?: "saved" | "fails" | "cancelled") => Promise<void>; asks: Asking }[]> = {};
  for (const [id, jobs] of Object.entries(tabs)) {
    const running = { at: 1, input: "k", options: {}, jobs: jobs.map((j) => ({ id: j, entries: [] })) };
    const doc = createDocument<WorkspaceDocument>({ ...emptyWorkspaceDocument(), steps: [{ id: 1, kind: "optimise", ...(jobs.length ? { running } : {}) }] } as never);
    documents.set(id, { kind: "workspace", doc });
    dispatch({ type: "ADD_TAB", tab: { meta: { id, label: `${id}.meno` }, content: { kind: "workspace", data: office?.of === id ? { officeId: office.id } : {} } } as TabInstance });
    doc.subscribe(() => dispatch({ type: "SET_DIRTY", id, dirty: doc.history().dirty }));
    saves[id] = [];
    const store = storeOf(doc);
    const save = () =>
      turnsOf(store)("save", () =>
        beingWritten(
          `C:/w/${id}.meno`,
          async (asks) => {
            const written = store.getState().writing();
            tabWrites(id, written);
            const how = await new Promise<string>((end) => saves[id].push({ asks, end: async (h = "saved") => (end(h), void (await vi.advanceTimersByTimeAsync(1))) }));
            if (how === "saved") doc.markSaved(written);
            if (how === "fails") throw new Error("made up: the disk is full");
            return how === "saved";
          },
          id,
        ),
      ).catch(() => false);
    undo.push(setSaver(id, save));
  }
  const leaving = leavingOf({
    tabs: () => state,
    documentOf: (id) => documents.get(id),
    select: (id) => dispatch({ type: "SELECT_TAB", id }),
    close: (id) => {
      seen.closed.push(id);
      dispatch({ type: "CLOSE_TAB", id });
    },
    unlink: () => undefined,
    closeWithDocument: () => undefined,
    show: (what) => void (seen.shown = what),
    say: (notice) => void seen.said.push(notice),
  });
  // (a question left standing by a test goes with its window: the next one's tabs have its tabs' names)
  undo.push(() => void (seen.shown && leaving.question(seen.shown, []).onCancel()));
  const docOf = (id: string) => documents.get(id)!.doc as DocumentStore<WorkspaceDocument>;
  return {
    leaving,
    seen,
    saves,
    docOf,
    front: () => state.activeId,
    select: (id: string) => dispatch({ type: "SELECT_TAB", id }),
    /** A job of tab `id` ended, its results come onto the page - nobody having touched it. */
    ends: (id: string, job: string) =>
      docOf(id).edit("add results", (d) => {
        const left = d.steps![0].running!.jobs.filter((j) => j.id !== job);
        return setRunning({ ...d, sets: [...(d.sets ?? []), {}] } as never, 1, { ...d.steps![0].running!, jobs: left });
      }),
    /** The log shown of tab `id`'s jobs, grown. */
    logs: (id: string, text: string) => docOf(id).amend((d) => ({ ...d, texts: [{ id: 7, name: "Optimise log", text, of: { step: 1 } }] }) as never, { unsaved: true }),
    /** A conversation on tab `id`'s page scrolled: no change to be saved. */
    scrolls: (id: string) => docOf(id).amend((d) => ({ ...d, conversations: [{ id: 5, said: [], scrolled: {} }] }) as never),
    /** A message typed in the box of a conversation on tab `id`'s page, and not sent. */
    types: (id: string, words: string, box: "card" | "column" = "card") => setUnsent(storeOf(docOf(id)), 5, box, words),
    draws: (id: string) => docOf(id).edit("draw", (d) => ({ ...d, captions: [...(d.captions ?? []), {}] }) as never),
    /** The jobs tab `id`'s step has from now on: one that ended is gone from it, one begun is there. */
    runs: (id: string, ...jobs: string[]) => docOf(id).amend((d) => setRunning(d, 1, jobs.length ? ({ at: 1, input: "k", options: {}, jobs: jobs.map((j) => ({ id: j, entries: [] })) } as never) : undefined), { unsaved: true }),
    /** A save begun, as the chemist presses Save: writing. */
    saving: async (id: string) => {
      void saverOf(id)!();
      await vi.advanceTimersByTimeAsync(1);
    },
    /** What it is drawn under. */
    key: () => (seen.shown ? questionKey(seen.shown) : undefined),
    /** What is asked now, as the App draws it: nothing, where nothing is. */
    asked: (): LeavingAsked | undefined => (seen.shown ? leaving.question(seen.shown, namesBeingWritten()) : undefined),
  };
}

const settle = () => vi.advanceTimersByTimeAsync(10);
const aWhile = () => vi.advanceTimersByTimeAsync(1_000);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  expect(namesBeingWritten()).toEqual([]);
  for (const u of undo.splice(0)) u();
  app.told.length = 0;
  app.stops = undefined;
  vi.useRealTimers();
});

describe("a question that comes at once after an answer", () => {
  it("is another question, drawn as one: a job's results come while the first stood are asked about, and a second click is no answer to that", () => {
    const w = windowOf({ Route: ["r1", "r2"] });
    w.draws("Route");
    w.leaving.closing.asked();
    const [first, key] = [w.asked()!, w.key()];
    // (closed again as it stands: the same question)
    w.leaving.closing.asked();
    expect(w.key()).toBe(key);
    w.ends("Route", "r1");
    first.onDiscard();
    expect(w.asked()!.message).toMatch(/^Route\.meno has changed since you were asked/);
    expect(w.key()).not.toBe(key);
    expect(app.told).toEqual([]);
    w.leaving.closing.cancel();
  });
});

describe("a save that comes while its question stands: its name was still being asked for as the window, or the tab, was asked to close", () => {
  it("goes on to close the window once it is written, the question gone as it begins: nothing it asked about is unsaved", async () => {
    const w = windowOf({ Route: [] });
    w.draws("Route");
    w.leaving.closing.asked();
    expect(w.asked()?.title).toBe("Close Meno?");
    await w.saving("Route");
    await settle();
    expect(w.asked()).toBeUndefined();
    expect(app.told).toEqual([]);
    await aWhile();
    expect(w.asked()?.title).toBe("Closing once Route.meno is saved");
    await w.saves.Route[0].end();
    expect(w.asked()).toBeUndefined();
    expect(app.told).toEqual(["left: none"]);
  });

  it("still asks about another tab's changes, and keeps the window, saying so, where the save fails", async () => {
    const w = windowOf({ Route: [], Other: [] });
    w.draws("Route");
    w.draws("Other");
    w.leaving.closing.asked();
    await w.saving("Route");
    await w.saves.Route[0].end();
    await aWhile();
    expect(w.asked()?.title).toBe("Close Meno?");
    expect(app.told).toEqual([]);
    await w.saving("Other");
    await w.saves.Other[0].end("fails");
    await aWhile();
    expect(w.asked()).toBeUndefined();
    expect([app.told, w.front()]).toEqual([["left: unsaved"], "Other"]);
  });

  it("does nothing once the question was answered with Cancel", async () => {
    const w = windowOf({ Route: [] });
    w.draws("Route");
    w.leaving.closing.asked();
    w.asked()!.onCancel();
    await w.saving("Route");
    await w.saves.Route[0].end();
    await aWhile();
    expect(app.told).toEqual(["left: cancelled"]);
  });

  it("closes the tab asked about once it is written, and not one whose question was called off", async () => {
    const w = windowOf({ Route: [], Other: [] });
    w.draws("Route");
    w.draws("Other");
    w.leaving.closeTab("Route");
    expect(w.asked()?.title).toBe('Close "Route.meno"?');
    await w.saving("Route");
    await settle();
    expect(w.asked()).toBeUndefined();
    await w.saves.Route[0].end();
    expect(w.seen.closed).toEqual(["Route"]);
    w.leaving.closeTab("Other");
    w.asked()!.onCancel();
    await w.saving("Other");
    await w.saves.Other[0].end();
    await aWhile();
    expect(w.seen.closed).toEqual(["Route"]);
  });
});

describe("closing the window while a workspace is being saved", () => {
  it("names what was changed in it since, and its job, with another tab's changes: Close without saving stops them, once it is written, and nothing unsaid", async () => {
    const w = windowOf({ Route: ["r1"], Other: ["o1"] });
    w.draws("Route");
    await w.saving("Route");
    w.draws("Route");
    w.draws("Other");
    w.leaving.closing.asked();
    const asked = w.asked()!;
    expect([asked.title, asked.discardLabel]).toEqual(["Close Meno?", "Close without saving"]);
    expect(asked.message).toBe(
      "Some tabs have changes that have not been saved, among them what was changed in Route.meno since its save began. Closing the window throws them away, and stops the 2 jobs they are running - saved first, they go on. Route.meno is still being saved: Meno closes once it is.",
    );
    asked.onDiscard();
    await aWhile();
    expect(w.asked()!.title).toBe("Closing once Route.meno is saved");
    expect(app.told).toEqual([]);
    await w.saves.Route[0].end();
    await settle();
    expect(app.told).toEqual(["stops r1", "stops o1", "left: discarded"]);
    expect(w.seen.shown).toBeNull();
  });

  it("asks at once where only what was changed in it since would go - and Save writes that too, its job going on", async () => {
    const w = windowOf({ Route: ["r1"] });
    w.draws("Route");
    await w.saving("Route");
    w.draws("Route");
    w.leaving.closing.asked();
    const asked = w.asked()!;
    expect(asked.message).toBe(
      "What was changed in Route.meno since its save began has not been saved. Closing the window throws it away, and stops the job it is running - saved first, it goes on. Route.meno is still being saved: Meno closes once it is.",
    );
    asked.onSave!();
    await settle();
    await w.saves.Route[0].end();
    await settle();
    expect(app.told).toEqual([]);
    await w.saves.Route[1].end();
    await settle();
    expect(w.docOf("Route").history().dirty).toBe(false);
    expect(app.told).toEqual(["left: saved"]);
  });

  it("names the job left where one of its two ended meanwhile, its results come: nobody touched it, and none is stopped unsaid", async () => {
    const w = windowOf({ Route: ["r1", "r2"], Other: [] });
    w.draws("Route");
    await w.saving("Route");
    w.ends("Route", "r1");
    w.draws("Other");
    w.leaving.closing.asked();
    expect(w.asked()!.message).toMatch(/among them what was changed in Route\.meno since its save began\. Closing the window throws them away, and stops the job they are running/);
    // (after the answer: asked about once more, as it was not named)
    w.leaving.closing.cancel();
    app.told.length = 0;
    await w.saves.Route[0].end();
    await w.saving("Route");
    w.leaving.closing.asked();
    expect(w.asked()!.message).not.toMatch(/job/);
    w.asked()!.onDiscard();
    await aWhile();
    w.ends("Route", "r2");
    await w.saves.Route[1].end();
    await settle();
    expect([w.asked()!.message, app.told]).toEqual(["Route.meno has changed since you were asked, and that has not been saved. Closing the window throws it away.", []]);
  });

  it("neither asks about a log shown that only grew meanwhile, nor stops its job: its file names that", async () => {
    const w = windowOf({ Route: ["r1", "r2"], Other: [] });
    w.draws("Route");
    await w.saving("Route");
    w.logs("Route", "step 1");
    w.draws("Other");
    w.leaving.closing.asked();
    const asked = w.asked()!;
    expect(asked.message).toBe("Some tabs have changes that have not been saved. Closing the window throws them away. Route.meno is still being saved: Meno closes once it is.");
    asked.onDiscard();
    await aWhile();
    await w.saves.Route[0].end();
    await settle();
    expect(w.docOf("Route").history().dirty).toBe(true);
    expect(app.told).toEqual(["left: discarded"]);
  });

  it("asks once more, of that alone, about what was changed or begun after the answer", async () => {
    for (const since of ["drawn", "begun"]) {
      app.told.length = 0;
      const w = windowOf({ Route: ["r1"], Other: ["o1"] });
      w.draws("Route");
      await w.saving("Route");
      w.draws("Other");
      w.leaving.closing.asked();
      expect(w.asked()!.message).toMatch(/stops the job they are running/);
      w.asked()!.onDiscard();
      await aWhile();
      if (since === "drawn") w.draws("Route");
      else w.runs("Route", "r1", "r2");
      await w.saves.Route[0].end();
      await settle();
      expect(app.told).toEqual([]);
      const again = w.asked()!;
      expect(again.message).toBe(`Route.meno has changed since you were asked, and that has not been saved. Closing the window throws it away, and stops the ${since === "drawn" ? "job" : "2 jobs"} it is running - saved first, ${since === "drawn" ? "it goes" : "they go"} on.`);
      // (saved, that one: its jobs go on; the other stays let go)
      again.onSave!();
      await settle();
      await w.saves.Route[1].end();
      await settle();
      expect(app.told).toEqual(["stops o1", "left: saved"]);
    }
  });

  it("does not ask about what a save waiting its turn will write", async () => {
    const w = windowOf({ Route: [] });
    w.draws("Route");
    await w.saving("Route");
    w.draws("Route");
    await w.saving("Route");
    w.leaving.closing.asked();
    expect(w.asked()).toBeUndefined();
    await w.saves.Route[0].end();
    await settle();
    expect(app.told).toEqual([]);
    await w.saves.Route[1].end();
    await settle();
    expect(app.told).toEqual(["left: none"]);
  });

  it("asks again, after Save, about what was changed while that was written", async () => {
    const w = windowOf({ Route: ["r1"] });
    w.draws("Route");
    w.leaving.closing.asked();
    expect(w.asked()!.message).toBe("Some tabs have changes that have not been saved. Closing the window throws them away, and stops the job they are running - saved first, it goes on.");
    w.asked()!.onSave!();
    await settle();
    w.draws("Route");
    await w.saves.Route[0].end();
    await settle();
    expect(app.told).toEqual([]);
    expect(w.asked()!.message).toMatch(/^Route\.meno has changed since you were asked/);
    w.asked()!.onCancel();
    expect([w.seen.shown, app.told]).toEqual([null, ["left: cancelled"]]);
  });

  it("saves the tabs that were asked about, and asks about another changed after the question was drawn", async () => {
    const w = windowOf({ Route: [], Other: [] });
    w.draws("Route");
    w.leaving.closing.asked();
    const drawn = w.asked()!;
    w.draws("Other");
    drawn.onSave!();
    await settle();
    expect(w.saves.Route).toHaveLength(1);
    await w.saves.Route[0].end();
    await settle();
    expect([w.saves.Other.length, app.told]).toEqual([0, []]);
    expect(w.asked()!.message).toMatch(/^Other\.meno has changed since you were asked/);
    w.asked()!.onCancel();
  });

  it("brings the tab whose save asks something in front, and one whose save failed; says so of one closed meanwhile", async () => {
    const w = windowOf({ Route: [], Other: [] });
    w.draws("Route");
    await w.saving("Route");
    w.select("Other");
    w.leaving.closing.asked();
    await aWhile();
    expect(w.asked()!.title).toBe("Closing once Route.meno is saved");
    let answer!: (a: string) => void;
    void w.saves.Route[0].asks(new Promise<string>((a) => (answer = a)));
    await settle();
    expect([w.front(), w.seen.shown, app.told]).toEqual(["Route", null, ["left: unsaved"]]);
    answer("all");
    await settle();
    w.select("Other");
    w.leaving.closing.asked();
    await w.saves.Route[0].end("fails");
    await settle();
    expect([w.front(), w.seen.said]).toEqual(["Route", []]);
    await w.saving("Route");
    // (its tab closed at once, not waited for: *Close now*)
    w.leaving.closeTab("Route");
    await aWhile();
    w.asked()!.onDiscard();
    w.leaving.closing.asked();
    await settle();
    await w.saves.Route[1].end("fails");
    await settle();
    expect(w.seen.said).toEqual(["Meno is still open: Route.meno was not saved."]);
  });

  it("is kept by a save that comes to ask something, only what was changed since it began let go of: its tab in front, and nothing of it lost, however that is then answered", async () => {
    for (const answer of ["all", "no raw", "cancel"]) {
      app.told.length = 0;
      const w = windowOf({ Route: ["r1"], Other: [] });
      w.draws("Route");
      const before = w.docOf("Route").saved();
      await w.saving("Route");
      const writes = w.docOf("Route").getState();
      w.draws("Route");
      w.select("Other");
      w.leaving.closing.asked();
      expect(w.asked()!.message, answer).toMatch(/^What was changed in Route\.meno since its save began has not been saved/);
      w.asked()!.onDiscard();
      await aWhile();
      let answered!: (a: string) => void;
      const asked = w.saves.Route[0].asks(new Promise<string>((a) => (answered = a)));
      await settle();
      expect([w.front(), w.seen.shown, app.told], answer).toEqual(["Route", null, ["left: unsaved"]]);
      answered(answer);
      expect(await asked).toBe(answer);
      await w.saves.Route[0].end(answer === "cancel" ? "cancelled" : "saved");
      await settle();
      expect(app.told, answer).toEqual(["left: unsaved"]);
      expect(w.docOf("Route").saved() === (answer === "cancel" ? before : writes), answer).toBe(true);
      w.leaving.closing.asked();
      expect(w.asked()!.message, answer).toMatch(/^Some tabs have changes that have not been saved\. .* stops the job/);
      w.asked()!.onDiscard();
      await settle();
      expect(app.told, answer).toEqual(["left: unsaved", "stops r1", "left: discarded"]);
    }
  });

  it("saves a tab once more whose save under way asks something first, that tab in front, and closes only where it is saved", async () => {
    for (const answer of ["all", "no raw", "cancel"]) {
      app.told.length = 0;
      const w = windowOf({ Route: ["r1"], Other: [] });
      w.draws("Route");
      await w.saving("Route");
      w.draws("Route");
      w.select("Other");
      w.leaving.closing.asked();
      w.asked()!.onSave!();
      const how = answer === "cancel" ? "cancelled" : "saved";
      for (const nth of [0, 1]) {
        await settle();
        let answered!: (a: string) => void;
        const asked = w.saves.Route[nth].asks(new Promise<string>((a) => (answered = a)));
        await aWhile();
        expect([w.front(), w.seen.shown, app.told], `${answer} ${nth}`).toEqual(["Route", null, []]);
        answered(answer);
        await asked;
        await w.saves.Route[nth].end(how);
      }
      await settle();
      expect([app.told, w.docOf("Route").history().dirty], answer).toEqual([[answer === "cancel" ? "left: unsaved" : "left: saved"], answer === "cancel"]);
    }
  });

  it("asks anew where a save it said was under way fails, or asks something, as the question about another tab stands: named, and with it all that tab would lose", async () => {
    for (const how of ["fails", "asks"]) {
      app.told.length = 0;
      const w = windowOf({ Route: ["r1"], Other: [] });
      w.draws("Route");
      await w.saving("Route");
      w.draws("Other");
      w.leaving.closing.asked();
      const [first, key] = [w.asked()!, w.key()];
      expect(first.message).toBe("Some tabs have changes that have not been saved. Closing the window throws them away. Route.meno is still being saved: Meno closes once it is.");
      let answered: ((a: string) => void) | undefined;
      if (how === "fails") await w.saves.Route[0].end("fails");
      else void w.saves.Route[0].asks(new Promise<string>((a) => (answered = a)));
      expect(w.key(), how).not.toBe(key);
      expect(w.asked()!.message, how).toBe(
        `Route.meno ${how === "fails" ? "was not saved" : "is not saved yet: its save asks something first"}. Some tabs have changes that have not been saved. Closing the window throws them away, and stops the job they are running - saved first, it goes on.`,
      );
      // (the first one's answer is for the other tab alone)
      first.onDiscard();
      await settle();
      expect(app.told.join(), how).not.toMatch(/stops|discarded/);
      w.leaving.closing.cancel();
      answered?.("cancel");
      if (answered) await w.saves.Route[0].end("cancelled");
    }
  });

  it("asks nothing about a conversation scrolled while its workspace is being saved, its jobs going on or not, nor after an answer: that is no change", async () => {
    for (const jobs of [[], ["r1"]]) {
      app.told.length = 0;
      const w = windowOf({ Route: jobs, Other: [] });
      w.draws("Route");
      await w.saving("Route");
      if (jobs.length) w.logs("Route", "step 1");
      w.scrolls("Route");
      if (jobs.length) w.logs("Route", "step 2");
      w.scrolls("Route");
      w.leaving.closing.asked();
      expect(w.seen.shown).toBeNull();
      w.leaving.closing.cancel();
      w.draws("Other");
      w.leaving.closing.asked();
      expect(w.asked()!.message).toBe("Some tabs have changes that have not been saved. Closing the window throws them away. Route.meno is still being saved: Meno closes once it is.");
      w.asked()!.onDiscard();
      await aWhile();
      w.scrolls("Other");
      w.scrolls("Route");
      await w.saves.Route[0].end();
      await settle();
      expect([app.told, w.docOf("Route").history().dirty]).toEqual([["left: cancelled", "left: discarded"], jobs.length > 0]);
    }
  });

  it("offers Save only where every tab that would go can be saved", () => {
    const w = windowOf({ Route: [], Other: [] });
    w.draws("Route");
    w.draws("Other");
    w.leaving.closing.asked();
    expect(w.asked()!.onSave).toBeTypeOf("function");
    // (what saves the other taken away, as its view goes)
    setSaver("Other", saverOf("Other")!)();
    expect([w.asked()!.onSave, w.asked()!.onDiscard]).toEqual([undefined, expect.any(Function)]);
    w.leaving.closeTab("Other");
    expect(w.asked()!.onSave).toBeUndefined();
    w.leaving.closeTab("Route");
    expect(w.asked()!.onSave).toBeTypeOf("function");
    w.leaving.closing.cancel();
  });

  it("left at once, stops the jobs of every tab with changes, as it says, and takes the giving up back where it is called off", async () => {
    const w = windowOf({ Route: ["r1"] });
    w.draws("Route");
    await w.saving("Route");
    w.leaving.closing.asked();
    await aWhile();
    expect(w.asked()!.message).toBe(
      "Meno closes by itself as soon as it is saved. Leave at once, and the save is given up: unless it is just ending, the file stays as it was, and the changes since are lost. The job running is stopped.",
    );
    w.asked()!.onDiscard();
    w.leaving.closing.cancel();
    await settle();
    expect(app.told).toEqual(["left: cancelled", "gives up", "gives nothing up"]);
    app.told.length = 0;
    w.leaving.closing.asked();
    await aWhile();
    w.asked()!.onDiscard();
    await settle();
    expect(app.told).toEqual(["gives up", "stops r1", "left: discarded"]);
    await w.saves.Route[0].end();
  });
});

describe("closing a tab", () => {
  it("asks about its changes and its job; saved first, asks again only about what was changed meanwhile", async () => {
    const w = windowOf({ Route: ["r1"], Other: [] });
    w.draws("Route");
    w.leaving.closeTab("Route");
    expect([w.asked()!.title, w.asked()!.message]).toEqual(['Close "Route.meno"?', "Its changes have not been saved. Closing it throws them away, and stops the job it is running - saved first, it goes on."]);
    w.asked()!.onSave!();
    await settle();
    w.draws("Route");
    await w.saves.Route[0].end();
    expect(w.seen.closed).toEqual([]);
    expect(w.asked()!.message).toBe("What was changed in it since you were asked has not been saved. Closing it throws that away, and stops the job it is running - saved first, it goes on.");
    w.asked()!.onSave!();
    await settle();
    // (its job's log shown grew meanwhile: had again as the file is opened)
    w.logs("Route", "step 2");
    await w.saves.Route[1].end();
    expect([w.seen.closed, w.seen.shown, app.told]).toEqual([["Route"], null, []]);
  });

  it("closes one with nothing unsaved at once, and says that its jobs go on; one let go of, its jobs stopped", async () => {
    const w = windowOf({ Route: ["r1"], Other: ["o1", "o2"] });
    w.leaving.closeTab("Route");
    expect([w.seen.closed, w.seen.said]).toEqual([["Route"], ['A job of "Route.meno" goes on. Open it again to see what it gives.']]);
    w.draws("Other");
    w.leaving.closeTab("Other");
    w.asked()!.onDiscard();
    await settle();
    expect([w.seen.closed, app.told]).toEqual([["Route", "Other"], ["stops o1", "stops o2"]]);
  });

  it("asks once more about what was changed while its jobs were being stopped - their stopping alone is nothing new -, in the window's question and a tab's", async () => {
    for (const way of ["window", "tab"] as const) {
      for (const drawn of [false, true]) {
        app.told.length = 0;
        const w = windowOf({ Route: ["r1"] });
        w.draws("Route");
        w.logs("Route", "step 1");
        if (way === "window") w.leaving.closing.asked();
        else w.leaving.closeTab("Route");
        // (its step says that it was stopped; and, `drawn`, one more line is drawn in that moment)
        app.stops = () => {
          w.docOf("Route").edit("run step", (d) => ({ ...setRunning(d, 1, undefined) }) as never);
          w.docOf("Route").amend((d) => ({ ...d, texts: d.texts!.map((t) => ({ ...t, text: "stopped" })) }), { unsaved: true });
          if (drawn) w.draws("Route");
        };
        w.asked()!.onDiscard();
        await settle();
        app.stops = undefined;
        const gone = way === "window" ? app.told.includes("left: discarded") : w.seen.closed.includes("Route");
        expect([gone, !!w.asked()], `${way} ${drawn}`).toEqual([!drawn, drawn]);
      }
    }
  });

  it("waits, the last tab let go of, for a file begun to be written as its jobs were being stopped", async () => {
    const w = windowOf({ Route: ["r1"] });
    w.draws("Route");
    w.leaving.closeTab("Route");
    let end!: (ok: boolean) => void;
    app.stops = () => void beingWritten("C:/w/scheme.svg", () => new Promise<boolean>((done) => (end = done)));
    w.asked()!.onDiscard();
    await settle();
    app.stops = undefined;
    await aWhile();
    expect([w.seen.closed, w.asked()?.title]).toEqual([[], "Closing once scheme.svg is saved"]);
    end(true);
    await settle();
    expect(app.told[app.told.length - 1]).toBe("left: discarded");
  });

  it("is the window's closing where it is the last, a file still being written - after its save too", async () => {
    const w = windowOf({ Route: [], Other: [] });
    expect(w.leaving.lastAsWritten("Route")).toBe(false);
    w.draws("Other");
    await w.saving("Other");
    expect(w.leaving.lastAsWritten("Route")).toBe(false);
    w.leaving.closeTab("Other");
    await aWhile();
    w.asked()!.onDiscard();
    await settle();
    expect(w.seen.closed).toEqual(["Other"]);
    w.draws("Route");
    w.leaving.closeTab("Route");
    w.asked()!.onSave!();
    await settle();
    await w.saves.Route[0].end();
    await aWhile();
    expect(w.seen.closed).toEqual(["Other"]);
    expect(w.asked()!.title).toBe("Closing once Other.meno is saved");
    await w.saves.Other[0].end();
    await settle();
    expect(app.told).toEqual(["left: none"]);
  });
});

describe("closing a tab while it is saved", () => {
  /** Two tabs, Route's changes being saved, and that tab closed. */
  const closedAsSaved = async () => {
    const w = windowOf({ Route: ["r1"], Other: [] });
    w.draws("Route");
    await w.saving("Route");
    w.leaving.closeTab("Route");
    return w;
  };

  it("asks nothing and closes once it is saved, its jobs going on; what takes long is shown", async () => {
    const w = await closedAsSaved();
    expect([w.seen.shown, w.seen.closed]).toEqual([null, []]);
    await aWhile();
    expect(w.asked()).toMatchObject({ title: 'Closing once "Route.meno" is saved', message: "Its tab closes by itself as soon as it is saved. Close it now, and the save goes on, but nothing says so if it fails: the changes are lost then.", discardLabel: "Close now" });
    // (closed again by its key: the same wait)
    w.leaving.closeTab("Route");
    await w.saves.Route[0].end();
    await settle();
    expect([w.seen.closed, w.seen.shown, app.told, w.seen.said]).toEqual([["Route"], null, [], ['A job of "Route.meno" goes on. Open it again to see what it gives.']]);
  });

  it("stays open where that is called off", async () => {
    const w = await closedAsSaved();
    await aWhile();
    w.asked()!.onCancel();
    await w.saves.Route[0].end();
    await aWhile();
    expect([w.seen.closed, w.seen.shown]).toEqual([[], null]);
  });

  it("asks where the save fails, saying so, and brings the tab in front where its save asks something", async () => {
    const w = await closedAsSaved();
    w.select("Other");
    await w.saves.Route[0].end("fails");
    await settle();
    expect([w.seen.closed, w.front(), w.asked()!.message]).toEqual([[], "Route", "It was not saved. Closing it throws its changes away, and stops the job it is running - saved first, it goes on."]);
    w.asked()!.onCancel();
    await w.saving("Route");
    w.leaving.closeTab("Route");
    w.select("Other");
    let answer!: (a: string) => void;
    void w.saves.Route[1].asks(new Promise<string>((a) => (answer = a)));
    await settle();
    expect([w.front(), w.seen.shown]).toEqual(["Route", null]);
    answer("all");
    await w.saves.Route[1].end();
    await settle();
    expect(w.seen.closed).toEqual([]);
  });

  it("asks about what was changed while it waited, that alone", async () => {
    const w = await closedAsSaved();
    w.draws("Route");
    await w.saves.Route[0].end();
    await settle();
    expect(w.asked()!.message).toMatch(/^What was changed in it since its save began has not been saved\./);
    expect(w.seen.closed).toEqual([]);
  });

  it("asks at once about what was changed since the save began; let go of, closes once that save is written - and asks again where it is not", async () => {
    for (const how of ["saved", "fails"] as const) {
      const w = windowOf({ Route: [], Other: [] });
      w.draws("Route");
      await w.saving("Route");
      w.draws("Route");
      w.leaving.closeTab("Route");
      expect(w.asked()!.message).toBe("What was changed in it since its save began has not been saved. Closing it throws that away.");
      w.asked()!.onDiscard();
      await settle();
      expect(w.seen.closed, how).toEqual([]);
      await w.saves.Route[0].end(how);
      await settle();
      expect([w.seen.closed, w.asked()?.message], how).toEqual(how === "saved" ? [["Route"], undefined] : [[], "It was not saved. Closing it throws its changes away."]);
    }
  });

  it("is seen to by the window's closing, where that is asked for meanwhile", async () => {
    const w = await closedAsSaved();
    w.leaving.closing.asked();
    await w.saves.Route[0].end();
    await settle();
    expect([w.seen.closed, app.told]).toEqual([[], ["left: none"]]);
  });
});

describe("a message typed and not sent", () => {
  it("is asked about as its tab closes, that alone where all else is saved: the jobs go on", async () => {
    const w = windowOf({ Route: ["r1"], Other: [] });
    w.scrolls("Route");
    w.types("Route", "Which of these is the most stable?");
    expect(w.leaving.anyUnsent()).toBe(true);
    w.leaving.closeTab("Route");
    expect(w.asked()).toMatchObject({ title: 'Close "Route.meno"?', message: "A message not sent is lost.", discardLabel: "Close anyway", onSave: undefined });
    w.asked()!.onCancel();
    expect(w.seen.closed).toEqual([]);
    w.leaving.closeTab("Route");
    w.asked()!.onDiscard();
    await settle();
    expect([w.seen.closed, app.told, w.seen.said.length]).toEqual([["Route"], [], 1]);
  });

  it("is none of blanks alone, none once it is sent, and none of a conversation that is gone", () => {
    const w = windowOf({ Blank: [], Sent: [], Gone: [], Left: [] });
    for (const id of ["Blank", "Sent"]) w.scrolls(id);
    w.types("Blank", "  \n ");
    w.types("Sent", "Is it aromatic?");
    w.types("Sent", "");
    w.types("Gone", "Is it aromatic?");
    expect(w.leaving.anyUnsent()).toBe(false);
    for (const id of ["Blank", "Sent", "Gone"]) w.leaving.closeTab(id);
    expect([w.seen.closed, w.seen.shown]).toEqual([["Blank", "Sent", "Gone"], null]);
  });

  it("is said with the changes, and is not asked about again once these are saved - unless more was typed", async () => {
    for (const more of [false, true]) {
      const w = windowOf({ Route: [], Other: [] });
      w.scrolls("Route");
      w.draws("Route");
      w.types("Route", "one");
      w.types("Route", "two", "column");
      w.leaving.closeTab("Route");
      expect(w.asked()!.message).toBe("Its changes have not been saved. Closing it throws them away. 2 messages not sent are lost.");
      w.asked()!.onSave!();
      await settle();
      if (more) w.types("Route", "one more");
      await w.saves.Route[0].end();
      await settle();
      expect([w.seen.closed, w.asked()?.message]).toEqual(more ? [[], "2 messages not sent are lost."] : [["Route"], undefined]);
    }
  });

  it("is asked about as the window closes, by itself or with what else would go; saved first, that is saved, and it goes", async () => {
    const w = windowOf({ Route: ["r1"], Other: [] });
    w.scrolls("Route");
    w.types("Route", "Which is it?");
    w.leaving.closing.asked();
    expect(w.asked()).toMatchObject({ title: "Close Meno?", message: "A message not sent is lost.", discardLabel: "Close anyway", onSave: undefined });
    w.asked()!.onDiscard();
    await settle();
    // (all of Route's is saved: its job goes on)
    expect(app.told).toEqual(["left: discarded"]);
    app.told.length = 0;
    w.draws("Other");
    w.leaving.closing.asked();
    expect(w.asked()!.message).toBe("Some tabs have changes that have not been saved. Closing the window throws them away. A message not sent is lost.");
    w.asked()!.onSave!();
    await settle();
    expect(w.saves.Route).toEqual([]);
    await w.saves.Other[0].end();
    await settle();
    expect(app.told).toEqual(["left: saved"]);
  });

  it("keeps the changes of a tab being saved all the same, where that save fails, or asks something, after the message was let go of", async () => {
    for (const how of ["fails", "asks"] as const) {
      app.told.length = 0;
      const w = windowOf({ Route: [] });
      w.scrolls("Route");
      w.types("Route", "Which is it?");
      w.draws("Route");
      await w.saving("Route");
      w.leaving.closing.asked();
      expect(w.asked()!.message).toBe("A message not sent is lost. Route.meno is still being saved: Meno closes once it is.");
      w.asked()!.onDiscard();
      if (how === "fails") await w.saves.Route[0].end("fails");
      else {
        let answer!: (a: string) => void;
        void w.saves.Route[0].asks(new Promise<string>((a) => (answer = a)));
        await settle();
        expect(app.told).toEqual(["left: unsaved"]);
        answer("cancel");
        await w.saves.Route[0].end("cancelled");
      }
      await settle();
      expect(app.told, how).toEqual(["left: unsaved"]);
    }
  });
});

describe("a tab opened from an Office document", () => {
  /** Its save sends the document what it has not yet, which it `takes` or does not. */
  const linked = (takes: { now: boolean }) => {
    const w = windowOf({ Office: [] }, { of: "Office", id: 3 });
    const sent: unknown[] = [];
    undo.push(
      setSaver("Office", async () => {
        await Promise.resolve();
        if (takes.now) {
          sent.push(1);
          w.docOf("Office").markSaved();
        }
        return takes.now;
      }),
    );
    return { w, sent };
  };

  it("closed before its last change went to the document, sends it first and asks nothing", async () => {
    const { w, sent } = linked({ now: true });
    w.draws("Office");
    w.leaving.closeTab("Office");
    await settle();
    expect([sent.length, w.asked(), w.seen.closed]).toEqual([1, undefined, ["Office"]]);
    // (with nothing to send, closed at once)
    const again = linked({ now: true });
    again.w.leaving.closeTab("Office");
    expect([again.sent.length, again.w.seen.closed]).toEqual([0, ["Office"]]);
  });

  it("is asked about where the document does not take the change, and as the window closes with it", async () => {
    const takes = { now: false };
    const { w } = linked(takes);
    w.draws("Office");
    w.leaving.closeTab("Office");
    await settle();
    expect(w.seen.closed).toEqual([]);
    expect(w.asked()!.message).toMatch(/^It was not saved\./);
    w.asked()!.onCancel();
    w.leaving.closing.asked();
    expect(w.asked()).toBeDefined();
    w.asked()!.onCancel();
    takes.now = true;
    w.leaving.closeTab("Office");
    await settle();
    expect(w.seen.closed).toEqual(["Office"]);
  });

  it("asked about as the window, or it, is closed, its last change then going to the document by itself: the question goes, and what was asked to close closes", async () => {
    const { w } = linked({ now: false });
    w.draws("Office");
    w.leaving.closing.asked();
    expect(w.asked()?.title).toBe("Close Meno?");
    w.docOf("Office").markSaved();
    await settle();
    expect([w.asked(), app.told]).toEqual([undefined, ["left: none"]]);
    // (its tab alone)
    w.draws("Office");
    w.leaving.closeTab("Office");
    await settle();
    expect(w.asked()!.message).toMatch(/^It was not saved\./);
    w.docOf("Office").markSaved();
    await settle();
    expect([w.asked(), w.seen.closed]).toEqual([undefined, ["Office"]]);
  });

  it("gone to the document as another tab's changes are asked about too: the question stays, about those alone; called off, nothing closes later", async () => {
    const w = windowOf({ Office: [], Other: [] }, { of: "Office", id: 3 });
    w.draws("Office");
    w.draws("Other");
    w.leaving.closing.asked();
    w.docOf("Office").markSaved();
    await settle();
    expect(w.asked()?.title).toBe("Close Meno?");
    expect(w.leaving.closing.about().tabs.map((g) => g.id)).toEqual(["Other"]);
    w.asked()!.onCancel();
    w.docOf("Other").markSaved();
    await settle();
    expect(app.told).toEqual(["left: cancelled"]);
  });

  /** One saved to a file of its own besides: sent to its document alone as it closes, which takes it or does not, and its save writing both. */
  const withFile = (takes: { now: boolean }, jobs: string[] = []) => {
    const w = windowOf({ Office: jobs }, { of: "Office", id: 3 });
    const did: string[] = [];
    const sends = async () => {
      await Promise.resolve();
      did.push("sent");
      if (takes.now) w.docOf("Office").markBehind(false);
      return takes.now;
    };
    const writes = saverOf("Office")!;
    undo.push(
      setDocumentSend("Office", () => sends),
      setSaver("Office", async () => {
        did.push("saved");
        const [sent, written] = await Promise.all([sends(), writes()]);
        return sent && written;
      }),
    );
    return { w, did };
  };

  it("and saved to a file since: sent to the document, then asked about as any tab, the file written only where that is the answer", async () => {
    const any = windowOf({ Any: [] });
    any.draws("Any");
    any.leaving.closeTab("Any");
    const usual = any.asked()!;
    usual.onCancel();
    for (const answer of ["discard", "save", "cancel"] as const) {
      const { w, did } = withFile({ now: true });
      w.draws("Office");
      w.docOf("Office").markBehind(true);
      w.leaving.closeTab("Office");
      await settle();
      expect([did, w.seen.closed, w.saves.Office.length], answer).toEqual([["sent"], [], 0]);
      expect([w.asked()!.title, w.asked()!.message, w.asked()!.discardLabel], answer).toEqual([usual.title.replace("Any", "Office"), usual.message, usual.discardLabel]);
      if (answer === "discard") w.asked()!.onDiscard();
      if (answer === "cancel") w.asked()!.onCancel();
      if (answer === "save") {
        w.asked()!.onSave!();
        await settle();
        expect(did).toEqual(["sent", "saved", "sent"]);
        await w.saves.Office[0].end();
      }
      await settle();
      expect([w.seen.closed, w.saves.Office.length], answer).toEqual([answer === "cancel" ? [] : ["Office"], answer === "save" ? 1 : 0]);
    }
  });

  it("its file having all of it, closes with nothing asked once the document has it too - and is asked about where that does not take it", async () => {
    const { w, did } = withFile({ now: true });
    w.docOf("Office").markBehind(true);
    w.leaving.closeTab("Office");
    await settle();
    expect([did, w.asked(), w.seen.closed]).toEqual([["sent"], undefined, ["Office"]]);
    // (its jobs running, or none: what the document lacks is not only how those went on)
    for (const jobs of [[], ["r1"]]) {
      const not = withFile({ now: false }, jobs);
      not.w.docOf("Office").markBehind(true);
      not.w.leaving.closeTab("Office");
      await settle();
      expect([not.did, not.w.seen.closed]).toEqual([["sent"], []]);
      expect(not.w.asked()!.message).toMatch(/^It was not saved\./);
      not.w.asked()!.onCancel();
      not.w.leaving.closing.asked();
      expect(not.w.asked()).toBeDefined();
      not.w.asked()!.onCancel();
    }
  });

  it("closed while its file is being written, waits for that and is asked about where the document has not all of it", async () => {
    for (const now of [true, false]) {
      const { w, did } = withFile({ now }, ["r1"]);
      w.draws("Office");
      w.docOf("Office").markBehind(true);
      await w.saving("Office");
      w.leaving.closeTab("Office");
      await settle();
      expect(w.seen.closed).toEqual([]);
      await w.saves.Office[0].end();
      await settle();
      expect([w.seen.closed, w.asked()?.message.slice(0, 17)]).toEqual(now ? [["Office"], undefined] : [[], "It was not saved."]);
      expect(did).toEqual(now ? ["saved", "sent"] : ["saved", "sent", "sent"]);
      w.asked()?.onCancel();
    }
    // (only how its jobs went on came meanwhile, and what the document takes as it closes: nothing to ask, as in any tab)
    const { w, did } = withFile({ now: true }, ["r1"]);
    w.draws("Office");
    await w.saving("Office");
    w.leaving.closeTab("Office");
    w.logs("Office", "cycle 2");
    w.docOf("Office").markBehind(true);
    await w.saves.Office[0].end();
    await settle();
    expect([did, w.asked(), w.seen.closed]).toEqual([["saved", "sent", "sent"], undefined, ["Office"]]);
  });
});
