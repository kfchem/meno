/**
 * The app menu's Edit > Undo and Redo (macOS; src-tauri/src/editmenu.rs).
 * Tauri's own items undo only what the web view itself edits - a text
 * field - and did nothing to the workspace, which keeps its own history, as
 * Cmd+Z and Cmd+Shift+Z reach it (`undoIntent`). So the menu's items are
 * Meno's: each tells the page, which does what the key does - where a
 * text field of the browser's own undo has the focus, that field's undo;
 * else the active tab's document - and the page tells the menu which of
 * them has anything to do, so that one without is greyed, and what each
 * would take back or do again ("Undo Move": ./stepWords).
 *
 * Windows and Linux have no app menu: their window shows none, and the keys
 * are all there is.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { IS_MAC, undoIntent } from "./shortcuts";
import { takeSteps, type StepsDoc } from "./takeSteps";
import { menuWords } from "./stepWords";
import type { HistoryInfo } from "./document";

export type EditCommand = "undo" | "redo";

/** The event the app sends the page when an item of the Edit menu is chosen, its payload the command. */
export const EDIT_MENU_EVENT = "edit-menu";

const isCommand = (v: unknown): v is EditCommand => v === "undo" || v === "redo";

/** Whether the focus is in a field whose own editing keeps the undo keys: the browser's, not the document's (`undoIntent`). */
export function fieldHasUndo(active: unknown): boolean {
  return undoIntent({ key: "z", metaKey: true, target: active }) === null;
}

/** What choosing a command of the menu did: the field's own undo, the document's step, held by the page first (`takeSteps`), or nothing - none to take back. */
export type EditDone = "field" | "document" | "held" | "nothing";

/**
 * Undo or redo as the keys do it: in a field of the browser's own editing,
 * its undo (`field`, given where the page asks the browser: `fieldStep`);
 * else a step of the active document (`doc`, none while no tab holds one),
 * taken as the keys take it (`takeSteps`).
 */
export function editFromMenu(
  command: EditCommand,
  o: { active: unknown; doc: StepsDoc | undefined; field: (command: EditCommand) => boolean; /** Told first that the chemist chose it: something done on the page. */ chosen?: () => void },
): EditDone {
  o.chosen?.();
  if (fieldHasUndo(o.active)) return o.field(command) ? "field" : "nothing";
  const done = takeSteps(o.doc, command === "undo" ? -1 : 1);
  return done === "taken" ? "document" : done;
}

/**
 * The undo (or redo) of the field `el` has the focus of, as its keys do it:
 * the keys given to it first - words typed on the page keep an undo of
 * their own, taken from the keys (pageField) - and, where it takes none of
 * them, the browser's own (an input's). Whether it was taken either way.
 */
export function fieldStep(el: Element | null, command: EditCommand, mac = IS_MAC): boolean {
  if (!el) return false;
  const key = new KeyboardEvent("keydown", { key: "z", code: "KeyZ", metaKey: mac, ctrlKey: !mac, shiftKey: command === "redo", bubbles: true, cancelable: true });
  if (!el.dispatchEvent(key)) return true;
  return document.execCommand(command);
}

/** What the menu's items are told: which can do anything, and the name of the step each would take (`menuWords`). */
export type EditMenuState = { undo: boolean; redo: boolean; undoName?: string; redoName?: string };

/** Which of the menu's items can do anything: those the active document has a step for, each named by it - and both while a field of the browser's own undo has the focus, whose history is not known here, neither named. */
export function editMenuState(history: Pick<HistoryInfo, "undoDepth" | "redoDepth" | "undoLabel" | "redoLabel" | "undoBy" | "redoBy"> | null, active: unknown): EditMenuState {
  if (fieldHasUndo(active)) return { undo: true, redo: true };
  const undo = (history?.undoDepth ?? 0) > 0;
  const redo = (history?.redoDepth ?? 0) > 0;
  const undoName = undo ? menuWords(history?.undoLabel, history?.undoBy) : undefined;
  const redoName = redo ? menuWords(history?.redoLabel, history?.redoBy) : undefined;
  return { undo, redo, ...(undoName ? { undoName } : {}), ...(redoName ? { redoName } : {}) };
}

/** What `watchFocus` hears by: the window's focus events, the page's focus now, and the page's parts coming and going. */
export type FocusHeard = { events: Pick<Window, "addEventListener" | "removeEventListener">; active: () => Element | null; parts: (changed: () => void) => () => void };

const inThePage = (): FocusHeard => ({
  events: window,
  active: () => document.activeElement,
  parts: (changed) => {
    const seen = new MutationObserver(changed);
    seen.observe(document, { childList: true, subtree: true });
    return () => seen.disconnect();
  },
});

/**
 * `tell` called as the keys go to a field or leave one - and as the field they are in is taken from the page with them: a label
 * kept, the words of a page kept. The Mac's web view says nothing of that (no "focusout"), and what was told went on as in the
 * field: Undo and Redo both on, neither named. The page's parts are watched only while such a field has the keys. What stops it.
 */
export function watchFocus(tell: () => void, heard: FocusHeard = inThePage()): () => void {
  let stop: (() => void) | undefined;
  const letGo = () => {
    stop?.();
    stop = undefined;
  };
  const look = () => {
    letGo();
    const field = heard.active();
    if (fieldHasUndo(field))
      stop = heard.parts(() => {
        if (heard.active() !== field) look();
      });
    tell();
  };
  heard.events.addEventListener("focusin", look);
  heard.events.addEventListener("focusout", look);
  look();
  return () => {
    letGo();
    heard.events.removeEventListener("focusin", look);
    heard.events.removeEventListener("focusout", look);
  };
}

/** `take` given what the menu sends the page. What stops it. */
function heardFromMenu(take: (sent: unknown) => void, hear: typeof listen): () => void {
  let gone = false;
  let stop: (() => void) | undefined;
  void hear<unknown>(EDIT_MENU_EVENT, (e) => take(e.payload))
    .then((unlisten) => (gone ? unlisten() : (stop = unlisten)))
    .catch(() => {});
  return () => {
    gone = true;
    stop?.();
  };
}

/** `run` given each command the menu sends. What stops it. */
export function watchEditMenu(run: (command: EditCommand) => void, hear: typeof listen = listen): () => void {
  return heardFromMenu((sent) => isCommand(sent) && run(sent), hear);
}

/** `run` called as File > Close Tab - Close Window, with one tab - is chosen, or its key pressed (./closeTab). What stops it. */
export function watchCloseMenu(run: () => void, hear: typeof listen = listen): () => void {
  return heardFromMenu((sent) => sent === "close" && run(), hear);
}

/** Tells the menu how many tabs there are: its Close says what it closes. A menu that is not there is as it was. */
export function tellCloseMenu(tabs: number, send: typeof invoke = invoke): void {
  void send("close_menu_state", { tabs }).catch(() => {});
}

/** Tells the menu which of its items can do anything, and what each would do (`editMenuState`). A menu that is not there, or is not told, is as it was. */
export function tellEditMenu(state: EditMenuState, send: typeof invoke = invoke): void {
  void send("edit_menu_state", state).catch(() => {});
}
