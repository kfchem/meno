/** Which stereoisomer each molecule in 3D is, read in a worker of its own (./stereoOff): one a message, answered by its id - or, asked so (`untold`), what a plugin's answer to that may leave out. */
import { oftenUntold, stereoIn3d } from "../../../../lib/chem/stereoIn3d";
import type { StereoAsked } from "./stereoOff";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; asked: StereoAsked; untold?: true }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, asked, untold } = e.data;
  try {
    scope.postMessage({ id, ok: true, ...(untold ? { untold: oftenUntold(...asked) } : { stereo: stereoIn3d(...asked) }) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
