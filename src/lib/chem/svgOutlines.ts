import { LEANED, letterPlaces, type Cut, type LabelFont } from "./labelFonts";

/**
 * A run's letters drawn as shapes, for a picture that is made a bitmap: with
 * no typeface in it, it is whole as soon as it is drawn. A browser reads a
 * face that an image carries only as a letter first needs it - after the
 * image has said it is ready, for a letter the face before it lacks - and
 * draws the whole text empty until it has: the first picture copied of
 * Japanese words in a Latin typeface had none of them. The shapes are those
 * the canvas draws, from the same files, at the same places: a typeface the
 * chemist installed, which an image is not given everywhere, among them.
 *
 * A picture kept as text (an SVG written to a file, a metafile) is not
 * written so: ./svgPieces.
 */
export type OutlinedRun = {
  /** The letters' shapes, as an SVG's path data. */
  d: string;
  /** Those of upright letters standing in for bold ones: to be thickened (`THICKENED`). */
  thickened: string;
};

/** A letter that is not known to stand by itself: a mark set on the letter before it, or one of a script whose letters join (Arabic), change places (Devanagari) or run from the right (Hebrew). */
const NOT_BY_ITSELF =
  /\p{M}|[^\p{Script=Common}\p{Script=Inherited}\p{Script=Unknown}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Bopomofo}]/u;
/** What shows nothing: a space, a joiner. */
const NOTHING_SEEN = /^[\s\p{Cf}]$/u;

/**
 * A run set in `font` at (x, y), its baseline's start, y down, at `size`, as
 * shapes: `as`, where it is set bold or italic, how. Undefined where a letter
 * of it is in no file Meno has read - an emoji, a rare character - or does not
 * stand by itself: such a run is left as text, the whole of it, for the
 * browser to set in the computer's own typefaces, which are there at once. How
 * wide those letters are, and in what order they stand, only the browser
 * knows: shapes set after them would lie over them.
 */
export function outlinedRun(font: Pick<LabelFont, "advance" | "places" | "owns" | "outline">, text: string, x: number, y: number, size: number, as: Cut = {}): OutlinedRun | undefined {
  if (NOT_BY_ITSELF.test(text)) return undefined;
  const out: OutlinedRun = { d: "", thickened: "" };
  const places = letterPlaces(font, text);
  let i = 0;
  for (const ch of text) {
    const at = places[i++];
    if (NOTHING_SEEN.test(ch)) continue;
    const outline = font.outline(ch);
    if (!outline?.length) return undefined;
    const own = !!font.owns?.(ch);
    const d = shape(outline, x + at * size, y, size, as.italic && !own ? LEANED : 0);
    if (as.bold && !own) out.thickened += d;
    else out.d += d;
  }
  return out;
}

/** A coordinate as it is written: to a hundred-thousandth of the drawing's unit, well under any pixel. */
const n = (v: number) => Math.round(v * 1e5) / 1e5;

/** One letter's path data, its origin at (x, y), leaning `lean` to the right for each step up. */
function shape(outline: NonNullable<ReturnType<LabelFont["outline"]>>, x: number, y: number, size: number, lean: number): string {
  const p = (cx: number, cy: number) => `${n(x + (cx - lean * cy) * size)} ${n(y + cy * size)}`;
  let d = "";
  for (const c of outline) {
    if (c.type === "Z") d += "Z";
    else if (c.type === "Q") d += `Q${p(c.x1, c.y1)} ${p(c.x, c.y)}`;
    else if (c.type === "C") d += `C${p(c.x1, c.y1)} ${p(c.x2, c.y2)} ${p(c.x, c.y)}`;
    else d += `${c.type}${p(c.x, c.y)}`;
  }
  return d;
}
