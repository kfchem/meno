import { pageIndex } from "./drawnLink";
import { opensAt } from "../chem/cleaningAsked";
import { OPEN_NOT_TOLD, openCentresAmong, type Opens, type OpenTold, type SmilesDrawn } from "../chem/openSaid";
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

/**
 * The atoms that what is said of a structure just put down (`came`, its atoms on the page, in its own order) is about, and those of
 * them lit while the words are pointed at: the stereocentres it leaves open, where nothing else is said of it; else all of it - a
 * double bond, an axis or an allyl's end open, that it came as it was drawn - so that the words go with it too, as an undo or a
 * delete takes it away or a Clean-up draws it anew (./tiedSaying). None where it is not on the page yet.
 */
export function aboutPutDown(came: readonly { id: number }[], open: OpenTold | undefined, read: Pick<SmilesDrawn, "asCame" | "unshown"> = {}): { atoms: readonly number[]; lit: readonly number[] } {
  const told = open === OPEN_NOT_TOLD ? undefined : open;
  const lit = openCentresAmong(told, came);
  const centresAlone = lit.length > 0 && !told!.bonds && !told!.axes && !told!.ends && !read.asCame && !read.unshown?.length;
  return { atoms: centresAlone ? lit : came.map((a) => a.id), lit };
}

type Page = { getState(): EditorState; subscribe(told: (now: EditorState) => void): () => void };

/** How long the drawing is left alone before what it leaves open is counted anew, in ms: an edit gone on with is counted once, as it ends. */
export const RECOUNT_AFTER_MS = 300;

/**
 * What a structure just put down leaves open (chem/fromSmiles `Arrived.opens`), worked out now that it is on the page, and told to
 * `say`, unless nothing is open. `atoms`: its atoms on the page, by id - none where it is not there yet, held for a gesture to end.
 * It is told of the drawing as it is: edited meanwhile, the count is dropped and made anew of these atoms as they are drawn now
 * (`counted`); with all of them gone - an undo, a delete - it is dropped and this ends, and made anew should a redo or an undo bring
 * them back. (Until then it only looks, as the drawing changes, whether the last of them there is back: no atom's id is given twice.)
 */
export function opensSaid(page: Page, atoms: readonly number[], opens: Opens | undefined, say: (open: OpenTold) => void, counted: typeof opensAt = opensAt): Promise<void> {
  if (!opens) return Promise.resolve();
  return new Promise((done, fail) => {
    let model = page.getState().model;
    const put = asDrawn(model, atoms);
    let drawn = put;
    let counting: AbortController | undefined;
    let settling: ReturnType<typeof setTimeout> | undefined;
    // (all gone: the last of them that was there)
    let gone: number | null = null;
    let last = atoms[0];
    const count = () => {
      const mine = (counting = new AbortController());
      const ended = (end: () => void) => () => {
        if (mine.signal.aborted) return;
        off();
        end();
      };
      (drawn === put ? opens : counted(model, atoms))(mine.signal).then(
        (open) => ended(() => (open && say(open), done()))(),
        (why: unknown) => ended(() => fail(why))(),
      );
    };
    const off = page.subscribe((now) => {
      if (now.model === model) return;
      model = now.model;
      if (gone != null && !model.atoms.some((a) => a.id === gone)) return;
      const as = asDrawn(model, atoms);
      if (as === drawn) return;
      drawn = as;
      counting?.abort();
      clearTimeout(settling);
      const { byId } = pageIndex(model);
      const there = atoms.find((id) => byId.has(id));
      if (there == null) {
        gone = last;
        done();
        return;
      }
      gone = null;
      last = there;
      settling = setTimeout(count, RECOUNT_AFTER_MS);
    });
    count();
  });
}
