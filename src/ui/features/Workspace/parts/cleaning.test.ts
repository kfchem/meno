// Clean-up asked before its part has come (./cleaning): done once as it comes, the same drawing as with the part there, one step to undo;
// let go of where its structure was edited meanwhile or it was stopped; refused in the part's words where it cannot be fetched. (The part
// is not there at first here: `./all` is not begun with, as in an element.)
import { expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { cleanUp } from "../chem/cleaningAsked";
import type { Model } from "../store/types";
import { connectStoreToDocument, createEditorStore } from "../store";
import { notFetched } from "./asked";
import { give, giveLater, part } from "./registry";

/** Butane drawn in a line, and a propane beside it. */
const DRAWN: Model = {
  atoms: [0, 1, 2, 3, 10, 11, 12].map((x, i) => ({ id: i + 1, x: x * 1.4, y: 0, r: 0.9, el: "C" })),
  bonds: [[1, 2], [2, 3], [3, 4], [5, 6], [6, 7]].map(([a, b], i) => ({ id: 11 + i, a, b, order: 1, stereo: "none" })),
};
function page() {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: DRAWN, nextId: 30 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, places: () => store.getState().model.atoms.map((a) => [a.id, a.x, a.y]) };
}

it("a Clean-up is kept till its part comes, let go of or refused, and draws the same with it there", async () => {
  // (not to be had: said, nothing moved)
  giveLater("cleaning", () => Promise.reject(new Error("offline")));
  const lost = page();
  await expect(cleanUp(lost.store)).rejects.toThrow(notFetched("cleaning"));
  expect(lost.store.getState().model).toEqual(DRAWN);

  let come = () => {};
  giveLater("cleaning", () => new Promise<void>((go) => (come = go)).then(async () => (await import("./cleaning")).cleaning));
  const [plain, edited, both, stopped] = [page(), page(), page(), page()];
  const stop = new AbortController();
  const asked = [cleanUp(plain.store), cleanUp(edited.store, 1), cleanUp(both.store), cleanUp(stopped.store, null, undefined, { stop: stop.signal })];
  stop.abort();
  // (stopped: over there and then)
  await asked[3];
  const moved = (on: ReturnType<typeof page>) => on.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (a.id === 1 ? { ...a, y: 3 } : a)) } }));
  moved(edited);
  moved(both);
  const [asEdited, bothBefore] = [edited.places(), both.places()];
  expect(part("cleaning")).toBeNull();
  come();
  await Promise.all(asked);

  // (the same with the part there from the start; one step, undone in one)
  const after = page();
  await cleanUp(after.store);
  expect(after.places()).not.toEqual(page().places());
  expect(plain.places()).toEqual(after.places());
  plain.doc.undo();
  expect(plain.store.getState().model).toEqual(DRAWN);
  expect(plain.doc.undo()).toBe(false);
  // (edited meanwhile: as the chemist left it; of two, the other alone laid out)
  expect(edited.places()).toEqual(asEdited);
  expect(both.places().slice(0, 4)).toEqual(bothBefore.slice(0, 4));
  expect(both.places().slice(4)).toEqual(after.places().slice(4));
  expect(stopped.store.getState().model).toEqual(DRAWN);
  give("cleaning", part("cleaning")!);
}, 30_000);
