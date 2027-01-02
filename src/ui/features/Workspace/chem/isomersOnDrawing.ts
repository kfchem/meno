/**
 * A drawing's stereoisomers on that drawing (docs/WORKFLOWS.md, *Stereoisomers is Meno's*): every atom where the chemist has it and only the
 * wedges changed, so that the set is compared at a glance. A centre the drawing states already keeps its marks - turned, each up for down,
 * where the isomer has it the other way - and one it leaves open is marked as the layout marks one (lib/layout/stereo `placeStereo`,
 * lib/layout/wedgesForFlat `hydrogensWhereUnread`: a wedge, or an H drawn to carry it). Of a double bond drawn the other way, the smaller
 * side is turned over about it; one drawn straight on is bent first (`bentAt`). None where that cannot be, and the isomer is laid out anew: a double bond in a ring; a
 * side that would lie on something; a centre a drawing in perspective shows by its place, never marked there; one that reads as another, or
 * only by luck, on the places drawn. Pure: no page, no store.
 */
import type { Said, SaidCentre } from "../../../../lib/chem/perception/stereo/compare";
import type { IsomerConfiguration } from "../../../../lib/chem/perception/stereo/configuration";
import { parity } from "../../../../lib/chem/perception/stereo/geometry";
import type { Tetrahedral } from "../../../../lib/chem/perception/stereo/types";
import { unsureStereo } from "../../../../lib/layout/drawn";
import { key, perceive } from "../../../../lib/layout/perceive";
import { placeStereo, type Wedge } from "../../../../lib/layout/stereo";
import { hydrogensWhereUnread } from "../../../../lib/layout/wedgesForFlat";
import * as ownMath from "../../../../lib/ownMath";
import type { Atom, Bond, Model } from "../store/types";
import { turnedOver } from "../utils/selection";
import { degrees, drawingOf, narrowEnd, wedgesStating, wedgesTurned, withWedgeChange } from "./drawing";
import { tetraOfGiven } from "./givenConfiguration";
import { liesOnItself } from "./namedWhereCrossed";
import { nextFree } from "./pieces";
import { stereoOf } from "./stereoOf";

/** What an isomer states, by a drawing's atom ids: each centre as a drawing says one (-1 its H not drawn), each double bond by its two ends, a group on each - the first's on the first - and whether those are on one side. */
export type StatedOn = { centres: ReadonlyMap<number, SaidCentre>; doubles: readonly { ends: readonly [number, number]; refs: readonly [number, number]; cis: boolean }[] };

/** The drawing a structure's blocks were written from, and which of its atoms and bonds, by id, each of the blocks' is, one block after another. */
export type WrittenFrom = { drawn: Model; atoms: readonly number[]; bonds: readonly number[] };

/**
 * `c`, a configuration by the atoms and bonds of the blocks, by the drawing's: null where it names one the drawing has not - a centre in a
 * group a label stands for, a repeat unit's further copy.
 */
export function statedOnDrawing(c: IsomerConfiguration, from: WrittenFrom): StatedOn | null {
  const there = new Set(from.drawn.atoms.map((a) => a.id));
  const id = (k: number) => (k === -1 ? -1 : there.has(from.atoms[k]) ? from.atoms[k] : null);
  const centres = new Map<number, SaidCentre>();
  for (const g of c.centres) {
    const at = id(g.atom);
    const { neighbours, volume } = tetraOfGiven(g);
    const near = neighbours.map(id);
    if (at == null || near.some((n) => n == null)) return null;
    centres.set(at, { neighbours: near as number[], volume });
  }
  const bondOf = new Map(from.drawn.bonds.map((b) => [b.id, b]));
  const doubles: StatedOn["doubles"][number][] = [];
  for (const d of c.doubles) {
    const b = bondOf.get(from.bonds[d.bond]);
    const [p, q] = d.ends.map(id);
    if (!b || p == null || q == null) return null;
    const joined = (x: number, y: number) => from.drawn.bonds.some((o) => o !== b && ((o.a === x && o.b === y) || (o.a === y && o.b === x)));
    if (joined(b.a, p) && joined(b.b, q)) doubles.push({ ends: [b.a, b.b], refs: [p, q], cis: d.cis });
    else if (joined(b.a, q) && joined(b.b, p)) doubles.push({ ends: [b.a, b.b], refs: [q, p], cis: d.cis });
    else return null;
  }
  return { centres, doubles };
}

/** A centre's handedness against its neighbours in rising order, an H - drawn (`plain`) or not - or a lone pair last and unnamed; and those neighbours. */
function handOf({ neighbours, volume }: SaidCentre, plain: ReadonlySet<number>): { near: string; hand: number } {
  const all = neighbours.map((n) => (n === -1 || plain.has(n) ? -1 : n));
  const last = all.indexOf(-1);
  // (the H taken to the last place, and left out: as many places as that passes over are exchanged)
  const passed = last < 0 ? 0 : all.length - 1 - last;
  const named = last < 0 ? all : [...all.slice(0, last), ...all.slice(last + 1)];
  const rising = [...named].sort((p, q) => p - q);
  return { near: rising.join(), hand: volume * (passed % 2 ? -1 : 1) * parity(named.map((n) => rising.indexOf(n))) };
}

/** Whether a centre is drawn (`now`) as it is stated: true, or the other way; null where it states none, or its groups are not those. */
function drawnAs(stated: SaidCentre, now: SaidCentre | undefined, plain: ReadonlySet<number>): boolean | null {
  if (!now) return null;
  const [p, q] = [handOf(stated, plain), handOf(now, plain)];
  return p.near === q.near ? p.hand === q.hand : null;
}

/** Whether a double bond is drawn cis or trans as it is stated: null where it states neither. */
function sidedAs(d: StatedOn["doubles"][number], said: Said): boolean | null {
  const [p, q] = d.ends;
  const now = said.doubles.get(p < q ? `${p},${q}` : `${q},${p}`);
  if (!now) return null;
  const refs = p < q ? d.refs : [d.refs[1], d.refs[0]];
  const turns = (now.refs[0] !== refs[0] ? 1 : 0) + (now.refs[1] !== refs[1] ? 1 : 0);
  return (turns % 2 === 0 ? now.cis : !now.cis) === d.cis;
}

const across = (b: Pick<Bond, "a" | "b">, id: number): number => (b.a === id ? b.b : b.a);

/** `b` with no mark on it. */
const unmarkedBond = (b: Bond): Bond => withWedgeChange(b, { id: b.id, stereo: "none", narrow: undefined });

/** What an atom or a bond keeps of the configuration it stated, and its letters shown: the drawing's it was made from, not the isomer's. */
function forgot<T extends Atom | Bond>(x: T): T {
  const { config: _config, stereoShown: _shown, propertiesShown: _chip, stereoAt: _at, flatKept: _flat, ...rest } = x as T & { propertiesShown?: true };
  void [_config, _shown, _chip, _at, _flat];
  return rest as unknown as T;
}

/** How far apart in depth two atoms are taken as level, in the page's units: a hundredth of a bond. */
const LEVEL = 0.018;

/**
 * The one-atom bridges of a drawing whose rings lie flat with each bridge across them, in front or behind (lib/layout/bridge), by id: none
 * where nothing in it has a depth, or where its rings themselves are seen in space - a cage drawn as a solid, whose centres its places show.
 */
function bridgesOver(m: Model): Set<number> {
  const deep = m.atoms.filter((a) => a.z != null);
  const depths = deep.map((a) => a.z!).sort((p, q) => p - q);
  const level = depths[depths.length >> 1];
  const over = new Set(deep.flatMap((a) => (Math.abs(a.z! - level) > LEVEL ? [a.id] : [])));
  return over.size && m.bonds.every((b) => !(over.has(b.a) && over.has(b.b))) ? over : new Set();
}

/** `m` with the bridges `turned` on the other side of its rings: behind them where they were in front, each mark into them the other way. */
function bridgesTurned(m: Model, bridges: ReadonlySet<number>, turned: ReadonlySet<number>): Model {
  if (!turned.size) return m;
  const level = m.atoms.find((a) => a.z != null && !bridges.has(a.id))?.z ?? 0;
  const into = (b: Bond) => (turned.has(b.a) || turned.has(b.b)) && (b.stereo === "up" || b.stereo === "down");
  return {
    ...m,
    atoms: m.atoms.map((a) => (turned.has(a.id) ? { ...a, z: 2 * level - a.z! } : a)),
    bonds: m.bonds.map((b) => (into(b) ? { ...b, stereo: b.stereo === "up" ? "down" : "up" } : b)),
  };
}

/** Whether a mark of `m` points against the side of the page a drawing with depth has its group on: up to one behind, down to one in front. */
function marksAgainst(m: Model): boolean {
  const at = new Map(m.atoms.map((a) => [a.id, a.z]));
  const degree = degrees(m.bonds);
  return m.bonds.some((b) => {
    if (b.stereo !== "up" && b.stereo !== "down") return false;
    const c = narrowEnd(b, degree);
    const [z, to] = [at.get(c), at.get(across(b, c))];
    return z != null && to != null && (b.stereo === "up" ? to < z - LEVEL : to > z + LEVEL);
  });
}

/** The atoms on `end`'s side of its bond to `other`, `end` with them; null where a ring holds both. */
function sideOf(m: Model, end: number, other: number): Set<number> | null {
  const side = new Set([end]);
  for (const id of side) for (const b of m.bonds) if ((b.a === id || b.b === id) && !(id === end && across(b, id) === other)) side.add(across(b, id));
  return side.has(other) ? null : side;
}

/** `m` with the side `side` of the bond `p`-`q` turned over about it: its atoms mirrored in the bond's line, what pointed up on it down. */
function sideOver(m: Model, side: ReadonlySet<number>, p: number, q: number): Model {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const [a, b] = [at.get(p)!, at.get(q)!];
  const length = ownMath.hypot(b.x - a.x, b.y - a.y);
  const [c, s] = [(b.x - a.x) / length, (b.y - a.y) / length];
  // (seen with the bond level, turned over top to bottom as a selection is, and turned back)
  const level = { ...m, atoms: m.atoms.map((o) => ({ ...o, x: c * (o.x - a.x) + s * (o.y - a.y), y: c * (o.y - a.y) - s * (o.x - a.x) })) };
  const over = turnedOver(level, side, "horizontal", { x: 0, y: 0 });
  const moved = new Map(over.atoms.map((o) => [o.id, { x: a.x + c * o.x - s * o.y, y: a.y + s * o.x + c * o.y }]));
  const change = new Map(over.bonds.map((x) => [x.id, x]));
  // (a side the chemist set for a label, on the other side of the atom where the turn takes it there)
  const cos2 = c * c - s * s;
  const other = { left: "right", right: "left", above: "below", below: "above" } as const;
  const labelled = (o: Atom): Atom => (o.labelSide && (o.labelSide === "left" || o.labelSide === "right" ? cos2 < 0 : cos2 > 0) ? { ...o, labelSide: other[o.labelSide] } : o);
  return {
    atoms: m.atoms.map((o) => {
      if (!moved.has(o.id) || o.id === p || o.id === q) return o;
      const { reads: _reads, ...rest } = labelled(o);
      void _reads;
      return { ...rest, ...moved.get(o.id)! };
    }),
    bonds: m.bonds.map((o) => {
      const x = change.get(o.id);
      if (!x) return o;
      const { behind, behindLaid, doubleMode } = x;
      return { ...withWedgeChange(o, x), ...(behind ? { behind } : {}), ...(behindLaid ? { behindLaid } : {}), ...(doubleMode ? { doubleMode } : {}) };
    }),
  };
}

/** `m` with what hangs on `end` of its double bond to `other` at 120 degrees to it, where it is drawn straight on, as one not known cis or trans is; else as it is. */
function bentAt(m: Model, end: number, other: number): Model {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const on = m.bonds.flatMap((b) => ((b.a === end || b.b === end) && across(b, end) !== other ? [across(b, end)] : []));
  const [e, o] = [at.get(end)!, at.get(other)!];
  if (on.length !== 1) return m;
  const s = at.get(on[0])!;
  const [ux, uy, vx, vy] = [e.x - o.x, e.y - o.y, s.x - e.x, s.y - e.y];
  if (Math.abs(ux * vy - uy * vx) > 0.2 * Math.hypot(ux, uy) * Math.hypot(vx, vy)) return m;
  const side = sideOf(m, end, other);
  if (!side) return m;
  const [cos, sin] = [0.5, Math.sqrt(3) / 2];
  return { ...m, atoms: m.atoms.map((a) => (side.has(a.id) ? { ...a, x: e.x + cos * (a.x - e.x) - sin * (a.y - e.y), y: e.y + sin * (a.x - e.x) + cos * (a.y - e.y) } : a)) };
}

/** `m` with the double bond `d` as it is stated: as drawn, or its smaller side turned over about it - never a side in perspective. Null where neither can be. */
function doubleAs(m: Model, d: StatedOn["doubles"][number]): Model | null {
  const [p, q] = d.ends;
  const on = (b: Bond) => [b.a, b.b].some((x) => x === p || x === q);
  const double = (b: Bond) => (b.a === p && b.b === q) || (b.a === q && b.b === p);
  const open = m.bonds.some((b) => (double(b) && b.stereo === "either") || (on(b) && b.stereo === "wavy"));
  const plain = open ? { ...m, bonds: m.bonds.map((b) => ((double(b) && b.stereo === "either") || (on(b) && b.stereo === "wavy") ? unmarkedBond(b) : b)) } : m;
  const now = sidedAs(d, stereoOf(plain));
  if (now == null) return null;
  if (now) return plain;
  const deep = new Set(m.atoms.flatMap((a) => (a.z != null ? [a.id] : [])));
  // (the smaller; of two alike, the end's that comes later in the drawing)
  const sides = [sideOf(plain, q, p), sideOf(plain, p, q)].flatMap((s) => (s && ![...s].some((id) => deep.has(id)) ? [s] : []));
  const side = sides.sort((s, t) => s.size - t.size)[0];
  return side ? sideOver(plain, side, p, q) : null;
}

/** `m` with each of `centres` stated: its own marks as they are, or turned; one it leaves open marked as the layout would (this file's header). Null where one cannot be. */
function centresAs(m: Model, centres: StatedOn["centres"], bridges: ReadonlySet<number>): Model | null {
  const said = stereoOf(m);
  const turned = new Set<number>();
  const open = new Map<number, SaidCentre>();
  const byId = new Map(m.atoms.map((a) => [a.id, a]));
  for (const [c, stated] of centres) {
    const now = said.centres.get(c);
    if (!now) {
      if (byId.get(c)?.z != null && !(bridges.size && !bridges.has(c))) return null;
      open.set(c, stated);
      continue;
    }
    const as = drawnAs(stated, now, said.plain);
    if (as == null) return null;
    if (!as) turned.add(c);
  }
  let out = m;
  if (turned.size) {
    const stating = wedgesStating(m);
    const marks = m.bonds.flatMap((b) => (turned.has(stating.get(b.id)?.at ?? NaN) ? [{ bond: b, ...stating.get(b.id)! }] : []));
    // (one shown by its place in perspective: no mark of its own to turn)
    if ([...turned].some((c) => !marks.some((w) => w.at === c))) return null;
    const changes = new Map(wedgesTurned(m, marks).map((x) => [x.id, x]));
    out = { ...m, bonds: m.bonds.map((b) => (changes.has(b.id) ? withWedgeChange(b, changes.get(b.id)!) : b)) };
  }
  if (!open.size) return out;
  // (a mark that says nothing at a centre left open - a wavy bond, a wedge that is not read - gives way to the one that states it)
  const degree = degrees(out.bonds);
  const marked = (b: Bond) => b.stereo === "up" || b.stereo === "down" || b.stereo === "wavy";
  return marksPlaced({ ...out, bonds: out.bonds.map((b) => (marked(b) && open.has(narrowEnd(b, degree)) ? unmarkedBond(b) : b)) }, open, bridges);
}

/** `m` with the centres `open`, which state nothing yet, each marked as the layout marks it on the places drawn. */
function marksPlaced(m: Model, open: ReadonlyMap<number, SaidCentre>, bridges: ReadonlySet<number>): Model | null {
  const d = drawingOf(m);
  const place = new Map(m.atoms.map((a, i) => [a.id, i]));
  const tetra = new Map<number, Tetrahedral>();
  for (const [c, t] of open) {
    const near = t.neighbours.map((n) => (n === -1 ? -1 : place.get(n)));
    if (near.some((n) => n == null)) return null;
    const at = place.get(c)!;
    // (a lone pair is left out of a centre's neighbours: only an H not drawn is named)
    tetra.set(at, { neighbours: d.atoms[at].hs > 0 ? (near as number[]) : (near as number[]).filter((n) => n !== -1), volume: t.volume });
  }
  const lengths = d.bonds.map(({ a, b }) => ownMath.hypot(d.atoms[a].x - d.atoms[b].x, d.atoms[a].y - d.atoms[b].y)).sort((p, q) => p - q);
  const k = lengths[lengths.length >> 1] || 1;
  const atoms = d.atoms.map((a) => ({ ...a, x: a.x / k, y: a.y / k }));
  const said = stereoOf(m);
  const centre = (i: number): Tetrahedral | undefined => {
    const t = tetra.get(i) ?? said.centres.get(m.atoms[i].id);
    return t && (tetra.has(i) ? (t as Tetrahedral) : { neighbours: t.neighbours.map((n) => (n === -1 ? -1 : place.get(n)!)), volume: t.volume });
  };
  const mol = perceive({
    atoms: atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}), ...(centre(i) ? { tetra: centre(i)! } : {}) })),
    bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
  });
  const there = d.bonds.flatMap((b): Wedge[] => (b.wedge ? [{ from: b.wedge.narrow, to: b.wedge.narrow === b.a ? b.b : b.a, stereo: b.wedge.stereo }] : []));
  const taken = new Set(there.map((w) => key(w.from, w.to)));
  const pos = new Map(atoms.map((a, i) => [i, { x: a.x, y: a.y }]));
  // (a bridge in front of its rings, or behind them: its bridgeheads marked into it, as the layout has them)
  const level = m.atoms.find((a) => a.z != null && !bridges.has(a.id))?.z ?? 0;
  const bridged = new Map(bridges.size ? m.atoms.flatMap((a, i) => (a.z != null ? [[i, (a.z - level) / k] as const] : [])) : []);
  const insideHeads = new Set(m.atoms.flatMap((a, i) => (bridges.has(a.id) ? mol.neighbours[i].filter((n) => mol.ringBonds.has(key(i, n))) : [])));
  const { wedges, hydrogens } = hydrogensWhereUnread(atoms, d.bonds, tetra, placeStereo(mol, pos, tetra, taken, { stereo: { wedges: there, hydrogens: [] } }, bridged, insideHeads), 1);
  let next = nextFree(m);
  const added = new Map<number, number>();
  const drawnH = hydrogens.map(({ on, at }): Atom => {
    added.set(on, next);
    return { id: next++, x: at.x * k, y: at.y * k, r: 0.9, el: "H" };
  });
  const marks = new Map(wedges.map((w) => [w.to === -1 ? `H${w.from}` : key(w.from, w.to), w]));
  const own = m.bonds.map((b): Bond => {
    const w = marks.get(key(place.get(b.a)!, place.get(b.b)!));
    return w && b.order === 1 ? withWedgeChange(b, { id: b.id, stereo: w.stereo, narrow: m.atoms[w.from].id, display: undefined }) : b;
  });
  const toH = hydrogens.map(({ on }): Bond => {
    const w = marks.get(`H${on}`);
    const id = m.atoms[on].id;
    return { id: next++, a: id, b: added.get(on)!, order: 1, stereo: w?.stereo ?? "none", ...(w ? { narrow: id } : {}) };
  });
  return { ...m, atoms: [...m.atoms, ...drawnH], bonds: [...own, ...toH] };
}

/** The centres of `m`, by id, that read only by luck: a little moved, they would read the other way (lib/layout/drawn `unsureStereo`). */
function byLuck(m: Model): Set<number> {
  const d = drawingOf(m);
  return new Set(unsureStereo(d.atoms, d.bonds).atoms.map((i) => m.atoms[i].id));
}

/** What a drawing states, which of it only by luck, and at how many places it lies on itself: asked once for all of its isomers. */
const read = new WeakMap<Model, { said: Said; luck: ReadonlySet<number>; lies: number }>();
function readOnce(drawing: Model): { said: Said; luck: ReadonlySet<number>; lies: number } {
  let found = read.get(drawing);
  if (!found) read.set(drawing, (found = { said: stereoOf(drawing), luck: byLuck(drawing), lies: liesOnItself(drawing).length }));
  return found;
}

/** Whether `m`, made of `drawing`, states what `to` says, every other centre, double bond and axis as `drawing` has it, and nothing more; none of `to`'s centres read only by luck where it was not so before. */
function statesAll(m: Model, drawing: Model, to: StatedOn): boolean {
  const [{ said: was, luck: before }, now] = [readOnce(drawing), stereoOf(m)];
  if (![...to.centres].every(([c, t]) => drawnAs(t, now.centres.get(c), now.plain) === true)) return false;
  if (!to.doubles.every((d) => sidedAs(d, now) === true)) return false;
  const named = new Set(to.doubles.map(({ ends: [p, q] }) => (p < q ? `${p},${q}` : `${q},${p}`)));
  for (const [c, t] of now.centres) if (!to.centres.has(c) && drawnAs(t, was.centres.get(c), now.plain) !== true) return false;
  for (const [k, d] of now.doubles) {
    if (named.has(k)) continue;
    const before = was.doubles.get(k);
    if (!before || (before.cis === d.cis) !== (before.refs.filter((r, i) => r !== d.refs[i]).length % 2 === 0)) return false;
  }
  if (was.axes.size !== now.axes.size || [...now.axes].some(([k, s]) => was.axes.get(k) !== s)) return false;
  return ![...byLuck(m)].some((c) => to.centres.has(c) && !before.has(c));
}

/** The isomer `to` of `drawing` on its places (this file's header), or null where it cannot be drawn there. */
export function isomerOn(drawing: Model, to: StatedOn): Model | null {
  // (a centre given one way is in no group of both, or of either, any more)
  const given = (a: Atom): Atom => {
    const { stereoGroup, ...rest } = forgot(a);
    return stereoGroup && !(to.centres.has(a.id) && stereoGroup.kind !== "abs") ? { ...rest, stereoGroup } : rest;
  };
  let sided: Model | null = { ...drawing, atoms: drawing.atoms.map(given), bonds: drawing.bonds.map(forgot) };
  for (const d of to.doubles) if (sided) sided = doubleAs(bentAt(bentAt(sided, d.ends[0], d.ends[1]), d.ends[1], d.ends[0]), d);
  if (!sided) return null;
  // (a bridge drawn across flat rings: in front of them or behind, whichever has its bridgeheads marked into it, as the layout marks them - as
  //  drawn, where both do)
  const bridges = bridgesOver(sided);
  const ways = bridges.size <= MOST_BRIDGES ? [...bridges].reduce<number[][]>((all, b) => [...all, ...all.map((w) => [...w, b])], [[]]) : [[]];
  const at = new Map(drawing.atoms.map((a) => [a.id, a]));
  let best: { m: Model; beside: number } | null = null;
  for (const way of ways) {
    if (best?.beside === 0) break;
    const m = centresAs(bridgesTurned(sided, bridges, new Set(way)), to.centres, bridges);
    if (!m || !statesAll(m, drawing, to) || (marksAgainst(m) && !marksAgainst(drawing))) continue;
    const beside = headsMarkedBeside(m, bridges);
    if (best && best.beside <= beside) continue;
    const stood = m.atoms.length === drawing.atoms.length && m.atoms.every((a) => at.get(a.id)!.x === a.x && at.get(a.id)!.y === a.y);
    if (stood || lying(m, at) <= readOnce(drawing).lies) best = { m, beside };
  }
  return best && best.m;
}

/** At how many places `m` lies on itself, as Clean-up counts them (./namedWhereCrossed `liesOnItself`) - but an H drawn to carry a mark, not of the drawing (`there`), stands in a ring where rings meet, as the layout draws a steroid's: no such place. */
const lying = (m: Model, there: ReadonlyMap<number, unknown>): number => liesOnItself(m).filter((of) => of.length < 5 || of.every((id) => there.has(id))).length;

/** How many marks of `m` are at the bridgeheads of `bridges` and on another bond than into the bridge. */
function headsMarkedBeside(m: Model, bridges: ReadonlySet<number>): number {
  if (!bridges.size) return 0;
  const heads = new Set(m.bonds.flatMap((b) => (bridges.has(b.a) ? [b.b] : bridges.has(b.b) ? [b.a] : [])));
  const degree = degrees(m.bonds);
  return m.bonds.filter((b) => (b.stereo === "up" || b.stereo === "down") && heads.has(narrowEnd(b, degree)) && !bridges.has(across(b, narrowEnd(b, degree)))).length;
}

/** Of how many bridges each is tried in front of its rings and behind them, two ways for each. */
const MOST_BRIDGES = 3;

/** On how many drawings laid out anew another isomer is tried before it is laid out itself. */
const MOST_BASES = 4;

/**
 * Each of a drawing's isomers drawn: on the drawing (`isomerOn`) wherever it can be; one that cannot, on the drawing laid out anew of another
 * that could not, so that those are alike too; else `anew`. `stated` says an isomer by a drawing's atoms: `null` asks by those of the
 * drawing itself. `pause`: a breath for the page between two of them.
 */
export async function isomersDrawnOn<M extends Model>(
  drawing: Model,
  count: number,
  stated: (k: number, laid: M | null) => StatedOn | null,
  anew: (k: number) => Promise<M>,
  mayServe: (laid: M) => boolean,
  pause: () => Promise<void>,
): Promise<(M | Model)[]> {
  const out: (M | Model)[] = [];
  const bases: M[] = [];
  for (let k = 0; k < count; k++) {
    await pause();
    const own = stated(k, null);
    let made: M | Model | null = own && isomerOn(drawing, own);
    for (const base of bases) {
      if (made) break;
      const on = stated(k, base);
      made = on && isomerOn(base, on);
    }
    if (!made) {
      const laid = await anew(k);
      const of = bases.length < MOST_BASES && mayServe(laid) ? stated(k, laid) : null;
      if (of && statesAll(laid, laid, of)) bases.push(laid);
      made = laid;
    }
    out.push(made);
  }
  return out;
}
