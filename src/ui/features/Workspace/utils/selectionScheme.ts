import { schemeAmong } from "./copyPaste";
import { selectedOf } from "../store/slices/selectionSlice";
import type { EditorStore } from "../store";
import type { Arrow, Caption, EditorState, Plus } from "../store/types";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { ArrowWordsPage } from "./arrowWords";
import { asTaken } from "./wordsStand";

type Of = Pick<EditorState, "model" | "sel" | "arrows" | "pluses" | "captions" | "selArrows" | "selPluses" | "selCaptions">;

/**
 * The arrows, "+" signs and words a selection carries as it is moved,
 * turned, turned over, copied, cut or deleted (docs/EDITOR-2D.md, *What is
 * done to a selection*): those among its atoms (`atoms`, the selection's
 * unless said), as a reaction's are; and those selected for themselves - an
 * arrow standing alone on a slide, pointing at something - each once,
 * however it came. An arrow and the words over it are two things (the
 * maintainer, 2026-12-10): words go with a selection only where they are in
 * it themselves, never for the arrow they are over.
 */
export function selectionScheme(st: Of, atoms: Set<number> = st.sel.atoms): { arrows: Arrow[]; pluses: Plus[]; captions: Caption[] } {
  const among = schemeAmong({ ...st.model, arrows: st.arrows, pluses: st.pluses, captions: st.captions }, atoms);
  const arrowIds = new Set([...among.arrows.map((a) => a.id), ...st.selArrows]);
  const plusIds = new Set([...among.pluses.map((p) => p.id), ...st.selPluses]);
  const wordIds = new Set([...among.captions.map((c) => c.id), ...st.selCaptions]);
  return {
    arrows: st.arrows.filter((a) => arrowIds.has(a.id)),
    pluses: st.pluses.filter((p) => plusIds.has(p.id)),
    captions: st.captions.filter((c) => wordIds.has(c.id)),
  };
}

/**
 * The words over the arrows `arrows` that are not among `words`, each with
 * the arrow it is over: what a move of those arrows leaves where it stands -
 * over its arrow again only where the arrow is put within its reach
 * (document `placeMarks`, `MarkPlaces.wordsLeft`).
 */
export function wordsLeft(captions: readonly Caption[], arrows: readonly { id: number }[], words: readonly { id: number }[]): { id: number; arrow: number }[] {
  const moved = new Set(arrows.map((a) => a.id));
  const going = new Set(words.map((w) => w.id));
  return captions.flatMap((c) => (c.arrow != null && moved.has(c.arrow) && !going.has(c.id) ? [{ id: c.id, arrow: c.arrow }] : []));
}

/** `arrows` as they go without some of their words (`words`, those that go with them): from where they are drawn (./wordsStand). */
export const arrowsAlone = <A extends Arrow>(st: ArrowWordsPage & Pick<EditorState, "docStyle">, arrows: readonly A[], words: readonly Caption[]): A[] => asTaken(st, arrows, words, editorLayoutOptions(styleOf(st.docStyle))).arrows;

/** Whether the arrow or "+" `id` is carried by a selection that holds more than it: a press on it then takes all of it, as on a picture selected with more. */
export function carriedWithMore(store: EditorStore, kind: "arrow" | "plus", id: number): boolean {
  const st = store.getState();
  const carried = selectionScheme(st);
  const mine = kind === "arrow" ? carried.arrows : carried.pluses;
  if (!mine.some((x) => x.id === id)) return false;
  const others = selectedOf({ ...st, selArrows: new Set(), selPluses: new Set() }).any;
  return others || carried.arrows.length + carried.pluses.length > 1;
}
