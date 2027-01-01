import { useEffect } from "react";
import { useInFront } from "../../layouts/inFront";
import { shutPanelOnceHeard } from "./columnEscape";
import { useEditorStore } from "./store";
import { useHost } from "../../../lib/page/host";

/** The panels open beside each page, by its store. */
const open = new WeakMap<object, number>();
/** Whether a panel is open beside the page whose store this is: an Escape nothing smaller takes shuts it, and does nothing more. */
export const panelOpen = (store: object): boolean => !!open.get(store);

/**
 * Escape shuts a panel beside the canvas (Styles, an arrow's style, saving an abbreviation) as its close button does,
 * once nothing smaller has taken the key (`shutPanelOnceHeard`). In a tab not in front the key is that tab's.
 */
export function usePanelEscape(onClose: () => void): void {
  const host = useHost();
  const store = useEditorStore();
  const inFront = useInFront();
  useEffect(() => {
    const count = (by: 1 | -1) => void open.set(store, (open.get(store) ?? 0) + by);
    count(1);
    return () => count(-1);
  }, [store]);
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => shutPanelOnceHeard(e, store, onClose);
    // (heard in the capture phase, before the workspace's own Escape has let a selection go: what is selected is read as the key is pressed)
    host.addEventListener("keydown", onKey, true);
    return () => host.removeEventListener("keydown", onKey, true);
  }, [inFront, store, onClose, host]);
}
