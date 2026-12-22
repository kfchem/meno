import type { SavedData } from "./index";

/**
 * A cage's stereocentres on a ring that looks flat, given the mark this Meno draws there. In a cage drawn in perspective every stereocentre
 * was saved with a plain bond to its group and said to be shown by the drawing itself (`stereoCentre`). On a ring drawn as a flat hexagon, and
 * no ring through it drawn as a chair lying along the page, the picture shows no side, and this Meno draws a wedge or hashes on the bond
 * out of the cage (docs/EDITOR-2D.md, *Drawn in perspective*). So it does on a ring only fused on the cage, drawn neither flat nor as a chair.
 *
 * Such an atom, as it lies on the saved page, gets the wedge or hashes that read, in the page alone, as the configuration it keeps
 * (`config`), and is no longer said to be shown by the drawing. So does one of a cage drawn by hand with its near edge bold, whose
 * configuration was read from the drawing with nothing saved but what is kept. A flat drawing remembered under a chair (`flatKept`) is
 * converted the same way, as it lay.
 *
 * Left as it is, and read as before: an atom that keeps no configuration; one whose bonds are in line, so that a mark would say nothing;
 * and one whose mark would point against the side its group is drawn on, or whose group is on no side for sure. No atom is moved and none is added.
 *
 * The rule is written out here for this form alone, on the saved numbers: what the drawing's own rule comes to say later is no matter of
 * a file of this form (this folder imports nothing).
 */
export function cageCentresMarked(data: SavedData): SavedData {
  if (!Array.isArray(data.atoms) || !Array.isArray(data.bonds)) return data;
  const page = pageOf(data.atoms, data.bonds);
  const now: View = { at: (id) => placeOf(page.atoms.get(id)), drawn: (b) => ({ stereo: b.stereo, narrow: narrowEnd(page, b) }) };
  const marksNow = new Map<number, Mark[]>();
  for (const [id, a] of page.atoms) {
    if (a.stereoCentre !== true && !drawnByHand(page, id)) continue;
    const marks = marksFor(page, id, now);
    if (marks) marksNow.set(id, marks);
  }
  const kept = [...keptDrawings(page)].map(([of, bonds]) => keptMarked(page, of, bonds, marksNow));
  if (!marksNow.size && !kept.some((k) => k.shown.size)) return data;

  const markOn = new Map([...marksNow].flatMap(([id, marks]) => marks.map((m) => [m.bond, { stereo: m.stereo, narrow: id }] as const)));
  const atoms = data.atoms.map((a: unknown) => {
    if (!isObject(a) || typeof a.id !== "number") return a;
    const id = a.id;
    const { stereoCentre, ...rest } = a;
    const out = marksNow.has(id) || stereoCentre === undefined ? rest : { ...rest, stereoCentre };
    const changed = kept.filter((k) => k.shown.has(id) || (k.added > 0 && k.chairOn === id));
    if (!changed.length || !Array.isArray(a.flatKept)) return out;
    return { ...out, flatKept: a.flatKept.map((e: unknown) => changed.reduce((entry, k) => (isObject(entry) && entry.of === k.of ? atomKept(entry, k, id) : entry), e)) };
  });
  const bonds = data.bonds.map((b: unknown) => {
    if (!isObject(b)) return b;
    const mark = markOn.get(b);
    const out = mark ? { ...b, ...mark } : b;
    const entries = kept.flatMap((k) => (k.bonds.has(b) ? [k.bonds.get(b)!] : []));
    if (!entries.length) return out;
    const others = (Array.isArray(b.flatKept) ? b.flatKept : []).filter((e: unknown) => !(isObject(e) && entries.some((n) => n.of === e.of)));
    return { ...out, flatKept: [...others, ...entries] };
  });
  return { ...data, atoms, bonds };
}

type Saved = Record<string, unknown>;
type Place = { x: number; y: number; z?: number };
/** A wedge ("up") or hashes ("down") on a bond, narrow at the centre it is of. */
type Mark = { bond: Saved; stereo: "up" | "down" };
/** One drawing of the saved atoms: the one on the page, or one remembered. */
type View = { at: (id: number) => Place | undefined; drawn: (bond: Saved) => { stereo?: unknown; narrow?: number } };
/** A ring of six, and whether it is only fused on the cage: it shares three atoms with no other ring. */
type Six = { ring: number[]; fusedOn: boolean };
/** What is asked of an atom with two bonds in a bridged ring system: the two atoms, the rings of six through it, the system's atoms and bonds. */
type InCage = { arms: [number, number]; sixes: Six[]; system: ReadonlySet<number>; bonds: Saved[] };
type Page = { atoms: Map<number, Saved>; around: Map<number, { to: number; bond: Saved }[]>; cages: () => Map<number, InCage> };

function isObject(v: unknown): v is Saved {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function placeOf(v: unknown): Place | undefined {
  return isObject(v) && isNumber(v.x) && isNumber(v.y) ? { x: v.x, y: v.y, ...(isNumber(v.z) ? { z: v.z } : {}) } : undefined;
}

/** The saved atoms by id, each one's bonds of the structure (a hydrogen bond is none), and its cages, worked out when first asked for. */
function pageOf(savedAtoms: readonly unknown[], savedBonds: readonly unknown[]): Page {
  const atoms = new Map<number, Saved>();
  for (const a of savedAtoms) if (isObject(a) && isNumber(a.id)) atoms.set(a.id, a);
  const around: Page["around"] = new Map([...atoms.keys()].map((id) => [id, []]));
  for (const b of savedBonds) {
    if (!isObject(b) || !isNumber(b.a) || !isNumber(b.b) || b.a === b.b || b.hydrogen) continue;
    if (!atoms.has(b.a) || !atoms.has(b.b)) continue;
    around.get(b.a)!.push({ to: b.b, bond: b });
    around.get(b.b)!.push({ to: b.a, bond: b });
  }
  let made: Map<number, InCage> | null = null;
  return { atoms, around, cages: () => (made ??= cagesIn(around)) };
}

/** The atom a wedge is narrow at: as saved, or where none is, its end with more bonds. */
function narrowEnd(page: Page, b: Saved): number | undefined {
  if (isNumber(b.narrow)) return b.narrow;
  if (!isNumber(b.a) || !isNumber(b.b)) return undefined;
  return (page.around.get(b.b)?.length ?? 0) > (page.around.get(b.a)?.length ?? 0) ? b.b : b.a;
}

/** Whether an atom is of a cage drawn by hand: no depth saved on any atom of it, a near edge bold - what it states was read from the drawing. */
function drawnByHand(page: Page, id: number): boolean {
  if (!isObject(page.atoms.get(id)!.config)) return false;
  const cage = page.cages().get(id);
  return !!cage && [...cage.system].every((n) => page.atoms.get(n)!.z == null) && cage.bonds.some((b) => b.display === "bold" || b.display === "wedge");
}

// ---- which atoms, by the rings through them ----

/** The atoms with exactly two ring bonds in a ring system two of whose rings share three atoms or more, each with what is asked of it. */
function cagesIn(around: Page["around"]): Map<number, InCage> {
  const inRing = ringBonds(around);
  const ringed = new Map([...around].map(([id, bonds]) => [id, bonds.filter(({ bond }) => inRing.has(bond)).map(({ to }) => to)] as const));
  const out = new Map<number, InCage>();
  const seen = new Set<number>();
  for (const [first, to] of ringed) {
    if (!to.length || seen.has(first)) continue;
    const system = new Set([first]);
    for (const id of system) for (const n of ringed.get(id)!) system.add(n);
    for (const id of system) seen.add(id);
    const rings = smallRings(system, ringed);
    const bridged = rings.map((r) => rings.some((q) => q !== r && q.filter((id) => r.includes(id)).length >= 3));
    if (!bridged.includes(true)) continue;
    const sixes = rings.flatMap((ring, i) => (ring.length === 6 ? [{ ring, fusedOn: !bridged[i] }] : []));
    const bonds = [...new Set([...system].flatMap((id) => around.get(id)!.flatMap(({ bond }) => (inRing.has(bond) ? [bond] : []))))];
    for (const id of system) {
      const arms = ringed.get(id)!;
      if (arms.length === 2) out.set(id, { arms: [arms[0], arms[1]], sixes: sixes.filter((s) => s.ring.includes(id)), system, bonds });
    }
  }
  return out;
}

/** The bonds in any ring: of each bond a spanning tree leaves out, it and the way between its ends in the tree. */
function ringBonds(around: Page["around"]): Set<Saved> {
  const out = new Set<Saved>();
  const up = new Map<number, { to: number; bond: Saved | null; depth: number }>();
  for (const root of around.keys()) {
    if (up.has(root)) continue;
    up.set(root, { to: root, bond: null, depth: 0 });
    const reached = [root];
    for (const id of reached)
      for (const { to, bond } of around.get(id)!) {
        if (up.has(to)) continue;
        up.set(to, { to: id, bond, depth: up.get(id)!.depth + 1 });
        reached.push(to);
      }
    for (const id of reached)
      for (const { to, bond } of around.get(id)!) {
        if (up.get(id)!.bond === bond || up.get(to)!.bond === bond) continue;
        out.add(bond);
        let [p, q] = [id, to];
        while (p !== q) {
          if (up.get(p)!.depth < up.get(q)!.depth) [p, q] = [q, p];
          out.add(up.get(p)!.bond!);
          p = up.get(p)!.to;
        }
      }
  }
  return out;
}

/** The most atoms a ring of a cage has. */
const MOST_IN_RING = 8;

/** The rings of up to eight atoms with no shorter way across: between any two atoms of one, the shortest way is along it. */
function smallRings(system: ReadonlySet<number>, ringed: ReadonlyMap<number, readonly number[]>): number[][] {
  const far = new Map<number, Map<number, number>>();
  for (const from of system) {
    const steps = new Map([[from, 0]]);
    for (const [id, k] of steps) if (k < MOST_IN_RING / 2) for (const n of ringed.get(id)!) if (!steps.has(n)) steps.set(n, k + 1);
    far.set(from, steps);
  }
  const out: number[][] = [];
  const walk = (path: number[]) => {
    const first = path[0];
    const last = path[path.length - 1];
    for (const n of ringed.get(last)!) {
      if (n === first && path.length > 2 && path[1] < last) {
        const apart = (i: number, j: number) => Math.min(j - i, path.length - (j - i));
        if (path.every((p, i) => path.every((q, j) => j <= i || far.get(p)!.get(q) === apart(i, j)))) out.push(path);
      }
      if (n > first && !path.includes(n) && (far.get(first)!.get(n) ?? Infinity) + path.length <= MOST_IN_RING) walk([...path, n]);
    }
  };
  for (const id of system) walk([id]);
  return out;
}

/** Whether the rings of six through an atom ask for a mark: one drawn flat, or fused on the cage and neither flat nor a chair, and none as a chair lying along the page. */
function ringsAskForMark(rings: readonly { drawn: Drawn; fusedOn: boolean }[]): boolean {
  return rings.some((r) => r.drawn === "flat" || (r.drawn === "other" && r.fusedOn)) && !rings.some((r) => r.drawn === "lying chair");
}

const cross = (u: Place, v: Place) => u.x * v.y - u.y * v.x;
const from = (p: Place, q: Place): Place => ({ x: q.x - p.x, y: q.y - p.y });

type Drawn = "flat" | "lying chair" | "upright chair" | "other";

/** How a ring of six is drawn: flat, its outline turning one way; a chair, turning in at two opposite corners, lying where its long axis is within 30 degrees of level. */
function drawnAs(ring: readonly Place[]): Drawn {
  const next = (i: number) => ring[(i + 1) % 6];
  const turns = ring.map((p, i) => Math.sign(cross(from(p, next(i)), from(next(i), next(i + 1)))));
  if (!turns.includes(1) || !turns.includes(-1)) return "flat";
  const round = Math.sign(turns.reduce((s, t) => s + t, 0));
  const inward = turns.flatMap((t, i) => (t === -round ? [i] : []));
  const side = (p: Place, q: Place, r: Place) => Math.sign(cross(from(p, q), from(p, r)));
  const cut = (i: number, j: number) => side(ring[i], next(i), ring[j]) * side(ring[i], next(i), next(j)) < 0;
  const crossed = ring.some((_, i) => ring.some((_q, j) => j > i + 1 && (j + 1) % 6 !== i && cut(i, j) && cut(j, i)));
  if (inward.length !== 2 || inward[1] - inward[0] !== 3 || crossed) return "other";
  const mid = { x: ring.reduce((s, p) => s + p.x, 0) / 6, y: ring.reduce((s, p) => s + p.y, 0) / 6 };
  const off = ring.map((p) => from(mid, p));
  const sum = (of: (p: Place) => number) => off.reduce((s, p) => s + of(p), 0);
  const lean = Math.abs(Math.atan2(2 * sum((p) => p.x * p.y), sum((p) => p.x * p.x - p.y * p.y)) / 2);
  return lean <= Math.PI / 6 ? "lying chair" : "upright chair";
}

// ---- the mark, by the configuration kept ----

/** Bonds nearer than this to one line, or to each other, say no configuration, and one nearer to the page no side of it (10 degrees). */
const IN_LINE = Math.PI / 18;

/**
 * The marks a stereocentre of a cage takes in a drawing: none more than it has (an empty list) where those it has say what it keeps; or the
 * wedge or hashes on a bond out of the cage that say it - with two groups there, a wedge on one and hashes on the other where that reads.
 * Null where it takes none and stays as it is.
 */
function marksFor(page: Page, id: number, view: View): Mark[] | null {
  const config = page.atoms.get(id)!.config;
  const set = isObject(config) && isObject(config.set) ? config.set : null;
  const cage = set && page.cages().get(id);
  if (!cage) return null;
  // (a cage drawn in perspective as a whole, or with no depth at all: not a ring drawn by a tool with a bridge drawn on it since)
  const deep = [...cage.system].filter((n) => view.at(n)?.z != null).length;
  if (deep !== 0 && deep !== cage.system.size) return null;
  const at = view.at(id);
  const rings = cage.sixes.map(({ ring, fusedOn }) => ({ at: ring.flatMap((n) => view.at(n) ?? []), fusedOn }));
  if (!at || !rings.every((r) => r.at.length === 6) || !ringsAskForMark(rings.map((r) => ({ drawn: drawnAs(r.at), fusedOn: r.fusedOn })))) return null;

  const bondTo = new Map(page.around.get(id)!.map(({ to, bond }) => [to, bond]));
  const groups = [...bondTo.keys()].filter((n) => !cage.arms.includes(n));
  const order = [...cage.arms, ...groups];
  const places = order.map(view.at);
  const sense = senseIn(set, order);
  if (!sense || !places.every((p): p is Place => p != null)) return null;
  const angles = places.map((p) => Math.atan2(p.y - at.y, p.x - at.x));

  const own = order.map((n) => {
    const { stereo, narrow } = view.drawn(bondTo.get(n)!);
    return narrow !== id ? 0 : stereo === "up" ? 1 : stereo === "down" ? -1 : 0;
  });
  if (own.some((l) => l)) return readFlat(angles, own) === sense ? [] : null;

  const free = groups.filter((n) => {
    const b = bondTo.get(n)!;
    const { stereo } = view.drawn(b);
    return b.order === 1 && !b.dative && (stereo === undefined || stereo === "none") && (b.display === undefined || b.display === "plain");
  });
  // (an H drawn there last: the mark goes on what is no H, where it can)
  const isH = (n: number) => page.atoms.get(n)!.el === "H";
  const single = [...free].sort((p, q) => Number(isH(p)) - Number(isH(q))).map((n) => [n]);
  const tried = free.length < 2 ? single : free.some(isH) ? [...single, free] : [free, ...single];
  for (const on of tried)
    for (const first of [1, -1]) {
      const lifts = order.map((n) => (on.includes(n) ? (n === on[0] ? first : -first) : 0));
      if (readFlat(angles, lifts) !== sense) continue;
      if (deep && !groupsLieSo(at, places, sense, lifts)) continue;
      return on.map((n) => ({ bond: bondTo.get(n)!, stereo: lifts[order.indexOf(n)] > 0 ? "up" : "down" }));
    }
  return null;
}

/** The sense a configuration kept has about its atoms in `order` - an H not drawn, or a lone pair, last - or 0 where it is not of just those. */
function senseIn(set: Saved, order: readonly number[]): number {
  const kept = Array.isArray(set.neighbours) ? (set.neighbours as unknown[]) : [];
  if ((set.sense !== 1 && set.sense !== -1) || order.length < 3 || order.length > 4) return 0;
  const drawn = kept.filter((n) => n !== -1);
  if (drawn.length !== order.length || !order.every((n) => drawn.includes(n)) || kept.length > 4) return 0;
  const ranks = kept.map((n) => (n === -1 ? order.length : order.indexOf(n as number)));
  const swaps = ranks.reduce((s, r, i) => s + ranks.filter((q, j) => j > i && q < r).length, 0);
  return swaps % 2 ? -set.sense : set.sense;
}

/**
 * The sense three or four bonds in the page state, at these angles, those with a lift a wedge (1) or hashes (-1) narrow at the centre: 0 where
 * they state none. One marked, or of four two, one each way, the two plain ones side by side; no two in line where that leaves it open.
 */
function readFlat(angles: readonly number[], lifts: readonly number[]): number {
  const turn = (t: number) => ((t % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const round = angles.map((_, i) => i).sort((p, q) => turn(angles[p]) - turn(angles[q]));
  const gaps = round.map((i, k) => ({ of: [i, round[(k + 1) % round.length]], size: turn(angles[round[(k + 1) % round.length]] - angles[i]) }));
  const plain = angles.map((_, i) => i).filter((i) => !lifts[i]);
  const marks = angles.length - plain.length;
  const between = gaps.find((g) => g.of.every((i) => plain.includes(i)));
  if (angles.length === 3) {
    if (marks !== 1 || gaps.some((g) => g.size < IN_LINE)) return 0;
    const [p, q] = plain;
    const apart = turn(angles[q] - angles[p]);
    if (Math.abs(apart - Math.PI) < IN_LINE) return 0;
    // (the volume of the three, in order: the one with a lift against the two in the page)
    const l = 3 - p - q;
    return Math.sign(lifts[l] * Math.sin(apart)) * (l === 1 ? -1 : 1);
  }
  if (marks !== 1 && !(marks === 2 && lifts.reduce((s, l) => s + l, 0) === 0 && between)) return 0;
  if (gaps.some((g) => g.size > Math.PI - IN_LINE)) return 0;
  // (four bonds, as directions spread evenly round the centre in the order drawn, those in the page leaning a little the other way)
  const lean = -lifts.reduce((s, l) => s + l, 0) / 3;
  const v = angles.map((_, i) => ({ x: Math.cos((Math.PI / 2) * round.indexOf(i)), y: Math.sin((Math.PI / 2) * round.indexOf(i)), z: lifts[i] || lean }));
  return Math.sign(Math.round(1e6 * (v[0].z * cross(v[1], v[2]) - v[1].z * cross(v[0], v[2]) + v[2].z * cross(v[0], v[1]))));
}

/**
 * Whether each group marked lies, in the drawing's depth, on the side its mark says: the two ring bonds and the sense leave each group one way.
 * One nearer the page than 10 degrees is on neither side for sure: these two bonds are not the whole cage, which may lean it the other way.
 */
function groupsLieSo(at: Place, places: readonly Place[], sense: number, lifts: readonly number[]): boolean {
  const arm = (p: Place) => {
    const v = [p.x - at.x, p.y - at.y, p.z! - at.z!];
    const long = Math.hypot(...v);
    return v.map((c) => c / long);
  };
  const [u, v] = [arm(places[0]), arm(places[1])];
  const away = Math.hypot(u[0] + v[0], u[1] + v[1], u[2] + v[2]);
  const normal = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
  if (!(away > 1e-6) || !(normal > 1e-6)) return false;
  // (a tetrahedral centre's other two: half the angle between them, 54.7 degrees, to either side of the way straight out)
  const out = -(u[2] + v[2]) / away / Math.sqrt(3);
  const side = ((u[0] * v[1] - u[1] * v[0]) / normal) * Math.sqrt(2 / 3) * sense;
  return lifts.slice(2).every((l, k) => !l || l * (out + (k ? -side : side)) > Math.sin(IN_LINE));
}

// ---- a flat drawing remembered under a chair ----

/** What a drawing remembered changes to: the centres no longer said to be shown by it, its bonds' new entries, how many of those it had none for, and the atom that holds its counts. */
type KeptMarked = { of: number; shown: Set<number>; bonds: Map<Saved, Saved>; added: number; chairOn: number };

/** An atom's or a bond's part in the drawing remembered of number `of`. */
function entryOf(v: Saved | undefined, of: number): Saved | undefined {
  return v && Array.isArray(v.flatKept) ? (v.flatKept as unknown[]).find((e): e is Saved => isObject(e) && e.of === of) : undefined;
}

/** The numbers of the drawings remembered that show a centre by themselves, each with the atom that holds its counts. */
function keptDrawings(page: Page): Map<number, number> {
  const entries = [...page.atoms].flatMap(([id, a]) => (Array.isArray(a.flatKept) ? (a.flatKept as unknown[]).flatMap((e) => (isObject(e) && isNumber(e.of) ? [{ id, of: e.of, e }] : [])) : []));
  const showing = new Set(entries.flatMap(({ of, e }) => (isObject(e.was) && e.was.stereoCentre === true ? [of] : [])));
  return new Map(entries.flatMap(({ id, of, e }) => (showing.has(of) && isObject(e.chair) ? [[of, id] as const] : [])));
}

/** The drawing remembered of number `of`, its centres marked as it lay (`marksFor`); a bond marked on the page now, `marksNow`, plain again in it where it was. */
function keptMarked(page: Page, of: number, chairOn: number, marksNow: ReadonlyMap<number, readonly Mark[]>): KeptMarked {
  const out: KeptMarked = { of, shown: new Set(), bonds: new Map(), added: 0, chairOn };
  // (an atom's place in it: where it was, where it lay still, or - the chair not moved since - where it is)
  const moved = [...page.atoms.values()].some((a) => {
    const still = placeOf(entryOf(a, of)?.still);
    const is = placeOf(a);
    return still && is && Math.hypot(still.x - is.x, still.y - is.y) > 1e-6;
  });
  const view: View = {
    at: (id) => {
      const a = page.atoms.get(id);
      const e = entryOf(a, of);
      const is = placeOf(a);
      if (!e) return moved ? undefined : is;
      return e.was != null ? placeOf(e.was) : is && { ...is, ...placeOf(e.still) };
    },
    drawn: (b) => {
      const e = entryOf(b, of);
      if (!e) return { stereo: b.stereo, narrow: narrowEnd(page, b) };
      return { stereo: e.stereo, narrow: (e.narrow === "a" ? b.a : e.narrow === "b" ? b.b : undefined) as number | undefined };
    },
  };
  const entry = (b: Saved, e: Saved) => {
    if (!entryOf(b, of) && !out.bonds.has(b)) out.added++;
    out.bonds.set(b, { of, ...e });
  };
  for (const [id, a] of page.atoms) {
    const was = entryOf(a, of)?.was;
    if (!isObject(was)) continue;
    const marks = was.stereoCentre === true ? marksFor(page, id, view) : null;
    if (marks) out.shown.add(id);
    // (a bond drawn there as it is on the page has no entry)
    const now = marksNow.get(id) ?? [];
    for (const { bond, stereo } of marks ?? []) if (entryOf(bond, of) || !now.some((m) => m.bond === bond && m.stereo === stereo)) entry(bond, { stereo, narrow: bond.a === id ? "a" : "b" });
    for (const { bond } of now) if (!entryOf(bond, of) && !marks?.some((m) => m.bond === bond)) entry(bond, {});
  }
  return out;
}

/** An atom's part in a drawing remembered, as the drawing changes: no longer shown by it, and the count of the bonds it holds. */
function atomKept(e: Saved, k: KeptMarked, id: number): Saved {
  const out = { ...e };
  if (k.shown.has(id) && isObject(e.was)) {
    const { stereoCentre: _shown, ...was } = e.was;
    out.was = was;
  }
  if (k.chairOn === id && isObject(e.chair) && isNumber(e.chair.bonds)) out.chair = { ...e.chair, bonds: e.chair.bonds + k.added };
  return out;
}
