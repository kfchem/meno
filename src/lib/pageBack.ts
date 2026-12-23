/**
 * The window's page stopped under Meno and started again
 * (docs/ARCHITECTURE.md, *When the page stops*; src-tauri/src/pagestop.rs).
 * What the app cannot know by itself the page tells it as it goes - the
 * workspace file being saved, by its name, its write sent with the token
 * the app gave that save, and the files its tabs hold or that it is
 * opening, to be opened again - and the page started again is told, once,
 * what came of the chemist's work, in words the app makes: at once, and,
 * where a save was still being written, once that save has ended. That the
 * files are open again it says only once it has opened every one of them.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { savedPaths } from "./doc/savers";

type Send = (command: string, args: Record<string, unknown>) => Promise<unknown>;
const send: Send = (command, args) => invoke(command, args);

/** The last list of files told, so that the same list is not told again; and how many have been, each list sent with its number. */
let told: string | undefined;
let lists = 0;
/** This page, among those the window has had: a page started again after one stopped counts its lists anew. */
const page = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** The files being opened: read, no tab holding them yet. */
const opening = new Set<string>();

/** What came of each file opened, by its path as it was given: whether it is open. And what waits to hear of one. */
const outcomes = new Map<string, boolean>();
const waiting = new Set<() => void>();

/**
 * The files the window's tabs hold now (lib/doc/savers), and those it is
 * opening, told to the app where they changed. None before the first is
 * not told: a page started again holds nothing as it comes up, and the app
 * has what is to come back.
 */
export function tellOpenFiles(paths: readonly string[] = savedPaths(), to: Send = send): void {
  const all = [...new Set([...paths, ...opening])];
  const key = JSON.stringify(all);
  if (key === told || (told === undefined && !all.length)) return;
  told = key;
  void to("page_files", { paths: all, told: ++lists, page }).catch(() => {});
}

/** The last part of `path`, as a file's name. */
const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** The saves under way, each its file's name and the token the app gave it. */
const saves = new Set<{ name: string; token: number }>();

/** The token a document written to `path` is sent with: that of the save under way of a file of its name, if one is. */
export function saveTokenFor(path: string): number | undefined {
  const name = nameOf(path);
  for (const s of saves) if (s.name === name) return s.token;
  return undefined;
}

/**
 * `save` - a workspace written to `path` - with the app told of it: its
 * file's name as it begins (the token it gives the save sent with its
 * write: lib/io/writeDocument), and that it ended as it ends, however it
 * ends; then the files the tabs hold, as the save may have moved one.
 */
export async function whileSaving<T>(path: string, save: () => Promise<T>, to: Send = send): Promise<T> {
  const token = (await to("page_saving", { name: nameOf(path) }).catch(() => null)) as number | null;
  const held = typeof token === "number" ? { name: nameOf(path), token } : null;
  if (held) saves.add(held);
  try {
    return await save();
  } finally {
    if (held) {
      saves.delete(held);
      void to("page_saved", { token: held.token }).catch(() => {});
    }
    tellOpenFiles(undefined, to);
  }
}

/** What the page is to say after a stop: `words` at once, and `opened` once each of `files` is open. */
export type Back = { words: string; files: string[]; opened: string | null };

/**
 * What the page is to say as it comes up: the app's words, where this page
 * was started again after the one before it stopped - asked once, and the
 * app gives them once; none at any other start, nor where the app cannot be
 * asked. `later`: what it says once a save that was being written has
 * ended.
 */
export async function cameBack(to: Send = send, later = false): Promise<Back | null> {
  return ((await to(later ? "page_came_back_later" : "page_came_back", {}).catch(() => null)) as Back | null) ?? null;
}

/** Whether every one of `paths` is open, once each has been opened or could not be. */
export function allOpen(paths: readonly string[]): Promise<boolean> {
  return new Promise((done) => {
    const look = () => {
      if (!paths.every((p) => outcomes.has(p))) return;
      waiting.delete(look);
      done(paths.every((p) => outcomes.get(p)));
    };
    waiting.add(look);
    look();
  });
}

/**
 * `say` given what the page is to say as it comes up (`cameBack`), where
 * there is anything; and what it is to say once a save being written has
 * ended, as the app says it has (`page-came-back`) - asked as it comes up
 * too, should that be told before this page listens. That files are open
 * again is said once they are, all of them: one that could not be read is
 * said so instead, as any file opened is. What stops it.
 */
export function sayCameBack(say: (words: string) => void, to: Send = send, hear: typeof listen = listen): () => void {
  const sayBack = ({ words, files, opened }: Back) => {
    say(words);
    if (opened) void allOpen(files).then((all) => all && say(opened));
  };
  // (one at a time, till the app has no more to say)
  const later = () =>
    void cameBack(to, true).then((back) => {
      if (!back) return;
      sayBack(back);
      later();
    });
  let gone = false;
  let stop: (() => void) | undefined;
  void cameBack(to).then((back) => {
    if (back) sayBack(back);
    // (asked after the first, so that what is said later comes after it)
    void hear("page-came-back", later)
      .then((unlisten) => (gone ? unlisten() : (stop = unlisten)))
      .then(later)
      .catch(() => {});
  });
  return () => {
    gone = true;
    stop?.();
  };
}

/**
 * Of the workspace files to open - picked in Open, dropped, double-clicked -
 * those to open now: the app holds back the file whose save was being
 * written as the page stopped, and opens it once that write has ended, as
 * saved. All of them where the app cannot be asked.
 */
export async function openableNow(paths: readonly string[], to: Send = send): Promise<string[]> {
  if (!paths.length) return [];
  const now = (await to("page_hold_opens", { paths: [...paths] }).catch(() => null)) as string[] | null;
  return Array.isArray(now) ? now : [...paths];
}

/**
 * `open` given the files of `paths` to open now (`openableNow`), asked
 * before any is read: one held back is read only once the write that held
 * it has ended, by the app - never as it was before. While they are being
 * opened they are among the files the page tells of (`tellOpenFiles`): it
 * may stop before a tab holds one. `open` gives those of them that are open.
 */
export async function openUnlessHeld(paths: readonly string[], open: (now: readonly string[]) => Promise<ReadonlySet<string>>, to: Send = send): Promise<void> {
  const now = await openableNow(paths, to);
  now.forEach((p) => opening.add(p));
  tellOpenFiles(undefined, to);
  let opened: ReadonlySet<string> = new Set();
  try {
    opened = await open(now);
  } finally {
    for (const p of now) {
      opening.delete(p);
      outcomes.set(p, opened.has(p));
    }
    tellOpenFiles(undefined, to);
    for (const look of [...waiting]) look();
  }
}
