import { labelSetOf, type Layout, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { DEFAULT_LABEL_FAMILY, lacksLetter } from "../../../../lib/chem/labelFonts";
import { readOrNot } from "../../../fonts/fileWait";
import { BUNDLED_TYPEFACES, cutRead, FALLBACK_TYPEFACE, needsFallback, typefaceRead, useLabelFonts } from "../../../fonts/typefaces";
import { cutsIn } from "../components/letterCuts";

/**
 * What `lay` lays out, with the file of every typeface its words are set in
 * read, so that a picture with its letters drawn (lib/chem/svgOutlines) has
 * them all: laid out once more where one had not been - words just typed,
 * copied before the page has drawn them - as they are placed by it. A file
 * that never comes is not waited for past `FILE_WAIT_MS`: words it was to
 * draw are left as text. For a picture that `carries` its letters as text
 * (lib/chem/svgFonts), what a typeface has not is Meno's own Japanese one's,
 * handed in apart (fonts/embeddableFaces) and not waited for here again.
 */
export async function withLetters<T extends { layout: Layout; opts: LayoutOptions }>(lay: () => T, carries = false): Promise<T> {
  const laid = lay();
  const { version } = useLabelFonts.getState();
  await readOrNot(lettersRead(laid.layout, laid.opts, carries));
  return useLabelFonts.getState().version === version ? laid : lay();
}

/** Typefaces a reader of an SVG has, or has the like of drawn to the same widths. */
const READERS_HAVE = /^(arial|helvetica)$/i;

/**
 * The typefaces of the computer's own that `layout`'s words are set in, which an SVG names and does not carry (docs/FILE-IO.md, *What is in
 * an SVG*), as they are met; none that every reader has, and none all of whose letters here it has not: those Meno's own carries.
 */
export function typefacesNamed(layout: Layout, opts: LayoutOptions): string[] {
  const own = labelSetOf(opts).fontFamily ?? "Arial";
  const words = [...layout.texts, ...(layout.solidsTexts ?? [])].flatMap((t) => (t.runs?.length ? t.runs.map((r) => ({ family: r.family ?? t.family ?? own, text: r.text })) : [{ family: t.family ?? own, text: t.text }]));
  const said = (layout.measures ?? []).filter((m) => !m.chip).map((m) => ({ family: own, text: m.text }));
  const named = [...words, ...said].filter(({ family, text }) => !(family in BUNDLED_TYPEFACES) && !READERS_HAVE.test(family) && [...text].some((ch) => ch.trim() && !lacksLetter(family, ch)));
  return [...new Set(named.map((w) => w.family))];
}

/** Once the typefaces `layout`'s words are set in have been read, or found not to be had: then drawn in the default one, as on the page. */
async function lettersRead(layout: Layout, opts: LayoutOptions, carries: boolean): Promise<void> {
  const set = labelSetOf(opts);
  const own = set.fontFamily ?? "Arial";
  const words = [...layout.texts, ...(layout.solidsTexts ?? [])];
  const said = (layout.measures ?? []).filter((m) => !m.chip).map((m) => m.text);
  const families = new Set([...words.flatMap((t) => [t.family ?? own, ...(t.runs ?? []).flatMap((r) => r.family ?? [])]), ...(said.length ? [own] : [])]);
  const texts = [...words.flatMap((t) => [t.text, ...(t.runs ?? []).map((r) => r.text)]), ...said];
  await Promise.all([
    ...[...families].map(async (family) => {
      await typefaceRead(family);
      if (useLabelFonts.getState().state[family] !== "ready") await typefaceRead(DEFAULT_LABEL_FAMILY);
    }),
    ...(!carries && needsFallback(texts) ? [typefaceRead(FALLBACK_TYPEFACE)] : []),
    ...(set.ownCuts ? words.flatMap((t) => cutsIn([t], t.family ?? own)).map(({ family, as }) => cutRead(family, as)) : []),
  ]);
}
