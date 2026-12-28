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
  /** How wide each of these letters is in it, in ems, where that is more than the page keeps for one: what follows in the line stands after it. */
  readonly room?: number;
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
    // (less two bytes that are no letter, the letters left to whoever uses the table, and the small forms, which tell of no writing)
    return (read = new Set(new TextDecoder(encoding).decode(Uint8Array.from(bytes)).replace(/[\uFFFD\uFE50-\uFE6B\p{Co}]/gu, "")));
  };
}
/** Letters by their code points, from each first to its last. */
const between = (...spans: readonly (readonly [number, number])[]): Letters => () => new Set(spans.flatMap(([from, to]) => span(from, to)).map((c) => String.fromCharCode(c)));
/** Small and upright forms of signs and punctuation: a small plus raised as a charge, say. Both Chinese typefaces have them. */
const FORMS = [[0xfe10, 0xfe19], [0xfe50, 0xfe52], [0xfe54, 0xfe66], [0xfe68, 0xfe6b]] as const;
const both = (a: Letters, b: Letters): Letters => {
  let read: Set<string> | undefined;
  return () => (read ??= new Set([...a(), ...b()]));
};

// (code page 932, but for the rows left to its user and the last three, whose letters are in the rows before them too; and the characters in common use in Japanese that it has not)
const JIS = both(letters("shift_jis", [...span(0x81, 0x9f), ...span(0xe0, 0xef)], span(0x40, 0xfc)), () => new Set("剝塡頰"));
const KOREAN_LETTERS = letters("euc-kr", span(0x81, 0xfe), span(0x41, 0xfe));
const BIG5 = letters("big5", span(0xa1, 0xf9), [...span(0x40, 0x7e), ...span(0xa1, 0xfe)]);

const JAPANESE: Writing = { face: "Yu Gothic", charset: 0x80, letters: JIS, has: both(JIS, letters("euc-jp", span(0xa1, 0xfe), span(0xa1, 0xfe), 0x8f)) };
/** What Microsoft YaHei has besides code page 936's letters: Extension A's Chinese characters, those added to the first block since, the newer elements' names among them, strokes, phonetic letters and Roman numerals. */
const IN_YAHEI = between([0x3400, 0x4dbf], [0x9fa6, 0x9fff], [0x3038, 0x303a], [0x303f, 0x303f], [0x312a, 0x312d], [0x31a0, 0x31b7], [0x31e4, 0x31e5], [0x31ef, 0x31ef], [0x215f, 0x2183], [0x2185, 0x2188], ...FORMS);
// (told by GB 2312, the simplified characters: code page 936 has the traditional ones as well)
const SIMPLIFIED: Writing = { face: "Microsoft YaHei", charset: 0x86, letters: letters("gbk", span(0xa1, 0xf7), span(0xa1, 0xfe)), has: both(letters("gbk", span(0x81, 0xfe), span(0x40, 0xfe)), IN_YAHEI) };
const TRADITIONAL: Writing = { face: "Microsoft JhengHei", charset: 0x88, letters: BIG5, has: both(BIG5, between(...FORMS)) };
/** Asked for words with Hangul alone: its Chinese characters are the other writings' too. */
const KOREAN: Writing = { face: "Malgun Gothic", charset: 0x81, letters: KOREAN_LETTERS, has: KOREAN_LETTERS };
/** The writings of Chinese characters. Of those that have as many of a text's letters, the first is taken: Japanese, as the page draws them. */
const WRITINGS = [JAPANESE, SIMPLIFIED, TRADITIONAL];

/** Signs and Greek. */
const SIGNS: ReaderFace = { face: "Segoe UI Symbol", charset: ANY_CHARSET, ascent: 2210 / 2048 };
/** The same, for the marks of a letter in the drawing's own typeface: each a part of its own, set about the middle of the letter before it, where its ink is in `SIGNS`. */
export const SIGN_MARKS: ReaderFace = { ...SIGNS };
/** Emoji: all as wide as one another in it, and wider than the em the page keeps for one - but for the letters flags are written with, which are narrower. */
const FLAG_LETTERS: ReaderFace = { face: "Segoe UI Emoji", charset: ANY_CHARSET, ascent: 2210 / 2048 };
const EMOJI: ReaderFace = { ...FLAG_LETTERS, room: 2812 / 2048 };
/** Chinese characters beyond the Basic Multilingual Plane. */
const RARE: ReaderFace = { face: "SimSun-ExtB", charset: ANY_CHARSET, ascent: 220 / 256 };

/** Letters of a Chinese, Japanese or Korean text, its punctuation, full-width and squared forms and Roman numerals among them. */
const EAST_ASIAN = "[\\p{Script=Han}\\p{Script=Hangul}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Bopomofo}\\u2150-\\u218F\\u3001-\\u33FF\\uFE10-\\uFE19\\uFE30-\\uFE6B\\uFF01-\\uFFEE]";
const IS_EAST_ASIAN = new RegExp(`^${EAST_ASIAN}$`, "u");
/** Such letters next to one another, with their accents: a word, or words written without spaces. */
const EAST_ASIAN_RUN = new RegExp(`(?:${EAST_ASIAN}\\p{M}*)+`, "gu");
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HANGUL = /\p{Script=Hangul}/u;
/** Hangul next to one another, or other letters: the parts of a run that has both. */
const HANGUL_OR_NOT = /\p{Script=Hangul}+|\P{Script=Hangul}+/gu;
/** (the raised, lowered and letter-like ones among them that are Latin letters by their script: an index m, the angstrom sign) */
const A_SIGN = /^[\p{Script=Common}\p{Script=Inherited}\p{Script=Greek}\u2070-\u209F\u2100-\u214F]$/u;
/** Marks for the letter before them: a vector's arrow, a key's cap. */
const A_SIGN_MARK = /^[\u20D0-\u20DC\u20DE-\u20F0]$/u;
const AN_EMOJI = /^\p{Emoji_Presentation}$/u;
const A_PICTOGRAPH = /^\p{Emoji}$/u;
const A_FLAG_LETTER = /^\p{Regional_Indicator}$/u;
/** The selector that asks for the emoji of a letter that is a sign else. */
const AS_EMOJI = "\uFE0F";
/** What has no typeface of its own: white space, what comes with a letter - an accent, a variation selector, a joiner - and half a letter. */
const WITH_A_LETTER = /^[\s\p{M}\p{Default_Ignorable_Code_Point}\p{Cs}]$/u;

/** The writing of a text's letters other than Hangul: kana tells Japanese; Chinese characters alone, the writing that has the most of them. Undefined for a text with no such letter. */
function writingOf(text: string): Writing | undefined {
  if (KANA.test(text)) return JAPANESE;
  const asked = [...text].filter((ch) => IS_EAST_ASIAN.test(ch) && !HANGUL.test(ch));
  let best: Writing | undefined;
  let most = -1;
  if (asked.length)
    for (const w of WRITINGS) {
      const n = asked.filter((ch) => w.letters().has(ch)).length;
      if (n > most) [best, most] = [w, n];
    }
  return best;
}

/**
 * The typeface of each letter of a run of East Asian letters, by its place in
 * the run: one for them all, the first that has every one of them - the
 * drawing's own, a Korean one for a run with Hangul, that of the text's
 * `writing`, then each writing's - by its writing's letters, or by all the
 * typeface has. Only where none has them all is the run divided: at its
 * Hangul, and then letter by letter. A letter beyond the Basic Multilingual
 * Plane, which none of these has, is told apart by its caller.
 */
function facesOfRun(run: string, family: string, writing: Writing): (ReaderFace | undefined)[] {
  const units = run.length;
  const asked = [...run].filter((ch) => ch.length === 1 && IS_EAST_ASIAN.test(ch));
  // (IBM Plex Sans JP has them, but comes with Meno alone: its reader has it not)
  const own = (ch: string) => family !== EMBED_FALLBACK_FAMILY && hasLetter(family, ch);
  if (asked.every(own)) return new Array(units).fill(undefined);
  const korean = HANGUL.test(run);
  const list = [...(korean ? [KOREAN] : []), writing, ...WRITINGS];
  const one = list.find((w) => asked.every((ch) => w.letters().has(ch))) ?? list.find((w) => asked.every((ch) => w.has().has(ch)));
  if (one) return new Array(units).fill(one);
  const parts = run.match(HANGUL_OR_NOT)!;
  if (korean && parts.length > 1) return parts.flatMap((part) => facesOfRun(part, family, writing));
  return [...run].flatMap((ch) => {
    const as = own(ch) ? undefined : (list.find((w) => w.letters().has(ch)) ?? list.find((w) => w.has().has(ch)) ?? list[0]);
    return new Array(ch.length).fill(as);
  });
}

/** The typeface to name for a letter that is not East Asian, of a text in `writing`, `next` the one after it; undefined for the drawing's own, `family`. */
function faceFor(ch: string, next: string | undefined, family: string, writing: () => Writing | undefined): ReaderFace | undefined {
  // (a letter of two code units is never left to the drawing's own: EMF+ cannot look it up, and what it is set by there is not known of that)
  const beyond = ch.length === 2;
  if (A_FLAG_LETTER.test(ch)) return FLAG_LETTERS;
  if (!beyond && hasLetter(family, ch)) return undefined;
  if (AN_EMOJI.test(ch) || (A_PICTOGRAPH.test(ch) && (beyond || next === AS_EMOJI))) return EMOJI;
  if (!beyond && !lacksLetter(family, ch)) return undefined;
  const own = writing();
  if (own?.letters().has(ch)) return own;
  return beyond || A_SIGN.test(ch) ? SIGNS : undefined;
}

/** Letters of a text, next to one another, in one typeface: which one is their first, and the typeface - unset for the drawing's own. */
export type FacePart = { text: string; from: number; as?: ReaderFace };

/**
 * A reader of the words `whole`, set in the typeface `family`, by what a
 * metafile names each of their letters: of a `text` in them, from their
 * `at`-th code unit on, the parts it is written in, white space and accents
 * with the letter before them. The whole tells the writing it is in, and a
 * word of East Asian letters has one typeface, however it is marked: they are
 * read once, however many texts are asked for. One part of its own typeface
 * where that has every letter.
 */
export function facesAmong(whole: string, family: string): (text: string, at: number) => FacePart[] {
  let known: { writing: Writing | undefined } | undefined;
  const writing = () => (known ??= { writing: writingOf(whole) }).writing;
  let runs: Map<number, ReaderFace | undefined> | undefined; // (of each East Asian letter, by its place in `whole`)
  const inRun = (place: number) => {
    if (!runs) {
      runs = new Map();
      for (const m of whole.matchAll(EAST_ASIAN_RUN)) for (const [k, as] of facesOfRun(m[0], family, writing() ?? JAPANESE).entries()) runs.set(m.index + k, as);
    }
    return runs.get(place);
  };
  return (text, at) => {
    // (Latin-1: any typeface's own)
    if (!/[^\0-\xFF]/.test(text)) return [{ text, from: 0 }];
    const letters = [...text];
    const out: FacePart[] = [];
    let place = at;
    let open = false; // (whether the last part holds a letter yet, and so has its typeface)
    for (const [i, ch] of letters.entries()) {
      const last = out[out.length - 1];
      if (A_SIGN_MARK.test(ch) && open && (!last.as || last.as === SIGN_MARKS) && lacksLetter(family, ch)) out.push({ text: ch, from: i, as: SIGN_MARKS });
      else if (WITH_A_LETTER.test(ch)) {
        if (last && last.as !== SIGN_MARKS) last.text += ch;
        else out.push({ text: ch, from: i });
      } else {
        const as = ch <= "\xFF" ? undefined : !IS_EAST_ASIAN.test(ch) ? faceFor(ch, letters[i + 1], family, writing) : ch.length === 2 ? RARE : inRun(place);
        if (last && (!open || last.as === as)) {
          last.text += ch;
          if (as) last.as = as;
        } else out.push({ text: ch, from: i, ...(as ? { as } : {}) });
        open = true;
      }
      place += ch.length;
    }
    return out;
  };
}

/** Whether a character is no letter but one half of a pair of code units, left by a cut through it: every reader draws a box for it, so no record has it. */
export const halfALetter = (ch: string) => /^\p{Cs}$/u.test(ch);

/** Whether a character is a letter or a sign with room of its own, not white space or a part of the one before it. */
export const takesRoom = (ch: string) => !WITH_A_LETTER.test(ch);

/** Whether a character is one a reader draws nothing for - a joiner, a variation selector - so that a record that looks each up by itself leaves it out. */
export const drawnAsNothing = (ch: string) => /^\p{Default_Ignorable_Code_Point}$/u.test(ch);

/** Marks that stand over a letter, as over a small one. */
const OVER_A_LETTER = /^[\u20D0\u20D1\u20D4-\u20D7\u20DB\u20DC\u20E1\u20E9\u20F0]$/u;
/** How much higher than in its typeface one of `SIGN_MARKS` is set, in ems, for a letter whose ink is `top` high: a vector's arrow over a capital. */
export const markLift = (mark: string, top: number) => (OVER_A_LETTER.test(mark) ? Math.max(0, top - 0.52) : 0);

/** How far a letter leans to the right that a reader slants for want of an italic of its own, for each step up: as Windows slants it. */
const LEANED = 0.36;
/** The widest of the signs in `SIGNS` up to each code point, in ems. */
const SIGN_WIDTHS: readonly (readonly [upTo: number, width: number])[] = [[0x1fff, 0.9], [0x206f, 1.6], [0x20ff, 0.5], [0x214f, 1.1], [0x21ff, 0.9], [0x22ff, 1.1], [0x23ff, 1.25], [0x24ff, 0.85], [0x27ef, 1.1], [0x27ff, 1.4], [0x28ff, 0.6], [0x10ffff, 1.4]];
/** Letters that keep to their em's square; squared units and full-width forms go over and under it. */
const IN_ITS_SQUARE = /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]$/u;

/**
 * How far the ink of a letter reaches in the typeface it is named, at the
 * most, in ems: from where it stands to the left and to the right, over its
 * baseline and under it. The page measures such a letter by another
 * typeface, or by a white square, and leaves less room for some.
 */
export function inkReach(ch: string, as: ReaderFace, italic = false): { left: number; right: number; up: number; down: number } {
  if (as === SIGN_MARKS) return { left: 0.51, right: 0.51, up: 0.95, down: 0.25 };
  const code = ch.codePointAt(0)!;
  const [right, up, down] =
    as.face === EMOJI.face
      ? [as.room ?? 1, 1.08, 0.26]
      : as === SIGNS
        ? [SIGN_WIDTHS.find(([upTo]) => code <= upTo)![1], ...(code < 0x2e00 ? [0.95, 0.25] : [1.15, 0.44])]
        : [1, ...(IN_ITS_SQUARE.test(ch) ? [0.91, 0.15] : [1.03, 0.25])];
  return { left: italic ? LEANED * down : 0, right: right + (italic ? LEANED * up : 0), up, down };
}

/** How far the top of a line in `face` is over its baseline, in ems, of the typefaces letters beyond the Basic Multilingual Plane are named. */
export const lineAscent = (face: string) => [SIGNS, EMOJI, RARE].find((f) => f.face === face)?.ascent ?? 1;
