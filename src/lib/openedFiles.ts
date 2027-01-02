/**
 * Workspace files opened from outside Meno - a .meno double-clicked, or
 * dropped on Meno's icon (docs/FILE-IO.md, *Opening a workspace file from
 * the system*). The app keeps each until the page takes it, and says when
 * there are some (src-tauri/src/opened.rs); the page takes them as it
 * comes up, and again each time it is told.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

const ask = () => invoke<string[]>("opened_files");

/** What was asked for before the page was drawn (`askOpenedFiles`), till it is taken: the app gives each file once. */
let early: Promise<string[]> | null = null;

/** The files Meno was started with asked for, before anything is drawn (startUp): known there, and kept for `takeOpenedFiles` to take. */
export function askOpenedFiles(from: () => Promise<string[]> = ask): Promise<string[]> {
  early = from();
  return early;
}

/** The files opened from outside that the page has not taken: taken - first those asked for before it was drawn. */
export function takeOpenedFiles(from: () => Promise<string[]> = ask): Promise<string[]> {
  const first = early;
  early = null;
  return first ?? from();
}

/**
 * `open` given each lot of files opened from outside: those opened before
 * the page was up at once, then each lot as the app says there is one -
 * and, as soon as it hears the app, any that came before it did.
 * `known`: told once the first lot is known - handed to `open`, or found to
 * be none, or not to be had. What stops it.
 */
export function watchOpenedFiles(open: (paths: string[]) => void, take: () => Promise<string[]> = () => takeOpenedFiles(), hear: typeof listen = listen, known: () => void = () => {}): () => void {
  const now = () =>
    take()
      .then((paths) => {
        if (paths.length) open(paths);
      })
      .catch(() => {});
  void now().finally(known);
  let gone = false;
  let stop: (() => void) | undefined;
  void hear("opened-files", () => void now())
    .then((unlisten) => {
      if (gone) return unlisten();
      stop = unlisten;
      void now();
    })
    .catch(() => {});
  return () => {
    gone = true;
    stop?.();
  };
}
