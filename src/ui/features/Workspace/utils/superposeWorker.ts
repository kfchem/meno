/** Structures laid on one that stays, worked out in a worker of its own (./superposeOff): what is asked in, its answer out, by its id. */
import { superposedEach } from "../../../../lib/chem/superpose";
import type { SuperposeAsked } from "./superposeOff";

self.onmessage = (e: MessageEvent<{ id: number; job: SuperposeAsked }>) => {
  const { id, job } = e.data;
  const say = (message: unknown) => (self as unknown as Worker).postMessage(message);
  try {
    say({ id, answer: superposedEach(job.moves, job.stays) });
  } catch (err) {
    say({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
