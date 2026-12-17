/**
 * Which open places of a structure decide (lib/chem/isomers `decidingWaited`) worked out in a worker of its own (./decidingOff):
 * one structure a message, answered by its id - or refused once its time (`until`, a time of day in ms) is past, at the first
 * identity written after it, rather than worked on for an answer nobody waits for any longer.
 */
import { decidingWaited } from "../../../../lib/chem/isomers";
import type { IdentityInput } from "../../../../lib/chem/identity";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; input: IdentityInput; until: number }>) => void;
  postMessage: (message: unknown) => void;
};

/** Thrown where the time is past: answered as late, not as a failure. */
const LATE = new Error("late");

scope.onmessage = async (e) => {
  const { id, input, until } = e.data;
  try {
    // (the time looked at after every identity written: nothing else waits on this thread)
    const late = async () => {
      if (Date.now() > until) throw LATE;
    };
    scope.postMessage({ id, ok: true, deciding: await decidingWaited(input, late, undefined, 0) });
  } catch (err) {
    scope.postMessage(err === LATE ? { id, ok: false, late: true } : { id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
