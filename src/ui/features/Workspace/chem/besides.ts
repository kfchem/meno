/**
 * Whether a structure, drawn anew where it stands, comes onto something the page has beside it - an arrow, its head among it, a "+" sign,
 * words (docs/LAYOUT-2D.md, *Held across an arrow*): each measured as it is drawn, its lines and the ink of its letters. Pure: no DOM, no
 * store.
 */
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { wordsSet } from "../../../../lib/chem/captions";
import { buildTextLabels, labelHulls, labelSetOf } from "../../../../lib/chem/layout2d";
import { centreOf, magnifiedOfAtom } from "../../../../lib/chem/magnified2d";
import { chemistry } from "../../../../lib/chem/molecule";
import { schemeOutlines } from "../../../../lib/chem/reactionScheme";
import type { DrawingStyle } from "../../../../lib/chem/style";
import * as ownMath from "../../../../lib/ownMath";
import { arrowsAsLaid, wordsAsLaid } from "../utils/arrowWordsLaid";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { EditorState, Model } from "../store/types";

type Pt = { x: number; y: number };
/** A line's two ends, or a closed outline. */
type Line = readonly Pt[];

/** The page as it is shown: what stands beside its structures, and those structures. */
export type Beside = Pick<EditorState, "arrows" | "pluses" | "captions" | "model">;

/** Nearer than this to an arrow, a "+" or words, in bonds, a structure reads as touching it: about as near as a double bond's two lines lie. */
const TOUCHES = 0.2;
/** Nearer than another drawing by this, in bonds, one is seen to come nearer: less is no difference an eye finds. */
const NEARER = 0.1;

/**
 * Whether the structure `part` drawn as `held` reaches an arrow, a "+" sign or words of the page that it does not reach drawn as `free`:
 * comes nearer to one than `TOUCHES`, and by `NEARER` nearer than `free` does. Words that belong to a structure go with it, and are not
 * asked about.
 */
export function reachesMore(part: Model, free: Model, held: Model, page: Beside, style: DrawingStyle): boolean {
  const [now, without] = [inkOf(held, part, page, style), inkOf(free, part, page, style)];
  return besidesOf(page, style).some((thing) => {
    const gap = gapBetween(now, thing, TOUCHES);
    return gap < TOUCHES && gap + NEARER < gapBetween(without, thing, TOUCHES + NEARER);
  });
}

/** Each arrow, "+" and words of `page`, as `style` draws them - words by the box they fill. */
function besidesOf(page: Beside, style: DrawingStyle): Line[][] {
  const opts = editorLayoutOptions(style);
  const signs = [...arrowsAsLaid(page, opts).map((a) => ({ arrows: [a] })), ...page.pluses.map((p) => ({ pluses: [p] }))];
  const words = wordsAsLaid(page, opts).filter((c) => !c.of).map((c) => {
    const { halfW: w, halfH: h } = wordsSet(c, opts, labelSetOf(opts));
    return [[[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => ({ x: c.x + x, y: c.y + y }))];
  });
  return [...signs.map((s) => schemeOutlines(s, style, NOMINAL_BOND_LENGTH)), ...words];
}

/**
 * `drawn`, the structure `part` of the page drawn anew, as `style` draws it: each bond a line, each label its letters' outlines - as large as
 * the page shows the structure, about the same middle (lib/chem/magnified2d).
 */
function inkOf(drawn: Model, part: Model, page: Beside, style: DrawingStyle): Line[] {
  const opts = editorLayoutOptions(style);
  const index = new Map(drawn.atoms.map((a, i) => [a.id, i]));
  const atoms = drawn.atoms.map((a) => ({ id: a.id, x: a.x, y: a.y, el: a.el, ...chemistry(a), ...(a.labelSide ? { labelSide: a.labelSide } : {}), ...(a.numberText ? { numberText: a.numberText } : {}) }));
  const bonds = drawn.bonds.flatMap((b) => (index.has(b.a) && index.has(b.b) ? [[atoms[index.get(b.a)!], atoms[index.get(b.b)!]].map(({ x, y }) => ({ x, y }))] : []));
  const letters = buildTextLabels(atoms, opts, layoutBonds(drawn.bonds, index)).flatMap((t) => labelHulls(t, opts.fontPx, labelSetOf(opts), false).map((hull) => hull.map((q) => ({ x: t.x + q.x, y: t.y + q.y }))));
  const ink = [...bonds, ...letters].filter((line) => line.length > 1);
  const own = new Set(part.atoms.map((a) => a.id));
  const shown = page.model.atoms.filter((a) => own.has(a.id));
  const by = shown.length ? magnifiedOfAtom(shown[0]) : 1;
  if (by === 1) return ink;
  const c = centreOf(shown);
  return ink.map((line) => line.map((p) => ({ x: c.x + (p.x - c.x) * by, y: c.y + (p.y - c.y) * by })));
}

/** The gap between two things as they are drawn, in bonds: none where they touch or one lies in the other; `most`, where it is no less. */
function gapBetween(one: readonly Line[], other: readonly Line[], most: number): number {
  let gap = most * NOMINAL_BOND_LENGTH;
  const reach = (line: Line) => ({ x0: Math.min(...line.map((p) => p.x)), x1: Math.max(...line.map((p) => p.x)), y0: Math.min(...line.map((p) => p.y)), y1: Math.max(...line.map((p) => p.y)) });
  const others = other.map((line) => ({ line, box: reach(line) }));
  for (const line of one) {
    const box = reach(line);
    for (const o of others) {
      if (Math.max(o.box.x0 - box.x1, box.x0 - o.box.x1, o.box.y0 - box.y1, box.y0 - o.box.y1) >= gap) continue;
      if (within(line[0], o.line) || within(o.line[0], line)) return 0;
      for (const [p, q] of edgesOf(line)) for (const [r, s] of edgesOf(o.line)) gap = Math.min(gap, apart(p, q, r, s));
      if (gap === 0) return 0;
    }
  }
  return gap / NOMINAL_BOND_LENGTH;
}

const edgesOf = (line: Line): (readonly [Pt, Pt])[] => (line.length === 2 ? [[line[0], line[1]]] : line.map((p, i) => [p, line[(i + 1) % line.length]]));

/** Whether `p` lies in the closed outline `line`; a line's two ends hold nothing. */
function within(p: Pt, line: Line): boolean {
  if (line.length < 3) return false;
  let inside = false;
  for (const [a, b] of edgesOf(line)) if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  return inside;
}

/** How far apart the lines `pq` and `rs` come: none where they cross. */
function apart(p: Pt, q: Pt, r: Pt, s: Pt): number {
  const side = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (side(p, q, r) * side(p, q, s) < 0 && side(r, s, p) * side(r, s, q) < 0) return 0;
  const from = (c: Pt, a: Pt, b: Pt) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return ownMath.hypot(c.x - a.x - t * dx, c.y - a.y - t * dy);
  };
  return Math.min(from(p, r, s), from(q, r, s), from(r, p, q), from(s, p, q));
}
