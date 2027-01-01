/** What the field's text asks that takes time, in a worker of its own (./patternOff): where a pattern is found on a page, and what compounds names are the names of. One a message, answered by its id. */
import { readName } from "../../../../lib/chem/names/read";
import { patternPlaces, type PatternAsked } from "./patternPlaces";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number } & ({ asked: PatternAsked } | { names: readonly string[] })>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id } = e.data;
  try {
    scope.postMessage({ id, ok: true, ...("names" in e.data ? { read: e.data.names.map(readName) } : { found: patternPlaces(e.data.asked) }) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
