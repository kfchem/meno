/**
 * The key that closes the tab in front - Cmd+W, Ctrl+W on Windows and
 * Linux - as the tab's x does, asking what it asks; with one tab it is the
 * window's, as the system has it. On a Mac the key is an item of the app
 * menu (src-tauri/src/editmenu.rs), which tells the page and is told how
 * many tabs there are (./editMenu), so that it says what it closes: "Close Tab", or
 * "Close Window". Elsewhere there is no app menu, and the page hears the
 * key itself.
 */
import { IS_MAC } from "./shortcuts";

/** Whether a key pressed on the page closes the tab in front: Ctrl+W, and never on a Mac, whose menu has it. */
export function isCloseTabKey(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">, mac = IS_MAC): boolean {
  return !mac && e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "w";
}

/** What the key closes with `tabs` tabs open: the one in front, or the window, where it is all there is - and nothing while a question is asked (`asked`), which covers the tabs' x too. */
export function closedByKey(tabs: number, asked: boolean): "tab" | "window" | null {
  return tabs <= 1 ? "window" : asked ? null : "tab";
}
