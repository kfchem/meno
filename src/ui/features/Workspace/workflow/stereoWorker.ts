/** Which stereoisomer each molecule in 3D is, read in a worker of its own (./stereoOff): one a message, answered by its id. */
import { stereoIn3d } from "../../../../lib/chem/stereoIn3d";
import type { StereoAsked } from "./stereoOff";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; asked: StereoAsked }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, asked } = e.data;
  try {
    scope.postMessage({ id, ok: true, stereo: stereoIn3d(...asked) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
