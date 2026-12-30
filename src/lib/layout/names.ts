/**
 * Where a name's letters lie - a label that is not an element's symbol:
 * OTBS, NHBz, PPh3 - as the drawing sets them (lib/chem/layout2d), for the
 * drawing itself and for the layout, which makes room for them (metrics).
 *
 * A name's first unit sits on its atom and the rest follows it, read
 * outward from its bond: leftward from a lone bond coming in from the
 * right (IUPAC GR-2.3.3, GR-2.1.6: TBSO), rightward otherwise. A lone bond within 35
 * degrees of upright may be read either way, and is read the way that has
 * more room - as a chemist writes OAc or AcO under a ring as there is
 * space - the usual way where both have as much.
 */
import { ELEMENTS } from "../chem/elements";
import type { Edge } from "./rings";
import * as ownMath from "../ownMath";

export type Box = { x0: number; x1: number; y0: number; y1: number };

const ELEMENT_SYMBOLS = new Set(ELEMENTS.map((e) => e.symbol));

/** Whether a label is a name - an abbreviation, a formula - rather than an element's symbol. */
export const isName = (el: string) => el !== "*" && !ELEMENT_SYMBOLS.has(el);

/**
 * Set after a group's label that is also an element's symbol - Pr, propyl's; Ac, acetyl's; Ts, Fm, At - where the drawing holds it as the
 * group (the maintainer, 2026-10-10 and 2026-11-16: a typed Pr is propyl; a file's, a SMILES's or 3D's Pr is praseodymium): the label so
 * marked is no element's symbol, so that every reader of elements takes it for the name it is (`isName`), never for the element. A
 * word joiner: no letter, nothing drawn, no width (`nameBox`). It is for the readers alone: it never reaches a text a person reads or a
 * file keeps - a formula, a message, a saved drawing - which write the label as it is.
 */
export const HELD_NAME = "\u2060";

/** A group's label, held as the group, as the readers of elements are given it: the label itself where it is no element's symbol. */
export const heldName = (label: string) => (ELEMENT_SYMBOLS.has(label) ? label + HELD_NAME : label);

/** A bond within this of straight up or down (its sine) is read rightward, the usual way; within */
export const BAND = ownMath.sin((10 * Math.PI) / 180);
/** this, either way, as there is room. */
const UPRIGHT = ownMath.sin((35 * Math.PI) / 180);

/** How far the line over or under a label's symbol is from it, in bond lengths: its H's, and a group's (NMOM on two lines). */
const LINE_APART = 0.6;

/**
 * The H a name writes next after its atom's `symbol`, with their count, where more follows them: the H of CHOH and CHPh, the H2 of SiH2Me. On
 * two lines they stay beside that atom, and what follows them stands on the other line: CH and OH, never C and HOH. None where the name is an
 * atom and its H alone (CH2: under or over it, IUPAC GR-2.1.7), nor where another symbol begins with that letter (SHgMe's mercury; the s of
 * CHsBu is sec-butyl's). The one reading of it, for the drawing (lib/chem/layout2d) and the layout.
 */
export function hydrogensNext(el: string, symbol: string): { letter: string; count: string } | null {
  const m = /^([HD])(\d*)(?:([a-z]+)(.)|(?=[A-Z(]))/.exec(el.slice(symbol.length));
  if (!m || (m[3] && !m[2] && m[4] !== "-" && m[3] !== "s" && ELEMENT_SYMBOLS.has(m[1] + m[3]))) return null;
  return { letter: m[1], count: m[2] };
}

/**
 * How near level a bond may leave an atom, in radians, and leave the H beside its symbol clear on that side: nearer, it runs along the H. From
 * here on the letters of every style lie clear of it, a symbol of one letter's (measured: from 21 to 25 degrees), and a seven-membered ring's
 * bond, 25.7 degrees off, and a chain's, 30, leave that side clear.
 */
const H_BESIDE_CLEAR = (25 * Math.PI) / 180;

/**
 * Which side of its symbol the H of a name on two lines goes (`hydrogensNext`): after it where that side is clear of its bonds (`ways`, unit
 * vectors), else before it, else neither - on the other line with the rest, as an H alone does. `lies`: whether it would lie on a line there,
 * where that is known. The one rule of it, for the drawing and the layout.
 */
export function hydrogenBeside(ways: readonly { x: number; y: number }[], lies: (side: "after" | "before") => boolean = () => false): "after" | "before" | null {
  const clear = (side: "after" | "before") => clearOf(ways, side === "after" ? 1 : -1, 0) >= H_BESIDE_CLEAR && !lies(side);
  return clear("after") ? "after" : clear("before") ? "before" : null;
}

/**
 * Where the letters of a name on two lines lie from its atom, in bond lengths: its atom's symbol on the atom - the N of NMOM, with the H of
 * CHPh beside it as its bonds, `ways`, leave room (`hydrogenBeside`) - and the rest on the line `above` or `below` it, its first letter over
 * or under the symbol's.
 */
export function twoLineBoxes(el: string, line: "above" | "below", ways: readonly { x: number; y: number }[]): { symbol: Box; rest: Box } {
  const symbol = ELEMENT_SYMBOLS.has(el.slice(0, 2)) ? 2 : 1;
  const y = line === "above" ? LINE_APART : -LINE_APART;
  const next = hydrogensNext(el, el.slice(0, symbol));
  const side = next && hydrogenBeside(ways);
  const h = next && side ? 0.42 + 0.28 * next.count.length : 0;
  return {
    symbol: { x0: -0.25 - (side === "before" ? h : 0), x1: 0.25 + 0.42 * (symbol - 1) + (side === "after" ? h : 0), y0: -0.3, y1: 0.3 },
    // (its letters after the first two of the row's, or the first of them: half a letter of it before the atom)
    rest: { x0: -0.25, x1: Math.max(0.25, lettersAfter(el) - 0.42 * (symbol - 1) - h - 0.17), y0: y - 0.3, y1: y + 0.3 },
  };
}

/**
 * Where a name's letters lie from its atom, in bond lengths, running
 * `left` or right: its first unit on the atom, the rest after it; a letter
 * about 0.42 of a bond across, a count's digit 0.28, its line 0.6 high.
 * With a `line` set by hand, the box round both its lines, its bonds leaving it `ways` (`twoLineBoxes`).
 */
export function nameBox(el: string, left: boolean, line?: "above" | "below", ways: readonly { x: number; y: number }[] = []): Box {
  if (line) {
    const { symbol, rest: over } = twoLineBoxes(el, line, ways);
    return { x0: Math.min(symbol.x0, over.x0), x1: Math.max(symbol.x1, over.x1), y0: Math.min(symbol.y0, over.y0), y1: Math.max(symbol.y1, over.y1) };
  }
  const rest = lettersAfter(el);
  return left ? { x0: -0.25 - rest, x1: 0.25, y0: -0.3, y1: 0.3 } : { x0: -0.25, x1: 0.25 + rest, y0: -0.3, y1: 0.3 };
}

/** How far a name's letters after its first reach, in bond lengths: each name's kept, read of every drawing it is in. */
function lettersAfter(el: string): number {
  let rest = afterFirst.get(el);
  if (rest === undefined) afterFirst.set(el, (rest = [...el.slice(1)].reduce((t, ch) => t + (ch === HELD_NAME ? 0 : /[0-9]/.test(ch) ? 0.28 : 0.42), 0)));
  return rest;
}
const afterFirst = new Map<string, number>();

/** How far past a box's side a segment lies clear of it without more ado: above what rounding makes of one that touches it. */
const CLEAR = 1e-9;

/** Whether the segment from `p` to `q` passes through a box. */
export function segmentMeetsBox(p: { x: number; y: number }, q: { x: number; y: number }, b: Box): boolean {
  // (clear of it on one side: most are)
  if (Math.max(p.x, q.x) < b.x0 - CLEAR || Math.min(p.x, q.x) > b.x1 + CLEAR || Math.max(p.y, q.y) < b.y0 - CLEAR || Math.min(p.y, q.y) > b.y1 + CLEAR) return false;
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  for (const [u, v] of [
    [-dx, p.x - b.x0],
    [dx, b.x1 - p.x],
    [-dy, p.y - b.y0],
    [dy, b.y1 - p.y],
  ]) {
    if (u === 0) {
      if (v < 0) return false;
      continue;
    }
    const t = v / u;
    if (u < 0) t0 = Math.max(t0, t);
    else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * How deep an atom at `p` is in a name's letters, or as far short of them
 * as it is clear (negative): a labelled atom's own letters and a space
 * beside them reckoned, a bare carbon by its bonds' meeting. `L` is the
 * bond length.
 */
export function atomDepth(box: Box, p: { x: number; y: number }, labelled: boolean, L: number): number {
  const room = (labelled ? 0.45 : 0.1) * L;
  return Math.min(p.x - box.x0 + room, box.x1 + room - p.x, p.y - box.y0 + 0.1 * L, box.y1 + 0.1 * L - p.y);
}

/** The paper between two lines of letters, one over the other, in bond lengths: less, and they read as touching (taxol's AcO on its OBz). */
const LINE_SPACE = 0.25;

/** How deep two names' letters are in each other, a space beside them and a line's space between their lines reckoned, or how far apart (negative). */
export function boxesDepth(a: Box, b: Box, L: number): number {
  return Math.min(
    Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + 0.2 * L,
    Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + LINE_SPACE * L,
  );
}

export type NameGeometry = {
  x: readonly number[];
  y: readonly number[];
  edges: readonly Edge[];
  elements: readonly string[];
  /** Each atom's H not drawn as atoms: a label's, written beside or under its symbol (OH), in a name's way as much as the symbol is. */
  hydrogens?: readonly number[];
  /** Which way each atom's label reads where its one bond is upright, where it is put to (lib/chem/layout2d `Atom.reads`): HO or OH. */
  reads?: readonly (LabelSide | undefined)[];
  /** The side each atom's label runs to where the chemist set it (lib/chem/layout2d `Atom.labelSide`): over the bonds, and over `reads`. */
  sides?: readonly (LabelSide | undefined)[];
};

/**
 * The side a label runs to from its atom, set by the chemist: to the left (HO, MeO, HOH2C), to the right (OH, OMe,
 * CH2OH), or - a label's H, or the group of an atom written with what it carries, NMOM - on a line above or below its symbol.
 * Unset, the bonds decide.
 */
export type LabelSide = "left" | "right" | "above" | "below";

/** Every side a label can be set to run to, left and right first. */
export const LABEL_SIDES: readonly LabelSide[] = ["left", "right", "above", "below"];

/** How near a bond may come to the way a label's side runs, in degrees, and leave it free: nearer, the label would sit on it. */
export const LABEL_SIDE_CLEAR_DEG = 45;

/**
 * Whether the side of a label's symbol a label may run to - its row beside it, or over or under it - is free of its bonds (`ways`, unit vectors): none of them leaves within
 * `LABEL_SIDE_CLEAR_DEG` of that way. The test of a side set by hand (lib/chem/layout2d `labelSidesFree`), and of the way the
 * layout puts a label to read (`Atom.reads`): its H on that side where it is free, else as its bonds give it (`hydrogenSpot`).
 */
export function rowSideFree(ways: readonly { x: number; y: number }[], side: LabelSide): boolean {
  const clear = ownMath.cos((LABEL_SIDE_CLEAR_DEG * Math.PI) / 180) - 1e-9;
  const s = side === "left" || side === "below" ? -1 : 1;
  return ways.every((w) => (side === "left" || side === "right" ? w.x : w.y) * s < clear);
}

/**
 * Where the drawing sets a labelled atom's H, from the atom, in bond
 * lengths, given the ways its bonds leave it (unit vectors): beside the
 * symbol on the side its bonds leave free - OH, or HO where they leave to
 * the right - or under it (over it) where they leave on both sides and
 * that line is clearer of them than the row beside it. (The
 * font is 0.69 of a bond: an H beside its symbol is half a bond off, one
 * under it 0.6.)
 */
export function hydrogenSpot(ways: readonly { x: number; y: number }[], side?: LabelSide): { x: number; y: number } {
  // (the side the chemist set: there, whatever the bonds)
  if (side) return side === "left" ? { x: -0.5, y: 0 } : side === "right" ? { x: 0.5, y: 0 } : { x: 0, y: side === "above" ? LINE_APART : -LINE_APART };
  const band = ownMath.sin((10 * Math.PI) / 180);
  const sx = ways.reduce((sum, w) => sum + w.x, 0);
  const sy = ways.reduce((sum, w) => sum + w.y, 0);
  if (ways.some((w) => w.x < -band) && ways.some((w) => w.x > band)) {
    // (and only where that line is clearer of the bonds than the row beside
    // the symbol, as the drawing sets it - else on the row's clearer side)
    if (!rowClearer(ways)) return { x: 0, y: sy >= 0 ? -0.6 : 0.6 };
    return { x: clearRowSide(ways) === "before" ? -0.5 : 0.5, y: 0 };
  }
  return { x: sx > ownMath.hypot(sx, sy) * band ? -0.5 : 0.5, y: 0 };
}

/** How far, in radians, an atom's bonds leave the way `v` (a unit vector) clear: the angle to the nearest. */
function clearOf(ways: readonly { x: number; y: number }[], vx: number, vy: number): number {
  return Math.min(...ways.map((w) => ownMath.acos(Math.max(-1, Math.min(1, w.x * vx + w.y * vy)))));
}

/**
 * Whether a label's bonds come in from the right, so that it is read
 * outward from them, leftward (IUPAC GR-2.1.6: TBSO): `ways`, from the
 * label to each atom it is bonded to, all of them together past the label
 * band's 10 degrees from upright, and none leaving to the left. One bond:
 * that bond more than 10 degrees right of upright. The one test of a
 * label's side - the page's names here, and every reader of a label as it
 * is drawn.
 */
export function bondsFromRight(ways: readonly { x: number; y: number }[]): boolean {
  const unit = ways.map((w) => {
    const l = ownMath.hypot(w.x, w.y) || 1;
    return { x: w.x / l, y: w.y / l };
  });
  const sum = unit.reduce((t, w) => ({ x: t.x + w.x, y: t.y + w.y }), { x: 0, y: 0 });
  return unit.length > 0 && !unit.some((w) => w.x < -BAND) && sum.x > ownMath.hypot(sum.x, sum.y) * BAND;
}

/**
 * How much clearer of an atom's bonds the row beside its symbol must be than
 * the line above or below it before its H leaves that line for the row: as
 * the label band elsewhere (10 degrees). Nearer even, the H stays stacked,
 * as it always was - so that a bond turned through where the two are alike
 * does not send the H from one to the other and back.
 */
export const ROW_BAND = (10 * Math.PI) / 180;

/**
 * Whether an atom's H, its bonds leaving it on both sides (`ways`, unit
 * vectors), goes on the row beside its symbol rather than stacked above or
 * below it: where the row is clearer of the bonds than that line, by more
 * than `ROW_BAND` - two bonds nearly in a line, steep (tetrodotoxin's
 * guanidine NH).
 */
export function rowClearer(ways: readonly { x: number; y: number }[]): boolean {
  const stacked = Math.max(clearOf(ways, 0, 1), clearOf(ways, 0, -1));
  const row = Math.max(clearOf(ways, 1, 0), clearOf(ways, -1, 0));
  return row > stacked + ROW_BAND;
}

/**
 * Which side of its symbol an H on the row goes (`rowClearer`): the side
 * clearer of the bonds - after the symbol, NH, or before it, HN - and, the
 * two alike (bonds in a line), after it, always. Before, the side was the
 * one the bonds' sum leaned from, which for three bonds spread evenly
 * (a borate's BH-) could be a bond's own way, and for two in a line was
 * decided by rounding.
 */
export function clearRowSide(ways: readonly { x: number; y: number }[]): "after" | "before" {
  return clearOf(ways, -1, 0) > clearOf(ways, 1, 0) + 1e-6 ? "before" : "after";
}


/**
 * Each name in a drawing, by its atom: which way its letters run, and
 * where they lie. Each is set the usual way first; then each that may be
 * read either way, in turn, is turned where the other way runs into fewer
 * atoms, bonds and names. `L` is the bond length.
 */
export function namesLaid(g: NameGeometry, L: number): Map<number, { left: boolean; box: Box }> {
  const out = new Map<number, { left: boolean; box: Box }>();
  // (most drawings have none)
  if (!g.elements.some(isName)) return out;
  const n = g.x.length;
  const next: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of g.edges) {
    next[a].push(b);
    next[b].push(a);
  }
  const labelled = (a: number) => g.elements[a] !== "C" && g.elements[a] !== "*";
  const place = (a: number, left: boolean, line?: "above" | "below", ways?: readonly { x: number; y: number }[]) => {
    const b = nameBox(g.elements[a], left, line, ways);
    return { left, box: { x0: g.x[a] + b.x0 * L, x1: g.x[a] + b.x1 * L, y0: g.y[a] + b.y0 * L, y1: g.y[a] + b.y1 * L } };
  };
  const either: number[] = [];
  for (let a = 0; a < n; a++) {
    if (!isName(g.elements[a])) continue;
    const one = next[a].length === 1 ? next[a][0] : -1;
    const d = one >= 0 ? { x: g.x[one] - g.x[a], y: g.y[one] - g.y[a] } : null;
    const len = d ? ownMath.hypot(d.x, d.y) || 1 : 1;
    // (read outward from its bonds where they come in from the right - all of them together, none leaving to the left: one
    // bond, or a ring's atom on its left side)
    const ways = next[a].map((b) => {
      const w = { x: g.x[b] - g.x[a], y: g.y[b] - g.y[a] };
      const l = ownMath.hypot(w.x, w.y) || 1;
      return { x: w.x / l, y: w.y / l };
    });
    // (the side the chemist set, whatever the bonds: left or right, or the group of an atom on a line above or below it)
    const side = g.sides?.[a];
    if (side) {
      out.set(a, place(a, side === "left", side === "above" || side === "below" ? side : undefined, ways));
      continue;
    }
    const fromRight = bondsFromRight(ways);
    out.set(a, place(a, fromRight));
    // (its one bond upright: either way reads - the way it is put to read, else the way that runs into less, below)
    if (d && Math.abs(d.x) <= len * UPRIGHT) {
      const put = g.reads?.[a];
      if (put) out.set(a, place(a, put === "left"));
      else either.push(a);
    }
  }
  // (each label's H, where the drawing sets it)
  const spots: { x: number; y: number }[] = [];
  for (let b = 0; b < n; b++) {
    if (!labelled(b) || isName(g.elements[b]) || !((g.hydrogens?.[b] ?? 0) > 0) || !next[b].length) continue;
    const ways = next[b].map((c) => {
      const d = ownMath.hypot(g.x[c] - g.x[b], g.y[c] - g.y[b]) || 1;
      return { x: (g.x[c] - g.x[b]) / d, y: (g.y[c] - g.y[b]) / d };
    });
    const side = g.sides?.[b];
    const spot = hydrogenSpot(ways, side);
    // (a label put to read one way, its H on the row on that side where that is free of its bonds: HO, or OH; NH, or HN)
    const put = g.reads?.[b];
    const h = !side && put && rowSideFree(ways, put) ? hydrogenSpot(ways, put) : spot;
    spots.push({ x: g.x[b] + h.x * L, y: g.y[b] + h.y * L });
  }
  const runsInto = (a: number, box: Box) => {
    let count = 0;
    for (let b = 0; b < n; b++) {
      if (b === a || next[a].includes(b) || out.has(b)) continue;
      if (atomDepth(box, { x: g.x[b], y: g.y[b] }, labelled(b), L) > 0) count++;
    }
    for (const h of spots) if (atomDepth(box, h, true, L) > 0) count++;
    for (const [p, q] of g.edges) {
      if (p === a || q === a) continue;
      if (segmentMeetsBox({ x: g.x[p], y: g.y[p] }, { x: g.x[q], y: g.y[q] }, box)) count++;
    }
    for (const [o, other] of out) if (o !== a && boxesDepth(box, other.box, L) > 0) count++;
    return count;
  };
  for (const a of either) {
    const now = out.get(a)!;
    const turned = place(a, !now.left);
    if (runsInto(a, turned.box) < runsInto(a, now.box)) out.set(a, turned);
  }
  return out;
}
