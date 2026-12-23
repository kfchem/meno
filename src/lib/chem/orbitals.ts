/**
 * Orbital lobes drawn on a structure (docs/EDITOR-2D.md, *Orbital lobes*): the shape of each kind as a chemist sketches it, and the
 * way each one points before the chemist turns it. An atom's: an s, a circle round it; a p, two lobes alike either side of it; an sp,
 * sp2 or sp3 hybrid, a large lobe and a small one behind it. A bond's: a sigma, one lobe along it; a pi, a lobe along each side of
 * it. Its two phases are told apart: the first is drawn filled, the other open. They are drawings, not calculated surfaces: the sizes
 * are those that read well on a structure, and nothing of the molecule follows from them.
 *
 * Each is a relation with one end (lib/chem/relation, kind `orbital`), or with none, free on the page: drawn at a place of its own, a
 * bond's as on a bond of the usual length lying the way it points. Pure: no DOM, no Tauri, no network.
 */
import type { Relation } from "./relation";

type P = { x: number; y: number };

/** An orbital on an atom. */
export type AtomOrbital = "s" | "p" | "sp" | "sp2" | "sp3";
/** An orbital on a bond. */
export type BondOrbital = "sigma" | "pi";
/** What an orbital drawn is. */
export type OrbitalForm = AtomOrbital | BondOrbital;

export const ATOM_ORBITALS: readonly AtomOrbital[] = ["s", "p", "sp", "sp2", "sp3"];
export const BOND_ORBITALS: readonly BondOrbital[] = ["sigma", "pi"];

/** Whether an orbital of this form is drawn on a bond. */
export function onBond(form: OrbitalForm): form is BondOrbital {
  return form === "sigma" || form === "pi";
}

/** Whether an orbital of this form has two phases to tell apart: an s and a sigma are drawn in one. */
export function twoPhased(form: OrbitalForm): boolean {
  return form !== "s" && form !== "sigma";
}

/** Whether an orbital of this form points some way of its own, which can be turned: an s is round, and a bond's lies along its bond. */
export function pointed(form: OrbitalForm): boolean {
  return form === "p" || isHybrid(form);
}

/** Whether an orbital can be turned by hand: one that points some way, and, free on the page (`free`), any that is not round. */
export function turnable(form: OrbitalForm, free: boolean): boolean {
  return pointed(form) || (free && form !== "s");
}

/** The way an orbital put down free on the page lies: one that points, its first phase up; a bond's, level. */
export function freeWay(form: OrbitalForm): number {
  return onBond(form) ? 0 : 90;
}

const isHybrid = (form: OrbitalForm) => form === "sp" || form === "sp2" || form === "sp3";

/** What the filled phase is filled with, where it has no colour of its own: a grey a black letter or bond is still read over. */
export const ORBITAL_SHADE = "#9aa0a6";

/** The sizes an orbital is drawn at by name, as shares of its regular one: a contribution smaller or larger than the next is told by it. */
export const ORBITAL_SIZES = { small: 0.65, regular: 1, large: 1.35 } as const;
/** The least and the most an orbital is drawn at, as shares of its regular size. */
export const ORBITAL_LEAST = 0.3;
export const ORBITAL_MOST = 2.5;

/** A size kept within its bounds. */
export function orbitalSizeWithin(k: number): number {
  return Math.min(ORBITAL_MOST, Math.max(ORBITAL_LEAST, Number.isFinite(k) ? k : 1));
}

// --- the shapes ------------------------------------------------------------

/** How long and how wide a p orbital's lobe is, in bonds. */
const P_LONG = 0.86;
const P_WIDE = 0.46;
/** A hybrid's large lobe. */
const HYBRID_LONG = 0.98;
const HYBRID_WIDE = 0.52;
/**
 * How long a hybrid's lobe behind is, as a share of the large one: the less s it has, the longer. The angular part of a hybrid with a
 * share `s` of s character is sqrt(s) + sqrt(3 (1 - s)) cos(theta), so along its axis the two lobes stand as
 * sqrt(3 (1 - s)) - sqrt(s) to sqrt(3 (1 - s)) + sqrt(s): 0.27, 0.42 and 0.50 for a half, a third and a quarter.
 */
export function backShare(form: "sp" | "sp2" | "sp3"): number {
  const s = form === "sp" ? 1 / 2 : form === "sp2" ? 1 / 3 : 1 / 4;
  const p = Math.sqrt(3 * (1 - s));
  return (p - Math.sqrt(s)) / (p + Math.sqrt(s));
}
/** An s orbital's radius. */
const S_RADIUS = 0.42;
/** A sigma orbital's length along its bond, and its width. */
const SIGMA_LONG = 1.12;
const SIGMA_WIDE = 0.46;
/** A pi orbital's lobe on one side of its bond: its length, its width, and how far its middle stands off the bond. */
const PI_LONG = 1.24;
const PI_WIDE = 0.34;
const PI_OFF = 0.42;

/** Where along a lobe it is widest, a share of its length from the atom. */
const WIDEST = 0.64;
/** How far a quarter of a circle's control points stand from its ends, in radii. */
const ROUND = 0.5522847498;

/** One lobe as it is drawn: its edge, a closed curve of cubic Bezier segments end to end that begins at a smooth point; whether it is of the first phase, drawn filled; its middle, and the point of it farthest out. */
export type Lobe = { curve: P[]; first: boolean; middle: P; tip: P };

/** A lobe from `at` along the unit vector `u`, `long` and `wide`: a point at the atom, round at its far end. */
function teardrop(at: P, u: P, long: number, wide: number): Pick<Lobe, "curve" | "middle" | "tip"> {
  const pt = (along: number, out: number): P => ({ x: at.x + u.x * along - u.y * out, y: at.y + u.y * along + u.x * out });
  const h = wide / 2;
  const w = long * WIDEST;
  const far = long - w;
  const curve = [
    pt(long, 0),
    pt(long, h * ROUND),
    pt(w + far * ROUND, h),
    pt(w, h),
    pt(w - long * 0.3, h),
    pt(long * 0.13, h * 0.42),
    pt(0, 0),
    pt(long * 0.13, -h * 0.42),
    pt(w - long * 0.3, -h),
    pt(w, -h),
    pt(w + far * ROUND, -h),
    pt(long, -h * ROUND),
    pt(long, 0),
  ];
  return { curve, middle: pt(w, 0), tip: pt(long, 0) };
}

/** An ellipse about `c`, `rx` along the unit vector `u` and `ry` across it. */
function ellipse(c: P, u: P, rx: number, ry: number): P[] {
  const pt = (along: number, out: number): P => ({ x: c.x + u.x * along - u.y * out, y: c.y + u.y * along + u.x * out });
  const [kx, ky] = [rx * ROUND, ry * ROUND];
  return [pt(rx, 0), pt(rx, ky), pt(kx, ry), pt(0, ry), pt(-kx, ry), pt(-rx, ky), pt(-rx, 0), pt(-rx, -ky), pt(-kx, -ry), pt(0, -ry), pt(kx, -ry), pt(rx, -ky), pt(rx, 0)];
}

const RAD = Math.PI / 180;

/** What an atom's orbital is drawn at: its atom's place, the way it points (degrees, anticlockwise from rightward), a bond's length there, its size, and how far round the atom its label keeps clear along a unit vector (nothing, a bare vertex). */
export type AtomPlace = { at: P; way: number; bond: number; size: number; clear?: (u: P) => number };

/** The lobes of an atom's orbital, the first phase first: an s one, a p and a hybrid two. */
export function atomLobes(form: AtomOrbital, p: AtomPlace): Lobe[] {
  const k = p.bond * p.size;
  if (form === "s") {
    const r = S_RADIUS * k;
    return [{ curve: ellipse(p.at, { x: 1, y: 0 }, r, r), first: true, middle: p.at, tip: { x: p.at.x + r * Math.SQRT1_2, y: p.at.y + r * Math.SQRT1_2 } }];
  }
  const u = { x: Math.cos(p.way * RAD), y: Math.sin(p.way * RAD) };
  const back = { x: -u.x, y: -u.y };
  // (from a label's edge, where its atom has one: a lobe is never drawn behind letters)
  const from = (d: P): P => {
    const off = p.clear?.(d) ?? 0;
    return { x: p.at.x + d.x * off, y: p.at.y + d.y * off };
  };
  const share = form === "p" ? 1 : backShare(form);
  const [long, wide] = form === "p" ? [P_LONG, P_WIDE] : [HYBRID_LONG, HYBRID_WIDE];
  // (a lobe behind less long is less wide with it, a little less so: it stays a lobe to be seen)
  return [
    { ...teardrop(from(u), u, long * k, wide * k), first: true },
    { ...teardrop(from(back), back, long * share * k, wide * (form === "p" ? 1 : Math.sqrt(share) * 0.9) * k), first: false },
  ];
}

/** What a bond's orbital is drawn at: its two atoms' places, the one with the lower id first; a bond's length there, and its size. */
export type BondPlace = { a: P; b: P; bond: number; size: number };

/** The lobes of a bond's orbital: a sigma's one, along the bond; a pi's two, the first phase on the left of the way from `a` to `b`. */
export function bondLobes(form: BondOrbital, p: BondPlace): Lobe[] {
  const d = { x: p.b.x - p.a.x, y: p.b.y - p.a.y };
  const len = Math.hypot(d.x, d.y);
  if (len < 1e-9) return [];
  const u = { x: d.x / len, y: d.y / len };
  const n = { x: -u.y, y: u.x };
  const mid = { x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 };
  const k = p.bond * p.size;
  // (as long as its bond is, however long it is drawn)
  const along = (share: number) => ((len + (share - 1) * p.bond) / 2) * p.size;
  if (form === "sigma") {
    const ry = (SIGMA_WIDE * k) / 2;
    return [{ curve: ellipse(mid, u, along(SIGMA_LONG), ry), first: true, middle: mid, tip: { x: mid.x + n.x * ry, y: mid.y + n.y * ry } }];
  }
  return [1, -1].map((side) => {
    const c = { x: mid.x + n.x * side * PI_OFF * k, y: mid.y + n.y * side * PI_OFF * k };
    const ry = (PI_WIDE * k) / 2;
    return { curve: ellipse(c, u, along(PI_LONG), ry), first: side === 1, middle: c, tip: { x: c.x + n.x * side * ry, y: c.y + n.y * side * ry } };
  });
}

// --- the way each points ---------------------------------------------------

/**
 * A drawing, as an orbital's way is read on it: its atoms, its bonds, and the way the H written in an atom's label lies from its symbol
 * (OH, NH), in degrees - null, none written.
 */
export type OrbitalPage = {
  atoms: readonly { id: number; x: number; y: number }[];
  bonds: readonly { id: number; a: number; b: number }[];
  written?: (atom: number) => number | null;
};

/** An orbital on an atom that points some way: its relation's id, its atom, its form and the way it points now, where it has one. */
type Pointed = { id: number; atom: number; form: OrbitalForm; way?: number };

/** An angle in degrees as one from 0 up to 360, a hair under 360 as 0. */
export function turnWithin(deg: number): number {
  const d = ((deg % 360) + 360) % 360;
  return 360 - d < 1e-6 ? 0 : d;
}

/** How far apart two directions are, 0 to 180. */
function apart(a: number, b: number): number {
  const d = Math.abs(turnWithin(a - b));
  return d > 180 ? 360 - d : d;
}

/** An axis - a direction either way along it - as the direction of the two that is up the page: from 0, rightward, to just under 180. */
function upright(deg: number): number {
  const d = turnWithin(deg) % 180;
  return 180 - d < 1e-6 ? 0 : d;
}

/** Which of two directions stands nearer to straight up; a tie, the one to the right. */
function nearerUp(a: number, b: number): number {
  const by = apart(a, 90) - apart(b, 90);
  return Math.abs(by) > 1e-3 ? by : Math.cos(b * RAD) - Math.cos(a * RAD);
}

type Read = { at: Map<number, P>; neighbours: Map<number, number[]>; written: (atom: number) => number | null };

function readPage(page: OrbitalPage): Read {
  const at = new Map(page.atoms.map((a) => [a.id, a]));
  const neighbours = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const n = neighbours.get(a);
    if (n) n.push(b);
    else neighbours.set(a, [b]);
  };
  for (const b of page.bonds) {
    add(b.a, b.b);
    add(b.b, b.a);
  }
  return { at, neighbours, written: page.written ?? (() => null) };
}

const dirOf = (from: P, to: P) => (Math.atan2(to.y - from.y, to.x - from.x) / RAD + 360) % 360;

/** The ways an atom's bonds leave it, in degrees. */
function bondWays(read: Read, atom: number): number[] {
  const a = read.at.get(atom);
  if (!a) return [];
  return (read.neighbours.get(atom) ?? []).flatMap((n) => {
    const b = read.at.get(n);
    return b && Math.hypot(b.x - a.x, b.y - a.y) > 1e-9 ? [dirOf(a, b)] : [];
  });
}

/** The pointed orbitals of a page's relations, in order. */
function pointedOf(relations: readonly Relation[]): Pointed[] {
  return relations.flatMap((r) => {
    const form = r.kind === "orbital" ? r.shape?.form : undefined;
    const e = r.ends[0];
    return form && e && pointed(form) && "atom" in e ? [{ id: r.id, atom: e.atom, form, ...(r.shape?.way != null ? { way: r.shape.way } : {}) }] : [];
  });
}

/** The atoms with a p orbital joined to `atom` through bonds between such atoms, itself among them: the run whose p orbitals stand alike. */
function runOf(read: Read, atom: number, bearing: ReadonlySet<number>): number[] {
  const run = [atom];
  const seen = new Set(run);
  for (let i = 0; i < run.length; i++)
    for (const n of read.neighbours.get(run[i]) ?? [])
      if (bearing.has(n) && !seen.has(n)) {
        seen.add(n);
        run.push(n);
      }
  return run;
}

/** The atoms of a run in order from one end to the other, where it is a chain with no branch and no ring; else null. */
function chainOf(read: Read, run: readonly number[]): number[] | null {
  const inside = new Set(run);
  const joined = (id: number) => (read.neighbours.get(id) ?? []).filter((n) => inside.has(n));
  const ends = run.filter((id) => joined(id).length === 1);
  if (ends.length !== 2 || run.some((id) => joined(id).length > 2)) return null;
  const chain = [ends[0]];
  for (let from = -1, on = ends[0]; ; ) {
    const next = joined(on).find((n) => n !== from);
    if (next == null) return chain;
    from = on;
    on = next;
    chain.push(on);
  }
}

/** The least a p orbital's axis along `way` keeps from any bond of the atoms `ids`, in degrees. */
function clearOf(read: Read, ids: readonly number[], way: number): number {
  let least = 90;
  for (const id of ids) for (const b of bondWays(read, id)) least = Math.min(least, apart(b, way), apart(b, way + 180));
  return least;
}

/** How near a bond, in degrees, a p orbital's axis may come before another across the run is looked for. */
const TOO_NEAR = 20;

/**
 * The axis the p orbitals of a run stand along, as a direction up the page: across a double bond; across a chain, from the line of
 * it - not of each bond of its zigzag - so that all stand side by side; alone on an atom, across its one bond, or across the line
 * through its two neighbours. In a ring, on a branched run, or where that would lie along a bond: across that one of its bonds which
 * leaves the lobes clearest of all the bonds there, the most upright of those as clear.
 */
function runAxis(read: Read, run: readonly number[]): number {
  const at = (id: number) => read.at.get(id)!;
  const across = (d: P) => upright(Math.atan2(d.y, d.x) / RAD + 90);
  if (run.length === 1) {
    const ways = bondWays(read, run[0]);
    if (!ways.length) return 90;
    if (ways.length === 1) return upright(ways[0] + 90);
    if (ways.length === 2) return across({ x: Math.cos(ways[0] * RAD) - Math.cos(ways[1] * RAD), y: Math.sin(ways[0] * RAD) - Math.sin(ways[1] * RAD) });
  }
  if (run.length === 2) return across({ x: at(run[1]).x - at(run[0]).x, y: at(run[1]).y - at(run[0]).y });
  const chain = run.length > 2 ? chainOf(read, run) : null;
  if (chain) {
    const d = { x: 0, y: 0 };
    for (let i = 2; i < chain.length; i++) {
      d.x += at(chain[i]).x - at(chain[i - 2]).x;
      d.y += at(chain[i]).y - at(chain[i - 2]).y;
    }
    const way = across(d);
    if (Math.hypot(d.x, d.y) > 1e-6 && clearOf(read, run, way) >= TOO_NEAR) return way;
  }
  const inside = new Set(run);
  const ways = run.flatMap((id) => (read.neighbours.get(id) ?? []).filter((n) => run.length === 1 || inside.has(n)).map((n) => upright(dirOf(at(id), at(n)) + 90)));
  const clear = new Map(ways.map((w) => [w, clearOf(read, run, w)]));
  const best = Math.max(...clear.values());
  return ways.filter((w) => clear.get(w)! > best - 1).sort(nearerUp)[0] ?? 90;
}

/**
 * The ways the `n` hybrids of an atom point: evenly in the widest room its bonds leave - a second and a third pair of an oxygen as
 * its bonds leave them, one opposite the two bonds of a bend. With one bond, an sp straight on from it, one of the others where the
 * third bond of a trigonal atom would be, two as its second and third. With none, the first up. An H written in the atom's label takes
 * its room as a bond to it would: a lone pair of an OH or an NH never stands on the H.
 */
function hybridWays(read: Read, atom: number, forms: readonly OrbitalForm[]): number[] {
  const n = forms.length;
  const written = read.written(atom);
  const ways = [...bondWays(read, atom), ...(written == null ? [] : [turnWithin(written)])].sort((a, b) => a - b);
  if (!ways.length) return Array.from({ length: n }, (_, i) => turnWithin(90 + (360 * i) / n));
  if (ways.length === 1 && n < 3 && !(n === 1 && forms[0] === "sp")) {
    const both = [turnWithin(ways[0] + 120), turnWithin(ways[0] - 120)].sort(nearerUp);
    return both.slice(0, n);
  }
  const gaps = ways.map((w, i) => ({ from: w, wide: i + 1 < ways.length ? ways[i + 1] - w : ways[0] + 360 - w }));
  const widest = Math.max(...gaps.map((g) => g.wide));
  const gap = gaps.filter((g) => g.wide > widest - 1).sort((a, b) => nearerUp(a.from + a.wide / 2, b.from + b.wide / 2))[0];
  return Array.from({ length: n }, (_, i) => turnWithin(gap.from + (gap.wide * (i + 1)) / (n + 1)));
}

/** The first p orbital of each atom that has one, by atom: the ones whose runs stand alike. */
function firstPs(orbitals: readonly Pointed[]): Map<number, number> {
  const first = new Map<number, number>();
  for (const o of orbitals) if (o.form === "p" && !first.has(o.atom)) first.set(o.atom, o.id);
  return first;
}

/** The ways Meno lays the pointed orbitals of a page: a p's axis, up the page; for a hybrid, every way the hybrids of its atom have among them. */
function laidWays(read: Read, orbitals: readonly Pointed[]): Map<number, { axis: number } | { among: readonly number[] }> {
  const out = new Map<number, { axis: number } | { among: readonly number[] }>();
  const first = firstPs(orbitals);
  const bearing = new Set(first.keys());
  const axisOf = new Map<number, number>();
  for (const atom of first.keys()) {
    if (axisOf.has(atom)) continue;
    const run = runOf(read, atom, bearing);
    const axis = runAxis(read, run);
    for (const id of run) axisOf.set(id, axis);
  }
  const later = new Map<number, number>();
  const hybrids = new Map<number, Pointed[]>();
  for (const o of orbitals) {
    if (o.form !== "p") hybrids.set(o.atom, [...(hybrids.get(o.atom) ?? []), o]);
    else {
      // (a second p on its atom across the first, a third between them)
      const k = first.get(o.atom) === o.id ? 0 : (later.get(o.atom) ?? 0) + 1;
      if (k) later.set(o.atom, k);
      out.set(o.id, { axis: upright(axisOf.get(o.atom)! + [0, 90, 45, 135][k % 4]) });
    }
  }
  for (const [atom, them] of hybrids) {
    const among = hybridWays(
      read,
      atom,
      them.map((o) => o.form),
    );
    for (const o of them) out.set(o.id, { among });
  }
  return out;
}

/** How near a way is one Meno would lay, in degrees: past rounding, turned by hand. */
const AS_LAID = 0.5;

function isLaid(way: number, laid: { axis: number } | { among: readonly number[] } | undefined): boolean {
  if (!laid) return false;
  if ("axis" in laid) return Math.min(apart(way, laid.axis), apart(way, laid.axis + 180)) < AS_LAID;
  return laid.among.some((w) => apart(w, way) < AS_LAID);
}

/** An orbital turned by hand, off every way Meno would lay it: one that can be laid again. One free on the page is laid by nothing. */
export function turnedByHand(orbital: Relation, relations: readonly Relation[], page: OrbitalPage): boolean {
  const way = orbital.shape?.way;
  if (way == null || !orbital.ends.length) return false;
  return !isLaid(way, laidWays(readPage(page), pointedOf(relations)).get(orbital.id));
}

/** The way Meno would lay an orbital, nearest the way it points: what the steps of a turn by hand are counted from. Its own way, where it lies so; level, free on the page. */
export function laidWayNear(orbital: Relation, relations: readonly Relation[], page: OrbitalPage): number {
  if (!orbital.ends.length) return 0;
  const way = orbital.shape?.way ?? 90;
  const laid = laidWays(readPage(page), pointedOf(relations)).get(orbital.id);
  if (!laid) return way;
  const ways = "axis" in laid ? [laid.axis, laid.axis + 180] : laid.among;
  return turnWithin([...ways].sort((a, b) => apart(a, way) - apart(b, way))[0]);
}

/** What a turn and a sizing by hand of an orbital catch at: directions - each along, across and against - and sizes. */
export type OrbitalCatches = { ways: readonly number[]; sizes: readonly number[] };

/**
 * What an orbital turned or sized by hand catches at (docs/EDITOR-2D.md, *Orbital lobes*): along and across each bond of its atom, the
 * ways the orbitals on its atom and on the atoms bound to it point, and level and upright; and the regular size and those of the
 * orbitals on its atom or bond and next to it. Free on the page: level and upright, and the sizes of every orbital there.
 */
export function orbitalCatches(orbital: Relation, relations: readonly Relation[], page: OrbitalPage): OrbitalCatches {
  const others = relations.filter((r) => r.kind === "orbital" && r.id !== orbital.id);
  const e = orbital.ends[0];
  const once = (xs: readonly number[]) => [...new Set(xs)];
  if (!e) return { ways: [0], sizes: once([1, ...others.map((r) => r.shape?.size ?? 1)]) };
  const read = readPage(page);
  const bondOf = (id: number) => page.bonds.find((b) => b.id === id);
  const on = (r: Relation): number[] => {
    const x = r.ends[0];
    if (!x) return [];
    if ("atom" in x) return [x.atom];
    const b = "bond" in x ? bondOf(x.bond) : undefined;
    return b ? [b.a, b.b] : [];
  };
  const own = on(orbital);
  const near = new Set(own.flatMap((id) => [id, ...(read.neighbours.get(id) ?? [])]));
  const beside = others.filter((r) => on(r).some((id) => near.has(id)));
  const ways = "atom" in e ? [0, ...bondWays(read, e.atom), ...beside.flatMap((r) => (r.shape?.way != null && r.shape.form && pointed(r.shape.form) ? [r.shape.way] : []))] : [];
  return { ways: once(ways), sizes: once([1, ...beside.map((r) => r.shape?.size ?? 1)]) };
}

/** How far the bonds of the atoms `ids` turned from `before` to `after`, in degrees: the mean, over each bond both have - of the run itself, where it has any. Null where they have none. */
function bondsTurned(before: Read, after: Read, ids: readonly number[]): number | null {
  const inside = new Set(ids);
  const turns = (within: boolean) =>
    ids.flatMap((id) =>
      (before.neighbours.get(id) ?? []).flatMap((n) => {
        if (inside.has(n) !== within || (within && n < id)) return [];
        const [a, b, c, d] = [before.at.get(id), before.at.get(n), after.at.get(id), after.at.get(n)];
        if (!a || !b || !c || !d || !(after.neighbours.get(id) ?? []).includes(n)) return [];
        const by = turnWithin(dirOf(c, d) - dirOf(a, b));
        return [by > 180 ? by - 360 : by];
      }),
    );
  const own = turns(true);
  const all = own.length ? own : turns(false);
  return all.length ? all.reduce((s, t) => s + t, 0) / all.length : null;
}

/** How far a drawing turned as a whole from `before` to `after`, in degrees: the turn that best takes the atoms that moved there. None for fewer than two. */
function wholeTurn(before: Read, after: Read): number {
  const pairs = [...before.at].flatMap(([id, a]) => {
    const b = after.at.get(id);
    return b && Math.hypot(a.x - b.x, a.y - b.y) > 1e-9 ? [[a, b] as const] : [];
  });
  if (pairs.length < 2) return 0;
  const mean = (k: 0 | 1) => ({ x: pairs.reduce((s, p) => s + p[k].x, 0) / pairs.length, y: pairs.reduce((s, p) => s + p[k].y, 0) / pairs.length });
  const [p, q] = [mean(0), mean(1)];
  let [c, s] = [0, 0];
  for (const [a, b] of pairs) {
    const [ax, ay, bx, by] = [a.x - p.x, a.y - p.y, b.x - q.x, b.y - q.y];
    c += ax * bx + ay * by;
    s += ax * by - ay * bx;
  }
  return Math.hypot(c, s) < 1e-12 ? 0 : Math.atan2(s, c) / RAD;
}

/** A way as it is kept: to a millionth of a degree. */
const kept = (deg: number) => turnWithin(Math.round(turnWithin(deg) * 1e6) / 1e6);

/**
 * The relations `after` an edit with each pointed orbital the way it then points (docs/EDITOR-2D.md, *Orbital lobes*): one with no way
 * yet laid as Meno lays it; one that lay so before the edit laid so for the drawing as it now is, its phases on the sides they were;
 * one turned by hand carried by its atom's bonds, as far as they turned. One the edit itself changed is left as the edit says. The
 * same list where none changes.
 */
export function orbitalsSettled(after: readonly Relation[], page: OrbitalPage, before: readonly Relation[], pageBefore: OrbitalPage): readonly Relation[] {
  const now = pointedOf(after);
  if (!now.length) return after;
  const moved = page.atoms !== pageBefore.atoms || page.bonds !== pageBefore.bonds;
  if (!moved && now.every((o) => o.way != null) && before.length === after.length && before.every((r, i) => r === after[i])) return after;
  const readNow = readPage(page);
  const readWas = moved ? readPage(pageBefore) : readNow;
  const was = pointedOf(before);
  const laidWas = laidWays(readWas, was);
  const laidNow = laidWays(readNow, now);
  const held = new Set(before);
  const same = new Set(after.filter((r) => held.has(r)).map((r) => r.id));
  const firstWas = firstPs(was);
  const bearing = new Set(firstWas.keys());
  let whole: number | null = null;
  /** The way an orbital there before points once its atom's bonds have taken it with them. */
  const carried = (o: Pointed): number => {
    if (!moved) return o.way!;
    const ids = o.form === "p" ? runOf(readWas, o.atom, bearing) : [o.atom];
    return o.way! + (bondsTurned(readWas, readNow, ids) ?? (whole ??= wholeTurn(readWas, readNow)));
  };
  const ways = new Map<number, number>();
  const toLay: { o: Pointed; near?: number }[] = [];
  for (const o of now) {
    if (o.way == null) toLay.push({ o });
    else if (same.has(o.id)) {
      const to = carried(o);
      if (isLaid(o.way, laidWas.get(o.id))) toLay.push({ o, near: to });
      else ways.set(o.id, to);
    }
  }
  // (those there before take the nearest of their atom's ways first, one with none yet what they leave)
  const taken = new Map<number, Set<number>>();
  for (const { o, near } of toLay.sort((a, b) => Number(a.near == null) - Number(b.near == null))) {
    const laid = laidNow.get(o.id)!;
    if ("axis" in laid) {
      ways.set(o.id, near != null && apart(near, laid.axis) > 90 ? laid.axis + 180 : laid.axis);
      continue;
    }
    const gone = taken.get(o.atom) ?? new Set<number>();
    taken.set(o.atom, gone);
    const free = laid.among.map((w, i) => ({ w, i })).filter(({ i }) => !gone.has(i));
    const others = now.filter((x) => x.atom === o.atom && x.id !== o.id && x.form !== "p" && x.way != null && !toLay.some((t) => t.o.id === x.id)).map((x) => ways.get(x.id) ?? x.way!);
    const to =
      near != null
        ? free.sort((a, b) => apart(a.w, near) - apart(b.w, near))[0]
        : (free.find(({ w }) => others.every((x) => apart(x, w) > 15)) ?? free[0]);
    gone.add(to.i);
    ways.set(o.id, to.w);
  }
  let changed = false;
  const out = after.map((r) => {
    const way = ways.get(r.id);
    if (way == null || r.kind !== "orbital" || (r.shape?.way != null && apart(way, r.shape.way) < 1e-6)) return r;
    changed = true;
    return { ...r, shape: { ...r.shape, way: kept(way) } };
  });
  return changed ? out : after;
}
