/**
 * The files being written for the chemist, wherever they come from: a
 * workspace saved - from the moment its save begins, the time the page takes
 * to pack it with it - and a document exported. Kept for the whole window,
 * a closed tab's with the rest, so that Meno is not closed on one unsaid
 * (lib/doc/closing; docs/FILE-IO.md, *Save and Export*). While the chemist
 * is asked about a save, nothing is being written.
 */
import { useSyncExternalStore } from "react";

/** What a save is given, to hand over what it asks the chemist: until that is answered, its file is not being written. */
export type Asking = <T>(answered: Promise<T>) => Promise<T>;

/** A file being written: its path, and the tab whose save it is, where it is one's. */
type One = { path: string; tab?: string; asking: boolean };

const under = new Set<One>();
const told = new Set<() => void>();

/** The last that did not come to be written, and how many did not since Meno started. */
let lost: { name: string; tab?: string } | undefined;
let losses = 0;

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
  const one: One = { path, tab, asking: false };
  under.add(one);
  changed();
  let written = false;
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
    written = done !== false;
    return done;
  } finally {
    under.delete(one);
    if (!written) {
      // (a tab's save writes its file within it: that tab's, though the writing inside ends first)
      lost = { name: nameOf(path), tab: tab ?? [...under].find((w) => w.path === path && w.tab !== undefined)?.tab };
      losses++;
    }
    changed();
  }
}

/** The names of the files being written now, each once. */
export const namesBeingWritten = (): readonly string[] => names;

/** The tabs whose saves are being written now. */
export const tabsBeingWritten = (): Set<string> => new Set([...under].flatMap((w) => (w.asking || w.tab === undefined ? [] : [w.tab])));

/** How the files being written came out: all written; one that was not, the first of them; or one's save asks the chemist something first. */
export type Ended = { how: "written" } | { how: "lost"; name: string; tab?: string } | { how: "asks" };

/** Resolved once nothing is being written any more - or as soon as one of them was not written, or asks. */
export function allWritten(): Promise<Ended> {
  const before = losses;
  return new Promise((done) => {
    const end = (how: Ended) => {
      told.delete(look);
      done(how);
    };
    const look = () => {
      if (losses !== before && lost) return end({ how: "lost", ...lost });
      if ([...under].some((w) => w.asking)) return end({ how: "asks" });
      if (under.size) return;
      // (a save that waited its turn begins as the one before it ends: looked at again once it has had that moment - lib/doc/saveTurns)
      setTimeout(() => {
        if (told.has(look) && !under.size) end(losses !== before && lost ? { how: "lost", ...lost } : { how: "written" });
      }, 0);
    };
    told.add(look);
    look();
  });
}

const watch = (tell: () => void) => {
  told.add(tell);
  return () => void told.delete(tell);
};

/** `namesBeingWritten`, as it changes. */
export const useNamesBeingWritten = (): readonly string[] => useSyncExternalStore(watch, namesBeingWritten, namesBeingWritten);
