/**
 * A drawing of many structures on its way from one shape to another - a
 * Clean up of the page, its undo - without being laid out again at each
 * frame: both ends are laid out, the one it leaves as it is drawn already
 * and the one it goes to once, and each line, wedge, cap and label goes
 * from its place in the one to its place in the other with the atoms it is
 * drawn by (`glideAt`: turned, turned over and settled with its structure).
 *
 * What answers to what is found by whose it is (lib/chem/layout2d `Whose`:
 * the same bond's, or the same atom's) and by where it would come to stand,
 * carried by its atoms: within `LEAP` of there it is the same one. What has
 * none to answer to - a double bond's second line that goes over to the
 * other side, a wedge where there was a plain bond - goes with its atoms
 * and fades, out of the one or into the other (`Layout.faint`). At the
 * start it is the drawing it leaves, to the digit, and at the end the one
 * it goes to.
 */
import { NOBODY, type Atom as LAtom, type Bond as LBond, type BondReach, type Circle, type Layout, type LayoutPart, type LineSeg, type Poly, type TextItem, type Under, type Vec2 } from "../../../../lib/chem/layout2d";
import type { LaidOut } from "../../../../lib/chem/layoutStructures";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { partsOf, type GlidePlan } from "./glide";
import { atOnce, type Steps } from "./inTurns";

/** A drawing laid out, and what it was laid out from. */
export type LaidDrawing = { atoms: readonly LAtom[]; bonds: readonly LBond[]; layout: LaidOut };

/** So many atoms and more on their way go so; fewer are laid out at each frame, each label and second line on the side it would have there. */
export const WAY_LEAST = 150;

/** As far as what is drawn may stand from where its atoms carry it and still be the same, seen at the other end. */
export const LEAP = 0.25 * NOMINAL_BOND_LENGTH;

const KINDS = ["lines", "polys", "fills", "circles", "under"] as const;
type Kind = (typeof KINDS)[number];
type Mark = LineSeg | Poly | Circle | Under;

/** How an atom goes: with which structure (0, none: it stays), about its middle, and what the turn leaves it to move. */
type Goes = { part: number; x: number; y: number; rx: number; ry: number };
/** One of the things drawn: as it is at the end - or was, going - its points, by where they begin in the way's lists, and how strong it is, from and to. */
type Drawn = { mark: Mark; was?: Mark; at: number; n: number; from: number; to: number };
type Label = { text: TextItem; atom: Goes; x0: number; y0: number; dx: number; dy: number; dx1: number; dy1: number };

export type LayoutWay = {
  end: LaidOut;
  plan: GlidePlan;
  marks: Record<Kind, (Drawn | Mark)[]>;
  /** Of each point: its structure, where it stands about its middle, what it has left to move, and where it was. */
  part: Int32Array;
  about: Float64Array;
  rest: Float64Array;
  start: Float64Array;
  labels: (Label | TextItem)[];
  parts: LayoutPart[];
  reach: { k: number; was: BondReach }[];
  levels: { level: number; end: Layout; parts: number[] }[] | null;
  /** The line widths at the start as the end's zoom has them. */
  wider: number;
};

const isDrawn = (x: Drawn | Mark): x is Drawn => "mark" in x;
const isLabel = (x: Label | TextItem): x is Label => "atom" in x && typeof x.atom === "object";

/** The points of a thing drawn. */
function pointsOf(kind: Kind, m: Mark): readonly Vec2[] {
  if (kind === "lines") return [{ x: (m as LineSeg).x1, y: (m as LineSeg).y1 }, { x: (m as LineSeg).x2, y: (m as LineSeg).y2 }];
  if (kind === "fills" || kind === "circles") return [(m as Circle).c];
  return (m as Poly).points;
}

/** The name of a bond, or of an atom, by ids. */
const named = (a: number, b: number) => Math.min(a, b) * 0x4000000 + Math.max(a, b);

/** Of a drawing, whose each thing drawn is: its name, and the atoms it goes with - told (`each`) a structure a step. */
type Of = { name: number | string; a: number; b: number };

function* whoseIn(d: LaidDrawing, kind: Kind, moves: (part: LayoutPart, at: number) => boolean, each: (m: Mark, of: Of, part: number, i: number) => void): Steps<void> {
  let from = 0;
  const list = (d.layout[kind] ?? []) as readonly Mark[];
  for (const [at, p] of (d.layout.parts ?? []).entries()) {
    const its = p.its ?? { atoms: [p.atom], bonds: [] };
    const told = kind === "lines" || kind === "polys" || kind === "fills" ? p.whose?.[kind] : undefined;
    if (moves(p, at)) {
      for (let i = from; i < p[kind]; i++) {
        const m = list[i];
        const who = told?.[i - from] ?? NOBODY;
        let of: Of;
        if (who < 0) {
          const id = d.atoms[its.atoms[-1 - who]].id;
          of = { name: named(id, id), a: id, b: id };
        } else if (who !== NOBODY && its.bonds[who] !== undefined) {
          const b = d.bonds[its.bonds[who]];
          const [a1, a2] = [d.atoms[b.a1].id, d.atoms[b.a2].id];
          of = { name: named(a1, a2), a: a1, b: a2 };
        } else {
          // (told of none: the atom's it is nearest to)
          const q = pointsOf(kind, m)[0];
          let near = Infinity;
          let id = d.atoms[p.atom].id;
          for (const k of its.atoms) {
            const r = (d.atoms[k].x - q.x) ** 2 + (d.atoms[k].y - q.y) ** 2;
            if (r < near) [near, id] = [r, d.atoms[k].id];
          }
          of = { name: (kind === "circles" && (m as Circle).key) || named(id, id), a: id, b: id };
        }
        each(m, of, at, i);
      }
      yield;
    }
    from = p[kind];
  }
}

/** Whether two things drawn are drawn alike but for where: as wide, in the same colour, of as many points. */
function alike(kind: Kind, a: Mark, b: Mark, wider: number): boolean {
  if (a.color !== b.color) return false;
  if (kind === "lines") {
    const k = ((a as LineSeg).widthPx * wider) / (b as LineSeg).widthPx;
    return k > 0.5 && k < 2;
  }
  if (kind === "polys" || kind === "under") return (a as Poly).points.length === (b as Poly).points.length;
  const k = (a as Circle).r / (b as Circle).r;
  return k > 0.5 && k < 2 && !(a as Circle).arc === !(b as Circle).arc;
}

/**
 * The way from a drawing as it is drawn (`was`) to one laid out (`end`), its
 * atoms going as `plan` has them. What of the end stays where it is is taken
 * as it is.
 */
export const wayBetween = (was: LaidDrawing, end: LaidDrawing, plan: GlidePlan): LayoutWay => atOnce(wayFound(was, end, plan));

/** `wayBetween` in steps: for a drawing whose end is made ready ahead of being gone to. */
export function* wayFound(was: LaidDrawing, end: LaidDrawing, plan: GlidePlan): Steps<LayoutWay> {
  // (each structure's turn, as it ends: a point about its middle turned and turned over)
  const turns = plan.parts.map((p) => ({ c: Math.cos(p.turn), s: Math.sin(p.turn), k: p.over ? -1 : 1, from: p.from, to: p.to }));
  const goes = new Map<number, Goes>();
  plan.parts.forEach((p, i) => {
    for (const id of p.ids) {
      const a = p.about.get(id)!;
      const r = p.rest.get(id)!;
      goes.set(id, { part: i + 1, x: a.x, y: a.y, rx: r.x, ry: r.y });
    }
  });
  const placeOf = new Map<number, LAtom>();
  for (const a of was.atoms) placeOf.set(a.id, a);
  const ends = new Map<number, LAtom>();
  const partOf = new Map<number, number>();
  for (const a of end.atoms) {
    ends.set(a.id, a);
    if (!goes.has(a.id)) goes.set(a.id, { part: 0, x: a.x, y: a.y, rx: 0, ry: 0 });
  }
  (end.layout.parts ?? []).forEach((p, at) => (p.its?.atoms ?? [p.atom]).forEach((k) => partOf.set(end.atoms[k].id, at)));
  // (an atom written into a label, or taken off: gone with the nearest of its structure still there)
  const joined = was.atoms.some((a) => !ends.has(a.id)) ? partsOf(was.atoms, was.bonds.map((b) => ({ a: was.atoms[b.a1].id, b: was.atoms[b.a2].id }))) : [];
  for (const its of joined) {
    const left = its.filter((id) => ends.has(id)).map((id) => placeOf.get(id)!);
    if (left.length === its.length || !left.length) continue;
    for (const gone of its) {
      if (ends.has(gone)) continue;
      const a = placeOf.get(gone)!;
      let near = Infinity;
      let { id } = left[0];
      for (const o of left) {
        const r = (o.x - a.x) ** 2 + (o.y - a.y) ** 2;
        if (r < near) [near, id] = [r, o.id];
      }
      const g = goes.get(id)!;
      const from = g.part ? turns[g.part - 1].from : { x: 0, y: 0 };
      goes.set(a.id, { part: g.part, x: a.x - from.x, y: a.y - from.y, rx: g.rx, ry: g.ry });
      partOf.set(a.id, partOf.get(id)!);
    }
  }
  /** How a point goes that is drawn by the bond of `a` and `b`, one or both of them: with the nearer, or with each as far as it lies along it. */
  const carried = { part: 0, rx: 0, ry: 0 };
  const carry = (a: Goes, b: Goes, pa: LAtom | undefined, pb: LAtom | undefined, q: Vec2) => {
    let t = 0;
    if (a !== b && pa && pb) {
      const [dx, dy] = [pb.x - pa.x, pb.y - pa.y];
      const d = dx * dx + dy * dy;
      if (d > 0) t = Math.max(0, Math.min(1, ((q.x - pa.x) * dx + (q.y - pa.y) * dy) / d));
    }
    if (a.part !== b.part) t = t < 0.5 ? 0 : 1;
    carried.part = t === 1 ? b.part : a.part;
    carried.rx = a.rx + (b.rx - a.rx) * t;
    carried.ry = a.ry + (b.ry - a.ry) * t;
  };
  const wider = end.layout.zoom / was.layout.zoom;
  const part: number[] = [];
  const about: number[] = [];
  const rest: number[] = [];
  const start: number[] = [];
  // (only the structures laid out with one that moves are gone through: the rest are drawn as the end has them)
  const moving = new Set((end.layout.parts ?? []).flatMap((p, at) => ((p.its?.atoms ?? [p.atom]).some((k) => goes.get(end.atoms[k].id)!.part > 0) ? [at] : [])));
  const endMoves = (_: LayoutPart, at: number) => moving.has(at);
  const wasMoves = (p: LayoutPart) => (p.its?.atoms ?? [p.atom]).some((k) => moving.has(partOf.get(was.atoms[k].id) ?? -1));
  const marks = {} as LayoutWay["marks"];
  const parts: LayoutPart[] = (end.layout.parts ?? []).map((p) => ({ ...p }));
  for (const kind of KINDS) {
    // (what is drawn at the start, by whose it is: its points, and where its atoms carry each)
    type Start = { mark: Mark; of: Of; points: readonly Vec2[]; part: number[]; ax: number[]; ay: number[]; gx: number[]; gy: number[]; strength: number; taken: boolean };
    const starts = new Map<number | string, Start[]>();
    const all: Start[] = [];
    yield* whoseIn(was, kind, wasMoves, (mark, of, _, i) => {
      const [a, b] = [goes.get(of.a), goes.get(of.b)];
      if (!a || !b) return;
      const points = pointsOf(kind, mark);
      const s: Start = { mark, of, points, part: [], ax: [], ay: [], gx: [], gy: [], strength: was.layout.faint?.[kind]?.[i] ?? 1, taken: false };
      for (const q of points) {
        carry(a, b, placeOf.get(of.a), placeOf.get(of.b), q);
        const t = carried.part ? turns[carried.part - 1] : null;
        const [ax, ay] = t ? [q.x - t.from.x, q.y - t.from.y] : [q.x, q.y];
        s.part.push(carried.part);
        s.ax.push(ax);
        s.ay.push(ay);
        // (where it would come to stand)
        s.gx.push(t ? t.to.x + t.c * ax - t.s * t.k * ay + carried.rx : ax);
        s.gy.push(t ? t.to.y + t.s * ax + t.c * t.k * ay + carried.ry : ay);
      }
      all.push(s);
      const same = starts.get(of.name);
      if (same) same.push(s);
      else starts.set(of.name, [s]);
    });
    const put = (p: number, x: number, y: number, rx: number, ry: number, sx: number, sy: number) => {
      part.push(p);
      about.push(x, y);
      rest.push(rx, ry);
      start.push(sx, sy);
    };
    // (what of the end answers to which of the start: the nearest of the same bond's or atom's, its points in the order they come nearest in)
    const answered = new Map<number, Drawn>();
    yield* whoseIn(end, kind, endMoves, (mark, of, _, i) => {
      const points = pointsOf(kind, mark);
      const n = points.length;
      let best: Start | null = null;
      let least = LEAP;
      let [first, way] = [0, 1];
      for (const s of starts.get(of.name) ?? []) {
        if (s.taken || !alike(kind, s.mark, mark, wider)) continue;
        for (const w of n > 1 ? [1, -1] : [1]) {
          for (let f = 0; f < (n > 1 && n <= 8 ? n : 1); f++) {
            const o = w === 1 ? f : (f + n - 1) % n;
            let far = 0;
            for (let j = 0; j < n && far < least; j++) {
              const k = (((o + w * j) % n) + n) % n;
              far = Math.max(far, Math.hypot(s.gx[k] - points[j].x, s.gy[k] - points[j].y));
            }
            if (far < least) [best, least, first, way] = [s, far, o, w];
          }
        }
      }
      const at = part.length;
      if (best) {
        best.taken = true;
        for (let j = 0; j < n; j++) {
          const k = (((first + way * j) % n) + n) % n;
          const p = best.part[k];
          const t = p ? turns[p - 1] : null;
          const [ax, ay] = [best.ax[k], best.ay[k]];
          const q = points[j];
          put(p, ax, ay, t ? q.x - t.to.x - (t.c * ax - t.s * t.k * ay) : q.x - ax, t ? q.y - t.to.y - (t.s * ax + t.c * t.k * ay) : q.y - ay, best.points[k].x, best.points[k].y);
        }
        answered.set(i, { mark, was: best.mark, at, n, from: best.strength, to: 1 });
        return;
      }
      const [a, b] = [goes.get(of.a)!, goes.get(of.b)!];
      for (const q of points) {
        carry(a, b, ends.get(of.a), ends.get(of.b), q);
        const t = carried.part ? turns[carried.part - 1] : null;
        // (about its middle as it was: turned back from where it ends)
        const [x, y] = t ? [q.x - t.to.x - carried.rx, q.y - t.to.y - carried.ry] : [q.x, q.y];
        const [ax, ay] = t ? [t.c * x + t.s * y, t.k * (t.c * y - t.s * x)] : [x, y];
        put(carried.part, ax, ay, carried.rx, carried.ry, (t?.from.x ?? 0) + ax, (t?.from.y ?? 0) + ay);
      }
      answered.set(i, { mark, at, n, from: 0, to: 1 });
    });
    // (what of the start has none to answer to: after its structure's own at the end)
    const going = new Map<number, Drawn[]>();
    for (const s of all) {
      if (s.taken || s.strength <= 0) continue;
      const to = partOf.get(s.of.a) ?? partOf.get(s.of.b);
      if (to == null || !moving.has(to)) continue;
      const [a, b] = [goes.get(s.of.a)!, goes.get(s.of.b)!];
      const at = part.length;
      s.points.forEach((q, k) => {
        carry(a, b, placeOf.get(s.of.a), placeOf.get(s.of.b), q);
        put(s.part[k], s.ax[k], s.ay[k], carried.rx, carried.ry, q.x, q.y);
      });
      const d: Drawn = { mark: s.mark, was: s.mark, at, n: s.points.length, from: s.strength, to: 0 };
      const here = going.get(to);
      if (here) here.push(d);
      else going.set(to, [d]);
    }
    const list = (end.layout[kind] ?? []) as readonly Mark[];
    const out: (Drawn | Mark)[] = [];
    let i = 0;
    parts.forEach((p, k) => {
      for (; i < end.layout.parts![k][kind]; i++) out.push(answered.get(i) ?? list[i]);
      for (const d of going.get(k) ?? []) out.push(d);
      p[kind] = out.length;
    });
    marks[kind] = out;
  }
  // (each label by its atom, from where it stood to where it stands from it - or as it is set at the end, where that is on another side)
  const stood = new Map<string, Vec2>();
  const nameIn = (t: TextItem, atoms: readonly LAtom[]) => {
    const a = atoms[t.atom ?? t.markOf ?? t.by?.atom ?? -1];
    return a && { a, name: `${t.beside ? "mark" : t.by ? `by${t.by.group}` : "atom"}-${a.id}` };
  };
  for (const t of was.layout.texts) {
    const of = nameIn(t, was.atoms);
    if (of) stood.set(of.name, { x: t.x - of.a.x, y: t.y - of.a.y });
  }
  const labels = end.layout.texts.map((text): Label | TextItem => {
    const of = nameIn(text, end.atoms);
    const atom = of && goes.get(of.a.id);
    if (!of || !atom?.part) return text;
    const [dx1, dy1] = [text.x - of.a.x, text.y - of.a.y];
    const then = stood.get(of.name);
    const near = then && Math.hypot(then.x - dx1, then.y - dy1) < LEAP ? then : { x: dx1, y: dy1 };
    const from = placeOf.get(of.a.id)!;
    return { text, atom, x0: from.x, y0: from.y, dx: near.x, dy: near.y, dx1, dy1 };
  });
  // (how far each bond's drawing reaches off its line, where that changes)
  const reached = new Map<number, { b: LBond; r: BondReach }>();
  was.bonds.forEach((b, k) => was.layout.reach[k] && reached.set(named(was.atoms[b.a1].id, was.atoms[b.a2].id), { b, r: was.layout.reach[k] }));
  const reach: LayoutWay["reach"] = [];
  end.bonds.forEach((b, k) => {
    const to = end.layout.reach[k];
    const from = reached.get(named(end.atoms[b.a1].id, end.atoms[b.a2].id));
    if (!to || !from || was.atoms[from.b.a1].id !== end.atoms[b.a1].id) return;
    const { r } = from;
    if (Math.abs(r.left1 - to.left1) + Math.abs(r.right1 - to.right1) + Math.abs(r.left2 - to.left2) + Math.abs(r.right2 - to.right2) > 1e-9) reach.push({ k, was: r });
  });
  const at = new Map((end.layout.parts ?? []).map((p, k) => [p.its, k]));
  const levels = end.layout.byLevel ? [...end.layout.byLevel].map(([level, l]) => ({ level, end: l, parts: (l.parts ?? []).map((p) => at.get(p.its)!) })) : null;
  return { end: end.layout, plan, marks, part: Int32Array.from(part), about: Float64Array.from(about), rest: Float64Array.from(rest), start: Float64Array.from(start), labels, parts, reach, levels, wider };
}

/** The drawing `e` of the way there, 0 to 1: what is on its way each at its place there, what stays as the end has it. */
export function layoutOnWay(way: LayoutWay, e: number): LaidOut {
  if (e >= 1) return way.end;
  const { part, about, rest, start } = way;
  // (each structure as `glideAt` has it, `e` of the way)
  const n = way.plan.parts.length + 1;
  const [c, s, q, mx, my] = [new Float64Array(n).fill(1), new Float64Array(n), new Float64Array(n).fill(1), new Float64Array(n), new Float64Array(n)];
  way.plan.parts.forEach((p, i) => {
    c[i + 1] = Math.cos(p.turn * e);
    s[i + 1] = Math.sin(p.turn * e);
    q[i + 1] = p.over ? 1 - 2 * e : 1;
    mx[i + 1] = p.from.x + (p.to.x - p.from.x) * e;
    my[i + 1] = p.from.y + (p.to.y - p.from.y) * e;
  });
  const still = e <= 0;
  const xAt = (k: number): number => {
    if (still) return start[2 * k];
    const p = part[k];
    return mx[p] + c[p] * about[2 * k] - s[p] * about[2 * k + 1] * q[p] + rest[2 * k] * e;
  };
  const yAt = (k: number): number => {
    if (still) return start[2 * k + 1];
    const p = part[k];
    return my[p] + s[p] * about[2 * k] + c[p] * about[2 * k + 1] * q[p] + rest[2 * k + 1] * e;
  };
  const faint: NonNullable<Layout["faint"]> = {};
  const drawn = <T extends Mark>(kind: Kind, make: (d: Drawn) => T): T[] => {
    const list = way.marks[kind];
    let strengths: Float32Array | undefined;
    const out = new Array<T>(list.length);
    for (let i = 0; i < list.length; i++) {
      const d = list[i];
      if (!isDrawn(d)) {
        out[i] = d as T;
        continue;
      }
      out[i] = make(d);
      const strength = d.from + (d.to - d.from) * e;
      if (strength < 1) (strengths ??= new Float32Array(list.length).fill(1))[i] = strength;
    }
    if (strengths) faint[kind] = strengths;
    return out;
  };
  const circle = (d: Drawn): Circle => {
    const m = d.mark as Circle;
    const r0 = (d.was as Circle | undefined)?.r ?? m.r;
    return { ...m, c: { x: xAt(d.at), y: yAt(d.at) }, r: r0 + (m.r - r0) * e };
  };
  const shape = (d: Drawn): Poly => {
    const points = new Array<Vec2>(d.n);
    for (let j = 0; j < d.n; j++) points[j] = { x: xAt(d.at + j), y: yAt(d.at + j) };
    return d.mark.color === undefined ? { points } : { points, color: d.mark.color };
  };
  const { end, wider } = way;
  const lines = drawn("lines", (d): LineSeg => {
    const m = d.mark as LineSeg;
    const w0 = d.was ? (d.was as LineSeg).widthPx * wider : m.widthPx;
    const w1 = d.to === 0 ? w0 : m.widthPx;
    const out: LineSeg = { x1: xAt(d.at), y1: yAt(d.at), x2: xAt(d.at + 1), y2: yAt(d.at + 1), widthPx: w0 + (w1 - w0) * e };
    if (m.color !== undefined) out.color = m.color;
    return out;
  });
  const polys = drawn("polys", shape);
  const fills = drawn("fills", circle);
  const circles = drawn("circles", circle);
  const under = end.under || way.marks.under.length ? drawn("under", (d) => shape(d) as Under) : undefined;
  const texts = way.labels.map((l): TextItem => {
    if (!isLabel(l)) return l;
    const a = l.atom;
    const p = a.part;
    const x = still ? l.x0 : mx[p] + c[p] * a.x - s[p] * a.y * q[p] + a.rx * e;
    const y = still ? l.y0 : my[p] + s[p] * a.x + c[p] * a.y * q[p] + a.ry * e;
    return { ...l.text, x: x + l.dx + (l.dx1 - l.dx) * e, y: y + l.dy + (l.dy1 - l.dy) * e };
  });
  let reach = end.reach;
  if (way.reach.length) {
    reach = reach.slice();
    for (const { k, was } of way.reach) {
      const to = end.reach[k];
      const on = (a: number, b: number) => a + (b - a) * e;
      reach[k] = { left1: on(was.left1, to.left1), right1: on(was.right1, to.right1), left2: on(was.left2, to.left2), right2: on(was.right2, to.right2) };
    }
  }
  const whole: Layout = { ...end, lines, polys, fills, circles, texts, reach, parts: way.parts, ...(under ? { under } : {}), ...(Object.keys(faint).length ? { faint } : {}) };
  delete (whole as LaidOut).byLevel;
  if (!way.levels) return whole;
  return { ...whole, byLevel: new Map(way.levels.map(({ level, end, parts }) => [level, levelOf(whole, end, parts)])) };
}

/** What of a drawing is on one level of the page: the structures `parts` of it, by their places among its parts. */
function levelOf(whole: Layout, end: Layout, at: readonly number[]): Layout {
  const out: Layout = { ...end };
  const parts = at.map((k) => ({ ...whole.parts![k] }));
  const faint: NonNullable<Layout["faint"]> = {};
  for (const kind of [...KINDS, "texts"] as const) {
    const list = whole[kind] as readonly unknown[] | undefined;
    if (!list) continue;
    const mine: unknown[] = [];
    const strong: number[] = [];
    const strengths = kind === "texts" ? undefined : whole.faint?.[kind];
    at.forEach((k, j) => {
      for (let i = k ? whole.parts![k - 1][kind] : 0; i < whole.parts![k][kind]; i++) {
        mine.push(list[i]);
        if (strengths) strong.push(strengths[i]);
      }
      parts[j][kind] = mine.length;
    });
    (out as Record<string, unknown>)[kind] = mine;
    if (strengths && kind !== "texts") faint[kind] = Float32Array.from(strong);
  }
  return { ...out, parts, reach: whole.reach, ...(Object.keys(faint).length ? { faint } : {}) };
}
