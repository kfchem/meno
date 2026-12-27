/**
 * *Draw as structure* on the menu of words on the page (docs/EDITOR-2D.md, *Text*, *Drawn as a structure*): the field Space pressed twice
 * opens, beside the words, with them typed in it - a name, a SMILES, whatever that field takes, read there and by nothing else
 * (QuickAdd `given`). The words stay as they are.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import type { EditorState } from "../store/types";
import { editorLayoutOptions } from "../layoutOptions";
import { captionBox } from "./extent";
import { joinedSmiles } from "./looksLikeSmiles";

/** How far past the words' right edge, in bonds, what is drawn is put down - or in the free room nearest there, as all the field draws is; the field stands beside the words, from that edge on. Words in a conversation's frame are drawn in it, where it has room (./quickAddSmiles). */
const PAST = 3;

/** Words as the field takes them: one line - a SMILES broken over two joined, as one pasted there is (./looksLikeSmiles `joinedSmiles`). */
export const wordsForField = (text: string): string => joinedSmiles(text) ?? text.trim().replace(/\s+/g, " ");

/**
 * What *Draw as structure* on the words `id` does: none where there are no such words, or no letter in them. `canvas`: the point of the
 * page `at` in the canvas and how big the canvas is, asked as it is done; none, where it is not drawn yet.
 */
export function drawWordsOffered(
  store: { getState(): Pick<EditorState, "captions" | "docStyle" | "setQuickAdd"> },
  id: number,
  canvas: (at: { x: number; y: number }) => { x: number; y: number; within: { width: number; height: number } } | null,
): (() => void) | undefined {
  const words = store.getState().captions.find((c) => c.id === id);
  const given = words && wordsForField(words.text);
  if (!given) return undefined;
  return () => {
    const st = store.getState();
    const box = captionBox(words, editorLayoutOptions(styleOf(st.docStyle)));
    const y = (box.y0 + box.y1) / 2;
    const at = { x: box.x1 + PAST * NOMINAL_BOND_LENGTH, y };
    const on = canvas({ x: box.x1, y });
    if (on) st.setQuickAdd({ at, ...on, typed: true, given, wordsAt: { x: (box.x0 + box.x1) / 2, y }, aim: { at } });
  };
}
