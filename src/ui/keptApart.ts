/**
 * A Meno started from inside another app on Windows, whose settings and
 * plugins Windows keeps in that app's folder (src-tauri/src/apart.rs): said
 * in the corner of the window as Meno starts, until dismissed, with what to
 * do - nothing on screen would say why the settings are not the usual ones.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useNotices } from "./notices";

const TEXT =
  "Windows keeps the settings and plugins of a Meno started this way in that app's folder, apart from your usual ones, and adding a plugin can fail. Close Meno and open it from the Start menu. Workspaces you save are not affected.";

/** Says it, where it is so. */
export async function sayKeptApart(): Promise<void> {
  if (!isTauri()) return;
  // (not known: nothing said)
  if (!(await invoke<boolean>("kept_apart").catch(() => false))) return;
  useNotices.getState().show({ id: "kept apart", title: "Meno was started from inside another app", text: TEXT, stays: true, action: { label: "OK", run: () => undefined } });
}
