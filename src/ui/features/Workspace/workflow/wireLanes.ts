/** How a workflow's wires are led past one another and eased as what they join moves, and the room a card's parts take on the glass: asked by what draws a workflow alone. Where a set, a step and a wire are is `look`'s, which the page keeps. */
import { PX, PORT_PAGE_PX, PORT_SHARE, BETWEEN, type Pt, type Side, WIRE_ROOM, DENSE, type WireEnds, lengthOf, byTurn, type Run, laneKey, nearWire, rounded } from "./look";

/** drei's Html, drawing a pixel as `PX` world units (it draws one as distanceFactor / 400). */
export const HTML_DISTANCE = PX * 400;

/**
 * Whether a port at `p` lies under a step's card opened over the rest
 * (`card`, its frame on the page): its circle, `r` across from its middle,
 * reaching inside it. Such a port is not drawn - the card is over it, and
 * takes the press - though the ports lie over all else.
 */
export function underCard(p: { x: number; y: number }, card: { x0: number; x1: number; y0: number; y1: number } | null, r: number): boolean {
  return !!card && p.x + r > card.x0 && p.x - r < card.x1 && p.y + r > card.y0 && p.y - r < card.y1;
}

export const onLayer = (x: number, y: number, above = false): { position: "absolute"; left: number; top: number; zIndex?: number } => ({
  position: "absolute",
  left: x / PX,
  top: -y / PX,
  ...(above ? { zIndex: 1 } : {}),
});

/**
 * The card just shut, kept over the others while it shrinks back (`ms`,
 * `DURATION.base`) rather than dropped under the card below mid-way: told
 * each card opened in turn (`open`), it says which card is shutting
 * (`onShutting`) - null once that one is down.
 */
export function shuttingCard(onShutting: (id: number | null) => void, ms: number): (open: number | null) => void {
  let was: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (open) => {
    if (open === was) return;
    const shut = was;
    was = open;
    clearTimeout(timer);
    onShutting(shut);
    if (shut != null) timer = setTimeout(() => onShutting(null), ms);
  };
}

/**
 * How large a port is, in the screen's pixels - it is laid out in them,
 * the page's layer's scale (`--scale`, Workflow2D) undone on it (Port): its
 * size on the page (`PORT_PAGE_PX`), so it grows and shrinks with the page,
 * but no more than `PORT_SHARE` of its set's or card's height (`of`, page
 * px) - at every zoom, scaled with the page as everything on it is: round, a ring a pixel thick - or a fifth of
 * it across, where it is that small - or filled, as its state says (the
 * maintainer, 2026-10-28: zoomed out, ports were far too big for their
 * sets; 2026-11-11: zoomed in, far too small).
 */
export function portSize(of?: number): string {
  const onPage = Math.min(PORT_PAGE_PX, of != null && of > 0 ? of * PORT_SHARE : Infinity);
  return `calc(var(--scale, 1) * ${onPage.toFixed(2)}px)`;
}
export const TABLE_COLUMN_GAP_PX = 16;
/** What a large result set of structures drawn says inside its frame, in px: how many, and that they are on no page. */
export const SUMMARY_PX = { w: 240, h: 64 };

/**
 * How many points a wire through `pts` is drawn through at `zoom` (screen
 * pixels to a page unit): about one every 3 screen pixels of it, and every
 * 2 degrees it turns - 48 at the least, 800 at the most.
 */
export function pointsFor(pts: readonly Pt[], zoom: number): number {
  let turn = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
    const b = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
    let t = Math.abs(b - a);
    if (t > Math.PI) t = 2 * Math.PI - t;
    turn += t;
  }
  return Math.min(800, Math.max(48, Math.ceil((lengthOf(pts) * zoom) / 3 + (turn * 180) / Math.PI / 2)));
}

/**
 * Time to work wires out in, frame by frame: `ms` of each - the rest left
 * for drawing them. Each frame is said as it begins (`frame`), by its time
 * as the drawing has it, the same for all that is done in it. What waits
 * for time is served the longest waiting first, so that none waits behind
 * others for ever.
 */
export class FrameBudget {
  private at: number | undefined;
  private used = 0;
  /** What waits for time, by who waits - in the order they came: the longest waiting first. */
  private readonly line = new Map<object, () => void>();
  constructor(private readonly ms: number) {}
  /** The frame at `at` begun - its time given anew - where it is not the one begun already. */
  frame(at: number): void {
    if (at === this.at) return;
    this.at = at;
    this.used = 0;
  }
  /** Whether there is time left in this frame. */
  left(): boolean {
    return this.used < this.ms;
  }
  /** `ms` of this frame's time spent. */
  spend(ms: number): void {
    this.used += ms;
  }
  /** How many wait. */
  get waiting(): number {
    return this.line.size;
  }
  /** `who` waits for time, to be served by `serve` - in its place, where it waits already. */
  wait(who: object, serve: () => void): void {
    if (!this.line.has(who)) this.line.set(who, serve);
  }
  /** `who` no longer waits. */
  leave(who: object): void {
    this.line.delete(who);
  }
  /** Those waiting served, the longest waiting first, while this frame has time. */
  serve(): void {
    for (const [who, serve] of this.line) {
      if (!this.left()) return;
      this.line.delete(who);
      serve();
    }
  }
}

/**
 * How far a wire's shape moved from `from` to `to` - the same number of
 * points - its ends aside: each point's move less its ends' moves, eased
 * from the one end's into the other's along it. A wire dragged by its end
 * moves none; one gone round something else now, as far as that.
 */
export function shapeMoved(from: readonly Pt[], to: readonly Pt[]): number {
  let most = 0;
  for (let i = 0; i < to.length; i++) {
    const r = offEnds(from, to, i);
    most = Math.max(most, Math.hypot(r.x, r.y));
  }
  return most;
}

/**
 * A wire on its way from `from` to `to` - the same number of points - `k`
 * of the way (0 to 1): its ends where `to`'s are, always, so that a wire
 * never comes away from its port; the rest `k` of the way from where it was
 * - its ends' moves taken with it - to where it goes.
 */
export function wireToward(from: readonly Pt[], to: readonly Pt[], k: number): Pt[] {
  return to.map((pt, i) => {
    const r = offEnds(from, to, i);
    return { x: pt.x - (1 - k) * r.x, y: pt.y - (1 - k) * r.y };
  });
}

/** How far a wire's point `i` moved from `from` to `to` less its ends' moves, eased from the one into the other by how far along it is. */
function offEnds(from: readonly Pt[], to: readonly Pt[], i: number): Pt {
  const n = to.length - 1;
  const s = n > 0 ? i / n : 0;
  const ex = (to[0].x - from[0].x) * (1 - s) + (to[n].x - from[n].x) * s;
  const ey = (to[0].y - from[0].y) * (1 - s) + (to[n].y - from[n].y) * s;
  return { x: to[i].x - from[i].x - ex, y: to[i].y - from[i].y - ey };
}

/**
 * A wire as drawn (Workflow2D `useEasedPoints`): where it is to be - and
 * where its shape changed by more than `jump` at once (it went round
 * something else now, or its ends came to be one above the other), eased
 * there from where it was over `ms` with `ease`, its ends where they are to
 * be all the way (`wireToward`). Worked out for the moment it is drawn at,
 * from where it is to be then: never from where it was to be a frame
 * before, so that it is never drawn off its ports, however slow the
 * frames, or however late what was worked out for them.
 */
export class WireEasing {
  private from: { pts: readonly Pt[]; at: number } | null = null;
  private was: readonly Pt[] | null = null;
  private shown: readonly Pt[] | null = null;
  constructor(
    private readonly ms: number,
    private readonly ease: (u: number) => number,
  ) {}
  /** Whether it is on its way. */
  get going(): boolean {
    return this.from !== null;
  }
  /** Its points drawn at `now` (ms), on their way to `target` - eased where its shape moved further than `jump` at once. */
  at(target: readonly Pt[], jump: number, now: number): readonly Pt[] {
    if (this.was !== target) {
      // (as many points as it is drawn through now: where that changed - zoomed, or grown - what it is eased from spread over as many)
      const spread = (pts: readonly Pt[]) => (pts.length === target.length ? pts : byTurn(pts, target.length - 1));
      const going = this.from;
      if (going) this.from = { pts: spread(going.pts), at: going.at };
      else if (this.shown) {
        const prior = spread(this.shown);
        this.from = shapeMoved(prior, target) > jump ? { pts: prior, at: now } : null;
      }
      this.was = target;
    }
    const f = this.from;
    const u = f ? Math.min(1, (now - f.at) / this.ms) : 1;
    if (u >= 1) this.from = null;
    this.shown = f && u < 1 ? wireToward(f.pts, target, this.ease(u)) : target;
    return this.shown;
  }
}

/**
 * How far apart wires running side by side are kept (`wireLanes`): half a
 * bond, as the page draws it - the room a wire keeps from a frame
 * (`BETWEEN`, docs/LOOK.md *Room*), so that two wires side by side read
 * as two at any zoom, as a wire beside a frame does, never as one line
 * drawn double.
 */
export const WIRE_LANE = BETWEEN;

/** Further than any page reaches, in page units: where the order of lanes is measured from (`wireLanes`). */
const FAR = 1e7;

/**
 * Wires going round (`WireRouted` `corners`) moved apart where they would
 * run on one another: each straight run up or down, or across, that runs
 * within a lane's width (`WIRE_LANE`) of another wire's, along the same
 * stretch, is given a lane of its own, the lanes at least `WIRE_LANE` apart
 * and as near where they ran as that lets them be - as far as half a bond
 * from every frame of `frames` lets them (`BETWEEN`), and no further than
 * halfway to the corners either side, so that a wire keeps its way. A
 * wire's first and last runs, into its ends, are never moved: its ends are
 * where they were, and others take lanes beside them. The order of the
 * lanes is by where each turns in and out of them - one turning off to a
 * side the nearer that side the later it turns in, or the sooner it turns
 * out - so that wires in a lane cross each other no more than they must;
 * and by the order the wires are given, where that says nothing. Where
 * there is no room for lanes so far apart, they are left as they ran.
 * Moving some into lanes may bring them alongside others: those are then
 * given lanes together, three times at most. A wire `held` - one not on a
 * card being dragged - is held where it is given there, others put in
 * lanes beside it. A wire that would come nearer a frame than its way
 * (`ways`) went - its turn under a frame's corner - is taken only as far
 * into its lane as keeps that room, else left as its way went. The
 * corners of each wire, as many as it had.
 */
export function wireLanes(ways: readonly (readonly Pt[])[], frames: readonly Side[], held: readonly (readonly Pt[] | null | undefined)[] = []): Pt[][] {
  // (each wire from where it is held, else from its way)
  const wires = ways.map((c, w) => held[w] ?? c);
  const runs: Run[] = [];
  wires.forEach((c, w) => {
    for (let i = 0; i + 1 < c.length; i++) {
      const [a, b] = [c[i], c[i + 1]];
      const dir = Math.abs(a.x - b.x) < 1e-9 ? "v" : Math.abs(a.y - b.y) < 1e-9 ? "h" : null;
      if (!dir) continue;
      const along = (pt: Pt) => (dir === "v" ? pt.y : pt.x);
      const side = (pt: Pt) => (dir === "v" ? pt.x : pt.y);
      if (Math.abs(along(a) - along(b)) < 1e-9) continue;
      const pos = side(a);
      const [before, after] = [c[i - 1], c[i + 2]];
      // (a run between two that turn off it may be moved - they then run longer or shorter; one into an end, or on in line with the next, not)
      const turns = (o: Pt | undefined) => !!o && Math.abs(side(o) - pos) > 1e-9;
      const fixed = !!held[w] || !turns(before) || !turns(after);
      // (its ends in order along it, and which way it turns off at each: towards the greater side, or the less - or not at all)
      const [first, last, off0, off1] = along(a) <= along(b) ? [a, b, before, after] : [b, a, after, before];
      const turn0 = turns(off0) ? Math.sign(side(off0!) - pos) : 0;
      const turn1 = turns(off1) ? Math.sign(side(off1!) - pos) : 0;
      // (a run turning off to a side goes to that side the later it turns in, and the sooner it turns out - one turning in later, or out
      //  sooner, than another turning the other way, to its side before the other to the other's: measured from far off, `FAR`)
      const order = turn0 * (FAR + along(first)) + turn1 * (FAR - along(last));
      let room: [number, number] = [pos, pos];
      let span: [number, number] = [pos, pos];
      if (!fixed) {
        // (half a bond clear of every frame along it, and no more than halfway to the corners either side)
        let [lo, hi] = [-Infinity, Infinity];
        for (const f of frames) {
          const [f0, f1, g0, g1] = dir === "v" ? [f.y0, f.y1, f.x0, f.x1] : [f.x0, f.x1, f.y0, f.y1];
          if (f1 <= along(first) || f0 >= along(last)) continue;
          if (g1 + BETWEEN <= pos) lo = Math.max(lo, g1 + BETWEEN);
          else if (g0 - BETWEEN >= pos) hi = Math.min(hi, g0 - BETWEEN);
          else [lo, hi] = [Math.max(lo, pos), Math.min(hi, pos)];
        }
        span = [-Infinity, Infinity];
        for (const o of [side(before!), side(after!)]) {
          if (o < pos) [lo, span[0]] = [Math.max(lo, (o + pos) / 2), Math.max(span[0], (o + pos) / 2)];
          else [hi, span[1]] = [Math.min(hi, (o + pos) / 2), Math.min(span[1], (o + pos) / 2)];
        }
        room = [lo, hi];
      }
      runs.push({ wire: w, at: i, dir, was: pos, pos, lo: along(first), hi: along(last), room, span, order });
    }
  });
  // (wires out of one port are one signal: where their runs lie on one another - the way out of the port they share - those are one run,
  //  a bus, moved together as the first of them, never put in lanes apart; and runs of theirs near one another are never parted either.
  //  Lanes part wires out of different ports)
  const port = (w: number) => wires[w][0];
  const samePort = (a: number, b: number) => Math.hypot(port(a).x - port(b).x, port(a).y - port(b).y) < 1e-9;
  //  Those within a lane of one another, out of one port along the same stretch, are drawn onto one: the one nearest the port, where the
  //  others keep their ways moved there - however near the frames beside the port, which that one is as near)
  const leaderOf = new Map<Run, Run>();
  const leaders = new Set<Run>();
  const portSide = (r: Run) => Math.abs(r.pos - (r.dir === "v" ? port(r.wire).x : port(r.wire).y));
  for (const r of [...runs].sort((a, b) => portSide(a) - portSide(b))) {
    if (leaders.has(r)) continue;
    const lead = [...leaders].find(
      (o) => o.dir === r.dir && o.wire !== r.wire && samePort(o.wire, r.wire) && Math.abs(o.pos - r.pos) < WIRE_LANE - 1e-9 && r.span[0] <= o.pos + 1e-9 && o.pos <= r.span[1] + 1e-9 && Math.min(o.hi, r.hi) > Math.max(o.lo, r.lo),
    );
    if (!lead) {
      leaders.add(r);
      continue;
    }
    leaderOf.set(r, lead);
    [lead.lo, lead.hi] = [Math.min(lead.lo, r.lo), Math.max(lead.hi, r.hi)];
    lead.room = [Math.max(lead.room[0], r.room[0]), Math.min(lead.room[1], r.room[1])];
    if (lead.room[0] > lead.room[1]) lead.room = [lead.pos, lead.pos];
  }
  for (let round = 0; round < 3; round++) {
    let moved = false;
    for (const dir of ["v", "h"] as const) {
      const these = runs.filter((r) => r.dir === dir && !leaderOf.has(r)).sort((a, b) => a.pos - b.pos);
      // (runs of different wires within a lane of one another, along the same stretch: one lane each - and those of them within a lane of others, the same)
      const group = these.map((_, i) => i);
      const top = (i: number): number => (group[i] === i ? i : (group[i] = top(group[i])));
      for (let i = 0; i < these.length; i++)
        for (let j = i + 1; j < these.length && these[j].pos - these[i].pos < WIRE_LANE - 1e-9; j++) {
          const [a, b] = [these[i], these[j]];
          if (a.wire !== b.wire && !samePort(a.wire, b.wire) && Math.min(a.hi, b.hi) > Math.max(a.lo, b.lo)) group[top(j)] = top(i);
        }
      const groups = new Map<number, Run[]>();
      these.forEach((r, i) => groups.set(top(i), [...(groups.get(top(i)) ?? []), r]));
      for (const g of groups.values()) {
        if (new Set(g.map((r) => r.wire)).size < 2 || g.every((r) => r.room[0] === r.room[1])) continue;
        // (in the order they turn in and out, else as they lie)
        const byTurns = [...g].sort((a, b) => a.order - b.order || a.wire - b.wire || a.at - b.at);
        const asTheyLie = [...g].sort((a, b) => a.pos - b.pos || a.order - b.order || a.wire - b.wire);
        const put = inLanes(byTurns, WIRE_LANE) ?? inLanes(asTheyLie, WIRE_LANE);
        if (!put) continue;
        put.forEach((x, n) => {
          const r = byTurns === put.of ? byTurns[n] : asTheyLie[n];
          if (Math.abs(r.pos - x) > 1e-9) moved = true;
          r.pos = x;
        });
      }
    }
    if (!moved) break;
  }
  for (const [r, lead] of leaderOf) r.pos = lead.pos;
  const out = wires.map((c) => c.map((pt) => ({ ...pt })));
  for (const r of runs) {
    if (r.pos === r.was) continue;
    for (const i of [r.at, r.at + 1]) if (r.dir === "v") out[r.wire][i].x = r.pos;
    else out[r.wire][i].y = r.pos;
  }
  // (a wire its lane brings nearer a frame than its own way went: as far into its lane as keeps that room - three quarters, half, a quarter - else as it ran)
  return out.map((c, w) => {
    const was = ways[w];
    if (c.every((pt, i) => pt.x === was[i].x && pt.y === was[i].y)) return c;
    const room = clearOf(roundedWay(was), frames);
    for (const k of [1, 0.75, 0.5, 0.25]) {
      const part = k === 1 ? c : was.map((pt, i) => ({ x: pt.x + (c[i].x - pt.x) * k, y: pt.y + (c[i].y - pt.y) * k }));
      const now = clearOf(roundedWay(part), frames);
      if (now.every((d, f) => d >= Math.min(BETWEEN, room[f]) - 1e-9)) return part;
    }
    return was.map((pt) => ({ ...pt }));
  });
}

/**
 * How far a wire through `pts` keeps from each of `frames` - beyond where it
 * meets its ends, as far as its curve's least handle (40 px): what it leaves
 * and comes into it meets at its ends, and is never counted.
 */
function clearOf(pts: readonly Pt[], frames: readonly Side[]): number[] {
  const [p, q] = [pts[0], pts[pts.length - 1]];
  const meet = 40 * PX;
  const away = pts.filter((pt) => Math.min(Math.hypot(pt.x - p.x, pt.y - p.y), Math.hypot(pt.x - q.x, pt.y - q.y)) > meet);
  const xs = away.map((pt) => pt.x);
  const ys = away.map((pt) => pt.y);
  const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  return frames.map((f) => {
    // (one its way ends on - what it leaves or comes into: not counted; one far off: as far as it is)
    const on = (e: Pt) => e.x >= f.x0 - 1e-9 && e.x <= f.x1 + 1e-9 && e.y >= f.y0 - 1e-9 && e.y <= f.y1 + 1e-9;
    if (on(p) || on(q)) return Infinity;
    if (f.x0 > box.x1 + BETWEEN || f.x1 < box.x0 - BETWEEN || f.y0 > box.y1 + BETWEEN || f.y1 < box.y0 - BETWEEN) return Infinity;
    let d = Infinity;
    for (const pt of away) d = Math.min(d, Math.hypot(Math.max(f.x0 - pt.x, 0, pt.x - f.x1), Math.max(f.y0 - pt.y, 0, pt.y - f.y1)));
    return d;
  });
}

/**
 * Where runs in one way go, in the order given, each `gap` past the one
 * before at least, each within its room - as near where each is as that
 * lets it be: their places, in order, or none where there is no room for
 * them so.
 */
function inLanes(runs: readonly Run[], gap: number): (number[] & { of: readonly Run[] }) | null {
  const k = runs.length;
  // (as near where each is, each `gap` past the one before: the nearest such, by pooling those that would come too close - Pool Adjacent Violators - on where each is less its place in the order)
  const blocks: { sum: number; n: number }[] = [];
  runs.forEach((r, i) => {
    blocks.push({ sum: r.pos - i * gap, n: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].n > blocks[blocks.length - 1].sum / blocks[blocks.length - 1].n) {
      const b = blocks.pop()!;
      blocks[blocks.length - 1].sum += b.sum;
      blocks[blocks.length - 1].n += b.n;
    }
  });
  const x: number[] = [];
  for (const b of blocks) for (let n = 0; n < b.n; n++) x.push(b.sum / b.n + x.length * gap);
  // (then each into its room, those after it pushed on, and those before it back: as often as it takes, a few times)
  for (let pass = 0; pass < 2 * k + 2; pass++) {
    let changed = false;
    for (let i = 0; i < k; i++) {
      const [lo, hi] = runs[i].room;
      let v = Math.min(Math.max(x[i], lo), hi);
      if (i > 0) v = Math.max(v, x[i - 1] + gap);
      if (v !== x[i]) [x[i], changed] = [v, true];
    }
    for (let i = k - 1; i >= 0; i--) {
      const [lo, hi] = runs[i].room;
      let v = Math.min(Math.max(x[i], lo), hi);
      if (i < k - 1) v = Math.min(v, x[i + 1] - gap);
      if (v !== x[i]) [x[i], changed] = [v, true];
    }
    if (!changed) break;
  }
  const fits = x.every((v, i) => v >= runs[i].room[0] - 1e-9 && v <= runs[i].room[1] + 1e-9 && (i === 0 || v - x[i - 1] >= gap - 1e-9));
  return fits ? Object.assign(x, { of: runs }) : null;
}
/**
 * What a wire is to go round (`nearWire`), as it is drawn: of the page's sets where the document has them and its cards, `around`, those
 * near it but `own` - the set it leaves or comes into, which `ends` gives as it is drawn. A set on its way to its place
 * (components/useShownFrames) is so gone round where it is going: the wire goes at once the way it goes in the end, and no other
 * while the set passes over it.
 */
export function goneRound<F extends Side>(p: Pt, q: Pt, ends: WireEnds, around: readonly F[], own?: F): F[] {
  return nearWire(p, q, ends, around).filter((f) => f !== own);
}

/** Frames said as one number - each side to a thousandth of a page unit - for what is worked out from them to be kept while they stay where they are: one pass, however many there are. */
export function framesHash(fs: readonly (Side | undefined)[]): number {
  let h = fs.length;
  for (const f of fs) {
    if (!f) {
      h = (Math.imul(h, 31) + 7) | 0;
      continue;
    }
    for (const v of [f.x0, f.x1, f.y0, f.y1]) h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0;
  }
  return h;
}

/**
 * What a wire's points are worked out from, said as a key: its ends' points,
 * the frames it leaves and comes into, its lead - and the page's sets and
 * cards near it (`nearWire`), as one number (`framesHash`). The same key,
 * the same points: a wire is worked out again only where it, or something
 * near it, moved.
 */
export const wireKey = (p: Pt, q: Pt, ends: WireEnds | undefined, around: number): string =>
  `${p.x},${p.y},${q.x},${q.y},${framesHash([ends?.from, ends?.to, ends?.within, ...(ends?.words ?? []), ...(ends?.names ?? []), ...(ends?.above ?? [])])},${ends?.lead ?? 0},${laneKey(ends?.lane)},${ends?.right ? laneKey(ends.right.lane) : ""},${around}`;

/** A wire going round's path through its corners (`WireRouted` `corners`, moved into lanes or not): each turn rounded a bond wide (`WIRE_ROOM`), as `wireRoute` draws it. */
export const roundedWay = (corners: readonly Pt[]): Pt[] => rounded(corners, WIRE_ROOM, DENSE);
