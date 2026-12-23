/**
 * Whether any tab has work not saved, or a file is being written, told to the app (macOS; src-tauri/src/quitask.rs)
 * so that a quit from the system - Cmd+Q, the Dock, a log out - asks the
 * window's question only when there is something to lose, and otherwise
 * goes at once. Tabs of a structure held for another program's document
 * (Office) are not counted, as the window's own close does not count them.
 */
import { invoke } from "@tauri-apps/api/core";

export function anyUnsavedTab(tabs: ReadonlyArray<{ dirty: boolean | undefined; office: boolean }>): boolean {
  return tabs.some((t) => !!t.dirty && !t.office);
}

/** Tells the app whether any tab has unsaved work, or a file is being written. An app that does not take it is as it was. */
export function tellUnsavedWork(unsaved: boolean, send: typeof invoke = invoke): void {
  void send("unsaved_state", { unsaved }).catch(() => {});
}

/** Tells the app whether the chemist leaves at once: the files being written are then given up as Meno goes, not waited for (src-tauri/src/underway.rs) - or, called off, are waited for as ever. One that does not take it waits a moment for them. */
export async function tellLeavingAtOnce(yes: boolean, send: typeof invoke = invoke): Promise<void> {
  await send("leave_at_once", { yes }).catch(() => {});
}
