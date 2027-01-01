import { useEffect, useState } from "react";

/**
 * When the page's shaders are made ready, before what needs them is first
 * drawn (WarmShaders3D, WarmShaders2D; docs/WORKSPACE.md, *Drawn by WebGL*,
 * *Shaders made ready*). What is kept for them stands in OffPage.
 */

/** Whether the page has come to be idle since it started: never in the way of its first frames (a short wait where the browser tells no idle time). */
export function useIdleStart(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const idle = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const cancel = (globalThis as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
    if (idle && cancel) {
      const id = idle(() => setOn(true), { timeout: 2000 });
      return () => cancel(id);
    }
    const id = setTimeout(() => setOn(true), 500);
    return () => clearTimeout(id);
  }, []);
  return on;
}
