import { openFont, type OpenFont } from "./fontSubset";
import { BOLD, lacksLetter, REGULAR, type Cut } from "./labelFonts";

/**
 * The letters a picture carries. A picture's text is set by the advance
 * widths of the typefaces Meno ships, so a reader that draws it in another
 * typeface puts the letters where they do not belong - a subscript on the
 * letter before it. For those typefaces the SVG therefore holds, in an
 * `@font-face` rule, the letters its text uses: a subset of each face
 * (./fontSubset), as a `data:` URL. The text stays text. A typeface Meno does
 * not ship - one the chemist picked from the computer's own - is only
 * named, as its licence is not Meno's to judge; the letters it has not -
 * Japanese ones, in Times New Roman - are carried, being drawn in one Meno
 * ships.
 *
 * The faces are handed in: the app from its own files, the scripts from the
 * files of the same folders (`registerEmbeddableFace`). With none handed in,
 * a picture carries no letters.
 */

type Face = { family: string; weight: number; italic: boolean; font: OpenFont };

/** The weight letters set so are drawn in. */
const weightOf = (as: Cut): number => as.weight ?? (as.bold ? BOLD : REGULAR);

const faces: Face[] = [];

const key = (family: string) => family.trim().toLowerCase();

/** The family a letter that a typeface lacks is looked for in, once it has been registered. */
export const EMBED_FALLBACK_FAMILY = "IBM Plex Sans JP";

/**
 * Hands in one face of a typeface Meno ships (a TrueType file), to be
 * carried by the pictures written from now on. The same face again replaces it.
 */
export function registerEmbeddableFace(family: string, style: Cut, bytes: Uint8Array): void {
  const face: Face = { family, weight: weightOf(style), italic: !!style.italic, font: openFont(bytes) };
  const at = faces.findIndex((f) => key(f.family) === key(family) && f.weight === face.weight && f.italic === face.italic);
  if (at >= 0) faces[at] = face;
  else faces.push(face);
}

/** Whether any face of `family` is handed in. */
export function hasEmbeddableFace(family: string): boolean {
  return faces.some((f) => key(f.family) === key(family));
}

/** The characters of a picture's text, by the typeface it is set in and how: its weight, italic. */
export type TextUse = Map<string, { family: string; weight: number; italic: boolean; codes: Set<number> }>;

/** Notes that `text` is set in `family`, as `as` says: its letters - of a typeface that is only named, those it has not. */
export function noteText(use: TextUse, family: string, as: Cut, text: string): void {
  const [weight, italic] = [weightOf(as), !!as.italic];
  const carried = hasEmbeddableFace(family) ? family : EMBED_FALLBACK_FAMILY;
  const letters = carried === family ? [...text] : [...text].filter((ch) => lacksLetter(family, ch));
  if (!letters.length || !hasEmbeddableFace(carried)) return;
  const k = `${key(carried)}|${weight}${italic ? "i" : ""}`;
  let entry = use.get(k);
  if (!entry) use.set(k, (entry = { family: carried, weight, italic, codes: new Set() }));
  for (const ch of letters) entry.codes.add(ch.codePointAt(0)!);
}

/** The face of `family` for a weight and a slant: that one, else its upright one. */
function faceOf(family: string, weight: number, italic: boolean): Face | undefined {
  const own = faces.filter((f) => key(f.family) === key(family));
  return (
    own.find((f) => f.weight === weight && f.italic === italic) ??
    own.find((f) => f.weight === weight && !f.italic) ??
    own.find((f) => f.weight === REGULAR && !f.italic) ??
    own[0]
  );
}

/** Unicode ranges for `unicode-range`: runs written as U+41-5A. */
export function rangesOf(codes: readonly number[]): string {
  const out: string[] = [];
  for (let i = 0; i < codes.length; ) {
    let j = i;
    while (j + 1 < codes.length && codes[j + 1] === codes[j] + 1) j++;
    const hex = (c: number) => c.toString(16).toUpperCase();
    out.push(i === j ? `U+${hex(codes[i])}` : `U+${hex(codes[i])}-${hex(codes[j])}`);
    i = j + 1;
  }
  return out.join(",");
}

const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Bytes as base64 (RFC 4648). */
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += BASE64[(n >> 18) & 63] + BASE64[(n >> 12) & 63];
    out += i + 1 < bytes.length ? BASE64[(n >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? BASE64[n & 63] : "=";
  }
  return out;
}

/**
 * The `<defs>` that carries the letters of `use`: one `@font-face` per face
 * used, named as the typeface is - so the text's own `font-family` finds it
 * first - and limited by `unicode-range` to the letters it holds, so that
 * several pictures in one page, each with its own, add up. A letter the
 * typeface has not goes to IBM Plex Sans JP's face, where it is handed in
 * and has it. Empty where nothing is to be carried.
 */
export function embeddedFonts(use: TextUse): string {
  // (per face: the characters it is to hold)
  const wanted = new Map<Face, Set<number>>();
  const add = (face: Face, code: number) => {
    let set = wanted.get(face);
    if (!set) wanted.set(face, (set = new Set()));
    set.add(code);
  };
  const next = faces.find((f) => key(f.family) === key(EMBED_FALLBACK_FAMILY) && f.weight === REGULAR && !f.italic);
  for (const { family, weight, italic, codes } of use.values()) {
    const face = faceOf(family, weight, italic);
    if (!face) continue;
    for (const code of codes) {
      if (face.font.glyphOf(code) > 0) add(face, code);
      else if (next && next !== face && next.font.glyphOf(code) > 0) add(next, code);
    }
  }
  const rules: string[] = [];
  for (const [face, codes] of wanted) {
    if (!codes.size) continue;
    const cut = face.font.subset(codes, "Meno subset");
    const held = cut.codePoints;
    rules.push(
      `@font-face{font-family:'${face.family}';font-weight:${face.weight};font-style:${face.italic ? "italic" : "normal"};` +
        `src:url(data:font/ttf;base64,${toBase64(cut.bytes)}) format('truetype');unicode-range:${rangesOf(held)}}`,
    );
  }
  return rules.length ? `<defs><style type="text/css">${rules.join("")}</style></defs>` : "";
}
