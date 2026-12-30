/**
 * Reaction arrows and the words over and under them as they are drawn
 * (docs/EDITOR-2D.md, *Text*): an arrow is as long as the longest line of
 * its words and a little more, about its middle, as far as its ends keep
 * their gap from what stands beside it; words too long for it even so are
 * laid in lines - over the arrow, going on under it where nothing stands
 * there. Worked out from the page each time, and written in no arrow and no
 * caption: what is kept is the length the arrow was made and the words that
 * were typed.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowLines, arrowOfLines, headsOf, laid as lying, wordsHead, wordsLines, type ArrowLines } from "../../../../lib/chem/arrowBranches";
import { wordBreaks } from "../../../../lib/chem/arrowWordLines";
import { ARROW_CLEAR, ARROW_PAST_WORDS, drawnOutForWords, onArrowMiddle, partWide, wordsFontPx, wordsLineEms, wordsParts, wordsSet, type Apart } from "../../../../lib/chem/captions";
import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { type SchemeArrow } from "../../../../lib/chem/reactionScheme";
import { LEAST_GAP } from "../../../../lib/chem/schemeRoom";
import { centreOf, magnifiedOfAtom, structuresOf } from "../../../../lib/chem/magnified2d";
import { asBonds, bondLinePtOf, shapeBounds } from "../../../../lib/chem/shapes";
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { Arrow, Atom, Caption, Model, Molecule3D, Plus, Shape, WordsStand, WorkspaceText } from "../store/types";
import { laidByArms, type Lines, type ToLay } from "./arrowArms";
import { labelBoxesIn, labelledPart } from "./labelBoxes";
import { cornersOf } from "./corners";

type Pt = { x: number; y: number };
/** A line of ink, or - its two corners - a box of it. */
export type Ink = { a: Pt; b: Pt; box?: true };

/** What the words' room is worked out from: the arrows and their words, and what may stand beside them. */
export type ArrowWordsPage = {
  model: Pick<Model, "atoms" | "bonds">;
  arrows: readonly Arrow[];
  pluses?: readonly Plus[];
  captions?: readonly Caption[];
  shapes?: readonly Shape[];
  pictures?: Parameters<typeof cornersOf>[0][];
  cycles?: readonly { x: number; y: number; r: number }[];
  pdfs?: readonly Parameters<typeof pdfRoom>[0][];
  texts?: readonly WorkspaceText[];
  molecules3d?: readonly Pick<Molecule3D, "at" | "atoms" | "magnified">[];
};

/** How much room on the page what is no drawing takes: a sheet of text, a molecule in 3D. */
type RoomsTaken = {
  sheet: (t: WorkspaceText) => PartBox | null;
  molecule: (m: NonNullable<ArrowWordsPage["molecules3d"]>[number]) => PartBox;
};
let rooms: RoomsTaken | null = null;

/** Says how that room is measured (./arrowWords): where nothing says so, no page holds either. */
export function roomsTakenBy(by: RoomsTaken): void {
  rooms = by;
}

/** How it is measured: refused where a page holds one and nothing says how - never laid as though it were not there. */
function roomsTaken(): RoomsTaken {
  if (!rooms) throw new Error("Words cannot be laid beside a molecule in 3D or a sheet of text here.");
  return rooms;
}

/** How far words reach either way of their middle. */
type Half = { halfW: number; halfH: number };
/** A box about a caption's middle. */
export type PartBox = { x0: number; y0: number; x1: number; y1: number };

/**
 * A caption as it is laid: with where its lines begin besides the typed ones, where any do - and which go on under its arrow, with the box
 * of each part about its middle. By an arrow that turns, `by`, which of its arms they are laid by and how: while it is the same, they go with that arm.
 */
export type Laid = Caption & { breaks?: readonly number[]; apart?: Apart; parts?: readonly [PartBox, PartBox]; by?: string };

/** A caption where it is laid, its lines as they were typed. */
export const asTyped = (c: Laid): Caption => ({ ...c, breaks: undefined, apart: undefined, parts: undefined, by: undefined, stands: undefined }) as Caption;

/**
 * Where a caption's words are pressed, about its middle: the room of its words, `margin` round them - its arrow's line, between two parts, not
 * theirs. `toArrow`, how far each part's room goes toward the arrow, where that is another.
 */
export const pressedIn = (c: Laid, half: Half, margin: number, toArrow = margin): PartBox[] =>
  (c.parts ?? [{ x0: -half.halfW, y0: -half.halfH, x1: half.halfW, y1: half.halfH }]).map((b, i) => ({
    x0: b.x0 - margin,
    y0: b.y0 - (c.parts && i === 0 ? toArrow : margin),
    x1: b.x1 + margin,
    y1: b.y1 + (c.parts && i === 1 ? toArrow : margin),
  }));

/** Words as they are laid over their arrow, and what they were laid as: given again while they are laid so, so that what draws them draws them no more often. */
const laidAs = new WeakMap<Caption, Laid>();
/** A page as it was last laid, by its captions: what it was laid by. */
const laidOf = new WeakMap<readonly Caption[], { by: readonly unknown[]; laid: LaidPage }>();
/** An arrow as it is drawn out, by the arrow as it was made: given again while it is drawn so. */
const drawnAs = new WeakMap<Arrow, Arrow>();

/**
 * The longest an arrow is drawn out for its words, in ems of theirs: conditions of the usual length on one line ("DMP (1.2 equiv), NaHCO3,"),
 * half a printed column. (As every length worked out from words here is: a change of the drawing style changes their size by the ratio the
 * page changes by, and the labels' by another - ../restyle `wordsBy` -, and the arrow is to be as many bonds long after it as before.)
 */
export const ARROW_MOST = 12;

/** A page's arrows and captions as they are drawn. */
export type LaidPage = { arrows: readonly Arrow[]; captions: Laid[] };

/**
 * The page's arrows and captions as they are drawn. An arrow with words on
 * its middle part is as long as the longest line of them and
 * `ARROW_PAST_WORDS` ems more at either end, about its middle, up to
 * `ARROW_MOST` ems - or as long as it was made, where that is longer - and no
 * nearer than `LEAST_GAP` to anything beside it that it was not nearer to as
 * it was made. Words too long for the arrow so drawn, or for the room at
 * their own height, are given where their lines begin (`breaks`) and their
 * middle moved out from the arrow, the edge nearest it staying where it is -
 * and those beyond them on that side moved out by as much. Over the arrow
 * with nothing under it, half of their lines go on under it, as far from it
 * (`apart`; of an odd number, one more over it): the words nearest it, unless
 * they would lie on something there and would not all over it. An arrow that
 * turns is drawn as it was made, its corners where they were put: its words
 * stand beside an arm of it, all on one side, clear of every other arm, its
 * line never through them (./arrowArms `laidByArms`). Words an arrow was
 * taken from, or that were taken from it, lie as they stand (`Caption.stands`,
 * ./wordsStand), over an arrow or none, and draw none out. All others as they
 * are, the same objects. The words of a straight arrow nearer upright than level,
 * and the lines of words made a width by hand, are left as they stand.
 */
export function pageAsLaid(page: ArrowWordsPage, opts: LayoutOptions): LaidPage {
  const captions = (page.captions ?? []) as Caption[];
  if (!captions.some((c) => c.stands || (c.arrow != null && page.arrows.length))) return { arrows: page.arrows, captions };
  const by = [opts, page.model.atoms, page.model.bonds, page.arrows, page.pluses, page.shapes, page.pictures, page.cycles, page.pdfs, page.texts, page.molecules3d];
  const had = laidOf.get(captions);
  if (had && by.every((v, i) => v === had.by[i])) return had.laid;
  const laid = laidOn(page, captions, opts);
  laidOf.set(captions, { by, laid });
  return laid;
}

/** The page's captions as they are drawn (`pageAsLaid`). */
export const wordsAsLaid = (page: ArrowWordsPage, opts: LayoutOptions): Laid[] => pageAsLaid(page, opts).captions;

/** The page's arrows as they are drawn (`pageAsLaid`): the one place their drawn length comes from. */
export const arrowsAsLaid = (page: ArrowWordsPage, opts: LayoutOptions): Arrow[] => pageAsLaid(page, opts).arrows as Arrow[];

/** Each of the page's arrows as it is drawn (`pageAsLaid`), by the arrow as it was made: what words put down by it are near to (lib/chem/captions `captionPlace`). */
export function seenArrow(page: ArrowWordsPage, opts: LayoutOptions): (a: { id: number }) => Arrow {
  const drawn = new Map(pageAsLaid(page, opts).arrows.map((a) => [a.id, a]));
  return (a) => drawn.get(a.id)!;
}

/** One caption as it is laid over its arrow, with all else of the page (`wordsAsLaid`): words being written, in place of their own. */
export function wordsLaidAmong(page: ArrowWordsPage, words: Caption, opts: LayoutOptions): Laid {
  if (words.stands) return asItStands(words, opts);
  if (words.arrow == null) return words;
  const captions = [...(page.captions ?? []).filter((c) => c.id !== words.id), words];
  return laidOn({ ...page, captions }, captions, opts).captions.find((c) => c.id === words.id)!;
}

function laidOn(page: ArrowWordsPage, captions: readonly Caption[], opts: LayoutOptions): LaidPage {
  const set = labelSetOf(opts);
  const out = new Map<Caption, Laid>();
  for (const c of captions) if (c.stands) out.set(c, asItStands(c, opts));
  // (what stands on the page, gathered once some words are too long for their arrow)
  let boxes: Ink[] | undefined;
  // (the arrows as they are drawn, each beside those before it so)
  const arrows = page.arrows.slice();
  page.arrows.forEach((arrow, nth) => {
    const own = captions.filter((c) => c.arrow === arrow.id && !c.stands);
    if (!own.length) return;
    // (one that turns, drawn as it was made: each of its words by an arm of it - ./arrowArms)
    if (arrow.corners?.length && headsOf(arrow) === 1) {
      const words = own.map((c) => toLay(c, opts));
      const em = Math.max(...own.map((c) => wordsFontPx(c, opts)));
      const gap = ARROW_CLEAR * em;
      let near: Ink[] | undefined;
      const ink = () => {
        if (near) return near;
        boxes ??= inkOf(page, opts, captions);
        const span = spanOf(arrow);
        const [w, h] = [2 * Math.max(...words.map((s) => s.halfW)) + gap, 2 * Math.max(...words.map((s) => s.halfH + em * (s.words + 1))) + gap];
        return (near = [
          ...boxes,
          ...structureInk(arrow, span, page, opts, span.halfW + w, span.halfH + h),
          ...arrows.flatMap((a, i) => (i === nth ? [] : inkOfArrow(a))),
          ...wordsInk(captions, arrow.id, page.arrows, opts, out),
        ]);
      };
      laidByArms(inkPoints(arrow), words, { clear: gap, between: BETWEEN_WORDS * em, most: ARROW_MOST * em, ink }).forEach((way, i) => {
        if (way) out.set(own[i], laidSo(own[i], { breaks: way.breaks, by: way.by, parts: [way] }, opts));
      });
      return;
    }
    const need = (words: readonly Laid[], ways?: ReadonlyMap<Caption, Way>) =>
      words.map((c) => {
        const parts = ways?.get(c)?.parts ?? [sizeOf(c, opts)];
        return { arrow: arrow.id, x: c.x, y: c.y, halfW: Math.max(...parts.map((p) => p.halfW)), halfH: Math.max(...parts.map((p) => p.halfH)), em: wordsFontPx(c, opts) };
      });
    // (all its words fit it as it was made)
    const wanted = drawnFor(arrow, need(own), opts);
    if (wanted === arrow && !tooLong(arrow, need(own))) return;
    boxes ??= inkOf(page, opts, captions);
    const around = spanOf(wanted);
    const near = [
      ...boxes,
      ...structureInk(arrow, around, page, opts, around.halfW + LEAST_GAP, around.halfH + LEAST_GAP),
      ...arrows.flatMap((a, i) => (i === nth ? [] : inkOfArrow(a))),
      ...wordsInk(captions, arrow.id, page.arrows, opts, out),
    ].filter((l) => spansMeet(l, around, LEAST_GAP));
    const [most, share] = drawnClear(arrow, wanted, near);
    const ways = new Map<Caption, Way>();
    const mostLines = wordsLines(most);
    wordsLines(arrow).forEach((line, k, lines) => {
      const [ux, uy] = [Math.cos(line.angle), Math.sin(line.angle)];
      if (Math.abs(uy) > Math.abs(ux) + 1e-9) return;
      const across = (c: Pt) => -(c.x - line.x) * uy + (c.y - line.y) * ux;
      // (of several lines, those by this one: headLines gives them in the order wordsHead names them - the shaft, then each head's)
      const here = own.filter((c) => onArrowMiddle(c, line) && (lines.length === 1 || (wordsHead(arrow, c) ?? -1) === k - 1));
      for (const side of [1, -1]) {
        const n = { x: -uy * side, y: ux * side };
        const reach = (s: Half) => Math.abs(n.x) * s.halfW + Math.abs(n.y) * s.halfH;
        // (how far those nearer the arrow came to reach further out)
        let further = 0;
        let nearer = false;
        for (const c of here.filter((c) => (across(c) >= 0 ? 1 : -1) === side).sort((p, q) => Math.abs(across(p)) - Math.abs(across(q)))) {
          const typed = sizeOf(c, opts);
          const em = wordsFontPx(c, opts);
          const gap = ARROW_CLEAR * em;
          const along = (l: SchemeArrow) => Math.abs((c.x - l.x) * ux + (c.y - l.y) * uy);
          const over = (l: SchemeArrow) => Math.abs(ux) * (l.length - 2 * along(l));
          // (as wide as the arrow as it was made, whatever stands beside them; at the most, as it is drawn out)
          const least = over(line);
          // (one with several heads is drawn out from its tail and at its points, not about the words: they have as much of what they ask as it goes)
          const asked = Math.min(2 * typed.halfW, ARROW_MOST * em);
          // (nor is one that turns)
          const widest = arrow.corners?.length ? Math.max(least, asked) : lines.length > 1 ? least + Math.max(0, asked - least) * share : over(mostLines[k]);
          // (in lines beginning so, all on their side of the arrow: each part's middle, and how far it reaches)
          const beside = (breaks: number[]): Way => {
            const words = breaks.length ? wordsSet({ ...c, breaks }, opts, set, { x: 0, y: 0 }) : typed;
            const out = further + reach(words) - reach(typed);
            return { breaks, parts: [{ x: c.x + n.x * out, y: c.y + n.y * out, halfW: words.halfW, halfH: words.halfH }] };
          };
          // (or the later half under it, as far from it)
          const goingOn = (breaks: number[]): Way => {
            if (!breaks.length) return beside(breaks);
            const first = Math.ceil((breaks.length + c.text.split("\n").length) / 2);
            const [up, low] = wordsParts({ ...c, breaks }, opts, set, first);
            const from = Math.abs(across(c));
            const clear = from - reach(typed);
            const put = (s: Half, far: number) => ({ x: c.x + n.x * (far - from), y: c.y + n.y * (far - from), halfW: s.halfW, halfH: s.halfH });
            return { breaks, over: first, parts: [put(up, clear + reach(up)), put(low, -Math.max(clear, gap) - reach(low))] };
          };
          let way = beside([]);
          if (!c.width && 2 * typed.halfW > least) {
            const wide = partWide(c, opts, set);
            // (all that may stand beside them, however many lines they come to)
            const tall = typed.halfH + 2 * em * c.text.split(/\s+/).length;
            const ink = [...boxes!, ...structureInk(c, c, page, opts, typed.halfW + gap, further + tall), ...arrowInk(arrows, arrow, line), ...wordsInk(captions, arrow.id, page.arrows, opts, out)];
            const turns = arrowInk([arrow], arrow, line);
            // (never narrower than the arrow as it was made - but clear of its own arms, where it turns)
            const floor = (parts: readonly (Half & Pt)[]) => (arrow.corners?.length ? Math.min(least, 2 * (Math.min(...parts.map((p) => freeBeside(turns, p, p.halfH + gap / 2))) - gap)) : least);
            // (more lines reach higher, where the room may be less: laid again until they stand in it)
            const inRoom = (lay: (breaks: number[]) => Way): Way => {
              let room = Infinity;
              for (let so = lay([]); ; ) {
                const now = Math.min(Math.max(least, widest), Math.max(floor(so.parts), 2 * (Math.min(...so.parts.map((p) => freeBeside(ink, p, p.halfH + gap / 2))) - gap)));
                if (now >= room) return so;
                room = now;
                const next = wordBreaks(c.text, room, wide, lay === goingOn);
                if (next.join() === so.breaks.join()) return so;
                so = lay(next);
              }
            };
            // (on something there - or right against the arrow's own branch, or a stretch of it past a turn)
            const onInk = (p: Half & Pt) => freeBeside(ink, p, p.halfH) < p.halfW || freeBeside(turns, p, p.halfH) < p.halfW + gap / 2;
            // (nothing of its own under the arrow, and these the nearest over it)
            const goesOn = n.y > 0 && !nearer && !arrow.corners?.length && !own.some((o) => across(o) >= 0 !== side > 0 && (lines.length === 1 || (wordsHead(arrow, o) ?? -1) === k - 1));
            way = inRoom(goesOn ? goingOn : beside);
            if (way.over != null && onInk(way.parts[1])) {
              const all = inRoom(beside);
              if (!all.parts.some(onInk)) way = all;
            }
          }
          ways.set(c, way);
          const now = laidSo(c, way, opts);
          if (now !== c) out.set(c, now);
          further += 2 * (reach(way.parts[0]) - reach(typed));
          nearer = true;
        }
      }
    });
    // (as long as its words are, laid so)
    const [drawn] = drawnClear(arrow, drawnFor(arrow, need(own, ways), opts), near);
    if (drawn !== arrow) arrows[nth] = keptDrawn(arrow, drawn);
  });
  return {
    arrows: arrows.some((a, i) => a !== page.arrows[i]) ? arrows : page.arrows,
    captions: out.size ? captions.map((c) => out.get(c) ?? c) : (captions as Caption[]),
  };
}

/** Where a word begins, or what follows a comma: where a line may. */
const lineMayBegin = (text: string, at: number) => at > 0 && at < text.length && /[\s,;]/.test(text[at - 1]) && /\S/.test(text[at]);

/** Words as they stand by themselves (`Caption.stands`). */
export function asItStands(c: Caption, opts: LayoutOptions): Laid {
  const s = c.stands as WordsStand;
  const had = stoodAs.get(c);
  if (had?.opts === opts) return had.laid;
  // (a number in them written anew: a line begins with the word it was at)
  const breaks = [...new Set(s.breaks.map((b) => (lineMayBegin(c.text, b) ? b : b + c.text.slice(b).search(/\s\S|$/) + 1)).filter((b) => lineMayBegin(c.text, b)))];
  const set = labelSetOf(opts);
  const lines = breaks.length + c.text.split("\n").length;
  const two = s.over != null && s.parts.length === 2 && s.over > 0 && s.over < lines;
  const sizes = two ? wordsParts({ ...c, breaks }, opts, set, s.over!) : [breaks.length ? wordsSet({ ...c, breaks }, opts, set, { x: 0, y: 0 }) : sizeOf(c, opts)];
  const laid = laidSo(c, { breaks, ...(two ? { over: s.over } : {}), parts: sizes.map(({ halfW, halfH }, i) => ({ x: c.x + s.parts[i].x, y: c.y + s.parts[i].y, halfW, halfH })) }, opts);
  stoodAs.set(c, { opts, laid });
  return laid;
}
const stoodAs = new WeakMap<Caption, { opts: LayoutOptions; laid: Laid }>();

type Words = { arrow: number; em: number } & Pt & Half;

/**
 * `arrow` as long as `words` over it and under it need, each up to `ARROW_MOST` of its ems - with nothing beside it: itself, where it is as long - or
 * where it turns: its corners are where a person put them, and one stretch drawn out would take them from there.
 */
function drawnFor(arrow: Arrow, words: readonly Words[], opts: LayoutOptions): Arrow {
  if (arrow.corners?.length) return arrow;
  const lines = wordsLines(arrow);
  const held = words.map((w) => {
    const l = lines.length === 1 ? lines[0] : (lines[(wordsHead(arrow, w) ?? -1) + 1] ?? lines[0]);
    const [ux, uy] = [Math.cos(l.angle), Math.sin(l.angle)];
    const reach = Math.abs(ux) * w.halfW + Math.abs(uy) * w.halfH;
    const k = Math.min(1, Math.max(0, (ARROW_MOST / 2 - ARROW_PAST_WORDS) * w.em - Math.abs((w.x - l.x) * ux + (w.y - l.y) * uy)) / reach);
    return k < 1 ? { ...w, halfW: w.halfW * k, halfH: w.halfH * k } : w;
  });
  return drawnOutForWords([arrow], held, opts.fontPx)[0];
}

/** Whether some of `words` are too long for the line of `arrow` they are by, as it was made: a line nearer level than upright, whose words go into lines. */
const tooLong = (arrow: Arrow, words: readonly Words[]) =>
  wordsLines(arrow).some((l) => Math.abs(Math.sin(l.angle)) <= Math.abs(Math.cos(l.angle)) + 1e-9 && words.some((w) => onArrowMiddle(w, l) && 2 * w.halfW > Math.abs(Math.cos(l.angle)) * (l.length - 2 * Math.abs((w.x - l.x) * Math.cos(l.angle) + (w.y - l.y) * Math.sin(l.angle)))));

/** `arrow` drawn as far toward `most` as it goes with `LEAST_GAP` between it and `ink` - or, where it was nearer to something as it was made, no nearer to that - and what share of the way that is. */
function drawnClear(arrow: Arrow, most: Arrow, ink: readonly Ink[]): [Arrow, number] {
  if (most === arrow) return [arrow, 1];
  const [was, to] = [arrowLines(arrow), arrowLines(most)];
  const part = (t: number): ArrowLines => {
    const on = (p: Pt, q: Pt) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    return { line: was.line.map((p, i) => on(p, to.line[i])), branches: was.branches.map((b, k) => b.map((p, i) => on(p, to.branches[k][i]))) };
  };
  const made = stretchesOf(was);
  let t = 1;
  for (const l of ink) {
    const least = Math.min(LEAST_GAP, offInk(made, l)) - 1e-9;
    const clear = (at: number) => offInk(stretchesOf(part(at)), l) >= least;
    if (clear(t)) continue;
    let from = 0;
    for (let i = 0; i < 30; i++) {
      const mid = (from + t) / 2;
      if (clear(mid)) from = mid;
      else t = mid;
    }
    t = from;
  }
  if (t === 1) return [most, 1];
  if (t < 1e-6) return [arrow, 0];
  return [was.branches.length || was.line.length > 2 ? lying(arrow, arrowOfLines(part(t), true)) : { ...arrow, length: arrow.length + (most.length - arrow.length) * t }, t];
}

/** An arrow as it is drawn out, the same object while it is drawn so. */
function keptDrawn(arrow: Arrow, now: Arrow): Arrow {
  const was = drawnAs.get(arrow);
  const same = was && was.x === now.x && was.y === now.y && was.length === now.length && was.angle === now.angle && JSON.stringify([was.corners, was.branches]) === JSON.stringify([now.corners, now.branches]);
  if (same) return was;
  drawnAs.set(arrow, now);
  return now;
}

/** An arrow's stretches, worked out once for it as it stands. */
const inkOfArrow = (a: Arrow): Ink[] => {
  let ink = arrowInks.get(a);
  if (!ink) arrowInks.set(a, (ink = stretchesOf(arrowLines(a))));
  return ink;
};
const arrowInks = new WeakMap<Arrow, Ink[]>();

const stretchesOf = ({ line, branches }: ArrowLines): Ink[] => [line, ...branches].flatMap(linesInk);

/** The box round an arrow's lines: its middle, and how far they reach either way of it. */
function spanOf(a: Arrow): Pt & Half {
  const { line, branches } = arrowLines(a);
  const all = [line, ...branches].flat();
  const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, halfW: (x1 - x0) / 2, halfH: (y1 - y0) / 2 };
}

/** Whether ink comes within `by` of a box, up or down and to either side. */
const spansMeet = ({ a, b }: Ink, s: Pt & Half, by: number) =>
  Math.max(a.x, b.x) >= s.x - s.halfW - by && Math.min(a.x, b.x) <= s.x + s.halfW + by && Math.max(a.y, b.y) >= s.y - s.halfH - by && Math.min(a.y, b.y) <= s.y + s.halfH + by;

/** How far `p` is from the line `a` to `b`. */
function offLine(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const long = dx * dx + dy * dy;
  const t = long > 0 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / long)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

/** How far two lines are from each other: none where they cross. */
function linesApart(a: Ink, b: Ink): number {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  if (side(a.a, a.b, b.a) * side(a.a, a.b, b.b) < 0 && side(b.a, b.b, a.a) * side(b.a, b.b, a.b) < 0) return 0;
  return Math.min(offLine(a.a, b.a, b.b), offLine(a.b, b.a, b.b), offLine(b.a, a.a, a.b), offLine(b.b, a.a, a.b));
}

/** How far lines are from some ink, a box of it by its sides: an arrow made within one stays in it. */
export function offInk(lines: readonly Ink[], l: Ink): number {
  if (!l.box) return Math.min(...lines.map((s) => linesApart(s, l)));
  const [p, q] = [l.a, l.b];
  const sides = linesInk([p, { x: q.x, y: p.y }, q, { x: p.x, y: q.y }, p]);
  return Math.min(...lines.flatMap((s) => sides.map((e) => linesApart(s, e))));
}

/** Words in lines: where those begin, and where they stand - the first `over` of them and the rest by themselves, where they go on under the arrow. */
type Way = { breaks: number[]; over?: number; by?: string; parts: (Pt & Half)[] };

/** How far words beyond others over an arrow stand from those, in ems: as they are put down there (lib/chem/captions `captionPlace`). */
const BETWEEN_WORDS = 0.25;

/** The points an arrow's own line runs through. */
const inkPoints = (a: Arrow): Pt[] => arrowLines(a).line;

/** Words to be laid by an arm of their arrow: as they were typed, and in lines no wider than a room - those made a width by hand, as they are. */
function toLay(c: Caption, opts: LayoutOptions): ToLay & { words: number } {
  const set = labelSetOf(opts);
  const typed = sizeOf(c, opts);
  const wide = partWide(c, opts, set);
  const starts = [0, ...[...c.text.matchAll(/\n/g)].map((m) => m.index + 1)];
  const widest = (breaks: readonly number[]) => {
    const from = [...starts, ...breaks].sort((p, q) => p - q);
    return Math.max(...from.map((f, i) => wide(f, f + c.text.slice(f, from[i + 1]).trimEnd().length)));
  };
  const inLines = (room: number): Lines => {
    const breaks = c.width ? [] : wordBreaks(c.text, room, wide);
    const { halfW, halfH } = breaks.length ? wordsSet({ ...c, breaks }, opts, set, { x: 0, y: 0 }) : typed;
    return { breaks, wide: c.width ? 2 * halfW : widest(breaks), halfW, halfH };
  };
  return { x: c.x, y: c.y, ...typed, words: c.text.split(/\s+/).length, inLines };
}

/** A caption laid so: itself, where it is as it was typed. */
function laidSo(c: Caption, { breaks, over, by, parts }: Way, opts: LayoutOptions): Laid {
  const [p, q] = parts;
  let now: Laid = { ...c, x: p.x, y: p.y, ...(breaks.length ? { breaks } : {}), ...(by != null ? { by } : {}) };
  if (over != null) {
    // (its middle halfway between its first line's and its last's: lib/chem/captions `Apart`)
    const step = wordsFontPx(c, opts) * wordsLineEms(c);
    const under = breaks.length + c.text.split("\n").length - over;
    const [first, last] = [p.y + ((over - 1) / 2) * step, q.y - ((under - 1) / 2) * step];
    const [x, y] = [(p.x + q.x) / 2, (first + last) / 2];
    const box = (b: Pt & Half): PartBox => ({ x0: b.x - b.halfW - x, y0: b.y - b.halfH - y, x1: b.x + b.halfW - x, y1: b.y + b.halfH - y });
    now = { ...now, x, y, apart: { over, x: q.x - p.x, y: first - last - (over + under - 1) * step }, parts: [box(p), box(q)] };
  }
  if (!breaks.length && Math.hypot(now.x - c.x, now.y - c.y) <= 1e-9) return c;
  const was = laidAs.get(c);
  if (was && sameLaid(was, now)) return was;
  laidAs.set(c, now);
  return now;
}

const sameLaid = (a: Laid, b: Laid) => a.x === b.x && a.y === b.y && a.by === b.by && (a.breaks ?? []).join() === (b.breaks ?? []).join() && a.apart?.over === b.apart?.over && a.apart?.x === b.apart?.x && a.apart?.y === b.apart?.y;

/** How far each caption's words reach either way of their middle, as typed: measured once for each caption as it stands. */
const sizes = new WeakMap<Caption, Half & { opts: LayoutOptions }>();
function sizeOf(c: Caption, opts: LayoutOptions): Half {
  const had = sizes.get(c);
  if (had?.opts === opts) return had;
  const { halfW, halfH } = wordsSet(c, opts, labelSetOf(opts), { x: 0, y: 0 });
  const now = { opts, halfW, halfH };
  sizes.set(c, now);
  return now;
}

/** How far it is from `mid`, across the page, to the nearest ink on the one side or the other within `halfH` of it up or down: none where some lies over it. */
function freeBeside(ink: readonly Ink[], mid: Pt, halfH: number): number {
  let free = Infinity;
  const [lo, hi] = [mid.y - halfH, mid.y + halfH];
  for (const { a, b, box } of ink) {
    if (Math.max(a.y, b.y) < lo || Math.min(a.y, b.y) > hi) continue;
    let [x0, x1] = [a.x, b.x];
    if (!box && a.y !== b.y) {
      // (the part of a slanting line that is as high as the words)
      const t = (y: number) => Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)));
      [x0, x1] = [a.x + (b.x - a.x) * t(lo), a.x + (b.x - a.x) * t(hi)];
    }
    const [l, r] = [Math.min(x0, x1), Math.max(x0, x1)];
    free = Math.min(free, r < mid.x ? mid.x - r : l > mid.x ? l - mid.x : 0);
  }
  return free;
}

export const boxInk = (b: { x0: number; y0: number; x1: number; y1: number }): Ink => ({ a: { x: b.x0, y: b.y0 }, b: { x: b.x1, y: b.y1 }, box: true });
export const linesInk = (points: readonly Pt[]): Ink[] => points.slice(1).map((b, i) => ({ a: points[i], b }));

/** What else stands on the page: its "+" signs, molecules in 3D, pictures, PDFs, sheets of text, cycles and shapes - a shape round the words, by its sides. */
function inkOf(page: ArrowWordsPage, opts: LayoutOptions, captions: readonly Caption[]): Ink[] {
  const r = opts.fontPx / 2;
  return [
    ...(page.pluses ?? []).map((p) => boxInk({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r })),
    ...(page.pictures ?? []).flatMap((p) => {
      const c = cornersOf(p);
      return linesInk([...c, c[0]]);
    }),
    ...(page.pdfs ?? []).map((p) => boxInk(pdfRoom(p))),
    ...(page.texts ?? []).flatMap((t) => {
      const b = t.at ? roomsTaken().sheet(t) : null;
      return b ? [boxInk(b)] : [];
    }),
    ...(page.molecules3d ?? []).map((m) => boxInk(roomsTaken().molecule(m))),
    ...(page.cycles ?? []).map((c) => boxInk({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r })),
    ...(page.shapes ?? []).flatMap((s) => {
      const b = shapeBounds(asBonds(s, bondLinePtOf(opts)), opts.pointPx ?? 0);
      return linesInk([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }, { x: b.x0, y: b.y0 }]);
    }),
    ...captions.filter((c) => c.arrow == null && !c.stands).map((c) => {
      const s = sizeOf(c, opts);
      return boxInk({ x0: c.x - s.halfW, y0: c.y - s.halfH, x1: c.x + s.halfW, y1: c.y + s.halfH });
    }),
  ];
}

/** The boxes of words as they are laid, worked out once for them laid so. */
const laidInks = new WeakMap<Laid, { opts: LayoutOptions; ink: Ink[] }>();

/** The words over the other arrows, and those that stand by themselves (`Caption.stands`): as they are laid, where they are (`laid`); else each as wide as its arrow was made at the most, what they are laid in at the least. */
function wordsInk(captions: readonly Caption[], id: number, arrows: readonly Arrow[], opts: LayoutOptions, laid: ReadonlyMap<Caption, Laid>): Ink[] {
  const long = new Map(arrows.map((a) => [a.id, a.length / 2]));
  return captions.flatMap((c) => {
    if (!c.stands && (c.arrow == null || c.arrow === id)) return [];
    const lies = laid.get(c);
    const had = lies && laidInks.get(lies);
    if (had?.opts === opts) return had.ink;
    if (lies) {
      const ink = pressedIn(lies, wordsSet(lies, opts, labelSetOf(opts), { x: 0, y: 0 }), 0).map((b) => boxInk({ x0: lies.x + b.x0, y0: lies.y + b.y0, x1: lies.x + b.x1, y1: lies.y + b.y1 }));
      laidInks.set(lies, { opts, ink });
      return ink;
    }
    const s = sizeOf(c, opts);
    const w = Math.min(s.halfW, (c.arrow != null ? long.get(c.arrow) : undefined) ?? s.halfW);
    return [boxInk({ x0: c.x - w, y0: c.y - s.halfH, x1: c.x + w, y1: c.y + s.halfH })];
  });
}

/** The arrows' lines, but for the one the words are over (`line`): of their own arrow, its other stretches and branches. */
function arrowInk(arrows: readonly Arrow[], own: Arrow, line: { x: number; y: number; angle: number; length: number }): Ink[] {
  const [ux, uy] = [Math.cos(line.angle), Math.sin(line.angle)];
  const onLine = (p: Pt) => Math.abs(-(p.x - line.x) * uy + (p.y - line.y) * ux) < 1e-6 * NOMINAL_BOND_LENGTH;
  return arrows.flatMap((a) => (a.id === own.id ? inkOfArrow(a).filter((l) => !(onLine(l.a) && onLine(l.b))) : inkOfArrow(a)));
}

/** Where a drawing's atoms stand, which are shown magnified, and - by the places of the atoms - from where to where each bond goes: worked out once for a drawing as it stands. */
type Ends = { bonds: readonly unknown[]; at: Float64Array; magnified: number[]; of: Int32Array; ends: Float64Array };
const endsKept = new WeakMap<readonly Atom[], Ends>();
function endsOf({ atoms, bonds }: Pick<Model, "atoms" | "bonds">): Ends {
  const had = endsKept.get(atoms);
  if (had?.bonds === bonds) return had;
  const place = new Map(atoms.map((a, i) => [a.id, i]));
  const at = new Float64Array(2 * atoms.length);
  const magnified: number[] = [];
  atoms.forEach((a, i) => {
    at[2 * i] = a.x;
    at[2 * i + 1] = a.y;
    if (magnifiedOfAtom(a) !== 1) magnified.push(i);
  });
  const of = new Int32Array(2 * bonds.length);
  const ends = new Float64Array(4 * bonds.length).fill(NaN);
  bonds.forEach((b, k) => {
    const [i, j] = [place.get(b.a), place.get(b.b)];
    if (i == null || j == null) return;
    const [p, q] = [atoms[i], atoms[j]];
    of.set([i, j], 2 * k);
    ends.set([Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.y, q.y), Math.max(p.y, q.y)], 4 * k);
  });
  const now = { bonds, at, magnified, of, ends };
  endsKept.set(atoms, now);
  return now;
}

/** The ink of the structures near some words or an arrow, by these: what it was worked out from, and it - a drag elsewhere on the page works out none of it again. */
const inkNear = new WeakMap<object, { opts: LayoutOptions; atoms: readonly Atom[]; bonds: readonly unknown[]; ink: Ink[] }>();

/** The bonds and labels of the structures by a thing `of` whose middle is at `c`, within `halfW` of their middle to either side and `halfH` up and down, as large as they are shown. */
function structureInk(of: object, c: Pt, page: ArrowWordsPage, opts: LayoutOptions, halfW: number, halfH: number): Ink[] {
  const { bonds } = page.model;
  // (as far as a label reaches past its atom, more; a structure shown magnified may reach here from anywhere)
  const more = 4 * NOMINAL_BOND_LENGTH;
  const [w, h] = [halfW + more, halfH + more];
  const { at, magnified, of: atomsOf, ends } = endsOf(page.model);
  const here = new Set<number>(magnified);
  for (let i = 0; i < at.length; i += 2) if (Math.abs(at[i] - c.x) < w && Math.abs(at[i + 1] - c.y) < h) here.add(i / 2);
  // (and a long bond's two ends, where it passes through)
  for (let i = 0; i < bonds.length; i++) {
    const k = 4 * i;
    if (ends[k] < c.x + w && ends[k + 1] > c.x - w && ends[k + 2] < c.y + h && ends[k + 3] > c.y - h) here.add(atomsOf[2 * i]).add(atomsOf[2 * i + 1]);
  }
  const atoms = [...here].sort((p, q) => p - q).map((i) => page.model.atoms[i]);
  const had = inkNear.get(of);
  if (had && had.opts === opts && had.bonds === bonds && had.atoms.length === atoms.length && atoms.every((a, i) => a === had.atoms[i])) return had.ink;
  const by = new Map(atoms.map((a) => [a.id, a]));
  const joined = bonds.filter((b) => by.has(b.a) && by.has(b.b));
  const drawn = (part: Pick<Model, "atoms" | "bonds">): Ink[] => [...part.bonds.map((b): Ink => ({ a: by.get(b.a)!, b: by.get(b.b)! })), ...labelBoxesIn(labelledPart(part), opts).map(boxInk)];
  const plain = { atoms: atoms.filter((a) => magnifiedOfAtom(a) === 1), bonds: joined.filter((b) => magnifiedOfAtom(by.get(b.a)!) === 1) };
  const ink = plain.atoms.length ? drawn(plain) : [];
  if (plain.atoms.length < atoms.length)
    for (const places of structuresOf(atoms, joined)) {
      const part = places.map((i) => atoms[i]);
      const k = magnifiedOfAtom(part[0]);
      if (k === 1) continue;
      const within = new Set(part.map((a) => a.id));
      const mid = centreOf(part);
      const shown = (p: Pt) => ({ x: mid.x + (p.x - mid.x) * k, y: mid.y + (p.y - mid.y) * k });
      ink.push(...drawn({ atoms: part, bonds: joined.filter((b) => within.has(b.a)) }).map((l) => ({ ...l, a: shown(l.a), b: shown(l.b) })));
    }
  inkNear.set(of, { opts, atoms, bonds, ink });
  return ink;
}
