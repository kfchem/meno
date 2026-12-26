/**
 * How a tab, and the window, are left (docs/FILE-IO.md, *Save and Export*):
 * what would go with them - the changes no file has, the jobs those tabs
 * run - as the tabs' documents have it, what is asked about it, and what
 * each answer does. The window's closing itself, one after another of its
 * steps, is lib/doc/closing's; the shell (App) hands over its tabs, and
 * shows what it is told to.
 */
import type { State, TabInstance } from "../../lib/core";
import type { DocumentStore } from "../../lib/doc";
import { quietlyAmended } from "../../lib/doc/document";
import { namesBeingWritten, saveUnderWay } from "../../lib/doc/beingWritten";
import { closingOf, closingSaid, tabClosingSaid, waitSaid, writingSaid, type Closing, type Goes } from "../../lib/doc/closing";
import { saverOf } from "../../lib/doc/savers";
import { turnsOf } from "../../lib/doc/saveTurns";
import { tellLeavingAtOnce } from "../../lib/doc/unsavedWork";
import { stopJob } from "../../lib/jobs";
import { windowLeft } from "../../lib/update";
import type { WorkspaceDocument } from "../features/Workspace/document";
import { madeStoreOf } from "../features/Workspace/store";
import { jobsUnderWay, onlyJobsSince, onlyStoppedSince } from "../features/Workspace/workflow/flow";

/** The object in an Office document a tab was opened from, if it was (lib/ole). */
export const officeIdOf = (tab: TabInstance | undefined) => (tab?.content.data as { officeId?: number } | undefined)?.officeId;

/** What is asked as something is left: about a tab - changed since that was asked (`again`), while it was saved or its jobs were stopped -; about the window, `after` so many questions of it -; or nothing, a file waited for (`wait`). */
export type Leave = { kind: "tab"; id: string; again?: boolean } | { kind: "window"; after: number } | { kind: "wait" };

/** What leaving needs of the shell, as it is when asked. */
export type LeavingShell = {
  tabs: () => Pick<State, "tabsById" | "tabOrder">;
  /** Tab `id`'s document, where it has one yet. */
  documentOf: (id: string) => { kind: string; doc: DocumentStore<any> } | undefined;
  select: (id: string) => void;
  /** Tab `id` closed, nothing asked any more. */
  close: (id: string) => void;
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
  what.kind === "wait" ? "closing-once-saved" : what.kind === "window" ? `close-window-${what.after}` : `close-tab-${what.id}${what.again ? "-again" : ""}`;

/** A question as the shell draws it (ui/layouts/ConfirmDiscard). */
export type LeavingAsked = { title: string; message: string; discardLabel: string; onCancel: () => void; onDiscard: () => void; onSave?: () => void };

export type Leaving = {
  /** The window's closing. */
  closing: Closing;
  /** Whether tab `id` is the last, and a file still being written: then its closing is the window's, which is asked for. */
  lastAsWritten: (id: string) => boolean;
  /** Tab `id` asked to close: its changes asked about first. */
  closeTab: (id: string) => void;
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
  // says before the tab is drawn so; a structure from a document has none:
  // its document has them already.
  const unsaved = (): string[] =>
    Object.values(shell.tabs().tabsById)
      .filter((t) => t.meta.dirty && (shell.documentOf(t.meta.id)?.doc.history().dirty ?? true) && officeIdOf(t) == null)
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
  const goes = (): Goes[] =>
    unsaved().flatMap((id) => {
      const doc = shell.documentOf(id)?.doc;
      const state: unknown = doc?.getState();
      const jobs = jobsIn([id]);
      const save = saveUnderWay(id);
      if (!doc || !save) return [{ id, state, jobs, had: !!doc && onlyJobs(id, doc.saved(), state) }];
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
  const closing: Closing = closingOf({
    goes,
    nothingNew: (then, now) => Object.is(quietlyAmended(then.state), now.state) || onlyJobs(now.id, then.state, now.state),
    onlyStopped: (then, now) => onlyStopped(now.id, then.state, now.state),
    unsaved,
    show: (what, anew) => {
      if (anew) after++;
      shell.show(what && (what === "ask" ? { kind: "window", after } : { kind: "wait" }));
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
  const isLastAsWritten = (id: string): boolean => namesBeingWritten().length > 0 && shell.tabs().tabOrder.every((x) => x === id);
  const lastAsWritten = (id: string): boolean => {
    if (!isLastAsWritten(id)) return false;
    closing.asked();
    return true;
  };
  const saveThenClose = async (id: string) => {
    shell.show(null);
    if (!(await save(id))) return;
    // (changed again while its save was written, the page free meanwhile: that is in no file)
    const doc = shell.documentOf(id)?.doc;
    if (doc?.history().dirty && !onlyJobs(id, doc.saved(), doc.getState())) return shell.show({ kind: "tab", id, again: true });
    if (!lastAsWritten(id)) shell.close(id);
  };
  /** Tab `id` let go of as it is now, its jobs stopped; asked about again where it was changed while they were, and nothing else is lost: a file begun to be written is waited for, where Meno goes with the tab. */
  const discardThenClose = async (id: string) => {
    const doc = shell.documentOf(id)?.doc;
    const then: unknown = doc?.getState();
    shell.show(null);
    await stopJobs([id]);
    const now: unknown = doc?.getState();
    if (doc && !Object.is(quietlyAmended(then), now) && !onlyStopped(id, then, now)) return shell.show({ kind: "tab", id, again: true });
    if (isLastAsWritten(id)) return closing.discard();
    shell.close(id);
  };
  return {
    closing,
    lastAsWritten,
    closeTab: (id) => {
      if (shell.tabs().tabsById[id]?.meta.dirty) return shell.show({ kind: "tab", id });
      // (its jobs go on, as its saved workspace says: opened again, it picks them up)
      const going = jobsIn([id]).length;
      const label = labelOf(id, "this workspace");
      shell.close(id);
      if (going) shell.say(`${going === 1 ? "A job" : `${going} jobs`} of "${label}" ${going === 1 ? "goes" : "go"} on. Open it again to see what ${going === 1 ? "it gives" : "they give"}.`);
    },
    question: (what, writing) => {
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
        return {
          title: `Close "${labelOf(id, "this tab")}"?`,
          message: tabClosingSaid(jobsIn([id]).length, !!what.again),
          discardLabel: "Close without saving",
          onCancel: () => shell.show(null),
          onDiscard: () => void discardThenClose(id),
          onSave: saverOf(id) && (() => void saveThenClose(id)),
        };
      }
      // (the window: what is asked about is what the answer is for, whatever comes of a tab after it was drawn)
      const about = closing.about();
      return {
        title: "Close Meno?",
        message: closingSaid(about, (id) => labelOf(id, "A tab"), writing),
        discardLabel: "Close without saving",
        onCancel: closing.cancel,
        onDiscard: () => void closing.discard(about),
        onSave: about.tabs.every((g) => saverOf(g.id)) ? () => void closing.save(about) : undefined,
      };
    },
  };
}
