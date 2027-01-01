/**
 * The files being written for the chemist, wherever they come from: a
 * workspace saved - from the moment its save begins, the time the page takes
 * to pack it with it - and a document exported. Kept for the whole window,
 * a closed tab's with the rest, so that Meno is not closed on one unsaid
 * (lib/doc/closing; docs/FILE-IO.md, *Save and Export*). While the chemist
 * is asked about a save, nothing is being written.
 */
import { useSyncExternalStore } from "react";
import { tabWritingTo } from "./savers";

/** What a save is given, to hand over what it asks the chemist: until that is answered, its file is not being written. */
export type Asking = <T>(answered: Promise<T>) => Promise<T>;

/**
 * A file being written: its path; the tab whose save it is, where it is one's; the tab it is written for (`of`) - the same, or, a
 * file's own writing within a tab's save, that tab's; the state of the tab that save writes, once it has read it; and whether it is
 * written.
 */
type One = { path: string; tab?: string; of?: string; asking: boolean; writes?: { state: unknown }; written: boolean };

const under = new Set<One>();
const told = new Set<() => void>();

/** A file that did not come to be written: its name, and the tab it was written for; `calledOff`, where it did not fail, but the chemist answered what its save asked so. */
type Loss = { path: string; name: string; tab?: string; calledOff: boolean };

/** The losses each `allWritten` under way has seen, less those made good since. */
const seen = new Set<Loss[]>();

const sameFile = (one: One, l: Loss) => one.path === l.path || (l.tab !== undefined && one.of === l.tab);

/** The names shown, each once: the same list till it changes. */
let names: readonly string[] = [];

const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

function changed(): void {
  const now = [...new Set([...under].filter((w) => !w.asking).map((w) => nameOf(w.path)))];
  if (now.length !== names.length || now.some((n, i) => n !== names[i])) names = now;
  for (const tell of [...told]) tell();
}

/** `write`, which writes the file at `path` - the save of tab `tab`, where it is one -, noted as being written until it has ended, but while it asks. One that throws, or gives false, did not write it. */
export async function beingWritten<T>(path: string, write: (asking: Asking) => Promise<T>, tab?: string): Promise<T> {
  // (a tab's save writes its file within it: that tab's too, though the writing inside ends first)
  const of = tab ?? tabWritingTo(path) ?? [...under].find((w) => w.path === path && w.tab !== undefined)?.tab;
  const one: One = { path, tab, of, asking: false, written: false };
  under.add(one);
  changed();
  let calledOff = false;
  try {
    const done = await write(async (answered) => {
      one.asking = true;
      changed();
      try {
        return await answered;
      } finally {
        one.asking = false;
        changed();
      }
    });
    one.written = done !== false;
    calledOff = !one.written;
    return done;
  } finally {
    under.delete(one);
    for (const lost of seen) {
      // (one lost and then written after all - the save made again, or asked for once more - is lost no longer)
      if (one.written) lost.splice(0, lost.length, ...lost.filter((l) => !sameFile(one, l)));
      else lost.push({ path, name: nameOf(path), tab: of, calledOff });
    }
    changed();
  }
}

/** The names of the files being written now, each once. */
export const namesBeingWritten = (): readonly string[] => names;

/** The tabs whose saves are being written now. */
export const tabsBeingWritten = (): Set<string> => new Set([...under].flatMap((w) => (w.asking || w.tab === undefined ? [] : [w.tab])));

/** Notes the state of tab `tab` that its save under way writes: what is changed after it is in no file. */
export function tabWrites(tab: string | undefined, state: unknown): void {
  if (tab === undefined) return;
  for (const w of under) if (w.tab === tab) w.writes = { state };
  changed();
}

/** A tab's save under way: the file's name; the state it writes - none yet, where it has still to read it; and, asked at any time later, whether it came to be written. */
export type SaveUnderWay = { name: string; writes?: { state: unknown }; written: () => boolean };

/** Tab `tab`'s save, where one is being written now. */
export function saveUnderWay(tab: string): SaveUnderWay | undefined {
  const one = [...under].find((w) => w.tab === tab && !w.asking);
  return one && { name: nameOf(one.path), writes: one.writes, written: () => one.written };
}

/** How the files being written came out: all written; one that was not, the first of them; or one's save - tab `tab`'s - asks the chemist something first. */
export type Ended = { how: "written" } | { how: "lost"; name: string; tab?: string } | { how: "asks"; tab?: string };

/**
 * Resolved once nothing is being written any more - or as soon as one of them was not written, nor is being written again, or asks.
 * What the save of a tab let go of (`letGo`) asks, and how that is answered, holds nothing. With `only`, the files of that tab's
 * saves alone.
 */
export function allWritten(letGo: (tab: string) => boolean = () => false, only?: string): Promise<Ended> {
  const lost: Loss[] = [];
  seen.add(lost);
  return new Promise((done) => {
    const end = (how: Ended) => {
      told.delete(look);
      seen.delete(lost);
      done(how);
    };
    const waited = () => [...under].filter((w) => (only === undefined || w.of === only) && !(w.asking && w.tab !== undefined && letGo(w.tab)));
    const gone = () => lost.find((l) => (only === undefined || l.tab === only) && !(l.calledOff && l.tab !== undefined && letGo(l.tab)) && ![...under].some((w) => sameFile(w, l)));
    const look = () => {
      const asks = waited().find((w) => w.asking);
      if (asks) return end({ how: "asks", tab: asks.tab });
      if (waited().length && !gone()) return;
      // (a save that waited its turn begins as the one before it ends, and one that failed may be made again: looked at again once it has had that moment - lib/doc/saveTurns)
      setTimeout(() => {
        const l = gone();
        if (l) end({ how: "lost", name: l.name, tab: l.tab });
        else if (!waited().length) end({ how: "written" });
      }, 0);
    };
    told.add(look);
    look();
  });
}

/** A file that is not being written though its save began: lost, and not being made again; or its save asks the chemist something first (`asks`). */
export type Unwritten = { name: string; asks: boolean };

/** Watches, till `stop`, for files that come not to be written: `now`, those there are; `tell`, called at once as there is another. */
export function watchUnwritten(tell: () => void): { now: () => Unwritten[]; stop: () => void } {
  const lost: Loss[] = [];
  const found = () => {
    const files = new Map<string, Unwritten>();
    for (const l of lost) if (![...under].some((w) => sameFile(w, l))) files.set(l.tab ?? l.path, { name: l.name, asks: false });
    for (const w of under) if (w.asking) files.set(w.of ?? w.path, { name: nameOf(w.path), asks: true });
    return files;
  };
  let was = found();
  const look = () => {
    const is = found();
    const another = [...is.keys()].some((file) => !was.has(file));
    was = is;
    if (another) tell();
  };
  seen.add(lost);
  told.add(look);
  return { now: () => [...found().values()], stop: () => void (seen.delete(lost), told.delete(look)) };
}

/** `tell` called as a file begins or ends being written, or comes to ask something, till what it gives is called. */
export const watchWriting = (tell: () => void): (() => void) => {
  told.add(tell);
  return () => void told.delete(tell);
};

/** `namesBeingWritten`, as it changes. */
export const useNamesBeingWritten = (): readonly string[] => useSyncExternalStore(watchWriting, namesBeingWritten, namesBeingWritten);
