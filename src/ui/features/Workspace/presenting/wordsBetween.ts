/**
 * Words on the page on their way to being others, from slide to slide of a talk (docs/PRESENTING.md, *One thing becoming another*) and where
 * no hand wrote them anew (docs/LOOK.md, *Motion*; components/wordsAnew): a word both have goes from where it stands in the one to where it
 * stands in the other - stands still, where that is one place -, and so do the letters two formulas share; the rest of the one goes where
 * it stands as the rest of the other comes. Pure: no React, no canvas.
 */
import { wordsFontPx, wordsLabelSet, wordsSet, type Words } from "../../../../lib/chem/captions";
import { letterPlaces } from "../../../../lib/chem/labelFonts";
import { placeLabel, runFont, type LabelSet, type PlacedRun } from "../../../../lib/chem/layout2d";
import { segmentsCross } from "../../../../lib/layout/geometry";
import { colourBetween } from "../utils/becoming";

/** Letters set in one piece: where they begin, from the middle of their words, on their baseline; and how large. */
type Spot = { x: number; y: number; size: number };
/** Letters that go together: where they are in the one and in the other, their colours there - none of their own, the labels' -, and whether they are there all the way, going or coming; `from`, how strong as they set out, where that is not whole, or for those that come nothing. */
export type Letters = { from?: number; text: string; italic: boolean; bold: boolean; family?: string; a: Spot; b: Spot; colors: [string | undefined, string | undefined]; way: "stays" | "goes" | "comes" };

/** Letters of one run as they are set: a run's piece of a word, or one of its letters; `of`, which of its words' texts they are in, a line or a cell's. */
type Piece = Pick<PlacedRun, "text" | "x" | "y" | "size" | "italic" | "bold" | "color" | "family"> & { of: number };
/** A word: its letters, as many pieces as it is set in runs - a formula's figures ones of their own -, and where it begins. */
type Word = { text: string; pieces: Piece[]; at: Spot };

/** Where each letter of a piece is drawn, and its end. */
const placesOf = (r: Pick<Piece, "text" | "x" | "size" | "italic" | "bold" | "family">, own: LabelSet) => letterPlaces(runFont(r, own), r.text).map((p) => r.x + p * r.size);

/** The words of `c` where the page draws them, about their middle: each run cut at its spaces, a word going on from run to run - or, `whole`, each line as if it were one. */
function wordsOf(c: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet, whole = false): Word[] {
  const [fs, own] = [wordsFontPx(c, sizes), wordsLabelSet(c, set)];
  return wordsSet(c, sizes, set, { x: 0, y: 0 }).items.flatMap((t, of) => {
    const words: Word[] = [];
    let open = false;
    for (const { mark, family, ...r } of placeLabel(t, fs, own)) {
      if (mark) continue;
      const run: Piece = { ...r, of, ...(family || c.font ? { family: family ?? c.font } : {}) };
      const places = placesOf(run, own);
      let piece: Piece | null = null;
      [...run.text].forEach((ch, i) => {
        if (!whole && !ch.trim()) {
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

const alike = (p: Piece, q: Piece) => p.text === q.text && !!p.italic === !!q.italic && !!p.bold === !!q.bold && p.family === q.family;
const spot = (r: Piece): Spot => ({ x: r.x, y: r.y, size: r.size });
const lettered = (r: Piece, a: Spot, b: Spot, colors: Letters["colors"], way: Letters["way"]): Letters => ({ text: r.text, italic: !!r.italic, bold: !!r.bold, ...(r.family ? { family: r.family } : {}), a, b, colors, way });

/** Letters gone with their word, or - with none - their words: from `from` to `to`, as much larger as those are. */
function carried(r: Spot, from: Spot, to: Spot): Spot {
  const k = to.size / from.size;
  return { x: to.x + (r.x - from.x) * k, y: to.y + (r.y - from.y) * k, size: r.size * k };
}

/** Whether two words are one written otherwise - a comma after it, an ending more -: at least half of the longer's letters the same at their two ends. */
function kin(p: Word, q: Word): boolean {
  const [a, b] = [[...p.text], [...q.text]];
  const [short, long] = [Math.min(a.length, b.length), Math.max(a.length, b.length)];
  let head = 0;
  while (head < short && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < short - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return 2 * (head + tail) >= long;
}

/** The most words, or lines, looked through for those two texts share: more, and the one goes as the other comes. */
const MOST_COMPARED = 1500;

/**
 * The letters of the words `a` on their way to being `b`, set in a drawing whose labels are `sizes` and `set`. `by`, words changed where they
 * stand: `words`, a word written otherwise keeps the letters it had, as a formula does, and so does one of which some letters were given
 * another colour, and what goes or comes stands in its line all the way, going along with the letters beside it that stay; `letters`, so too,
 * each letter by itself; `lines`, a line at a time, for more words than are eased each on its own.
 */
export function wordsBetween(a: Words, b: Words, sizes: { fontPx: number; pointPx?: number }, set: LabelSet, by?: "words" | "letters" | "lines"): Letters[] {
  const [A, B] = [wordsOf(a, sizes, set, by === "lines"), wordsOf(b, sizes, set, by === "lines")];
  const [midA, midB] = [a, b].map((c): Spot => ({ x: 0, y: 0, size: wordsFontPx(c, sizes) }));
  const out: InTexts[] = [];
  const goes = (r: Piece, from: Spot, to: Spot) => out.push({ l: lettered(r, spot(r), carried(spot(r), from, to), [r.color, r.color], "goes"), a: r.of, b: -1 });
  const comes = (r: Piece, from: Spot, to: Spot) => out.push({ l: lettered(r, carried(spot(r), to, from), spot(r), [r.color, r.color], "comes"), a: -1, b: r.of });
  /** Two words that are one another's: what they share staying, letter by letter or run by run. */
  const pair = (p: Word, q: Word, [of, to]: [Piece[], Piece[]]) => {
    const which = shared(of, to, alike);
    of.forEach((r, i) => {
      const s = to[which[i]];
      if (s) out.push({ l: lettered(r, spot(r), spot(s), [r.color, s.color], "stays"), a: r.of, b: s.of });
      else goes(r, p.at, q.at);
    });
    to.forEach((s, j) => !which.includes(j) && comes(s, p.at, q.at));
  };
  const [ownA, ownB] = [wordsLabelSet(a, set), wordsLabelSet(b, set)];
  const inLetters = (p: Word, q: Word): [Piece[], Piece[]] => [lettersOf(p, ownA), lettersOf(q, ownB)];
  const bits = (w: Word, own: LabelSet) => (by === "letters" ? lettersOf(w, own) : w.pieces);
  const words = A.length > MOST_COMPARED || B.length > MOST_COMPARED ? A.map(() => -1) : shared(A, B, (p, q) => p.text === q.text);
  // (between two words both have, as many formulas in the one as in the other are each other's, in order)
  const left = { a: [] as Word[], b: [] as Word[] };
  const between = () => {
    const [f, g] = [left.a.filter((w) => isFormula(w.text)), left.b.filter((w) => isFormula(w.text))];
    const both = f.length === g.length ? f.length : 0;
    for (let i = 0; i < both; i++) pair(f[i], g[i], inLetters(f[i], g[i]));
    const [p, q] = [left.a.filter((w) => !both || !f.includes(w)), left.b.filter((w) => !both || !g.includes(w))];
    const which = by && p.length <= MOST_COMPARED && q.length <= MOST_COMPARED ? shared(p, q, kin) : p.map(() => -1);
    p.forEach((w, i) => (which[i] < 0 ? bits(w, ownA).forEach((r) => goes(r, midA, midB)) : pair(w, q[which[i]], inLetters(w, q[which[i]]))));
    q.forEach((w, i) => !which.includes(i) && bits(w, ownB).forEach((r) => comes(r, midA, midB)));
    left.a = [];
    left.b = [];
  };
  let j = 0;
  A.forEach((w, i) => {
    if (words[i] < 0) return void left.a.push(w);
    while (j < words[i]) left.b.push(B[j++]);
    between();
    const alone = by === "letters" || (by && w.pieces.map((r) => r.text).join("|") !== B[j].pieces.map((r) => r.text).join("|"));
    pair(w, B[j], alone ? inLetters(w, B[j]) : [w.pieces, B[j].pieces]);
    j++;
  });
  while (j < B.length) left.b.push(B[j++]);
  between();
  return by ? inLine(out, !!b.grid) : out.map((o) => o.l);
}

/** Letters on their way, and which of their words' texts they are in, before and after (-1, in none). */
type InTexts = { l: Letters; a: number; b: number };

/**
 * Those of `all` that go or come, each going along with the nearest letters on its line that stay: beside them all the way, not run over by
 * them. In a table with the nearest in its cell, or, none of the cell's staying, with its column.
 */
function inLine(all: readonly InTexts[], table: boolean): Letters[] {
  const stay = all.filter((o) => o.l.way === "stays");
  return all.map(({ l, ...of }) => {
    if (l.way === "stays") return l;
    const side = l.way === "goes" ? "a" : "b";
    const at = l[side];
    let near: Letters | null = null;
    let least = Infinity;
    for (const o of stay) {
      const [dx, dy] = [Math.abs(o.l[side].x - at.x), Math.abs(o.l[side].y - at.y)];
      // (a formula's figures are off its line a little; what is across from another cell is none of it, however near)
      const far = table ? (o[side] === of[side] ? dx : 1e6 + 10 * dx + dy) : dy < at.size ? dx + 10 * dy : Infinity;
      if (far < least) [near, least] = [o.l, far];
    }
    if (!near) return l;
    return l.way === "goes" ? { ...l, b: carried(at, near.a, near.b) } : { ...l, a: carried(at, near.b, near.a) };
  });
}

/** Where letters are `u` of the way (0 to 1), how large, in what colour - `ink`, that of those with none of their own -, and how strong. */
export function lettersAt(l: Letters, u: number, ink: string): Spot & { color: string; strength: number } {
  const at = (p: number, q: number) => (u >= 1 ? q : p + (q - p) * u);
  const color = colourBetween(l.colors[0] ?? ink, l.colors[1] ?? ink, u);
  return { x: at(l.a.x, l.b.x), y: at(l.a.y, l.b.y), size: at(l.a.size, l.b.size), color, strength: at(l.from ?? (l.way === "comes" ? 0 : 1), l.way === "goes" ? 0 : 1) };
}

type Pt = { x: number; y: number };
const movedBy = (s: Spot, d: Pt): Spot => ({ ...s, x: s.x + d.x, y: s.y + d.y });

/** Letters on their way seen from `d` away: those of words whose middle was elsewhere. */
export const lettersFrom = (all: readonly Letters[], d: Pt): Letters[] => (d.x || d.y ? all.map((l) => ({ ...l, a: movedBy(l.a, d) })) : [...all]);

/**
 * `next`, the way of words changed again, from where their letters are drawn: `was`, `u` of the way gone, `d` from the middle of the words
 * as they are now to that of those they were to be. Those that stay or go set out from where they are, as strong as they are; those that
 * went and are wanted again - undone in the middle - come back from as far as they had gone; the rest of those goes on fading.
 */
export function lettersOnward(was: readonly Letters[], u: number, next: readonly Letters[], d: Pt, set: LabelSet, ink: string): Letters[] {
  type One = { text: string; l: Letters; at: Spot; color: string; strength: number };
  const nameOf = (text: string, l: Pick<Letters, "italic" | "bold" | "family">, x: number, y: number) => [text, l.italic, l.bold, l.family, Math.round(x * 1e4), Math.round(y * 1e4)].join("|");
  const [there, gone] = [new Map<string, One>(), new Map<string, One>()];
  for (const l of was) {
    const { color, strength, ...at } = lettersAt(l, u, ink);
    if (strength <= 0) continue;
    const to = movedBy(l.way === "goes" ? l.a : l.b, d);
    const [ends, now] = [placesOf({ ...l, ...to }, set), placesOf({ ...l, ...movedBy(at, d) }, set)];
    [...l.text].forEach((text, i) => (l.way === "goes" ? gone : there).set(nameOf(text, l, ends[i], to.y), { text, l, at: { ...movedBy(at, d), x: now[i] }, color, strength }));
  }
  const out = next.map((l): Letters => {
    const first = [...l.text][0] ?? "";
    const [from, end] = l.way === "comes" ? [gone, l.b] : [there, l.a];
    const name = nameOf(first, l, end.x, end.y);
    const one = from.get(name);
    if (!one) return l;
    if (l.way === "comes") gone.delete(name);
    return { ...l, a: one.at, colors: [one.color, l.colors[1]], from: one.strength, ...(l.way === "goes" ? { b: movedBy(one.at, { x: l.b.x - l.a.x, y: l.b.y - l.a.y }) } : { way: "stays" as const }) };
  });
  for (const { text, l, at, color, strength } of gone.values()) out.push({ ...l, text, a: at, b: at, colors: [color, color], from: strength, way: "goes" });
  return out;
}

/** Letters whose way would take them through one of the lines `past`, an arrow's, fading where they were and coming where they are to be instead. */
export function lettersPast(all: readonly Letters[], past: readonly (readonly Pt[])[], set: LabelSet): Letters[] {
  if (!past.length) return [...all];
  const through = (p: Pt, q: Pt) => past.some((l) => l.some((b, k) => k > 0 && segmentsCross(p, q, l[k - 1], b)));
  return all.flatMap((l): Letters[] => {
    const [p, q] = [l.a, l.b].map((s) => ({ x: placesOf({ ...l, ...s }, set), y: s.y + 0.35 * s.size }));
    if (!p.x.some((x, i) => through({ x, y: p.y }, { x: q.x[i], y: q.y }))) return [l];
    if (l.way === "goes") return [{ ...l, b: l.a }];
    if (l.way === "comes") return [{ ...l, a: l.b }];
    const { from, ...one } = l;
    return [{ ...one, b: l.a, colors: [l.colors[0], l.colors[0]], ...(from != null ? { from } : {}), way: "goes" }, { ...one, a: l.b, colors: [l.colors[1], l.colors[1]], way: "comes" }];
  });
}
