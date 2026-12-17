/**
 * A one-atom bridge drawn inside the ring it spans (docs/LAYOUT-2D.md, *A one-atom bridge inside its ring*).
 *
 * Where one atom bridges two atoms of a cycle of five or six - a bicyclo[2.1.1], [2.2.1] or [3.1.1] unit - in a ring system drawn
 * flat that holds a ring more than the unit, the cycle through both bridgeheads that leaves the bridge out - the main ring - is laid
 * as a regular polygon, the base the rest of the system is fused onto, and the bridge sits inside it, `BRIDGE_IN` of a bond off the
 * bridgeheads' line toward the ring's middle: the smaller ring (four in five, five in six) lies inside the larger. The bridge is a
 * layer in front of the ring or behind it, as the stereocentres say, so that a bridgehead's wedge goes on its bond into the bridge
 * and a group on the bridge, crossing the ring's far bond, crosses it in front or behind, the bond behind broken there; that group
 * leaves straight away from the bridgeheads, `GROUP_OUT` long, to clear the bond it crosses.
 *
 * Pure: the units are found from the molecule's graph and its ring set alone.
 */
import { turnedConfigurations } from "./cage";
import { centroid, dist, type Point } from "./geometry";
import { isMetal, type Molecule, type RingSystem } from "./perceive";
import { MACROCYCLE } from "./ringSystem";
import { sharesThreeAtoms } from "../chem/perception/rings";
import * as ownMath from "../ownMath";

/** How far inside its ring a one-atom bridge sits off the line between its bridgeheads, in bonds. */
export const BRIDGE_IN = 0.3;

/**
 * How long the bond from a one-atom bridge inside its ring to a group on it is drawn, in bonds: long enough that the group's atom,
 * past the ring's far bond, clears it by 0.6 or more, its label clear of that bond - 0.65 past a pentagon's, 0.73 past a hexagon's.
 */
export const GROUP_OUT = 1.3;

/** A one-atom bridge across a ring of five or six, drawn inside it. */
export type BridgeInside = {
  /** The main ring, in order round: a bridgehead, one path, the other bridgehead, the other path back. */
  main: number[];
  /** The bridge atom. */
  bridge: number;
  /** Its two bridgeheads, in the main ring. */
  heads: readonly [number, number];
  /** The system's ring through the bridge that is kept (by its index in `Molecule.rings`): the small ring that lies inside the main one. */
  kept: number;
  /** The system's other ring of the unit (by its index), whose place the main ring takes; none where that ring is the main ring already. */
  swapped: number | null;
};

/**
 * The one-atom bridges of a ring system to draw inside their rings: each atom of the system with two neighbours in it, those two not
 * bonded to each other, and two paths between them, sharing no atom, that close a cycle of five or six (the main ring) - the bridge,
 * its bridgeheads and the two paths a bicycle and nothing more, holding two of the system's rings, every ring through the bridge
 * among them. Only in a system of three rings or more, with no metal in it: a bicycle on its own - norbornane, camphor - is drawn as
 * it always is. Of two one-atom bridges across the same bridgeheads (a bicyclo[2.1.1]), the barer goes inside - the one with fewer
 * bonds out of the system, then the first in the molecule's order - and the other, fused on or carrying more, on the outline; two
 * units never share a ring, and no unit's bridge lies on another's main ring.
 */
export function bridgesInside(mol: Molecule, sys: RingSystem): BridgeInside[] {
  if (sys.rings.length < 3 || sys.atoms.some((a) => isMetal(mol.el[a]))) return [];
  const inSys = new Set(sys.atoms);
  const within = (a: number) => mol.neighbours[a].filter((b) => inSys.has(b));
  const bridges = sys.atoms.filter((x) => within(x).length === 2).sort((p, q) => mol.neighbours[p].length - mol.neighbours[q].length || p - q);
  const out: BridgeInside[] = [];
  const ringsTaken = new Set<number>();
  for (const x of bridges) {
    const unit = unitAt(mol, sys, x, within);
    if (!unit) continue;
    if ([unit.kept, unit.swapped ?? unit.kept].some((r) => ringsTaken.has(r)) || within(x).some((h) => !unit.heads.includes(h))) continue;
    if (out.some((u) => unit.main.includes(u.bridge) || u.main.includes(unit.bridge))) continue;
    out.push(unit);
    ringsTaken.add(unit.kept);
    for (const r of mol.ringsOf[x]) ringsTaken.add(r);
    for (const r of sys.rings) if (mol.rings[r].every((a) => unit.main.includes(a) || a === x)) ringsTaken.add(r);
  }
  // (and only where nothing else of the system is bridged, nor a macrocycle: its rings, each main ring in, its small rings inside out,
  // share two atoms at most, two by two)
  const rings = sys.rings.flatMap((r) => (out.some((u) => u.kept === r) ? [] : [out.find((u) => u.swapped === r)?.main ?? mol.rings[r]]));
  if (rings.some((r, i) => r.length >= MACROCYCLE || rings.some((q, j) => j > i && sharesThreeAtoms(q, r)))) return [];
  return out;
}

/** The unit bridged by `x` (`bridgesInside`), or none. */
function unitAt(mol: Molecule, sys: RingSystem, x: number, within: (a: number) => number[]): BridgeInside | null {
  const [h1, h2] = within(x);
  if (mol.neighbours[h1].includes(h2)) return null;
  // (every path from one bridgehead to the other, not through the bridge, with one to three atoms between)
  const paths: number[][] = [];
  const walk = (at: number, path: number[]) => {
    for (const n of within(at)) {
      if (n === x || n === h1 || path.includes(n)) continue;
      if (n === h2) {
        if (path.length) paths.push([...path]);
        continue;
      }
      if (path.length < 3) walk(n, [...path, n]);
    }
  };
  walk(h1, []);
  for (let i = 0; i < paths.length; i++)
    for (let j = i + 1; j < paths.length; j++) {
      const [p, q] = [paths[i], paths[j]];
      const size = p.length + q.length + 2;
      if ((size !== 5 && size !== 6) || p.some((a) => q.includes(a))) continue;
      const atoms = new Set([h1, h2, x, ...p, ...q]);
      // (a bicycle and nothing more: as many bonds among its atoms as atoms, and one)
      let bonds = 0;
      for (const a of atoms) bonds += mol.neighbours[a].filter((b) => atoms.has(b)).length;
      if (bonds / 2 !== atoms.size + 1) continue;
      const inside = sys.rings.filter((r) => mol.rings[r].every((a) => atoms.has(a)));
      const throughX = inside.filter((r) => mol.rings[r].includes(x));
      if (inside.length !== 2 || !throughX.length || mol.ringsOf[x].some((r) => !inside.includes(r))) continue;
      const kept = [...throughX].sort((r, t) => mol.rings[r].length - mol.rings[t].length || r - t)[0];
      const other = inside.find((r) => r !== kept)!;
      const main = [h1, ...p, h2, ...[...q].reverse()];
      return { main, bridge: x, heads: [h1, h2], kept, swapped: mol.rings[other].includes(x) ? other : null };
    }
  return null;
}

/** Each molecule `onMainRings` made, with each of its systems' units: by ring index, as that molecule has its rings. */
const insideOf = new WeakMap<Molecule, Map<RingSystem, readonly BridgeInside[]>>();

/**
 * The molecule with the system's rings those it is drawn from with its bridges inside: each unit's main ring in place of the ring it
 * takes the place of (`BridgeInside.swapped`), each atom's rings to match - a copy, its other rings, systems and all else the
 * molecule's own; the molecule itself where there is no unit. The ring placement takes it like any ring set; the shapes it is eased
 * toward and measured by know each main ring as a ring to keep regular and each small ring inside as the one that gives
 * (`insideRings`).
 */
export function onMainRings(mol: Molecule, sys: RingSystem, units: readonly BridgeInside[]): Molecule {
  if (!units.length) return mol;
  const rings = mol.rings.slice();
  for (const u of units) if (u.swapped != null) rings[u.swapped] = [...u.main];
  const ringsOf = mol.ringsOf.slice();
  for (const a of sys.atoms) ringsOf[a] = [];
  for (const i of [...sys.rings].sort((p, q) => p - q)) for (const a of rings[i]) ringsOf[a].push(i);
  const out = { ...mol, rings, ringsOf };
  // (each unit as the copy has it: its main ring one of the system's rings now)
  const own = units.map((u) => ({ ...u, swapped: null }));
  insideOf.set(out, new Map([...(insideOf.get(mol) ?? []), [sys, own]]));
  return out;
}

/** A system's units of a molecule `onMainRings` made (none for any other): each with its main ring among the system's rings. */
export function insideUnits(mol: Molecule, sys: RingSystem): readonly BridgeInside[] {
  return insideOf.get(mol)?.get(sys) ?? [];
}

/** The bridge atoms of every unit of a molecule `onMainRings` made (none for any other). */
export function insideBridges(mol: Molecule): ReadonlySet<number> {
  return new Set([...(insideOf.get(mol)?.values() ?? [])].flatMap((units) => units.map((u) => u.bridge)));
}

/** The index of the system's ring that is a unit's main ring, of a molecule `onMainRings` made: the ring to lay first. */
export function mainRingIndex(mol: Molecule, sys: RingSystem, u: BridgeInside): number {
  return sys.rings.find((r) => mol.rings[r].length === u.main.length && mol.rings[r].every((a) => u.main.includes(a)))!;
}

/**
 * Of a molecule made by `onMainRings`, each unit's main ring - laid regular, not arcing round its bridge - its small ring inside,
 * which gives, and its bridge atom, which the easing of the rings leaves to be set again (`setInside`); of one system, or of all.
 * None for any other molecule.
 */
export function insideRings(mol: Molecule, sys?: RingSystem): { main: number[]; kept: number[]; bridge: number }[] {
  const of = insideOf.get(mol);
  if (!of) return [];
  return [...of].flatMap(([s, units]) => (sys && s !== sys ? [] : units.map((u) => ({ main: mol.rings[mainRingIndex(mol, s, u)], kept: mol.rings[u.kept], bridge: u.bridge }))));
}

/**
 * Each unit's bridge set inside its main ring, as laid: on the line through the bridgeheads' middle square to the line between
 * them, `BRIDGE_IN` off it toward the ring's middle - or, the bridgeheads across the ring from each other (a 1,4 bridge of a
 * six-membered ring), toward the side with more room among the system's atoms out of the ring. `pos` itself, changed.
 */
export function setInside(units: readonly BridgeInside[], pos: Map<number, Point>): Map<number, Point> {
  for (const u of units) {
    const [p, q] = u.heads.map((h) => pos.get(h));
    if (!p || !q || u.main.some((a) => !pos.has(a))) continue;
    const { mid, normal } = across(p, q);
    const c = centroid(u.main.map((a) => pos.get(a)!));
    const off = (c.x - mid.x) * normal.x + (c.y - mid.y) * normal.y;
    let side = Math.sign(off);
    if (Math.abs(off) < 1e-6) {
      const others = [...pos].filter(([a]) => a !== u.bridge && !u.main.includes(a)).map(([, v]) => v);
      const room = (s: number) => Math.min(Infinity, ...others.map((o) => dist(o, { x: mid.x + s * normal.x, y: mid.y + s * normal.y })));
      side = room(1) >= room(-1) - 1e-9 ? 1 : -1;
    }
    pos.set(u.bridge, { x: mid.x + side * BRIDGE_IN * normal.x, y: mid.y + side * BRIDGE_IN * normal.y });
  }
  return pos;
}

/** The middle of two points and the unit normal to the line between them. */
function across(p: Point, q: Point): { mid: Point; normal: Point } {
  const l = dist(p, q) || 1;
  return { mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, normal: { x: -(q.y - p.y) / l, y: (q.x - p.x) / l } };
}

/** A group's first bond off a ring system held as the system's drawing set it (assemble `heldExits`): its direction (`hints`) and length. */
export type HeldExit = { from: number; to: number; len: number };

/**
 * The bonds out of the system from each bridge inside its ring, as laid (`setInside`): a bridge with one group on it has that bond
 * straight away from its bridgeheads, `GROUP_OUT` long, across the middle of the ring's far bond - only where it meets that bond
 * clear of its ends (not a 1,3 bridge of a six-membered ring, whose line runs through the far atom). The group's atom is at the
 * bridge's depth: the bond crossing the ring's is in front of it or behind it with the bridge. A bridge with two groups or none: none.
 */
export function insideExits(
  mol: Molecule,
  sys: RingSystem,
  units: readonly BridgeInside[],
  pos: Map<number, Point>,
): { hints: Map<number, Map<number, Point>>; exits: HeldExit[] } {
  const inSys = new Set(sys.atoms);
  const hints = new Map<number, Map<number, Point>>();
  const exits: HeldExit[] = [];
  for (const u of units) {
    const groups = mol.neighbours[u.bridge].filter((b) => !inSys.has(b));
    const at = pos.get(u.bridge);
    if (groups.length !== 1 || !at) continue;
    const [p, q] = u.heads.map((h) => pos.get(h)!);
    const { mid } = across(p, q);
    const l = dist(at, mid) || 1;
    const way = { x: (at.x - mid.x) / l, y: (at.y - mid.y) / l };
    if (!crossesBondMiddle(u.main.map((a) => pos.get(a)!), at, way)) continue;
    hints.set(u.bridge, new Map([[groups[0], { x: at.x + way.x, y: at.y + way.y }]]));
    exits.push({ from: u.bridge, to: groups[0], len: GROUP_OUT });
  }
  return { hints, exits };
}

/** Whether the ray from `at` along `way` leaves the polygon `ring` through one of its sides clear of both its ends (a quarter of a bond). */
function crossesBondMiddle(ring: readonly Point[], at: Point, way: Point): boolean {
  let nearest = Infinity;
  let clear = false;
  ring.forEach((a, k) => {
    const b = ring[(k + 1) % ring.length];
    const e = { x: b.x - a.x, y: b.y - a.y };
    const den = way.x * e.y - way.y * e.x;
    if (Math.abs(den) < 1e-12) return;
    const w = { x: a.x - at.x, y: a.y - at.y };
    const t = (w.x * e.y - w.y * e.x) / den;
    const s = (w.x * way.y - w.y * way.x) / den;
    if (t <= 1e-9 || s < 0 || s > 1 || t >= nearest) return;
    nearest = t;
    const side = ownMath.hypot(e.x, e.y);
    clear = Math.min(s, 1 - s) * side >= 0.25;
  });
  return clear;
}

/**
 * Which side of its ring each bridge is drawn on: 1 in front, -1 behind - the first, all in front first, that shows the most of the
 * system's stereocentres as given (cage `turnedConfigurations`, the bridge at its depth, the rest at 0). As a depth for each atom
 * of the system, and for the group held on a bridge (`insideExits`) the bridge's.
 */
export function insideDepth(given: Molecule, sys: RingSystem, units: readonly BridgeInside[], pos: Map<number, Point>, exits: readonly HeldExit[]): Map<number, number> {
  const depthOf = (turn: number) => {
    const depth = new Map<number, number>(sys.atoms.map((a) => [a, 0]));
    units.forEach((u, k) => depth.set(u.bridge, (turn >> k) & 1 ? -1 : 1));
    return depth;
  };
  let depth = depthOf(0);
  let turned = turnedConfigurations(given, sys.atoms, pos, depth);
  for (let turn = 1; turned && turn < 1 << Math.min(units.length, 4); turn++) {
    const other = depthOf(turn);
    const t = turnedConfigurations(given, sys.atoms, pos, other);
    if (t < turned) [depth, turned] = [other, t];
  }
  for (const x of exits) depth.set(x.to, depth.get(x.from)!);
  return depth;
}
