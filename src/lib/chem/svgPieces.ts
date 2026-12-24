import { letterPlaces, type LabelFont } from "./labelFonts";

/** A part of a run's letters, and where its first letter is set: how far from the run's start, in ems of its size. */
export type Piece = { text: string; at: number };

/** White space as XML and CSS have it, the one kind a reader of an SVG may take out: not a no-break, an en or an ideographic space, which are letters to it. */
const WHITE = /^[ \t\r\n]$/;

/** A mark set on the letter before it. */
const MARK = /^\p{M}$/u;

/** Two places no reader tells apart, in ems: what adding widths up leaves over. */
const SAME = 1e-9;

/**
 * A run's letters as an SVG's text holds them: cut before each letter whose
 * place a reader would get wrong left to itself, that letter told its own.
 *
 * A reader takes out white space at a text's start, and all but the first
 * of several spaces in a row, unless `xml:space="preserve"` - or, in SVG 2,
 * `white-space` - tells it not to: some programs know the one, some the
 * other, some neither. The letter after such a space is therefore told
 * where it goes, which every reader follows, and stands there whether the
 * space was kept or not.
 *
 * So is a letter the canvas draws nearer to the one before it, or farther
 * from it, than that one's own width (kerned): a reader kerns by rules of
 * its own, or, setting the text in the letters the picture carries, not at
 * all. And so is, in a `cut` other than the typeface's upright one - bold,
 * italic - every letter not known to be of the cut's own file, and the one
 * after it: the canvas thickens or leans an upright one there, at the
 * upright one's place, where the reader may find one of other widths. A
 * mark stays with its letter.
 */
export function svgPieces(font: Pick<LabelFont, "advance" | "places" | "owns">, text: string, cut = false): Piece[] {
  const out: Piece[] = [{ text: "", at: 0 }];
  const places = letterPlaces(font, text);
  // (at the start, one space is already one too many)
  let spaces = 1;
  // (where a reader's pen stands, by the letters' own widths, from the last place it was told)
  let pen = 0;
  // (whether the letter before is known to be the cut's own)
  let known = true;
  let i = 0;
  for (const ch of text) {
    const at = places[i++];
    const white = WHITE.test(ch);
    const letter = !white && !MARK.test(ch);
    const before = known;
    if (letter) known = !cut || !!font.owns?.(ch);
    if ((letter && (spaces > 1 || (i > 1 && !(known && before)))) || (Math.abs(at - pen) > SAME && !MARK.test(ch))) {
      out.push({ text: "", at });
      pen = at;
    }
    spaces = white ? spaces + 1 : 0;
    out[out.length - 1].text += ch;
    pen += font.advance(ch);
  }
  return out;
}

/** Whether white space of `text` is lost where a reader is not told to keep it: at its start, at its end, or more than one in a row. */
export function losesSpaces(text: string): boolean {
  return /^[ \t\r\n]|[ \t\r\n]$|[ \t\r\n]{2}/.test(text);
}
