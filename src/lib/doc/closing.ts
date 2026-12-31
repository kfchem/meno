/**
 * Closing Meno's window (docs/FILE-IO.md, *Save and Export*): changes no
 * save has are asked about first, as ever; and a file still being written
 * (lib/doc/beingWritten) is waited for - Meno closes by itself once it is
 * saved, unless the chemist calls that off, or leaves at once, giving the
 * save up. One that does not come to be saved keeps the window, and is said.
 *
 * The question names everything that would go: every tab with changes, what
 * was changed in a tab since the save under way of it began too, and the
 * jobs they run, and the messages typed and not sent. An answer is for what was named, no more: what came up
 * after it - a change, a job begun - is asked about in its turn, once the
 * file waited for is written, and nothing of it is stopped or let go before.
 * One about what was changed since a save began is for that alone: it counts
 * once that save is written, and a save that is not - it fails, or asks
 * something first - was not let go of with it.
 */
import { allWritten, namesBeingWritten, watchUnwritten, type Ended, type SaveUnderWay, type Unwritten } from "./beingWritten";
import type { WindowClosing } from "../update";

/** How long a file is waited for before that is shown, in ms, a default chosen here: most are written by then. */
export const WAIT_SHOWN_AFTER_MS = 400;

/** What of a tab would go, were Meno closed as things are. */
export type Goes = {
  /** The tab. */
  id: string;
  /** What it holds now, changes and all: what an answer about it is for. */
  state: unknown;
  /** The jobs it has waiting or running, stopped where it is let go. */
  jobs: readonly string[];
  /** Its save being written now, where what would go is what was changed since that began. */
  since?: SaveUnderWay;
  /** Whether that is only how the jobs its file names went on: had again as that file is opened, and those jobs go on till then. */
  had: boolean;
  /** The messages typed in it and not sent, which no save has. */
  unsent?: readonly string[];
  /** Whether those are all that would go: the rest is saved, or being saved, and its jobs go on. */
  onlyUnsent?: boolean;
};

/** What the question is about: the tabs; whether they changed after an answer already given (`again`); and the files that came not to be written as it stood. */
export type About = { tabs: readonly Goes[]; again: boolean; unwritten: readonly Unwritten[] };

/** What closing the window needs of it. */
export type ClosingWindow = {
  /** What would go, were it closed now: of each tab with changes, one whose save under way has them all not among them. */
  goes: () => Goes[];
  /** Whether a tab let go of as it was `then` holds nothing more `now`: it is the same, or its jobs of then went on. */
  nothingNew: (then: Goes, now: Goes) => boolean;
  /** Whether what came of a tab since it was let go of as it was `then` is only that its jobs were stopped. */
  onlyStopped: (then: Goes, now: Goes) => boolean;
  /** The tabs with changes not saved, one whose save is under way among them: what giving that up lets go of. */
  unsaved: () => string[];
  /** Tells, till stopped, whenever less may be left to lose: as a file begins or ends to be written, and as a tab's document changes - one of an Office document's sent there by itself. */
  watch: (tell: () => void) => () => void;
  /** Asks about the changes no save has - `anew`, a question of its own, though one stood or was answered -; says that a file is waited for; or neither. */
  show: (what: "ask" | "wait" | null, anew: boolean) => void;
  /** Tab `id` saved, its tab brought forward; whether it was. */
  save: (id: string) => Promise<boolean>;
  /** The jobs of these tabs stopped: closed without being saved, they are not picked up again. */
  stopJobs: (ids: readonly string[]) => Promise<void>;
  /** The window kept, as a file waited for was not written, or its save asks something. */
  kept: (why: Exclude<Ended, { how: "written" }>) => void;
  /** Meno told whether what is being written is given up as it goes. */
  giveUp: (yes: boolean) => Promise<void>;
  /** The closing's end, whichever (lib/update `windowLeft`). */
  left: (how: WindowClosing) => unknown;
};

/** What the chemist can do about the window's closing. */
export type Closing = {
  /** The window asked to close, by any way there is. */
  asked: () => void;
  /** What the question is about, as things are now: what it shows is what its answer is given. */
  about: () => About;
  /** Closed without saving what the question was about. */
  discard: (about?: About) => Promise<void>;
  /** That saved first. */
  save: (about?: About) => Promise<void>;
  /** Left at once, what is being written given up. */
  atOnce: () => Promise<void>;
  /** Kept open. */
  cancel: () => void;
};

export function closingOf(w: ClosingWindow): Closing {
  // (the latest answer counts: one still waiting for a file, or saving, when another is given does nothing more)
  let turn = 0;
  // (the tabs let go of, each as it was when that was said; whether an answer was given; whether a file was waited for)
  const letGo = new Map<string, Goes>();
  // (those of them whose jobs were stopped since: their steps say so, and that is nothing new)
  const stopped = new Set<string>();
  let answered = false;
  let waited = false;
  // (what Meno was told of giving up what is being written: one after another, so that what was said last holds)
  let givenUp = false;
  let told = Promise.resolve();
  const giveUp = (yes: boolean) => {
    if (yes === givenUp) return told;
    givenUp = yes;
    return (told = told.then(() => w.giveUp(yes)));
  };
  /** Another turn: leaving at once, said before it, taken back. */
  const next = () => {
    void giveUp(false);
    return ++turn;
  };
  // (while the question stands: a file it says is still being saved that then is not is a question of its own, which names it)
  let stands: ReturnType<typeof watchUnwritten> | undefined;
  // (and one whose name was still asked for as it came up, saved since, or given to its Office document since: with nothing left to ask about, Meno goes on to close, as asked)
  let savedSince: (() => void) | undefined;
  const show = (what: "ask" | "wait" | null, anew = false) => {
    if (what === "ask") {
      stands ??= watchUnwritten(() => show("ask", true));
      savedSince ??= w.watch(goOn);
    } else {
      stands = void stands?.stop();
      savedSince = void savedSince?.();
    }
    w.show(what, anew);
  };
  const goOn = () => {
    if (!stands || open().length) return;
    const mine = next();
    show(null);
    void leave(answered ? "saved" : "none", mine);
  };
  /** What is still to be asked about: what would go and was not let go of - where only its jobs went on, not once Meno is closing for all else. */
  const open = () =>
    w.goes().filter((g) => {
      const then = letGo.get(g.id);
      if (then && (!then.since || then.since.written()) && (w.nothingNew(then, g) || (stopped.has(g.id) && w.onlyStopped(then, g)))) return false;
      return !g.had || !(g.since !== undefined || waited || answered);
    });
  const about = (): About => ({ tabs: open(), again: answered, unwritten: stands?.now() ?? [] });
  /** Whether tab `id` was let go of whole, what a save of it would have written with it. */
  const letGoWhole = (id: string) => letGo.has(id) && !letGo.get(id)!.since && !letGo.get(id)!.onlyUnsent;
  const leave = async (how: "none" | "discarded" | "saved", mine: number): Promise<void> => {
    // (a save that asks something by now is being written no more: it is still to be, where what was changed since it began alone was let go of)
    if (namesBeingWritten().length || [...letGo.values()].some((g) => g.since && !g.since.written())) {
      const shown = setTimeout(() => turn === mine && show("wait"), WAIT_SHOWN_AFTER_MS);
      const end = await allWritten(letGoWhole);
      clearTimeout(shown);
      if (turn !== mine) return;
      if (end.how !== "written") {
        show(null);
        w.left("unsaved");
        return w.kept(end);
      }
      waited = true;
    }
    // (changed since, or a job begun: nobody was asked about that yet, whatever was answered about the rest)
    if (open().length) return show("ask", true);
    if (letGo.size) {
      // (one let go of and saved since: its file names the jobs it runs, and they go on)
      const gone = w.goes().filter((g) => letGo.has(g.id) && (!g.had || letGo.get(g.id)!.had));
      const stops = gone.filter((g) => !g.onlyUnsent).map((g) => g.id);
      await w.stopJobs(stops);
      if (turn !== mine) return;
      for (const id of stops) stopped.add(id);
      // (changed while they were being stopped, a tab let go of too: nobody was asked about that; a file begun to be written then is waited for)
      if (open().length) return show("ask", true);
      if (namesBeingWritten().length) return leave(how, mine);
    }
    show(null);
    await w.left(how);
  };
  return {
    asked: () => {
      const mine = next();
      letGo.clear();
      stopped.clear();
      answered = waited = false;
      if (open().length) show("ask");
      else void leave("none", mine);
    },
    about,
    discard: async ({ tabs } = about()) => {
      const mine = next();
      answered = true;
      for (const g of tabs) {
        letGo.set(g.id, g);
        stopped.delete(g.id);
      }
      show(null);
      await leave("discarded", mine);
    },
    save: async ({ tabs } = about()) => {
      const mine = next();
      answered = true;
      show(null);
      for (const g of tabs) {
        const saved = g.onlyUnsent || (await w.save(g.id));
        if (turn !== mine) return;
        if (!saved) return void w.left("unsaved");
        // (its messages not sent are in no file, saved or not: let go of, as the question said)
        if (g.unsent?.length) letGo.set(g.id, { ...g, jobs: [], since: undefined, onlyUnsent: true });
        else letGo.delete(g.id);
      }
      await leave("saved", mine);
    },
    atOnce: async () => {
      const mine = next();
      await giveUp(true);
      if (turn !== mine) return;
      await w.stopJobs(w.unsaved());
      if (turn !== mine) return;
      show(null);
      await w.left("discarded");
    },
    cancel: () => {
      next();
      show(null);
      w.left("cancelled");
    },
  };
}

/** The files being written, as a sentence begins with them: one by its name, more by their number. */
export const writingSaid = (names: readonly string[]): string => (names.length === 1 ? `${names[0]} is` : `${names.length} files are`);

/** Said with the question about changes no save has, where a file is still being written. */
export const stillSaved = (names: readonly string[]): string => `${writingSaid(names)} still being saved: Meno closes once ${names.length === 1 ? "it is" : "they are"}.`;

/** Said before the question, of the files that came not to be written as it stood: lost; or, where all of them do, their saves asking something first. */
export function unwrittenSaid(files: readonly Unwritten[]): string {
  if (!files.length) return "";
  const one = files.length === 1;
  const which = one ? files[0].name : `${files.length} files`;
  if (!files.every((f) => f.asks)) return `${which} ${one ? "was" : "were"} not saved. `;
  return `${which} ${one ? "is not saved yet: its save asks" : "are not saved yet: their saves ask"} something first. `;
}

/** What becomes of `jobs` running jobs where their tabs are let go, as the question ends; `they`: who runs them. */
export const jobsSaid = (jobs: number, they: "it is" | "they are"): string => (jobs ? `, and stops the ${jobs === 1 ? "job" : `${jobs} jobs`} ${they} running - saved first, ${jobs === 1 ? "it goes" : "they go"} on` : "");

/** Said of messages typed and not sent, where the page they are typed on is closed. */
export const unsentSaid = (n: number): string => (n === 1 ? "A message not sent is lost." : `${n} messages not sent are lost.`);

/** The question as the window closes: everything that would go - `label`, a tab's name -, the files that came not to be written, and those still being written, `names`. */
export function closingSaid({ tabs: all, again, unwritten }: About, label: (id: string) => string, names: readonly string[]): string {
  const tabs = all.filter((g) => !g.onlyUnsent);
  const unsent = all.reduce((n, g) => n + (g.unsent?.length ?? 0), 0);
  const after = `${unsent ? ` ${unsentSaid(unsent)}` : ""}${names.length ? ` ${stillSaved(names)}` : ""}`;
  if (!tabs.length && unsent) return `${unwrittenSaid(unwritten)}${after.trimStart()}`;
  const since = tabs.flatMap((g) => (g.since ? [g.since.name] : []));
  const jobs = tabs.reduce((n, g) => n + g.jobs.length, 0);
  const whose = since.length === 1 ? `${since[0]} since its save` : `${since.length} files since their saves`;
  const one = tabs.length === 1 && (again || since.length > 0);
  const what = again
    ? `${one ? `${label(tabs[0].id)} has` : "Some tabs have"} changed since you were asked, and that has not been saved.`
    : since.length && since.length === tabs.length
      ? `What was changed in ${whose} began has not been saved.`
      : `Some tabs have changes that have not been saved${since.length ? `, among them what was changed in ${whose} began` : ""}.`;
  const it = again || (since.length > 0 && since.length === tabs.length);
  return `${unwrittenSaid(unwritten)}${what} Closing the window throws ${it ? "it" : "them"} away${jobsSaid(jobs, one ? "it is" : "they are")}.${after}`;
}

/** The question as one tab closes: its changes - or what was changed after it was asked (`again`), as it was saved or its jobs were stopped - and the jobs it runs. */
export const tabClosingSaid = (jobs: number, again: boolean): string =>
  `${again ? "What was changed in it since you were asked has not been saved. Closing it throws that away" : "Its changes have not been saved. Closing it throws them away"}${jobsSaid(jobs, "it is")}.`;

/** What is asked as a tab closes, of what would go with it (`goes`): its changes, those alone since its save began, or since that was asked (`after`); or all of them, that save not written; and its messages not sent. */
export function tabGoesSaid(goes: Goes | undefined, jobs: number, after?: "asked" | "save" | "failed"): string {
  const unsent = goes?.unsent?.length ? unsentSaid(goes.unsent.length) : "";
  if (goes?.onlyUnsent) return unsent;
  const changes =
    after === "failed"
      ? `It was not saved. Closing it throws its changes away${jobsSaid(jobs, "it is")}.`
      : after === "save" || (goes?.since && !after)
        ? `What was changed in it since its save began has not been saved. Closing it throws that away${jobsSaid(jobs, "it is")}.`
        : tabClosingSaid(jobs, after === "asked");
  return `${changes}${unsent && ` ${unsent}`}`;
}

/** Said while a tab waits for its save: what comes of closing it at once. */
export const TAB_WAIT_SAID = "Its tab closes by itself as soon as it is saved. Close it now, and the save goes on, but nothing says so if it fails: the changes are lost then.";

/** Said while a file is waited for: what comes of leaving at once - `changes`, whether a tab holds changes not saved; `jobs`, how many jobs such a tab runs. */
export function waitSaid(names: readonly string[], changes: boolean, jobs: number): string {
  const one = names.length === 1;
  const lost = changes ? ", and the changes since are lost" : "";
  const stopped = jobs ? ` ${jobs === 1 ? "The job running is" : `The ${jobs} jobs running are`} stopped.` : "";
  const given = one ? "the save is given up: unless it is just ending, the file stays as it was" : "the saves are given up: unless they are just ending, the files stay as they were";
  return `Meno closes by itself as soon as ${one ? "it is" : "they are"} saved. Leave at once, and ${given}${lost}.${stopped}`;
}
