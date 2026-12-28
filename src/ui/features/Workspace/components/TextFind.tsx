/**
 * The search of the text shown in the column: its field, the PDFs' (./
 * FindField), there while it is open and a text is shown; and Cmd/Ctrl+F
 * while the column has the keys, which opens it (./textFinding).
 */
import { useEffect, useRef } from "react";
import { AnimatePresence } from "motion/react";
import { useShowsSource } from "../../TextEditor/columnText";
import { useEditor, useEditorStore } from "../store";
import type { WorkspaceText } from "../store/types";
import FindField from "./FindField";
import { foundSaid } from "../../../../lib/text/find";
import { closeTextFind, FIND_PX, headroom, openTextFind, stepTextFind, textFound, typeTextFind } from "./textFinding";
import { useHost } from "../../../../lib/page/host";

export default function TextFind({ shown }: { shown?: WorkspaceText }) {
  const host = useHost();
  const store = useEditorStore();
  const find = useEditor((s) => s.textFind);
  const id = shown?.id;
  const open = find != null;
  const source = useShowsSource(store, id ?? null);
  // (Cmd/Ctrl+F with the keys in the column: before the page's, which looks in PDFs)
  useEffect(() => {
    if (id == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "f") return;
      if (!(document.activeElement as HTMLElement | null)?.closest('aside[aria-label="Texts"]')) return;
      e.preventDefault();
      e.stopPropagation();
      openTextFind(store);
    };
    host.addEventListener("keydown", onKey, true);
    return () => host.removeEventListener("keydown", onKey, true);
  }, [id, store, host]);
  // (no text shown: closed; another, or its source: looked for in that)
  useEffect(() => {
    const now = store.getState().textFind;
    if (!now) return headroom(store, 0);
    if (id == null) return store.getState().setTextFind(null);
    headroom(store, FIND_PX);
    if (now.id !== id) store.getState().setTextFind({ id, q: now.q, now: 0 });
  }, [id, source, open, store]);
  // (the column gone: closed with it)
  useEffect(() => () => store.getState().setTextFind(null), [store]);
  return <AnimatePresence initial={false}>{shown && find && <TextFindRow key="text-find" />}</AnimatePresence>;
}

function TextFindRow() {
  const store = useEditorStore();
  const live = useEditor((s) => s.textFind);
  // (closed and going: drawn as it was)
  const kept = useRef(live);
  if (live) kept.current = live;
  // (counted again as the text changes under it)
  useEditor((s) => s.texts);
  const q = kept.current?.q ?? "";
  const { found, now } = textFound(store);
  const close = () => {
    closeTextFind(store);
    // (the keys back to the text, so that the key opens it again)
    document.querySelector<HTMLElement>('aside[aria-label="Texts"] [data-column-text]')?.focus();
  };
  return (
    <FindField
      label="Find in text"
      mark="data-text-find"
      value={q}
      said={foundSaid(found.length, now, q)}
      onType={(q) => typeTextFind(store, q)}
      onStep={(by) => stepTextFind(store, by)}
      onClose={close}
    />
  );
}
