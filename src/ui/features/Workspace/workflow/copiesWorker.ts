/** The worker that measures whether copies of one conformer are among a set's, and each one's symmetry number (./copiesAsked). */
import { measuredOf } from "./copies";
import type { CopiesQuestion } from "./copiesAsked";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<CopiesQuestion & { id: number }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, atoms, bonds, xyz } = e.data;
  try {
    const size = 3 * atoms.length;
    const frames = Array.from({ length: size ? xyz.length / size : 0 }, (_, k) => Array.from(xyz.subarray(k * size, (k + 1) * size)));
    scope.postMessage({ id, ok: true, are: measuredOf({ atoms, bonds, frames }) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
