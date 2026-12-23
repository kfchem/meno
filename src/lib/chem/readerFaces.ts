import { hasLetter, lacksLetter } from "./labelFonts";
import { EMBED_FALLBACK_FAMILY } from "./svgFonts";

/**
 * The typefaces a metafile names for the letters its own typeface has not -
 * Japanese ones in Arial, an emoji. A metafile's text is characters and the
 * name of the typeface they are looked up in, and a reader that draws its
 * EMF+ records looks in that one typeface alone: a letter it has not is an
 * empty box. So such letters are named a typeface that has them, one that
 * every Windows comes with (Windows 11's list of fonts, those of no optional
 * package), and Office on a Mac too - but for `EMOJI` - and the character set
 * of their writing ([MS-WMF] 2.1.1.5), for a reader that has not the
 * typeface to pick another by.
 *
 * Which writing a Chinese character belongs to, the code pages the character
 * sets stand for say, as the web view's own decoder has them (the Encoding
 * Standard's indexes). Each typeface below has every letter of what it is
 * said here to have.
 */
export type ReaderFace = {
  readonly face: string;
  readonly charset: number;
  /** How far its line's top is over the baseline, in ems: of those that have letters beyond the Basic Multilingual Plane, which EMF+ sets by their line's top. */
  readonly ascent?: number;
};

/** DEFAULT_CHARSET: whichever the typeface has. */
export const ANY_CHARSET = 1;

type Letters = () => ReadonlySet<string>;
/** A writing: its typeface, the letters that tell of it (its code page), and those the typeface has. */
type Writing = ReaderFace & { readonly letters: Letters; readonly has: Letters };

const span = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The letters of an encoding whose two bytes are in `leads` and `trails`, after a byte `shift` where it takes one; read once, when first asked for. */
function letters(encoding: string, leads: readonly number[], trails: readonly number[], shift?: number): Letters {
  let read: Set<string> | undefined;
  return () => {
    if (read) return read;
    const bytes: number[] = [];
    for (const lead of leads) for (const trail of trails) bytes.push(...(shift === undefined ? [] : [shift]), lead, trail);
    // (less two bytes that are no letter, and the letters left to whoever uses the table)
    return (read = new Set(new TextDecoder(encoding).decode(Uint8Array.from(bytes)).replace(/[\uFFFD\p{Co}]/gu, "")));
  };
}
const both = (a: Letters, b: Letters): Letters => {
  let read: Set<string> | undefined;
  return () => (read ??= new Set([...a(), ...b()]));
};

// (code page 932, but for the rows left to its user; and the characters in common use in Japanese that it has not)
const JIS = both(letters("shift_jis", [...span(0x81, 0x9f), ...span(0xe0, 0xef), ...span(0xfa, 0xfc)], span(0x40, 0xfc)), () => new Set("剝塡頰"));
const KOREAN_LETTERS = letters("euc-kr", span(0x81, 0xfe), span(0x41, 0xfe));
const BIG5 = letters("big5", span(0xa1, 0xf9), [...span(0x40, 0x7e), ...span(0xa1, 0xfe)]);

const JAPANESE: Writing = { face: "Yu Gothic", charset: 0x80, letters: JIS, has: both(JIS, letters("euc-jp", span(0xa1, 0xfe), span(0xa1, 0xfe), 0x8f)) };
// (told by GB 2312, the simplified characters: code page 936 has the traditional ones as well)
const SIMPLIFIED: Writing = { face: "Microsoft YaHei", charset: 0x86, letters: letters("gbk", span(0xa1, 0xf7), span(0xa1, 0xfe)), has: letters("gbk", span(0x81, 0xfe), span(0x40, 0xfe)) };
const TRADITIONAL: Writing = { face: "Microsoft JhengHei", charset: 0x88, letters: BIG5, has: BIG5 };
const KOREAN: Writing = { face: "Malgun Gothic", charset: 0x81, letters: KOREAN_LETTERS, has: KOREAN_LETTERS };
/** Of writings that have as many of a text's letters, the first is taken: Japanese, as the page draws them. */
const WRITINGS = [JAPANESE, SIMPLIFIED, TRADITIONAL, KOREAN];

/** Signs, Greek and most emoji. */
const SIGNS: ReaderFace = { face: "Segoe UI Symbol", charset: ANY_CHARSET, ascent: 2210 / 2048 };
/** The emoji `SIGNS` has not. */
const EMOJI: ReaderFace = { ...SIGNS, face: "Segoe UI Emoji" };
/** Chinese characters beyond the Basic Multilingual Plane. */
const RARE: ReaderFace = { face: "SimSun-ExtB", charset: ANY_CHARSET, ascent: 220 / 256 };

/** Letters of a Chinese, Japanese or Korean text, its punctuation, full-width and squared forms and Roman numerals among them. */
const EAST_ASIAN = /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Bopomofo}\u2150-\u218F\u3001-\u33FF\uFE30-\uFE4F\uFF01-\uFFEE]$/u;
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL = /\p{Script=Hangul}/u;
/** The emoji of Unicode 7 and later, by their blocks. */
const LATER_EMOJI =
  /^[\u{1F32D}-\u{1F32F}\u{1F37E}\u{1F37F}\u{1F3CF}-\u{1F3D3}\u{1F3F8}-\u{1F3FF}\u{1F4FF}\u{1F54B}-\u{1F54E}\u{1F57A}\u{1F5A4}\u{1F643}\u{1F644}\u{1F6D0}-\u{1F6DF}\u{1F6F4}-\u{1F6FF}\u{1F7E0}-\u{1F7FF}\u{1F90C}-\u{1FAFF}]$/u;
const A_SIGN = /^[\p{Script=Common}\p{Script=Inherited}\p{Script=Greek}]$/u;
/** What has no typeface of its own: white space, and what comes with a letter - an accent, a variation selector, a joiner. */
const WITH_A_LETTER = /^[\s\p{M}\p{Default_Ignorable_Code_Point}]$/u;

/** The writing a text is in: kana tells Japanese and Hangul Korean; Chinese characters alone, the writing that has the most of them. Undefined for a text with no such letter. */
function writingOf(text: string): Writing | undefined {
  if (KANA.test(text)) return JAPANESE;
  if (HANGUL.test(text)) return KOREAN;
  const asked = [...text].filter((ch) => EAST_ASIAN.test(ch));
  let best: Writing | undefined;
  let most = -1;
  if (asked.length)
    for (const w of WRITINGS) {
      const n = asked.filter((ch) => w.letters().has(ch)).length;
      if (n > most) [best, most] = [w, n];
    }
  return best;
}

/** The typeface to name for a letter of a text in `writing`; undefined for the drawing's own, `family`. */
function faceFor(ch: string, family: string, writing: () => Writing | undefined): ReaderFace | undefined {
  // (a letter of two code units is never left to the drawing's own: EMF+ cannot look it up, and what it is set by there is not known of that)
  const beyond = ch.length === 2;
  if (EAST_ASIAN.test(ch)) {
    // (IBM Plex Sans JP has it, but comes with Meno alone: its reader has it not)
    if (!beyond && family !== EMBED_FALLBACK_FAMILY && hasLetter(family, ch)) return undefined;
    if (beyond) return RARE;
    const own = writing() ?? JAPANESE;
    if (own.has().has(ch)) return own;
    return WRITINGS.find((w) => w.letters().has(ch)) ?? WRITINGS.find((w) => w.has().has(ch)) ?? own;
  }
  if (LATER_EMOJI.test(ch)) return EMOJI;
  const wanted = beyond || lacksLetter(family, ch) || (/^\p{Emoji_Presentation}$/u.test(ch) && !hasLetter(family, ch));
  if (!wanted) return undefined;
  const own = writing();
  if (own?.letters().has(ch)) return own;
  return beyond || A_SIGN.test(ch) ? SIGNS : undefined;
}

/** Letters of a text, next to one another, in one typeface: which one is their first, and the typeface - unset for the drawing's own. */
export type FacePart = { text: string; from: number; as?: ReaderFace };

/**
 * `text`, set in the typeface `family`, by what a metafile names each of its
 * letters: the parts it is written in, white space and accents with the
 * letter before them. `whole` is the words it stands among, which tell the
 * writing it is in. One part of its own typeface where that has every letter.
 */
export function faceParts(text: string, family: string, whole = text): FacePart[] {
  // (Latin-1: any typeface's own)
  if (!/[^\0-\xFF]/.test(text)) return [{ text, from: 0 }];
  let known: { writing: Writing | undefined } | undefined;
  const writing = () => (known ??= { writing: writingOf(whole) }).writing;
  const out: FacePart[] = [];
  let i = 0;
  let open = false; // (whether the last part holds a letter yet, and so has its typeface)
  for (const ch of text) {
    const last = out[out.length - 1];
    if (WITH_A_LETTER.test(ch)) {
      if (last) last.text += ch;
      else out.push({ text: ch, from: i });
    } else {
      const as = ch <= "\xFF" ? undefined : faceFor(ch, family, writing);
      if (last && (!open || last.as === as)) {
        last.text += ch;
        if (as) last.as = as;
      } else out.push({ text: ch, from: i, ...(as ? { as } : {}) });
      open = true;
    }
    i++;
  }
  return out;
}

/** Whether a character is one a reader draws nothing for - a joiner, a variation selector - so that a record that looks each up by itself leaves it out. */
export const drawnAsNothing = (ch: string) => /^\p{Default_Ignorable_Code_Point}$/u.test(ch);

/** How far the top of a line in `face` is over its baseline, in ems, of the typefaces letters beyond the Basic Multilingual Plane are named. */
export const lineAscent = (face: string) => [SIGNS, EMOJI, RARE].find((f) => f.face === face)?.ascent ?? 1;
