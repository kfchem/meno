/**
 * Words on the page answer a press as any thing on the page does
 * (docs/EDITOR-2D.md, *Text*): a click selects them alone; a click on
 * them selected alone - the whole selection as the button went down -
 * writes them anew, the caret at the click, and so does a double-click,
 * its first click having selected them; Enter, with them selected alone,
 * writes them anew too, the caret at their end. A drag moves them: alone,
 * lined up with what is near, where they are not selected or are the whole
 * selection - the selection left as it is - and the whole selection where
 * they are in it with more. What a press finds is read as the button goes
 * down, so that a click always selects first and writes only after.
 */
import type { EditorStore } from "../store";
import type { EditorState } from "../store/types";
import { selectedOf } from "../store/slices/selectionSlice";
import { pressedSelected } from "./dragCopy";
import { pageHasKeys } from "./spaceTwice";

/** What a press on words finds them: the whole selection (`alone`), in a selection that holds more (`withMore`), or not in it (`free`). */
export type WordsFound = "alone" | "withMore" | "free";

/** The words selected alone - no other words, nothing else selected - or none. */
export function wordsSelectedAlone(st: EditorState): number | null {
  if (st.selCaptions.size !== 1) return null;
  const [id] = st.selCaptions;
  if (selectedOf({ ...st, selCaptions: new Set() }).any) return null;
  return st.captions.some((c) => c.id === id) ? id : null;
}

/**
 * What a press on the words `id` finds them: the whole selection; in a
 * selection with more - selected with other things, or among the atoms
 * selected, as a structure's number is (utils/selectionScheme); or not
 * selected.
 */
export function wordsFound(st: EditorState, id: number): WordsFound {
  if (wordsSelectedAlone(st) === id) return "alone";
  return pressedSelected(st, { kind: "caption", id }) ? "withMore" : "free";
}

/** What a click does to words the press found so: written anew where they were the whole selection, else selected alone. */
export function wordsClick(found: WordsFound): "rewrite" | "select" {
  return found === "alone" ? "rewrite" : "select";
}

/** What a drag of words the press found so moves: the selection they are in with more, else they alone. */
export function wordsDrag(found: WordsFound): "selection" | "alone" {
  return found === "withMore" ? "selection" : "alone";
}

/** A key down, as `rewritesWords` reads it. */
type KeyDown = { key: string; shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean; isComposing?: boolean; target?: unknown };

/**
 * Whether a key down writes the words selected alone anew: Enter with no
 * key held with it, neither repeated nor composed, the page itself having
 * the keys - not a field, a button, a menu or words being written
 * (utils/spaceTwice `pageHasKeys`).
 */
export function rewritesWords(e: KeyDown): boolean {
  if (e.key !== "Enter" || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return false;
  return pageHasKeys(e.target);
}

/**
 * The words selected alone written anew, the caret at their end - as their
 * menu's *Edit text* does, and a click on them again at the click: whether
 * there were such words. The key's (`rewritesWords`).
 */
export function rewriteSelectedWords(st: EditorState): boolean {
  const id = wordsSelectedAlone(st);
  const c = id == null ? undefined : st.captions.find((x) => x.id === id);
  if (!c) return false;
  st.clearSel();
  st.setCaptionEdit({ id: c.id, at: { x: c.x, y: c.y } });
  return true;
}

/** No one of a kind selected: one for all, never changed. */
const NONE = new Set<number>();

/** The page `st` as if the words `id` alone were selected: nothing else selected, the rest as it is. */
export function withWordsAlone(st: EditorState, id: number): EditorState {
  return {
    ...st,
    sel: { atoms: new Set(), bonds: new Set() },
    sel3d: NONE,
    selFlow: { sets: new Set(), steps: new Set() },
    selPictures: NONE,
    selTexts: NONE,
    selCaptions: new Set([id]),
    selPdfs: NONE,
    selSlides: NONE,
    selShapes: NONE,
    selArrows: NONE,
    selPluses: NONE,
    selInks: NONE,
    selCycles: NONE,
    selConversations: NONE,
  };
}

/**
 * `store` as a move of the words `id` by themselves reads it: they alone
 * selected (`withWordsAlone`), all else as it is, the selection itself
 * untouched. utils/guiding `guideMove` lines up the selection's box with all
 * else on the page: given this, their own box, with all else - what is
 * selected too, as it stays where it is - as for an arrow or a "+" moved by
 * itself. Read afresh each time it is asked, so that the guides it shows and
 * takes away are the page's own.
 */
export function seenWithWordsAlone(store: EditorStore, id: number): EditorStore {
  let real: EditorState | null = null;
  let seen: EditorState | null = null;
  const getState = (): EditorState => {
    const now = store.getState();
    if (now !== real || !seen) {
      real = now;
      seen = withWordsAlone(now, id);
    }
    return seen;
  };
  // (nothing but its state is asked of it: never used as the hook it stands for)
  return Object.assign(Object.create(store) as EditorStore, { getState });
}
