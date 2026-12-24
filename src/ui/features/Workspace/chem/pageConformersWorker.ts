/**
 * A structure's conformers made the page's in a worker of their own
 * (./pageConformers `asThePageShows`): thousands of them take most of a
 * second to keep once each, lay over and settle, which the page is not to
 * wait on. One structure's stereoisomers a message, answered by its id
 * (shownConformers.ts).
 */
import type { Conformers } from "../../../../lib/roles/client";
import { asThePageShows } from "./pageConformers";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; isomers: Conformers[] }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, isomers } = e.data;
  try {
    scope.postMessage({ id, ok: true, isomers: isomers.map((c) => asThePageShows(c)) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
