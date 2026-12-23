/**
 * Closing Meno's window (docs/FILE-IO.md, *Save and Export*): changes no
 * save has are asked about first, as ever; and a file still being written
 * (lib/doc/beingWritten) is waited for - Meno closes by itself once it is
 * saved, unless the chemist calls that off, or leaves at once, giving the
 * save up. One that does not come to be saved keeps the window, and is said.
 *
 * An answer is for the tabs that were asked about, no others: a tab whose
 * save was waited for, changed since that began, is asked about in its turn,
 * its jobs running till then.
 */
import { allWritten, namesBeingWritten, tabsBeingWritten, type Ended } from "./beingWritten";
import type { WindowClosing } from "../update";

/** How long a file is waited for before that is shown, in ms, a default chosen here: most are written by then. */
export const WAIT_SHOWN_AFTER_MS = 400;

/** What closing the window needs of it. */
export type ClosingWindow = {
  /** The tabs with changes not saved, as they are now: one whose save is under way among them. */
  unsaved: () => string[];
  /** Asks about the changes no save has; says that a file is waited for; or neither. */
  show: (what: "ask" | "wait" | null) => void;
  /** Tab `id` saved, its tab brought forward; whether it was. */
  save: (id: string) => Promise<boolean>;
  /** Whether tab `id`, saved by `save`, was changed again since, by more than what its jobs came to: that is had again as its file is opened, anything else is in no file. */
  changedSince: (id: string) => boolean;
  /** The jobs of these tabs stopped: closed without being saved, they are not picked up again. */
  stopJobs: (ids: readonly string[]) => Promise<void>;
  /** The window kept, as a file waited for was not written, or its save asks something. */
  kept: (why: Exclude<Ended, { how: "written" }>) => void;
  /** Meno told that what is being written is given up. */
  giveUp: () => Promise<void>;
  /** The closing's end, whichever (lib/update `windowLeft`). */
  left: (how: WindowClosing) => unknown;
};

/** What the chemist can do about the window's closing. */
export type Closing = {
  /** The window asked to close, by any way there is. */
  asked: () => void;
  /** Closed without saving what no save has. */
  discard: () => Promise<void>;
  /** Saved first. */
  save: () => Promise<void>;
  /** Left at once, what is being written given up. */
  atOnce: () => Promise<void>;
  /** Kept open. */
  cancel: () => void;
};

/** The changes no save under way is writing: what is asked about before Meno closes. */
export const unsavedElsewhere = (unsaved: readonly string[]): string[] => {
  const saving = tabsBeingWritten();
  return unsaved.filter((id) => !saving.has(id));
};

export function closingOf(w: ClosingWindow): Closing {
  // (the latest answer counts: one still waiting for a file, or saving, when another is given does nothing more)
  let turn = 0;
  // (`asked`: the tabs the question was about, thrown away or saved as it was answered - not asked about again, unless changed since they were saved)
  const leave = async (how: "none" | "discarded" | "saved", mine: number, asked: readonly string[] = []): Promise<void> => {
    if (namesBeingWritten().length) {
      const shown = setTimeout(() => turn === mine && w.show("wait"), WAIT_SHOWN_AFTER_MS);
      const end = await allWritten();
      clearTimeout(shown);
      if (turn !== mine) return;
      if (end.how !== "written") {
        w.show(null);
        w.left("unsaved");
        return w.kept(end);
      }
    }
    // (changed since the save waited for began: nobody was asked about that yet, whatever was answered about the others)
    const unsaved = w.unsaved();
    if (unsaved.some((id) => !asked.includes(id) || (how === "saved" && w.changedSince(id)))) return w.show("ask");
    if (how === "discarded") await w.stopJobs(unsaved);
    if (turn !== mine) return;
    w.show(null);
    await w.left(how);
  };
  return {
    asked: () => {
      const mine = ++turn;
      if (unsavedElsewhere(w.unsaved()).length) w.show("ask");
      else void leave("none", mine);
    },
    discard: async () => {
      const asked = unsavedElsewhere(w.unsaved());
      w.show(null);
      await leave("discarded", ++turn, asked);
    },
    save: async () => {
      const mine = ++turn;
      w.show(null);
      const asked = unsavedElsewhere(w.unsaved());
      for (const id of asked) {
        const saved = await w.save(id);
        if (turn !== mine) return;
        if (!saved) return void w.left("unsaved");
      }
      await leave("saved", mine, asked);
    },
    atOnce: async () => {
      const mine = ++turn;
      await w.giveUp();
      await w.stopJobs(w.unsaved());
      if (turn !== mine) return;
      w.show(null);
      await w.left("discarded");
    },
    cancel: () => {
      turn++;
      w.show(null);
      w.left("cancelled");
    },
  };
}

/** The files being written, as a sentence begins with them: one by its name, more by their number. */
export const writingSaid = (names: readonly string[]): string => (names.length === 1 ? `${names[0]} is` : `${names.length} files are`);

/** Said with the question about changes no save has, where a file is still being written. */
export const stillSaved = (names: readonly string[]): string => `${writingSaid(names)} still being saved: Meno closes once ${names.length === 1 ? "it is" : "they are"}.`;

/** Said while a file is waited for: what comes of leaving at once - `changes`, whether a tab holds changes not saved; `jobs`, how many jobs such a tab runs. */
export function waitSaid(names: readonly string[], changes: boolean, jobs: number): string {
  const one = names.length === 1;
  const lost = changes ? ", and the changes since are lost" : "";
  const stopped = jobs ? ` ${jobs === 1 ? "The job running is" : `The ${jobs} jobs running are`} stopped.` : "";
  return `Meno closes by itself as soon as ${one ? "it is" : "they are"} saved. Leave at once, and ${one ? "it is not saved: the file stays as it was" : "they are not saved: the files stay as they were"}${lost}.${stopped}`;
}
