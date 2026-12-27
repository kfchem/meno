/**
 * What the structures drawn that came into a step were, with their identities worked out off the drawing thread: put with its run
 * (`StepRan.on`) as they are known, so that one only drawn another way since is known to be what the step ran on.
 */
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import { byOf } from "./doers";
import { drawnHash, drawnHashesAsked } from "./entries";
import { drawnInto, inputKey, ranOn, stepOf } from "./flow";
import { withRanOn } from "./model";

/** The page, and what amends it with no step of its history. */
type Page = Pick<DocumentStore<WorkspaceDocument>, "getState" | "amend">;

/**
 * What the structures drawn that come into the step `id` are, as the page is now, their identities asked, and the map numbers of the
 * molecules in 3D; and, called later, put with its run on what came in now, one not before `since` (model `withRanOn`), where they were not
 * known as it ended or one was redrawn, or numbered anew, meanwhile. Taken as a run starts, which never waits for them; and as a file is
 * opened whose runs kept none (`takenAsOpened`).
 */
export function drawnTaken(doc: Page, id: number, since = Date.now()): () => Promise<void> {
  const d = doc.getState();
  const step = stepOf(d, id);
  // (nothing but tables came in, or nothing: neither a structure drawn nor a molecule in 3D)
  if (!step || !ranOn(d, step, byOf(step))) return async () => {};
  const drawn = drawnInto(d, step, byOf(step));
  const key = inputKey(d, step, byOf(step));
  // (a small one's is known at once: ./entries `drawnHash`)
  const unknown = drawn.filter((ids) => drawnHash(d.model, ids) == null);
  const asked = unknown.length ? drawnHashesAsked(d.model, unknown).catch(() => {}) : undefined;
  return async () => {
    await asked;
    const on = ranOn(d, step, byOf(step));
    const now = doc.getState();
    if (on && withRanOn(now, id, key, since, on) !== now) doc.amend((x) => withRanOn(x, id, key, since, on));
  };
}

/** A file of an earlier form just opened: what each step's run ran on (flow `keysOfEarlierForm`) said whole, once the identities not known at once are. */
export function takenAsOpened(doc: Page): void {
  for (const { id, ran } of doc.getState().steps ?? []) if (ran?.on) void drawnTaken(doc, id, ran.at)();
}
