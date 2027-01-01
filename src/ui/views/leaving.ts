/**
 * How a tab, and the window, are left (docs/FILE-IO.md, *Save and Export*):
 * what would go with them - the changes no file has, the jobs those tabs
 * run, the messages typed and not sent - as the tabs' documents have it,
 * what is asked about it, and what each answer does; a tab whose save is
 * being written waits for it, as the window does. The window's closing itself, one after another of its
 * steps, is lib/doc/closing's; the shell (App) hands over its tabs, and
 * shows what it is told to.
 */
import type { State, TabInstance } from "../../lib/core";
import type { DocumentStore } from "../../lib/doc";
import { quietlyAmended } from "../../lib/doc/document";
import { allWritten, namesBeingWritten, saveUnderWay, watchWriting } from "../../lib/doc/beingWritten";
import { closingOf, closingSaid, TAB_WAIT_SAID, tabGoesSaid, WAIT_SHOWN_AFTER_MS, waitSaid, writingSaid, type Closing, type Goes } from "../../lib/doc/closing";
import { documentSendOf, saverOf } from "../../lib/doc/savers";
import { turnsOf } from "../../lib/doc/saveTurns";
import { tellLeavingAtOnce } from "../../lib/doc/unsavedWork";
import { stopJob } from "../../lib/jobs";
import { windowLeft } from "../../lib/update";
import type { WorkspaceDocument } from "../features/Workspace/document";
import { endOfficeLink } from "../features/Workspace/officeSend";
import { madeStoreOf } from "../features/Workspace/store";
import { thingInHand } from "../features/Workspace/utils/emptyPage";
import { ownFileOf } from "../features/Workspace/utils/workspace";
import { jobsUnderWay, onlyJobsSince, onlyStoppedSince } from "../features/Workspace/workflow/flow";
import { unsentOf } from "../features/Workspace/conversation/unsent";

/** The object in an Office document a tab was opened from, if it was (lib/ole). */
export const officeIdOf = (tab: TabInstance | undefined) => (tab?.content.data as { officeId?: number } | undefined)?.officeId;

/** What is asked as something is left: about a tab - changed since that was asked, while it was saved or its jobs were stopped, or since the save waited for began; or that save not written (`after`) -; about the window, `after` so many questions of it -; or nothing, a file waited for (`wait`), the save of the tab `id` where that alone closes. */
export type Leave = { kind: "tab"; id: string; after?: "asked" | "save" | "failed" } | { kind: "window"; after: number } | { kind: "wait"; id?: string };

/** What leaving needs of the shell, as it is when asked. */
export type LeavingShell = {
  tabs: () => Pick<State, "tabsById" | "tabOrder">;
  /** Tab `id`'s document, where it has one yet. */
  documentOf: (id: string) => { kind: string; doc: DocumentStore<any> } | undefined;
  select: (id: string) => void;
  /** Tab `id` closed, nothing asked any more. */
  close: (id: string) => void;
  /** Tab `id` no Office document's any more, and named `label`, where that is given: a tab like any other. */
  unlink: (id: string, label?: string) => void;
  /** Tab `id` closed as its Office document is gone, nothing asked: and Meno with it, where that was all it was started for. */
  closeWithDocument: (id: string) => void;
  /** What is asked, or waited for, from now on. */
  show: (what: Leave | null) => void;
  /** Said at the edge of the window. */
  say: (notice: string) => void;
};

/**
 * What a question is drawn under: another for each question of its own, so
 * that one put in the place of another comes as a new one does, and takes no
 * click meant for the one before (theme/leaving `QUESTION_ARRIVING_MS`).
 */
export const questionKey = (what: Leave): string =>
  what.kind === "wait"
    ? `closing-once-saved${what.id === undefined ? "" : `-${what.id}`}`
    : what.kind === "window"
      ? `close-window-${what.after}`
      : `close-tab-${what.id}${what.after ? `-${what.after}` : ""}`;

/** A question as the shell draws it (ui/layouts/ConfirmDiscard). */
export type LeavingAsked = { title: string; message: string; discardLabel: string; onCancel: () => void; onDiscard: () => void; onSave?: () => void };

export type Leaving = {
  /** The window's closing. */
  closing: Closing;
  /** Whether tab `id` is the last, and a file still being written: then its closing is the window's, which is asked for. */
  lastAsWritten: (id: string) => boolean;
  /** Tab `id` asked to close: its changes, and what is typed in it and not sent, asked about first; its save under way waited for. */
  closeTab: (id: string) => void;
  /**
   * The Office document tab `id` was opened from is gone - closed, its program quit, the object deleted in it. One with a `.meno` of its own that lacks
   * something of it, as its mark says, stays: that file's tab from then on, like any other. Any other closes with the document. Nothing is asked or said.
   */
  documentGone: (id: string) => Promise<void>;
  /** Whether a message typed in any tab is not sent. */
  anyUnsent: () => boolean;
  /** What is asked as `what` is shown, `writing` the files being written. */
  question: (what: Leave, writing: readonly string[]) => LeavingAsked;
};

export function leavingOf(shell: LeavingShell): Leaving {
  const workspaceOf = (id: string): DocumentStore<WorkspaceDocument> | undefined => {
    const held = shell.documentOf(id);
    return held?.kind === "workspace" ? held.doc : undefined;
  };
  const labelOf = (id: string, none: string) => shell.tabs().tabsById[id]?.meta.label ?? none;
  // The tabs with unsaved changes - one just saved is none, as its document
  // says before the tab is drawn so; so is a structure from an Office
  // document, once that has taken the last change - and its file has, where
  // it was saved to one since.
  const unsaved = (): string[] =>
    Object.values(shell.tabs().tabsById)
      .filter((t) => t.meta.dirty && (shell.documentOf(t.meta.id)?.doc.history().dirty ?? true))
      .map((t) => t.meta.id);
  // The jobs a tab's workspace has waiting or running (docs/WORKFLOWS.md,
  // *When Meno closes*): they go on without Meno - but a workspace closed
  // without being saved will not pick them up, so they are stopped with it.
  const jobsIn = (ids: readonly string[]): string[] =>
    ids.flatMap((id) => {
      const doc = workspaceOf(id);
      return doc ? jobsUnderWay(doc.getState()) : [];
    });
  const stopJobs = async (ids: readonly string[]) => void (await Promise.all(jobsIn(ids).map((j) => stopJob(j).catch(() => {}))));
  /** Whether what came of tab `id` from the state `was` on is only how its jobs of then went on. */
  const onlyJobs = (id: string, was: unknown, now: unknown) => workspaceOf(id) !== undefined && onlyJobsSince(was as WorkspaceDocument, now as WorkspaceDocument);
  /** Whether what came of tab `id` from the state `was` on is only that its jobs were stopped. */
  const onlyStopped = (id: string, was: unknown, now: unknown) => workspaceOf(id) !== undefined && onlyStoppedSince(was as WorkspaceDocument, now as WorkspaceDocument);
  /** The messages typed in tab `id` and not sent: a structure from a document is asked about for nothing. */
  const unsentIn = (id: string): string[] => {
    const doc = workspaceOf(id);
    const store = doc && officeIdOf(shell.tabs().tabsById[id]) == null && madeStoreOf(doc);
    return store ? unsentOf(store, doc.getState().conversations) : [];
  };
  const goes = (): Goes[] => {
    const changed = changesGone();
    const at = new Map(changed.map((g) => [g.id, g]));
    return Object.keys(shell.tabs().tabsById).flatMap((id): Goes[] => {
      const unsent = unsentIn(id);
      const g = at.get(id);
      if (!unsent.length) return g ? [g] : [];
      return [g ? { ...g, had: false, unsent } : { id, state: shell.documentOf(id)?.doc.getState(), jobs: [], had: false, unsent, onlyUnsent: true }];
    });
  };
  const changesGone = (): Goes[] =>
    unsaved().flatMap((id) => {
      const doc = shell.documentOf(id)?.doc;
      const state: unknown = doc?.getState();
      const jobs = jobsIn([id]);
      const save = saveUnderWay(id);
      // (what its Office document lacks, its file having it, is more than how its jobs went on)
      const behind = !!doc?.history().behind;
      if (!doc || !save) return [{ id, state, jobs, had: !!doc && !behind && onlyJobs(id, doc.saved(), state) }];
      // (being saved: all of it, where nothing was changed since what is being written was read, or a save waiting its turn will take that along)
      const store = workspaceOf(id) && madeStoreOf(doc);
      if (!save.writes || Object.is(quietlyAmended(save.writes.state), state) || (store && turnsOf(store).waits("save"))) return [];
      return [{ id, state, jobs, since: save, had: onlyJobs(id, save.writes.state, state) }];
    });
  // A tab saved: brought forward, so that it is seen which is being saved.
  const save = async (id: string): Promise<boolean> => {
    shell.select(id);
    return (await saverOf(id)?.()) ?? false;
  };
  // (how often the window's question came anew, after an answer or as a save it named was not written: each such is a question of its own, drawn as one - `questionKey`)
  let after = 0;
  /** Whether what is typed in a tab and not sent is what it was, or none. */
  const sameUnsent = (then: Goes, now: Goes) => !now.unsent?.length || now.unsent.join("\n") === then.unsent?.join("\n");
  const nothingNew = (then: Goes, now: Goes) =>
    sameUnsent(then, now) && (!!now.onlyUnsent || (!then.onlyUnsent && (Object.is(quietlyAmended(then.state), now.state) || onlyJobs(now.id, then.state, now.state))));
  // (what is told so, for a tab gone with its document too)
  const watching = new Set<() => void>();
  /** Tells, till stopped, whenever less may be left to lose: a file begun or ended being written, or what a tab holds given to its Office document, which is no file's writing. */
  const watchLost = (tell: () => void): (() => void) => {
    const stops = [watchWriting(tell), ...Object.keys(shell.tabs().tabsById).map((id) => shell.documentOf(id)?.doc.subscribe(tell))];
    watching.add(tell);
    return () => {
      watching.delete(tell);
      for (const stop of stops) stop?.();
    };
  };
  // (the tabs whose Office document is gone, seen to by `documentGone`: closed with it, not as their question goes)
  const withDocument = new Set<string>();
  // (what is asked or waited for now: a tab's wait takes away its own card alone)
  let shown: Leave | null = null;
  // (while a tab's question stands: saved since, its name still asked for as that came up, or sent to its Office document, there is nothing left to ask, and it closes)
  let savedSince: (() => void) | undefined;
  const show = (what: Leave | null) => {
    shown = what;
    savedSince = void savedSince?.();
    if (what?.kind === "tab")
      savedSince = watchLost(() => {
        if (goesWith(what.id) || withDocument.has(what.id)) return;
        show(null);
        if (!shell.tabs().tabsById[what.id]) return;
        if (saveUnderWay(what.id)) void closeOnceSaved(what.id);
        else closeSaved(what.id);
      });
    shell.show(what);
  };
  // (the tabs that close once they are saved, each by the asking: called off, it is there no more)
  const waiting = new Map<string, symbol>();
  const windowClosing: Closing = closingOf({
    goes,
    nothingNew,
    onlyStopped: (then, now) => sameUnsent(then, now) && onlyStopped(now.id, then.state, now.state),
    unsaved,
    watch: watchLost,
    show: (what, anew) => {
      if (anew) after++;
      show(what && (what === "ask" ? { kind: "window", after } : { kind: "wait" }));
    },
    save,
    stopJobs,
    kept: (why) => {
      // (its tab says why itself, or shows what its save asks; said here where it has none, or has it no more)
      if (why.tab !== undefined && shell.tabs().tabsById[why.tab]) shell.select(why.tab);
      else if (why.how === "lost") shell.say(`Meno is still open: ${why.name} was not saved.`);
    },
    giveUp: (yes) => tellLeavingAtOnce(yes),
    left: windowLeft,
  });
  // (the window's closing sees to every tab, one waiting to close by itself too)
  const closing: Closing = {
    ...windowClosing,
    asked: () => {
      waiting.clear();
      windowClosing.asked();
    },
  };
  const isLastAsWritten = (id: string): boolean => namesBeingWritten().length > 0 && shell.tabs().tabOrder.every((x) => x === id);
  const lastAsWritten = (id: string): boolean => {
    if (!isLastAsWritten(id)) return false;
    closing.asked();
    return true;
  };
  const goesWith = (id: string) => goes().find((g) => g.id === id);
  /** Tab `id` closed with nothing of it lost: its jobs go on, as its saved workspace says - opened again, it picks them up. */
  const closeSaved = (id: string) => {
    const going = jobsIn([id]).length;
    const label = labelOf(id, "this workspace");
    shell.close(id);
    if (going) shell.say(`${going === 1 ? "A job" : `${going} jobs`} of "${label}" ${going === 1 ? "goes" : "go"} on. Open it again to see what ${going === 1 ? "it gives" : "they give"}.`);
  };
  /**
   * Tab `id`'s save under way waited for, that shown where it takes long; whether it was written, and the tab is still to be closed. One
   * not written is asked about, unless something else is asked by then: the tab is open, and says itself that it is not saved.
   */
  const saveWritten = async (id: string): Promise<boolean> => {
    const mine = Symbol(id);
    waiting.set(id, mine);
    const ours = () => waiting.get(id) === mine;
    const after = setTimeout(() => ours() && !shown && show({ kind: "wait", id }), WAIT_SHOWN_AFTER_MS);
    const end = await allWritten(undefined, id);
    clearTimeout(after);
    if (!ours()) return false;
    waiting.delete(id);
    if (shown?.kind === "wait" && shown.id === id) show(null);
    if (!shell.tabs().tabsById[id]) return false;
    if (end.how === "written") return true;
    if (shown) return false;
    shell.select(id);
    // (a save that asks something asks it in its tab)
    if (end.how === "lost" && goesWith(id)) show({ kind: "tab", id, after: "failed" });
    return false;
  };
  /** Tab `id`, all of it being saved, closed once it is; asked about, where something came since. */
  const closeOnceSaved = async (id: string) => {
    if (waiting.has(id) || !(await saveWritten(id))) return;
    const g = goesWith(id);
    if (!g || g.had) return closeSaved(id);
    if (documentSendOf(id)) return void sendThenClose(id, "save");
    if (!shown) show({ kind: "tab", id, after: "save" });
  };
  const saveThenClose = async (id: string) => {
    const then = goesWith(id);
    show(null);
    if (!(await save(id)) || !shell.tabs().tabsById[id]) return;
    // (changed again while its save was written, the page free meanwhile, or more typed in a message: that is in no file)
    const g = goesWith(id);
    if (g && !g.had && !(g.onlyUnsent && then && sameUnsent(then, g))) return show({ kind: "tab", id, after: "asked" });
    if (!lastAsWritten(id)) shell.close(id);
  };
  /**
   * A structure from an Office document, changed since that was last given it: sent what is still to go, then closed, nothing asked;
   * asked about where the document did not take it. One with a file of its own besides is sent to the document alone, and what the file
   * lacks is asked about as any tab's (`after`, what came before that).
   */
  const sendThenClose = async (id: string, after?: "save") => {
    const alone = documentSendOf(id);
    const sent = (await (alone ?? saverOf(id))?.()) ?? false;
    if (!shell.tabs().tabsById[id]) return;
    const g = goesWith(id);
    if (g && !(after && g.had)) return show({ kind: "tab", id, after: !sent ? "failed" : alone ? after : "asked" });
    closeSaved(id);
  };
  const documentGone = async (id: string) => {
    withDocument.add(id);
    try {
      await goneWithDocument(id);
    } finally {
      withDocument.delete(id);
    }
  };
  const goneWithDocument = async (id: string) => {
    const doc = workspaceOf(id);
    const store = doc && madeStoreOf(doc);
    // (the link ended first: from then on the mark is for what the file lacks alone)
    if (store) endOfficeLink(store);
    const file = () => (store && ownFileOf(store.getState())) ?? null;
    const nameOf = (path: string | null) => path?.split(/[\\/]/).pop();
    shell.unlink(id, nameOf(file()));
    const lacks = () => file() !== null && !!doc?.history().dirty;
    // (a save under way, or asking where, is waited for, and with a file so is what is in hand - a bond being drawn out, a label being typed: only
    //  then is it known what the file lacks)
    if (store)
      for (;;) {
        await turnsOf(store)("documentGone", async () => undefined);
        const inHand = () => thingInHand(store.getState()) || store.getState().labelEdit.active;
        if (!shell.tabs().tabsById[id] || !file() || lacks() || !inHand()) break;
        await new Promise<void>((put) => {
          const stop = store.subscribe(() => void (inHand() || (stop(), put())));
        });
      }
    if (!shell.tabs().tabsById[id]) return;
    if (lacks()) return shell.unlink(id, nameOf(file()));
    if (shown && shown.kind !== "window" && shown.id === id) show(null);
    shell.closeWithDocument(id);
    // (the window's question, where that tab was all it was about: gone, and Meno goes on to close)
    for (const tell of [...watching]) tell();
  };
  /** Tab `id` let go of as it is now, its jobs stopped; asked about again where it was changed while they were, and nothing else is lost: a file begun to be written is waited for, where Meno goes with the tab. What was changed since its save began let go of, that save is waited for: `asked`, what the question was about. */
  const discardThenClose = async (id: string, asked: Goes | undefined) => {
    show(null);
    if (asked?.since) {
      // (not written, what it was writing was not let go of)
      if (!saveUnderWay(id) && !asked.since.written()) return show({ kind: "tab", id, after: "failed" });
      if (saveUnderWay(id) && !(await saveWritten(id))) return;
      const g = goesWith(id);
      if (g && !nothingNew(asked, g)) return show({ kind: "tab", id, after: "asked" });
    }
    const doc = shell.documentOf(id)?.doc;
    const g = goesWith(id);
    // (nothing but a message goes: its jobs go on)
    if (g?.onlyUnsent) return isLastAsWritten(id) ? closing.discard() : closeSaved(id);
    const then: unknown = doc?.getState();
    await stopJobs([id]);
    const now: unknown = doc?.getState();
    if (doc && !Object.is(quietlyAmended(then), now) && !onlyStopped(id, then, now)) return show({ kind: "tab", id, after: "asked" });
    if (isLastAsWritten(id)) return closing.discard();
    shell.close(id);
  };
  return {
    closing,
    lastAsWritten,
    documentGone,
    anyUnsent: () => Object.keys(shell.tabs().tabsById).some((id) => unsentIn(id).length > 0),
    closeTab: (id) => {
      if (goesWith(id)) return officeIdOf(shell.tabs().tabsById[id]) == null ? show({ kind: "tab", id }) : void sendThenClose(id);
      if (saveUnderWay(id)) return void closeOnceSaved(id);
      closeSaved(id);
    },
    question: (what, writing) => {
      if (what.kind === "wait" && what.id !== undefined) {
        const { id } = what;
        const calledOff = () => {
          waiting.delete(id);
          show(null);
        };
        return {
          title: `Closing once "${labelOf(id, "this tab")}" is saved`,
          message: TAB_WAIT_SAID,
          discardLabel: "Close now",
          onCancel: calledOff,
          onDiscard: () => {
            calledOff();
            // (what came since the save began is not in it)
            if (goesWith(id)) show({ kind: "tab", id });
            else closeSaved(id);
          },
        };
      }
      if (what.kind === "wait") {
        const lost = unsaved();
        return {
          title: `Closing once ${writingSaid(writing)} saved`,
          message: waitSaid(writing, lost.length > 0, jobsIn(lost).length),
          discardLabel: "Leave at once",
          onCancel: closing.cancel,
          onDiscard: () => void closing.atOnce(),
        };
      }
      if (what.kind === "tab") {
        const { id } = what;
        const g = goesWith(id);
        return {
          title: `Close "${labelOf(id, "this tab")}"?`,
          message: tabGoesSaid(g, jobsIn([id]).length, what.after),
          discardLabel: g?.onlyUnsent ? "Close anyway" : "Close without saving",
          onCancel: () => show(null),
          onDiscard: () => void discardThenClose(id, g),
          onSave: g?.onlyUnsent ? undefined : saverOf(id) && (() => void saveThenClose(id)),
        };
      }
      // (the window: what is asked about is what the answer is for, whatever comes of a tab after it was drawn)
      const about = closing.about();
      const onlyUnsent = about.tabs.length > 0 && about.tabs.every((g) => g.onlyUnsent);
      return {
        title: "Close Meno?",
        message: closingSaid(about, (id) => labelOf(id, "A tab"), writing),
        discardLabel: onlyUnsent ? "Close anyway" : "Close without saving",
        onCancel: closing.cancel,
        onDiscard: () => void closing.discard(about),
        onSave: !onlyUnsent && about.tabs.every((g) => g.onlyUnsent || saverOf(g.id)) ? () => void closing.save(about) : undefined,
      };
    },
  };
}
