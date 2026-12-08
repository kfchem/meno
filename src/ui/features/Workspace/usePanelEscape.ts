import { useEffect } from "react";
import { useInFront } from "../../layouts/inFront";
import { shutPanelOnceHeard } from "./columnEscape";
import { useEditorStore } from "./store";

/**
 * Escape shuts a panel beside the canvas (Styles, an arrow's style, saving an abbreviation) as its close button does,
 * once nothing smaller has taken the key (`shutPanelOnceHeard`). In a tab not in front the key is that tab's.
 */
export function usePanelEscape(onClose: () => void): void {
  const store = useEditorStore();
  const inFront = useInFront();
  useEffect(() => {
    if (!inFront) return;
    const onKey = (e: KeyboardEvent) => shutPanelOnceHeard(e, store, onClose);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inFront, store, onClose]);
}
