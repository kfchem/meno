/**
 * Whether any tab has work not saved, told to the app (macOS; src-tauri/src/quitask.rs)
 * so that a quit from the system - Cmd+Q, the Dock, a log out - asks the
 * window's question only when there is something to lose, and otherwise
 * goes at once. Tabs of a structure held for another program's document
 * (Office) are not counted, as the window's own close does not count them.
 */
import { invoke } from "@tauri-apps/api/core";

export function anyUnsavedTab(tabs: ReadonlyArray<{ dirty: boolean | undefined; office: boolean }>): boolean {
  return tabs.some((t) => !!t.dirty && !t.office);
}

/** Tells the app whether any tab has unsaved work. An app that does not take it is as it was. */
export function tellUnsavedWork(unsaved: boolean, send: typeof invoke = invoke): void {
  void send("unsaved_state", { unsaved }).catch(() => {});
}
