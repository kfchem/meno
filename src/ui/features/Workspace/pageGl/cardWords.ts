/**
 * A conversation's words coming, going and changing on its card (docs/LOOK.md, *Motion*). What is said is laid out whole each time
 * (`cardLayout`); here the card as it was laid before is told from the card as it is laid now, block by block: what is the same stays as it
 * is drawn, not a letter of it touched; what is new comes in over `DURATION.base`; what is no more goes, over the same, where it stood; a
 * line that has only grown keeps its letters, the new ones coming after them; and what has to make room goes there with the card's own
 * scroll (`SCROLL_MS`), so that words at the foot of a full card stand still as it grows above them.
 *
 * A bubble never stands empty: what comes in one change - a question's ground with its words, a reply's lines, the changes' chips - waits,
 * unseen, till the letters of all of it that is in view are set (`step`, told by `shown`), what it takes the place of standing till then,
 * and sets out together. Pure: the time is given, and the words' keys are those the drawing is told of (`keyOf`).
 *
 * Lengths are the card's page px, y down, as `cardLayout` gives them.
 */
import { DURATION, EASE_LEAVE, eased, easeOut, evenly } from "../../../theme/motion";
import { CARD, clampScroll, scrollMax, type CardBox, type CardChip, type CardLayout, type CardLine } from "./conversationCard";
import { SCROLL_MS, scrollGone } from "./conversationScroll";
import { widthOfRuns, type Run } from "./texts";

/** How long words take to come or go, in ms. */
export const WORDS_MS = DURATION.base * 1000;
/** The longest that letters are waited for, in ms: past it - a typeface that cannot be read - what came is there all the same. */
export const WAIT_MOST_MS = 2000;

/** What one change of the card brought and took: when it was asked for, when it set out - null while its letters are waited for - and the words waited for. */
type Change = { asked: number; start: number | null; drawn: boolean; waits: Set<string> };

/**
 * How words are on their way: `in`, coming; `out`, going, from as strong as they were - `cross`, what they were going as what they are
 * comes in the same place, `cut`, a piece of what a line was, unseen till it is cut; `till`, a line standing till the pieces it is cut in have their letters; `part`, such a piece, that stays;
 * `whole`, the line as it will be, unseen, its letters asked for ahead, so that it takes the place of its pieces with nothing to be seen.
 */
type Way = { kind: "in" | "out" | "till" | "part" | "whole"; from: number; change: Change; cross?: true; cut?: true };

/** Letters in a row, drawn as one: a line, or a piece of one, `dx` from where its line begins. */
type Piece = { id: number; runs: Run[]; dx: number; width: number; way?: Way };

/** What is no more in the card and still seen going: its lines, ground and chips, with the block it stood by (`by`), or held where it was in the view (null). */
type Ghost = { by: number | null; up: number; dy: number; lines: { line: CardLine; pieces: Piece[] }[]; box?: CardBox; chips: CardChip[]; way: Way };

/** The lines, ground and chips of one block of a layout, and where it begins. */
type Block = { at: number; from: number; to: number; top: number; kind: string; box?: CardBox; chips: CardChip[] };

/** A line, ground or chip as it is drawn: how strong, beside what the card's edges and its scroll's chips leave of it; `held`, where it was in the view as it went, with all of that in its strength. */
export type Drawn<T> = T & { key: string; strength: number; id: number; held?: true };
export type WordsWindow = {
  offset: number;
  max: number;
  height: number;
  earlier: boolean;
  later: boolean;
  lines: Drawn<CardLine>[];
  boxes: Drawn<CardBox>[];
  /** `gone`: takes no press. */
  chips: (Drawn<Omit<CardChip, "key">> & { does: CardChip["key"]; gone?: true })[];
};

const lineHigh = (l: CardLine) => (l.size === CARD.size ? CARD.line : CARD.quietLine);
const sameRun = (a: Run, b: Run) => a.color === b.color && !a.mono === !b.mono && (a.weight ?? 400) === (b.weight ?? 400);
const sameRuns = (a: readonly Run[], b: readonly Run[]) => a.length === b.length && a.every((r, i) => r.text === b[i].text && sameRun(r, b[i]));

/** How strong what is on its way is at `now`. */
function strengthOf(way: Way | undefined, now: number): number {
  if (!way) return 1;
  const { kind, from, cross, cut, change } = way;
  if (change.start == null) return (kind === "out" && !cut) || kind === "till" ? from : 0;
  const u = (now - change.start) / WORDS_MS;
  if (kind === "in") return cross ? easeOut(u) : evenly(u);
  if (kind === "out") return from * (cross ? easeOut(1 - u) : 1 - eased(EASE_LEAVE, u));
  return kind === "part" ? 1 : 0;
}
/** Whether it is where it goes: there, or gone. */
const arrived = (way: Way | undefined, now: number) => !way || (way.kind !== "whole" && way.change.start != null && (way.kind === "till" || way.kind === "part" || now - way.change.start >= WORDS_MS));
const goes = (way: Way | undefined) => way?.kind === "out" || way?.kind === "till";

/** How many letters `a` and `b` begin with alike - the same letters, each in the same colour and face -, none cut in its two halves. */
export function alikeLetters(a: readonly Run[], b: readonly Run[]): number {
  const each = (runs: readonly Run[]) => runs.flatMap((r) => Array.from({ length: r.text.length }, (_, i) => ({ r, c: r.text[i] })));
  const [x, y] = [each(a), each(b)];
  let n = 0;
  while (n < x.length && n < y.length && x[n].c === y[n].c && sameRun(x[n].r, y[n].r)) n++;
  return n > 0 && /[\ud800-\udbff]/.test(x[n - 1].c) ? n - 1 : n;
}

/** `runs` from their letter `from` to `to`. */
function cutRuns(runs: readonly Run[], from: number, to = Infinity): Run[] {
  const out: Run[] = [];
  let at = 0;
  for (const r of runs) {
    const text = r.text.slice(Math.max(from - at, 0), Math.max(to - at, 0));
    if (text) out.push({ ...r, text });
    at += r.text.length;
  }
  return out;
}

const NO_CHIPS: CardChip[] = [];

function blocksOf(layout: CardLayout): Block[] {
  const { lines, boxes, chips } = layout;
  const blocks: Block[] = [];
  // (its grounds and chips are in the order of its blocks, as its lines are)
  let [i, box, chip] = [0, 0, 0];
  while (i < lines.length) {
    const first = lines[i];
    const b: Block = { at: first.block, from: i, to: i, top: first.y, kind: "", chips: NO_CHIPS };
    while (i < lines.length && lines[i].block === b.at) i++;
    b.to = i;
    while (box < boxes.length && boxes[box].block < b.at) box++;
    if (boxes[box]?.block === b.at) [b.box, b.top] = [boxes[box], boxes[box].y];
    while (chip < chips.length && chips[chip].block < b.at) chip++;
    if (chips[chip]?.block === b.at) b.chips = chips.filter((c) => c.block === b.at);
    blocks.push(b);
    const second = b.to > b.from + 1 ? lines[b.from + 1] : null;
    b.kind = b.box ? "question" : b.chips.length ? "changes" : first.size !== CARD.size ? "quiet" : second?.y === first.y ? "item" : "words";
  }
  return blocks;
}

/**
 * The blocks of `now` told from those of `was`: for each, the one it is (`same`), or was before it was changed in its place, or none (-1).
 * What both begin with and end with first; between, those there once in each, in their order; and what is left between two of these,
 * taken in turn, while they are of a kind. `start`: how many they begin with alike.
 */
export function toldApart(was: number, now: number, same: (a: number, b: number) => boolean, word: (of: "was" | "now", i: number) => string, alike: (a: number, b: number) => boolean): { from: number[]; start: number } {
  const from = new Array<number>(now).fill(-1);
  let p = 0;
  while (p < was && p < now && same(p, p)) from[p] = p++;
  let [a1, b1] = [was, now];
  while (a1 > p && b1 > p && same(a1 - 1, b1 - 1)) from[--b1] = --a1;
  const once = new Map<string, number>();
  if (a1 - p > 0 && b1 - p > 1) for (let a = p; a < a1; a++) once.set(word("was", a), once.has(word("was", a)) ? -1 : a);
  let last = p - 1;
  const between = (toA: number, toB: number, fromB: number) => {
    for (let a = last + 1, b = fromB; a < toA && b < toB && alike(a, b); a++, b++) from[b] = a;
  };
  let open = p;
  for (let b = p; b < b1; b++) {
    const a = once.get(word("now", b)) ?? -1;
    if (a <= last) continue;
    between(a, b, open);
    from[b] = a;
    [last, open] = [a, b + 1];
  }
  between(a1, b1, open);
  return { from, start: p };
}

export class CardWords {
  private layout: CardLayout | null = null;
  private blocks: Block[] = [];
  /** Each line's own number, by which it is drawn: kept as long as its letters are the same, wherever it goes. */
  private ids: number[] = [];
  private next = 1;
  /** The lines on their way, by their number: the pieces each is drawn in. */
  private ways = new Map<number, Piece[]>();
  /** The blocks coming (their grounds and chips), those not where they are laid yet - how far, and how much larger their ground is - by their index. */
  private came = new Map<number, Way>();
  private off = new Map<number, { dy: number; dw: number; dh: number }>();
  private ghosts: Ghost[] = [];
  private changes: Change[] = [];
  /** How much taller than laid the card is still drawn, and since when it and its blocks go to where they are laid. */
  private taller = 0;
  private moved = -Infinity;
  /** Whether by what was said, not by its frame being sized. */
  private said = false;
  private at = 0;
  private view = 0;
  /** The lines the last window held. */
  private readonly held = new Set<number>();
  /** How much of each line and ground in view the card's edges and its scroll's chips left, as last drawn. */
  private readonly seen = new Map<number, number>();
  /** The last thumb drawn: one that is no more goes where it was. */
  thumb: { top: number; len: number } | null = null;

  constructor(private readonly key: string) {}

  keyOf(id: number): string {
    return `${this.key}:words:${id}`;
  }

  /** The layout it is drawn from. */
  has(layout: CardLayout): boolean {
    return this.layout === layout;
  }

  private rest(now: number): number {
    return 1 - scrollGone(now - this.moved, this.said);
  }

  /** How tall its history is drawn at `now`: as laid, once it has got there. */
  height(now: number): number {
    return (this.layout?.height ?? 0) + (this.taller ? this.taller * this.rest(now) : 0);
  }

  /** Whether any of it is on its way, or waits to be. */
  moving(now: number): boolean {
    return this.ways.size > 0 || this.ghosts.length > 0 || this.came.size > 0 || ((this.taller !== 0 || this.off.size > 0) && now - this.moved < SCROLL_MS);
  }

  /**
   * Laid as `layout` from `now` on, `view` tall and on its way to `target`. `atOnce`: it is there, whole - a card not seen before, a page
   * out of sight; `said`: by what was said or taken back, not its frame being sized. Whether none of what was there is left: there is
   * nothing to scroll by then.
   */
  to(layout: CardLayout, now: number, how: { atOnce: boolean; target: number; view: number; said: boolean }): boolean {
    const [was, old, oldIds, oldOff] = [this.layout, this.blocks, this.ids, this.off];
    const [blocks, rest] = [blocksOf(layout), this.rest(now)];
    const height = this.height(now);
    this.layout = layout;
    this.blocks = blocks;
    this.ids = [];
    this.off = new Map();
    if (how.atOnce || !was) {
      for (let i = 0; i < layout.lines.length; i++) this.ids.push(this.next++);
      this.ways.clear();
      this.came.clear();
      this.ghosts = [];
      this.changes = [];
      this.taller = 0;
      return false;
    }
    const lineOf = (of: "was" | "now", b: Block, k: number) => (of === "was" ? was : layout).lines[b.from + k];
    const same = (a: number, b: number) => {
      const [x, y] = [old[a], blocks[b]];
      if (x.kind !== y.kind || x.to - x.from !== y.to - y.from) return false;
      for (let k = 0; k < x.to - x.from; k++) if (!sameRuns(lineOf("was", x, k).runs, lineOf("now", y, k).runs)) return false;
      return true;
    };
    const word = (of: "was" | "now", i: number) => {
      const b = (of === "was" ? old : blocks)[i];
      return `${b.kind}|${(of === "was" ? was : layout).lines.slice(b.from, b.to).map((l) => l.runs.map((r) => `${r.color}${r.mono ? "m" : ""}${r.text}`).join("\u0001")).join("\u0002")}`;
    };
    const { from, start } = toldApart(old.length, blocks.length, same, word, (a, b) => old[a].kind === blocks[b].kind);

    const change: Change = { asked: now, start: null, drawn: false, waits: new Set() };
    let fresh = false;
    // (what could be seen on the way: all the scroll goes over; what lies elsewhere is there at once)
    const [lo, hi] = [Math.min(this.at, how.target) - CARD.line, Math.max(this.at, how.target) + Math.max(how.view, this.view) + CARD.line];
    const near = (y: number, h: number) => y + h > lo && y < hi;
    const dyOf = (a: number) => (oldOff.get(a)?.dy ?? 0) * rest;
    const inView = (y: number, h: number) => y + h > this.at && y < this.at + this.view;
    const [ways, came] = [this.ways, this.came];
    [this.ways, this.came] = [new Map(), new Map()];
    const piecesOf = (id: number, l: CardLine): Piece[] => ways.get(id) ?? [{ id, runs: l.runs, dx: 0, width: l.width }];
    const wayIn = (more?: { cross: true }): Way => ((fresh = true), { kind: "in", from: 0, change, ...more });
    /** `pieces` going, from as strong as they are. */
    const leave = (pieces: readonly Piece[], by = 1, more?: { cross: true }) =>
      pieces.flatMap((p): Piece[] => {
        if (p.way?.kind === "out" && !more && by === 1) return [p];
        const s = strengthOf(p.way, now) * by;
        return s > 0 ? [{ ...p, way: { kind: "out", from: s, change, ...more } }] : [];
      });

    /** The line `l`, that was `x`, in its place: what it begins with as it did stays. */
    const becomes = (x: CardLine, id: number, l: CardLine): void => {
      if (sameRuns(x.runs, l.runs)) {
        this.ids.push(id);
        if (ways.has(id)) this.ways.set(id, ways.get(id)!);
        return;
      }
      const w = this.next++;
      this.ids.push(w);
      if (!near(l.y, lineHigh(l))) return;
      const before = piecesOf(id, x).filter((p) => p.way?.kind !== "whole");
      const n = alikeLetters(x.runs, l.runs);
      const letters = (runs: readonly Run[]) => runs.reduce((a, r) => a + r.text.length, 0);
      /** What `runs` go on with after their `n` letters: its own words, from where they begin. */
      const after = (runs: readonly Run[], way: Way): Piece => {
        const all = runs.map((r) => r.text).join("");
        const k = n + (/^\s*/.exec(all.slice(n))![0].length);
        const own = cutRuns(runs, k);
        return { id: this.next++, runs: own, dx: widthOfRuns(cutRuns(runs, 0, k), l.size), width: widthOfRuns(own, l.size), way };
      };
      const whole: Piece = { id: w, runs: l.runs, dx: 0, width: l.width, way: { kind: "whole", from: 0, change } };
      const standing = before.length === 1 && !before[0].way;
      if (n > 0 && n === letters(x.runs)) this.ways.set(w, [...before, after(l.runs, wayIn()), whole]);
      else if (n > 0 && standing) {
        fresh = true;
        const kept = cutRuns(l.runs, 0, n);
        const more = n < letters(l.runs) ? [after(l.runs, wayIn({ cross: true })), whole] : [];
        // (all of it that is new asked for its letters; till they are set, the line stands as it was)
        this.ways.set(w, [
          { ...before[0], way: { kind: "till", from: 1, change } },
          { id: more.length ? this.next++ : w, runs: kept, dx: 0, width: widthOfRuns(kept, l.size), way: { kind: "part", from: 1, change } },
          after(x.runs, { kind: "out", from: 1, change, cross: true, cut: true }),
          ...more,
        ]);
      } else this.ways.set(w, [...leave(before, 1, { cross: true }), { id: w, runs: l.runs, dx: 0, width: l.width, way: wayIn({ cross: true }) }]);
    };

    /** Where each block that was is now, or -1. */
    const into = new Int32Array(old.length).fill(-1);
    /** The lines of the block `x` from its `k`th on - all of it, its ground and chips too - as they go, by the block `by` of the card as it is now. */
    const ghostOf = (x: Block, k: number, by: number | null, a: number): Ghost[] => {
      const dy = dyOf(a);
      // (held in the view: as strong as the edges and the scroll's chips left it)
      const left = (id: number) => (by == null ? (this.seen.get(id) ?? 1) : 1);
      const lines = was.lines.slice(x.from + k, x.to).flatMap((line, j) => {
        const id = oldIds[x.from + k + j];
        const pieces = inView(line.y + dy, lineHigh(line)) ? leave(piecesOf(id, line), left(id)) : [];
        return pieces.length ? [{ line, pieces }] : [];
      });
      const whole = k === 0;
      const d = oldOff.get(a);
      const box = whole && x.box && inView(x.box.y + dy, x.box.h) ? { ...x.box, x: x.box.x - (d?.dw ?? 0) * rest, w: x.box.w + (d?.dw ?? 0) * rest, h: x.box.h + (d?.dh ?? 0) * rest } : undefined;
      const chips = whole ? x.chips.filter((c) => inView(c.y + dy, c.h)) : [];
      if (!lines.length && !box && !chips.length) return [];
      const way: Way = { kind: "out", from: strengthOf(came.get(a), now) * left(-1 - a), change };
      // (by a block that stays: with it, wherever it goes)
      if (by == null) return [{ by, up: dy - this.at, dy: 0, lines, box, chips, way }];
      return [{ by, up: blocks[by].top - old[from[by]].top, dy: this.off.get(by)?.dy ?? 0, lines, box, chips, way }];
    };

    const ghosts: Ghost[] = [];
    blocks.forEach((b, i) => {
      const a = from[i];
      if (a >= 0) into[a] = i;
      // (all as it was, and where it was - nearly the whole of a long conversation)
      if (i < start && old[i].top === b.top && old[i].from === b.from && !oldOff.has(i) && !came.has(i)) {
        for (let k = b.from; k < b.to; k++) {
          const id = oldIds[k];
          this.ids.push(id);
          if (ways.has(id)) this.ways.set(id, ways.get(id)!);
        }
        return;
      }
      if (a < 0) {
        const seen = near(b.top, layout.lines[b.to - 1].y + CARD.line - b.top);
        const way = seen ? wayIn() : null;
        if (way) this.came.set(i, way);
        for (let k = b.from; k < b.to; k++) {
          const l = layout.lines[k];
          this.ids.push(this.next);
          if (way) this.ways.set(this.next, [{ id: this.next, runs: l.runs, dx: 0, width: l.width, way }]);
          this.next++;
        }
        return;
      }
      const x = old[a];
      const d = oldOff.get(a);
      const off = { dy: x.top + dyOf(a) - b.top, dw: b.box && x.box ? x.box.w + (d?.dw ?? 0) * rest - b.box.w : 0, dh: b.box && x.box ? x.box.h + (d?.dh ?? 0) * rest - b.box.h : 0 };
      if (Math.max(Math.abs(off.dy), Math.abs(off.dw), Math.abs(off.dh)) > 0.01) this.off.set(i, off);
      const c = came.get(a);
      if (c) this.came.set(i, c);
      const [n, m] = [x.to - x.from, b.to - b.from];
      for (let k = 0; k < m; k++) {
        const l = lineOf("now", b, k);
        if (k < n) becomes(lineOf("was", x, k), oldIds[x.from + k], l);
        else {
          const id = this.next++;
          this.ids.push(id);
          if (near(l.y, lineHigh(l))) this.ways.set(id, [{ id, runs: l.runs, dx: 0, width: l.width, way: wayIn() }]);
        }
      }
      if (n > m) ghosts.push(...ghostOf(x, m, i, a));
    });

    const nothingLeft = old.length > 0 && into.every((b) => b < 0);
    for (let a = start; a < old.length; a++) {
      if (into[a] >= 0) continue;
      // (the block it stood by: the nearest above that is still there, else the nearest below)
      let by: number | null = null;
      for (let k = a - 1; k >= 0 && by == null && !nothingLeft; k--) by = into[k] < 0 ? null : into[k];
      for (let k = a + 1; k < old.length && by == null && !nothingLeft; k++) by = into[k] < 0 ? null : into[k];
      ghosts.push(...ghostOf(old[a], 0, by, a));
    }
    for (const g of this.ghosts) {
      const by = g.by == null || into[g.by] < 0 ? null : into[g.by];
      const y = g.up + g.dy * rest;
      if (by != null) ghosts.push({ ...g, by, up: g.up + blocks[by].top - old[from[by]].top, dy: this.off.get(by)?.dy ?? 0 });
      else ghosts.push({ ...g, by, up: g.by == null ? g.up : y - this.at, dy: 0 });
    }
    this.ghosts = ghosts;
    this.taller = height - layout.height;
    this.moved = now;
    this.said = how.said;
    // (nothing new in it: there are no letters to wait for)
    if (!fresh) change.start = now;
    this.changes.push(change);
    return nothingLeft;
  }

  /** On to `now`, `step` ms after the frame before: what waited for its letters sets out once `shown` has them all, and what has arrived is as it is laid. */
  step(now: number, step: number, shown: (key: string) => boolean): void {
    for (const c of this.changes) if (c.start == null && c.drawn && ([...c.waits].every(shown) || now - c.asked > WAIT_MOST_MS)) c.start = now - step;
    this.changes = this.changes.filter((c) => c.start == null);
    if (now - this.moved >= SCROLL_MS) {
      this.taller = 0;
      this.off.clear();
    }
    for (const [i, way] of this.came) if (arrived(way, now)) this.came.delete(i);
    this.ghosts = this.ghosts.filter((g) => !arrived(g.way, now) || g.lines.some((l) => l.pieces.some((p) => !arrived(p.way, now))));
    for (const [id, pieces] of this.ways) {
      const left = pieces.flatMap((p) => (!arrived(p.way, now) ? [p] : goes(p.way) ? [] : [p.way ? { ...p, way: undefined } : p]));
      const whole = left.find((p) => p.id === id);
      const done = left.every((p) => !p.way || p.way.kind === "whole") && whole;
      // (its letters are waited for where it is seen, and no longer than any are)
      if (done && (!whole.way || !this.held.has(id) || this.keysOf(whole).every(shown) || now - whole.way.change.asked > WAIT_MOST_MS)) this.ways.delete(id);
      else this.ways.set(id, left);
    }
  }

  private keysOf(p: Piece): string[] {
    return p.runs.filter((r) => r.text.length > 0).map((_, i) => `${this.keyOf(p.id)}:${i}`);
  }

  /** How much of a line, or a ground, the card's edges and its scroll's chips leave of it as it is drawn. */
  saw(id: number, left: number): void {
    this.seen.set(id, left);
  }

  /** What a view `view` tall shows of it at `now`, scrolled to `offset`: each thing in it where it is drawn, from the view's top, and how strong. */
  window(now: number, offset: number, view: number): WordsWindow {
    const layout = this.layout!;
    const height = this.height(now);
    const at = clampScroll(offset, height, view);
    [this.at, this.view] = [at, view];
    this.seen.clear();
    this.held.clear();
    for (const c of this.changes) c.waits.clear();
    const rest = this.off.size || this.ghosts.length ? this.rest(now) : 0;
    const max = scrollMax(height, view);
    const out: WordsWindow = { offset: at, max, height, earlier: at > 0, later: at < max - 1e-6, lines: [], boxes: [], chips: [] };
    const seen = (y: number, h: number) => y + h > 0 && y < view;
    const line = (l: CardLine, pieces: readonly Piece[], y: number, dx: number, id: number, block: number, held?: true) => {
      if (!seen(y, lineHigh(l))) return;
      this.held.add(id);
      for (const p of pieces) {
        const change = p.way?.change;
        const waits = change?.start == null && (p.way?.kind === "in" || p.way?.kind === "part" || p.way?.cut);
        if (waits) for (const k of this.keysOf(p)) change!.waits.add(k);
        out.lines.push({ ...l, runs: p.runs, x: l.x + dx + p.dx, width: p.width, y, baseline: y + l.baseline - l.y, block, key: this.keyOf(p.id), strength: strengthOf(p.way, now), id, ...(held ? { held } : {}) });
      }
    };
    this.blocks.forEach((b, i) => {
      const off = this.off.get(i);
      const [dy, dw, dh] = off ? [off.dy * rest - at, off.dw * rest, off.dh * rest] : [-at, 0, 0];
      const last = layout.lines[b.to - 1];
      const foot = b.chips.length ? Infinity : Math.max(b.box ? b.box.y + b.box.h + dh : 0, last.y + CARD.line);
      if (b.top + dy >= view || foot + dy <= 0) return;
      const came = this.came.get(i);
      const strength = strengthOf(came, now);
      if (b.box && seen(b.box.y + dy, b.box.h + dh)) out.boxes.push({ ...b.box, x: b.box.x - dw, w: b.box.w + dw, h: b.box.h + dh, y: b.box.y + dy, key: `${this.key}:ground:${i}`, strength, id: -1 - i });
      for (let k = b.from; k < b.to; k++) {
        const l = layout.lines[k];
        line(l, this.ways.get(this.ids[k]) ?? [{ id: this.ids[k], runs: l.runs, dx: 0, width: l.width }], l.y + dy, -dw, this.ids[k], b.at);
      }
      for (const c of b.chips) {
        if (!seen(c.y + dy, c.h)) continue;
        const key = `${this.key}:chip:${c.key}`;
        if (came?.change.start === null) came.change.waits.add(`${key}:text:0`);
        out.chips.push({ ...c, does: c.key, y: c.y + dy, key, strength, id: -1 - i });
      }
    });
    this.ghosts.forEach((g, n) => {
      const dy = g.up + g.dy * rest - (g.by == null ? 0 : at);
      const more = g.by == null ? { held: true as const } : {};
      const strength = strengthOf(g.way, now);
      if (g.box) out.boxes.push({ ...g.box, y: g.box.y + dy, key: `${this.key}:gone:${n}`, strength, id: -1e6 - n, ...more });
      for (const { line: l, pieces } of g.lines) line(l, pieces, l.y + dy, 0, -1e6 - n, -1 - n, more.held);
      for (const c of g.chips) out.chips.push({ ...c, does: c.key, y: c.y + dy, key: `${this.key}:gone:${n}:${c.key}`, strength, id: -1e6 - n, gone: true, ...more });
    });
    for (const c of this.changes) c.drawn = true;
    return out;
  }
}
