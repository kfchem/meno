/**
 * Which open places of a structure decide (lib/chem/isomers `openDeciding`) worked out in a worker of its own (./decidingOff):
 * one structure a message, answered by its id - or refused where its time (`until`, a time of day in ms) is past, as it is begun or
 * once it is found, rather than answered to nobody.
 */
import { openDeciding } from "../../../../lib/chem/isomers";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { NotInTime } from "../../../../lib/work/keptWorker";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; input: IdentityInput; until: number }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, input, until } = e.data;
  try {
    const inTime = () => {
      if (Date.now() >= until) throw new NotInTime();
    };
    inTime();
    const deciding = openDeciding(input);
    inTime();
    scope.postMessage({ id, ok: true, deciding });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
