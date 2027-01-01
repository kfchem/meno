/**
 * A vector figure read as a structure (docs/PDF.md, *Stage 5*): its strokes,
 * wedges, hashes and curves read as bonds, its letters as atoms' labels,
 * where a drawing program put them. No picture is looked at: only what the
 * figure is drawn with, as PDFium reads it (lib/figure/drawn).
 *
 * What cannot be read for certain is not guessed at silently: it is read
 * the likeliest way, and said (`unsure`).
 */
import { areaOf, shapeLetters, sureEnough, type GlyphShape, type ShapeLetter } from "./glyphs";
import { withWedgesWhole } from "./brokenWedge";
import { chargeMarks, circledSigns, signsWithin, withoutMarks } from "./charges";
import { withCurves, withoutCharts } from "./charts";
import { endingNear } from "./near";
import { bandsOf, withRounds } from "./rounds";
import { ELEMENTS } from "../chem/elements";
import { isotopeMass } from "../chem/isotopes";
import { abbreviationStructure, VARIABLE_NAMES } from "../chem/abbreviations";
import { narrowestBox, shapesOf, type Blob, type Box, type Curve, type FigureDrawn, type FigureLetter, type Point, type Shapes, type Stroke, type Wedge } from "./drawn";

/**
 * An atom read: where it lies on the page, its label as drawn - none for a
 * carbon at bonds' meeting - what else the label might read as, its letters
 * drawn as shapes, and what is unsure of it.
 */
export type ReadAtom = {
  x: number;
  y: number;
  label?: string;
  alts?: string[];
  /** Those of `alts` as near to the shapes as `label` is: which of them was drawn cannot be told. */
  near?: string[];
  /** Its label read from shapes, not written as text. */
  shaped?: true;
  /** Read as an element, with its charge, rather than a label as drawn: as a picture's reader gives it. */
  el?: string;
  charge?: number;
  /** Its mass number, where `el` says its element: a D written out of a label (lib/figure/structure `deuteriumRead`). */
  isotope?: number;
  /** A charge drawn by it in a ring (lib/figure/charges), beside what its label says. */
  marked?: number;
  /** A radical's dots drawn by it: one, or two for a pair. */
  dots?: number;
  box?: Box;
  unsure?: string[];
  /** An atom of a repeat unit drawn in brackets with a whole count - (CH2)6 - to be read that many times (lib/figure/structure): its pair of brackets, by number in the figure, and the count. */
  repeat?: { group: number; n: number };
};

/** A bond read, between atoms by index, `a` at a wedge's or a hash's narrow end. */
export type ReadBond = {
  a: number;
  b: number;
  order: 1 | 2 | 3;
  stereo?: "up" | "down" | "wavy";
  /** Its hashes even: which end is narrow is not drawn. */
  either?: true;
  /** Only which end lies nearer is known - as a picture's reader gives it - not which is narrow: `up`, `b` nearer than `a`. */
  facing?: true;
  /** In a ring drawn with a circle in it: its order is the ring's to work out. */
  aromatic?: true;
  bold?: boolean;
  /** How it is drawn beside the thinnest lines it hangs together with: as a bold bond is, so and in a colour none of those has, or far thicker, as a bar or a frame's side (`BAR_TIMES`). */
  thicker?: "bold" | "coloured" | "far";
  unsure?: string[];
  /** A bond one of a repeat unit's brackets crosses, by the number of its pair of brackets (`ReadAtom.repeat`). */
  repeat?: { group: number };
  /** A dative bond, drawn as an arrow from `a`, the donor, to `b` (`dativeArrows`). */
  dative?: true;
  /** Where it is drawn broken, another bond passing in front of it: the middle of each gap (`joinedAcross`). */
  gaps?: Point[];
};

/** A figure read: its atoms and bonds, how long its bonds are drawn, in points, and the letters in it not read as labels. */
/** A figure read: its atoms and bonds, how long its bonds are drawn, the letters no atom took - and the cells of a table drawn in it (`tableLines`), where one is. */
/** `left.lines`, `left.triples`: lone single and triple lines about a bond long, not read as ethane or ethyne (`withoutStrays`); `left.marks`: the pieces and words drawn over its pictures, left out (lib/figure/scheme `marksOver`). */
export type FigureRead = { atoms: ReadAtom[]; bonds: ReadBond[]; bond: number; left: { letters: FigureLetter[]; lines?: number; triples?: number; marks?: number; charts?: number }; table?: Box[] };

const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y);
const len = (s: { a: Point; b: Point }) => dist(s.a, s.b);
const mid = (p: Point, q: Point): Point => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
const unit = (p: Point, q: Point): Point => {
  const l = Math.max(1e-9, dist(p, q));
  return { x: (q.x - p.x) / l, y: (q.y - p.y) / l };
};
const dot = (u: Point, v: Point) => u.x * v.x + u.y * v.y;
const cross = (u: Point, v: Point) => u.x * v.y - u.y * v.x;

/**
 * How long the figure's bonds are drawn: the length most strokes and
 * wedges share, within an eighth of it - the longer where two are as
 * common, a ring's inner lines and a hash's strokes being shorter - and
 * longer than `least`: a bond is drawn longer than its labels' letters
 * are tall.
 */
export function bondLength(lengths: readonly number[], least = 0): number {
  const ls = lengths.filter((l) => l > least).sort((a, b) => a - b);
  if (!ls.length) return 0;
  let best = { n: 0, l: ls[ls.length - 1] };
  for (const l of ls) {
    const n = ls.filter((m) => Math.abs(m - l) <= l / 8).length;
    if (n > best.n || (n === best.n && l > best.l)) best = { n, l };
  }
  const near = ls.filter((m) => Math.abs(m - best.l) <= best.l / 8);
  return near[Math.floor(near.length / 2)];
}

/** A bond as drawn, before its ends are atoms: its ends, what kind it is, and how sure. */
type Drawn = { a: Point; b: Point; order: 1 | 2 | 3; stereo?: "up" | "down" | "wavy"; either?: true; bold?: boolean; line?: Stroke; unsure?: string[] };

/**
 * Hashes: three or more short strokes side by side, each across the line
 * through their middles, evenly spaced - a bond behind the page, narrow
 * where the strokes are shortest. Equal throughout, its narrow end is not
 * told by the strokes.
 */
// (a hash's first strokes, at its narrow end, may be dots: no way of their own - a small filled
// shape hardly longer than wide; a line stroked has its path's way, however short, unless it is
// next to nothing long - a dot drawn as a line's round ends)
const dotOf = (s: Stroke, filled: ReadonlySet<Stroke>) => len(s) < (filled.has(s) ? 1.3 : 0.5) * s.w;

/** How many times as thick as most of a hash's lines one is, at the least, to be no line of it. */
const FAR_THICKER = 3;

/** Two short strokes side by side as a hash's are: one way (or one a dot), near, the step from one to the next across them. */
function sideBySide(s: Stroke, t: Stroke, bond: number, filled: ReadonlySet<Stroke>): boolean {
  const [sDot, tDot] = [dotOf(s, filled), dotOf(t, filled)];
  if (sDot && tDot) return false;
  const [line, other] = sDot ? [t, s] : [s, t];
  const u = unit(line.a, line.b);
  if (!(sDot || tDot) && Math.abs(cross(u, unit(other.a, other.b))) > Math.sin((12 * Math.PI) / 180)) return false;
  const m = mid(s.a, s.b);
  const n = mid(t.a, t.b);
  const d = dist(m, n);
  // (a twenty-fifth of a bond apart at the least - or, a long bond's many lines set close, two and a half lines' widths)
  if (d > 0.4 * bond || d < Math.min(0.04 * bond, 2.5 * Math.max(s.w, t.w))) return false;
  // (the step from one to the next is across them)
  return Math.abs(dot(unit(m, n), u)) < Math.sin((35 * Math.PI) / 180);
}

/** How far apart the two lines of a hash either side of a bond in front of it are at most, in bonds: the gap round that bond, and a step. */
const HASH_GAP = 0.65;
/** How far the middle of a hash's line may be off the hash's own way, in bonds, and its place off the even steps of the rest, in steps. */
const HASH_OFF = 0.05;
const HASH_STEP_OFF = 0.25;

/** Whether two short strokes are one way, each across the line through their middles, with a bond of `front` passing between them, not ending there. */
function acrossGap(s: Stroke, t: Stroke, bond: number, filled: ReadonlySet<Stroke>, front: readonly { a: Point; b: Point }[]): boolean {
  // (the one a dot - a hash's first line, no longer than it is thick where the bond in front cuts the hash by its narrow end: as thick as the
  // other, and that one's way is theirs)
  const dots = [s, t].filter((g) => dotOf(g, filled));
  if (dots.length > 1 || (dots.length && (filled.has(dots[0]) || Math.abs(s.w - t.w) > 0.05 * Math.max(s.w, t.w)))) return false;
  const [m, n] = [mid(s.a, s.b), mid(t.a, t.b)];
  const u = dots[0] === s ? unit(t.a, t.b) : unit(s.a, s.b);
  if (dist(m, n) > HASH_GAP * bond || (!dots.length && Math.abs(cross(u, unit(t.a, t.b))) > Math.sin((12 * Math.PI) / 180)) || Math.abs(dot(unit(m, n), u)) > Math.sin((12 * Math.PI) / 180)) return false;
  return front.some((o) => o !== s && o !== t && segmentsCross(o.a, o.b, m, n, mid(m, n)) && ![o.a, o.b].some((p) => dist(p, mid(m, n)) < dist(m, n) / 2));
}

/** Whether lines are one hash's: three at the least, their middles on one line at even steps, some left out, and their lengths growing evenly along it. */
function oneHash(lines: readonly Stroke[], bond: number): boolean {
  if (lines.length < 3) return false;
  const longest = lines.reduce((p, g) => (len(g) > len(p) ? g : p));
  const u = unit(longest.a, longest.b);
  const c = middleOf(lines.map((g) => mid(g.a, g.b)));
  const on = lines.map((g) => ({ l: len(g), w: g.w, x: dot(u, { x: mid(g.a, g.b).x - c.x, y: mid(g.a, g.b).y - c.y }), t: cross(u, { x: mid(g.a, g.b).x - c.x, y: mid(g.a, g.b).y - c.y }) })).sort((p, q) => p.t - q.t);
  // (a long line's way tells the hash's own to a degree or so: the middles' own line, by least squares, is taken)
  const tt = on.reduce((s, o) => s + o.t * o.t, 0);
  const lean = on.reduce((s, o) => s + o.x * o.t, 0) / tt;
  const grows = on.reduce((s, o) => s + o.l * o.t, 0) / tt;
  const even = on.reduce((s, o) => s + o.l, 0) / on.length;
  const steps = on.slice(1).map((o, i) => o.t - on[i].t);
  const step = Math.min(...steps);
  return (
    Math.abs(lean) < Math.tan((12 * Math.PI) / 180) &&
    on.every((o) => Math.abs(o.x - lean * o.t) < HASH_OFF * bond && Math.abs(o.l - even - grows * o.t) < Math.max(o.w, 0.12 * len(longest))) &&
    steps.every((d) => Math.abs(d / step - Math.round(d / step)) < HASH_STEP_OFF)
  );
}

function hashesOf(short: Stroke[], bond: number, filled: ReadonlySet<Stroke>, front: readonly { a: Point; b: Point }[] = [], piece: (s: Stroke) => boolean = () => false): { hashes: Drawn[]; used: Set<Stroke>; groups: Stroke[][] } {
  const used = new Set<Stroke>();
  const hashes: Drawn[] = [];
  const groups: Stroke[][] = [];
  const dot_ = (s: Stroke) => dotOf(s, filled);
  const near = (s: Stroke, t: Stroke) => sideBySide(s, t, bond, filled);
  const left = new Set(short);
  // (each in turn - those a group let go again at the end, to group anew)
  const queue = [...short];
  const letGo = new Set<Stroke>();
  const heavy = new Set<Stroke>();
  for (let q = 0; q < queue.length; q++) {
    const s = queue[q];
    if (!left.has(s)) continue;
    const group = [s];
    left.delete(s);
    const grown = (from: Stroke[]) => {
      for (let i = 0; i < from.length; i++) {
        for (const t of [...left]) {
          if (near(from[i], t)) {
            from.push(t);
            left.delete(t);
          }
        }
      }
      return from;
    };
    grown(group);
    // (cut where another bond passes in front of it: its lines past the gap too, where they carry it on)
    for (const t of front.length ? [...left] : []) {
      if (!left.has(t) || !group.some((g) => acrossGap(g, t, bond, filled, front))) continue;
      left.delete(t);
      const more = grown([t]);
      const all = [...group, ...more];
      // (its first line a dot, as `acrossGap` takes one: counted with the rest, at their even steps and where their lengths run out)
      const first = all.filter((g) => dot_(g) && all.some((h) => !dot_(h) && acrossGap(g, h, bond, filled, front)));
      if (oneHash(all.filter((g) => !dot_(g) || first.includes(g)), bond)) group.push(...more);
      else for (const g of more) left.add(g);
    }
    // (a hash's lines are of one thickness: one far thicker than most of them - of a curve of short lines laid by it - is another's,
    // let go, to be grouped anew once)
    const widths = group.filter((g) => !dot_(g) && g.w > 1e-3 * bond).map((g) => g.w).sort((x, y) => x - y);
    const usual = widths[Math.floor((widths.length - 1) / 2)] ?? 0;
    for (const g of group.filter((g) => widths.length >= 3 && g.w > FAR_THICKER * usual)) {
      group.splice(group.indexOf(g), 1);
      left.add(g);
      if (!heavy.has(g)) queue.push(g);
      heavy.add(g);
    }
    // (its lines all one way, as thick as the rest: lines another way, reached through a dot - two hashes meeting at
    // an atom, joined by its joints' dots - are another's, let go)
    const widest = Math.max(0, ...group.filter((g) => !dot_(g)).map((g) => g.w));
    const ways = group.filter((g) => !dot_(g) && g.w >= 0.5 * widest);
    const oneWay = (g: Stroke, h: Stroke) => Math.abs(cross(unit(g.a, g.b), unit(h.a, h.b))) < Math.sin((15 * Math.PI) / 180);
    const most = ways.reduce<Stroke | null>((p, g) => (!p || ways.filter((h) => oneWay(g, h)).length > ways.filter((h) => oneWay(p, h)).length ? g : p), null);
    if (most && ways.filter((h) => oneWay(most, h)).length * 2 > ways.length) {
      const release = (g: Stroke) => {
        group.splice(group.indexOf(g), 1);
        left.add(g);
        queue.push(g);
        letGo.add(g);
      };
      const others = ways.filter((g) => !oneWay(most, g));
      others.forEach(release);
      // (and with them the dot they start from, past this one's wide end: a hash has its dots at its narrow end)
      const own = group.filter((g) => !dot_(g));
      if (others.length && own.length >= 2) {
        const [narrow, wide] = [own.reduce((p, g) => (len(g) < len(p) ? g : p)), own.reduce((p, g) => (len(g) > len(p) ? g : p))].map((g) => mid(g.a, g.b));
        const past = (g: Stroke) => dot(unit(narrow, wide), { x: mid(g.a, g.b).x - wide.x, y: mid(g.a, g.b).y - wide.y }) > 0;
        const [short, long] = [Math.min(...own.map(len)), Math.max(...own.map(len))];
        if (long > 1.25 * short) group.filter((g) => dot_(g) && past(g)).forEach(release);
      }
    }
    // (three at the least, one a line of some width: the dots of joints by a bond's end and a sliver of nothing - a
    // C=O's joints - are none)
    // (lines let go by another hash - its first dot kept there - may be two)
    // (nor two lines with a joint's dot or sliver between them: a double bond's, set wide, at its atom)
    const longestOf = Math.max(...group.map(len));
    const pair = group.filter((g) => len(g) > 0.3 * longestOf);
    const parted = pair.length === 2 && group.some((g) => {
      const [p, q, m] = [pair[0], pair[1], g].map((t) => mid(t.a, t.b));
      const t = dot(unit(p, q), { x: m.x - p.x, y: m.y - p.y }) / dist(p, q);
      return !pair.includes(g) && t > 0.2 && t < 0.8;
    });
    // (nor a bond's short piece, cut round a bond in front of it by its atom, with the filled pieces that round the corner off by it)
    const alike = group.filter((g) => !dot_(g) && !filled.has(g));
    const lone = alike.length === 1 && piece(alike[0]);
    if (parted || lone || group.length < (group.every((g) => letGo.has(g)) ? 2 : 3) || !group.some((g) => !dot_(g) && g.w > 1e-3 * bond)) {
      for (const t of group) if (t !== s) left.add(t);
      continue;
    }
    // ordered along the line through their middles
    const ms = group.map((g) => mid(g.a, g.b));
    const c = ms.reduce((p, q) => ({ x: p.x + q.x / ms.length, y: p.y + q.y / ms.length }), { x: 0, y: 0 });
    const longest = group.reduce((p, g) => (len(g) > len(p) ? g : p));
    const across = unit(longest.a, longest.b);
    const axis = { x: -across.y, y: across.x };
    const order = group.map((g, i) => ({ g, t: dot({ x: ms[i].x - c.x, y: ms[i].y - c.y }, axis) })).sort((p, q) => p.t - q.t);
    const first = order[0];
    const last = order[order.length - 1];
    const step = (last.t - first.t) / (order.length - 1);
    const at = (t: number): Point => ({ x: c.x + axis.x * t, y: c.y + axis.y * t });
    // (which end is narrow, by its lines as thick as the rest - not its dots, nor a thinner piece: a joint of the bonds
    // at either end, its wide end's too, may be drawn as one)
    const thickest = Math.max(0, ...order.filter((o) => !dot_(o.g)).map((o) => o.g.w));
    const lines = order.filter((o) => !dot_(o.g) && o.g.w >= 0.5 * thickest);
    let [r0, r1] = lines.length >= 2 ? [lines[0], lines[lines.length - 1]] : [first, last];
    // (a hash's wide-end line, where it meets the bonds at its atom in a picture traced, may come out cut short - its ink run into
    // theirs - so that both end lines look alike: an end line shorter than the line inside it by more than a line's width (a line's
    // length is told to within its round ends, a width), where the lines inside grow toward that end, is such a cut line - the one
    // inside tells the end's width; a hash of even lines stays even, its other end as long as that one)
    if (lines.length >= 4) {
      const n = lines.length;
      const ls = lines.map((o) => len(o.g));
      const cut = (end: number, inner: number, far: number) => ls[end] < ls[inner] - Math.max(lines[end].g.w, lines[inner].g.w) && ls[inner] > ls[far];
      if (cut(n - 1, n - 2, 1)) r1 = lines[n - 2];
      else if (cut(0, 1, n - 2)) r0 = lines[1];
    }
    const l0 = len(r0.g);
    const l1 = len(r1.g);
    let [a, b] = [at(first.t - step / 2), at(last.t + step / 2)];
    if (l0 > l1 * 1.25) [a, b] = [b, a];
    const either = l1 <= l0 * 1.25 && l0 <= l1 * 1.25;
    for (const o of order) used.add(o.g);
    hashes.push({ a, b, order: 1, stereo: "down", ...(either ? { either: true } : {}), line: r0.g });
    groups.push(order.map((o) => o.g));
  }
  return { hashes, used, groups };
}

/** How long a hash may be, in bonds, before it is looked at as two drawn end to end: a hash is one bond, drawn no longer than the rest. */
const HASH_LONGEST = 1.4;
/** How long the part of a hash before the bond that cuts it is at most, in the figure's bonds: a hash as long as a bond ends at an atom of its own. */
const CUT_HASH = 0.75;

/**
 * Two hashes drawn end to end at an atom - the one's wide end where the next one's narrow end starts, their bars near enough one way
 * that `hashesOf` groups them as one - parted again: a hash longer than `HASH_LONGEST` bonds is cut where its bars, growing toward
 * one end, fall short again at once (the next hash's narrow end), each piece read as a hash of its own. A long hash with no such
 * fall is left as it is read.
 */
function hashesApart(found: { hashes: Drawn[]; used: Set<Stroke>; groups: Stroke[][] }, bond: number, filled: ReadonlySet<Stroke>): { hashes: Drawn[]; used: Set<Stroke>; groups: Stroke[][] } {
  const hashes: Drawn[] = [];
  const groups: Stroke[][] = [];
  found.groups.forEach((g, i) => {
    const h = found.hashes[i];
    const lines = g.filter((s) => !dotOf(s, filled));
    if (dist(h.a, h.b) <= HASH_LONGEST * bond || lines.length < 4) {
      hashes.push(h);
      groups.push(g);
      return;
    }
    // (the strokes in order along the hash: the fall - a bar under three fifths of the one before it, both ways along - with two lines at least on each side)
    const ls = g.map((s) => (dotOf(s, filled) ? 0 : len(s)));
    const most = Math.max(...ls);
    let cut = -1;
    let fall = 0.4 * most;
    for (let k = 2; k <= g.length - 2; k++) {
      const [before, after] = [g.slice(0, k), g.slice(k)];
      if (before.filter((s) => !dotOf(s, filled)).length < 2 || after.filter((s) => !dotOf(s, filled)).length < 2) continue;
      // (growing toward the cut and falling after it, or the mirror: the next hash's narrow end beside this one's wide end)
      const drop = Math.max(ls[k - 1] - ls[k], ls[k] - ls[k - 1]);
      const up = ls[k - 1] >= ls[k] ? ls[k - 2] <= ls[k - 1] && ls[k] < 0.6 * ls[k - 1] : ls[k + 1] <= ls[k] && ls[k - 1] < 0.6 * ls[k];
      if (up && drop > fall) [cut, fall] = [k, drop];
    }
    if (cut < 0) {
      hashes.push(h);
      groups.push(g);
      return;
    }
    const parts = [g.slice(0, cut), g.slice(cut)].map((p) => hashesOf(p, bond, filled));
    if (parts.some((p) => p.hashes.length !== 1 || p.used.size !== p.groups[0].length)) {
      hashes.push(h);
      groups.push(g);
      return;
    }
    for (const p of parts) {
      hashes.push(p.hashes[0]);
      groups.push(p.groups[0]);
    }
  });
  return { hashes, used: found.used, groups };
}

/**
 * The bond a figure's chains of bars are told by: that of the lines it is drawn with besides, or that of its bars - the length most of them share
 * (`bondLength`) - whichever has the more lines of its length: a drawing's own bonds are most of what it is drawn with.
 */
export function barBond(shapes: Shapes, letters: readonly FigureLetter[] = []): number {
  const bars = shapes.strokes.filter((s) => s.bar).map(len);
  const byBars = bondLength(bars);
  const byLines = figureBond({ ...shapes, strokes: shapes.strokes.filter((t) => t.chain == null), wedges: shapes.wedges.filter((t) => t.chain == null) }, letters);
  const near = (lengths: readonly number[], b: number) => (b ? lengths.filter((l) => Math.abs(l - b) <= b / 8).length : 0);
  const lines = shapes.strokes.filter((t) => t.chain == null).map(len);
  return near(bars, byBars) > near(lines, byLines) ? byBars : byLines || byBars;
}

/**
 * How wide a line may be drawn, in its figure's usual letter size, and be a bond's: a bond is drawn thinner than its labels' letters are
 * tall - a bold bond of a perspective drawing a third of them - and a highlight laid along a bond about as wide as them, which may be the
 * bond's only line; a line wider is a band - a table's shaded row, half as tall again as its letters - drawn as a wide line.
 */
const BAND = 1.2;

/** Shapes without the copies of a line, a wedge, a curve or a filled shape drawn again on itself: the same ink, seen once. */
function withoutCopies(shapes: Shapes): Shapes {
  const once = <T extends object>(all: T[], pts: (t: T) => Point[], of: (t: T) => string | null): T[] => {
    const seen = new Set<string>();
    const kept = all.filter((t) => {
      const rest = of(t);
      if (rest === null) return true;
      const key = `${rest} ${pts(t).map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(" ")}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return kept.length < all.length ? kept : all;
  };
  const ways = (a: Point, b: Point) => (a.x < b.x || (a.x === b.x && a.y <= b.y) ? [a, b] : [b, a]);
  const strokes = once(shapes.strokes, (s) => ways(s.a, s.b), (s) => (s.outline || s.chain != null ? null : `${s.w.toFixed(3)} ${s.ink ?? ""} ${s.dash ?? ""}`));
  const wedges = once(shapes.wedges, (w) => [w.tip, w.base], (w) => `${w.w.toFixed(3)} ${w.ink ?? ""}`);
  const curves = once(shapes.curves, (c) => c.pts, (c) => `${c.closed} ${c.ink ?? ""}`);
  const blobs = once(shapes.blobs, (b) => b.pts, (b) => (b.chain != null ? null : `${b.parts.length} ${b.ink ?? ""}`));
  return strokes === shapes.strokes && wedges === shapes.wedges && curves === shapes.curves && blobs === shapes.blobs ? shapes : { ...shapes, strokes, wedges, curves, blobs };
}

/** How wide the disc over a line's end is at most, in the line's widths: its round end, or a joint. */
const JOINT_DISC = 1.3;

/** How wide the disc over the corner two wedges start from is at most, in the width of their wide ends: a dot that marks an atom is no joint. */
const JOINT_OF_WEDGES = 0.5;

/** Shapes without the discs drawn over the ends of lines or over the narrow ends of two wedges, round ends and joints: no dots, and no part of a hash that begins there. */
function withoutJoints(shapes: Shapes): Shapes {
  const widest = shapes.strokes.reduce((m, s) => Math.max(m, s.w), 0);
  const near = endingNear(shapes.strokes, (s) => [s.a, s.b], 0.3 * widest);
  const joint = (b: Blob) => {
    const [w, h] = [b.box[2] - b.box[0], b.box[3] - b.box[1]];
    if (Math.min(w, h) < 0.8 * Math.max(w, h) || b.parts.length > 1 || !(b.curved || b.pts.length >= 8)) return false;
    const at = centre(b.box);
    if (shapes.wedges.filter((v) => Math.max(w, h) <= JOINT_OF_WEDGES * v.w && dist(v.tip, at) < Math.max(w, h) / 2).length > 1) return true;
    return Math.max(w, h) <= JOINT_DISC * widest && near(at).some((s) => Math.max(w, h) <= JOINT_DISC * s.w && Math.min(dist(s.a, at), dist(s.b, at)) < 0.3 * s.w);
  };
  const blobs = shapes.blobs.filter((b) => !joint(b));
  return blobs.length < shapes.blobs.length ? { ...shapes, blobs } : shapes;
}

/**
 * Shapes with their chains of bars told by `barBond`: kept as bonds, or given up (`outlineChains`); and without the lines drawn as bands
 * (`BAND`), wider than the figure's usual letter size allows a bond's - by its letters, where it has any -, what is drawn again on
 * itself (`withoutCopies`), the discs over lines' ends (`withoutJoints`) and a chart's lines (`withoutCharts`), and with its curves and circles drawn in pieces each one curve (`withCurves`,
 * `withRounds`).
 */
export function sizedOutlines(shapes: Shapes, letters: readonly FigureLetter[] = []): Shapes {
  const sizes = letters.map((l) => l.size).sort((a, b) => a - b);
  const usual = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0;
  const ends = withoutJoints(withoutCopies(shapes));
  const lined = usual ? { ...ends, strokes: ends.strokes.filter((s) => s.w <= BAND * usual) } : ends;
  const { shapes: drawn, charts } = withoutCharts(outlineChains(lined, barBond(lined, letters)), letters);
  const curved = withCurves(drawn);
  const rounded = withRounds(curved, (s) => bondOf(s, letters), jointPieces(curved), letters);
  // (a wedge broken where a bond passes in front of it, whole again before an arrow's head is looked for among the filled shapes)
  const whole = rounded.wedges.length || rounded.blobs.length ? withWedgesWhole(rounded, bondOf(rounded, letters)) : rounded;
  return { ...whole, ...(charts ? { charts } : {}) };
}

/**
 * How long a figure's bonds are drawn, as `figureBond` has it of what the figure is drawn with besides its chains of bars - their number, kept or given
 * up, does not move it - or, the figure having nothing else, of the bars kept. Where it has chains of bars kept, a line or a wedge with an end
 * meeting nothing - within `FREE_END` of the bars' bond of no other line's end nor any bar - is left out of it: an outline drawing's own bonds
 * cut short at their labels (a C=O to its O, a bond to an OMe) and its short wedges, no drawing of lines of their own. And where the bars
 * of their length are `BARS_OVER_LINES` times as many as the lines left of theirs, the bars' length: a figure drawn in outlines, its few
 * joined lines its own or a chart's or a 3D picture's beside it. Fewer, the lines' (a structure drawn in lines beside rings drawn in
 * outlines at another size).
 */
export function bondOf(shapes: Shapes, letters: readonly FigureLetter[]): number {
  const plain: Shapes = { ...shapes, strokes: shapes.strokes.filter((t) => t.chain == null), wedges: shapes.wedges.filter((t) => t.chain == null) };
  const kept = shapes.strokes.filter((t) => t.chain != null);
  if (!kept.length) return figureBond(plain, letters) || figureBond(shapes, letters);
  const tol = FREE_END * (bondLength(kept.map(len)) || figureBond(shapes, letters));
  const ends = [...shapes.strokes.map((t): [Point, Point] => [t.a, t.b]), ...shapes.wedges.map((w): [Point, Point] => [w.tip, w.base])];
  // (an end meets another line's end, the two at an angle - a double bond's second line, alongside, is no joint)
  const meets = (p: Point, [a, b]: [Point, Point]) =>
    ends.some(([c, d]) => (c !== a || d !== b) && (dist(c, p) <= tol || dist(d, p) <= tol) && Math.abs(cross(unit(a, b), unit(c, d))) >= JOINT_SINE);
  const joined: Shapes = { ...plain, strokes: plain.strokes.filter((t) => meets(t.a, [t.a, t.b]) && meets(t.b, [t.a, t.b])), wedges: plain.wedges.filter((w) => meets(w.tip, [w.tip, w.base]) && meets(w.base, [w.tip, w.base])) };
  const byLines = figureBond(joined, letters);
  const byBars = bondLength(kept.map(len));
  if (!byLines) return byBars || figureBond(shapes, letters);
  const near = (lengths: readonly number[], b: number) => lengths.filter((l) => Math.abs(l - b) <= b / 8).length;
  const lines = [...joined.strokes.map(len), ...joined.wedges.map((w) => dist(w.tip, w.base))];
  if (byBars && near(kept.map(len), byBars) >= BARS_OVER_LINES * near(lines, byLines)) return byBars;
  return byLines;
}

/** How near an end is to another line's, in the bars' bond, to meet it, and at what angle at the least (its sine: 15 degrees): `bondOf`. */
const FREE_END = 0.15;
const JOINT_SINE = 0.26;
/** How many more bars of their length than joined lines of theirs make the bars' length the figure's bond: `bondOf`. */
const BARS_OVER_LINES = 4;

/** The shortest a chain's bar is, in the drawing's bonds, to be a bond: under it, a speck or a letter's stem. */
const CHAIN_LEAST = 0.45;
/** How far across a chain is, in the drawing's bonds, at the least: two bonds at a right angle are 1.4 across, a letter's stems and a speck well under one. */
const CHAIN_ACROSS = 1.3;
/** The longest a chain's bar is, in the drawing's bonds, to be a bond: over it, a chart's line, a frame, a rule - the bonds of one drawing are of about one length. */
const CHAIN_MOST = 1.9;
/**
 * How far across a chain is, in the drawing's bonds, at the least, where one of its bars is a whole bond (`CHAIN_WHOLE`) - a chain whose end bars are
 * cut short where its labels are set: a dioxolane's O-CH2-CH2-O, its middle bar a bond and its end bars about half a bond each, is 1.2 to 1.3 across,
 * and an O's two bonds as much. Two bars a whole bond long are 1.1 across only where they open wider than 67 degrees, as two bonds do; a letter's V is
 * narrower, and its stems are not of the drawing's bond.
 */
const CHAIN_ACROSS_CUT = 1.1;
/** A bar a whole bond long, in the drawing's bonds: from `CHAIN_WHOLE[0]` to `CHAIN_WHOLE[1]`. */
const CHAIN_WHOLE = [0.85, 1.15] as const;

/**
 * A figure's shapes with each chain of bars `shapesOf` made of a filled outline (`Stroke.bar`, `chain`) either kept or not, by `bond`, the drawing's own
 * length of bond: kept - its bars bonds, the shapes the polygon was read as before left out - where the chain is `CHAIN_ACROSS` bonds across at the least
 * (`CHAIN_ACROSS_CUT` where one bar is a whole bond) and every bar between `CHAIN_LEAST` and `CHAIN_MOST` bonds long; else given up -
 * its bars left out, the polygon read as it was. No bond known, none kept.
 */
export function outlineChains(shapes: Shapes, bond: number): Shapes {
  const bars = new Map<number, Stroke[]>();
  for (const s of shapes.strokes) if (s.bar && s.chain != null) bars.set(s.chain, [...(bars.get(s.chain) ?? []), s]);
  if (!bars.size) return shapes;
  const kept = new Set<number>();
  if (bond > 0) {
    for (const [id, ss] of bars) {
      const xs = ss.flatMap((t) => [t.a.x, t.b.x]);
      const ys = ss.flatMap((t) => [t.a.y, t.b.y]);
      // (a chain is 1.3 bonds across at the least - two bonds at a right angle are 1.4 - and a letter's stems, a speck, are not: the drawing's own bond, not points)
      const across = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      // (or 1.1 across, where one of its bars is a whole bond: a chain whose end bars are cut short by its labels)
      const cut = ss.some((t) => len(t) >= CHAIN_WHOLE[0] * bond && len(t) <= CHAIN_WHOLE[1] * bond);
      const least = cut ? CHAIN_ACROSS_CUT : CHAIN_ACROSS;
      if (across >= least * bond && ss.every((t) => len(t) >= CHAIN_LEAST * bond && len(t) <= CHAIN_MOST * bond)) kept.add(id);
    }
  }
  // (a chain given up is its shapes again: its bars out; a chain kept, its bars in and the shapes it was read as out)
  const out = (x: { chain?: number; bar?: true }) => (x.chain != null && (x.bar ? !kept.has(x.chain) : kept.has(x.chain)));
  return {
    strokes: shapes.strokes.filter((s) => !out(s)),
    wedges: shapes.wedges.filter((w) => !out(w)),
    curves: shapes.curves,
    blobs: shapes.blobs.filter((b) => !out(b)),
  };
}

/**
 * Lines side by side - parallel, a fifth of a bond or so apart, alongside
 * each other for most of the shorter - are one bond, double or triple.
 * Its ends are those of the longest line where one is longer (a ring's
 * double bond, its second line inside and shorter), or of the line through
 * their middle where none is.
 */
function multiples(lines: Stroke[], bond: number, bold: (s: Stroke) => boolean = () => false): { bonds: Drawn[]; used: Set<Stroke> } {
  const used = new Set<Stroke>();
  const bonds: Drawn[] = [];
  const pair = (s: Stroke, t: Stroke) => {
    // (a bold line is the near edge of a double bond - its second line a thin one, shorter, inside it - or a single bond; a thin line as
    // long as it, a chair's back bond beside its front one, is another bond's, and a bold line is never one of three)
    const [longer, shorter] = len(s) >= len(t) ? [s, t] : [t, s];
    if (bold(shorter) || (bold(longer) && len(shorter) >= 0.85 * len(longer))) return false;
    const u = unit(s.a, s.b);
    if (Math.abs(cross(u, unit(t.a, t.b))) > Math.sin((8 * Math.PI) / 180)) return false;
    const off = Math.abs(cross(u, { x: mid(t.a, t.b).x - s.a.x, y: mid(t.a, t.b).y - s.a.y }));
    if (off < 0.06 * bond || off > 0.4 * bond) return false;
    const ta = dot(u, { x: t.a.x - s.a.x, y: t.a.y - s.a.y });
    const tb = dot(u, { x: t.b.x - s.a.x, y: t.b.y - s.a.y });
    const overlap = Math.min(len(s), Math.max(ta, tb)) - Math.max(0, Math.min(ta, tb));
    return overlap > 0.7 * Math.min(len(s), len(t));
  };
  const left = new Set(lines);
  for (const s of lines) {
    if (!left.has(s)) continue;
    const group = [s];
    left.delete(s);
    for (let i = 0; i < group.length && group.length < 3; i++) {
      for (const t of [...left]) {
        if (group.length < (group.some(bold) ? 2 : 3) && pair(group[i], t)) {
          group.push(t);
          left.delete(t);
        }
      }
    }
    if (group.length < 2) continue;
    for (const g of group) used.add(g);
    const sorted = [...group].sort((p, q) => len(q) - len(p));
    const u = unit(sorted[0].a, sorted[0].b);
    const offs = group.map((g) => cross(u, { x: mid(g.a, g.b).x - sorted[0].a.x, y: mid(g.a, g.b).y - sorted[0].a.y }));
    let ends: [Point, Point];
    if (group.length === 3) {
      // (a triple bond's ends are its middle line's)
      const middle = group[offs.indexOf([...offs].sort((p, q) => p - q)[1])];
      ends = [middle.a, middle.b];
    } else if (len(sorted[1]) < 0.85 * len(sorted[0])) {
      // (the longer line's ends, the second drawn inside it - but where the two end together at one end and the longer runs on alone
      // past the other, to nothing, while the shorter ends there by other lines' ends, it ran on past its atom: that end is the
      // shorter's, taken onto the longer)
      const [l0, l1] = sorted;
      const along = (p: Point) => dot(u, { x: p.x - l0.a.x, y: p.y - l0.a.y });
      const on = (t: number): Point => ({ x: l0.a.x + u.x * t, y: l0.a.y + u.y * t });
      const [s0, s1] = [along(l1.a), along(l1.b)].sort((p, q) => p - q);
      const [e0, e1] = [along(l0.a), along(l0.b)].sort((p, q) => p - q);
      const others = lines.filter((m) => !group.includes(m)).flatMap((m) => [m.a, m.b]);
      const byOthers = (p: Point, r: number) => others.some((q) => dist(p, q) < r * bond);
      const ranOn = (alone: Point, short: Point) => !byOthers(alone, 0.15) && byOthers(short, 0.25);
      if (Math.abs(s1 - e1) < 0.1 * bond && s0 - e0 > 0.2 * bond && ranOn(on(e0), on(s0))) ends = [on(s0), on(e1)];
      else if (Math.abs(s0 - e0) < 0.1 * bond && e1 - s1 > 0.2 * bond && ranOn(on(e1), on(s1))) ends = [on(e0), on(s1)];
      else ends = [l0.a, l0.b];
    } else {
      // (the line through their middle, along the first)
      const o = (offs[0] + offs[1]) / 2;
      const n = { x: -u.y, y: u.x };
      const s0 = group[0];
      const shift = o - cross(u, { x: s0.a.x - sorted[0].a.x, y: s0.a.y - sorted[0].a.y });
      const f = (p: Point): Point => ({ x: p.x + n.x * shift, y: p.y + n.y * shift });
      const t1 = group[1];
      const along = (p: Point) => dot(u, { x: p.x - s0.a.x, y: p.y - s0.a.y });
      const lo = Math.min(along(s0.a), along(s0.b), along(t1.a), along(t1.b));
      const hi = Math.max(along(s0.a), along(s0.b), along(t1.a), along(t1.b));
      const p0 = { x: s0.a.x + u.x * lo, y: s0.a.y + u.y * lo };
      const p1 = { x: s0.a.x + u.x * hi, y: s0.a.y + u.y * hi };
      ends = [f(p0), f(p1)];
    }
    bonds.push({ a: ends[0], b: ends[1], order: group.length as 2 | 3, ...(group.some(bold) ? { bold: true } : {}), line: group.reduce((p, q) => (q.w > p.w ? q : p)) });
  }
  return { bonds, used };
}

/**
 * Whether line `s` lies along line `t`: within 3 degrees of its direction, its middle within 0.06 of a bond of the line through `t`, and both its ends
 * within `t`'s stretch, 0.05 of a bond past either end at the most (a bold bar's hairline: the same line, never a second one).
 */
export function lyingAlong(s: Stroke, t: Stroke, bond: number): boolean {
  const u = unit(t.a, t.b);
  if (Math.abs(cross(u, unit(s.a, s.b))) > Math.sin((3 * Math.PI) / 180)) return false;
  const off = (p: Point) => Math.abs(cross(u, { x: p.x - t.a.x, y: p.y - t.a.y }));
  const at = (p: Point) => dot(u, { x: p.x - t.a.x, y: p.y - t.a.y });
  return off(mid(s.a, s.b)) < 0.06 * bond && [s.a, s.b].every((p) => at(p) > -0.05 * bond && at(p) < len(t) + 0.05 * bond);
}

/** A wavy line: a curve that goes to and fro across a line between its ends, a few times, not far. */
function wavy(c: Curve, bond: number): Drawn | null {
  if (c.closed || c.pts.length < 6) return null;
  const a = c.pts[0];
  const b = c.pts[c.pts.length - 1];
  const l = dist(a, b);
  if (l < 0.3 * bond || l > 1.4 * bond) return null;
  const u = unit(a, b);
  const offs = c.pts.map((p) => cross(u, { x: p.x - a.x, y: p.y - a.y }));
  const most = Math.max(...offs.map(Math.abs));
  if (most > 0.3 * bond || most < 0.02 * bond) return null;
  let turns = 0;
  for (let i = 1; i < offs.length; i++) if (Math.sign(offs[i]) !== Math.sign(offs[i - 1]) && Math.abs(offs[i]) > most * 0.2) turns++;
  // (drawn in many small steps, no step goes from one side to well over on the other: how often it turns back is counted, each time by
  //  a third as far as it goes at all - a bow turns once, an S twice)
  const least = (Math.max(...offs) - Math.min(...offs)) / 3;
  let [swings, way, top] = [0, 0, offs[0]];
  for (const o of offs) {
    if (way * (o - top) > 0 || (!way && Math.abs(o - top) >= least)) [way, top] = [way || Math.sign(o - top), o];
    else if (way * (top - o) >= least) [swings, way, top] = [swings + 1, -way, o];
  }
  return turns >= 2 || swings >= 3 ? { a, b, order: 1, stereo: "wavy" } : null;
}

/** A label that writes its own charge: Fe2+, NH3+, O-. */
const SAYS_CHARGE = /[+\-\u2212]\d*$/;
/** How far from the ring's middle, in its radius, the label a charge drawn in a ring is set by stands at most: it touches the ring, or nearly. */
const BY_RING = 2.5;

/** How thin a round-capped mark is at the most, in bonds, to be a hash's: its line or its dot. */
const THIN_MARK = 0.16;

/** How many times the thin lines' width a line is, at the least, to be bold: a perspective drawing's near edge is a little over twice it. */
const BOLD_TIMES = 1.8;
/** How many times the thin lines' width a line is, at the least, to be thicker than a bold bond is drawn: that is three times and a half at the most. */
const BAR_TIMES = 3.8;

/**
 * Says of each bond drawn thicker than others how much (`ReadBond.thicker`), for it may be a bar beside the structure: by the thinnest line it hangs
 * together with - a chart's bars may be more than the bonds - or, where all of those are as thick, by the thinnest of another part of two bonds or
 * more. (A rule or an arrow's thin line elsewhere on the page tells nothing of a structure drawn in thicker lines.) `lines`: what each was
 * drawn with; `all`: every line read as a bond's, where no other part has a thinner one; `wedges`: the figure's, whose colour is the bonds' where
 * no line is thinner - a frame round a molecule of wedges alone.
 */
function tellThicker(atoms: number, bonds: readonly ReadBond[], lines: ReadonlyMap<ReadBond, Stroke>, all: readonly Stroke[], wedges: readonly Wedge[], bond: number): void {
  const root = Array.from({ length: atoms }, (_, i) => i);
  const top = (i: number): number => (root[i] === i ? i : (root[i] = top(root[i])));
  for (const b of bonds) root[top(b.a)] = top(b.b);
  const parts = new Map<number, ReadBond[]>();
  for (const b of bonds) parts.set(top(b.a), [...(parts.get(top(b.a)) ?? []), b]);
  const drawn = (of: readonly ReadBond[]) => of.flatMap((b) => lines.get(b) ?? []);
  const least = (of: readonly Stroke[]) => of.reduce((m, s) => Math.min(m, s.w), Infinity);
  const others = [...parts.values()].flatMap((of) => (of.length > 1 ? drawn(of) : []));
  const elsewhere = others.some((s) => s.w > BOLD_TIMES * least(others)) ? others : all;
  for (const of of parts.values()) {
    const own = drawn(of);
    const alone = !own.some((s) => s.w > BOLD_TIMES * least(own));
    const by = alone ? elsewhere : own;
    const thinnest = least(by);
    const inks = new Set(by.filter((s) => s.w <= BOLD_TIMES * thinnest).map((s) => s.ink));
    for (const b of of) {
      const s = lines.get(b);
      // (a hashed bond's lines are as thick as they are: they tell how thick a line is here, and it is no bar)
      if (!s || b.stereo === "down") continue;
      if (s.w <= BOLD_TIMES * thinnest) {
        if (s.w > 0.12 * bond && wedges.length && !wedges.some((w) => w.ink === s.ink)) b.thicker = "far";
        continue;
      }
      const coloured = !inks.has(s.ink);
      if (s.w > BAR_TIMES * thinnest || (coloured && alone)) b.thicker = "far";
      else if (s.w > 0.12 * bond) b.thicker = coloured ? "coloured" : "bold";
    }
  }
}

const SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));
/** Whether a label is an element's symbol alone, with its H and charge (N, OH, Cl-): no group's name (Me is one). */
const isElementSymbolLike = (text: string) => {
  const m = /^([A-Z][a-z]?)(H\d*)?[+-]?$/.exec(text);
  return !!m && SYMBOLS.has(m[1]);
};

/** A compound's number as a figure writes it: digits, maybe a letter or two and primes, maybe in brackets - 1, 12b, 3', (4). */
export const COMPOUND_NUMBER = /^[([]?\d+[a-z]{0,2}['\u2032\u2033]*[)\]]?$/;

/** A word: letters on a line side by side - its subscripts and superscripts with it - as drawn. */
type Word = { letters: FigureLetter[]; box: Box; size: number; /** Said of the atom it becomes: how it was cut from its neighbour. */ cut?: string };

/** Letters joined into words: each to the one before it on its line where they nearly touch. */
export function wordsOf(letters: readonly FigureLetter[]): Word[] {
  const ls = [...letters].sort((p, q) => p.box[0] - q.box[0]);
  const words: Word[] = [];
  for (const l of ls) {
    const lh = l.box[3] - l.box[1];
    const w = words.find((w) => {
      const last = w.letters[w.letters.length - 1];
      const gap = l.box[0] - last.box[2];
      const big = Math.max(w.size, l.size);
      const overlap = Math.min(w.box[3], l.box[3]) - Math.max(w.box[1], l.box[1]);
      // (a smaller letter set high or low - a charge, a count - its, however little of it lies level with the word: a serif's capitals are lower)
      const small = l.size < 0.85 * w.size ? l.box : w.size < 0.85 * l.size ? w.box : null;
      const other = small === l.box ? w.box : l.box;
      const setOff = !!small && (small[1] < other[1] || small[3] > other[3]);
      // (two capitals as large, not on one line - two labels drawn over each other, two H's of atoms side by side - are two)
      const capital = (x: FigureLetter) => /^[A-IK-PR-Z]$/.test(x.c);
      if (!small && capital(l) && capital(last) && Math.abs(l.box[3] - last.box[3]) > 0.25 * big) return false;
      // (nor a letter as large as the word's own whose line is not theirs: its baseline a tenth of a letter off theirs, however the
      // word ends - a small count, an H set a little lower beside another)
      const base = (x: FigureLetter) => x.at?.[1] ?? x.box[3];
      const own = w.letters.filter((x) => x.size >= 0.85 * big);
      if (l.size >= 0.85 * big && own.length && Math.abs(base(l) - base(own[own.length - 1])) > 0.1 * big) return false;
      // (or as the PDF sets them, each letter's room: a 1's ink stands well inside its room, and small letters may be set apart)
      const looseGap = last.loose && l.loose ? l.loose[0] - last.loose[2] : Infinity;
      // (two letters as large set over each other, their rooms well into each other - two labels drawn on top of each other, two H's of
      // atoms side by side - are two; a smaller letter set high or low may stand in its letter's room)
      if (!small && looseGap < -0.15 * big) return false;
      const near = (gap > -0.3 * big && gap < 0.3 * big) || (looseGap > -0.3 * big && looseGap < 0.15 * big);
      return near && (overlap > 0.25 * Math.min(lh, w.box[3] - w.box[1]) || (setOff && overlap > 0));
    });
    if (w) {
      w.letters.push(l);
      w.box = [Math.min(w.box[0], l.box[0]), Math.min(w.box[1], l.box[1]), Math.max(w.box[2], l.box[2]), Math.max(w.box[3], l.box[3])];
      w.size = Math.max(w.size, l.size);
    } else {
      words.push({ letters: [l], box: [...l.box], size: l.size });
    }
  }
  return words;
}

/** What tells whether a label reads as an atom or a group (Meno's label reader): the figure reader is given it, and asks it where a small number is a count or an atom's. */
export type LabelReads = (label: string) => boolean;

/** How far a letter is raised, in the label's letter size, at the least, to be set high - a charge, a mass number, an atom's number: labelText's own constant. */
const HIGH = 0.25;

/** The digits set high, 0 to 9: a mass number inside a label as it is typed. */
export const SUPERSCRIPTS = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079";

/** What an atom says whose D was read from a 2 set high after another letter. */
export const HEAVY_OR_NUMBER = "The small 2 set high before its H is read as deuterium's mass number: it may be the number of the atom before it.";

/** What a D says whose bond is drawn its full length and stops short of it, as one to a carbon with a letter beside it is. */
export const D_PAST_BOND = "Its bond is drawn its full length and ends before it: read as deuterium, it may be a letter beside a carbon.";

/** A run of small digits beside a label that may be an atom's number: its places in `w.letters`, and whether it is set clearly high. */
type Run = { from: number; to: number; high: boolean };

/**
 * Where a small digit is an atom's number and not a count, a charge's, a mass number or a name's (the small numbers beside atoms in a drawing),
 * as the runs of digits it may be (their places in `w.letters`):
 *  - an atom's number stands at the END of its label: a run with a letter of the label after it - a count, or the mass number of the letter after
 *    it (CO2Me, NH4Cl, O13CH3) - is never one; primes after it are no letters;
 *  - one after a variable's name (VARIABLE_NAMES: R, X, Ar, Het1 ...) is part of it, wherever it is set; one with a charge's sign after it is the charge's
 *    (Ca2+); one before the label's first letter a mass number (13C);
 *  - one set clearly HIGH (raised `HIGH` of the letter size or more) is an atom's number: a count is never set high; one set about level or a little
 *    low - not more than a tenth of the letter size below - cannot be told by its place (`labelParts` decides).
 */
function runsOf(w: Word, base: number): Run[] {
  const runs: Run[] = [];
  const small = (l: FigureLetter) => l.size < 0.85 * w.size;
  const digit = (l: FigureLetter) => /^\d$/.test(l.c);
  const y = (l: FigureLetter) => l.at?.[1] ?? l.box[3];
  const high = (l: FigureLetter) => y(l) < base - HIGH * w.size;
  const level = (l: FigureLetter) => y(l) < base + 0.1 * w.size;
  let letter = false;
  for (let i = 0; i < w.letters.length; i++) {
    const l = w.letters[i];
    if (!small(l)) {
      letter = true;
      continue;
    }
    if (!letter || !digit(l) || !level(l)) continue;
    // (the unit just before the digit - the last capital with its small letters, the label's own size, a number after the one before it and primes left out - is a variable's name: R1, OR2, NR1R2, CO2R1, OAr1, R2O)
    const before = w.letters.slice(0, i).filter((x) => !small(x)).map((x) => x.c).join("").replace(/['\u2032\u2033]+$/, "");
    const name = /[A-Z][a-z]*$/.exec(before)?.[0];
    const named = !!name && VARIABLE_NAMES.has(name);
    // (the run of such digits, and what follows it)
    let j = i;
    while (j + 1 < w.letters.length && small(w.letters[j + 1]) && digit(w.letters[j + 1]) && level(w.letters[j + 1])) j++;
    const next = w.letters[j + 1];
    const charge = !!next && small(next) && /^[+\-\u2212\u2013]$/.test(next.c);
    const inside = w.letters.slice(j + 1).some((x) => /[A-Za-z]/.test(x.c));
    if (!named && !charge && !inside) runs.push({ from: i, to: j, high: w.letters.slice(i, j + 1).every(high) });
    i = j;
  }
  return runs;
}

/**
 * A word as a label is typed: a smaller letter set low a subscript's digit,
 * set high a charge - written as they are typed, NH2, N+, O- - and digits
 * set high before its first letter an isotope's mass number (13C), so that
 * Meno reads it as it reads a label typed. A count set low before any
 * letter is a letter's left out of the word (the H of an H3N, a box cut
 * across it), and is left out with it: never a mass number. A number set
 * small at the end of an atom's label - the locants beside atoms, "Me7" for a
 * Me and its number 7 - is left out (`runsOf`) where it is clearly high, and
 * where it is about level or a little low only if the label reads as nothing
 * with it and reads without it (`reads`: no reader given, none is taken for
 * a locant - a count is kept); `taken` says the label was cut so, for the
 * atom to be marked - a place cannot tell a count from an atom's number.
 * A mass number inside a label is never let run into a count (`massesOf`):
 * a 2 before an H is written D, as deuterium is typed (OD, not the
 * O2H of a hydroperoxide), any other keeps its digits set high; `heavy`
 * says a D was read from a 2 after another letter, where it may as well be
 * that atom's number.
 */
export function labelParts(w: Word, reads: LabelReads = () => true): { text: string; taken: boolean; heavy?: true } {
  const main = w.letters.filter((l) => l.size >= 0.85 * w.size);
  const base = main.length ? main.map((l) => l.at?.[1] ?? l.box[3]).sort((a, b) => a - b)[Math.floor(main.length / 2)] : 0;
  const left = new Set<number>();
  const runs = runsOf(w, base);
  const places = (r: Run) => Array.from({ length: r.to - r.from + 1 }, (_, k) => r.from + k);
  for (const r of runs) if (r.high) for (const k of places(r)) left.add(k);
  // (the others one at a time, as the label stands; one atom holds no ten hydrogens: the 7 of a CH3 numbered 7 is no part of its count, CH37)
  const stands = (t: string) => reads(t) && !/^[A-Z][a-z]?H\d{2,}$/.test(t);
  let taken = false;
  for (const r of runs) {
    if (r.high) continue;
    const without = new Set([...left, ...places(r)]);
    // (an N2 or N2+ is read by its bonds, not by its letters or its place: a diazo or diazonium group where they say so, else an N and its number - `diazoRead`, ./structure)
    if (/^N2\+?$/.test(typed(w, base, left))) continue;
    if (!stands(typed(w, base, left)) && stands(typed(w, base, without))) {
      for (const k of places(r)) left.add(k);
      taken = true;
    }
  }
  return { text: typed(w, base, left), taken, ...(massesOf(w, base, left).some((m) => m.deuterium && !m.first) ? { heavy: true as const } : {}) };
}

/** A word as a label is typed (`labelParts`). */
export function labelText(w: Word, reads: LabelReads = () => true): string {
  return labelParts(w, reads).text;
}

/** A mass number set high in a label: its digits' places in `w.letters`, whether it is a 2 before an H, and whether it comes before the label's first letter. */
type Mass = { from: number; to: number; deuterium: boolean; first: boolean };

/**
 * The mass numbers of a label, those at `left` out: a run of small digits set clearly high with a letter of the label's own size, or a bracket,
 * right after it. Not a variable's number (the 1 of an R1O), nor one with a charge's small sign after it (Ca2+).
 */
function massesOf(w: Word, base: number, left: ReadonlySet<number>): Mass[] {
  const small = (l: FigureLetter) => l.size < 0.85 * w.size;
  const digit = (k: number) => {
    const l = w.letters[k];
    return !!l && !left.has(k) && small(l) && /^\d$/.test(l.c) && (l.at?.[1] ?? l.box[3]) < base - HIGH * w.size;
  };
  const out: Mass[] = [];
  for (let i = 0; i < w.letters.length; i++) {
    if (!digit(i)) continue;
    let j = i;
    while (digit(j + 1)) j++;
    const next = w.letters[j + 1];
    const before = w.letters.slice(0, i).filter((l) => !small(l)).map((l) => l.c).join("");
    const name = /[A-Z][a-z]*$/.exec(before.replace(/['\u2032\u2033]+$/, ""))?.[0];
    if (next && !small(next) && !(name && VARIABLE_NAMES.has(name))) {
      const alone = !/[a-z]/.test(w.letters[j + 2]?.c ?? "");
      out.push({ from: i, to: j, deuterium: i === j && w.letters[i].c === "2" && next.c === "H" && alone, first: !/[A-Za-z]/.test(before) });
    }
    i = j;
  }
  return out;
}

/** A word's letters as a label is typed, those at `left` out (`labelText`). */
function typed(w: Word, base: number, left: ReadonlySet<number>): string {
  let lead = true;
  const masses = massesOf(w, base, left);
  return w.letters
    .map((l, k) => {
      if (left.has(k)) return "";
      // (a mass number: a 2 and its H are the D typed for them; one inside the label set high still, never a count)
      const mass = masses.find((m) => k >= m.from && k <= m.to + (m.deuterium ? 1 : 0));
      if (mass?.deuterium) {
        lead = false;
        return k === mass.from ? "D" : "";
      }
      if (mass && !mass.first) return SUPERSCRIPTS[Number(l.c)];
      // (a letter the PDF gives no character for - a control code - drawn flat, more than twice as wide as tall, is a minus: a
      // hyphen printed so by WebKit)
      const code = l.c.length === 1 ? l.c.charCodeAt(0) : -1;
      const flat = (code >= 0 && code < 0x20) || code === 0xfffd ? l.box[2] - l.box[0] > 2 * (l.box[3] - l.box[1]) : false;
      const c = l.c === "\u2212" || l.c === "\u2013" || flat ? "-" : l.c;
      if (l.size >= 0.85 * w.size) {
        lead = false;
        return c;
      }
      const y = l.at?.[1] ?? l.box[3];
      // (set high: a charge, or a mass number; set low, or as low: a count - one before any letter, no one's here)
      if (y < base - HIGH * w.size) return c === "+" || c === "-" ? c : `^${c}`;
      return lead && /\d/.test(c) ? "" : c;
    })
    .join("")
    .replace(/\^/g, "");
}

/** What two labels say with small digits set as close to the one as to the other. */
export const MASS_OR_NUMBER = "The small number beside it stands as close to the next label: it may be that atom's mass number.";

/**
 * Two labels set close, the second with its mass number - the 13C and the 15N of a labelled amide - share a line of small digits: those at the
 * first one's end are the second's where they stand clearly high before its first letter, nearer to it than to the letter before them, and
 * its element has an isotope of that mass. Not a count the first one reads with (CH2 beside an H). As near to both, the first with no mass
 * number of its own: left as they are, and said. Digits that stand low before a label's first letter are no part of it (`labelParts`): the
 * other's, where they stand so before its first letter - a 13CH2 right under an HO.
 */
function massesToTheirLetters(words: Word[], reads: LabelReads): void {
  const [left, right] = [(l: FigureLetter) => l.loose?.[0] ?? l.box[0], (l: FigureLetter) => l.loose?.[2] ?? l.box[2]];
  const line = (l: FigureLetter) => l.at?.[1] ?? l.box[3];
  const joined = new Set<Word>();
  // (a run of digits whose first ones stand right under the first label's last letter is two words, each a part of it: a 13C under an OH)
  const before = (l: FigureLetter) =>
    words.find((v) => {
      const m = v.letters[v.letters.length - 1];
      return !joined.has(v) && v.letters.every((d) => /^\d$/.test(d.c)) && m.size > 0.9 * l.size && m.size < 1.1 * l.size && Math.abs(line(m) - line(l)) < 0.1 * l.size && Math.abs(left(l) - right(m)) < 0.15 * l.size;
    });
  // (the label whose first letter these digits stand high before, and whether its element has an isotope of that mass)
  const next = (last: FigureLetter, i: number) =>
    words.findIndex((v, j) => {
      const l = v.letters[0];
      const raised = line(l) - line(last);
      return j !== i && /[A-Z]/.test(l.c) && l.size > last.size / 0.85 && Math.abs(left(l) - right(last)) < 0.15 * l.size && raised > HIGH * l.size && raised < 0.8 * l.size;
    });
  const isotope = (k: number, digits: readonly FigureLetter[]) =>
    isotopeMass(/^[A-Z][a-z]?/.exec(words[k].letters.map((l) => l.c).join(""))?.[0] ?? "", Number(digits.map((l) => l.c).join(""))) != null;
  const give = (i: number, rest: FigureLetter[], k: number, digits: readonly FigureLetter[]) => {
    const [w, v] = [words[i], words[k]];
    words[i] = { ...w, letters: rest, box: boxOfBoxes(rest.map((l) => l.box)), size: Math.max(...rest.map((l) => l.size)) };
    words[k] = { ...v, letters: [...digits, ...v.letters], box: boxOfBoxes([...digits, ...v.letters].map((l) => l.box)) };
  };
  words.forEach((w, i) => {
    const to = w.letters.findIndex((l) => !(/^\d$/.test(l.c) && l.size < 0.85 * w.size));
    if (to < 1 || to > 3) return;
    const digits = w.letters.slice(0, to);
    const k = next(digits[to - 1], i);
    if (k >= 0 && isotope(k, digits)) give(i, w.letters.slice(to), k, digits);
  });
  words.forEach((w, i) => {
    let from = w.letters.length;
    while (from > 0 && /^\d$/.test(w.letters[from - 1].c) && w.letters[from - 1].size < 0.85 * w.size) from--;
    const digits = w.letters.slice(from);
    if (!from || !digits.length) return;
    const more = before(digits[0]);
    if (more) digits.unshift(...more.letters);
    if (digits.length > 3) return;
    const [first, last] = [digits[0], digits[digits.length - 1]];
    const k = next(last, i);
    if (k < 0) return;
    const rest = w.letters.slice(0, from);
    const own = Math.max(...rest.map((l) => l.size));
    const low = line(first) - line(rest[rest.length - 1]) > -HIGH * own;
    // (a count the first label reads with, every digit of it: of an HO's "13" the 1 alone would be left out, and an OH3 read)
    const written = labelText(w, reads);
    const kept = !more && written.replace(/\D/g, "").length >= w.letters.filter((l) => /\d/.test(l.c)).length;
    if (!isotope(k, digits) || (low && kept && reads(written))) return;
    const [toNext, toLast] = [Math.abs(left(words[k].letters[0]) - right(last)), Math.abs(left(first) - right(rest[rest.length - 1]))];
    const nearer = toLast - toNext;
    // (as near to both: the second one's where the first has a mass number of its own before its letter, the 13C of a 13C beside a 15N)
    const symbol = rest.map((l) => /[A-Z]/.test(l.c)).lastIndexOf(true);
    const massed = symbol > 0 && /\d/.test(rest[symbol - 1].c) && line(rest[symbol]) - line(rest[symbol - 1]) > HIGH * own;
    if (nearer < (massed ? -0.03 : 0.03) * own) {
      if (nearer > -0.03 * own) words[i] = { ...w, cut: MASS_OR_NUMBER };
      return;
    }
    give(i, rest, k, digits);
    if (more) joined.add(more);
  });
  if (joined.size) words.splice(0, words.length, ...words.filter((w) => !joined.has(w)));
}

function boxOfBoxes(bs: readonly Box[]): Box {
  return bs.reduce((p, b) => [Math.min(p[0], b[0]), Math.min(p[1], b[1]), Math.max(p[2], b[2]), Math.max(p[3], b[3])]);
}

/** How much of its box a round dot fills at the least. */
const DISC = 0.65;

/** How little less like a letter's shape its next reading is, at most, for the two not to be told apart. */
const TIE = 0.03;
/** The letters no taller than an x. */
const LOW = /[acemnorsuvwxz]/;
/**
 * Letters drawn far less often than others of their shapes: a deuterium than an O; an osmium than a sulfonyl's S by its O, a cobalt than a carbonyl's O;
 * a carbon with an iodine than a chlorine; a lead than a phenyl, a moscovium than a methyl, a phosphorus with a fluorine than a propyl; a potassium than an R. (`^`: at the
 * label's beginning - a sO there is an Os turned round, after a T it is a tosylate's.)
 */
const RARER = [["D", "O"], ["Os", "OS"], ["^sO", "^SO"], ["Co", "CO"], ["oC", "OC"], ["CI", "Cl"], ["Pb", "Ph"], ["Mc", "Me"], ["PF", "Pr"], ["K", "R"]] as const;
/** Whether a word's letter by its place, taken as `c`, is one of those, and taken as `than` the commoner one: by the letters beside it, its counts aside. */
const rarer = (w: Word, i: number, c: string, than: string) => {
  const letters = w.letters.filter((l, j) => j === i || !/\d/.test(l.c));
  const at = letters.indexOf(w.letters[i]);
  return RARER.some(([rare, common]) => {
    const k = [...rare].findIndex((q, j) => q !== common[j]);
    return rare[k] === c && common[k] === than && [...rare].every((q, j) => j === k || (letters[at - k + j]?.c ?? "^") === q);
  });
};

/** The letters set high before or after a propyl or a butyl say which: normal, iso, secondary, tertiary. */
const WHICH = ["n", "i", "s", "t"];
/**
 * A word whose o, drawn as a shape, stands high beside a Pr or a Bu, with that o read as the next likeliest of the letters that say which
 * propyl or butyl it is: a raised n is as round as an o where it is small, and a Pr with an o after it would be a proline. An o on the line stays:
 * that is the proline. The word itself, where there is none.
 */
function whichTold(w: Word): Word {
  const at = w.letters.findIndex((l, i) => {
    if (l.c !== "o" || !("alts" in l)) return false;
    const pair = [w.letters.slice(i - 2 < 0 ? i : i - 2, i), w.letters.slice(i + 1, i + 3)].find((p) => /^(?:Pr|Bu)$/.test(p.map((q) => q.c).join("")));
    return !!pair && pair[0].box[3] - l.box[3] > RAISED * (pair[0].box[3] - pair[0].box[1]) && (l as ShapeLetter).alts.some((c) => WHICH.includes(c));
  });
  if (at < 0) return w;
  const l = w.letters[at] as ShapeLetter;
  const c = l.alts.find((x) => WHICH.includes(x))!;
  const told: ShapeLetter = { ...l, c, alts: ["o", ...l.alts.filter((x) => x !== c)], apart: 0, sure: 0 };
  return { ...w, letters: w.letters.map((q, i) => (i === at ? told : q)) };
}
/** How far over the line a letter set high stands, of the capital beside it. */
const RAISED = 0.2;

/**
 * A word as an atom's label: as it is written, and - its letters drawn as
 * shapes - what else it might read as, one or two letters read as the
 * next likeliest; unsure where one of them matched its letter weakly.
 */
function labelOf(given: Word, reads: LabelReads = () => true): Pick<ReadAtom, "label" | "alts" | "near" | "shaped" | "unsure"> {
  const w = whichTold(given);
  const { text: label, taken, heavy } = labelParts(w, reads);
  const said = [...(w.cut ? [w.cut] : []), ...(heavy ? [HEAVY_OR_NUMBER] : [])];
  // (a level number cut from the end of the label: its place cannot tell a count from an atom's number, so the atom says so)
  const cut = [...said, ...(taken ? [`A small number by it was taken as the atom's number, not a count: read as "${label}".`] : [])];
  const shaped = w.letters.filter((l): l is ShapeLetter => "sure" in l);
  if (!shaped.length) return { label, ...(cut.length ? { unsure: cut } : {}) };
  const as = (swap: Map<number, string>) => labelText({ ...w, letters: w.letters.map((l, k) => (swap.has(k) ? { ...l, c: swap.get(k)! } : l)) }, reads);
  // (the letter told least surely from its next reading first - a bar, an I as much as an l - then in order)
  const open = w.letters
    .map((l, i) => ({ i, alts: "alts" in l ? (l as ShapeLetter).alts : [], apart: "apart" in l ? ((l as ShapeLetter).apart ?? 1) : 1 }))
    .filter((o) => o.alts.length)
    .sort((x, y) => x.apart - y.apart || x.i - y.i);
  const alts: string[] = [];
  for (const o of open) for (const c of o.alts) alts.push(as(new Map([[o.i, c]])));
  for (let a = 0; a < open.length; a++) for (let b = a + 1; b < open.length; b++) alts.push(as(new Map([[open[a].i, open[a].alts[0]], [open[b].i, open[b].alts[0]]])));
  const others = [...new Set(alts)].filter((x) => x !== label).slice(0, 12);
  // (a letter told from its next reading by next to nothing: the label may as well be written with that - never a capital as a low letter, which its
  //  height tells, nor a count as a letter; and one that has a commoner reading at all, `rarer`)
  const tied = open.flatMap((o) => {
    const l = w.letters[o.i].c;
    const like = o.alts.filter((c) => !rarer(w, o.i, c, l) && (rarer(w, o.i, l, c) || (o.apart < TIE && c.toUpperCase() === o.alts[0].toUpperCase() && !(/[A-Z]/.test(l) && LOW.test(c)) && !/\d/.test(l))));
    return like.map((c) => as(new Map([[o.i, c]])));
  });
  const near = [...new Set(tied)].filter((x) => x !== label);
  // (one that has a commoner reading is unsure whatever that reads as - but a D: a CD3's is no CO3)
  const rare = open.some((o) => w.letters[o.i].c !== "D" && o.alts.some((c) => rarer(w, o.i, w.letters[o.i].c, c)));
  const weak = rare || shaped.some((l) => !sureEnough(l));
  const unsure = [...cut, ...(weak ? [`Its letters are drawn as shapes: read as "${label}".`] : [])];
  return { label, shaped: true, ...(others.length ? { alts: others } : {}), ...(near.length ? { near } : {}), ...(unsure.length ? { unsure } : {}) };
}

/** What an atom says of a sign by its label told weakly from its shape. */
const SIGN_SHAPED = (sign: string) => `The mark by it is drawn as a shape: read as "${sign}".`;

/** The middle of a box. */
const centre = (b: Box): Point => ({ x: (b[0] + b[2]) / 2, y: (b[1] + b[3]) / 2 });

/**
 * Whether a bond's end, going on the way it points (`out`), comes into a
 * word's box - a label's - soon: within a third of a bond, the box taken
 * a little wider, as a bond is cut short of its label.
 */
function reaches(p: Point, out: Point, b: Box, bond: number, within = 0.35): boolean {
  const pad = 0.08 * bond;
  const [x0, y0, x1, y1] = [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad];
  if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) return true;
  // (where the ray from p meets the box: slab by slab)
  let t0 = 0;
  let t1 = within * bond;
  for (const [o, d, lo, hi] of [
    [p.x, out.x, x0, x1],
    [p.y, out.y, y0, y1],
  ]) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return false;
      continue;
    }
    let [ta, tb] = [(lo - o) / d, (hi - o) / d];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta);
    t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

/** How far a point is from a box: none inside it. */
function fromBox(p: Point, b: Box): number {
  const dx = Math.max(b[0] - p.x, 0, p.x - b[2]);
  const dy = Math.max(b[1] - p.y, 0, p.y - b[3]);
  return Math.hypot(dx, dy);
}

/** The short strokes and bits no hash or bond took. */
function bitsLeft(short: readonly Stroke[], inHashes: ReadonlySet<Stroke>, lines: readonly Stroke[]): Stroke[] {
  const taken = new Set(lines);
  return short.filter((s) => !inHashes.has(s) && !taken.has(s));
}

/**
 * Whether a word goes on as a line of text past it, rightward or leftward:
 * another word on its baseline beyond it, a space and a comma off at most,
 * that reads as no label - the line of a caption, "3aa, R = H, 73%", whose
 * sign between two of its words is no bond, as it is where the line goes on
 * past both (a row of labels, HO-P-O-P, is a chain).
 */
function lineGoesOn(w: Word, words: readonly Word[], right: boolean, reads: (label: string) => boolean): boolean {
  return words.some((v) => {
    if (v === w || Math.abs(v.box[3] - w.box[3]) > 0.3 * w.size || reads(labelText(v, reads))) return false;
    const gap = right ? v.box[0] - w.box[2] : w.box[0] - v.box[2];
    return gap > -0.1 * w.size && gap < 1.2 * w.size;
  });
}

/**
 * Bonds between two labels drawn so close that little of them is left - a
 * sulfonyl's S=O: a bit between two words, each on its other side, is a
 * bond between them; two bits side by side, a double one.
 */
function dashes(bits: readonly Stroke[], words: readonly Word[], bond: number, reads: (label: string) => boolean): Drawn[] {
  const found = new Map<string, { a: Point; b: Point; n: number }>();
  for (const s of bits) {
    const c = mid(s.a, s.b);
    const near = words
      .map((w, k) => ({ k, d: fromBox(c, w.box), c: centre(w.box) }))
      .filter((w) => w.d < 0.3 * bond)
      .sort((p, q) => p.d - q.d);
    let pair: [typeof near[0], typeof near[0]] | null = null;
    for (let i = 0; i < near.length && !pair; i++)
      for (let j = i + 1; j < near.length && !pair; j++) if (dot(unit(c, near[i].c), unit(c, near[j].c)) < -0.5) pair = [near[i], near[j]];
    if (!pair) continue;
    // (a mark by a word that reads as no label - the colon of a yield's "8: 40%", a dot between two lines of words - is the text's: both
    // ends of a bond drawn so short are labels)
    if (pair.some((w) => !reads(labelText(words[w.k], reads)))) continue;
    // (nor a mark down at the words' foot between two side by side - a comma, "Cs2CO3, acetone": a bond between labels is drawn at their middle)
    const [p0, p1] = [words[pair[0].k], words[pair[1].k]];
    const middle = (p0.box[1] + p0.box[3] + p1.box[1] + p1.box[3]) / 4;
    if (Math.abs(unit(pair[0].c, pair[1].c).x) >= 0.9 && c.y - middle > LOW_MARK * Math.max(p0.size, p1.size)) continue;
    // (a sign between two words of a line of text is none: lineGoesOn)
    const [l, r] = pair[0].c.x < pair[1].c.x ? pair : [pair[1], pair[0]];
    if (Math.abs(unit(l.c, r.c).x) >= 0.9 && lineGoesOn(words[l.k], words, false, reads) && lineGoesOn(words[r.k], words, true, reads)) continue;
    const [p, q] = pair[0].k < pair[1].k ? pair : [pair[1], pair[0]];
    const key = `${p.k}:${q.k}`;
    const u = unit(p.c, q.c);
    const h = Math.max(len(s), s.w) / 2;
    const had = found.get(key);
    if (had) had.n++;
    else found.set(key, { a: { x: c.x - u.x * h, y: c.y - u.y * h }, b: { x: c.x + u.x * h, y: c.y + u.y * h }, n: 1 });
  }
  return [...found.values()].map((f) => ({ a: f.a, b: f.b, order: Math.min(3, f.n) as 1 | 2 | 3 }));
}

/** How wide the figure's lines are drawn: the middle one's width. */
function widthOf(strokes: readonly Stroke[]): number {
  const ws = strokes.map((s) => s.w).sort((a, b) => a - b);
  return ws.length ? ws[Math.floor(ws.length / 2)] : 0;
}

/**
 * Wedges drawn with thick lines: a wedge's narrow end is a line's width across, and where that is near half as wide as its wide end its shape
 * alone does not tell it from a bar (./drawn). Here the figure's lines do: a filled shape of four to six corners, none turning inward, one
 * edge a line's width long and across it, the rest widening away from that to near twice as wide or more (one that widens less is a thick
 * line already, ./drawn).
 */
function withBluntWedges(shapes: Shapes, bond: number): Shapes {
  const width = widthOf(shapes.strokes);
  const found = new Map<Blob, Wedge>();
  for (const b of shapes.blobs) {
    if (b.curved || b.parts.length !== 1) continue;
    const pts = b.pts.filter((p, i) => dist(p, b.pts[(i + 1) % b.pts.length]) > 1e-3);
    if (pts.length < 4 || pts.length > 6) continue;
    const turns = pts.map((p, i) => cross(unit(p, pts[(i + 1) % pts.length]), unit(pts[(i + 1) % pts.length], pts[(i + 2) % pts.length])));
    if (turns.some((t) => t > 0.02) && turns.some((t) => t < -0.02)) continue;
    let best: Wedge | null = null;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      if (Math.abs(dist(p, q) - width) > 0.35 * width) return;
      const tip = mid(p, q);
      const far = pts.reduce((r, t) => (dist(t, tip) > dist(r, tip) ? t : r));
      // (its way: from its narrow end's middle to the middle of the two outermost corners of its other end)
      const along = unit(tip, far);
      const off = (t: Point) => cross(along, { x: t.x - tip.x, y: t.y - tip.y });
      const wideEnd = pts.filter((t) => dist(t, tip) > 0.6 * dist(far, tip));
      const [lo, hi] = [wideEnd.reduce((r, t) => (off(t) < off(r) ? t : r)), wideEnd.reduce((r, t) => (off(t) > off(r) ? t : r))];
      const base = mid(lo, hi);
      const l = dist(tip, base);
      const u = unit(tip, base);
      const wide = Math.abs(cross(u, { x: hi.x - lo.x, y: hi.y - lo.y }));
      if (l < 0.3 * bond || l > 1.6 * bond || Math.abs(dot(unit(p, q), u)) > 0.35 || wide < 1.5 * width || l < 1.2 * wide) return;
      if (!best || l > dist(best.tip, best.base)) best = { tip, base, w: wide, outline: b.pts, ...(b.ink ? { ink: b.ink } : {}) };
    });
    if (best) found.set(b, best);
  }
  return found.size ? { ...shapes, blobs: shapes.blobs.filter((b) => !found.has(b)), wedges: [...shapes.wedges, ...found.values()] } : shapes;
}

/** A line cut back at a label ends within this of a letter of it, in the letter's size (`figureBond`). */
const CUT_WITHIN = 0.5;
/** A bond is drawn from corner to corner at most this many times as long as one cut back at its labels. */
const CUT_MOST = 2.2;

/** How long the filled piece that rounds off a joint is at most, in the widths of the lines it joins, however narrow their corner. */
const JOINT_PIECE = 2;
/** ... and in its own width, being about as wide as the lines - unless it is but a sliver, shorter than `SLIVER` of them, as at a corner nearly straight. */
const PIECE_SHAPE = 2;
const SLIVER = 0.6;
/** At how many joints of a drawing such pieces lie at the least: at one alone they are no majority among its bonds, and may be wedges at a frame's corner. */
const JOINTS_WITH_PIECES = 2;
/** ... and at how many a drawing's pieces are its joints' though they are slimmer than that: so many wedges with a bent line at each are not drawn. */
const JOINTS_WITH_SLIM = 5;

/**
 * The filled pieces that round off a figure's joints, which are no wedges: a ring drawn alone has more of them than bonds. Each lies where two lines
 * end and is short beside their width and its own, and a drawing has them at joint after joint. A wedge with a thick line's end beside it - a bar, a
 * band, a frame's corner, a bent bar - is a wedge.
 */
function jointPieces(shapes: Shapes): Set<Wedge> {
  const found = shapes.wedges.flatMap((wedge) => {
    const long = dist(wedge.tip, wedge.base);
    const ends = shapes.strokes.flatMap((line) => {
      const p = [line.a, line.b].find((q) => Math.min(dist(q, wedge.tip), dist(q, wedge.base)) <= line.w);
      return p && long <= JOINT_PIECE * line.w ? [{ wedge, p, width: line.w, slim: long > PIECE_SHAPE * wedge.w && long > SLIVER * line.w }] : [];
    });
    return ends.length > 1 ? [ends[0]] : [];
  });
  const joints = (pieces: typeof found) => {
    const apart: typeof found = [];
    for (const f of pieces) if (!apart.some((j) => dist(j.p, f.p) <= f.width)) apart.push(f);
    return apart.length;
  };
  const own = joints(found) >= JOINTS_WITH_SLIM ? found : found.filter((f) => !f.slim);
  return new Set(joints(own) < JOINTS_WITH_PIECES ? [] : own.map((f) => f.wedge));
}

/**
 * How long a figure's bonds are drawn, from the shapes its paths make and
 * its letters: the length most of its lines that meet another share (a
 * bond's line meets another's end, as a hash's strokes and a ring's inner
 * lines do not), longer than its letters are tall and no more than six
 * times as long as its labels' letters would have a bond.
 */
export function figureBond(shapes: Shapes, letters: readonly FigureLetter[]): number {
  // (another's end: a line's in a path of several meets the next's, though they share the point)
  const tips = [...shapes.strokes.flatMap((s) => [{ p: s.a, of: s as object }, { p: s.b, of: s as object }]), ...shapes.wedges.flatMap((w) => [{ p: w.tip, of: w as object }, { p: w.base, of: w as object }])];
  const meets = (s: Stroke) => {
    const r = 0.12 * len(s);
    return [s.a, s.b].some((p) => tips.some((q) => q.of !== s && dist(p, q.p) < r));
  };
  const joined = shapes.strokes.filter(meets);
  // (of those, the ones meeting another other than square: a frame's sides and a graph's axes meet square)
  const angled = joined.filter((s) => {
    const r = 0.12 * len(s);
    return [s.a, s.b].some((p) => shapes.strokes.some((t) => t !== s && [t.a, t.b].some((q) => dist(p, q) < r && !square(s, p, t, q))));
  });
  const sizes = letters.map((l) => l.size).sort((a, b) => a - b);
  const least = sizes.length ? 0.6 * sizes[Math.floor(sizes.length / 2)] : 0;
  // (and no longer than six bonds as long as its labels are set would have them: a page's rules, a graph's frame, are none. The
  // labels: capitals by a line's end - a caption's letters, set larger or smaller, at none - or, there being none, every letter)
  const ends = [...shapes.strokes.flatMap((s) => [s.a, s.b]), ...shapes.wedges.flatMap((w) => [w.tip, w.base])];
  const byEnd = letters.filter((l) => /[A-Z]/.test(l.c) && ends.some((p) => fromBox(p, l.box) < l.size));
  const labelSizes = (byEnd.length ? byEnd : letters).map((l) => l.size).sort((a, b) => a - b);
  const most = labelSizes.length ? 6 * BOND_PER_SIZE * labelSizes[Math.floor(labelSizes.length / 2)] : Infinity;
  // (lines meeting, every one of them square - a frame, a graph's axes - and no wedge: no structure is drawn, no bond; a cyclobutane
  // drawn alone, a square, is so too - but not one with a double bond at a corner, whose two lines may end wider of it than a line that meets it)
  const allSquare = joined.length > 0 && !angled.length && !shapes.wedges.length;
  if (allSquare && !doubleAtCorner(shapes.strokes, joined)) return 0;
  const pieces = jointPieces(shapes);
  const lengths = [...(joined.length ? joined : shapes.strokes).map(len), ...shapes.wedges.filter((w) => !pieces.has(w)).map((w) => dist(w.tip, w.base))].filter((l) => l <= most);
  let found = bondLength(lengths, least);
  // (where every line of the length found meets the others only square - a frame's sides, round a graph or a part of the figure - it is
  // none: the length of the rest)
  const squareOnly = (s: Stroke) => {
    const r = 0.12 * len(s);
    const met = [s.a, s.b].flatMap((p) => shapes.strokes.flatMap((t) => (t === s ? [] : [t.a, t.b].filter((q) => dist(p, q) < r).map((q) => ({ p, t, q })))));
    return met.length > 0 && met.every(({ p, t, q }) => square(s, p, t, q));
  };
  const ofFound = joined.filter((s) => Math.abs(len(s) - found) <= found / 8);
  if (!allSquare && found && ofFound.length && ofFound.every(squareOnly)) found = bondLength(lengths.filter((l) => Math.abs(l - found) > found / 8), least);
  // (most of the lines of the length found cut back at a label - a peptide's, a polyol's - are drawn shorter than their bonds: the bonds are as
  // long as those drawn from corner to corner, two of them or more, no more than a label at both ends would cut away. Drawn as those are, that is:
  // a bar of a chart or a frame's side, thicker or of another colour, is none)
  const written = letters.filter((l) => /[A-Za-z]/.test(l.c));
  const cutAt = (p: Point, own: object) => written.some((l) => fromBox(p, l.box) < CUT_WITHIN * l.size) && !tips.some((q) => q.of !== own && dist(p, q.p) < 0.12 * found);
  const cuts = new Map<Stroke, boolean>();
  const cut = (s: Stroke) => {
    const had = cuts.get(s) ?? (cutAt(s.a, s) || cutAt(s.b, s));
    cuts.set(s, had);
    return had;
  };
  if (found && ofFound.filter(cut).length * 2 > ofFound.length) {
    const alike = (s: Stroke) => ofFound.some((t) => s.w <= 1.5 * t.w && s.ink === t.ink);
    const corners = [...joined.filter((s) => !cut(s) && alike(s)).map(len), ...shapes.wedges.filter((w) => !cutAt(w.tip, w) && !cutAt(w.base, w)).map((w) => dist(w.tip, w.base))];
    const whole = bondLength(corners.filter((l) => l > found && l <= Math.min(most, CUT_MOST * found)));
    if (corners.filter((l) => Math.abs(l - whole) <= whole / 8).length >= 2) found = Math.max(found, whole);
  }
  if (found && (joined.length || shapes.wedges.length)) return found;
  // (every line drawn short of a label at either end - a metal's bonds, Pt to N and Cl, or a small molecule's with every atom written: no line meets
  // another, and each is measured on to the middles of the letters it is cut short of)
  const by = (p: Point) => {
    const near = letters.filter((l) => /[A-Za-z]/.test(l.c) && fromBox(p, l.box) < 0.5 * l.size);
    return near.length ? Math.min(...near.map((l) => dist(p, centre(l.box)))) : 0;
  };
  // (a number alone by a line's end is no label - a chart's, by its tick: what the lines measure holds)
  if (found && wordsOf(letters).some((w) => !w.letters.some((l) => /[A-Za-z]/.test(l.c)) && ends.some((p) => fromBox(p, w.box) < w.size))) return found;
  const toLetters = bondLength(
    shapes.strokes.map((s) => len(s) + by(s.a) + by(s.b)).filter((l) => l <= most),
    least,
  );
  return Math.max(found, toLetters);
}

/**
 * Whether a double bond leaves a corner of `joined`, lines that meet square: two lines alike, side by side no further apart than a double bond's
 * (`multiples`), the middle between their ends no further from the corner than they are apart - each ends on a line of the corner's, the further
 * along it the wider the bond is drawn - and square to neither. A frame's ticks and a table's rules are square to it.
 */
function doubleAtCorner(strokes: readonly Stroke[], joined: readonly Stroke[]): boolean {
  const corners = joined.flatMap((s) => [s.a, s.b].filter((p) => joined.some((t) => t !== s && [t.a, t.b].some((q) => dist(p, q) < 0.12 * len(s)))).map((p) => ({ p, s })));
  return strokes.some((s, i) =>
    strokes.slice(i + 1).some((t) => {
      if (Math.abs(len(s) - len(t)) > 0.05 * len(s) || Math.abs(cross(unit(s.a, s.b), unit(t.a, t.b))) > JOINT_SINE / 2) return false;
      return ([[s.a, s.b], [s.b, s.a]] as const).some(([p, far]) => {
        const q = dist(p, t.a) < dist(p, t.b) ? t.a : t.b;
        const gap = dist(p, q);
        const by = corners.filter((c) => dist(c.p, mid(p, q)) <= gap);
        return gap > 0.06 * len(s) && gap <= 0.4 * len(s) && by.length > 1 && by.every((c) => c.s !== s && c.s !== t && !square(s, p, c.s, c.p)) && dist(far, mid(p, q)) > gap;
      });
    }),
  );
}

/**
 * A table's lines (`readFigure`): level and upright lines bounding cells -
 * two level lines, each over the other's stretch, and two upright between
 * them reaching from one to the other - where two cells or more share a
 * side, as a table's rows and columns do; and short level or upright
 * lines set within such a cell, its dashes - and its cells, whose words
 * are the table's. Cells are looked for between a level line and the next
 * below it, so that a table of many rows is read in time.
 */
function tableLines(strokes: readonly Stroke[], bond: number): { lines: Set<Stroke>; cells: Box[] } {
  const out = new Set<Stroke>();
  const none = { lines: out, cells: [] };
  const tol = 0.12 * bond;
  const level = (s: Stroke) => len(s) > 0.3 * bond && Math.abs(s.a.y - s.b.y) <= 0.03 * len(s);
  const upright = (s: Stroke) => len(s) > 0.3 * bond && Math.abs(s.a.x - s.b.x) <= 0.03 * len(s);
  const hs = strokes.filter(level).map((s) => ({ s, y: (s.a.y + s.b.y) / 2, x0: Math.min(s.a.x, s.b.x), x1: Math.max(s.a.x, s.b.x) }));
  const vs = strokes.filter(upright).map((s) => ({ s, x: (s.a.x + s.b.x) / 2, y0: Math.min(s.a.y, s.b.y), y1: Math.max(s.a.y, s.b.y) }));
  if (hs.length < 2 || vs.length < 3) return none;
  hs.sort((p, q) => p.y - q.y);
  vs.sort((p, q) => p.x - q.x);
  type Cell = { box: [number, number, number, number]; sides: Stroke[] };
  const cells: Cell[] = [];
  for (let i = 0; i < hs.length; i++) {
    const top = hs[i];
    // (the next level lines below it over the same stretch, depth by depth - a dash in a cell is passed over, its row's line below
    // making the cell - until a cell is made, or four bonds down)
    let made = false;
    for (let j = i + 1; j < hs.length && !made; ) {
      if (hs[j].y - top.y <= tol) {
        j++;
        continue;
      }
      if (hs[j].y - top.y > 4 * bond) break;
      const depth = hs[j].y;
      const below: typeof hs = [];
      for (; j < hs.length && hs[j].y - depth <= tol; j++) if (Math.min(top.x1, hs[j].x1) - Math.max(top.x0, hs[j].x0) > tol) below.push(hs[j]);
      for (const bot of below) {
        const [x0, x1] = [Math.max(top.x0, bot.x0) - tol, Math.min(top.x1, bot.x1) + tol];
        const sides = vs.filter((v) => v.x >= x0 && v.x <= x1 && v.y0 <= top.y + tol && v.y1 >= bot.y - tol);
        for (let k = 0; k + 1 < sides.length; k++) {
          if (sides[k + 1].x - sides[k].x <= tol) continue;
          cells.push({ box: [sides[k].x, top.y, sides[k + 1].x, bot.y], sides: [top.s, bot.s, sides[k].s, sides[k + 1].s] });
          made = true;
        }
      }
    }
  }
  // (cells sharing a side: a table's)
  const count = new Map<Stroke, number>();
  for (const c of cells) for (const s of c.sides) count.set(s, (count.get(s) ?? 0) + 1);
  const ofTable = cells.filter((c) => c.sides.some((s) => (count.get(s) ?? 0) > 1));
  if (ofTable.length < 2) return none;
  for (const c of ofTable) for (const s of c.sides) out.add(s);
  // (and a short line, level or upright, within one of its cells, alone - no other line ending at either of its ends, as a bond's
  // do: a dash in it)
  const ends = strokes.flatMap((t) => [t.a, t.b].map((p) => ({ p, t })));
  const alone = (s: Stroke) => [s.a, s.b].every((p) => !ends.some((e) => e.t !== s && dist(e.p, p) < tol));
  for (const s of strokes) {
    if (out.has(s) || len(s) > 0.8 * bond || !(Math.abs(s.a.y - s.b.y) <= 0.03 * len(s) || Math.abs(s.a.x - s.b.x) <= 0.03 * len(s)) || !alone(s)) continue;
    const m = mid(s.a, s.b);
    if (ofTable.some((c) => m.x > c.box[0] && m.x < c.box[2] && m.y > c.box[1] && m.y < c.box[3])) out.add(s);
  }
  return { lines: out, cells: ofTable.map((c) => c.box) };
}

/** Whether two lines meet square at their ends `p` (of `s`) and `q` (of `t`): between 75 and 105 degrees, as a frame's sides and a graph's axes do. */
function square(s: Stroke, p: Point, t: Stroke, q: Point): boolean {
  const u = unit(p, dist(s.a, p) < dist(s.b, p) ? s.b : s.a);
  const v = unit(q, dist(t.a, q) < dist(t.b, q) ? t.b : t.a);
  const angle = (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI;
  return angle >= 75 && angle <= 105;
}

/** How far apart two boxes lie: nothing where they meet. */
function boxGap(a: Box, b: Box): number {
  return Math.hypot(Math.max(0, a[0] - b[2], b[0] - a[2]), Math.max(0, a[1] - b[3], b[1] - a[3]));
}

/** How near two bonds' ends lie, in bonds, at the most, to meet each other even where both point into one label. */
const TOGETHER = 0.1;

/** How many bonds an element in a label takes, its hydrogens and charge aside: an NH2's N one, an OH's O one. */
const BONDS_LEFT: Record<string, number> = { N: 3, O: 2, S: 2, P: 3, B: 3, Si: 4, Se: 2 };

/** How long a sign of a line of text is drawn at most - a hyphen, one line of an = - in its letters' size: an = is about half as wide as they are tall. */
const SIGN_LONG = 0.6;
/** How far a variable's = stands from the words either side at most, in their letters' size: a space. */
const SIGN_GAP = 0.6;
/** How far a hyphen stands from the word it is set by at most, in its letters' size: it all but touches it. */
const HYPHEN_GAP = 0.3;
/** How far under the middle of two words side by side a mark between them lies at the least, in their size, to be at their foot: a comma's, a full stop's. */
const LOW_MARK = 0.25;
/** How far a line taken for a letter stands from the letter beside it at most, in its size: a letter's room. */
const LETTER_GAP = 0.6;
/** How tall a capital is, in its letters' size, at the least and the most: a line that tall on a line of text may be one. */
const CAPITAL: readonly [number, number] = [0.55, 0.85];

/** How far a line alone may be from the figure's bond, as a part of it, and still be a bond: a fifth. */
const ALONE_WITHIN = 0.2;

/** What is said of a double line alone about a bond long, kept as ethylene. */
export const LONE_DOUBLE = "A double line alone: read as ethylene.";

/**
 * A figure's atoms and bonds without what stands alone and is no structure:
 * a point with no label and no bond, and one line - single or multiple, two
 * ends with no label - not about a bond long (within `ALONE_WITHIN`): a
 * chart's level, a dagger's or a numeral's strokes, a letter drawn as lines.
 * A double line a bond long alone stays, said: a scheme draws an ethylene
 * so, beside a "+". A single or a triple line a bond long alone is left out
 * too, and counted (`lone`, `triples`): in a figure it is a dash, a minus,
 * a rule, a letter, or a sign of equivalence or a separator; an ethane or
 * an ethyne is all but never drawn so. Lines end to end in one straight
 * line alone, bare and single, are left out too (`straightRuns`): a table's
 * rule drawn in pieces, no chain. What lies within one of the
 * figure's `pictures` stays: a mark drawn over a picture, said as one
 * (lib/figure/scheme `marksOver`).
 */
export function withoutStrays(atoms: readonly ReadAtom[], bonds: readonly ReadBond[], bond: number, pictures: readonly Box[] = []): { atoms: ReadAtom[]; bonds: ReadBond[]; lone: number; triples: number } {
  const overPicture = (a: ReadAtom) => pictures.some((b) => a.x >= b[0] && a.x <= b[2] && a.y >= b[1] && a.y <= b[3]);
  const bare = (a: ReadAtom) => !a.label && !a.el && !a.marked && !a.dots && !a.repeat && !overPicture(a);
  const count = atoms.map(() => 0);
  for (const b of bonds) {
    count[b.a]++;
    count[b.b]++;
  }
  const out = new Set<number>();
  atoms.forEach((a, i) => {
    if (bare(a) && !count[i]) out.add(i);
  });
  for (const run of straightRuns(atoms, bonds, bond, bare)) for (const i of run) out.add(i);
  let lone = 0;
  let triples = 0;
  const said = new Map<ReadBond, string>();
  for (const b of bonds) {
    const [p, q] = [atoms[b.a], atoms[b.b]];
    if (count[b.a] !== 1 || count[b.b] !== 1 || !bare(p) || !bare(q)) continue;
    const long = Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - bond) <= ALONE_WITHIN * bond;
    if (long && b.order === 2) said.set(b, LONE_DOUBLE);
    else {
      out.add(b.a).add(b.b);
      if (long && b.order === 3) triples++;
      else if (long) lone++;
    }
  }
  const told = (b: ReadBond): ReadBond => {
    const s = said.get(b);
    return s && !b.unsure?.includes(s) ? { ...b, unsure: [...(b.unsure ?? []), s] } : b;
  };
  if (!out.size) return { atoms: [...atoms], bonds: bonds.map(told), lone, triples };
  const to = new Map<number, number>();
  const kept: ReadAtom[] = [];
  atoms.forEach((a, i) => {
    if (out.has(i)) return;
    to.set(i, kept.length);
    kept.push(a);
  });
  return { atoms: kept, bonds: bonds.filter((b) => !out.has(b.a)).map((b) => ({ ...told(b), a: to.get(b.a)!, b: to.get(b.b)! })), lone, triples };
}

/** How far off the line through its ends an atom of a straight run lies at most, in bonds: a zigzag's bends lie half a bond off it. */
const STRAIGHT_OFF = 0.1;

/**
 * The runs of lines that stand alone and are no chain (`withoutStrays`), each
 * by its atoms: two or more single lines end to end in one straight line,
 * nothing else joined to them, no label, wedge, hash or second line on any -
 * a table's rule drawn cell by cell, or a rule broken where a column starts.
 * A chain of carbons is drawn bent at each atom; only a triple bond or a
 * cumulated double bond is drawn straight, and those have their second
 * lines, so an alkyne drawn straight is no such run.
 */
function straightRuns(atoms: readonly ReadAtom[], bonds: readonly ReadBond[], bond: number, bare: (a: ReadAtom) => boolean): number[][] {
  const at = atoms.map((): ReadBond[] => []);
  for (const b of bonds) {
    at[b.a].push(b);
    at[b.b].push(b);
  }
  const seen = new Set<number>();
  const runs: number[][] = [];
  atoms.forEach((_, start) => {
    if (seen.has(start) || !at[start].length) return;
    const part = [start];
    seen.add(start);
    for (let k = 0; k < part.length; k++)
      for (const b of at[part[k]]) {
        const n = b.a === part[k] ? b.b : b.a;
        if (!seen.has(n)) {
          seen.add(n);
          part.push(n);
        }
      }
    const own = bonds.filter((b) => part.includes(b.a));
    // (a path, not a ring nor a branch: two ends of one bond each, the rest of two)
    if (own.length < 2 || own.length !== part.length - 1 || part.some((i) => at[i].length > 2)) return;
    if (!part.every((i) => bare(atoms[i])) || !own.every((b) => b.order === 1 && !b.stereo && !b.aromatic && !b.repeat)) return;
    const [p, q] = part.filter((i) => at[i].length === 1).map((i) => atoms[i]);
    const span = Math.hypot(q.x - p.x, q.y - p.y);
    const off = (a: ReadAtom) => Math.abs((q.x - p.x) * (a.y - p.y) - (q.y - p.y) * (a.x - p.x)) / span;
    if (span > 0 && part.every((i) => off(atoms[i]) <= STRAIGHT_OFF * bond)) runs.push(part);
  });
  return runs;
}

/** Whether a line is set level: a hyphen, an ='s lines. */
const level = (s: Stroke) => Math.abs(s.a.y - s.b.y) <= 0.15 * len(s);

/** Whether a word is a variable's name - R, R', R1, Ar (VARIABLE_NAMES) - its letters as large as its own, its primes and number smaller. */
function variableName(w: Word): boolean {
  const own = w.letters.filter((l) => l.size >= 0.85 * w.size);
  const rest = w.letters.filter((l) => l.size < 0.85 * w.size);
  return VARIABLE_NAMES.has(own.map((l) => l.c).join("")) && rest.every((l) => /^[\d'\u2032\u2033]$/.test(l.c) || l.box[3] < own[0].box[3] - 0.4 * w.size);
}

/** How large a radical's dot is drawn at most, in bonds (at least half as wide again as a line); one larger, up to `LARGE_DOT`, is read as one and says so. */
const DOT = 0.16;
const LARGE_DOT = 0.32;
/** How large a circle drawn on an atom is at most, in bonds from its middle, to stand for something there; a larger one is drawn round the atom, to point at it. */
const SMALL_ROUND = 0.35;
/** How far a charge's sign stands from the unlabelled atom it is written by at most, in bonds; a scheme's "+" stands further from a structure. */
const SIGN_REACH = 0.65;
/** What an atom with no label says with a sign by it, drawn in no ring. */
export const SIGN_BY = "A plus or a minus stands by it: read as its charge.";
/** What a labelled atom says with a minus by it that is read as no atom's charge. */
export const SIGN_LEFT = "A minus stands by it: not read as a charge.";
/** The unlabelled atom a sign at `at` is written by, the nearest within reach, or -1: none where a labelled one is nearer, or it lies on one. */
export function signedCorner(at: Point, atoms: readonly ReadAtom[], bond: number): number {
  let best = -1;
  atoms.forEach((a, i) => {
    if (dist(a, at) < SIGN_REACH * bond && (best < 0 || dist(a, at) < dist(atoms[best], at))) best = i;
  });
  return best >= 0 && !atoms[best].box && !atoms[best].label && !atoms.some((a) => a.box && fromBox(at, a.box) < dist(atoms[best], at)) ? best : -1;
}
/** How many short lines in a ring are no chance: a circle's dashes. */
const DASHES = 6;
/** What an atom says with a "+" close by it that may join its structure to what stands across it. */
export const SIGN_BETWEEN = "A plus stands close by it: read as the reaction's plus sign, not as a charge.";
/** How far past a "+", in bonds, something it may join a structure to stands. */
const JOINED_BY = 4;
/** Whether a "+" by an atom has something across it, on its line, that it may join the atom's structure to: an atom of another one, or a word (`boxes`). */
export function joinsAcross(at: Point, by: number, atoms: readonly ReadAtom[], bonds: readonly ReadBond[], boxes: readonly Box[], bond: number): boolean {
  const way = Math.sign(at.x - atoms[by].x);
  const across = (p: Point) => (p.x - at.x) * way > 0 && Math.abs(p.x - at.x) < JOINED_BY * bond && Math.abs(p.y - at.y) < bond;
  const own = new Set([by]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const b of bonds) if (own.has(b.a) !== own.has(b.b)) grown = !!own.add(b.a).add(b.b);
  }
  return atoms.some((a, i) => !own.has(i) && across(a)) || boxes.some((b) => across(centre(b)) && !atoms.some((a, i) => own.has(i) && a.box === b));
}
/** What an atom says with a short line by it that is no part of it. */
export const MINUS_BY = "A short line stands by it that is not read: a minus, or a part of something else.";
/** What an atom says with a dot by it larger than a radical's is drawn. */
export const DOT_LARGE = "A large dot is drawn by it: read as an unpaired electron.";
/** What an atom says with a circle or a dot on it, or at its bond's end, that is not read. */
export const ROUND_UNREAD = "A circle or a dot is drawn at it that is not read: what it stands for is left out.";
/** What a ring's bonds say with something round drawn in it that is not its aromatic circle. */
export const MARK_IN_RING = "A circle or a mark drawn in the ring is not read: the ring may be aromatic, or bonded there.";
/** A group whose place on a ring is left open, as its letter is set over the ring: R, R1, R', Ar, X. */
const GROUP_LETTER = /^(R|Ar|X)[\d'\u2032\u00b9\u00b2\u00b3]{0,2}$/;
/** Said of a ring such a letter stands in. */
export const GROUP_IN_RING = "A group's letter stands in the ring and is not read: which atom it is bonded to is not drawn.";

/** How far an ion is set from the structure at most - or from the ion before it, in a row of them - in bonds, the gap between them. */
export const ION_BY = 2.5;
/** How far a charge in a ring is drawn from the letters it is set by at most, in bonds. */
const CHARGE_BY = 0.3;
/** How short of the bond its labels' letters say the drawing's lines may measure, at the most, for a label's reach to be taken from the letters. */
const CUT_SHORT = 0.7;
const BOND_PER_SIZE = 1.4;

/**
 * A repeat unit drawn in brackets with its count - (CH2)6 drawn out, a
 * polymer's [ ]n (docs/PDF.md, *A repeat unit in brackets*): a pair of
 * brackets, each a line or a curve across a bond, the count - digits, or
 * one small letter - at the lower end of one. Its brackets are read as no
 * bonds and its count as no word. Found where a line or a curve half a
 * bond to two and a half long crosses a line of the figure square enough,
 * away from both their ends - or a wedge's, a hash's (`hashed`) or a wavy
 * bond's, from end to end, as its bond lies - with a count by its lower end; its partner,
 * where there is one, the nearest other such line or curve that crosses
 * one, with no count (`pairs`). What the figure makes of each pair, as it
 * reads its bonds (`repeatsRead`): a whole count's unit read that many
 * times, where the brackets cut it off as one; else - a letter's, a
 * polymer's n, or a shape no unit is cut off by - the unit drawn once, the
 * atoms of each bond a bracket crosses marked, saying why.
 */
export type RepeatBrackets = { strokes: Set<Stroke>; curves: Set<Curve>; counts: Set<number>; pairs: { count: string; brackets: { ends: [Point, Point]; crosses: Stroke[] }[] }[] };

/** What the atoms of a bond a polymer's bracket crosses are marked with: its count a letter (`repeatsRead`). */
export const REPEAT_UNREAD = (count: string) => `A repeat unit in brackets, counted ${count}, is not read: it is drawn here once.`;

/** What the atoms of a bond a bracket crosses are marked with, where its whole count's unit cannot be read so many times: why (`repeatsRead`). */
export const REPEAT_REFUSED = (count: string, why: string) => `A repeat unit in brackets, counted ${count}, is not read: ${why}. It is drawn here once.`;

/**
 * Where two segments cross, as how far along each they meet - none where they do not, or meet at or near an end of either;
 * `piece`: `s` a piece of a curve, taken anywhere along it from its start to short of its end - a curve's pieces end where
 * the next begins, so that a crossing where two meet is its own.
 */
function crossing(s: { a: Point; b: Point }, t: { a: Point; b: Point }, piece = false): { u: number; v: number } | null {
  const r = { x: s.b.x - s.a.x, y: s.b.y - s.a.y };
  const q = { x: t.b.x - t.a.x, y: t.b.y - t.a.y };
  const d = cross(r, q);
  if (Math.abs(d) < 1e-9) return null;
  const w = { x: t.a.x - s.a.x, y: t.a.y - s.a.y };
  const u = cross(w, q) / d;
  const v = cross(w, r) / d;
  const along = piece ? u >= 0 && u < 1 : u > 0.1 && u < 0.9;
  return along && v > 0.1 && v < 0.9 ? { u, v } : null;
}

export function repeatBrackets(shapes: Shapes, words: readonly Word[], bond: number, hashed: readonly Drawn[] = []): RepeatBrackets {
  const out: RepeatBrackets = { strokes: new Set(), curves: new Set(), counts: new Set(), pairs: [] };
  // (a wedge, hashes or a wavy line, as the line its bond lies along: a bracket across one is one - no line of it a bond, its
  //  count no word - for the unit to be refused as it is read (`repeatsRead`); a hash's strokes run along a bracket, crossing none)
  const stereoLines = [
    ...shapes.wedges.map((w) => ({ a: w.tip, b: w.base })),
    ...hashed.map((h) => ({ a: h.a, b: h.b })),
    ...shapes.curves.flatMap((c) => {
      const d = wavy(c, bond);
      return d ? [{ a: d.a, b: d.b }] : [];
    }),
  ].map((l): Stroke => ({ ...l, w: 0 }));
  const bondLines = [...shapes.strokes.filter((t) => len(t) >= 0.3 * bond), ...stereoLines];
  // (a bracket: a line, or a curve's chord, of half a bond to two and a half, across a bond line at more than 45 degrees)
  type Bracket = { ends: [Point, Point]; stroke?: Stroke; curve?: Curve; crosses: Stroke[] };
  const across = (seg: { a: Point; b: Point }, not?: Stroke, piece = false) =>
    bondLines.filter((t) => t !== not && crossing(seg, t, piece) && Math.abs(cross(unit(seg.a, seg.b), unit(t.a, t.b))) > Math.SQRT1_2);
  // (its ends free: at no other line's end but its own ticks', and into no label - a bond's meet others', or a label)
  const counts = (w: Word) => /^(\d{1,3}|[a-z])$/.test(w.letters.map((l) => l.c).join(""));
  const free = (p: Point, not?: Stroke) =>
    !shapes.strokes.some((t) => t !== not && len(t) >= 0.45 * bond && Math.min(dist(p, t.a), dist(p, t.b)) < 0.1 * bond) &&
    !shapes.wedges.some((w) => Math.min(dist(p, w.tip), dist(p, w.base)) < 0.1 * bond) &&
    !words.some((w) => !counts(w) && fromBox(p, w.box) < 0.15 * bond);
  const brackets: Bracket[] = [];
  for (const s of shapes.strokes) {
    if (len(s) < 0.5 * bond || len(s) > 2.5 * bond || !free(s.a, s) || !free(s.b, s)) continue;
    const crosses = across(s, s);
    if (crosses.length) brackets.push({ ends: [s.a, s.b], stroke: s, crosses });
  }
  for (const c of shapes.curves) {
    if (c.closed || c.pts.length < 2) continue;
    const ends: [Point, Point] = [c.pts[0], c.pts[c.pts.length - 1]];
    const chord = dist(ends[0], ends[1]);
    if (chord < 0.5 * bond || chord > 2.5 * bond || !free(ends[0]) || !free(ends[1])) continue;
    const crosses = [...new Set(c.pts.slice(1).flatMap((p, i) => across({ a: c.pts[i], b: p }, undefined, true)))];
    if (crosses.length) brackets.push({ ends, curve: c, crosses });
  }
  // (a line that crosses brackets alone is none: a double bond's second line, across a bracket over it - each bracket's
  //  crossings its bonds, not another bracket)
  const ofBrackets = new Set<Stroke>(brackets.flatMap((b) => (b.stroke ? [b.stroke] : [])));
  const real = brackets.filter((b) => b.crosses.some((t) => !ofBrackets.has(t)));
  const realLines = new Set<Stroke>(real.flatMap((b) => (b.stroke ? [b.stroke] : [])));
  brackets.splice(0, brackets.length, ...real.map((b) => ({ ...b, crosses: b.crosses.filter((t) => !realLines.has(t)) })));
  // (its count: digits, or one small letter, set by its lower end - the page's y running down - the nearest, where two
  //  brackets' counts are set close)
  const lowOf = (b: Bracket) => (b.ends[0].y > b.ends[1].y ? b.ends[0] : b.ends[1]);
  const countAt = (b: Bracket) => {
    const low = lowOf(b);
    let best = -1;
    words.forEach((w, k) => {
      if (counts(w) && fromBox(low, w.box) < 0.6 * bond && centre(w.box).y > low.y - 0.25 * bond && (best < 0 || fromBox(low, w.box) < fromBox(low, words[best].box))) best = k;
    });
    return best;
  };
  const take = (b: Bracket) => {
    if (b.stroke) out.strokes.add(b.stroke);
    if (b.curve) out.curves.add(b.curve);
    // (a square bracket's ticks: the short lines from its ends)
    for (const t of shapes.strokes) if (len(t) < 0.45 * bond && b.ends.some((e) => Math.min(dist(e, t.a), dist(e, t.b)) < 0.1 * bond)) out.strokes.add(t);
  };
  const near = brackets.flatMap((b) => {
    const k = countAt(b);
    return k >= 0 ? [{ b, k, d: fromBox(lowOf(b), words[k].box) }] : [];
  });
  // (a count is the bracket's whose foot it is nearest: another that has it in reach is uncounted - its partner, where it is one)
  const counted = near.filter((c) => !near.some((o) => o.k === c.k && o.d < c.d));
  const mid = (b: Bracket) => ({ x: (b.ends[0].x + b.ends[1].x) / 2, y: (b.ends[0].y + b.ends[1].y) / 2 });
  for (const { b, k } of counted) {
    if (out.counts.has(k)) continue;
    const count = words[k].letters.map((l) => l.c).join("");
    out.counts.add(k);
    // (its partner: the nearest other line or curve across a bond, uncounted)
    const partner = brackets
      .filter((o) => o !== b && !counted.some((c) => c.b === o) && !(o.stroke && out.strokes.has(o.stroke)) && !(o.curve && out.curves.has(o.curve)))
      .sort((x, y) => dist(mid(x), mid(b)) - dist(mid(y), mid(b)))[0];
    for (const one of partner ? [b, partner] : [b]) take(one);
    out.pairs.push({ count, brackets: (partner ? [b, partner] : [b]).map((one) => ({ ends: one.ends, crosses: one.crosses })) });
  }
  return out;
}

/**
 * Each pair of a repeat unit's brackets (`repeatBrackets`) as the figure's
 * atoms and bonds read it: where its count is a whole number and its two
 * brackets cut a unit off - each crossing one bond of the figure (a line
 * of the figure, a wedge or hashes no bracket's), the two bonds other
 * bonds, of one order, and what lies between them
 * joined to the rest by those two bonds alone - the unit's atoms and the
 * two bonds marked, to be read that many times (`ReadAtom.repeat`,
 * `ReadBond.repeat`; lib/figure/structure); else the atoms of each bond a
 * bracket crosses marked, saying why it is drawn once: a letter's, a
 * polymer's n (`REPEAT_UNREAD`), or the rule its shape breaks
 * (`REPEAT_REFUSED`) - among them a unit within another, or holding one,
 * and two units whose brackets cross one bond.
 */
export function repeatsRead(pairs: RepeatBrackets["pairs"], atoms: ReadAtom[], bonds: ReadBond[], bond: number, near: (a: ReadAtom, p: Point) => number): void {
  const atomAt = (p: Point) => {
    let best = -1;
    for (let i = 0; i < atoms.length; i++) if (near(atoms[i], p) < 0.3 * bond && (best < 0 || near(atoms[i], p) < near(atoms[best], p))) best = i;
    return best;
  };
  const say = (lines: readonly Stroke[], said: string) => {
    for (const line of lines)
      for (const end of [line.a, line.b]) {
        const i = atomAt(end);
        if (i >= 0 && !atoms[i].unsure?.includes(said)) atoms[i] = { ...atoms[i], unsure: [...(atoms[i].unsure ?? []), said] };
      }
  };
  // (each pair's unit, where it reads as one - marked only once none is found to hold, lie in, or share a crossed bond with another)
  const found: { group: number; n: number; count: string; lines: Stroke[]; unit: number[]; cross: [number, number] }[] = [];
  pairs.forEach(({ count, brackets }, group) => {
    const lines = brackets.flatMap((b) => b.crosses);
    if (!/^\d+$/.test(count)) return say(lines, REPEAT_UNREAD(count));
    const n = Number.parseInt(count, 10);
    const refuse = (why: string) => say(lines, REPEAT_REFUSED(count, why));
    if (n < 1) return refuse("a count of 0 is no unit");
    if (brackets.length < 2) return refuse("it has one bracket, and no other is found across a bond to close the unit");
    // (the bonds each crosses: the one between the atoms at each line's ends - a double bond's two lines one bond)
    const bondOf = (line: Stroke) => {
      const [i, j] = [atomAt(line.a), atomAt(line.b)];
      return i < 0 || j < 0 ? -1 : bonds.findIndex((b) => (b.a === i && b.b === j) || (b.a === j && b.b === i));
    };
    const crossing = brackets.map((b) => [...new Set(b.crosses.map(bondOf))]);
    if (crossing.some((c) => c.includes(-1))) return refuse("a bracket crosses a line that is no bond");
    if (crossing.some((c) => c.length !== 1)) return refuse("each of its two brackets must cross one bond, and one crosses more");
    const [k1, k2] = crossing.map((c) => c[0]);
    if (k1 === k2) return refuse("its two brackets cross the same bond");
    // (a wedge's, a hash's or a wavy bond's: which way each copy's would face is not drawn)
    if (bonds[k1].stereo || bonds[k2].stereo) return refuse("a bracket crosses a wedged, hashed or wavy bond");
    if (bonds[k1].order !== bonds[k2].order || bonds[k1].aromatic || bonds[k2].aromatic) return refuse("the two bonds its brackets cross are not of one order");
    // (what lies between them: the atoms joined to an end of each by other bonds, and to neither other end)
    const up = atoms.map((_, i) => i);
    const top = (i: number): number => (up[i] === i ? i : (up[i] = top(up[i])));
    bonds.forEach((b, k) => {
      if (k !== k1 && k !== k2) up[top(b.a)] = top(b.b);
    });
    const [e1, e2] = [k1, k2].map((k) => [bonds[k].a, bonds[k].b]);
    // (each way the two bonds' ends can pair, the unit's on one side of both brackets: the other bracket's)
    const side = (b: (typeof brackets)[number], p: Point) => Math.sign(cross(unit(b.ends[0], b.ends[1]), { x: p.x - b.ends[0].x, y: p.y - b.ends[0].y }));
    const mid = (b: (typeof brackets)[number]) => ({ x: (b.ends[0].x + b.ends[1].x) / 2, y: (b.ends[0].y + b.ends[1].y) / 2 });
    const between = (ids: number[]) => {
      const c = { x: ids.reduce((t, i) => t + atoms[i].x, 0) / ids.length, y: ids.reduce((t, i) => t + atoms[i].y, 0) / ids.length };
      return side(brackets[0], c) === side(brackets[0], mid(brackets[1])) && side(brackets[1], c) === side(brackets[1], mid(brackets[0]));
    };
    const units = e1.flatMap((h) =>
      e2.flatMap((t) => {
        const [outH, outT] = [e1.find((x) => x !== h)!, e2.find((x) => x !== t)!];
        if (top(h) !== top(t) || top(outH) === top(h) || top(outT) === top(h)) return [];
        const ids = atoms.flatMap((_, i) => (top(i) === top(h) ? [i] : []));
        return between(ids) ? [ids] : [];
      }),
    );
    if (units.length !== 1) return refuse("what lies between its brackets is not cut off from the rest by the two bonds they cross");
    if (n === 1) return;
    found.push({ group, n, count, lines, unit: units[0], cross: [k1, k2] });
  });
  // (brackets within brackets, or two units side by side across one bond: neither read - a copy of the one would not carry the
  //  other's marks, and one bond cannot join two runs of copies)
  for (const f of found) {
    const others = found.filter((o) => o !== f);
    if (others.some((o) => o.unit.some((i) => f.unit.includes(i)))) {
      say(f.lines, REPEAT_REFUSED(f.count, "it lies within another repeat unit in brackets, or holds one"));
      continue;
    }
    if (others.some((o) => o.cross.some((k) => f.cross.includes(k)))) {
      say(f.lines, REPEAT_REFUSED(f.count, "a bond its brackets cross is crossed by another repeat unit's brackets too"));
      continue;
    }
    for (const i of f.unit) atoms[i] = { ...atoms[i], repeat: { group: f.group, n: f.n } };
    for (const k of f.cross) bonds[k] = { ...bonds[k], repeat: { group: f.group } };
  }
}

/** The words cut in two by `readFigure`, and the pieces' boxes: to see, once the atoms and bonds are read, that each piece is an atom with a bond of its own. */
const CUTS = new WeakMap<FigureRead, { key: string; boxes: [Box, Box] }[]>();
/** The letters each ion read as an atom alone was written with, by its label's box: for one that is a word after all (./scheme `conditionsOf`). */
const ION_LETTERS = new WeakMap<Box, readonly FigureLetter[]>();
/** The letters an atom was written with, where it is an ion standing alone; else none. */
export const ionLetters = (a: ReadAtom): readonly FigureLetter[] => (a.box && ION_LETTERS.get(a.box)) ?? [];

/**
 * A figure read: the shapes its paths make (or `given`: those a scheme's
 * arrows and signs were taken out of) read as bonds, their ends where they
 * meet as atoms, the words beside their ends as those atoms' labels, and a
 * word near the rest but at no bond's end - an ion - as an atom alone.
 * `traced`: a picture traced from its pixels, whose reading says what
 * stands alone rather than have it left out (`withoutStrays`).
 */
export function readFigure(drawn: FigureDrawn, reads: (label: string) => boolean = () => true, known: readonly GlyphShape[] = [], given?: Shapes, traced = false): FigureRead {
  // (a chain of bars the polygon of one filled outline made - ./drawn `barsOfOutline` - is the drawing's bonds, or not: told by the drawing's own bond;
  // shapes given - a scheme's - have been told already)
  // (a cut is kept only where each of its pieces is an atom with a bond of its own in what is read: else the word is not cut, and is read again whole)
  const shapes = given ?? sizedOutlines(shapesOf(drawn), drawn.letters);
  const first = readOnce(drawn, reads, known, shapes, traced, new Set());
  const undone = (CUTS.get(first) ?? []).filter(({ boxes }) =>
    boxes.some((b) => {
      const i = first.atoms.findIndex((a) => a.box === b);
      return i < 0 || !first.bonds.some((x) => x.a === i || x.b === i);
    }),
  );
  return undone.length ? readOnce(drawn, reads, known, shapes, traced, new Set(undone.map((u) => u.key))) : first;
}

function readOnce(given: FigureDrawn, reads: (label: string) => boolean, known: readonly GlyphShape[], all: Shapes, traced: boolean, uncut: ReadonlySet<string>): FigureRead {
  const cuts: { key: string; boxes: [Box, Box] }[] = [];
  const bond = bondOf(all, given.letters);
  const empty: FigureRead = { atoms: [], bonds: [], bond, left: { letters: [...given.letters] } };
  if (!bond) return empty;
  // (a charge drawn in a ring by an atom - its ring and the strokes or the letter in it - is that atom's, and nothing else: lib/figure/charges)
  const signs = circledSigns(all, given.letters, bond);
  // (measured by the letters where the bonds are drawn shorter than those are set for: cut short at their labels, all of them)
  const set = given.letters.map((l) => l.size).sort((a, b) => a - b);
  const inRings = [...chargeMarks(all, bond && Math.max(bond, BOND_PER_SIZE * (set[Math.floor(set.length / 2)] ?? 0))), ...signs.marks];
  const drawn = signs.letters.size ? { ...given, letters: given.letters.filter((l) => !signs.letters.has(l)) } : given;
  const unmarked = withoutMarks(all, inRings);
  // (a dative bond's arrow - its line, its head, its tail's dot - is read as one bond at the end, not as bonds and a wedge)
  const datives = dativeArrows(unmarked, bond);
  const shapes = withBluntWedges(withoutArrows(unmarked, datives), bond);

  // short strokes may be hashes; long ones bonds, side by side multiple -
  // and a short one between two labels a bond too, trimmed at both
  // (small filled shapes - a hash's first strokes drawn filled - as strokes too)
  const blobOf = new Map<Stroke, object>();
  const bits = shapes.blobs
    // (a round-capped mark - a hash's lines drawn as filled stadiums, or its dot - too: thin, no letter's shape)
    .filter((b) => Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) < 0.3 * bond && (!b.curved || narrowestBox(b.pts).short < THIN_MARK * bond))
    .map((b): Stroke => {
      const n = narrowestBox(b.pts);
      const s = { a: { x: n.mid.x - (n.u.x * n.long) / 2, y: n.mid.y - (n.u.y * n.long) / 2 }, b: { x: n.mid.x + (n.u.x * n.long) / 2, y: n.mid.y + (n.u.y * n.long) / 2 }, w: n.short };
      blobOf.set(s, b);
      return s;
    });
  // (a twenty-fifth of a bond at the least - or a line's width and a half: a long bond's hash, its lines set close - or shorter than it is
  // wide: a dot drawn as a line's round ends)
  const short = [...shapes.strokes.filter((s) => len(s) < 0.45 * bond && (len(s) > Math.min(0.04 * bond, 1.5 * s.w) || len(s) < s.w)), ...bits];
  // (a line's piece, broken where another passes in front of it - a double bond's by a bridge - is no hash's line)
  const brokenPiece = new Set(short.filter((s) => shapes.strokes.some((t) => t !== s && brokenAcross(s, t, shapes.strokes, bond))));
  // (whether a line is cut at its end `p` right by its atom, another line's end on its way, round a bond in front of it: `carryUnder` takes it on)
  const tipsOf = shapes.strokes.flatMap((t) => [t.a, t.b].map((p) => ({ p, of: t })));
  // (a line that runs on the same way past the gap is the bond's other piece, and its end no atom: `joinedAcross`)
  const cutBy = (s: Stroke, p: Point, from: Point) =>
    tipsOf.some(
      (t) =>
        t.of !== s &&
        onUnder(p, unit(from, p), t.p, bond) &&
        Math.abs(cross(unit(t.of.a, t.of.b), unit(from, p))) > Math.sin((15 * Math.PI) / 180) &&
        shapes.strokes.some((o) => o !== s && o !== t.of && len(o) > 0.3 * bond && passesUnder(o, p, t.p, bond)),
    );
  // (what may pass in front of a hash: a line longer than a hash's, a wedge)
  const passing = [...shapes.strokes.filter((s) => len(s) >= 0.45 * bond), ...shapes.wedges.map((w) => ({ a: w.tip, b: w.base }))];
  const { hashes: hashed, used: inHashes, groups: hashGroups } = hashesApart(hashesOf(short.filter((s) => !brokenPiece.has(s)), bond, new Set(bits), passing, (s) => cutBy(s, s.a, s.b) || cutBy(s, s.b, s.a)), bond, new Set(bits));
  // letters drawn as shapes, where the figure has none written there: read from their shapes
  const inLetters = new Set<object>();
  const fromShapes = known.length
    ? shapeLetters(shapes, bond, known, new Set([...inHashes].map((s) => blobOf.get(s) ?? s))).filter(
        (l) => !drawn.letters.some((t) => Math.min(t.box[2], l.box[2]) > Math.max(t.box[0], l.box[0]) && Math.min(t.box[3], l.box[3]) > Math.max(t.box[1], l.box[1])),
      )
    : [];
  for (const l of fromShapes) for (const f of l.from) inLetters.add(f);
  // (a sign in its ring with a letter of its label on either side is a letter of that label; the others are their atoms')
  const inLabels = signsWithin(inRings, [...drawn.letters, ...fromShapes]);
  const marks = inRings.filter((m) => !inLabels.has(m));
  const written = wordsOf([...drawn.letters, ...fromShapes, ...inLabels.values()]);
  // (a repeat unit in brackets with its count: its brackets no bonds, its count no word - what is read of it, below)
  const repeats = repeatBrackets(shapes, written, bond, hashed);
  const words = written.filter((_, k) => !repeats.counts.has(k));
  // (two labels set close - a group's name by an atom's, Me by an O - are two only where the bonds say so, and one word where they do not: cut at a capital
  // where both pieces read, one a group's name and the other an atom's label, and two different bond ends come to the word - each counted for the piece it is
  // nearer, one for each, so that each piece is an atom with a bond of its own; an ether or an ester has its one bond at the O: OMe, OAc, OPMB. The cut is
  // said on both atoms where neither the size - a part at nine tenths of the other's or less - nor the line - a part set off the other's by a twelfth of its
  // size or more - shows it too)
  // (the ends of bonds as drawn: a hashed bond's marks are no bonds - the hash is one, with one end at each of its ends - and the two lines of a double bond, side by side and
  // running the one way, are one bond's end)
  const bondEnds: { p: Point; out: Point }[] = [...shapes.strokes.filter((t) => !inHashes.has(t)).flatMap((t) => [{ p: t.a, out: unit(t.b, t.a) }, { p: t.b, out: unit(t.a, t.b) }]), ...shapes.wedges.flatMap((w) => [{ p: w.tip, out: unit(w.base, w.tip) }, { p: w.base, out: unit(w.tip, w.base) }]), ...hashed.flatMap((h) => [{ p: h.a, out: unit(h.b, h.a) }, { p: h.b, out: unit(h.a, h.b) }])];
  // (only a free end - one at which no other bond ends, the lines of one double bond not being two bonds meeting - is a label's bond: a corner, where two bonds meet at an angle, is a carbon)
  const freeEnds = bondEnds.filter((e, k) => !bondEnds.some((o, m) => m !== k && Math.hypot(o.p.x - e.p.x, o.p.y - e.p.y) < 0.2 * bond && Math.abs(o.out.x * e.out.y - o.out.y * e.out.x) > 0.25));
  const pieceOf = (ls: FigureLetter[]): Word => ({ letters: ls, box: boxOfBoxes(ls.map((l) => l.box)), size: Math.max(...ls.map((l) => l.size)) });
  const baseline = (w: Word) => {
    const ys = w.letters.filter((l) => l.size >= 0.85 * w.size).map((l) => l.at?.[1] ?? l.box[3]).sort((a, b) => a - b);
    return ys.length ? ys[ys.length >> 1] : 0;
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const key = w.box.join(",");
    if (w.letters.length < 3 || uncut.has(key)) continue;
    for (let j = 1; j < w.letters.length; j++) {
      if (!/[A-Z]/.test(w.letters[j].c)) continue;
      const [p, q] = [pieceOf(w.letters.slice(0, j)), pieceOf(w.letters.slice(j))];
      const [tp, tq] = [labelText(p, reads), labelText(q, reads)];
      // (a group's name and an atom's label, each read on its own: neither hydrogens alone, some of them D or none - the D2 of a CD2 - a charge, nor a number)
      const group = (t: string) => abbreviationStructure(t) != null;
      const hydrogens = (t: string) => /^(?:[HD]\d*)+$/.test(t);
      if (!reads(tp) || !reads(tq) || hydrogens(tp) || hydrogens(tq) || group(tp) === group(tq)) continue;
      // (each bond end that comes to the word is counted for the one piece it is nearer, and the cut needs one end for each: a single end reaching both is
      // no cut - OPMB, OAc, OMe on their one bond - and a piece left with no bond of its own would be no atom)
      const mine = freeEnds.filter((e) => reaches(e.p, e.out, p.box, bond) || reaches(e.p, e.out, q.box, bond));
      const forP = mine.filter((e) => fromBox(e.p, p.box) <= fromBox(e.p, q.box));
      const byBonds = forP.length > 0 && mine.length - forP.length > 0;
      if (!byBonds) continue;
      const bySize = Math.min(p.size, q.size) <= 0.9 * Math.max(p.size, q.size);
      const byLine = Math.abs(baseline(p) - baseline(q)) >= (1 / 12) * Math.max(p.size, q.size);
      const said = byBonds && !bySize && !byLine ? `Two labels, "${tp}" and "${tq}", set close: cut where the bonds come to both, nothing else says so.` : undefined;
      const [cp, cq] = [{ ...p, ...(said ? { cut: said } : {}) }, { ...q, ...(said ? { cut: said } : {}) }];
      words.splice(i, 1, cp, cq);
      cuts.push({ key, boxes: [cp.box, cq.box] });
      break;
    }
  }
  // (two labels set touching, the first ending in its charge - Cl- HN+ - are two: a word that reads as nothing is cut after a
  // charge written before a capital, where both pieces read. Not where the first ends in an onium's + and the next is a carbon with its H
  // before it: one label read outward from a bond on its right, H3N+H2C, CH2NH3+)
  const sign = (l: FigureLetter) => /^[+-]$/.test(labelText({ letters: [l], box: l.box, size: l.size }, reads));
  const wordFrom = (ls: FigureLetter[]): Word => ({ letters: ls, box: boxOfBoxes(ls.map((l) => l.box)), size: Math.max(...ls.map((l) => l.size)) });
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (reads(labelText(w, reads))) continue;
    const k = w.letters.findIndex((l, j) => j > 0 && j < w.letters.length - 1 && sign(l) && /[A-Z]/.test(w.letters[j + 1].c));
    if (k < 0) continue;
    if (/\d(?:N|P|S|As)\+H\d?C(?![a-z])/.test(labelText(w, reads))) continue;
    const [p, q] = [wordFrom(w.letters.slice(0, k + 1)), wordFrom(w.letters.slice(k + 1))];
    if (reads(labelText(p, reads)) && reads(labelText(q, reads))) words.splice(i, 1, p, q);
  }
  massesToTheirLetters(words, reads);
  // (an H set right over or under an element's letter - an NH with its H stacked, as Meno sets one between two bonds - is
  // that label's: one word, NH, a bond to either part its atom's)
  for (let i = words.length - 1; i >= 0; i--) {
    const h = words[i];
    if (!/^H\d?$/.test(labelText(h, reads))) continue;
    const hc = centre(h.box);
    const k = words.findIndex((w, j) => {
      // (its mass number before it, or none: 15N)
      if (j === i || !/^\d{0,3}[NOSP]$/.test(labelText(w, reads))) return false;
      const c = centre((w.letters.find((l) => /[A-Z]/.test(l.c)) ?? w).box);
      const gap = Math.max(w.box[1] - h.box[3], h.box[1] - w.box[3]);
      return Math.abs(c.x - hc.x) < 0.3 * w.size && gap > -0.1 * w.size && gap < 0.3 * w.size;
    });
    if (k < 0) continue;
    const w = words[k];
    words[k] = { letters: [...w.letters, ...h.letters], box: boxOfBoxes([w.box, h.box]), size: w.size };
    words.splice(i, 1);
  }
  const labelled = (p: Point, out: Point) => words.some((w) => reaches(p, out, w.box, bond));
  // (a short line between two labels - or from a joint of bonds to a label stacked tall, an NH with its H over it, cut back
  // short of it)
  const stacked = (p: Point, out: Point) => words.some((w) => w.box[3] - w.box[1] > 1.15 * w.size && reaches(p, out, w.box, bond, 0.6));
  const atJoint = (s: Stroke, p: Point) => shapes.strokes.some((t) => t !== s && (dist(t.a, p) < 0.2 * bond || dist(t.b, p) < 0.2 * bond));
  // (but a sign between two words of a line of text - a caption's "3aa, R = H, 73%" - is none: lineGoesOn)
  const textAt = (p: Point, out: Point) => {
    const w = words.find((v) => reaches(p, out, v.box, bond));
    return !!w && Math.abs(out.x) >= 0.9 && lineGoesOn(w, words, out.x > 0, reads);
  };
  const inText = (s: Stroke) => textAt(s.a, unit(s.b, s.a)) && textAt(s.b, unit(s.a, s.b));
  const between = (s: Stroke) =>
    // (two different words: a line within one word's box is no bond between labels)
    (words.some((v, i) => reaches(s.a, unit(s.b, s.a), v.box, bond) && words.some((x, j) => j !== i && reaches(s.b, unit(s.a, s.b), x.box, bond))) && !inText(s)) ||
    (atJoint(s, s.a) && stacked(s.b, unit(s.a, s.b))) ||
    (atJoint(s, s.b) && stacked(s.a, unit(s.b, s.a)));
  // (short lines side by side, each from one label to another - N≡N+ - are a bond between them, double or triple, not a hash)
  const betweenLabels = hashGroups.map((g) => g.every((s) => between(s)));
  hashGroups.forEach((g, i) => {
    if (betweenLabels[i]) for (const s of g) inHashes.delete(s);
  });
  const hashes = hashed.filter((_, i) => !betweenLabels[i]);
  // (but a short line side by side with another that is no such line - a hash's widest stroke by an H set close, the hash
  // too short to be told as one, two lines and the dots at its narrow end - is no bond between labels)
  const filled = new Set(bits);
  const dash = (s: Stroke) =>
    between(s) && !short.some((t) => t !== s && !inHashes.has(t) && len(t) > 0.04 * bond && sideBySide(s, t, bond, filled) && !between(t));
  // (a short line running straight out of a label to nothing - a methyl's bond squeezed short and cut back at the label, an
  // N-methyl in a bridge - is a bond too)
  const outOf = (s: Stroke, p: Point, q: Point) => {
    const from = words.find((w) => fromBox(p, w.box) < 0.15 * bond && dot(unit(centre(w.box), q), unit(p, q)) > 0.9);
    return !!from && !words.some((w) => w !== from && fromBox(q, w.box) < 0.3 * bond) && !tipsOf.some((t) => t.of !== s && dist(t.p, q) < 0.2 * bond);
  };
  const stub = (s: Stroke) => len(s) > 0.15 * bond && (outOf(s, s.a, s.b) || outOf(s, s.b, s.a));
  // (a short line between two words of a line of text - a caption's = - is its sign, however long a bond's line it might be)
  // (or after a variable's name - an R' = OH under a structure, its sign two short lines set level, a space from each word - is its sign:
  // the line names what R' is, never a double bond)
  const wordAt = (p: Point, out: Point) => words.find((v) => reaches(p, out, v.box, bond));
  const naming = (s: Stroke) => {
    const [l, r] = s.a.x < s.b.x ? [s.a, s.b] : [s.b, s.a];
    const [w, v] = [wordAt(l, unit(r, l)), wordAt(r, unit(l, r))];
    return !!w && !!v && level(s) && len(s) < SIGN_LONG * w.size && l.x - w.box[2] < SIGN_GAP * w.size && v.box[0] - r.x < SIGN_GAP * w.size && variableName(w);
  };
  const textSign = (s: Stroke) => len(s) < 0.6 * bond && labelled(s.a, unit(s.b, s.a)) && labelled(s.b, unit(s.a, s.b)) && (inText(s) || naming(s));
  // (a short level line at the side of a word that reads as no label - a hyphen, trans-TS1, t-BuOOH, cis-II - is the text's, at a
  // word's height and as long as a letter at most: a bond into a label is cut back from it, and longer)
  const hyphen = (s: Stroke) =>
    len(s) < 0.45 * bond &&
    level(s) &&
    words.some((w) => {
      const [x0, x1] = [Math.min(s.a.x, s.b.x), Math.max(s.a.x, s.b.x)];
      const gap = Math.min(Math.abs(x0 - w.box[2]), Math.abs(w.box[0] - x1));
      const y = (s.a.y + s.b.y) / 2;
      return len(s) < SIGN_LONG * w.size && y > w.box[1] && y < w.box[3] && gap < HYPHEN_GAP * w.size && !reads(labelText(w, reads));
    });
  // (and a line upright by a letter of a line of text, standing on its baseline and as tall as its capitals - an I drawn as a line, the
  // I of an I2 under an arrow - is that letter: a bond by a label meets it, never stands beside it as tall)
  const asLetter = (s: Stroke) => {
    if (Math.abs(s.a.x - s.b.x) > 0.1 * len(s)) return false;
    const [top, foot] = [Math.min(s.a.y, s.b.y), Math.max(s.a.y, s.b.y)];
    const x = (s.a.x + s.b.x) / 2;
    return words.some((w) =>
      w.letters.some((l) => {
        const gap = Math.max(l.box[0] - x, x - l.box[2]);
        return gap > 0 && gap < LETTER_GAP * l.size && Math.abs(foot - l.box[3]) < 0.12 * l.size && foot - top > CAPITAL[0] * l.size && foot - top < CAPITAL[1] * l.size && /[A-Za-z]/.test(l.c);
      }),
    );
  };
  // (and a line more than six bonds long is none - a table's rule, a graph's axis, a frame round a part of the figure: a bond is drawn at
  // about its length, stretched in a large ring to five at most, and an arrow's line is the arrow's)
  const ruled = (s: Stroke) => len(s) > 6 * bond;
  // (a line more than two and a half bonds long meeting others only square, or none - a frame's side, a graph's axis, a page's rule - is
  // no bond: a long bond, a large ring's, meets its neighbours as a ring's do)
  const meetings: { t: Stroke | null; q: Point }[] = [...shapes.strokes.flatMap((t) => [t.a, t.b].map((q) => ({ t, q }))), ...shapes.wedges.flatMap((w) => [w.tip, w.base].map((q) => ({ t: null, q })))];
  const framing = (s: Stroke) =>
    len(s) > 2.5 * bond && [s.a, s.b].every((p) => meetings.every(({ t, q }) => t === s || dist(p, q) >= 0.12 * bond || (t !== null && square(s, p, t, q))));
  // (and a table's lines - two cells or more side by side, their sides level and upright, and dashes set within them - are none: a
  // ring is never drawn so; a cyclobutane alone, one square, is no table)
  const { lines: table, cells: tableCells } = tableLines(shapes.strokes, bond);
  // (and a short line alongside a longer, within its stretch - a double bond's second line, the bond drawn short)
  const inner = (s: Stroke) =>
    len(s) > 0.15 * bond &&
    shapes.strokes.some((t) => {
      if (t === s || len(t) < 0.3 * bond || Math.abs(cross(unit(t.a, t.b), unit(s.a, s.b))) > Math.sin((8 * Math.PI) / 180)) return false;
      const u = unit(t.a, t.b);
      const off = Math.abs(cross(u, { x: mid(s.a, s.b).x - t.a.x, y: mid(s.a, s.b).y - t.a.y }));
      const at = (p: Point) => dot(u, { x: p.x - t.a.x, y: p.y - t.a.y });
      return off > 0.06 * bond && off < 0.4 * bond && [s.a, s.b].every((p) => at(p) > -0.05 * bond && at(p) < len(t) + 0.05 * bond);
    });
  // (and a line over three twentieths of a bond long, from a joint - another line's end at its own - into a label: a bond cut back at the
  // label further than most)
  const others = [...hashed.flatMap((h) => [h.a, h.b]), ...shapes.wedges.flatMap((w) => [w.tip, w.base])];
  const endAt = (s: Stroke, p: Point) => tipsOf.some((t) => t.of !== s && dist(t.p, p) < 0.1 * bond) || others.some((q) => dist(q, p) < 0.1 * bond);
  // (or cut short of the joint too, round a bond in front of it there)
  const toLabel = (s: Stroke) =>
    len(s) > 0.15 * bond &&
    ([s.a, s.b] as const).some((p, i) => {
      const q = i ? s.a : s.b;
      return labelled(q, unit(p, q)) && (endAt(s, p) || cutBy(s, p, q));
    });
  // (a row of dashes along one line - a bond forming or breaking in a transition state, a weak bond - is no bond: its ends' atoms are said so)
  const inFront = shapes.wedges.map((w) => ({ a: w.tip, b: w.base }));
  const rows = dashedRows(shapes.strokes.filter((s) => !repeats.strokes.has(s) && !inHashes.has(s) && !inLetters.has(s) && !table.has(s)), bond, inFront);
  const inRows = new Set(rows.flat());
  const ofText = (s: Stroke) => textSign(s) || hyphen(s) || asLetter(s);
  const lines = shapes.strokes.filter((s) => !inRows.has(s) && !repeats.strokes.has(s) && !inHashes.has(s) && !inLetters.has(s) && !ofText(s) && !ruled(s) && !framing(s) && !table.has(s) && (len(s) >= 0.3 * bond || (len(s) > 0.04 * bond && dash(s)) || stub(s) || toLabel(s) || inner(s)));
  // (a line broken where another passes in front, one piece short - a cage's back edge - joined again too; a short piece joined to nothing stays out)
  const loose = shapes.strokes.filter((s) => !inRows.has(s) && !repeats.strokes.has(s) && !inHashes.has(s) && !inLetters.has(s) && !lines.includes(s) && !ruled(s) && !table.has(s) && !hyphen(s) && !asLetter(s) && len(s) > 0.04 * bond);
  // (the line in front may be a wedge, or a bond drawn bold and read as one: a perspective drawing's near edge)
  const joined = joinedAcross([...lines, ...loose], bond, inFront);
  // (a line lying along another - the same middle line, within a sixteenth of a bond, as long as the other or shorter, within its stretch -
  // is that line: a bold bar has a hairline drawn along it. It is never a second line of a multiple bond)
  const along = (s: Stroke, t: Stroke) => {
    if (s === t || len(t) < len(s) || (len(t) === len(s) && joined.indexOf(t) > joined.indexOf(s))) return false;
    return lyingAlong(s, t, bond);
  };
  const whole = joined.filter((s) => !loose.includes(s) && !joined.some((t) => along(s, t)));
  const used = loose.filter((s) => !joined.includes(s));
  // (a line much thicker than most - a Haworth ring's front, a perspective drawing's near edge - is bold: a bond drawn thick, toward
  // the viewer, single or double - the double with a thin inner line, shorter, beside it - never one line of three)
  const widths = whole.map((s) => s.w).sort((a, b) => a - b);
  const thin = widths.length ? widths[Math.floor(widths.length / 2)] : 0;
  // (however long it is drawn where its two ends are the broad ends of wedges - the front of a Haworth ring, drawn larger than the rest)
  const front = (s: Stroke) => [s.a, s.b].every((e) => shapes.wedges.some((w) => dist(w.base, e) < s.w && dist(w.tip, w.base) > 0.3 * bond));
  const bold = (s: Stroke) => s.w > BOLD_TIMES * thin && (s.w > 0.12 * bond || front(s));
  const { bonds: multi, used: inMulti } = multiples(whole, bond, bold);
  const outlined = new Map<Drawn, readonly Point[]>();
  const drawnBonds: Drawn[] = [
    ...whole.filter((s) => !inMulti.has(s)).map((s): Drawn => ({ a: s.a, b: s.b, order: 1, ...(bold(s) ? { bold: true } : {}), line: s })),
    ...multi,
    ...hashes,
    // (a short wedge too, where it points into a label - a stereocentre's H set close, the wedge cut back at it)
    ...shapes.wedges
      .filter((w) => dist(w.tip, w.base) > 0.3 * bond || (dist(w.tip, w.base) > 0.1 * bond && labelled(w.base, unit(w.tip, w.base))))
      .map((w: Wedge): Drawn => {
        const d: Drawn = { a: w.tip, b: w.base, order: 1, stereo: "up" };
        if (w.outline) outlined.set(d, w.outline);
        return d;
      }),
    ...shapes.curves.filter((c) => !repeats.curves.has(c)).map((c) => wavy(c, bond)).filter((d): d is Drawn => !!d),
    ...dashes(bitsLeft(short, inHashes, [...lines, ...used]).filter((s) => !inLetters.has(blobOf.get(s) ?? s)), words, bond, (l) => reads(l)),
  ];

  // bonds' ends where they meet; an end alone, its bond pointing into a word, the word's
  type End = { bond: number; side: 0 | 1; p: Point };
  // (a hash's narrow end set off from its atom - its first lines a joint's dots, taken by another - and a double or triple
  // bond's ends, its lines set off from the ring it leaves: each carried on to the bond end it comes to)
  const carry = (d: Drawn, end: "a" | "b") => {
    const [p, from] = end === "a" ? [d.a, d.b] : [d.b, d.a];
    const others = drawnBonds.filter((o) => o !== d).flatMap((o) => [o.a, o.b]);
    if (others.some((q) => dist(q, p) < 0.2 * bond)) return;
    // (a double bond's end inside a label's box comes to the label, not to a bond's end by it - a P=O's to its P)
    const pad = 0.08 * bond;
    if (!d.stereo && words.some((w) => fromBox(p, [w.box[0] - pad, w.box[1] - pad, w.box[2] + pad, w.box[3] + pad]) === 0)) return;
    const way = unit(from, p);
    // (a hash's on along its way, a little under half a bond at most - a figure's bonds short to its labels make a bond
    // short; a double bond's, its middle line's end a little off its atom - its lines run past it, or stop short - within a
    // quarter of a bond)
    const ahead = d.stereo
      ? others.filter((q) => dist(q, p) < 0.45 * bond && dot(way, unit(p, q)) > Math.cos(Math.PI / 6))
      : others.filter((q) => dist(q, p) < 0.25 * bond);
    if (ahead.length) d[end] = ahead.reduce((r, q) => (dist(q, p) < dist(r, p) ? q : r));
  };
  // (a plain line cut short right at its atom, a bond passing in front of it there: carried on across that bond to the atom, on its line)
  // (an end carried on is within a gap of where it was drawn: looked for within two)
  const endsBy = endingNear(drawnBonds, (o) => [o.a, o.b], 2 * GAP_ROUND * bond);
  const carryUnder = (d: Drawn, end: "a" | "b") => {
    const [p, from] = end === "a" ? [d.a, d.b] : [d.b, d.a];
    const near = endsBy(p).flatMap((o) => (o === d ? [] : [o.a, o.b].filter((q) => dist(q, p) < GAP_ROUND * bond)));
    if (!near.length || near.some((q) => dist(q, p) < 0.2 * bond) || words.some((w) => reaches(p, unit(from, p), w.box, bond))) return;
    const way = unit(from, p);
    const ahead = near.filter((q) => onUnder(p, way, q, bond) && drawnBonds.some((o) => o !== d && passesUnder(o, p, q, bond)));
    if (ahead.length) d[end] = ahead.reduce((r, q) => (dist(q, p) < dist(r, p) ? q : r));
  };
  // (a wedge's wide end cut slantwise along the next bond - two wedges meeting at a bridge's carbon - has its middle off its atom: carried to
  // the nearest line's end that lies in the wedge itself, where none is by it)
  const carryWide = (d: Drawn, outline: readonly Point[]) => {
    const near = endsBy(d.b).flatMap((o) => (o === d ? [] : [o.a, o.b].filter((q) => dist(q, d.b) < WIDE_END_OFF * bond).map((q) => ({ q, line: !outlined.has(o) }))));
    if (near.some(({ q }) => dist(q, d.b) < 0.2 * bond)) return;
    const at = near.filter(({ q, line }) => line && dist(q, d.b) < dist(q, d.a) && within(q, outline)).map(({ q }) => q);
    if (at.length) d.b = at.reduce((r, q) => (dist(q, d.b) < dist(r, d.b) ? q : r));
  };
  for (const d of drawnBonds) {
    const outline = outlined.get(d);
    if (outline) carryWide(d, outline);
    if (d.order === 1 && !d.stereo) for (const end of ["a", "b"] as const) carryUnder(d, end);
    if (d.stereo === "down" && !d.either) carry(d, "a");
    else if (d.order > 1 && !d.stereo) for (const end of ["a", "b"] as const) carry(d, end);
  }
  const ends: End[] = drawnBonds.flatMap((d, i) => [
    { bond: i, side: 0 as const, p: d.a },
    { bond: i, side: 1 as const, p: d.b },
  ]);
  const tol = 0.2 * bond;
  const meeting = new Map<End, number>();
  // (two ends both pointing into one label - bonds to a metal, drawn short of it from two sides - do not meet each other there)
  const into = new Map<End, number[]>(
    ends.map((e) => {
      const d = drawnBonds[e.bond];
      const out = unit(e.side === 0 ? d.b : d.a, e.p);
      return [e, words.flatMap((w, k) => (reaches(e.p, out, w.box, bond) ? [k] : []))];
    }),
  );
  // (but two ends at one point - a tenth of a bond apart: a bold bar's and a wedge's at a ring's corner set just over a label - meet
  // there, a carbon: bonds drawn short of a metal from two sides end the label's width apart)
  const together = (e: End, f: End) => dist(e.p, f.p) < TOGETHER * bond;
  // (and an end by both ends of a bond shorter than that - a hash to an H set close - meets the nearer)
  const otherEnd = (e: End) => (e.side === 0 ? drawnBonds[e.bond].b : drawnBonds[e.bond].a);
  // (nor do a wedge's or a hash's wide end that points into an H alone and an end by it that points into another label: each comes to its own)
  const aloneH = words.map((w) => labelText(w, reads) === "H");
  const toAH = (e: End, f: End) => e.side === 1 && !!drawnBonds[e.bond].stereo && into.get(f)!.length > 0 && into.get(e)!.some((k) => aloneH[k] && !into.get(f)!.includes(k));
  const toOwn = (e: End, f: End) => toAH(e, f) || toAH(f, e);
  for (const e of ends)
    meeting.set(e, ends.filter((f) => f.bond !== e.bond && dist(f.p, e.p) < tol && dist(f.p, e.p) <= dist(f.p, otherEnd(e)) && !toOwn(e, f) && (together(e, f) || !into.get(e)!.some((k) => into.get(f)!.includes(k)))).length);
  // (a label and an H set close by it, one word as they stand: OHH, HOH - no label is written so, a water's H2O or OH2)
  const withAnH = words.map((w) => /^(?:H?[A-Z][a-z]?HH|HH?[A-GI-Z][a-z]?H?H)$/.test(w.letters.map((l) => l.c).join("")));
  const wordOf = new Map<End, number>();
  // (a compound's number set close under a bond - 1, 2a, 3' - is no atom's label)
  const isNumber = words.map((w) => COMPOUND_NUMBER.test(labelText(w, reads)));
  const elementLabel = words.map((w) => isElementSymbolLike(labelText(w, reads)) && reads(labelText(w, reads)));
  for (const e of ends) {
    const d = drawnBonds[e.bond];
    const out = unit(e.side === 0 ? d.b : d.a, e.p);
    let best = -1;
    let bestD = Infinity;
    // (a word it points away from, by it - its way only clipping the corner of the room round a label set close, an H under
    // the N it goes to - only where no other takes it)
    let away = -1;
    let awayD = Infinity;
    // (not the word its bond comes out of - its other end in it - however near this end lies to its corner)
    const other = e.side === 0 ? d.b : d.a;
    words.forEach((w, k) => {
      if (isNumber[k]) return;
      // (both ends in it - a bond so short it lies within its label's box - the end nearer its element takes it)
      if (fromBox(other, w.box) === 0) {
        const els = w.letters.filter((l) => /[A-Z]/.test(l.c) && l.c !== "H");
        if (!els.length || fromBox(e.p, w.box) > 0) return;
        const to = (p: Point) => Math.min(...els.map((l) => dist(centre(l.box), p)));
        if (to(e.p) >= to(other)) return;
        // (and its other end comes to another label: a metal's)
        const back = unit(e.p, other);
        if (!words.some((v, j) => j !== k && reaches(other, back, v.box, bond))) return;
      }
      const dd = fromBox(e.p, w.box);
      // (not at its hydrogen: a bond comes to a label's element - the O of an HO - and an end outside it, much nearer its H, is
      // another's - a methyl's set close)
      const caps = w.letters.filter((l) => /[A-Z]/.test(l.c) && l.size >= 0.85 * w.size);
      const toH = Math.min(...caps.filter((l) => l.c === "H").map((l) => dist(centre(l.box), e.p)));
      const toEl = Math.min(...caps.filter((l) => l.c !== "H").map((l) => dist(centre(l.box), e.p)));
      // (unless it points on at the element - an H stacked over its N, the bond coming past the H)
      const atEl = caps.some((l) => l.c !== "H" && reaches(e.p, out, l.box, bond, 1));
      if (dd > 0 && Number.isFinite(toEl) && toH < 0.6 * toEl && !atEl && !(withAnH[k] && d.stereo)) return;
      // (where other bonds meet it, an end is a carbon - unless it lies on a capital of the word, its bonds drawn to its middle under it)
      const onCapital = w.letters.some((l) => /[A-Z]/.test(l.c) && dist(centre(l.box), e.p) < 0.35 * w.size);
      // (a bond drawn short - under half a bond, cut back at a label stacked tall, an NH with its H over it - may stop farther off)
      const within = len({ a: d.a, b: d.b }) < 0.5 * bond ? 0.6 : 0.35;
      // (measured by a bond as long as the label's letters say one is drawn, where that is longer and the word reads as an element's
      //  label, its hydrogens with it: a drawing whose every bond runs between labels, each cut back at both ends, measures its bonds
      //  half as long as they are drawn - a metal's chlorides, by a label set in a typeface whose ink sits a little lower, would be
      //  lost. Only where the drawing's lines measure under 0.7 of that bond - cut back so, as such a drawing's are; an agent written
      //  large by a scheme's arrow, its letters large for the bonds, is no label of theirs. Any other word - a chart's number by its
      //  tick, a legend's word, a group's name - keeps the drawing's own)
      const floor = BOND_PER_SIZE * w.size;
      const reach = elementLabel[k] && bond < CUT_SHORT * floor ? floor : bond;
      if ((meeting.get(e)! === 0 || onCapital) && reaches(e.p, out, w.box, reach, within)) {
        const q = { x: Math.min(Math.max(e.p.x, w.box[0]), w.box[2]), y: Math.min(Math.max(e.p.y, w.box[1]), w.box[3]) };
        if (dd > 0 && dot(out, unit(e.p, q)) < 0) {
          if (dd < awayD) [away, awayD] = [k, dd];
        } else if (dd < bestD) [best, bestD] = [k, dd];
      }
    });
    if (best >= 0 || away >= 0) wordOf.set(e, best >= 0 ? best : away);
  }
  // (two labels set side by side, read as one word that reads as nothing - H H - are each
  // their own, where their bonds come to different capitals of it, cut where both read)
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    const at = ends.filter((e) => wordOf.get(e) === k);
    if (at.length < 2 || (!withAnH[k] && (reads(labelText(w, reads)) || (labelOf(w, reads).alts ?? []).some(reads)))) continue;
    const caps = w.letters.map((l, i) => ({ l, i })).filter(({ l }) => /[A-Z]/.test(l.c) && l.size >= 0.85 * w.size);
    // (no capital to cut it at - its letters read as small ones, as a turned page's may be: one word)
    if (!caps.length) continue;
    const nearest = (e: End) => caps.reduce((p, c) => (dist(centre(c.l.box), e.p) < dist(centre(p.l.box), e.p) ? c : p)).i;
    const starts = [...new Set(at.map(nearest))].sort((a, b) => a - b);
    if (starts.length < 2) continue;
    const cuts = caps.map((c) => c.i).filter((i) => starts.includes(i) || i === caps[0].i);
    // (a label and an H by it: cut beside the H at its end that a bond comes to, the other bond at the element; else one word as before)
    const [first, last] = [caps[0], caps[caps.length - 1]];
    const besideH = !withAnH[k] || starts.length > 2 ? null : last.l.c === "H" && starts[1] === last.i && starts[0] !== first.i === (first.l.c === "H") ? last.i : first.l.c === "H" && starts[0] === first.i && caps[1].l.c !== "H" ? caps[1].i : -1;
    // (an H of its own by a label is a stereocentre's, on a wedge or a hash: a plain bond's end by it says nothing)
    if (besideH != null && !at.some((e) => drawnBonds[e.bond].stereo && w.letters[nearest(e)].c === "H")) continue;
    // (two of them: cut where both read - a label on its bond's left starts before the capital its bond comes to, NH2 H2N)
    if (starts.length === 2) {
      const piece = (from: number, to: number) => labelText({ ...w, letters: w.letters.slice(from, to) }, reads);
      const at = besideH ?? caps.map((c) => c.i).find((c) => c > starts[0] && c <= starts[1] && reads(piece(caps[0].i, c)) && reads(piece(c, w.letters.length)));
      if (at != null) cuts.splice(0, cuts.length, caps[0].i, at);
    }
    const pieces = cuts.map((from, j) => w.letters.slice(from, cuts[j + 1] ?? w.letters.length)).filter((ls) => ls.length);
    const made = pieces.map((ls): Word => ({ letters: ls, box: boxOfBoxes(ls.map((l) => l.box)), size: w.size }));
    words[k] = made[0];
    for (const m of made.slice(1)) words.push(m);
    for (const e of at) {
      const i = nearest(e);
      const piece = made.findIndex((m) => m.letters.includes(w.letters[i]));
      wordOf.set(e, piece === 0 ? k : words.length - made.length + piece);
    }
  }
  // (a label with its hydrogens written - NH2, OH, SH - takes no more bonds than they leave it, and an O alone two, a double
  // bond's counted twice: the ends that come nearest its element, a stray one - a methyl's set close - a carbon of its own.
  // An NH's bonds are counted as one each: a ring's, its charge drawn by it, may be double)
  const overFull = new Set<number>();
  words.forEach((w, k) => {
    const m = /^(?:H(\d*))?([A-Z][a-z]?)(?:H(\d*))?$/.exec(labelText(w, reads));
    if (!m || !(m[2] in BONDS_LEFT)) return;
    const bare = m[1] == null && m[3] == null;
    if (bare && m[2] !== "O") return;
    const hs = (m[1] == null ? 0 : m[1] === "" ? 1 : Number.parseInt(m[1])) + (m[3] == null ? 0 : m[3] === "" ? 1 : Number.parseInt(m[3]));
    const room = BONDS_LEFT[m[2]] - hs;
    const at = ends.filter((e) => wordOf.get(e) === k);
    const order = (e: End) => (bare ? drawnBonds[e.bond].order : 1);
    const taken = (es: readonly End[]) => es.reduce((t, e) => t + order(e), 0);
    if (room < 1 || taken(at) <= room) return;
    // (a bond led through the corner of its letters to the next label, which it points at, is that label's, where the rest are as many as it takes)
    const on = at.flatMap((e) => {
      const d = drawnBonds[e.bond];
      const out = unit(e.side === 0 ? d.b : d.a, e.p);
      const next = words.flatMap((v, j) => (j !== k && !isNumber[j] && elementLabel[j] && reaches(e.p, out, v.box, bond) ? [j] : []));
      return next.length === 1 && fromBox(e.p, w.box) < 0.08 * bond ? [{ e, to: next[0] }] : [];
    });
    if (on.length && taken(at) - taken(on.map((o) => o.e)) === room) {
      for (const o of on) wordOf.set(o.e, o.to);
      return;
    }
    const el = w.letters.find((l) => l.c === m[2][0]);
    const to = (e: End) => (el ? dist(centre(el.box), e.p) : fromBox(e.p, w.box));
    let left = room;
    let kept = 0;
    // (a bar - far thicker than the figure's thinnest line, no bond is drawn so - only where the bonds leave room, however near it ends)
    const thinnest = Math.min(...drawnBonds.flatMap((d) => d.line?.w || []));
    const bar = (e: End) => ((drawnBonds[e.bond].line?.w ?? 0) > BAR_TIMES * thinnest ? 1 : 0);
    for (const e of [...at].sort((p, q) => bar(p) - bar(q) || to(p) - to(q))) {
      if (order(e) <= left) {
        left -= order(e);
        kept = to(e);
      } else {
        wordOf.delete(e);
        // (one let go as near as those kept, all but: which is the label's is a guess, said)
        if (to(e) < 1.2 * kept) overFull.add(k);
      }
    }
  });
  // (a lone H takes one bond: a wedge's or a hash's first, else the nearest)
  words.forEach((w, k) => {
    if (labelText(w, reads) !== "H") return;
    const at = ends.filter((e) => wordOf.get(e) === k);
    if (at.length < 2) return;
    const rank = (e: End) => (drawnBonds[e.bond].stereo ? 0 : 1) * 1e6 + fromBox(e.p, w.box);
    const keep = at.reduce((p, e) => (rank(e) < rank(p) ? e : p));
    for (const e of at) if (e !== keep) wordOf.delete(e);
  });

  const atoms: ReadAtom[] = [];
  const atomOfWord = new Map<number, number>();
  const atomOfEnd = new Map<End, number>();
  for (const e of ends) {
    const k = wordOf.get(e);
    if (k != null) {
      if (!atomOfWord.has(k)) {
        atomOfWord.set(k, atoms.length);
        const read = labelOf(words[k], reads);
        const said = overFull.has(k) ? [BONDS_LET_GO] : [];
        // (a part of the figure named D, or a compound's letter, by a methyl's end: a label's own bond is cut short of it, its letter a bond away.
        // One whose bond is no longer than another, drawn short of its label, names no part - a CDCl3's, or each of two)
        const line = drawnBonds[e.bond];
        const asShort = () => ends.some((o) => (wordOf.get(o) ?? k) !== k && len(drawnBonds[o.bond]) > 0.95 * len(line));
        if (read.label === "D" && !asShort() && len(line) > 0.9 * bond && dist(centre(words[k].box), e.side === 0 ? line.b : line.a) > 1.1 * bond) said.push(D_PAST_BOND);
        atoms.push({ x: 0, y: 0, ...read, ...(said.length || read.unsure ? { unsure: [...(read.unsure ?? []), ...said] } : {}), box: words[k].box });
      }
      atomOfEnd.set(e, atomOfWord.get(k)!);
    }
  }
  const free = ends.filter((e) => !wordOf.has(e));
  const groups: End[][] = [];
  for (const e of free) {
    const g = groups.find((g) => g.some((f) => dist(f.p, e.p) < tol));
    if (g) g.push(e);
    else groups.push([e]);
  }
  // (groups that came to touch as they grew are one)
  for (let changed = true; changed; ) {
    changed = false;
    for (let i = 0; i < groups.length && !changed; i++) {
      for (let j = i + 1; j < groups.length && !changed; j++) {
        if (groups[i].some((e) => groups[j].some((f) => dist(e.p, f.p) < tol))) {
          groups[i].push(...groups.splice(j, 1)[0]);
          changed = true;
        }
      }
    }
  }
  for (const g of groups) {
    // (a wedge's narrow end lies where the atom is; a bond's plain end may stop short of it. A hash's lies at the first of its lines, up to
    // a tenth of a bond from its atom: it gives way to a wedge's, and to plain lines that end at one point)
    const narrow = g.filter((e) => e.side === 0 && drawnBonds[e.bond].stereo && drawnBonds[e.bond].stereo !== "wavy");
    const tips = narrow.filter((e) => drawnBonds[e.bond].stereo === "up");
    const plain = narrow.length && !tips.length ? g.filter((e) => drawnBonds[e.bond].order === 1 && !drawnBonds[e.bond].stereo && !drawnBonds[e.bond].either) : [];
    const corner = plain.filter((e) => plain.some((f) => f !== e && dist(e.p, f.p) < ONE_POINT * bond));
    const at = middleOf([tips, corner, narrow, g].find((of) => of.length)!.map((e) => e.p));
    const n = atoms.length;
    atoms.push({ x: at.x, y: at.y });
    for (const e of g) atomOfEnd.set(e, n);
  }

  // a labelled atom lies at its label's letter nearest its bonds, a capital
  for (const [k, n] of atomOfWord) {
    const w = words[k];
    const reaching = ends.filter((e) => wordOf.get(e) === k).map((e) => e.p);
    const towards = reaching.reduce((p, q) => ({ x: p.x + q.x / reaching.length, y: p.y + q.y / reaching.length }), { x: 0, y: 0 });
    const caps = w.letters.filter((l) => /[A-Z]/.test(l.c) && l.size >= 0.85 * w.size);
    const pick = (caps.length ? caps : w.letters).reduce((p, l) => (dist(centre(l.box), towards) < dist(centre(p.box), towards) ? l : p));
    const c = centre(pick.box);
    atoms[n].x = c.x;
    atoms[n].y = c.y;
  }

  // bonds between the atoms their ends are
  const bonds: ReadBond[] = [];
  const drawnWith = new Map<ReadBond, Stroke>();
  drawnBonds.forEach((d, i) => {
    const a = atomOfEnd.get(ends[2 * i])!;
    const b = atomOfEnd.get(ends[2 * i + 1])!;
    if (a === b) return;
    const same = bonds.find((o) => (o.a === a && o.b === b) || (o.a === b && o.b === a));
    if (same) {
      (same.unsure ??= []).push("Drawn twice over: read as one bond.");
      return;
    }
    bonds.push({ a, b, order: d.order, ...(d.stereo ? { stereo: d.stereo } : {}), ...(d.either ? { either: true } : {}), ...(d.bold ? { bold: true } : {}), ...(d.unsure ? { unsure: [...d.unsure] } : {}), ...(d.line?.gaps ? { gaps: d.line.gaps } : {}) });
    if (d.line) drawnWith.set(bonds[bonds.length - 1], d.line);
  });
  tellThicker(atoms.length, bonds, drawnWith, whole, shapes.wedges, bond);

  // a ring's circle: its bonds aromatic
  const bands = bandsOf(shapes.blobs.filter((b) => !inLetters.has(b)));
  const inBands = new Set(bands.flatMap((b) => b.of));
  const circles = [...shapes.curves.filter((c) => c.closed && !repeats.curves.has(c)), ...bands.map((b) => b.curve)];
  const roundsLeft: { at: Point; r: number }[] = [];
  let cycles: number[][] | null = null;
  for (const c of circles) {
    const ring = circledRing(c, atoms, bonds, bond) ?? circledRingSeen(c, atoms, bonds, (cycles ??= smallCycles(atoms.length, bonds)));
    for (const b of ring ?? []) b.aromatic = true;
    const at = middleOf(c.pts);
    if (!ring) roundsLeft.push({ at, r: Math.max(...c.pts.map((p) => dist(p, at))) });
  }

  // (a lone H, or a D, at no bond's end, a short hash to it - a line or two across the way from an atom by it, the rest hidden by
  // the joint at the atom and the H itself: its bond, behind. So too any other label that reads, an OH or an NH2, its hash cut back
  // to two lines, or drawn so far apart that one is left - said, then: too few to be told as a hash without the label)
  const spare = bitsLeft(short, inHashes, [...lines, ...used]).filter((s) => !ofText(s));
  const orders = (i: number) => bonds.reduce((n, b) => n + (b.a === i || b.b === i ? b.order : 0), 0);
  words.forEach((w, k) => {
    const text = labelText(w, reads);
    const lone = text === "H";
    if (atomOfWord.has(k) || (!lone && (isNumber[k] || !reads(text)))) return;
    const heads = w.letters.filter((l) => /[A-Z]/.test(l.c) && l.size >= 0.85 * w.size && (lone || l.c !== "H"));
    if (!heads.length) return;
    const by = (a: Point) => heads.map((l) => centre(l.box)).reduce((p, q) => (dist(q, a) < dist(p, a) ? q : p));
    let best: { i: number; across: Stroke[] } | null = null;
    atoms.forEach((a, i) => {
      const h = by(a);
      if (a.label || dist(a, h) > 1.3 * bond || (!lone && orders(i) > 3)) return;
      const u = unit(a, h);
      const span = dist(a, h);
      const along = (s: Stroke) => dot(u, { x: (s.a.x + s.b.x) / 2 - a.x, y: (s.a.y + s.b.y) / 2 - a.y });
      const across = spare.filter((s) => {
        const m = { x: (s.a.x + s.b.x) / 2 - a.x, y: (s.a.y + s.b.y) / 2 - a.y };
        const t = dot(m, u);
        return t > (lone ? 0.2 : 0.12) * span && t < span && Math.abs(cross(u, m)) < 0.15 * bond && Math.abs(dot(unit(s.a, s.b), u)) < 0.5 && len(s) < 0.4 * bond;
      });
      if (!lone) {
        // (one line alone: square across the way, middled on it; two or more: their first by the atom, as far off it as two of their
        //  gaps at the most - an = drawn between the atom and a line of text begins further off)
        const by = across.map(along).sort((p, q) => p - q);
        if (across.length === 1 && (Math.abs(dot(unit(across[0].a, across[0].b), u)) > 0.26 || Math.abs(cross(u, { x: mid(across[0].a, across[0].b).x - a.x, y: mid(across[0].a, across[0].b).y - a.y })) > 0.07 * bond)) return;
        if (across.length > 1 && by[0] > (2.2 * (by[by.length - 1] - by[0])) / (by.length - 1)) return;
      }
      if (across.length && (!best || across.length > best.across.length || (across.length === best.across.length && dist(a, h) < dist(atoms[best.i], by(atoms[best.i]))))) best = { i, across };
    });
    if (!best) return;
    const found: { i: number; across: Stroke[] } = best;
    const h = by(atoms[found.i]);
    // (the atom is the open end of a hash that runs on to the label, cut where another bond passes in front of it: one bond, to the label)
    const own = bonds.filter((b) => b.a === found.i || b.b === found.i);
    if (own.length === 1 && own[0].stereo === "down" && own[0].b === found.i && dist(atoms[own[0].a], atoms[found.i]) < CUT_HASH * bond && dot(unit(atoms[own[0].a], atoms[found.i]), unit(atoms[own[0].a], h)) > 0.98) {
      atomOfWord.set(k, found.i);
      atoms[found.i] = { ...atoms[found.i], x: h.x, y: h.y, ...labelOf(w, reads), box: w.box };
      return;
    }
    // (its narrow end where its lines are shorter; alike, either)
    const far = (s: Stroke) => dist(mid(s.a, s.b), atoms[found.i]);
    const ls = [...found.across].sort((p, q) => far(p) - far(q)).map(len);
    const [first, last] = [ls[0], ls[ls.length - 1]];
    const even = !lone && first <= 1.25 * last && last <= 1.25 * first;
    atomOfWord.set(k, atoms.length);
    atoms.push({ x: h.x, y: h.y, ...labelOf(w, reads), box: w.box });
    const [a, b] = !lone && first > 1.25 * last ? [atoms.length - 1, found.i] : [found.i, atoms.length - 1];
    bonds.push({ a, b, order: 1, stereo: "down", ...(even ? { either: true } : {}), ...(!lone && found.across.length === 1 ? { unsure: [HASH_OF_ONE] } : {}) });
  });
  // words at no bond's end but by the structure, with a charge - written, or drawn in a ring beside them: ions,
  // standing alone; several set in a row (K+ K+ K+) each by the one before
  // (measured from their ink - their labels' boxes, not only their middles - as Meno sets a salt's pieces apart, ink to ink)
  // (in bonds from atom to atom: all of them drawn short to labels, the lines are no measure)
  const spans = bonds.map((b) => dist(atoms[b.a], atoms[b.b])).sort((a, b) => a - b);
  const full = Math.max(bond, spans[Math.floor(spans.length / 2)] ?? 0);
  const placed = atoms.length ? boxOfBoxes(atoms.map((a): Box => a.box ?? [a.x, a.y, a.x, a.y])) : null;
  // (an H right by an atom's label - set under an N - is that label's, never an ion; an element's ion set close is still one)
  const labels = atoms.flatMap((a) => (a.box ? [a.box] : []));
  const byLabel = (w: Word) => /^H\d*[+-]/.test(labelText(w, reads)) && labels.some((b) => fromBox(centre(w.box), b) < 0.6 * bond);
  const ionBy = ION_BY * full;
  // (or several, counted: (Cl-)2)
  const charged = (w: Word) =>
    /^[A-Z][A-Za-z0-9]*[+-]$/.test(labelText(w, reads)) || /^\([A-Z][A-Za-z0-9]*[+-]\)\d$/.test(labelText(w, reads)) || (/^[A-Z][A-Za-z0-9]*$/.test(labelText(w, reads)) && marks.some((m) => fromBox(m.at, w.box) < m.r + CHARGE_BY * full));
  const ions = new Set<number>();
  for (let more = !!placed; more; ) {
    more = false;
    words.forEach((w, k) => {
      if (atomOfWord.has(k) || ions.has(k) || !charged(w) || byLabel(w)) return;
      if (boxGap(w.box, placed!) < ionBy || [...ions].some((i) => boxGap(w.box, words[i].box) < ionBy)) {
        ions.add(k);
        more = true;
      }
    });
  }
  // (a word at a dative bond's arrow's end - an NH3 lending its pair to a platinum - is an atom alone too, as an ion is: the arrow bonds it)
  words.forEach((w, k) => {
    if (atomOfWord.has(k) || ions.has(k) || !reads(labelText(w, reads))) return;
    if (datives.some((d) => fromBox(d.from, w.box) < DATIVE_REACH * bond || fromBox(d.to, w.box) < DATIVE_REACH * bond)) ions.add(k);
  });
  // (a group's name set right over or under a heteroatom's label, no bond drawn to it - a MOM written over its imidazole's N - is
  // bonded to that atom, where it has a bond to spare; standing alone on its line: one of a line's words - the Me of an R = Me - is the line's)
  const SPARE: Record<string, number> = { N: 3, P: 3, O: 2, S: 2 };
  const onLineWith = (w: Word, k: number) =>
    words.some((v, j) => {
      if (j === k || atomOfWord.has(j)) return false;
      const overlap = Math.min(w.box[3], v.box[3]) - Math.max(w.box[1], v.box[1]);
      const gap = Math.max(v.box[0] - w.box[2], w.box[0] - v.box[2]);
      return overlap > 0.5 * Math.min(w.box[3] - w.box[1], v.box[3] - v.box[1]) && gap < Math.max(w.size, v.size);
    });
  words.forEach((w, k) => {
    const text = labelText(w, reads);
    if (atomOfWord.has(k) || ions.has(k) || isElementSymbolLike(text) || !reads(text) || onLineWith(w, k)) return;
    const c = centre(w.box);
    const width = w.box[2] - w.box[0];
    const i = atoms.findIndex((a) => {
      const el = a.label && SPARE[a.label];
      if (!el || !a.box) return false;
      const gap = Math.max(a.box[1] - w.box[3], w.box[1] - a.box[3]);
      const used = bonds.filter((b) => b.a === atoms.indexOf(a) || b.b === atoms.indexOf(a)).reduce((t, b) => t + b.order, 0);
      return used < el && Math.abs(centre(a.box).x - c.x) < 0.5 * Math.max(width, a.box[2] - a.box[0]) && gap > -0.1 * w.size && gap < 0.5 * w.size;
    });
    if (i < 0) return;
    atomOfWord.set(k, atoms.length);
    atoms.push({ x: c.x, y: c.y, ...labelOf(w, reads), box: w.box });
    bonds.push({ a: i, b: atoms.length - 1, order: 1 });
  });
  // (a charge's sign set alone by a label that reads - a borate's minus over the B of its Bpin, or before it, as a mechanism draws an ate
  // complex - is that atom's, as one drawn in a ring by it is. A minus: right over or under its letters, no further off than a letter's
  // height; or beside it, level with it or set high, within four fifths of the label's height, nothing written on its other side - a dash between two
  // words is a bond's - and no bracket's side drawn between them: a sign at a bracket's corner is the whole ion's, left as words. A plus only
  // beside it and set high (Py+): one level with a word, over it or under it is a scheme's "+")
  const says = (i: number, text: string) => {
    if (!atoms[i].unsure?.includes(text)) atoms[i] = { ...atoms[i], unsure: [...(atoms[i].unsure ?? []), text] };
  };
  const signed = new Map<number, number>();
  const besides = (k: number): Box[] => [...words.filter((_, j) => j !== k).map((v) => v.box), ...atoms.flatMap((a) => (a.box ? [a.box] : []))];
  words.forEach((w, k) => {
    if (atomOfWord.has(k) || ions.has(k)) return;
    const sign = /^(\d?)([+\-\u2212\u2013\u2295\u2296])$/.exec(w.letters.map((l) => l.c).join(""));
    if (!sign) return;
    const plus = /[+\u2295]/.test(sign[2]);
    const c = centre(w.box);
    let best = -1;
    let off = Infinity;
    atoms.forEach((a, i) => {
      if (!a.box || !(a.el || (a.label && reads(a.label)))) return;
      // (over or under it: its middle within the label's sides, or - a minus - set close over its corner)
      const corner = !plus && Math.max(w.box[0] - a.box[2], a.box[0] - w.box[2]) < 0.2 * w.size && Math.abs(a.box[1] - w.box[3]) < 0.4 * w.size;
      if ((c.x >= a.box[0] && c.x <= a.box[2]) || corner) {
        if (plus) return;
        const gap = Math.max(a.box[1] - w.box[3], w.box[1] - a.box[3]);
        if (gap > -0.2 * w.size && gap < w.size && gap < off) [best, off] = [i, gap];
        return;
      }
      if (c.y < a.box[1] - 0.5 * w.size || c.y > (plus ? a.box[1] + 0.3 * (a.box[3] - a.box[1]) : a.box[3])) return;
      const before = c.x < a.box[0];
      const gap = before ? a.box[0] - w.box[2] : w.box[0] - a.box[2];
      // (set close by it: within four fifths of the label's height - a scheme's "+" stands a letter or more off a word)
      if (gap < -0.2 * w.size || gap >= Math.min(off, w.size, 0.8 * (a.box[3] - a.box[1]))) return;
      // (nothing on its far side, level with it, within a letter's height: no word it joins to this label as a bond would)
      const far = besides(k).some((b) => b !== a.box && b[3] > w.box[1] && b[1] < w.box[3] && (before ? w.box[0] - b[2] : b[0] - w.box[2]) > -0.2 * w.size && (before ? w.box[0] - b[2] : b[0] - w.box[2]) < w.size);
      // (nor a line drawn upright between them - a bracket's side: a sign at its corner, [BF4]-, is the whole ion's, no atom's)
      const [x0, x1] = before ? [w.box[2], a.box[0]] : [a.box[2], w.box[0]];
      const bracketed = shapes.strokes.some((t) => Math.abs(t.a.x - t.b.x) < 0.3 * Math.abs(t.a.y - t.b.y) && Math.min(t.a.x, t.b.x) > x0 - 0.1 * w.size && Math.max(t.a.x, t.b.x) < x1 + 0.1 * w.size && Math.min(t.a.y, t.b.y) < c.y && Math.max(t.a.y, t.b.y) > c.y);
      if (!far && !bracketed) [best, off] = [i, gap];
    });
    // (or by an atom with no label, a carbanion's or a carbocation's carbon, where it stands by no other word: its charge, and said)
    if (best < 0 && !besides(k).some((b) => fromBox(c, b) < w.size)) {
      best = signedCorner(c, atoms, bond);
      if (best >= 0 && plus && joinsAcross(c, best, atoms, bonds, besides(k), bond)) return says(best, SIGN_BETWEEN);
      if (best >= 0) says(best, SIGN_BY);
    }
    // (a minus by a label that is given to no atom - a whole ion's, at its bracket, or one joining it to a word - is said there)
    if (best < 0 && !plus) {
      const by = atoms.findIndex((a) => a.box && a.label && fromBox(c, a.box) < w.size);
      if (by >= 0) says(by, SIGN_LEFT);
    }
    if (best < 0) return;
    const charge = (sign[1] ? Number(sign[1]) : 1) * (plus ? 1 : -1);
    signed.set(k, best);
    // (a sign drawn as a shape no letter's is like enough: an asterisk is as near to a "+")
    const weak = w.letters.some((l) => "sure" in l && !sureEnough(l as ShapeLetter));
    atoms[best] = { ...atoms[best], marked: (atoms[best].marked ?? 0) + charge, ...(weak ? { unsure: [...(atoms[best].unsure ?? []), SIGN_SHAPED(sign[2])] } : {}) };
  });
  const left: FigureLetter[] = [];
  words.forEach((w, k) => {
    if (atomOfWord.has(k) || signed.has(k)) return;
    if (ions.has(k)) {
      const c = centre(w.letters.find((l) => /[A-Z]/.test(l.c))?.box ?? w.box);
      atoms.push({ x: c.x, y: c.y, ...labelOf(w, reads), box: w.box });
      ION_LETTERS.set(w.box, w.letters);
    } else left.push(...w.letters);
  });
  // (each charge drawn in a ring, the nearest atom's - a labelled one's measured from its label, as the ring is set by it - but not that of a
  //  label that writes its charge itself, a metal's 2+ over its ligand's N, while another is within reach: a label says its charge once)
  const from = (a: ReadAtom, p: Point) => (a.box ? fromBox(p, a.box) : dist(a, p));
  for (const m of marks) {
    const near = atoms.flatMap((a, i) => (from(a, m.at) < 1.2 * full ? [i] : [])).sort((i, j) => from(atoms[i], m.at) - from(atoms[j], m.at));
    const writes = (i: number) => SAYS_CHARGE.test(atoms[i].label ?? "");
    const best = near.length && writes(near[0]) ? (near.find((i) => atoms[i].label && !writes(i) && from(atoms[i], m.at) < BY_RING * m.r) ?? near[0]) : near[0];
    if (best != null) atoms[best] = { ...atoms[best], marked: (atoms[best].marked ?? 0) + m.charge };
  }
  // (a radical's electron: a small round dot by an atom, alone - two side by side for a pair - not a letter's, a hash's, nor a
  // line's round end or joint: a dot is drawn half as wide again as a line, or more, and lies at no line's end. Round: curved, or
  // a polygon of a dozen corners or more, as some drawings have one)
  const lineWidth = widthOf(shapes.strokes);
  const lineEnds = shapes.strokes.flatMap((s) => [s.a, s.b]);
  const ofHashes = new Set([...inHashes].map((s) => blobOf.get(s)));
  // (and filled as a disc is, 0.785 of its box: a star or a cross that small fills about half of it)
  const disc = (b: Blob) => Math.abs(b.parts.reduce((t, p) => t + areaOf(p), 0)) >= DISC * (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]);
  const round = (b: Blob) => !inBands.has(b) && disc(b) && (b.curved || b.pts.filter((p, i) => !b.pts.slice(0, i).some((q) => dist(p, q) < 1e-3)).length >= 12);
  const onLine = (p: Point, r: number) => shapes.strokes.some((s) => len(s) > 0.5 * bond && Math.abs(cross(unit(s.a, s.b), { x: p.x - s.a.x, y: p.y - s.a.y })) < 0.5 * r && betweenEnds(p, s.a, s.b));
  const dots = shapes.blobs.filter((b) => {
    const [w, h] = [b.box[2] - b.box[0], b.box[3] - b.box[1]];
    const size = Math.max(w, h);
    if (!round(b) || inLetters.has(b) || ofHashes.has(b) || size > LARGE_DOT * bond || Math.min(w, h) < 0.7 * size || size < 1.4 * lineWidth) return false;
    return !lineEnds.some((p) => dist(p, centre(b.box)) < size) && !onLine(centre(b.box), size / 2);
  });
  const byAtom = new Set<Blob>();
  for (const [n, d] of dots.entries()) {
    const at = centre(d.box);
    // (drawn twice over, one dot)
    if (dots.slice(0, n).some((o) => dist(centre(o.box), at) < 0.25 * (d.box[2] - d.box[0]))) {
      byAtom.add(d);
      continue;
    }
    let best = -1;
    for (let i = 0; i < atoms.length; i++) if (from(atoms[i], at) < 0.6 * bond && (best < 0 || from(atoms[i], at) < from(atoms[best], at))) best = i;
    if (best < 0) continue;
    byAtom.add(d);
    atoms[best] = { ...atoms[best], dots: (atoms[best].dots ?? 0) + 1 };
    // (larger than a radical's dot is drawn: read as one, and said)
    if (Math.max(d.box[2] - d.box[0], d.box[3] - d.box[1]) > DOT * bond) says(best, DOT_LARGE);
  }
  // (and no round mark left out unsaid - a bead at a bond's end, a dot or a small circle on an atom, a disc or a circle in a ring that is not
  // its aromatic circle: what it stands for is not in the structure read. A joint - a dot no wider than a line ending in it - is a line's end)
  const roundsTold = new Set<Blob>([...byAtom, ...inBands]);
  for (const b of shapes.blobs) {
    const size = Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]);
    if (byAtom.has(b) || inLetters.has(b) || ofHashes.has(b) || !round(b) || b.parts.length > 1 || size < 2 * lineWidth || Math.min(b.box[2] - b.box[0], b.box[3] - b.box[1]) < 0.7 * size) continue;
    const at = centre(b.box);
    if (!shapes.strokes.some((s) => size < 1.4 * s.w && Math.min(dist(s.a, at), dist(s.b, at)) < size)) {
      roundsLeft.push({ at, r: size / 2 });
      roundsTold.add(b);
    }
  }
  // (nor many short lines in a ring, a circle's dashes too uneven to be told for one)
  if (!traced) {
    const bits = shapes.strokes.filter((s) => len(s) < 0.3 * bond && !inHashes.has(s) && !inRows.has(s) && !inLetters.has(s) && !repeats.strokes.has(s) && !table.has(s));
    const arcs = shapes.curves.filter((c) => !c.closed && !repeats.curves.has(c));
    if (bits.length >= DASHES || arcs.length)
      for (const c of (cycles ??= smallCycles(atoms.length, bonds))) {
        const ring = c.map((i) => atoms[i]);
        if (bits.filter((s) => within(mid(s.a, s.b), ring)).length < DASHES && !arcs.some((a) => a.pts.every((p) => within(p, ring)))) continue;
        for (const b of bonds) if (c.includes(b.a) && c.includes(b.b) && !b.unsure?.includes(MARK_IN_RING)) b.unsure = [...(b.unsure ?? []), MARK_IN_RING];
      }
  }
  for (const { at, r } of roundsLeft) {
    const on = atoms.flatMap((a, i) => {
      const d = dist(a, at);
      const ends = bonds.filter((b) => b.a === i || b.b === i).length;
      return !a.box && (d < 0.1 * bond ? r < SMALL_ROUND * bond : ends === 1 && Math.abs(d - r) < 0.12 * bond) ? [i] : [];
    });
    for (const i of on) says(i, ROUND_UNREAD);
    // (on a bond's line, between its ends)
    const lying = on.length || r > SMALL_ROUND * bond ? undefined : bonds.find((b) => betweenEnds(at, atoms[b.a], atoms[b.b]) && Math.abs(cross(unit(atoms[b.a], atoms[b.b]), { x: at.x - atoms[b.a].x, y: at.y - atoms[b.a].y })) < 0.5 * r);
    if (lying && !lying.unsure?.includes(ROUND_UNREAD)) lying.unsure = [...(lying.unsure ?? []), ROUND_UNREAD];
    if (on.length || lying || r > bond) continue;
    const ring = (cycles ??= smallCycles(atoms.length, bonds)).find((c) => within(at, c.map((i) => atoms[i])));
    if (ring) for (const b of bonds) if (ring.includes(b.a) && ring.includes(b.b) && !b.unsure?.includes(MARK_IN_RING)) b.unsure = [...(b.unsure ?? []), MARK_IN_RING];
  }
  // (a row of dashes: the atom at each end of it, within a third of a bond, said to have one read as no bond)
  for (const row of rows) {
    const ends = rowEnds(row);
    for (const p of ends) {
      let best = -1;
      for (let i = 0; i < atoms.length; i++) if (from(atoms[i], p) < DASHED_REACH * bond && (best < 0 || from(atoms[i], p) < from(atoms[best], p))) best = i;
      if (best >= 0 && !atoms[best].unsure?.includes(DASHED_ROW)) atoms[best] = { ...atoms[best], unsure: [...(atoms[best].unsure ?? []), DASHED_ROW] };
    }
  }
  // (each dative bond's arrow: a bond from the atom at its tail, the donor, to the atom at its head; an arrow with an atom at one
  //  end only is no bond, and that atom says so - never a part of the structure left out unsaid)
  for (const arrow of datives) {
    const nearest = (p: Point) => {
      let best = -1;
      for (let i = 0; i < atoms.length; i++) if (from(atoms[i], p) < DATIVE_REACH * bond && (best < 0 || from(atoms[i], p) < from(atoms[best], p))) best = i;
      return best;
    };
    const [donor, acceptor] = [nearest(arrow.from), nearest(arrow.to)];
    if (donor >= 0 && acceptor >= 0 && donor !== acceptor && !bonds.some((b) => (b.a === donor && b.b === acceptor) || (b.a === acceptor && b.b === donor))) {
      bonds.push({ a: donor, b: acceptor, order: 1, dative: true });
      continue;
    }
    // (an atom at each end - one atom at both, or two already bonded - is no end without one: nothing to say of that)
    if (donor >= 0 && acceptor >= 0) continue;
    for (const i of [donor, acceptor]) if (i >= 0 && !atoms[i].unsure?.includes(DATIVE_UNREAD)) atoms[i] = { ...atoms[i], unsure: [...(atoms[i].unsure ?? []), DATIVE_UNREAD] };
  }
  // (nor letters at a bond's open end: a label no bond took - its end a carbon, said; a traced picture's own reading says them,
  //  lib/figure/tracedRead)
  words.forEach((w, k) => {
    if (traced || atomOfWord.has(k) || signed.has(k) || ions.has(k) || isNumber[k] || !/[A-Z]/.test(labelText(w, reads))) return;
    atoms.forEach((a, i) => {
      const off = fromBox(a, w.box);
      if (a.box || a.label || off > LABEL_BY * bond || a.unsure?.includes(LETTERS_UNREAD)) return;
      const own = bonds.filter((b) => b.a === i || b.b === i);
      if (own.length !== 1) return;
      // (a label that reads is looked for further off, ahead of the bond's end)
      const other = atoms[own[0].a === i ? own[0].b : own[0].a];
      if (off > UNREAD_BY * bond && !(reads(labelText(w, reads)) && dot(unit(other, a), unit(a, centre(w.box))) > 0.5)) return;
      atoms[i] = { ...a, unsure: [...(a.unsure ?? []), LETTERS_UNREAD] };
    });
  });
  // (nor a group's letter set over a ring with no bond to any one of its atoms - an R in the ring's middle: the ring's bonds say it. A
  //  ring's own name, A to D, is none)
  words.forEach((w, k) => {
    if (traced || atomOfWord.has(k) || isNumber[k] || !GROUP_LETTER.test(labelText(w, reads))) return;
    for (const c of (cycles ??= smallCycles(atoms.length, bonds))) {
      if (!within(centre(w.box), c.map((i) => atoms[i]))) continue;
      for (const b of bonds) if (c.includes(b.a) && c.includes(b.b) && !b.unsure?.includes(GROUP_IN_RING)) b.unsure = [...(b.unsure ?? []), GROUP_IN_RING];
    }
  });
  // (and no ink at an atom left out unsaid: a line, a wedge or a short mark that nothing above took, on no bond read, beside a bond
  //  or at an atom - a second line drawn too short or too far off, a bond's piece, a hash too short to be told: said there)
  const taken = new Set<object>([...inHashes, ...inLetters, ...inRows, ...repeats.strokes, ...table]);
  const least = Math.max(UNREAD_LEAST * bond, 2 * lineWidth);
  const unclaimed = (s: Stroke) => !taken.has(s) && !ruled(s) && !framing(s) && !ofText(s);
  const piece = (s: Stroke) => unclaimed(s) && len(s) > least;
  const [dotted, lineOf] = [new Set(dots), new Set(blobOf.values())];
  const told = (b: object) => dotted.has(b as Blob) || roundsTold.has(b as Blob);
  const unread: { a: Point; b: Point; dash?: boolean }[] = traced ? [] : [
    ...shapes.strokes.filter(piece),
    ...bits.filter((s) => piece(s) && !taken.has(blobOf.get(s)!) && !told(blobOf.get(s)!)),
    ...shapes.wedges.filter((w) => !taken.has(w) && dist(w.tip, w.base) > least).map((w) => ({ a: w.tip, b: w.base })),
    ...shapes.blobs
      .filter((b) => !inLetters.has(b) && !lineOf.has(b) && !told(b))
      .map((b) => narrowestBox(b.pts))
      .filter((n) => n.long > least && n.short < 0.5 * bond)
      .map((n) => ({ a: { x: n.mid.x - (n.u.x * n.long) / 2, y: n.mid.y - (n.u.y * n.long) / 2 }, b: { x: n.mid.x + (n.u.x * n.long) / 2, y: n.mid.y + (n.u.y * n.long) / 2 } })),
  ];
  // (a line read as a bond of its own, bare at both its ends and joined to nothing, is no part of a structure: `withoutStrays` leaves it
  //  out - so it is looked at here as one not read)
  const bonded = atoms.map(() => 0);
  for (const b of bonds) for (const i of [b.a, b.b]) bonded[i]++;
  const nothing = (i: number) => bonded[i] === 1 && !atoms[i].label && !atoms[i].el && !atoms[i].marked && !atoms[i].dots;
  // (two or three lines side by side, much shorter or longer than a bond, too: a C=O's, cut short at its O, that met no atom)
  const alone = (b: ReadBond) => b.order === 1 || Math.abs(dist(atoms[b.a], atoms[b.b]) - bond) > ALONE_WITHIN * bond;
  const stray = new Set(bonds.filter((b) => nothing(b.a) && nothing(b.b) && alone(b)));
  const strayEnds = new Set([...stray].flatMap((b) => [b.a, b.b]));
  const dashed = shapes.strokes.filter((s) => s.dash);
  if (!traced)
    for (const b of stray) {
      const [p, q] = [atoms[b.a], atoms[b.b]];
      unread.push({ a: p, b: q, dash: dashed.some((s) => Math.min(dist(s.a, p) + dist(s.b, q), dist(s.a, q) + dist(s.b, p)) < 0.2 * bond) });
    }
  // (one bond read lies along all of it: its other line, its edge, a joint's piece - or it is a hashed bond's line, across it and middled
  //  on it, set by itself at a label. A bond as its lines are drawn, and as its atoms stand: a label's is within its letters)
  const isStray = (d: { a: Point; b: Point }) =>
    [...stray].some((b) => [[d.a, d.b], [d.b, d.a]].some(([p, q]) => dist(p, atoms[b.a]) < 0.1 * bond && dist(q, atoms[b.b]) < 0.1 * bond));
  const bondsRead = [...drawnBonds.filter((d) => !isStray(d)), ...bonds.filter((b) => !stray.has(b)).map((b) => ({ a: atoms[b.a] as Point, b: atoms[b.b] as Point, order: b.order, stereo: b.stereo }))];
  // (a point on a bond of two bonds' length at the most is within one of an end of it, and what lies by it a little further)
  const usual = (d: { a: Point; b: Point }) => dist(d.a, d.b) < 2 * bond;
  const longer = bondsRead.filter((d) => !usual(d));
  const readBy = endingNear(bondsRead.filter(usual), (d) => [d.a, d.b], 1.4 * bond);
  const covered = (s: { a: Point; b: Point }) =>
    [...readBy(s.a), ...longer].some((d) => {
      const [p, q] = [d.a, d.b];
      const u = unit(p, q);
      const on = (e: Point) => dot(u, { x: e.x - p.x, y: e.y - p.y });
      const off = (e: Point) => Math.abs(cross(u, { x: e.x - p.x, y: e.y - p.y }));
      const m = mid(s.a, s.b);
      if (d.stereo && Math.abs(dot(u, unit(s.a, s.b))) < 0.26 && off(m) < 0.07 * bond && on(m) > 0 && on(m) < dist(p, q)) return true;
      const beside = (d.order > 1 ? 0.4 : d.stereo ? 0.25 : 0.07) * bond;
      // (a double bond's outer line runs on past its atom, to meet the next bond's edge)
      const past = (d.order > 1 ? 0.3 : 0.12) * bond;
      return [s.a, s.b].every((e) => on(e) > -past && on(e) < dist(p, q) + past && off(e) < beside);
    });
  /** The single or double bond a line runs beside, along it, both its ends on one side of it. */
  const besideOf = (s: { a: Point; b: Point }) =>
    bonds.findIndex((b) => {
      if (b.order > 2 || b.dative || stray.has(b)) return false;
      const [p, q] = [atoms[b.a], atoms[b.b]];
      const u = unit(p, q);
      const on = (e: Point) => dot(u, { x: e.x - p.x, y: e.y - p.y });
      const off = (e: Point) => cross(u, { x: e.x - p.x, y: e.y - p.y });
      const inside = [s.a, s.b].every((e) => on(e) > -0.12 * bond && on(e) < dist(p, q) + 0.12 * bond && Math.abs(off(e)) < BESIDE * bond);
      return inside && off(s.a) * off(s.b) > 0 && Math.abs(dot(u, unit(s.a, s.b))) > 0.85;
    });
  const saysBeside = (k: number) => {
    if (!bonds[k].unsure?.includes(BESIDE_UNREAD)) bonds[k] = { ...bonds[k], unsure: [...(bonds[k].unsure ?? []), BESIDE_UNREAD] };
  };
  // (a second line drawn in dashes, each too short to be looked at alone: together a third of a bond long beside one bond)
  const inDashes = new Map<number, Stroke[]>();
  const ofDashes = new Set<object>();
  if (!traced)
    for (const s of short) {
      if (!unclaimed(s) || len(s) > 0.3 * bond || taken.has(blobOf.get(s)!) || covered(s)) continue;
      const k = besideOf(s);
      if (k >= 0) inDashes.set(k, [...(inDashes.get(k) ?? []), s]);
    }
  for (const [k, row] of inDashes) {
    if (row.reduce((t, s) => t + len(s), 0) <= 0.33 * bond) continue;
    saysBeside(k);
    for (const s of row) ofDashes.add(s);
  }
  for (const s of unread) {
    if (ofDashes.has(s) || covered(s)) continue;
    // (beside a bond, along it: its second or third line, set too near, too far off or aslant to be told - the bond says so)
    const beside = dist(s.a, s.b) > BESIDE_LEAST * bond ? besideOf(s) : -1;
    if (beside >= 0) {
      saysBeside(beside);
      continue;
    }
    let best = -1;
    let off = UNREAD_BY * bond;
    atoms.forEach((a, i) => {
      if (strayEnds.has(i)) return;
      const d = Math.min(from(a, s.a), from(a, s.b));
      if (d < off) [best, off] = [i, d];
    });
    // (one that says it let bonds go has said it of this line; a dashed one, half a bond long at the least, is said to be a weak bond's)
    const says = s.dash && dist(s.a, s.b) >= 0.5 * bond ? DASHED_ROW : INK_UNREAD;
    if (best >= 0 && ![says, BONDS_LET_GO].some((t) => atoms[best].unsure?.includes(t))) atoms[best] = { ...atoms[best], unsure: [...(atoms[best].unsure ?? []), says] };
  }
  // (nor a bond drawn dashed: a whole bond is not drawn so - it is read as one, and says it)
  if (!traced)
    for (const s of dashed) {
      if (len(s) < 0.5 * bond) continue;
      const k = bonds.findIndex((b) => {
        const [p, q] = [atoms[b.a], atoms[b.b]];
        const u = unit(p, q);
        const on = (e: Point) => dot(u, { x: e.x - p.x, y: e.y - p.y });
        return !b.dative && [s.a, s.b].every((e) => on(e) > -0.12 * bond && on(e) < dist(p, q) + 0.12 * bond && Math.abs(cross(u, { x: e.x - p.x, y: e.y - p.y })) < (b.order > 1 ? 0.4 : 0.07) * bond);
      });
      if (k >= 0 && !bonds[k].unsure?.includes(DASHED_BOND)) bonds[k] = { ...bonds[k], unsure: [...(bonds[k].unsure ?? []), DASHED_BOND] };
    }
  // (nor a bond that ends short of the middle of a double or triple bond, at nothing: a metal's bond to it, its end no carbon)
  if (!traced) {
    const multiple = bonds.filter((b) => b.order > 1);
    if (multiple.length)
      for (const b of bonds)
        for (const [i, o] of [[b.a, b.b], [b.b, b.a]]) {
          if (b.order !== 1 || !nothing(i) || stray.has(b)) continue;
          const [e, way] = [atoms[i], unit(atoms[o], atoms[i])];
          const to = { x: e.x + way.x * GAP_ROUND * bond, y: e.y + way.y * GAP_ROUND * bond };
          const at = multiple.some((m) => m.a !== o && m.b !== o && segmentsCross(atoms[m.a], atoms[m.b], e, to, mid(atoms[m.a], atoms[m.b])) && acrossMiddle(e, to, atoms[m.a], atoms[m.b]));
          if (at && !e.unsure?.includes(ENDS_AT_BOND)) atoms[i] = { ...e, unsure: [...(e.unsure ?? []), ENDS_AT_BOND] };
        }
  }
  // (nor a hash to nothing: two short lines or marks or more one way from an atom, no bond read that way - a hash's lines, each wider than
  //  long where the lines are thick - or one, with a label beyond it that no bond took)
  if (!traced) {
    const rungs = new Map<number, Point[]>();
    const atomsBy = endingNear(atoms.map((a, i) => ({ a, i })), (t) => [t.a], bond);
    const dashes = short.filter((s) => unclaimed(s) && !taken.has(blobOf.get(s)!) && Math.max(len(s), s.w) >= 0.04 * bond && Math.max(len(s), s.w) <= 0.4 * bond && !covered(s));
    const marks = [
      ...dashes.map((s) => ({ at: mid(s.a, s.b), across: unit(s.a, s.b) })),
      ...shapes.blobs
        .filter((b) => !inLetters.has(b) && !lineOf.has(b) && !told(b))
        .map((b) => narrowestBox(b.pts))
        .filter((n) => n.long >= 0.04 * bond && n.long <= 0.5 * bond && !covered({ a: n.mid, b: n.mid }))
        .map((n) => ({ at: n.mid, across: null })),
    ];
    for (const m of marks)
      for (const { a, i } of atomsBy(m.at)) {
        const d = dist(a, m.at);
        if (a.label || d < 0.15 * bond || d > 0.95 * bond || (m.across && Math.abs(dot(unit(a, m.at), m.across)) > 0.26)) continue;
        rungs.set(i, [...(rungs.get(i) ?? []), m.at]);
      }
    const loose = words.filter((w, k) => !atomOfWord.has(k) && !signed.has(k) && !ions.has(k) && !isNumber[k] && reads(labelText(w, reads)));
    for (const [i, ms] of rungs) {
      const a = atoms[i];
      const ways = bonds.flatMap((b) => (b.a === i ? [unit(a, atoms[b.b])] : b.b === i ? [unit(a, atoms[b.a])] : []));
      const free = ms.filter((m) => !ways.some((w) => dot(w, unit(a, m)) > 0.95));
      const row = free.some((m, k) => free.slice(k + 1).some((n) => dist(m, n) > 0.08 * bond && dot(unit(a, m), unit(a, n)) > 0.98));
      const toLabel = () =>
        free.some((m) => {
          const u = unit(a, m);
          return loose.some((w) => {
            const off = fromBox(m, w.box);
            return off < 0.8 * bond && off + dist(a, m) < 1.3 * bond && fromBox({ x: m.x + u.x * (off + 0.2 * bond), y: m.y + u.y * (off + 0.2 * bond) }, w.box) < 0.1 * bond;
          });
        });
      if ((row || toLabel()) && !a.unsure?.includes(INK_UNREAD)) atoms[i] = { ...a, unsure: [...(a.unsure ?? []), INK_UNREAD] };
    }
  }
  // (a short line standing free by an atom with no label: a minus, perhaps - said, where nothing else is of it, and no charge is given)
  const pieces = [...shapes.strokes.map((s) => ({ of: s as object, a: s.a, b: s.b })), ...shapes.wedges.map((w) => ({ of: w as object, a: w.tip, b: w.base }))];
  if (!traced)
    for (const s of shapes.strokes) {
      if (s.outline || len(s) < 0.12 * bond || len(s) > 0.6 * bond) continue;
      if (inHashes.has(s) || inRows.has(s) || inLetters.has(s) || repeats.strokes.has(s) || table.has(s) || ofText(s) || inMulti.has(s) || ofDashes.has(s) || (len(s) > 0.4 * bond && inner(s))) continue;
      // (a bond drawn short between two labels is that bond)
      if (bonds.some((b) => offLine(mid(s.a, s.b), atoms[b.a], atoms[b.b]) < 0.15 * bond)) continue;
      const i = signedCorner(mid(s.a, s.b), atoms, bond);
      if (i >= 0 && !atoms[i].unsure?.includes(INK_UNREAD) && pieces.every((t) => t.of === s || [s.a, mid(s.a, s.b), s.b].every((p) => offLine(p, t.a, t.b) > 0.12 * bond))) says(i, MINUS_BY);
    }
  // (nor a bond to a bare end that runs all but along another from the same atom: no two bonds are drawn so - said on it)
  if (!traced)
    bonds.forEach((b, k) => {
      if (b.order !== 1 || b.dative || stray.has(b) || nothing(b.a) === nothing(b.b)) return;
      const [at, end] = nothing(b.b) ? [b.a, b.b] : [b.b, b.a];
      const way = unit(atoms[at], atoms[end]);
      const beside = bonds.some((o) => o !== b && (o.a === at || o.b === at) && dot(way, unit(atoms[at], atoms[o.a === at ? o.b : o.a])) > ALL_BUT_ALONG);
      if (beside && !b.unsure?.includes(BESIDE_READ)) bonds[k] = { ...b, unsure: [...(b.unsure ?? []), BESIDE_READ] };
    });
  // (each repeat unit in brackets: a whole count's unit marked to be read so many times, else the atoms its brackets cross saying why not)
  repeatsRead(repeats.pairs, atoms, bonds, bond, from);
  // (a picture traced from its pixels keeps what stands alone: its reading says each small piece - ink it may have read as bonds - rather
  //  than leave it out unsaid, lib/figure/tracedRead)
  const { lone, triples, ...kept } = traced ? { lone: 0, triples: 0, atoms, bonds } : withoutStrays(atoms, bonds, bond, drawn.pictures);
  if (!traced) kept.atoms = crowdedRings(smallRounds(unevenRuns(kept.atoms, kept.bonds), kept.bonds), kept.bonds);
  const result: FigureRead = { ...kept, bond, left: { letters: left, ...(lone ? { lines: lone } : {}), ...(triples ? { triples } : {}), ...(shapes.charts ? { charts: shapes.charts } : {}) }, ...(tableCells.length ? { table: tableCells } : {}) };
  CUTS.set(result, cuts);
  return result;
}

/** What an atom says to whose letter more bonds come than its element takes. */
export const BONDS_LET_GO = "More bonds come to it than it takes: those nearest its letter kept.";
/** What an atom says where ink drawn at it was read as nothing. */
export const INK_UNREAD = "A line or a mark drawn at it is not read: a bond may be missing.";
/** What a bond says that is drawn as a dashed line. */
export const DASHED_BOND = "It is drawn as a dashed line: it may be a weak bond, or one forming or breaking.";
/** What a bond says where a line drawn beside it was read as nothing, and how far off one is looked for, in bonds. */
export const BESIDE_UNREAD = "A line drawn beside it is not read: it may be a bond of a higher order.";
const BESIDE = 0.65;
/** How long such a line is at the least. */
const BESIDE_LEAST = 0.18;
/** What a bond to a label says that was told as a hash by one line across it. */
export const HASH_OF_ONE = "Only one line is drawn across its way: read as a hashed bond.";
/** What a bond to a bare end says that runs all but along another from the same atom - within 17 degrees, by the angle's cosine. */
export const BESIDE_READ = "It runs almost along another bond: it may be the second line of a double bond.";
const ALL_BUT_ALONG = 0.956;
/** What a bond's open end says that stops short of the middle of a double or triple bond. */
export const ENDS_AT_BOND = "Its bond ends at the middle of another bond: read as a carbon there.";
/** What a bond's open end says where letters stand at it that were read as no label. */
export const LETTERS_UNREAD = "Letters stand at its end that are not read as its label: it is read as a carbon.";
/** How long ink left unread is at the least to be said, and how near an atom, in bonds: a joint's dot is smaller. */
const UNREAD_LEAST = 0.12;
const UNREAD_BY = 0.35;
/** How near a bond's open end a label that reads is looked for, in bonds, where none was taken. */
const LABEL_BY = 0.6;

/** What an atom of a small ring says with two double bonds of the ring at it. */
export const TWO_IN_RING = "Two double bonds of a small ring meet at it: a line drawn beside the ring may be no bond.";
/** The atoms, those with two double bonds in one ring of up to seven atoms - no carbon there takes them - said to be so. */
function crowdedRings(atoms: readonly ReadAtom[], bonds: readonly ReadBond[]): ReadAtom[] {
  const out = [...atoms];
  for (const ring of smallCycles(atoms.length, bonds)) {
    if (ring.length > 7) continue;
    for (const i of ring) {
      const twice = bonds.filter((b) => b.order === 2 && (b.a === i || b.b === i) && ring.includes(b.a) && ring.includes(b.b)).length > 1;
      if (twice && !atoms[i].label && !out[i].unsure?.includes(TWO_IN_RING)) out[i] = { ...out[i], unsure: [...(out[i].unsure ?? []), TWO_IN_RING] };
    }
  }
  return out;
}

/** What an atom of a chain with no label, drawn as no chain is, says. */
export const UNEVEN_LINE = "A line of uneven pieces with no label on it: read as a chain, but it may be a line of a chart.";
/** How many times as long as its shortest bond a plain chain's longest is at most, and between which angles most of its corners lie, in radians. */
const PLAIN = 1.35;
const PLAIN_ANGLES = [1.7, 2.5];
/** And how many times as long as the other pieces' bonds its own are at most. */
const OVERLONG = 1.8;

/** The atoms, those of a piece with nothing but plain single bonds and no label, drawn as a chain uneven or bent as none is, or as one large even ring, said to be so. */
function unevenRuns(atoms: readonly ReadAtom[], bonds: readonly ReadBond[]): ReadAtom[] {
  const out = [...atoms];
  const next = atoms.map((): ReadBond[] => []);
  for (const b of bonds) {
    next[b.a].push(b);
    next[b.b].push(b);
  }
  const seen = new Set<number>();
  atoms.forEach((_, i) => {
    if (seen.has(i)) return;
    const piece = [i];
    seen.add(i);
    for (const k of piece)
      for (const b of next[k]) {
        const j = b.a === k ? b.b : b.a;
        if (!seen.has(j)) piece.push(j);
        seen.add(j);
      }
    const own = new Set(piece.flatMap((k) => next[k]));
    if (piece.length < 3 || own.size > piece.length || piece.some((k) => atoms[k].label || atoms[k].el || atoms[k].marked || atoms[k].dots || atoms[k].repeat)) return;
    if ([...own].some((b) => b.order !== 1 || b.stereo)) return;
    const lengths = [...own].map((b) => dist(atoms[b.a], atoms[b.b]));
    const angles = piece.flatMap((k) => {
      if (next[k].length !== 2) return [];
      const [u, v] = next[k].map((b) => unit(atoms[k], atoms[b.a === k ? b.b : b.a]));
      return [Math.acos(Math.max(-1, Math.min(1, dot(u, v))))];
    });
    if (own.size === piece.length) {
      if (piece.length < MANY_SIDES || angles.length < piece.length || Math.max(...lengths) > 1.1 * Math.min(...lengths) || Math.max(...angles) - Math.min(...angles) > 0.2) return;
      for (const k of piece) out[k] = { ...atoms[k], unsure: [...(atoms[k].unsure ?? []), EVEN_RING] };
      return;
    }
    const plain = angles.filter((t) => t > PLAIN_ANGLES[0] && t < PLAIN_ANGLES[1]).length;
    const others = bonds.filter((b) => !own.has(b)).map((b) => dist(atoms[b.a], atoms[b.b])).sort((p, q) => p - q);
    const overlong = others.length > 0 && Math.min(...lengths) > OVERLONG * others[others.length >> 1];
    if (Math.max(...lengths) <= PLAIN * Math.min(...lengths) && plain >= angles.length / 2 && !overlong) return;
    for (const k of piece) out[k] = { ...atoms[k], unsure: [...(atoms[k].unsure ?? []), UNEVEN_LINE] };
  });
  return out;
}

/** What an atom at one end of a dative bond's arrow says, where the other end has no atom. */
export const DATIVE_UNREAD = "A dative bond's arrow meets it, with no atom read at its other end: read as no bond.";
/** How near an arrow's end an atom is, in bonds - a labelled one measured from its label - to be the arrow's. */
const DATIVE_REACH = 0.5;

/**
 * A dative bond drawn as an arrow (docs/PDF.md, *A dative bond*): a line no longer than a bond and a fifth - the arrow, line and head,
 * no shorter than 0.15 of one - and at one end of it a small
 * filled head - no longer than half a bond, nor than three times its own width, its base at the line's end and its point on along the
 * line - and in some styles a dot at the line's other end. `from` is its tail, at the donor; `to` its point, at the acceptor. A wedge
 * bond is long for its width; a scheme's arrow is longer, and is taken out before.
 */
export type DativeArrow = { from: Point; to: Point; stroke: Stroke; head: Wedge; dot?: Blob };
export function dativeArrows(shapes: Shapes, bond: number): DativeArrow[] {
  const out: DativeArrow[] = [];
  const heads = new Set<Wedge>();
  for (const s of shapes.strokes) {
    if (len(s) > 1.2 * bond) continue;
    for (const w of shapes.wedges) {
      const head = dist(w.tip, w.base);
      if (heads.has(w) || head > 0.5 * bond || head > 3 * w.w || w.w < 2 * s.w) continue;
      const [tail, end] = dist(w.base, s.b) <= dist(w.base, s.a) ? [s.a, s.b] : [s.b, s.a];
      // (no shorter than 0.15 of a bond as a whole, line and head: a picture traced keeps only a short line before a head drawn long)
      if (dist(w.base, end) > Math.max(w.w, 0.1 * bond) || dot(unit(tail, end), unit(w.base, w.tip)) < 0.95 || dist(tail, w.tip) < 0.15 * bond) continue;
      const tailDot = shapes.blobs.find((b) => b.curved && Math.max(b.box[2] - b.box[0], b.box[3] - b.box[1]) < 0.15 * bond && dist(centre(b.box), tail) < 0.1 * bond);
      heads.add(w);
      out.push({ from: tail, to: w.tip, stroke: s, head: w, ...(tailDot ? { dot: tailDot } : {}) });
      break;
    }
  }
  return out;
}

/** The shapes, a dative bond's arrows' taken out. */
function withoutArrows(shapes: Shapes, arrows: readonly DativeArrow[]): Shapes {
  if (!arrows.length) return shapes;
  const gone = new Set<object>(arrows.flatMap((a) => [a.stroke, a.head, ...(a.dot ? [a.dot] : [])]));
  return { ...shapes, strokes: shapes.strokes.filter((s) => !gone.has(s)), wedges: shapes.wedges.filter((w) => !gone.has(w)), blobs: shapes.blobs.filter((b) => !gone.has(b)) };
}

/** What an atom at the end of a row of dashes says. */
export const DASHED_ROW = "A dashed line meets it - a bond forming or breaking, or a weak bond: read as no bond.";
/** How near a row of dashes' end an atom is, in bonds, to be said to have it. */
const DASHED_REACH = 0.35;

/**
 * Rows of dashes: three short lines or more - each a tenth to two fifths of a bond, not drawn dashed - along one line, each the next's way and
 * on its line, evenly spaced with gaps shorter than the dashes are long and longer than a twentieth of a bond, the row half a bond long at the
 * least. A hash's strokes lie across their line, not along it; a line broken where another passes is two pieces - three behind two others, a
 * cage's back edge behind a bridge's two methyls - so a row with a line, or one of `front`, passing across every gap in it is no row.
 */
function dashedRows(strokes: readonly Stroke[], bond: number, front: readonly { a: Point; b: Point }[] = []): Stroke[][] {
  const bits = strokes.filter((s) => !s.dash && len(s) >= 0.1 * bond && len(s) <= 0.4 * bond);
  const used = new Set<Stroke>();
  const rows: Stroke[][] = [];
  for (const s of bits) {
    if (used.has(s)) continue;
    const u = unit(s.a, s.b);
    const onLine = (t: Stroke) =>
      Math.abs(cross(u, unit(t.a, t.b))) < Math.sin((6 * Math.PI) / 180) &&
      [t.a, t.b].every((p) => Math.abs(cross(u, { x: p.x - s.a.x, y: p.y - s.a.y })) < 0.05 * bond);
    // (the dashes on its line, in order along it, each next one a gap on)
    const at = (p: Point) => dot(u, { x: p.x - s.a.x, y: p.y - s.a.y });
    const on = bits.filter((t) => !used.has(t) && onLine(t)).sort((p, q) => Math.min(at(p.a), at(p.b)) - Math.min(at(q.a), at(q.b)));
    const row: Stroke[] = [];
    for (const t of on) {
      const prev = row[row.length - 1];
      if (prev) {
        const gap = Math.min(at(t.a), at(t.b)) - Math.max(at(prev.a), at(prev.b));
        if (gap < 0.05 * bond || gap > Math.min(len(t), len(prev))) {
          if (row.length >= 3) break;
          row.length = 0;
        }
      }
      row.push(t);
    }
    if (row.length < 3) continue;
    const gaps = row.slice(1).map((t, i) => Math.min(at(t.a), at(t.b)) - Math.max(at(row[i].a), at(row[i].b)));
    const span = Math.max(...row.flatMap((t) => [at(t.a), at(t.b)])) - Math.min(...row.flatMap((t) => [at(t.a), at(t.b)]));
    if (span < 0.5 * bond || Math.max(...gaps) > 1.5 * Math.min(...gaps)) continue;
    if (row.slice(1).every((t, i) => brokenAcross(row[i], t, strokes, bond, front))) continue;
    for (const t of row) used.add(t);
    rows.push(row);
  }
  return rows;
}

/** A row of dashes' two ends: its first and its last dash's outer ends. */
function rowEnds(row: readonly Stroke[]): [Point, Point] {
  const u = unit(row[0].a, row[0].b);
  const pts = row.flatMap((t) => [t.a, t.b]);
  const at = (p: Point) => dot(u, p);
  return [pts.reduce((p, q) => (at(q) < at(p) ? q : p)), pts.reduce((p, q) => (at(q) > at(p) ? q : p))];
}

/**
 * Lines broken where another passes in front - a bridge drawn behind a
 * ring's bond, the gap left round it - joined again: two lines on one line,
 * a little apart, with a third crossing the gap: a line, or one of `front` -
 * a wedge, a bold bond - drawn in front.
 */
function joinedAcross(lines: readonly Stroke[], bond: number, front: readonly { a: Point; b: Point }[] = []): Stroke[] {
  const out = [...lines];
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const whole = brokenAcross(out[i], out[j], out, bond, front);
      if (!whole) continue;
      const { gap, ...line } = whole;
      out[i] = { ...line, w: Math.max(out[i].w, out[j].w), gaps: [...(out[i].gaps ?? []), ...(out[j].gaps ?? []), gap] };
      out.splice(j, 1);
      j = i;
    }
  }
  return out;
}

/** Two lines on one line, a little apart, a third of `all` or of `front` crossing the gap: one line broken where another passes in front - its ends and the middle of the gap, or none. */
export function brokenAcross(s: Stroke, t: Stroke, all: readonly Stroke[], bond: number, front: readonly { a: Point; b: Point }[] = []): { a: Point; b: Point; gap: Point } | null {
  const u = unit(s.a, s.b);
  // (within four degrees of one way - a short piece's way told no better than a fiftieth of a bond at its ends, as one traced is)
  const turned = Math.abs(cross(u, unit(t.a, t.b)));
  const oneWay = turned <= Math.max(Math.sin((4 * Math.PI) / 180), (PIECE_END_OFF * bond) / Math.min(len(s), len(t)));
  // (in heavy lines no better than half a line's width at each end - a cut end slants, and its tip is traced toward the longer side: then
  //  only where all its ends lie on the line from end to end, and no other line ends at the gap, as at an atom)
  const wide = Math.min(s.w, t.w);
  if (!oneWay && turned > wide / Math.min(len(s), len(t))) return null;
  // (on one line: the second on the first's - or, a short piece's own way carried on being no measure, its ends at the gap on the line from end to end)
  const off = (p: Point, v: Point, from: Point) => Math.abs(cross(v, { x: p.x - from.x, y: p.y - from.y }));
  const level = oneWay && off(t.a, u, s.a) <= ON_LINE * bond;
  if (!level && Math.min(len(s), len(t)) > SHORT_PIECE * bond) return null;
  // (their nearest ends, and the gap between them)
  const pairs: [Point, Point, Point, Point][] = [
    [s.a, s.b, t.a, t.b],
    [s.a, s.b, t.b, t.a],
    [s.b, s.a, t.a, t.b],
    [s.b, s.a, t.b, t.a],
  ];
  const [near0, far0, near1, far1] = pairs.reduce((p, q) => (dist(q[0], q[2]) < dist(p[0], p[2]) ? q : p));
  const through = unit(far0, far1);
  if (!level && [near0, near1].some((p) => off(p, through, far0) > (oneWay ? ON_LINE * bond : Math.max(ON_LINE * bond, ON_LINE_WIDTHS * wide)))) return null;
  if (!oneWay && all.some((o) => o !== s && o !== t && [o.a, o.b].some((p) => dist(p, near0) < 0.1 * bond || dist(p, near1) < 0.1 * bond))) return null;
  const gap = dist(near0, near1);
  // (near half a bond at most: a figure with many labels, more of its lines cut short of them than whole, has its bonds read short)
  // (wider where a double or triple bond passes in front, the gap left round all its lines)
  if (gap < 0.05 * bond || gap > GAP_ROUND_MULTIPLE * bond) return null;
  // (it must lie between them, not past one: the far ends further apart than the near ones)
  if (dist(far0, far1) < dist(near0, near1) + len(s) + len(t) - 0.01 * bond) return null;
  // (a line passing in front crosses the gap; a line that only ENDS at one of its ends - a bond meeting another at an atom - does not
  // pass across it, though it touches the gap there: it is no sign of a line cut short, and a line that does cross the gap still is.
  // Within a tenth of a bond is at that end: a couple of lines' widths, as near as bonds drawn to one atom meet)
  const m = mid(near0, near1);
  const endsAt = (o: { a: Point; b: Point }) => [near0, near1].some((p) => dist(o.a, p) < 0.1 * bond || dist(o.b, p) < 0.1 * bond);
  const crossed = [...all.filter((o) => o !== s && o !== t), ...front].filter((o) => !endsAt(o) && segmentsCross(o.a, o.b, near0, near1, m));
  if (!crossed.length) return null;
  if (gap <= GAP_ROUND * bond) return { a: far0, b: far1, gap: m };
  // (a double bond's two lines in front, side by side, and the whole no longer than a bond is drawn in a cage: a triple bond between two
  //  metals, or a metal's bond to a double bond's middle and a bond of another molecule past it, are no one line)
  const along = (o: { a: Point; b: Point }, v: { a: Point; b: Point }) =>
    Math.abs(cross(unit(o.a, o.b), unit(v.a, v.b))) < Math.sin((8 * Math.PI) / 180) && Math.abs(cross(unit(o.a, o.b), { x: v.a.x - o.a.x, y: v.a.y - o.a.y })) < 0.35 * bond;
  const double = crossed.some((o) => crossed.filter((v) => along(o, v)).length === 2);
  return double && dist(far0, far1) < 1.75 * bond ? { a: far0, b: far1, gap: m } : null;
}

/** Whether a line cut short at `p`, going on `way`, comes to the atom at `q` within a gap: `q` on its line, ahead of it. */
const onUnder = (p: Point, way: Point, q: Point, bond: number) =>
  dist(p, q) < GAP_ROUND * bond && dot(way, unit(p, q)) > 0 && Math.abs(cross(way, { x: q.x - p.x, y: q.y - p.y })) < 0.06 * bond;
/** Whether a bond passes in front of a line between its end `p` and the atom at `q`, not ending at that atom. */
const passesUnder = (o: { a: Point; b: Point }, p: Point, q: Point, bond: number) => dist(o.a, q) > 0.1 * bond && dist(o.b, q) > 0.1 * bond && segmentsCross(o.a, o.b, p, q, mid(p, q));

/** The gap left in a line where a bond passes in front of it, at the most, in bonds: round one line, and round the lines of a double or triple bond. */
const GAP_ROUND = 0.45;
const GAP_ROUND_MULTIPLE = 0.75;
/** How far a broken line's piece may have an end off the line's own way, in bonds. */
const PIECE_END_OFF = 0.02;
/** How far off one line two pieces of a broken line may be, and how long a short piece is at the most, in bonds. */
const ON_LINE = 0.03;
/** The same in widths of the line, for a short piece's ends in heavy lines (0.03 of a bond is about this much of a line a 24th of its bond wide). */
const ON_LINE_WIDTHS = 0.8;
const SHORT_PIECE = 0.3;

/** How far the middle of a wedge's wide end, cut slantwise, may be off its atom, in bonds. */
const WIDE_END_OFF = 0.4;

/** Whether the line from `p` to `q` meets the one from `a` to `b` in the middle half of that. */
function acrossMiddle(p: Point, q: Point, a: Point, b: Point): boolean {
  const of = (e: Point) => cross(unit(p, q), { x: e.x - p.x, y: e.y - p.y });
  const [da, db] = [of(a), of(b)];
  return da * db < 0 && Math.abs(da) > 0.25 * Math.abs(da - db) && Math.abs(db) > 0.25 * Math.abs(da - db);
}

/** How far a point is from a line drawn between two others. */
const offLine = (p: Point, a: Point, b: Point) => {
  const on = Math.max(0, Math.min(dist(a, b), dot(unit(a, b), { x: p.x - a.x, y: p.y - a.y })));
  return dist(p, { x: a.x + unit(a, b).x * on, y: a.y + unit(a, b).y * on });
};

/** Whether a point lies between a line's two ends, along it. */
const betweenEnds = (p: Point, a: Point, b: Point) => {
  const on = dot(unit(a, b), { x: p.x - a.x, y: p.y - a.y });
  return on > 0 && on < dist(a, b);
};

/** Whether a line passes across the gap between two points, near its middle. */
function segmentsCross(a: Point, b: Point, p: Point, q: Point, m: Point): boolean {
  const d1 = cross(unit(a, b), { x: p.x - a.x, y: p.y - a.y });
  const d2 = cross(unit(a, b), { x: q.x - a.x, y: q.y - a.y });
  if (Math.sign(d1) === Math.sign(d2)) return false;
  const along = dot(unit(a, b), { x: m.x - a.x, y: m.y - a.y });
  return along > 0 && along < dist(a, b);
}

/** How near two lines' ends lie to be drawn to one point, in bonds: a corner's lines meet there but for the rounding of a file, or of a picture traced. */
const ONE_POINT = 0.04;

const middleOf = (pts: readonly Point[]): Point => pts.reduce((p, q) => ({ x: p.x + q.x / pts.length, y: p.y + q.y / pts.length }), { x: 0, y: 0 });

/** Whether a point lies in a polygon. */
function within(p: Point, corners: readonly Point[]): boolean {
  let inside = false;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}

/** What a ring's atoms say, drawn as a circle in pieces might be. */
export const EVEN_RING = "An even ring with no label on it: read as a ring of atoms, but it may be a circle.";
/** How many sides a ring standing alone has, all alike, to be perhaps a circle's however long they are. */
const MANY_SIDES = 13;
/** The atoms, those of a ring of seven sides or more, all plain and all alike, a good deal shorter than the figure's bonds, said to be perhaps a circle's. */
function smallRounds(atoms: readonly ReadAtom[], bonds: readonly ReadBond[]): ReadAtom[] {
  const out = [...atoms];
  for (const ring of smallCycles(atoms.length, bonds)) {
    if (ring.length < 7 || ring.some((i) => atoms[i].label || atoms[i].el)) continue;
    const sides = bonds.filter((b) => ring.includes(b.a) && ring.includes(b.b));
    if (sides.length !== ring.length || sides.some((b) => b.order !== 1 || b.stereo)) continue;
    const lengths = sides.map((b) => dist(atoms[b.a], atoms[b.b]));
    const others = bonds.filter((b) => !sides.includes(b)).map((b) => dist(atoms[b.a], atoms[b.b])).sort((p, q) => p - q);
    if (!others.length || Math.max(...lengths) > 0.85 * others[others.length >> 1] || Math.max(...lengths) > 1.05 * Math.min(...lengths)) continue;
    for (const i of ring) if (!out[i].unsure?.includes(EVEN_RING)) out[i] = { ...out[i], unsure: [...(out[i].unsure ?? []), EVEN_RING] };
  }
  return out;
}

/** The rings of three to eight atoms, each by its atoms in order: the smallest through each bond. */
function smallCycles(n: number, bonds: readonly ReadBond[]): number[][] {
  const to: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    to[b.a].push(b.b);
    to[b.b].push(b.a);
  }
  const out = new Map<string, number[]>();
  for (const b of bonds) {
    const before = new Map<number, number>([[b.a, -1]]);
    let edge = [b.a];
    for (let far = 1; far < 8 && edge.length && !before.has(b.b); far++) {
      const next: number[] = [];
      for (const i of edge)
        for (const j of to[i]) {
          if (before.has(j) || (i === b.a && j === b.b)) continue;
          before.set(j, i);
          next.push(j);
        }
      edge = next;
    }
    if (!before.has(b.b)) continue;
    const ring: number[] = [];
    for (let i = b.b; i >= 0; i = before.get(i)!) ring.push(i);
    out.set([...ring].sort((p, q) => p - q).join(","), ring);
  }
  return [...out.values()];
}

/**
 * The ring a circle is drawn in where the ring is seen at a slant - a flat ring of a sandwich, its circle an ellipse - or drawn out of shape: five
 * to seven atoms round the curve, which lies wholly within them, about their middle, and fills a tenth of their space at the least.
 */
function circledRingSeen(c: Curve, atoms: readonly ReadAtom[], bonds: readonly ReadBond[], cycles: readonly number[][]): ReadBond[] | null {
  if (c.pts.length < 8) return null;
  const area = (pts: readonly Point[]) => Math.abs(pts.reduce((t, p, i) => t + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0)) / 2;
  const m = middleOf(c.pts);
  for (const ring of cycles) {
    if (ring.length < 5 || ring.length > 7) continue;
    const corners = ring.map((i) => atoms[i]);
    const at = middleOf(corners);
    const across = Math.min(...corners.map((p) => dist(p, at)));
    if (dist(m, at) > 0.3 * across || area(c.pts) < 0.1 * area(corners) || !c.pts.every((p) => within(p, corners))) continue;
    return bonds.filter((b) => ring.includes(b.a) && ring.includes(b.b));
  }
  return null;
}

/**
 * The ring a circle is drawn in - an aromatic ring drawn with its circle,
 * not its double bonds: a round closed curve, as wide as a ring's inside,
 * its middle that of five to seven atoms round it in a cycle.
 */
function circledRing(c: Curve, atoms: readonly ReadAtom[], bonds: readonly ReadBond[], bond: number): ReadBond[] | null {
  if (!c.closed || c.pts.length < 8) return null;
  const m = c.pts.reduce((p, q) => ({ x: p.x + q.x / c.pts.length, y: p.y + q.y / c.pts.length }), { x: 0, y: 0 });
  const rs = c.pts.map((p) => dist(p, m));
  const r = rs.reduce((a, b) => a + b, 0) / rs.length;
  if (r < 0.3 * bond || r > 0.8 * bond || rs.some((x) => Math.abs(x - r) > 0.15 * r)) return null;
  const round = atoms.map((a, i) => ({ i, d: dist(a, m) })).filter((a) => a.d > r && a.d < 1.15 * bond).map((a) => a.i);
  if (round.length < 5 || round.length > 7) return null;
  const inRing = new Set(round);
  const ring = bonds.filter((b) => inRing.has(b.a) && inRing.has(b.b));
  // (a cycle: each atom with two of them)
  const n = new Map<number, number>();
  for (const b of ring) {
    n.set(b.a, (n.get(b.a) ?? 0) + 1);
    n.set(b.b, (n.get(b.b) ?? 0) + 1);
  }
  return ring.length === round.length && round.every((i) => n.get(i) === 2) ? ring : null;
}
