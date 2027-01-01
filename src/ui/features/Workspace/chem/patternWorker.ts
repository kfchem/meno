/** Where a pattern is found on a page, in a worker of its own (./patternOff): one a message, answered by its id. */
import { patternPlaces, type PatternAsked } from "./patternPlaces";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; asked: PatternAsked }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, asked } = e.data;
  try {
    scope.postMessage({ id, ok: true, found: patternPlaces(asked) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
