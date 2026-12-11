/**
 * A conversation's `rewrite` drafted in a worker of its own (conversation/rewriteDraft): a large structure's layout, its read-back and its
 * identity can take more than a frame, which the drawing is not to wait on. A draft a message, answered by its id (conversation/rewrite).
 */
import { rewritten, type DraftAsked } from "./rewriteDraft";

// (the app is typed against the DOM's window, not a worker's scope)
const scope = self as unknown as {
  onmessage: (e: MessageEvent<{ id: number; asked: DraftAsked }>) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id, asked } = e.data;
  try {
    scope.postMessage({ id, ok: true, drafted: rewritten(asked.model, asked.nextId, asked.ids, asked.name, asked.text, asked.where) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
