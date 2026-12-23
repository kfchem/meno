/**
 * What the atoms of a cage leave free, worked out in a worker of its own for the pointer's tip (cageTip.ts): the solid of a cage of twenty
 * atoms takes a fifth of a second to find, which the pointer is not to wait on. One structure a message, answered by its id.
 */
import { freeOfCage } from "../../../../lib/chem/perception/projection/cageWords";
import type { DrawnAtom, DrawnBond } from "../../../../lib/chem/perception/stereo/from2d";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; atoms: DrawnAtom[]; bonds: DrawnBond[] }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, atoms, bonds } = e.data;
  try {
    scope.postMessage({ id, ok: true, free: freeOfCage(atoms, bonds) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
