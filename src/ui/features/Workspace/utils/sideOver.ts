/**
 * The second line of a double bond that changes sides while an atom is
 * dragged: the drawing is laid out where the pointer has the atom at each
 * frame, and the line, on the other side from one to the next, goes across
 * in `DURATION.quick` as the drag goes on. It is held by the bond's own
 * measure - how far along it, how far off it - and drawn on the bond as it
 * is in that frame: the bond, and the atom under the pointer, are never late.
 * (A structure that stands goes over by utils/layoutOnWay.)
 */
import type { Layout, LineSeg, Vec2 } from "../../../../lib/chem/layout2d";
import type { LaidOut } from "../../../../lib/chem/layoutStructures";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { DURATION, easeOut } from "../../../theme/motion";
import type { LaidDrawing } from "./layoutOnWay";

const OVER_MS = DURATION.quick * 1000;
/** A line further off its bond than it was by this has gone to another side, or to its middle: more than a bond turning takes it. */
const LEAPT = 0.04 * NOMINAL_BOND_LENGTH;

/** The end of a line on its bond: how far along, as a share of it, and how far off. */
type End = { t: number; o: number };
type Pair = [[End, End], [End, End]];
type Double = { ends: Pair; lines: [number, number]; fills: number[]; a: Vec2; b: Vec2 };

/** The double bonds of the structures of `d` not in `known`, each by its atoms: its two lines, by the bond's own measure, and the caps on them. */
function doublesIn(d: LaidDrawing, known: WeakSet<object>): Map<string, Double> {
  const out = new Map<string, Double>();
  let [line, fill] = [0, 0];
  for (const p of d.layout.parts ?? []) {
    if (p.whose && p.its && !known.has(p.whose)) {
      const of = new Map<number, number[]>();
      p.whose.lines.forEach((k, i) => void (k >= 0 && (of.get(k) ?? of.set(k, []).get(k)!).push(line + i)));
      const caps = new Map<number, number[]>();
      p.whose.fills.forEach((k, i) => void (k >= 0 && (caps.get(k) ?? caps.set(k, []).get(k)!).push(fill + i)));
      for (const [k, its] of of) {
        const b = d.bonds[p.its.bonds[k]];
        if (its.length !== 2 || b?.order !== 2) continue;
        const [p1, p2] = [d.atoms[b.a1], d.atoms[b.a2]];
        const [dx, dy] = [p2.x - p1.x, p2.y - p1.y];
        const long = Math.hypot(dx, dy);
        if (!(long > 1e-6)) continue;
        const on = (x: number, y: number): End => ({ t: ((x - p1.x) * dx + (y - p1.y) * dy) / (long * long), o: ((y - p1.y) * dx - (x - p1.x) * dy) / long });
        const ends = its.map((i) => [on(d.layout.lines[i].x1, d.layout.lines[i].y1), on(d.layout.lines[i].x2, d.layout.lines[i].y2)]) as Pair;
        out.set(`${p1.id}-${p2.id}`, { ends, lines: its as [number, number], fills: caps.get(k) ?? [], a: p1, b: p2 });
      }
    }
    [line, fill] = [p.lines, p.fills];
  }
  return out;
}

/** How far off its bond a line is, at its middle. */
const off = ([p, q]: [End, End]) => (p.o + q.o) / 2;
/** `was` in the order, and each line from the end, that `now` has its own in: the line that stays nearest is the same one, so that the bond's own line stands and the other goes across. */
function answering(was: Pair, now: Pair): Pair {
  const far = (p: Pair) => [Math.abs(off(p[0]) - off(now[0])), Math.abs(off(p[1]) - off(now[1]))].sort((a, b) => a - b);
  const other: Pair = [was[1], was[0]];
  const [[a, b], [c, d]] = [far(other), far(was)];
  // (both as near: the one whose other line has less far to go)
  return (a < c - 1e-6 || (a < c + 1e-6 && b < d - 1e-6) ? other : was).map((l, i) => (l[0].t < l[1].t === now[i][0].t < now[i][1].t ? l : [l[1], l[0]])) as Pair;
}

export class SideOver {
  private known = new WeakSet<object>();
  /** Each double bond as it was last laid out, and those on their way: from what, and since when. */
  private last: Map<string, Double> | null = null;
  private over = new Map<string, { from: Pair; since: number }>();

  /** Whether any line is on its way: another frame is wanted. */
  get busy(): boolean {
    return this.over.size > 0;
  }

  /** No atom dragged any more. */
  end(): void {
    if (!this.last) return;
    this.last = null;
    this.over.clear();
    this.known = new WeakSet();
  }

  /** What is drawn at `now` (ms) of `laid`, laid out where the drag has it; `before`, what was drawn as the drag began. */
  drawn(laid: LaidDrawing, before: LaidDrawing | null, now: number): LaidOut {
    const last = (this.last ??= before ? doublesIn(before, this.known) : new Map<string, Double>());
    for (const [name, d] of doublesIn(laid, this.known)) {
      const was = last.get(name);
      if (was) {
        const from = answering(this.at(name, was.ends, now), d.ends);
        if (answering(was.ends, d.ends).some((l, i) => Math.abs(off(l) - off(d.ends[i])) > LEAPT)) this.over.set(name, { from, since: now });
        else if (this.over.has(name)) this.over.get(name)!.from = answering(this.over.get(name)!.from, d.ends);
      }
      last.set(name, d);
    }
    for (const p of laid.layout.parts ?? []) if (p.whose) this.known.add(p.whose);
    for (const [name, { since }] of this.over) if (now - since >= OVER_MS || !last.has(name)) this.over.delete(name);
    if (!this.over.size) return laid.layout;
    const { layout } = laid;
    const moved = new Map<object, LineSeg | (typeof layout.fills)[number]>();
    for (const name of this.over.keys()) {
      const d = last.get(name)!;
      const [dx, dy] = [d.b.x - d.a.x, d.b.y - d.a.y];
      const long = Math.hypot(dx, dy);
      const place = ({ t, o }: End): Vec2 => ({ x: d.a.x + dx * t - (dy / long) * o, y: d.a.y + dy * t + (dx / long) * o });
      this.at(name, d.ends, now).forEach(([p, q], i) => {
        const l = layout.lines[d.lines[i]];
        const [s, e] = [place(p), place(q)];
        moved.set(l, { ...l, x1: s.x, y1: s.y, x2: e.x, y2: e.y });
        for (const k of d.fills) {
          const { c } = layout.fills[k];
          if (Math.hypot(c.x - l.x1, c.y - l.y1) < 1e-6) moved.set(layout.fills[k], { ...layout.fills[k], c: s });
          else if (Math.hypot(c.x - l.x2, c.y - l.y2) < 1e-6) moved.set(layout.fills[k], { ...layout.fills[k], c: e });
        }
      });
    }
    const put = <L extends Layout>(l: L): L => ({ ...l, lines: l.lines.map((x) => (moved.get(x) as LineSeg) ?? x), fills: l.fills.map((x) => (moved.get(x) as typeof x) ?? x) });
    return { ...put(layout), ...(layout.byLevel ? { byLevel: new Map([...layout.byLevel].map(([k, l]) => [k, put(l)])) } : {}) };
  }

  /** The two lines of the bond `name`, laid out as `to`, as they are drawn at `now`. */
  private at(name: string, to: Pair, now: number): Pair {
    const o = this.over.get(name);
    if (!o) return to;
    const e = easeOut(Math.min(1, Math.max(0, now - o.since) / OVER_MS));
    const mix = (a: End, b: End): End => ({ t: a.t + (b.t - a.t) * e, o: a.o + (b.o - a.o) * e });
    return o.from.map((l, i) => [mix(l[0], to[i][0]), mix(l[1], to[i][1])]) as Pair;
  }
}
