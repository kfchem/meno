/** Which atoms two structures share, worked out in a worker of its own (./atomsSharedOff): what is asked in, its answer out, by its id. */
import { CORE_MOST_ATOMS_OFF } from "../../../../lib/layout/morph";
import { sharedIn, type SharedAsked } from "./atomsShared";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<SharedAsked & { id: number }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, ...asked } = e.data;
  try {
    scope.postMessage({ id, ok: true, of: sharedIn(asked, CORE_MOST_ATOMS_OFF) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
