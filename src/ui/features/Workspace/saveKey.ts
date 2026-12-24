import { useEffect, useRef } from "react";
import { openIntent, saveIntent } from "../../../lib/doc/shortcuts";
import { questionAsked } from "../../layouts/asking";
import { keepTyped } from "../../controls/keptOnLeaving";

/**
 * Ctrl/Cmd+S and Ctrl/Cmd+Shift+S, of the tab in front (docs/FILE-IO.md,
 * *The save keys*): heard wherever the keys are. A field keeps its keys
 * from the page behind it, so that a letter typed in a name is not a tool's
 * - and kept this one with them: a chemist typing a question, a name or a
 * SMILES pressed it and nothing was saved.
 *
 * Heard on the document as a key goes down to its field: after what holds
 * every key for the window - a talk being given, a drag, a question asked -
 * and before the field.
 */
export function useSaveKey(active: boolean, files: Files): void {
  const now = useRef(files);
  now.current = files;
  useEffect(() => (active ? hearSaveKey(document, () => now.current) : undefined), [active]);
}

type Files = {
  save: () => unknown;
  saveAs: () => unknown;
  /** The question a save asks about its size, while it waits for its answer. */
  sizeAsked?: unknown;
};

type Page = Pick<Document, "addEventListener" | "removeEventListener" | "activeElement">;

/** Ctrl/Cmd+O heard on `page`, the document, as the save keys are; what is given back stops it. */
export function hearOpenKey(page: Page, open: () => void): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229 || !openIntent(e)) return;
    e.preventDefault();
    if (!questionAsked()) open();
  };
  page.addEventListener("keydown", onKeyDown, true);
  return () => page.removeEventListener("keydown", onKeyDown, true);
}

/** The save keys heard on `page`, the document; what is given back stops it. */
export function hearSaveKey(page: Page, files: () => Files): () => void {
  const onKeyDown = (e: KeyboardEvent) => {
    // (a word an input method is composing: its key, not a save's)
    if (e.isComposing || e.keyCode === 229) return;
    const intent = saveIntent({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey });
    if (!intent) return;
    // (never the webview's own, nor saved again and again as the keys are held)
    e.preventDefault();
    if (e.repeat) return;
    // (a question waits for its answer - a box over the window, or a save's own about its size: another save would only ask it again)
    if (questionAsked() || files().sizeAsked) return;
    if (!keepTyped(page.activeElement)) return;
    void (intent === "save" ? files().save() : files().saveAs());
  };
  page.addEventListener("keydown", onKeyDown, true);
  return () => page.removeEventListener("keydown", onKeyDown, true);
}
