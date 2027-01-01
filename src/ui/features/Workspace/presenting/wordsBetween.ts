/**
 * Words on the page on their way to being others (docs/PRESENTING.md, *One thing becoming another*): a word both have goes from where it
 * stands in the one to where it stands in the other - stands still, where that is one place -, and so do the letters two formulas
 * share; the rest of the one goes where it stands as the rest of the other comes. Pure: no React, no canvas.
 */
import { wordsFontPx, wordsLabelSet, wordsSet, type Words } from "../../../../lib/chem/captions";
import { labelFont, letterPlaces } from "../../../../lib/chem/labelFonts";
import { placeLabel, type LabelSet, type PlacedRun } from "../../../../lib/chem/layout2d";
import { colourBetween } from "../utils/becoming";

/** Letters set in one piece: where they begin, from the middle of their words, on their baseline; and how large. */
type Spot = { x: number; y: number; size: number };
/** Letters that go together: where they are in the one and in the other, their colours there - none of their own, the labels' -, and whether they are there all the way, going or coming. */
export type Letters = { text: string; italic: boolean; bold: boolean; weight?: number; family?: string; a: Spot; b: Spot; colors: [string | undefined, string | undefined]; way: "stays" | "goes" | "comes" };

/** Letters of one run as they are set: a run's piece of a word, or one of its letters. */
type Piece = Pick<PlacedRun, "text" | "x" | "y" | "size" | "italic" | "bold" | "weight" | "color" | "family">;
/** A word: its letters, as many pieces as it is set in runs - a formula's figures ones of their own -, and where it begins. */
type Word = { text: string; pieces: Piece[]; at: Spot };

/** Where each letter of a piece is drawn, and its end. */
const placesOf = (r: Piece, own: LabelSet) => letterPlaces(labelFont(r.family ?? own.fontFamily), r.text).map((p) => r.x + p * r.size);

/** The words of `c` where the page draws them, about their middle: each run cut at its spaces, a word going on from run to run. */
function wordsOf(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet): Word[] {
  const [fs, own] = [wordsFontPx(c, sizes), wordsLabelSet(c, set)];
  return wordsSet(c, sizes, set, { x: 0, y: 0 }).items.flatMap((t) => {
    const words: Word[] = [];
    let open = false;
    for (const { mark, family, ...r } of placeLabel(t, fs, own)) {
      if (mark) continue;
      const run: Piece = { ...r, ...(family || c.font ? { family: family ?? c.font } : {}) };
      const places = placesOf(run, own);
      let piece: Piece | null = null;
      [...run.text].forEach((ch, i) => {
        if (!ch.trim()) {
          open = false;
          piece = null;
          return;
        }
        if (piece) piece.text += ch;
        else {
          piece = { ...run, text: ch, x: places[i] };
          if (open) words[words.length - 1].pieces.push(piece);
          else words.push({ text: "", pieces: [piece], at: { x: piece.x, y: t.y, size: fs } });
          open = true;
        }
        words[words.length - 1].text += ch;
      });
    }
    return words;
  });
}

/** A word letter by letter, each where the page draws it. */
const lettersOf = (w: Word, own: LabelSet): Piece[] =>
  w.pieces.flatMap((r) => {
    const places = placesOf(r, own);
    return [...r.text].map((text, i) => ({ ...r, text, x: places[i] }));
  });

/** Whether it is a formula rather than a word: a figure in it, or two capitals. */
const isFormula = (w: string) => /\p{L}/u.test(w) && (/\d/.test(w) || (w.match(/\p{Lu}/gu)?.length ?? 0) > 1);

/** Which of `b` each of `a` is, in order and as many as can be (the longest they share); -1, none. */
export function shared<T>(a: readonly T[], b: readonly T[], same: (x: T, y: T) => boolean): number[] {
  const most = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) most[i][j] = same(a[i], b[j]) ? 1 + most[i + 1][j + 1] : Math.max(most[i + 1][j], most[i][j + 1]);
  const of = a.map(() => -1);
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (same(a[i], b[j]) && most[i][j] === 1 + most[i + 1][j + 1]) of[i++] = j++;
    else if (most[i + 1][j] >= most[i][j + 1]) i++;
    else j++;
  }
  return of;
}

const alike = (p: Piece, q: Piece) => p.text === q.text && !!p.italic === !!q.italic && !!p.bold === !!q.bold && p.weight === q.weight && p.family === q.family;
const spot = (r: Piece): Spot => ({ x: r.x, y: r.y, size: r.size });
const lettered = (r: Piece, a: Spot, b: Spot, colors: Letters["colors"], way: Letters["way"]): Letters => ({ text: r.text, italic: !!r.italic, bold: !!r.bold, ...(r.weight ? { weight: r.weight } : {}), ...(r.family ? { family: r.family } : {}), a, b, colors, way });

/** Letters gone with their word, or - with none - their words: from `from` to `to`, as much larger as those are. */
function carried(r: Spot, from: Spot, to: Spot): Spot {
  const k = to.size / from.size;
  return { x: to.x + (r.x - from.x) * k, y: to.y + (r.y - from.y) * k, size: r.size * k };
}

/** The letters of the words `a` on their way to being `b`, set in a drawing whose labels are `sizes` and `set`. */
export function wordsBetween(a: Words, b: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet): Letters[] {
  const [A, B] = [wordsOf(a, sizes, set), wordsOf(b, sizes, set)];
  const [midA, midB] = [a, b].map((c): Spot => ({ x: 0, y: 0, size: wordsFontPx(c, sizes) }));
  const out: Letters[] = [];
  const goes = (r: Piece, from: Spot, to: Spot) => out.push(lettered(r, spot(r), carried(spot(r), from, to), [r.color, r.color], "goes"));
  const comes = (r: Piece, from: Spot, to: Spot) => out.push(lettered(r, carried(spot(r), to, from), spot(r), [r.color, r.color], "comes"));
  /** Two words that are one another's: what they share staying, letter by letter or run by run. */
  const pair = (p: Word, q: Word, [of, to]: [Piece[], Piece[]]) => {
    const which = shared(of, to, alike);
    of.forEach((r, i) => {
      const s = to[which[i]];
      if (s) out.push(lettered(r, spot(r), spot(s), [r.color, s.color], "stays"));
      else goes(r, p.at, q.at);
    });
    to.forEach((s, j) => !which.includes(j) && comes(s, p.at, q.at));
  };
  const words = shared(A, B, (p, q) => p.text === q.text);
  // (between two words both have, as many formulas in the one as in the other are each other's, in order)
  const left = { a: [] as Word[], b: [] as Word[] };
  const between = () => {
    const [f, g] = [left.a.filter((w) => isFormula(w.text)), left.b.filter((w) => isFormula(w.text))];
    const both = f.length === g.length ? f.length : 0;
    for (let i = 0; i < both; i++) pair(f[i], g[i], [lettersOf(f[i], wordsLabelSet(a, set)), lettersOf(g[i], wordsLabelSet(b, set))]);
    for (const w of left.a) if (!both || !f.includes(w)) w.pieces.forEach((r) => goes(r, midA, midB));
    for (const w of left.b) if (!both || !g.includes(w)) w.pieces.forEach((r) => comes(r, midA, midB));
    left.a = [];
    left.b = [];
  };
  let j = 0;
  A.forEach((w, i) => {
    if (words[i] < 0) return void left.a.push(w);
    while (j < words[i]) left.b.push(B[j++]);
    between();
    pair(w, B[j], [w.pieces, B[j].pieces]);
    j++;
  });
  while (j < B.length) left.b.push(B[j++]);
  between();
  return out;
}

/** Where letters are `u` of the way (0 to 1), how large, in what colour - `ink`, that of those with none of their own -, and how strong. */
export function lettersAt(l: Letters, u: number, ink: string): Spot & { color: string; strength: number } {
  const at = (p: number, q: number) => (u >= 1 ? q : p + (q - p) * u);
  const color = colourBetween(l.colors[0] ?? ink, l.colors[1] ?? ink, u);
  return { x: at(l.a.x, l.b.x), y: at(l.a.y, l.b.y), size: at(l.a.size, l.b.size), color, strength: l.way === "stays" ? 1 : l.way === "goes" ? 1 - u : u };
}
