/**
 * The window's page stopped under Meno and started again
 * (docs/ARCHITECTURE.md, *When the page stops*; src-tauri/src/pagestop.rs).
 * What the app cannot know by itself the page tells it as it goes - the
 * workspace file being saved, by its name, its write sent with the token
 * the app gave that save, and the files its tabs hold, to be opened again -
 * and the page started again is told, once, what came of the chemist's
 * work, in words the app makes: at once, and, where a save was still being
 * written, once that save has ended. That the files are open again it says
 * only once it has opened every one of them.
 */
import { beingWritten } from "./doc/beingWritten";
import { savedPaths } from "./doc/savers";
import { targetOf } from "./io/chosen";
import { platform } from "./platform";
import type { Files } from "./platform/types";

/** The app as it is told and asked (lib/platform `files`); none where the shell does not outlive a page that stops. */
type App = Pick<Files, "tabsHold" | "saving" | "saved" | "cameBack" | "onCameBack" | "holdOpens"> | null;
const app = (): App => platform().files;

/** The last list of files told, so that the same list is not told again; and how many have been, each list sent with its number. */
let told: string | undefined;
let lists = 0;
/** This page, among those the window has had: a page started again after one stopped counts its lists anew. */
const page = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** What came of each file opened, by its path as it was given: whether it is open. And what waits to hear of one. */
const outcomes = new Map<string, boolean>();
const waiting = new Set<() => void>();

/**
 * The files the window's tabs hold now (lib/doc/savers), told to the app
 * where they changed - with those this page has tried to open: the app keeps
 * what it gave to be opened again till then.
 */
export function tellOpenFiles(paths: readonly string[] = savedPaths(), to: App = app()): void {
  const tried = [...outcomes.keys()];
  const key = JSON.stringify([paths, tried]);
  if (key === told) return;
  told = key;
  void to?.tabsHold?.({ files: paths.map(targetOf), tried: tried.map(targetOf), told: ++lists, page }).catch(() => {});
}

/** The last part of `path`, as a file's name. */
const nameOf = (path: string) => path.split(/[\\/]/).pop() || path;

/** The saves under way, each its file's path and the token the app gave it. */
const saves = new Set<{ path: string; token: number }>();

/**
 * The token a document written to `path` is sent with: that of the save
 * under way of that file, if one is - or, its path written otherwise there,
 * of a file of its name.
 */
export function saveTokenFor(path: string): number | undefined {
  const under = [...saves];
  return (under.find((s) => s.path === path) ?? under.find((s) => nameOf(s.path) === nameOf(path)))?.token;
}

/**
 * `save` - a workspace written to `path` - with the app told of it: its
 * file's name as it begins (the token it gives the save sent with its
 * write: lib/io/writeDocument), and that it ended as it ends, however it
 * ends; then the files the tabs hold, as the save may have moved one.
 */
export async function whileSaving<T>(path: string, save: () => Promise<T>, to: App = app()): Promise<T> {
  const token = (await to?.saving?.(nameOf(path)).catch(() => null)) ?? null;
  const held = typeof token === "number" ? { path, token } : null;
  if (held) saves.add(held);
  try {
    return await save();
  } finally {
    if (held) {
      saves.delete(held);
      void to?.saved?.(held.token).catch(() => {});
    }
    tellOpenFiles(undefined, to);
  }
}

/**
 * What the page is to say after a stop: `words` at once, and `opened` once each of `files` is open. `waits`: the saves the page before it
 * left still being written; `ended`: the one of them whose end the words say, and whether its file is known to be written.
 */
export type Back = { words: string; files: string[]; opened: string | null; waits?: { token: number; path: string }[]; ended?: { token: number; written: boolean } | null };

/** The saves of a page before this one still being written, by their tokens: each told how it ended. */
const left = new Map<number, (written: boolean) => void>();

/** The saves `back` names noted as files being written, as this page's own are, till each has ended: Meno is not closed on one unsaid (lib/doc/closing). */
function noteWrites({ waits, ended }: Back): void {
  for (const { token, path } of waits ?? []) void beingWritten(path, () => new Promise<boolean>((end) => left.set(token, end)));
  if (!ended) return;
  left.get(ended.token)?.(ended.written);
  left.delete(ended.token);
}

/**
 * What the page is to say as it comes up: the app's words, where this page
 * was started again after the one before it stopped - asked once, and the
 * app gives them once; none at any other start, nor where the app cannot be
 * asked. `later`: what it says once a save that was being written has
 * ended.
 */
export async function cameBack(to: App = app(), later = false): Promise<Back | null> {
  return (await to?.cameBack?.(later).catch(() => null)) ?? null;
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
export function sayCameBack(say: (words: string) => void, to: App = app()): () => void {
  const sayBack = (back: Back) => {
    const { words, files, opened } = back;
    noteWrites(back);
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
    void to?.onCameBack?.(later)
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
export async function openableNow(paths: readonly string[], to: App = app()): Promise<string[]> {
  if (!paths.length) return [];
  const now = (await to?.holdOpens?.(paths.map(targetOf)).catch(() => null)) as unknown as string[] | null | undefined;
  return Array.isArray(now) ? now : [...paths];
}

/**
 * `open` given the files of `paths` to open now (`openableNow`), asked
 * before any is read: one held back is read only once the write that held
 * it has ended, by the app - never as it was before. `open` gives those of
 * them that are open.
 */
export async function openUnlessHeld(paths: readonly string[], open: (now: readonly string[]) => Promise<ReadonlySet<string>>, to: App = app()): Promise<void> {
  const now = await openableNow(paths, to);
  let opened: ReadonlySet<string> = new Set();
  try {
    opened = await open(now);
  } finally {
    for (const p of now) outcomes.set(p, opened.has(p));
    tellOpenFiles(undefined, to);
    for (const look of [...waiting]) look();
  }
}
