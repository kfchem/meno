import type { LabelFont } from "./labelFonts";

/** A part of a run's letters, and where its first letter is set: how far from the run's start, in ems of its size. */
export type Piece = { text: string; at: number };

/** White space as XML and CSS have it, the one kind a reader of an SVG may take out: not a no-break, an en or an ideographic space, which are letters to it. */
const WHITE = /^[ \t\r\n]$/;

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
 */
export function svgPieces(font: Pick<LabelFont, "advance">, text: string): Piece[] {
  const out: Piece[] = [{ text: "", at: 0 }];
  let at = 0;
  // (at the start, one space is already one too many)
  let spaces = 1;
  for (const ch of text) {
    const white = WHITE.test(ch);
    if (!white && spaces > 1) out.push({ text: "", at });
    spaces = white ? spaces + 1 : 0;
    out[out.length - 1].text += ch;
    at += font.advance(ch);
  }
  return out;
}

/** Whether white space of `text` is lost where a reader is not told to keep it: at its start, at its end, or more than one in a row. */
export function losesSpaces(text: string): boolean {
  return /^[ \t\r\n]|[ \t\r\n]$|[ \t\r\n]{2}/.test(text);
}
