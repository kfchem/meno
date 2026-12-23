import { pageIndex } from "./drawnLink";
import type { Opens, OpenTold } from "../chem/fromSmiles";
import type { EditorState, Model } from "../store/types";

/** How `atoms` are drawn, but for where they lie: the elements, charges, bonds and wedges, compared as they stand - no question of what they say. */
function asDrawn(model: Model, atoms: readonly number[]): string {
  const { byId, bondsOf } = pageIndex(model);
  return atoms
    .map((id) => {
      const a = byId.get(id);
      const bonds = (bondsOf.get(id) ?? []).map((b) => `${b.a}-${b.b}:${b.order}:${b.stereo ?? "none"}`).sort();
      return `${id}:${a?.el}:${a?.charge ?? 0}:${a?.isotope ?? ""}:${a?.radical ?? ""}:${bonds.join(" ")}`;
    })
    .join(",");
}

type Page = { getState(): EditorState; subscribe(told: (now: EditorState) => void): () => void };

/**
 * What a structure just put down leaves open (chem/fromSmiles `Arrived.opens`), worked out now that it is on the page, and told to
 * `say`, unless nothing is open. `atoms`: its atoms on the page, by id - none where it is not there yet, held for a gesture to end.
 * It is told of the drawing it was read from alone: with any of its atoms gone meanwhile - an undo, a delete - the work is dropped,
 * and one drawn otherwise since is told nothing of what it was.
 */
export async function opensSaid(page: Page, atoms: readonly number[], opens: Opens | undefined, say: (open: OpenTold) => void): Promise<void> {
  if (!opens) return;
  let model = page.getState().model;
  const put = asDrawn(model, atoms);
  const gone = new AbortController();
  const off = page.subscribe((now) => {
    if (now.model === model) return;
    model = now.model;
    const there = new Set(model.atoms.map((a) => a.id));
    if (atoms.some((id) => !there.has(id))) gone.abort();
  });
  try {
    const open = await opens(gone.signal);
    if (open && !gone.signal.aborted && asDrawn(page.getState().model, atoms) === put) say(open);
  } finally {
    off();
  }
}
