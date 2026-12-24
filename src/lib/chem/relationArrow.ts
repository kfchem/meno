/**
 * How an arrow between atoms is laid (docs/EDITOR-2D.md, *Arrows between
 * atoms*): an arc from one atom - a bare vertex, a label, the H written in a
 * label, a drawn H - to another, standing clear of the drawing, by the rules
 * below. Each rule is also a pure check on a laid arc, so that a test can ask
 * it of any drawing. L is the style's bond length, em the labels' size.
 *
 * - R1 Tips in clear paper. A tip stops `TIP_LABEL_CLEAR` em past the ink of
 *   a label, `TIP_BARE_CLEAR` L from a bare vertex, whether or not it has a
 *   head; no bond's line and no other label's box lies within `HEAD_ROOM` em
 *   of a head's outline.
 * - R2 The tip comes from outside. The last tenth of the arc reaches an H -
 *   drawn, or written in a label - from the half plane away from its own
 *   bond (and from the rest of the label). Any other atom is reached from
 *   that half plane or from a wide gap between its bonds (`OPEN_GAP` or
 *   more, as below a chair's middle atom), never along one of its bonds
 *   (`OFF_BOND`): a methyl's tip from beside it, not from behind it.
 * - R3 The arc stays off the skeleton. Where an arc crossing no bond and no
 *   label exists within three times the straight distance, that one is taken.
 * - R4 The outer side. Of the sides that pass R3, the one enclosing fewer
 *   atoms between arc and straight line; equal, the better arc (shorter and
 *   clearer); equal, anticlockwise from the lower id. A side chosen by hand
 *   overrules this.
 * - R5 Height. The arc rises 0.2 to 0.5 of the straight distance, unless R3
 *   needs more.
 * - R6 Crossing only when forced: one bond, near its middle (0.3 to 0.7 along
 *   it), at 60 degrees or more, never a label or an atom.
 * - R7 Several arrows. Two arcs do not cross unless their ends alternate;
 *   nested arcs keep 0.3 L apart; two tips on one end meet it 25 degrees
 *   apart or more.
 * - R8 The written H. An end at the H's written in a label is the H letter's
 *   own box, not the element's (`writtenH`).
 * - R9, R10 are the page's and the pictures' (the same laying, from the same
 *   drawing, at any zoom).
 *
 * Pure: no DOM, no Tauri, no network.
 */
import { labelFont, letterPlaces } from "./labelFonts";
import { isTail, placeLabel, type LabelSet, type TextItem } from "./layout2d";
import { linkParts, pointAt, pushMeasures, type PushMeasures, type PushScene, type PushShape } from "./pushArrow";
import type { DrawingStyle } from "./style";

type P = { x: number; y: number };

const sub = (a: P, b: P): P => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: P, b: P): P => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: P, k: number): P => ({ x: a.x * k, y: a.y * k });
const len = (a: P) => Math.hypot(a.x, a.y);
const unit = (a: P): P => {
  const l = len(a);
  return l > 1e-12 ? mul(a, 1 / l) : { x: 1, y: 0 };
};
const left = (a: P): P => ({ x: -a.y, y: a.x });
const dot = (a: P, b: P) => a.x * b.x + a.y * b.y;
const cross = (a: P, b: P) => a.x * b.y - a.y * b.x;
const turn = (a: P, angle: number): P => ({ x: a.x * Math.cos(angle) - a.y * Math.sin(angle), y: a.x * Math.sin(angle) + a.y * Math.cos(angle) });
const DEG = Math.PI / 180;
/** The angle between two directions, 0 to pi. */
const apart = (a: P, b: P) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b)))));

/** How thick an arrow between atoms' line is, and how big its heads, beside an electron-pushing arrow's: a little thinner. */
export const LINK_WEIGHT = 0.75;
/** R1: how far past a label's ink a tip stops, in ems - wider than an electron-pushing arrow's 0.15, whose head points into
 * a bond or a pair: this one stops short of a letter, and at 0.15 its head's wing all but met the letter's corner. */
export const TIP_LABEL_CLEAR = 0.25;
/** R1: how far from a bare vertex a tip stops, in bonds (an electron-pushing arrow's 0.12, widened as `TIP_LABEL_CLEAR` is);
 * and how near the arc comes to any other atom. */
export const TIP_BARE_CLEAR = 0.18;
/** R1: how far a head keeps from any bond's line and any other label's box, in ems (an electron-pushing arrow's). */
export const HEAD_ROOM = 0.15;
/** R5: the least and the most an arc rises, a share of the straight distance between its ends. */
const RISE_LOW = 0.2;
const RISE_HIGH = 0.5;
/** R5: the height an arc is drawn to where nothing asks for another - the middle of R5's span, well clear of its ends. */
const RISE_BEST = 0.33;
/** R3: the longest an arc is, against the straight distance. */
const LONGEST = 3;
/** R7: how far apart nested arcs keep, in bonds; how far apart two tips on one end meet it. */
const NESTED_APART = 0.3;
const TIPS_APART = 25 * DEG;
/** R2: an atom other than an H is also reached from a gap between its bonds this wide or wider... */
const OPEN_GAP = 140 * DEG;
/** ...and from no nearer to one of its bonds than this. */
const OFF_BOND = 50 * DEG;
/** How near the drawing an arc comes before it is no longer comfortably clear of it, in bonds. */
const COMFORT = 0.42;

/** The measures `style` gives an arrow between atoms, with a bond `bondLength` long: an electron-pushing arrow's, its line and head `LINK_WEIGHT` of them. */
export function linkMeasures(style: DrawingStyle, bondLength: number): PushMeasures {
  const m = pushMeasures(style, bondLength);
  return { ...m, thickness: m.thickness * LINK_WEIGHT, headLength: m.headLength * LINK_WEIGHT, headWidth: m.headWidth * LINK_WEIGHT };
}

/**
 * An end as the drawing has it: its atom's id (R4's last tie); where it is -
 * its atom, or the middle of the H written in its label (R8); its atom; how
 * far from there its tip stops toward a direction (R1); and which ways its
 * own bonds - and, for a written H, the rest of its label - leave it (R2).
 */
export type LinkEndAt = { id: number; at: P; atom: P; clear: (toward: P) => number; away: readonly P[]; open?: boolean };

/** An arc laid already: points along it, and where its two ends are. */
export type LinkLaid = { pts: readonly P[]; ends: readonly [P, P] };

/** What an arc keeps clear of: an electron-pushing arrow's scene - bonds, labels, atoms - and the arcs laid before it (R7). */
export type LinkScene = PushScene & { links?: readonly LinkLaid[] };

/** How an arc is drawn, for its heads' room: its measures, the labels' size, and which ends have heads. */
export type LinkLook = { m: PushMeasures; em: number; heads: readonly [boolean, boolean] };

/** Points along a cubic, `n` steps. */
function along(c: Pick<PushShape, "start" | "c1" | "c2" | "end">, n: number): P[] {
  return Array.from({ length: n + 1 }, (_, i) => pointAt(c, i / n));
}

/** Where two segments cross: the share along the first and along the second, or null. */
function crossAt(a: P, b: P, c: P, d: P): { s: number; t: number } | null {
  const r = sub(b, a);
  const q = sub(d, c);
  const den = cross(r, q);
  if (Math.abs(den) < 1e-15) return null;
  const s = cross(sub(c, a), q) / den;
  const t = cross(sub(c, a), r) / den;
  return s > 0 && s < 1 && t > 0 && t < 1 ? { s, t } : null;
}

/** How far a point is from a segment. */
function toSegment(p: P, a: P, b: P): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  const t = l2 > 1e-24 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  return len(sub(p, add(a, mul(ab, t))));
}

/** How far a point is from a box: nothing inside it. */
function toBox(p: P, b: { min: P; max: P }): number {
  const dx = Math.max(b.min.x - p.x, 0, p.x - b.max.x);
  const dy = Math.max(b.min.y - p.y, 0, p.y - b.max.y);
  return Math.hypot(dx, dy);
}

const inBox = (p: P, b: { min: P; max: P }) => p.x > b.min.x && p.x < b.max.x && p.y > b.min.y && p.y < b.max.y;
const same = (a: P, b: P) => len(sub(a, b)) < 1e-6;

/** Whether `p` is inside a closed outline. */
function inside(p: P, poly: readonly P[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

// --- the rules as checks ------------------------------------------------------------------------------------------

/**
 * R2: the half plane an end is reached from - the direction it faces, away from the middle of its own ways out - or
 * null where those ways leave it all round (a branch), and any side does.
 */
export function facing(away: readonly P[]): P | null {
  const sum = away.reduce((s, u) => add(s, unit(u)), { x: 0, y: 0 });
  return len(sum) > 0.2 ? unit(mul(sum, -1)) : null;
}

/** R2: the gap between an end's bonds that the way `u` lies in - how wide, and how far `u` is from its nearer side - or null with none. */
function gapOf(away: readonly P[], u: P): { wide: number; off: number } | null {
  if (!away.length) return null;
  const angle = (v: P) => Math.atan2(v.y, v.x);
  const a = angle(u);
  let before = Infinity;
  let after = Infinity;
  for (const w of away) {
    const d = (((angle(w) - a) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    after = Math.min(after, d);
    before = Math.min(before, 2 * Math.PI - d);
  }
  return { wide: before + after, off: Math.min(before, after) };
}

/** R2: whether an atom other than an H may be reached the way `u`, out from it: off its bonds, in a wide gap between them. */
function inOpenGap(e: Pick<LinkEndAt, "away" | "open">, u: P, off: number): boolean {
  if (!e.open) return false;
  const g = gapOf(e.away, u);
  return !g || (g.wide >= OPEN_GAP - 1e-9 && g.off >= off - 1e-9);
}

/**
 * R2: whether the last tenth of an arc (its end `which`, 0 its start) reaches its end from the half plane away from the
 * end's own bonds - or, an atom other than an H, from a wide gap between them, off them.
 */
export function fromOutside(shape: Pick<PushShape, "start" | "c1" | "c2" | "end">, end: Pick<LinkEndAt, "at" | "away" | "open">, which: 0 | 1): boolean {
  const face = facing(end.away);
  if (!face) return true;
  for (let i = 0; i <= 10; i++) {
    const p = pointAt(shape, which ? 1 - i / 100 : i / 100);
    const v = sub(p, end.at);
    if (dot(v, face) >= -1e-9) continue;
    // (bending, its last tenth may come a little nearer a bond than it left)
    if (inOpenGap(end, v, OFF_BOND - 20 * DEG)) continue;
    return false;
  }
  return true;
}

/**
 * R3, R6: each bond's line an arc crosses - which, how far along it, and at what angle (0 to 90 degrees). An arc crosses
 * where its points go from one side of the bond to the other; a point exactly on the bond - the middle of an arc laid
 * evenly over it - is on neither, and the arc crosses there if it goes on to the other side. A bond's very end is the
 * bond's: an arc through an atom crosses the bonds there.
 */
export function crossingsOf(pts: readonly P[], segments: readonly (readonly [P, P])[]): { bond: number; along: number; angle: number }[] {
  const out: { bond: number; along: number; angle: number }[] = [];
  segments.forEach(([u, v], k) => {
    const way = sub(v, u);
    /** The last point to one side of the bond, and one on its line since. */
    let from: { p: P; side: number } | null = null;
    let on: P | null = null;
    for (const p of pts) {
      const side = cross(way, sub(p, u));
      if (side === 0) {
        on = p;
        continue;
      }
      if (from && side > 0 !== from.side > 0) {
        const at = on ?? add(from.p, mul(sub(p, from.p), from.side / (from.side - side)));
        const t = dot(sub(at, u), way) / dot(way, way);
        const a = apart(sub(p, from.p), way);
        if (t > -1e-9 && t < 1 + 1e-9) out.push({ bond: k, along: t, angle: Math.min(a, Math.PI - a) });
      }
      from = { p, side };
      on = null;
    }
  });
  return out;
}

/** R3, R6: the labels' boxes an arc runs into, by their place in the list. */
export function labelsEntered(pts: readonly P[], boxes: readonly { min: P; max: P }[]): number[] {
  return boxes.flatMap((b, k) => (pts.some((p) => inBox(p, b)) ? [k] : []));
}

/** R4: how many of `atoms` lie between an arc and the straight line between its ends' atoms. */
export function enclosedBy(pts: readonly P[], a: P, b: P, atoms: readonly P[]): number {
  const poly = [a, ...pts, b];
  return atoms.filter((p) => !same(p, a) && !same(p, b) && inside(p, poly)).length;
}

/** R5: how far an arc stands off the straight line between its ends' atoms, on its side (the most), and which side: 1 left of the way from the first to the second, -1 right. */
export function riseOf(pts: readonly P[], a: P, b: P): { rise: number; side: 1 | -1 } {
  const n = unit(left(sub(b, a)));
  let most = 0;
  for (const p of pts) {
    const o = dot(sub(p, a), n);
    if (Math.abs(o) > Math.abs(most)) most = o;
  }
  return { rise: Math.abs(most), side: most >= 0 ? 1 : -1 };
}

/** R7: whether two arcs cross. */
export function arcsCross(p: readonly P[], q: readonly P[]): boolean {
  for (let i = 1; i < p.length; i++) for (let j = 1; j < q.length; j++) if (crossAt(p[i - 1], p[i], q[j - 1], q[j])) return true;
  return false;
}

/** R7: whether two arcs' ends alternate - the straight lines between them cross - so that the arcs may. */
export function endsAlternate(a: readonly [P, P], b: readonly [P, P]): boolean {
  return !!crossAt(a[0], a[1], b[0], b[1]);
}

/** R7: how near two arcs come, away from any end they share (beyond `skip` of it). */
export function arcsApart(p: readonly P[], q: readonly P[], shared: readonly P[], skip: number): number {
  let least = Infinity;
  for (const x of p) {
    if (shared.some((s) => len(sub(x, s)) < skip)) continue;
    for (let j = 1; j < q.length; j++) least = Math.min(least, toSegment(x, q[j - 1], q[j]));
  }
  return least;
}

/** The way an arc leaves its end `which` (0 its start), out from the end along its last stretch. */
export function tipWay(shape: Pick<PushShape, "start" | "c1" | "c2" | "end">, which: 0 | 1): P {
  return which ? unit(sub(pointAt(shape, 0.97), shape.end)) : unit(sub(pointAt(shape, 0.03), shape.start));
}

/**
 * R1: how near the drawing an arc's heads come - the least room between each head's outline (or, an end with none,
 * its line's end) and any bond's line or any label's box but its own end's - and how far each tip stands from its end,
 * against what its end keeps clear (`clear`). In the drawing's units.
 */
export function tipRoom(
  shape: Pick<PushShape, "start" | "c1" | "c2" | "end">,
  ends: readonly [LinkEndAt, LinkEndAt],
  scene: Pick<PushScene, "segments" | "boxes">,
  look: LinkLook,
): { head: number; tips: [number, number] } {
  const { line, heads } = linkParts(shape, look.heads, "full", look.m);
  const t = look.m.thickness / 2;
  // (a headless end: its line's end, as wide as the line)
  const outlines: { pts: P[]; pad: number; end: 0 | 1 }[] = [];
  let k = 0;
  if (look.heads[1]) outlines.push({ pts: heads[k++], pad: 0, end: 1 });
  else outlines.push({ pts: [line.end], pad: t, end: 1 });
  if (look.heads[0]) outlines.push({ pts: heads[k++], pad: 0, end: 0 });
  else outlines.push({ pts: [line.start], pad: t, end: 0 });
  let head = Infinity;
  for (const o of outlines) {
    const own = ends[o.end].atom;
    for (const p of o.pts) {
      for (const [u, v] of scene.segments) head = Math.min(head, toSegment(p, u, v) - o.pad);
      for (const b of scene.boxes) if (!(b.at && same(b.at, own))) head = Math.min(head, toBox(p, b) - o.pad);
    }
  }
  const tip = (which: 0 | 1) => {
    const e = ends[which];
    const p = which ? shape.end : shape.start;
    const u = unit(sub(p, e.at));
    return len(sub(p, e.at)) - e.clear(u);
  };
  return { head, tips: [tip(0), tip(1)] };
}

// --- the written H -------------------------------------------------------------------------------------------------

/**
 * R8: the H's written in a label (OH, NH2, CH3), as an arrow comes to them: the middle of the H letter, how far its
 * ink reaches from there (left, right, up, down), and which ways the rest of the label - its symbol, a count after the
 * H - lies from it. Null where the label writes no H beside its symbol.
 */
export function writtenH(t: TextItem, fontSize: number, set: LabelSet): { at: P; box: { left: number; right: number; top: number; bottom: number }; away: P[] } | null {
  const font = labelFont(set.fontFamily);
  const anchor = t.anchorRun ?? 0;
  const runs = t.runs ?? [{ text: t.text }];
  const glyphs: { ch: string; run: number; pts: P[] }[] = [];
  for (const [k, run] of placeLabel(t, fontSize, set).entries()) {
    if (run.mark || isTail(runs, k, anchor)) continue;
    const places = letterPlaces(font, run.text);
    for (const [i, ch] of [...run.text].entries()) {
      const pen = run.x + places[i] * run.size;
      const pts = font.hull(ch).map((p) => ({ x: pen + p.x * run.size, y: run.y + p.y * run.size }));
      if (pts.length) glyphs.push({ ch, run: k, pts });
    }
  }
  // (the H nearest its symbol, not of the symbol's own run)
  const symbol = glyphs.filter((g) => g.run === anchor);
  if (!symbol.length) return null;
  const middle = (pts: readonly P[]) => {
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  };
  const s = middle(symbol.flatMap((g) => g.pts));
  const hs = glyphs.filter((g) => g.run !== anchor && g.ch === "H");
  if (!hs.length) return null;
  const h = hs.reduce((b, g) => (len(sub(middle(g.pts), s)) < len(sub(middle(b.pts), s)) ? g : b));
  const at = middle(h.pts);
  const xs = h.pts.map((p) => p.x - at.x);
  const ys = h.pts.map((p) => p.y - at.y);
  const box = { left: -Math.min(...xs), right: Math.max(...xs), top: Math.max(...ys), bottom: -Math.min(...ys) };
  // (the rest of the label: its symbol, and each letter or figure after the H that is near it)
  const away = [sub(s, at), ...glyphs.filter((g) => g !== h && g.run !== anchor && len(sub(middle(g.pts), at)) < 1.2 * fontSize).map((g) => sub(middle(g.pts), at))];
  return { at, box, away: away.filter((u) => len(u) > 1e-9).map(unit) };
}

/** How far from the middle of a box its edge is toward `u`, and `pad` past it. */
export function boxClear(box: { left: number; right: number; top: number; bottom: number }, pad: number): (u: P) => number {
  return (u: P) => {
    const tx = u.x > 1e-9 ? box.right / u.x : u.x < -1e-9 ? box.left / -u.x : Infinity;
    const ty = u.y > 1e-9 ? box.top / u.y : u.y < -1e-9 ? box.bottom / -u.y : Infinity;
    return Math.min(tx, ty) + pad;
  };
}

// --- laying -------------------------------------------------------------------------------------------------------

/**
 * R2: whether an arc may leave an end the way `u`: into the half plane it faces - no nearer its edge than 10 degrees,
 * so that the arc's last tenth, bending, stays in it - and not within 30 degrees of its own bonds; or, an atom other
 * than an H, into a wide gap between its bonds, `OFF_BOND` off them.
 */
function allowed(e: LinkEndAt, u: P): boolean {
  if (inOpenGap(e, u, OFF_BOND)) return true;
  const face = facing(e.away);
  return !(face && dot(u, face) < Math.sin(10 * DEG) - 1e-9) && e.away.every((w) => apart(u, w) >= 30 * DEG - 1e-9);
}

/** The ways an arc could leave an end (`allowed`): about the way it faces, every `step` degrees either side - with none faced, about `fallback`. */
function waysOut(e: LinkEndAt, fallback: P, step: number): P[] {
  const base = facing(e.away) ?? fallback;
  const out: P[] = [];
  for (let a = -180 + step; a <= 180 + 1e-9; a += step) {
    const u = turn(base, a * DEG);
    if (allowed(e, u)) out.push(u);
  }
  return out;
}

/** Of a scene, what lies within `r` of a box: all else is too far to count against an arc in it. */
function nearBox(scene: LinkScene, box: { min: P; max: P }, r: number): LinkScene {
  const x0 = box.min.x - r;
  const y0 = box.min.y - r;
  const x1 = box.max.x + r;
  const y1 = box.max.y + r;
  const inside = (p: P) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1;
  return {
    segments: scene.segments.filter(([u, v]) => Math.max(u.x, v.x) >= x0 && Math.min(u.x, v.x) <= x1 && Math.max(u.y, v.y) >= y0 && Math.min(u.y, v.y) <= y1),
    boxes: scene.boxes.filter((b) => b.max.x >= x0 && b.min.x <= x1 && b.max.y >= y0 && b.min.y <= y1),
    atoms: scene.atoms.filter(inside),
    links: (scene.links ?? []).filter((l) => l.pts.some(inside)),
  };
}

function boundsOf(pts: readonly P[]): { min: P; max: P } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { min: { x: x0, y: y0 }, max: { x: x1, y: y1 } };
}

/** How an arc sits: what it must not do (R3, R6 - counted apart, `hard`), the atoms it encloses (R4), and the rest as one cost. */
type Sitting = { hard: number; enclosed: number; cost: number };

/**
 * How an arc sits among what `scene` holds, its ends `a` and `b`: the bonds it crosses - near their middle and
 * steeply, or not (R6) - the labels and atoms it runs into, the atoms it encloses (R4); and, as a cost, how near it
 * comes to the drawing (R1's heads, and comfortably clear elsewhere), how it rises (R5), how long it is (R3), how it
 * bends - one way, never at a corner - and how it lies by the arcs laid before it (R7). Past `limit`, it says so there.
 */
function sitting(shape: PushShape, pts: readonly P[], a: LinkEndAt, b: LinkEndAt, scene: LinkScene, look: LinkLook, limit: number): Sitting {
  const L = look.m.bondLength;
  const d = Math.max(len(sub(b.at, a.at)), 1e-9);
  let hard = 0;
  let cost = 0;
  // R3, R6: the bonds it crosses - forced, near the middle and steeply
  for (const x of crossingsOf(pts, scene.segments)) {
    hard += 1;
    if (x.along < 0.3 || x.along > 0.7 || x.angle < 60 * DEG) cost += 2;
  }
  // (never a label - its own end's is where its tip stops past - or an atom it does not end at)
  hard += 2 * labelsEntered(pts, scene.boxes).length;
  const ownAtoms = [a.atom, b.atom];
  for (const p of scene.atoms) {
    if (ownAtoms.some((o) => same(o, p))) continue;
    if (pts.some((q) => len(sub(q, p)) < TIP_BARE_CLEAR * L)) hard += 2;
  }
  // R2: from outside, at both ends
  if (!fromOutside(shape, a, 0)) hard += 1;
  if (!fromOutside(shape, b, 1)) hard += 1;
  // R3: no longer than three times the straight distance
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += len(sub(pts[i], pts[i - 1]));
  if (length > LONGEST * d) hard += 1;
  const sat = { hard, enclosed: 0, cost: 0 };
  if (hard * 100 > limit) return { ...sat, cost: Infinity };
  // R4: the atoms between it and the straight line
  const enclosed = enclosedBy(pts, a.atom, b.atom, scene.atoms);
  // R1: its heads clear of every bond's line and every other label's box
  const room = tipRoom(shape, [a, b], scene, look);
  const need = HEAD_ROOM * look.em;
  if (room.head < need) cost += 4 * Math.min(1, (need - room.head) / need);
  // comfortably clear of the drawing all along - away from its tips, where it is as near its own ends as R1 sets
  const ownSegments = (p: P) => scene.segments.filter(([u, v]) => same(u, p) || same(v, p));
  const ownA = ownSegments(a.atom);
  const ownB = ownSegments(b.atom);
  const C = COMFORT * L;
  let close = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const nearA = len(sub(p, a.at)) < 0.5 * L;
    const nearB = len(sub(p, b.at)) < 0.5 * L;
    let least = Infinity;
    for (const s of scene.segments) {
      if ((nearA && ownA.includes(s)) || (nearB && ownB.includes(s))) continue;
      least = Math.min(least, toSegment(p, s[0], s[1]));
    }
    for (const bx of scene.boxes) {
      if (bx.at && ((nearA && same(bx.at, a.atom)) || (nearB && same(bx.at, b.atom)))) continue;
      least = Math.min(least, toBox(p, bx));
    }
    if (least < C) close += (1 - least / C) ** 2;
  }
  cost += (8 * close) / pts.length;
  // R5: how high it stands
  const { rise } = riseOf(pts, a.at, b.at);
  const r = rise / d;
  cost += 6 * (Math.max(0, RISE_LOW - r) + Math.max(0, r - RISE_HIGH)) + 2 * Math.abs(r - RISE_BEST);
  // (and no longer than it needs: R4's shorter arc)
  cost += 0.5 * (length / d - 1);
  // (one way round - an arc, never an S - and never at a corner)
  let leftward = 0;
  let rightward = 0;
  let tightest = Infinity;
  for (let i = 2; i < pts.length; i++) {
    const u = sub(pts[i - 1], pts[i - 2]);
    const v = sub(pts[i], pts[i - 1]);
    const t = apart(u, v);
    if (t > 1e-6) tightest = Math.min(tightest, (len(u) + len(v)) / 2 / t);
    if (cross(u, v) > 0) leftward += t;
    else rightward += t;
  }
  cost += 3 * Math.max(0, Math.min(leftward, rightward) - 6 * DEG) + 4 * Math.max(0, 1 - tightest / (0.22 * L));
  // (and bending evenly, as an arc of a circle does - not straight legs with a bend at the top)
  const turned = leftward + rightward;
  // (never more than R5's height asks: an arc that must turn round an end is not sent far out to be rounder)
  if (turned > 20 * DEG && Number.isFinite(tightest)) cost += Math.min(1, 0.8 * Math.max(0, length / turned / tightest - 1.3));
  // R7: the arcs laid before it
  for (const o of scene.links ?? []) {
    const shared = [a.at, b.at].filter((p) => o.ends.some((q) => same(p, q)));
    if (!endsAlternate([a.at, b.at], o.ends) && arcsCross(pts, o.pts)) cost += 20;
    const gap = arcsApart(pts, o.pts, shared, 0.6 * L);
    // (a tenth to spare: the arcs are measured here at their samples, not all along)
    const keep = 1.1 * NESTED_APART * L;
    if (gap < keep) cost += 4 * (1 - gap / keep);
    for (const s of shared) {
      const mine = same(s, a.at) ? tipWay(shape, 0) : tipWay(shape, 1);
      const theirs = same(s, o.ends[0]) ? unit(sub(o.pts[1], o.pts[0])) : unit(sub(o.pts[o.pts.length - 2], o.pts[o.pts.length - 1]));
      if (apart(mine, theirs) < TIPS_APART) cost += 10;
    }
  }
  return { hard, enclosed, cost };
}

/** Whether one sitting is better than another: fewer things it must not do; then, between sides, fewer atoms enclosed; then less cost. */
function better(x: Sitting, y: Sitting, sides: boolean): boolean {
  if (x.hard !== y.hard) return x.hard < y.hard;
  if (sides && x.enclosed !== y.enclosed) return x.enclosed < y.enclosed;
  return x.cost < y.cost - 1e-9;
}

/** How far out an arc's handles reach, a share of the straight distance at each end: low to high, even and not. */
const REACHES: readonly (readonly [number, number])[] = [
  [0.3, 0.3],
  [0.45, 0.45],
  [0.65, 0.65],
  [0.9, 0.9],
  [1.3, 1.3],
  [1.8, 1.8],
  [0.4, 0.8],
  [0.8, 0.4],
];

/**
 * The arc from `a` to `b` (docs/EDITOR-2D.md, *Arrows between atoms*): on the side `side` of the line from `a` to `b`
 * where one is chosen, else on the side R4 picks; of the ways it could leave each end (R2) and how far out, the one
 * that sits best (`sitting`). A cubic from tip to tip, each tip clear of its end (R1). Null where its ends are one place.
 */
export function linkShape(a: LinkEndAt, b: LinkEndAt, scene: LinkScene, look: LinkLook, side?: 1 | -1): { shape: PushShape; side: 1 | -1 } | null {
  const chord = sub(b.at, a.at);
  const d = len(chord);
  if (d < 1e-9) return null;
  const L = look.m.bondLength;
  // (everything near enough to count against any arc tried)
  const reach = Math.max(1.4 * d, 2 * L);
  const near = nearBox(scene, boundsOf([a.at, b.at]), reach);
  const sides: (1 | -1)[] = side ? [side] : [1, -1];
  const bestOf = (s: 1 | -1) => {
    const n = mul(unit(left(chord)), s);
    const ok = (u: P) => dot(u, n) >= -0.26;
    const tryOne = (uA: P, uB: P, kA: number, kB: number, best: { sat: Sitting; shape: PushShape; uA: P; uB: P; k: readonly [number, number] } | null) => {
      const start = add(a.at, mul(uA, a.clear(uA)));
      const end = add(b.at, mul(uB, b.clear(uB)));
      const shape: PushShape = { start, c1: add(start, mul(uA, kA * d)), c2: add(end, mul(uB, kB * d)), end, dots: [] };
      // (on its side: its middle there)
      if (dot(sub(pointAt(shape, 0.5), a.at), n) <= 0) return best;
      const pts = along(shape, 32);
      const sat = sitting(shape, pts, a, b, near, look, best ? best.sat.hard * 100 + 99 : Infinity);
      return !best || better(sat, best.sat, false) ? { sat, shape, uA, uB, k: [kA, kB] as const } : best;
    };
    let best: { sat: Sitting; shape: PushShape; uA: P; uB: P; k: readonly [number, number] } | null = null;
    // (first every 30 degrees; then about the best, every 10)
    const coarseA = waysOut(a, n, 30).filter(ok);
    const coarseB = waysOut(b, n, 30).filter(ok);
    for (const uA of coarseA.length ? coarseA : waysOut(a, n, 15).filter(ok))
      for (const uB of coarseB.length ? coarseB : waysOut(b, n, 15).filter(ok)) for (const [kA, kB] of REACHES) best = tryOne(uA, uB, kA, kB, best);
    if (!best) return null;
    const found = best;
    const fineA = [-10, 0, 10].map((t) => turn(found.uA, t * DEG)).filter((u) => ok(u) && allowed(a, u));
    const fineB = [-10, 0, 10].map((t) => turn(found.uB, t * DEG)).filter((u) => ok(u) && allowed(b, u));
    for (const uA of fineA) for (const uB of fineB) for (const f of [0.8, 1, 1.25]) best = tryOne(uA, uB, found.k[0] * f, found.k[1] * f, best);
    return best;
  };
  const found = sides.flatMap((s) => {
    const best = bestOf(s);
    return best ? [{ sat: best.sat, shape: best.shape, side: s }] : [];
  });
  // (a side by hand where no arc can come - below two H's drawn up, each reached only from above - gives way: the arrow is laid as
  // Meno lays it, never lost)
  if (side && !found.length) return linkShape(a, b, scene, look);
  if (found.length < 2) return found[0] ? { shape: found[0].shape, side: found[0].side } : null;
  const [x, y] = found;
  // (the two sides alike, within a little: anticlockwise from the lower id - the arc on the right of the way from it)
  const alike = x.sat.hard === y.sat.hard && x.sat.enclosed === y.sat.enclosed && Math.abs(x.sat.cost - y.sat.cost) < 0.05;
  const anticlockwise: 1 | -1 = a.id <= b.id ? -1 : 1;
  const chosen = alike ? (x.side === anticlockwise ? x : y) : better(x.sat, y.sat, true) ? x : y;
  return { shape: chosen.shape, side: chosen.side };
}

/** Points along a laid arc, as the arcs laid after it keep clear of it (R7). */
export function laidOf(shape: PushShape, ends: readonly [P, P]): LinkLaid {
  return { pts: along(shape, 24), ends };
}
