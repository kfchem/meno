import type { HearsEvents } from "./host";

/**
 * A touchpad's pinch comes as the wheel with Ctrl held: what is pinched
 * takes it for its own zoom (the canvas, the column), and nowhere where
 * `where` hears does it zoom the page itself (Windows: src-tauri/src/pinch.rs)
 * - in the app the whole window; in an element of a site's page the element,
 * while it has the keys. What it gives takes the listening away.
 */
export function noPageZoom(where: HearsEvents): () => void {
  const keep = (e: Event) => {
    if ((e as WheelEvent).ctrlKey) e.preventDefault();
  };
  where.addEventListener("wheel", keep, { passive: false });
  return () => where.removeEventListener("wheel", keep);
}
