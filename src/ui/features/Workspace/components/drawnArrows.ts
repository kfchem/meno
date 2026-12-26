import { useEffect, useMemo } from "react";
import { inArrowReach, wordsSet } from "../../../../lib/chem/captions";
import { wordsLines } from "../../../../lib/chem/arrowBranches";
import type { LabelSet, LayoutOptions } from "../../../../lib/chem/layout2d";
import { useEditor, useEditorStore } from "../store";
import type { Caption, EditorState } from "../store/types";
import { pageAsLaid, type ArrowWordsPage, type Laid, type LaidPage } from "../utils/arrowWords";

/*
 * Reaction arrows and the words over and under them as they are drawn: the
 * arrow as long as its words as far as there is room, words too long for it
 * even so in lines (utils/arrowWords).
 */

/** The labels' size, and a point's, in the drawing's units: what words on the page are set at (lib/chem/captions `wordsFontPx`). */
type Sizes = { fontPx: number; pointPx?: number };

/**
 * An arrow put down by itself (`id`, as it now stands): which of `words` - its words before it was moved - are over it again, by id
 * the arrow's (within its reach, where they stand: lib/chem/captions `inArrowReach`), and which are theirs alone (null).
 */
export function wordsKeptBy(s: Pick<EditorState, "arrows" | "captions">, id: number, words: readonly number[], sizes: Sizes, set: LabelSet): Map<number, number | null> {
  const arrow = s.arrows.find((a) => a.id === id);
  return new Map(
    words.map((w) => {
      const c = s.captions.find((x) => x.id === w);
      if (!c || !arrow) return [w, null];
      const r = wordsSet(c, sizes, set);
      return [w, wordsLines(arrow).some((l) => inArrowReach(c, { w: r.halfW, h: r.halfH }, l, sizes.fontPx)) ? id : null];
    }),
  );
}

/** What the room of an arrow's words is worked out from, as the page stands: told anew only as one of these changes. */
export function useArrowWordsPage(): ArrowWordsPage {
  const model = useEditor((s) => s.model);
  const arrows = useEditor((s) => s.arrows);
  const captions = useEditor((s) => s.captions);
  const pluses = useEditor((s) => s.pluses);
  const shapes = useEditor((s) => s.shapes);
  const pictures = useEditor((s) => s.pictures);
  const cycles = useEditor((s) => s.cycles);
  const pdfs = useEditor((s) => s.pdfs);
  const texts = useEditor((s) => s.texts);
  const molecules3d = useEditor((s) => s.molecules3d);
  return useMemo(() => ({ model, arrows, captions, pluses, shapes, pictures, cycles, pdfs, texts, molecules3d }), [model, arrows, captions, pluses, shapes, pictures, cycles, pdfs, texts, molecules3d]);
}

/** The page's arrows and captions as they are drawn (utils/arrowWords `pageAsLaid`) - beside words being written, as those lie. */
function useLaid(opts: LayoutOptions): LaidPage {
  const page = useArrowWordsPage();
  const n = useEditor((s) => s.captionEdit?.n);
  const writing = useEditor((s) => s.wordsWriting);
  return useMemo(() => pageBeside(page, writing && writing.n === n ? writing.words : null, opts), [page, writing, n, opts]);
}

export const useWordsAsLaid = (opts: LayoutOptions): Laid[] => useLaid(opts).captions;
export const useArrowsAsLaid = (opts: LayoutOptions) => useLaid(opts).arrows;

/** The page's arrows and captions as they are laid beside `words`, being written: in place of their own, or - new - with the rest. */
export function pageBeside(page: ArrowWordsPage, words: Caption | null, opts: LayoutOptions): LaidPage {
  if (!words) return pageAsLaid(page, opts);
  const own = page.captions?.some((c) => c.id === words.id);
  const captions = own ? page.captions!.map((c) => (c.id === words.id ? words : c)) : [...(page.captions ?? []), words];
  const laid = pageAsLaid({ ...page, captions }, opts);
  return { arrows: laid.arrows, captions: laid.captions.slice(0, page.captions?.length ?? 0) };
}

/** The page's captions as they are laid beside `words` (`pageBeside`). */
export const laidBeside = (page: ArrowWordsPage, words: Caption | null, opts: LayoutOptions): Laid[] => pageBeside(page, words, opts).captions;

/** Words being written over an arrow, or to go over one - `words`, of writing `n` - told to the rest as they change, and gone as they go. */
export function useWordsWriting(words: Caption | null, n: number) {
  const store = useEditorStore();
  const said = words ? JSON.stringify(words) : null;
  useEffect(() => {
    const s = store.getState();
    if (said) s.setWordsWriting({ n, words: JSON.parse(said) as Caption });
    else if (s.wordsWriting?.n === n) s.setWordsWriting(null);
  }, [store, n, said]);
  useEffect(
    () => () => {
      const s = store.getState();
      if (s.wordsWriting?.n === n) s.setWordsWriting(null);
    },
    [store, n],
  );
}
