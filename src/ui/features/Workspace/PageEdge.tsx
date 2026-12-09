import { useEffect, useState } from "react";
import { followPageEdge } from "./followPageEdge";
import { useEditorStore } from "./store";

/**
 * What is seen of the page, as wide as the canvas less the column over its
 * right side: while its tab is in front, how much of the window's right side
 * lies past it - the column, a style panel beside the canvas - is told to
 * what keeps to the page's corner (../../pageCorner). Told again only as that
 * changes: as the column slides open or shut or its edge is dragged, as a
 * panel beside the canvas slides open or shut, as the window is resized
 * (./followPageEdge). The box here is the canvas's own, which the column's
 * width never sizes.
 */
export default function PageEdge({ tabId, active }: { tabId: string; active: boolean }) {
  const store = useEditorStore();
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  useEffect(() => (el && active ? followPageEdge(tabId, el, store) : undefined), [el, active, tabId, store]);
  return <div ref={setEl} aria-hidden className="absolute inset-0 pointer-events-none" />;
}
