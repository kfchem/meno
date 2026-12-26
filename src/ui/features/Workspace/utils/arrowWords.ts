/**
 * The words over and under reaction arrows as they are drawn: too long for
 * the arrow, they are laid in lines, in the room between what stands on
 * either side of them - over the arrow, going on under it where nothing
 * stands there - and the arrow keeps the length it was made
 * (docs/EDITOR-2D.md, *Text*). Worked out from the page each time, and
 * written in no caption: what is kept, copied and read of the words is what
 * was typed.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { arrowLines, wordsHead, wordsLines } from "../../../../lib/chem/arrowBranches";
import { wordBreaks } from "../../../../lib/chem/arrowWordLines";
import { ARROW_CLEAR, onArrowMiddle, partWide, wordsFontPx, wordsLineEms, wordsParts, wordsSet, type Apart } from "../../../../lib/chem/captions";
import { labelSetOf, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { centreOf, magnifiedOfAtom, structuresOf } from "../../../../lib/chem/magnified2d";
import { asBonds, bondLinePtOf, shapeBounds } from "../../../../lib/chem/shapes";
import { pdfRoom } from "../../../../lib/pdf/layout";
import type { Arrow, Atom, Caption, Model, Plus, Shape, WorkspaceText } from "../store/types";
import { labelBoxesIn, labelledPart } from "./labelBoxes";
import { cornersOf } from "./selection";
import { sheetRoom } from "./textSheets";

type Pt = { x: number; y: number };
/** A line of ink, or - its two corners - a box of it. */
type Ink = { a: Pt; b: Pt; box?: true };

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
};

/** How far words reach either way of their middle. */
type Half = { halfW: number; halfH: number };
/** A box about a caption's middle. */
export type PartBox = { x0: number; y0: number; x1: number; y1: number };

/** A caption as it is laid: with where its lines begin besides the typed ones, where any do - and which go on under its arrow, with the box of each part about its middle. */
export type Laid = Caption & { breaks?: readonly number[]; apart?: Apart; parts?: readonly [PartBox, PartBox] };

/** A caption where it is laid, its lines as they were typed. */
export const asTyped = (c: Laid): Caption => ({ ...c, breaks: undefined, apart: undefined, parts: undefined }) as Caption;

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
/** The words of a page last laid, by its captions: what they were laid beside. */
const laidOf = new WeakMap<readonly Caption[], { by: readonly unknown[]; laid: Laid[] }>();

/**
 * The page's captions as they are drawn: words over an arrow or under it,
 * standing on its middle part, too long for it and for the room there is,
 * with where their lines begin (`breaks`) and their middle moved out from
 * the arrow, the edge nearest it staying where it is - and those beyond them on that
 * side moved out by as much. Over the arrow with nothing under it, half of
 * their lines go on under it, as far from it (`apart`; of an odd number, one
 * more over it): the words nearest it, unless they would lie on something
 * there and would not all over it. All others as they are, the same objects. An
 * arrow nearer upright than level, and words made a width by hand, are left
 * as they stand.
 */
export function wordsAsLaid(page: ArrowWordsPage, opts: LayoutOptions): Laid[] {
  const captions = (page.captions ?? []) as Caption[];
  if (!page.arrows.length || !captions.some((c) => c.arrow != null)) return captions;
  const by = [opts, page.model.atoms, page.model.bonds, page.arrows, page.pluses, page.shapes, page.pictures, page.cycles, page.pdfs, page.texts];
  const had = laidOf.get(captions);
  if (had && by.every((v, i) => v === had.by[i])) return had.laid;
  const laid = laidOn(page, captions, opts);
  laidOf.set(captions, { by, laid });
  return laid;
}

/** One caption as it is laid over its arrow, with all else of the page (`wordsAsLaid`): words being written, in place of their own. */
export function wordsLaidAmong(page: ArrowWordsPage, words: Caption, opts: LayoutOptions): Laid {
  if (words.arrow == null) return words;
  const captions = [...(page.captions ?? []).filter((c) => c.id !== words.id), words];
  return laidOn({ ...page, captions }, captions, opts).find((c) => c.id === words.id)!;
}

function laidOn(page: ArrowWordsPage, captions: readonly Caption[], opts: LayoutOptions): Laid[] {
  const set = labelSetOf(opts);
  const gap = ARROW_CLEAR * opts.fontPx;
  const out = new Map<Caption, Laid>();
  // (what stands on the page, gathered once some words are too long for their arrow)
  let boxes: Ink[] | undefined;
  for (const arrow of page.arrows) {
    const own = captions.filter((c) => c.arrow === arrow.id);
    if (!own.length) continue;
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
          const least = Math.abs(ux) * line.length;
          // (in lines beginning so, all on their side of the arrow: each part's middle, and how far it reaches)
          const beside = (breaks: number[]): Way => {
            const words = breaks.length ? wordsSet({ ...c, breaks }, opts, set, { x: 0, y: 0 }) : typed;
            const out = further + reach(words) - reach(typed);
            return { breaks, parts: [{ x: c.x + n.x * out, y: c.y + n.y * out, halfW: words.halfW, halfH: words.halfH }] };
          };
          // (or the later half under it, as far from it)
          const goingOn = (breaks: number[]): Way => {
            if (!breaks.length) return beside(breaks);
            const over = Math.ceil((breaks.length + c.text.split("\n").length) / 2);
            const [up, low] = wordsParts({ ...c, breaks }, opts, set, over);
            const from = Math.abs(across(c));
            const clear = from - reach(typed);
            const put = (s: Half, far: number) => ({ x: c.x + n.x * (far - from), y: c.y + n.y * (far - from), halfW: s.halfW, halfH: s.halfH });
            return { breaks, over, parts: [put(up, clear + reach(up)), put(low, -Math.max(clear, gap) - reach(low))] };
          };
          let way = beside([]);
          if (!c.width && 2 * typed.halfW > least) {
            const wide = partWide(c, opts, set);
            // (all that may stand beside them, however many lines they come to)
            boxes ??= inkOf(page, opts, captions);
            const tall = typed.halfH + 2 * opts.fontPx * c.text.split(/\s+/).length;
            const ink = [...boxes, ...structureInk(c, page, opts, typed.halfW + gap, further + tall), ...arrowInk(page.arrows, arrow, line), ...wordsInk(captions, arrow.id, page.arrows, opts)];
            // (more lines reach higher, where the room may be less: laid again until they stand in it)
            const inRoom = (lay: (breaks: number[]) => Way): Way => {
              let room = Infinity;
              for (let so = lay([]); ; ) {
                const now = Math.max(least, 2 * (Math.min(...so.parts.map((p) => freeBeside(ink, p, p.halfH + gap / 2))) - gap));
                if (now >= room) return so;
                room = now;
                const next = wordBreaks(c.text, room, wide);
                if (next.join() === so.breaks.join()) return so;
                so = lay(next);
              }
            };
            // (on something there - or right against the arrow's own branch, or a stretch of it past a turn)
            const turns = arrowInk([arrow], arrow, line);
            const onInk = (p: Half & Pt) => freeBeside(ink, p, p.halfH) < p.halfW || freeBeside(turns, p, p.halfH) < p.halfW + gap / 2;
            // (nothing of its own under the arrow, and these the nearest over it)
            const goesOn = n.y > 0 && !nearer && !own.some((o) => across(o) >= 0 !== side > 0 && (lines.length === 1 || (wordsHead(arrow, o) ?? -1) === k - 1));
            way = inRoom(goesOn ? goingOn : beside);
            if (way.over != null && onInk(way.parts[1])) {
              const all = inRoom(beside);
              if (!all.parts.some(onInk)) way = all;
            }
          }
          const now = laidSo(c, way, opts);
          if (now !== c) out.set(c, now);
          further += 2 * (reach(way.parts[0]) - reach(typed));
          nearer = true;
        }
      }
    });
  }
  return out.size ? captions.map((c) => out.get(c) ?? c) : (captions as Caption[]);
}

/** Words in lines: where those begin, and where they stand - the first `over` of them and the rest by themselves, where they go on under the arrow. */
type Way = { breaks: number[]; over?: number; parts: (Pt & Half)[] };

/** A caption laid so: itself, where it is as it was typed. */
function laidSo(c: Caption, { breaks, over, parts }: Way, opts: LayoutOptions): Laid {
  const [p, q] = parts;
  let now: Laid = { ...c, x: p.x, y: p.y, ...(breaks.length ? { breaks } : {}) };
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

const sameLaid = (a: Laid, b: Laid) => a.x === b.x && a.y === b.y && (a.breaks ?? []).join() === (b.breaks ?? []).join() && a.apart?.over === b.apart?.over && a.apart?.x === b.apart?.x && a.apart?.y === b.apart?.y;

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

const boxInk = (b: { x0: number; y0: number; x1: number; y1: number }): Ink => ({ a: { x: b.x0, y: b.y0 }, b: { x: b.x1, y: b.y1 }, box: true });
const linesInk = (points: readonly Pt[]): Ink[] => points.slice(1).map((b, i) => ({ a: points[i], b }));

/** What else stands on the page: its "+" signs, pictures, PDFs, sheets of text, cycles and shapes - a shape round the words, by its sides. */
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
      const b = t.at ? sheetRoom(t) : null;
      return b ? [boxInk(b)] : [];
    }),
    ...(page.cycles ?? []).map((c) => boxInk({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r })),
    ...(page.shapes ?? []).flatMap((s) => {
      const b = shapeBounds(asBonds(s, bondLinePtOf(opts)), opts.pointPx ?? 0);
      return linesInk([{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }, { x: b.x0, y: b.y0 }]);
    }),
    ...captions.filter((c) => c.arrow == null).map((c) => {
      const s = sizeOf(c, opts);
      return boxInk({ x0: c.x - s.halfW, y0: c.y - s.halfH, x1: c.x + s.halfW, y1: c.y + s.halfH });
    }),
  ];
}

/** The words over the other arrows, each as wide as its arrow at the most: what they are laid in at the least. */
function wordsInk(captions: readonly Caption[], id: number, arrows: readonly Arrow[], opts: LayoutOptions): Ink[] {
  const long = new Map(arrows.map((a) => [a.id, a.length / 2]));
  return captions.flatMap((c) => {
    if (c.arrow == null || c.arrow === id) return [];
    const s = sizeOf(c, opts);
    const w = Math.min(s.halfW, long.get(c.arrow) ?? s.halfW);
    return [boxInk({ x0: c.x - w, y0: c.y - s.halfH, x1: c.x + w, y1: c.y + s.halfH })];
  });
}

/** The arrows' lines, but for the one the words are over (`line`): of their own arrow, its other stretches and branches. */
function arrowInk(arrows: readonly Arrow[], own: Arrow, line: { x: number; y: number; angle: number; length: number }): Ink[] {
  const [ux, uy] = [Math.cos(line.angle), Math.sin(line.angle)];
  const onLine = (p: Pt) => Math.abs(-(p.x - line.x) * uy + (p.y - line.y) * ux) < 1e-6 * NOMINAL_BOND_LENGTH;
  return arrows.flatMap((a) => {
    const { line: shaft, branches } = arrowLines(a);
    const ink = [shaft, ...branches].flatMap(linesInk);
    return a === own ? ink.filter((l) => !(onLine(l.a) && onLine(l.b))) : ink;
  });
}

/** The ink of the structures near some words, by the words: what it was worked out from, and it - a drag elsewhere on the page works out none of it again. */
const inkNear = new WeakMap<Caption, { opts: LayoutOptions; atoms: readonly Atom[]; bonds: readonly unknown[]; ink: Ink[] }>();

/** The bonds and labels of the structures by the words `c`, within `halfW` of their middle to either side and `halfH` up and down, as large as they are shown. */
function structureInk(c: Caption, page: ArrowWordsPage, opts: LayoutOptions, halfW: number, halfH: number): Ink[] {
  const { bonds } = page.model;
  // (as far as a label reaches past its atom, more; a structure shown magnified may reach here from anywhere)
  const more = 4 * NOMINAL_BOND_LENGTH;
  const [w, h] = [halfW + more, halfH + more];
  const all = new Map(page.model.atoms.map((a) => [a.id, a]));
  const here = new Set(page.model.atoms.filter((a) => (Math.abs(a.x - c.x) < w && Math.abs(a.y - c.y) < h) || magnifiedOfAtom(a) !== 1).map((a) => a.id));
  // (and a long bond's two ends, where it passes through)
  for (const b of bonds) {
    const [p, q] = [all.get(b.a), all.get(b.b)];
    if (!p || !q || (here.has(p.id) && here.has(q.id))) continue;
    if (Math.min(p.x, q.x) < c.x + w && Math.max(p.x, q.x) > c.x - w && Math.min(p.y, q.y) < c.y + h && Math.max(p.y, q.y) > c.y - h) here.add(p.id).add(q.id);
  }
  const atoms = page.model.atoms.filter((a) => here.has(a.id));
  const had = inkNear.get(c);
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
  inkNear.set(c, { opts, atoms, bonds, ink });
  return ink;
}
