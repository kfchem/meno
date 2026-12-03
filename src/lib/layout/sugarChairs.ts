/**
 * Sugars drawn as chairs (docs/LAYOUT-2D.md, *Sugars and nucleosides*): where every sugar unit of a structure is one whose chair is known
 * (the core's `knownChair`) and every sugar chain of it is free, each unit is a level chair - C1 at the right-hand end, the ring O at the
 * back right, C2 and C3 in front, C4 at the left-hand end, the ring numbered clockwise as seen from above - in the chair the core names;
 * otherwise none is, and every unit is drawn flat (one kind per structure). The places are the core's own pictures of a chair
 * (perception/projection: `drawn`), so that the tools find every unit drawn so a chair of theirs. Where every chain is on an aglycone
 * instead - a glycoside - its chairs are set onto the aglycone's drawing with the sugars flat (`onAglycone`).
 *
 * Each unit is handed to the engine as a ring system laid out already - its places, its depth, and where each group goes: on its axial or
 * equatorial place, as the chair puts it - held level and never turned: a unit hung from another by its glycosidic atom is only moved,
 * so that the atom sits one bond from each of the two places it has. What is not a ring goes by the general rules. Then each link is
 * bent and each group turned clear of the labels it meets, in the one place that does so for every chair of a sugar (./chairTurns).
 */
import { knownChair, sideOnPicture, type ChairWay } from "../chem/perception/chairChoice";
import { chair, flipped } from "../chem/perception/projection/solids";
import { drawn } from "../chem/perception/projection/views";
import { factsOf } from "../chem/perception/facts";
import type { SugarChain } from "../chem/perception/sugars";
import { GROUP_TURN, LINK_ANGLE, LINK_TURN } from "./chairTurns";
import type { Layout2D } from "./engine";
import type { Point } from "./geometry";
import type { LayoutAtom, LayoutInput, Molecule } from "./perceive";

/** A unit laid out as a chair: its ring's atoms' places and depth, where each of their groups goes, and the groups on a wavy bond. */
export type ChairLaid = { pos: Map<number, Point>; depth: Map<number, number>; hints: Map<number, Map<number, Point>>; wavy: [number, number][] };

/**
 * Whether the sugars of `mol` are drawn as chairs: each unit's ring system laid out as its chair, by the system's index; none where they
 * are drawn flat.
 */
export function sugarChairs(mol: Molecule): Map<number, ChairLaid> | null {
  const { units, chains } = mol.sugars;
  if (!units.length) return null;
  // (a chain on an aglycone - a glycoside of a steroid, a macrolide's sugars - is laid onto its aglycone's drawing after it: `onAglycone`)
  if (!chains.every((c) => c.free)) return null;
  const out = new Map<number, ChairLaid>();
  for (const unit of units) {
    const known = knownChair(mol.input, unit);
    if (!known) return null;
    const laid = unitOnChair(unit.atoms, known.way);
    if (!laid) return null;
    const system = mol.systemOf[unit.c1];
    // (a unit with a star or a metal in its system is none of these)
    if (system < 0 || mol.systems[system].atoms.length !== unit.atoms.length) return null;
    out.set(system, laid);
  }
  return out;
}

/**
 * The chair a unit is drawn as: of the core's four pictures of a chair and every way round of the ring on each, the one that is the chair
 * `way` names, C1 at the right-hand end and C4 at the left, the ring O behind C2 and right of the ring's middle, the ring numbered clockwise
 * as seen. `ring`: C1 first, the ring O last.
 */
export function unitOnChair(ring: readonly number[], way: ChairWay): ChairLaid | null {
  for (const flip of [false, true]) {
    for (const form of [1, 0] as const) {
      const solid = flip ? flipped(chair()) : chair();
      const d = drawn(solid, form);
      if (!d) continue;
      for (let turn = 0; turn < 6; turn++) {
        for (const dir of [1, -1]) {
          const k = ring.map((_, i) => (turn + dir * i + 6) % 6);
          const p = k.map((j) => d.atoms[j]);
          const axial0 = d.free.find((f) => f.free.at === k[0] && f.free.kind === "axial")!;
          if (sideOnPicture(p, axial0) !== way.side) continue;
          const xs = p.map((q) => q.x);
          const mx = xs.reduce((s, v) => s + v, 0) / 6;
          const my = p.reduce((s, q) => s + q.y, 0) / 6;
          const right = p[0].x >= Math.max(...xs) - 1e-9;
          const left = p[3].x <= Math.min(...xs) + 1e-9;
          const back = p[5].z < p[1].z && p[5].z < p[2].z && p[5].x > mx;
          // (clockwise as seen: the signed area of the ring, y up, negative)
          const area = p.reduce((s, q, i) => s + q.x * p[(i + 1) % 6].y - p[(i + 1) % 6].x * q.y, 0);
          if (!right || !left || !back || area >= 0) continue;
          const pos = new Map<number, Point>();
          const depth = new Map<number, number>();
          const hints = new Map<number, Map<number, Point>>();
          ring.forEach((a, i) => {
            const here = { x: p[i].x - mx, y: p[i].y - my };
            pos.set(a, here);
            depth.set(a, p[i].z);
            const on = way.places.get(a);
            const toward = new Map<number, Point>();
            for (const f of d.free.filter((f) => f.free.at === k[i])) {
              const group = f.free.kind === "axial" ? on?.ax : on?.eq;
              if (group != null && group >= 0) toward.set(group, { x: here.x + f.x, y: here.y + f.y });
            }
            if (toward.size) hints.set(a, toward);
          });
          const wavy = way.wavy.flatMap((g): [number, number][] => {
            const at = ring.find((a) => way.places.get(a)?.eq === g);
            return at != null ? [[at, g]] : [];
          });
          return { pos, depth, hints, wavy };
        }
      }
    }
  }
  return null;
}

/** How far, in degrees, a chain's bond to its aglycone may turn from the place the chair gives it (as a link between two chairs: chairTurns). */
const AGLYCONE_TURN = LINK_TURN;

/** How fine that turn is tried, in degrees. */
const AGLYCONE_STEP = 0.5;

/** Beside the turn that serves the angle at the aglycone's atom best, the turns tried too: every so many degrees. */
const AGLYCONE_EVERY = 5;

/**
 * A glycoside's sugars as chairs on its aglycone (docs/LAYOUT-2D.md, *Sugars and nucleosides*): `flat`, the structure as it is drawn with
 * its sugars flat, with each sugar chain on an aglycone - every chain of the structure is one, and every unit of each a six-ring whose
 * chair is known - laid out as it is laid out free (`layout`), the aglycone's atom and the atoms bound to it standing for the aglycone,
 * and set onto the aglycone's drawing, which is not moved. The chain is held level as it is drawn free - its reducing end's C1 at the
 * right-hand end - and only moved, so that C1 sits one bond from the aglycone's atom along the direction the chair gives that bond,
 * turned by no more than a link between two chairs may turn (chairTurns `LINK_TURN`): at an atom with one other bond, the angle there
 * as near the link's best as the turn allows and within its bounds; at one with more, the bond as near the middle of the widest gap as
 * it allows, at least the link's least angle from each other bond. The drawings, each chain at each of the turns it can take, the
 * nearest first - the caller takes the first in which nothing lies on anything and the compound reads back as given; none where a chain
 * cannot be so set, or so laid out free is not chairs, each in the chair it has in the whole structure. Not where the aglycone's atom is,
 * or is bound to, a carbon of a saturated six-ring of carbons three of which carry an O or an N (a cyclitol: chairs beside the cyclitol
 * drawn flat would draw two kinds of one thing).
 */
export function onAglycone(mol: Molecule, flat: Layout2D, layout: (input: LayoutInput) => Layout2D): Layout2D[] {
  const { units, chains } = mol.sugars;
  const input = mol.input;
  if (!chains.length || chains.some((c) => c.free || c.aglycone.length !== 1)) return [];
  if (units.some((u) => u.atoms.length !== 6 || !knownChair(input, u))) return [];
  const facts = factsOf(input);
  const order = (a: number, b: number) => input.bonds.find((k) => (k.a === a && k.b === b) || (k.a === b && k.b === a))?.order;
  const cyclitol = (z: number) =>
    facts.ringsAt[z].some((r) => {
      const ring = facts.rings[r];
      if (ring.length !== 6 || ring.some((a) => input.atoms[a].el !== "C") || ring.some((a, i) => order(a, ring[(i + 1) % 6]) !== 1)) return false;
      return ring.filter((a) => facts.around[a].some((b) => !ring.includes(b) && (input.atoms[b].el === "O" || input.atoms[b].el === "N"))).length >= 3;
    });
  // each chain laid out as it is free, and the ways it can be set onto the aglycone
  const each: { side: number[]; ways: Way[] }[] = [];
  for (const chain of chains) {
    const c1 = units[chain.reducing].c1;
    const x = chain.aglycone[0];
    if ([x, ...mol.neighbours[x].filter((b) => b !== c1)].some(cyclitol)) return [];
    const side = sideOf(mol, c1, x);
    if (side.has(x)) return [];
    // (first, from the chair's own place for the bond - its group turned at most as far as any - whether it can meet x at all: the
    //  chain is laid out alone only where it can)
    const laid = unitOnChair(units[chain.reducing].atoms, knownChair(input, units[chain.reducing])!.way);
    const place = laid?.hints.get(c1)?.get(x);
    if (!laid || !place) return [];
    const from = laid.pos.get(c1)!;
    if (!turnsAt(mol, c1, x, flat, { x: from.x - place.x, y: from.y - place.y }, AGLYCONE_TURN + GROUP_TURN).length) return [];
    const ways = chainWays(mol, chain, [...side].sort((p, q) => p - q), c1, x, flat, layout);
    if (!ways.length) return [];
    each.push({ side: [...side], ways });
  }
  // (every chain in each of its ways, the first ways first: at most DRAWINGS_TRIED drawings)
  const out: Layout2D[] = [];
  const pick = (k: number, drawing: Layout2D) => {
    if (out.length >= DRAWINGS_TRIED) return;
    if (k === each.length) return void out.push(drawing);
    for (const way of each[k].ways) pick(k + 1, setOnto(drawing, way, new Set(each[k].side)));
  };
  pick(0, withoutSugarStereo(flat, new Set(each.flatMap((e) => e.side))));
  return out;
}

/** How many drawings of a glycoside's chains on its aglycone are offered at most. */
const DRAWINGS_TRIED = 16;

/** The atoms on C1's side of its bond to `x`, C1 among them: `x` among them too where the side leads back to it. */
function sideOf(mol: Molecule, c1: number, x: number): Set<number> {
  const side = new Set([c1]);
  const todo = mol.neighbours[c1].filter((b) => b !== x);
  todo.forEach((b) => side.add(b));
  while (todo.length) {
    for (const b of mol.neighbours[todo.pop()!]) {
      if (side.has(b)) continue;
      side.add(b);
      todo.push(b);
    }
  }
  return side;
}

/** A chain's drawing set onto the aglycone: its atoms' places, depth and what is drawn on them, by the whole structure's atoms. */
type Way = Pick<Layout2D, "wedges" | "hydrogens" | "bold" | "toward" | "dashed"> & { pos: Map<number, Point>; depth: Map<number, number>; solid: Set<number>; wavy: [number, number][] };

/**
 * The ways chain `chain` can be set onto the aglycone's atom `x` in `flat`, the best first (`onAglycone`): `side`, its atoms, laid out
 * with `x` and the atoms bound to it standing for the aglycone, each bond among them single. None where the chain so laid out is not
 * chairs, each in the chair it has in the whole structure.
 */
function chainWays(mol: Molecule, chain: SugarChain, side: readonly number[], c1: number, x: number, flat: Layout2D, layout: (input: LayoutInput) => Layout2D): Way[] {
  const input = mol.input;
  const stubs = mol.neighbours[x].filter((b) => b !== c1).sort((p, q) => p - q);
  const all = [...side, x, ...stubs];
  const to = new Map(all.map((a, k) => [a, k]));
  if (input.axes?.some((ax) => ax.atoms.some((a) => to.has(a))) || input.cumulated?.length) return [];
  const atoms = all.map((a): LayoutAtom => {
    const atom = input.atoms[a];
    if (a === x || stubs.includes(a)) return { el: atom.el, ...(atom.charge ? { charge: atom.charge } : {}) };
    if (!atom.tetra) return atom;
    return { ...atom, tetra: { ...atom.tetra, neighbours: atom.tetra.neighbours.map((m) => (m < 0 ? m : to.get(m)!)) } };
  });
  const bonds = input.bonds
    .filter((b) => to.has(b.a) && to.has(b.b) && !(stubs.includes(b.a) && stubs.includes(b.b)))
    .map((b) => {
      const stub = b.a === x || b.b === x;
      return { a: to.get(b.a)!, b: to.get(b.b)!, order: stub ? 1 : b.order, ...(b.stereo && !stub ? { stereo: { ...b.stereo, refs: [to.get(b.stereo.refs[0])!, to.get(b.stereo.refs[1])!] as [number, number] } } : {}) };
    });
  if (bonds.some((b) => b.stereo?.refs.some((r) => r == null))) return [];
  const sub: LayoutInput = { atoms, bonds };
  const laid = layout(sub);
  const { units } = mol.sugars;
  // (every unit a chair, each the chair it is in the whole structure: the stand-in for the aglycone does not choose another)
  const subUnits = factsOf(sub).sugars.units;
  for (const k of chain.units) {
    const one = units[k];
    if (one.atoms.some((a) => laid.depth[to.get(a)!] == null)) return [];
    const own = subUnits.find((u) => u.c1 === to.get(one.c1));
    const whole = knownChair(input, one);
    const alone = own && knownChair(sub, own);
    if (!whole || !alone) return [];
    for (const a of one.atoms) {
      const p = whole.way.places.get(a);
      const q = alone.way.places.get(to.get(a)!);
      if ((p?.ax ?? -1) !== (q?.ax != null && q.ax >= 0 ? all[q.ax] : -1)) return [];
    }
  }
  const at = (a: number): Point => ({ x: laid.x[to.get(a)!], y: laid.y[to.get(a)!] });
  const bond = { x: at(c1).x - at(x).x, y: at(c1).y - at(x).y };
  const ok = turnsAt(mol, c1, x, flat, bond, AGLYCONE_TURN);
  const inSide = (k: number) => k < side.length;
  const back = (k: number) => all[k];
  const stub = (k: number) => k > side.length;
  const pairs = (list: readonly [number, number][]) => list.filter(([p, q]) => (inSide(p) || inSide(q)) && !stub(p) && !stub(q)).map(([p, q]) => [back(p), back(q)] as [number, number]);
  return ok
    .filter((w, i) => i === 0 || Math.abs(w.t / AGLYCONE_EVERY - Math.round(w.t / AGLYCONE_EVERY)) < 1e-9)
    .map(({ t }): Way => {
      const c = turned(bond, t);
      const shift = { x: flat.x[x] + c.x - at(c1).x, y: flat.y[x] + c.y - at(c1).y };
      const place = (p: Point): Point => ({ x: p.x + shift.x, y: p.y + shift.y });
      return {
        pos: new Map(side.map((a) => [a, place(at(a))])),
        depth: new Map(side.flatMap((a) => (laid.depth[to.get(a)!] != null ? [[a, laid.depth[to.get(a)!]!] as [number, number]] : []))),
        solid: new Set(side.filter((a) => laid.solid[to.get(a)!])),
        wedges: laid.wedges.filter((w) => inSide(w.from)).map((w) => ({ ...w, from: back(w.from), to: w.to < 0 ? w.to : back(w.to) })),
        hydrogens: laid.hydrogens.filter((h) => inSide(h.on)).map((h) => ({ on: back(h.on), at: place(h.at) })),
        bold: pairs(laid.bold),
        toward: pairs(laid.toward),
        dashed: pairs(laid.dashed),
        wavy: pairs(laid.wavy ?? []),
      };
    });
}

/**
 * The turns of the bond from the aglycone's atom `x` to C1, `bond` as the chair gives it, up to `most` degrees either way, that keep
 * the angles at `x` in `flat` within a link's bounds (`chainWays`), the nearest the link's best first.
 */
function turnsAt(mol: Molecule, c1: number, x: number, flat: Layout2D, bond: Point, most: number): { key: number[]; t: number }[] {
  const others = mol.neighbours[x].filter((b) => b !== c1).map((b) => unit({ x: flat.x[b] - flat.x[x], y: flat.y[b] - flat.y[x] }));
  const outward = unit(others.reduce((s, w) => ({ x: s.x - w.x, y: s.y - w.y }), { x: 0, y: 0 }));
  const ok: { key: number[]; t: number }[] = [];
  for (let t = -most; t <= most + 1e-9; t += AGLYCONE_STEP) {
    const d = unit(turned(bond, t));
    const angles = others.map((w) => angleOf(d, w));
    if (angles.some((v) => v < LINK_ANGLE.least - 1e-9) || (others.length === 1 && angles[0] > LINK_ANGLE.most + 1e-9)) continue;
    const off = others.length === 1 ? Math.abs(angles[0] - LINK_ANGLE.best) : others.length ? angleOf(d, outward) : 0;
    ok.push({ key: [Math.round(off * 1e6) / 1e6, Math.abs(t), t], t });
  }
  return ok.sort((p, q) => before(p.key, q.key));
}

/** `flat` with nothing drawn on the chains' atoms `side` that their chairs draw for themselves: wedges from them, H's, wavy and bold bonds. */
function withoutSugarStereo(flat: Layout2D, side: ReadonlySet<number>): Layout2D {
  const out = structuredClone(flat);
  const off = ([p, q]: [number, number]) => !side.has(p) && !side.has(q);
  out.wedges = out.wedges.filter((w) => !side.has(w.from));
  out.hydrogens = out.hydrogens.filter((h) => !side.has(h.on));
  out.bold = out.bold.filter(off);
  out.toward = out.toward.filter(off);
  out.dashed = out.dashed.filter(off);
  if (out.wavy) out.wavy = out.wavy.filter(off);
  return out;
}

/** `drawing` with a chain's atoms `side` set as `way` has them. */
function setOnto(drawing: Layout2D, way: Way, side: ReadonlySet<number>): Layout2D {
  const out = structuredClone(drawing);
  for (const a of side) {
    const p = way.pos.get(a)!;
    out.x[a] = p.x;
    out.y[a] = p.y;
    out.depth[a] = way.depth.get(a) ?? null;
    out.solid[a] = way.solid.has(a);
  }
  out.wedges.push(...way.wedges);
  out.hydrogens.push(...way.hydrogens);
  out.bold.push(...way.bold);
  out.toward.push(...way.toward);
  out.dashed.push(...way.dashed);
  if (way.wavy.length) out.wavy = [...(out.wavy ?? []), ...way.wavy];
  return out;
}

const unit = (v: Point): Point => {
  const l = Math.hypot(v.x, v.y);
  return l > 1e-12 ? { x: v.x / l, y: v.y / l } : { x: 0, y: 0 };
};
const turned = (v: Point, deg: number): Point => {
  const r = (deg * Math.PI) / 180;
  return { x: Math.cos(r) * v.x - Math.sin(r) * v.y, y: Math.sin(r) * v.x + Math.cos(r) * v.y };
};
/** The angle between two directions, in degrees. */
const angleOf = (u: Point, v: Point) => (Math.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) * 180) / Math.PI;
/** A tuple compared in order. */
const before = (p: readonly number[], q: readonly number[]) => {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (Math.abs(p[i] - q[i]) > 1e-9) return p[i] - q[i];
  return p.length - q.length;
};
