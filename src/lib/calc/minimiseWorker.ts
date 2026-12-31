/** A molecule minimised off the main thread: what ./minimiseWork does. As many as ./minimisers keeps. */
import { minimiseAsked, type MinimiseAsked } from "./minimiseWork";

self.onmessage = (e: MessageEvent<MinimiseAsked & { id: number }>) => {
  const { id, ...asked } = e.data;
  try {
    self.postMessage({ id, ok: true, said: minimiseAsked(asked) });
  } catch (err) {
    self.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
