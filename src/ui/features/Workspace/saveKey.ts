import { useEffect, useRef } from "react";
import { openIntent, saveIntent } from "../../../lib/doc/shortcuts";
import { useHost, windowHost, type Host } from "../../../lib/page/host";
import { questionAsked } from "../../layouts/asking";
import { keepTyped } from "../../controls/keptOnLeaving";

/**
 * Ctrl/Cmd+S and Ctrl/Cmd+Shift+S, of the tab in front (docs/FILE-IO.md,
 * *The save keys*): heard wherever the keys are. A field keeps its keys
 * from the page behind it, so that a letter typed in a name is not a tool's
 * - and kept this one with them: a chemist typing a question, a name or a
 * SMILES pressed it and nothing was saved.
 *
 * Heard on the document, or in an element that has the keys, as a key goes down to its field: after what holds
 * every key for the window - a talk being given, a drag, a question asked -
 * and before the field.
 */
export function useSaveKey(active: boolean, files: Files): void {
  const now = useRef(files);
  now.current = files;
  const host = useHost();
  useEffect(() => (active ? hearSaveKey(keysOf(host), () => now.current) : undefined), [active, host]);
}

/** Where these keys are heard on the page `host` is of: the document, or an element while it has the keys - the element itself, which has them where nothing in it does. */
export function keysOf(host: Host): Page {
  const at = host === windowHost ? host.inner : host;
  return {
    addEventListener: at.addEventListener as Page["addEventListener"],
    removeEventListener: at.removeEventListener as Page["removeEventListener"],
    get activeElement() {
      return host.active();
    },
  };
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

/** What the save keys do, whoever asks for it on `page`: whether it was saved. */
export async function askSave(page: Pick<Page, "activeElement">, files: Files, as: "save" | "saveAs"): Promise<boolean> {
  // (a question waits for its answer - a box over the window, or a save's own about its size: another save would only ask it again)
  if (questionAsked() || files.sizeAsked) return false;
  if (!keepTyped(page.activeElement)) return false;
  return (await (as === "save" ? files.save() : files.saveAs())) === true;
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
    void askSave(page, files(), intent);
  };
  page.addEventListener("keydown", onKeyDown, true);
  return () => page.removeEventListener("keydown", onKeyDown, true);
}
