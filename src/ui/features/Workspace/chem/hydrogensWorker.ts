/** Where a large molecule's hydrogens stand, worked out in a worker of its own (hydrogensOff.ts): one molecule, answered once. */
import { hydrogensByShape } from "../../../../lib/chem/hydrogensByShape";
import type { HydrogensAnswer, HydrogensAsked } from "./hydrogensOff";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<HydrogensAsked>) => void;
  postMessage: (message: HydrogensAnswer) => void;
};

scope.onmessage = (e) => {
  try {
    scope.postMessage({ hydrogens: hydrogensByShape(...e.data) });
  } catch (err) {
    scope.postMessage({ why: err instanceof Error ? err.message : String(err) });
  }
};
