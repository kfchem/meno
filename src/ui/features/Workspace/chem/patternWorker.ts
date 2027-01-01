/** What the field's text asks that takes time, in a worker of its own (./patternOff): where a pattern is found on a page, and what compounds names are the names of, and structures' names. One a message, answered by its id. */
import { namesAnswered, type NamesAsked } from "./namesAnswered";
import { patternPlaces, type PatternAsked } from "./patternPlaces";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number } & ({ asked: PatternAsked } | NamesAsked)>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id } = e.data;
  try {
    scope.postMessage({ id, ok: true, ...("asked" in e.data ? { found: patternPlaces(e.data.asked) } : namesAnswered(e.data)) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
