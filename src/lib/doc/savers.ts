import { truePath } from "../io/truePath";

/**
 * What saves each tab that can be saved, by the tab's id: set by the tab's
 * view while it is there, so that closing a tab - or the window - with
 * unsaved changes can offer to save it first. Each resolves true once the
 * tab is saved, false where the chemist did not say where, or it failed.
 */
const savers = new Map<string, () => Promise<boolean>>();

/** Sets what saves tab `id`; the function returned takes it away again. */
export function setSaver(id: string, save: () => Promise<boolean>): () => void {
  savers.set(id, save);
  return () => {
    if (savers.get(id) === save) savers.delete(id);
  };
}

/** What saves tab `id`, if it can be saved. */
export function saverOf(id: string): (() => Promise<boolean>) | undefined {
  return savers.get(id);
}

/**
 * What saves each tab that can be saved under a name asked for (Save As…), by the tab's id: set as `setSaver` is, so that the save
 * icon's menu, at the top right, saves the tab in front so, as Shift+Ctrl/Cmd+S does.
 */
const saversAs = new Map<string, () => Promise<boolean>>();

/** Sets what saves tab `id` under a name asked for; the function returned takes it away again. */
export function setSaverAs(id: string, saveAs: () => Promise<boolean>): () => void {
  saversAs.set(id, saveAs);
  return () => {
    if (saversAs.get(id) === saveAs) saversAs.delete(id);
  };
}

/** What saves tab `id` under a name asked for, if it can be saved. */
export function saverAsOf(id: string): (() => Promise<boolean>) | undefined {
  return saversAs.get(id);
}

/**
 * What sends each tab opened from an Office document to that alone, by the tab's id: set as `setSaver` is, asked for as the tab closes -
 * none, where the tab has no file of its own, its save being just that. Its file is then written only where the chemist says so.
 */
const documentSends = new Map<string, () => (() => Promise<boolean>) | undefined>();

/** Sets what sends tab `id` to its document alone; the function returned takes it away again. */
export function setDocumentSend(id: string, make: () => (() => Promise<boolean>) | undefined): () => void {
  documentSends.set(id, make);
  return () => {
    if (documentSends.get(id) === make) documentSends.delete(id);
  };
}

/** What sends tab `id` to its document alone, where it has a file of its own besides. */
export function documentSendOf(id: string): (() => Promise<boolean>) | undefined {
  return documentSends.get(id)?.();
}

/**
 * What writes the slides of each tab's talk to a PDF, by the tab's id: set as `setSaver` is, asked for as the save icon's menu
 * opens - none, where the tab holds no slides then.
 */
const slidesPdfs = new Map<string, () => (() => void) | undefined>();

/** Sets what writes tab `id`'s slides to a PDF; the function returned takes it away again. */
export function setSlidesPdf(id: string, make: () => (() => void) | undefined): () => void {
  slidesPdfs.set(id, make);
  return () => {
    if (slidesPdfs.get(id) === make) slidesPdfs.delete(id);
  };
}

/** What writes tab `id`'s slides to a PDF, where it holds any now. */
export function slidesPdfOf(id: string): (() => void) | undefined {
  return slidesPdfs.get(id)?.();
}

/**
 * Where each tab's workspace is saved, by the tab's id (its `savedPath`):
 * set by the tab's view as `setSaver` is, so that a workspace file opened
 * again - pasted, dropped, double-clicked, picked in Open - brings forward
 * the tab that holds it, rather than a second tab whose Save and the first
 * one's overwrite each other.
 */
const paths = new Map<string, () => string | null>();

/** Sets where tab `id` is saved, as it is read when asked; the function returned takes it away again. */
export function setSavedPathOf(id: string, path: () => string | null): () => void {
  paths.set(id, path);
  return () => {
    if (paths.get(id) === path) paths.delete(id);
  };
}

/**
 * Where each tab's save is being written, by the tab's id: the file's one
 * true path, from the moment no other tab is found to hold it until the
 * tab holds it as saved - so that, while it is written, that file is held
 * by that tab as much as one it was saved to.
 */
const writing = new Map<string, { path: string }>();

/** Marks tab `id`'s save as being written to `path`, a file's one true path; the function returned unmarks it - never a later mark. */
export function writingTo(id: string, path: string): () => void {
  const mark = { path };
  writing.set(id, mark);
  return () => {
    if (writing.get(id) === mark) writing.delete(id);
  };
}

/** The tab whose save is being written to `path`, a file's one true path, if one's is. */
export const tabWritingTo = (path: string): string | undefined => [...writing].find(([, mark]) => mark.path === path)?.[0];

/**
 * The tab of `tabs` that holds the workspace saved at `path`, if one does:
 * where its view says it is saved, or - its view not yet there, as a tab
 * just opened - the path it was opened from (`openedFrom`); or where its
 * save is being written (`writingTo`).
 *
 * Each is a file's one true path (lib/io/truePath), so that one file is
 * one path however it was reached: a workspace's tab is opened with it -
 * a file opened from outside Meno, dropped or pasted has it from the app
 * (src-tauri/src/opened.rs), one picked in Open's dialog is given it
 * (`openEachOnce`) - and a save leaves it where it saved (fileActions,
 * `writtenWhere`); `path` is asked about by it. They are compared exactly:
 * where the file system tells case apart, two paths that differ in case
 * alone are two files, and the one true path has already made one file's
 * paths one.
 */
export function tabHolding(path: string, tabs: readonly { id: string; openedFrom?: string }[]): string | undefined {
  return tabs.find((t) => writing.get(t.id)?.path === path || (paths.has(t.id) ? paths.get(t.id)!() : t.openedFrom) === path)?.id;
}

/** A tab as the window lists it: its id, the path it was opened from, and its label, as the tab bar shows it. */
export type ListedTab = { id: string; openedFrom?: string; label: string };

/** The window's tabs, as they are when asked: set by the window (App), none till it is there. */
let listed: () => readonly ListedTab[] = () => [];

/** Sets what lists the window's tabs; the function returned takes it away again. */
export function setTabsListed(list: () => readonly ListedTab[]): () => void {
  listed = list;
  return () => {
    if (listed === list) listed = () => [];
  };
}

/** The label of tab `id`, as the tab bar shows it, where the window lists it. */
export const tabLabel = (id: string): string | undefined => listed().find((t) => t.id === id)?.label;

/**
 * The label of the tab - other than `own`, the tab asking - that holds the
 * workspace saved at `path`, a file's one true path (`tabHolding`), if one
 * does: a Save As there would write the file that tab saves to, and its
 * next save would overwrite it unseen (fileActions, `writtenWhere`).
 */
export function heldElsewhere(path: string, own: string | undefined, tabs: readonly ListedTab[] = listed()): string | undefined {
  const others = tabs.filter((t) => t.id !== own);
  const held = tabHolding(path, others);
  return held === undefined ? undefined : others.find((t) => t.id === held)?.label;
}

/**
 * The files the window's tabs are tied to, as they are now: each tab's, where
 * its view says it is saved - or else the file it was opened from, its view
 * not yet there or not yet knowing it (a workspace's file is taken into its
 * store a moment after its tab is made) - those that have one, each once.
 */
export function savedPaths(tabs: readonly ListedTab[] = listed()): string[] {
  const tied = tabs.map((t) => (paths.has(t.id) ? paths.get(t.id)!() : null) ?? t.openedFrom).filter((p): p is string => !!p);
  return [...new Set(tied)];
}

/**
 * Workspace files found to open, each in a tab of its own, by its one true
 * path (`truePathOf`): one a tab already holds - however its path was
 * written, in another case, through a link - brings that tab forward
 * (`bring`), never a second tab whose saves and the first one's overwrite
 * each other; the rest are opened (`open`), named and to be saved as
 * their files are.
 */
export async function openEachOnce<W extends { name: string; path: string }>(
  found: readonly W[],
  tabs: () => readonly { id: string; openedFrom?: string }[],
  bring: (id: string) => void,
  open: (w: W) => void,
  truePathOf: (path: string) => Promise<string> = truePath,
): Promise<void> {
  for (const w of found) {
    const path = await truePathOf(w.path);
    const held = tabHolding(path, tabs());
    if (held) bring(held);
    else open({ ...w, name: path.split(/[\\/]/).pop() || w.name, path });
  }
}

