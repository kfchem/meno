/**
 * How much has come for what is being downloaded, counted from Meno's own
 * record of its connections (./network, src-tauri/src/net.rs), which has the
 * bytes of each as they come: the programs that fetch a plugin's packages,
 * uv and pixi, say nothing of it that Meno could read.
 */
import { useNetwork } from "./network";

/**
 * Tells `tell`, as they come, how many bytes have come in all for `purpose`
 * since it was called - from any host but those of `apart`, whose files are
 * no part of what is counted. The returned function ends it.
 */
export function watchComing(purpose: string, apart: readonly string[], tell: (bytes: number) => void): () => void {
  const before = new Set(useNetwork.getState().connections.map((c) => c.id));
  // (each connection's own, kept here: the record drops its oldest)
  const had = new Map<number, number>();
  let told = 0;
  return useNetwork.subscribe((now, then) => {
    if (now.connections === then.connections) return;
    for (const c of now.connections) if (c.purpose === purpose && !before.has(c.id) && !apart.includes(c.host)) had.set(c.id, c.received);
    const all = [...had.values()].reduce((sum, n) => sum + n, 0);
    if (all !== told) tell((told = all));
  });
}
