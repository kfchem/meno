/**
 * Sugars drawn as chairs (docs/LAYOUT-2D.md, *Sugars and nucleosides*): where every sugar unit of a structure is one whose chair is known
 * (the core's `knownChair`) and every sugar chain of it is free, each unit is a level chair - C1 at the right-hand end, the ring O at the
 * back right, C2 and C3 in front, C4 at the left-hand end, the ring numbered clockwise as seen from above - in the chair the core names;
 * otherwise none is, and every unit is drawn flat (one kind per structure). The places are the core's own pictures of a chair
 * (perception/projection: `drawn`), so that the tools find every unit drawn so a chair of theirs. Where every chain is on an aglycone
 * instead - a glycoside - its chairs are set onto the aglycone's drawing with the sugars flat (`onAglycone`).
 *
 * Each unit is handed to the engine as a ring system laid out already - its places, its depth, and where each group goes: exactly on its
 * axial or equatorial place, as the chair puts it - held level and never turned: a unit hung from another by its glycosidic atom is only
 * moved, so that the atom sits one bond from each of the two places it has, the angle there the one the two places give. Where that
 * angle, with the unit drawn as it stands, is out of a link's bounds (chairTurns `LINK_ANGLE`) - the link would run straight through its
 * atom, or fold back - the unit is drawn turned over: the same chair seen from its other side, its ring O in front (`turnedOver`); each
 * unit decided so in order outward from the reducing end, from the places alone. What is not a ring goes by the general rules. Then a
 * free group is turned only where its label could not stand otherwise, by the least angle, in the one place that does so for every chair
 * of a sugar (./chairTurns); a link's bond, and the bond to an aglycone's atom, never.
 */
import { knownChair, sideOnPicture, type ChairWay } from "../chem/perception/chairChoice";
import { chair, flipped } from "../chem/perception/projection/solids";
import { drawn } from "../chem/perception/projection/views";
import { factsOf } from "../chem/perception/facts";
import type { SugarChain } from "../chem/perception/sugars";
import { LINK_ANGLE, linkAngleHeld } from "./chairTurns";
import type { Layout2D } from "./engine";
import type { Point } from "./geometry";
import type { LayoutAtom, LayoutInput, Molecule } from "./perceive";
import * as ownMath from "../ownMath";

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
  const laidOf: ChairLaid[] = [];
  for (const unit of units) {
    const known = knownChair(mol.input, unit);
    if (!known) return null;
    const laid = unitOnChair(unit.atoms, known.way);
    if (!laid) return null;
    const system = mol.systemOf[unit.c1];
    // (a unit with a star or a metal in its system is none of these)
    if (system < 0 || mol.systems[system].atoms.length !== unit.atoms.length) return null;
    laidOf.push(laid);
  }
  // (each unit hung from another by a link between two ring atoms, in order outward from the reducing end: as it stands where the link's
  //  angle is within its bounds, else turned over where it is so; else as it stands, the link said out of its bounds by chairTurns)
  for (const chain of chains) {
    const done = new Set([chain.reducing]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const l of chain.links) {
        if (done.has(l.from) || !done.has(l.to)) continue;
        done.add(l.from);
        grew = true;
        if (!units[l.to].atoms.includes(l.at)) continue;
        const angle = (laid: ChairLaid) => linkAngle(laidOf[l.to], l.at, laid, units[l.from].c1, l.via);
        const now = angle(laidOf[l.from]);
        if (now == null || linkAngleHeld(now)) continue;
        const over = turnedOver(laidOf[l.from]);
        const then = angle(over);
        if (then != null && linkAngleHeld(then)) laidOf[l.from] = over;
      }
    }
  }
  return new Map(units.map((u, k) => [mol.systemOf[u.c1], laidOf[k]]));
}

/** The direction, from ring atom `at`, of the place a unit laid out as `laid` gives its group `group`; none where it gives it none. */
function placeOf(laid: ChairLaid, at: number, group: number): Point | null {
  const from = laid.pos.get(at);
  const to = laid.hints.get(at)?.get(group);
  return from && to ? { x: to.x - from.x, y: to.y - from.y } : null;
}

/**
 * The angle, in degrees, at a link's atom `via` between ring atom `near` of the unit laid out as `nearLaid` and ring atom `far` of the
 * unit laid out as `farLaid`, each bond on its place's exact direction; none where either unit gives the atom no place.
 */
export function linkAngle(nearLaid: ChairLaid, near: number, farLaid: ChairLaid, far: number, via: number): number | null {
  const p = placeOf(nearLaid, near, via);
  const q = placeOf(farLaid, far, via);
  return p && q ? angleOf(unit(p), unit(q)) : null;
}

/**
 * A unit's chair turned over: the same chair seen from its other side - the picture mirrored top to bottom about the ring's middle and every
 * depth negated, a half turn about the page's horizontal, so that the configuration is the same; C1 still at the right-hand end, C4 at the
 * left, the ring O now at the front right. Every place's direction mirrored with it.
 */
export function turnedOver(laid: ChairLaid): ChairLaid {
  const mirror = (p: Point): Point => ({ x: p.x, y: -p.y });
  return {
    pos: new Map([...laid.pos].map(([a, p]) => [a, mirror(p)])),
    depth: new Map([...laid.depth].map(([a, d]) => [a, -d])),
    hints: new Map([...laid.hints].map(([a, m]) => [a, new Map([...m].map(([g, p]) => [g, mirror(p)]))])),
    wavy: laid.wavy,
  };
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

/**
 * How far, in degrees, the aglycone's atom bound to C1 may be turned about the one other atom it is bound to, away from where the drawing
 * with the sugars flat has it, so that the angle at it is within a link's bounds.
 */
const AGLYCONE_TURN = 30;

/** How fine that turn is tried, in degrees. */
const AGLYCONE_STEP = 0.5;

/** Beside the least turn that serves, the turns offered too: every so many degrees. */
const AGLYCONE_EVERY = 5;

/** The least angle, in degrees, kept at the atom the aglycone's atom is turned about, between its bond to it and each of its other bonds. */
const AGLYCONE_KEPT = 90;

/**
 * A glycoside's sugars as chairs on its aglycone (docs/LAYOUT-2D.md, *Sugars and nucleosides*): `flat`, the structure as it is drawn with
 * its sugars flat, with each sugar chain on an aglycone - every chain of the structure is one, and every unit of each a six-ring whose
 * chair is known - laid out as it is laid out free (`layout`), the aglycone's atom and the atoms bound to it standing for the aglycone,
 * and set onto the aglycone's drawing, which is not moved. The chain is held level as it is drawn free - its reducing end's C1 at the
 * right-hand end - and only moved, so that C1 sits one bond from the aglycone's atom exactly along the direction the chair gives that
 * bond. Where the aglycone's atom has one other bond, it may be turned about the atom at that bond's other end, by at most
 * `AGLYCONE_TURN` degrees, keeping `AGLYCONE_KEPT` degrees between that bond and each other bond there, so that the angle at it is within
 * a link's bounds (chairTurns `LINK_ANGLE`); nothing else of the aglycone's drawing moves. Where it has more, it is not turned: the chair's
 * bond stands at least the link's least angle from each other bond there. The drawings, each chain at the least turn that serves and
 * then every `AGLYCONE_EVERY` degrees - the caller takes the first in which nothing lies on anything and the compound reads back as given;
 * none where a chain cannot be so set, or so laid out free is not chairs, each in the chair it has in the whole structure. Not where the aglycone's atom is,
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
    // (first, from the chair's own place for the bond, whether it can meet x at all: the chain is laid out alone only where it can)
    const laid = unitOnChair(units[chain.reducing].atoms, knownChair(input, units[chain.reducing])!.way);
    const place = laid?.hints.get(c1)?.get(x);
    if (!laid || !place) return [];
    const from = laid.pos.get(c1)!;
    if (!turnsAt(mol, c1, x, flat, { x: from.x - place.x, y: from.y - place.y }).length) return [];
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
type Way = Pick<Layout2D, "wedges" | "hydrogens" | "bold" | "toward" | "dashed"> & {
  pos: Map<number, Point>;
  depth: Map<number, number>;
  solid: Set<number>;
  /** Those of its atoms a wedge or hashes show in a cage it carries (`Layout2D.marked`). */
  marked: Set<number>;
  wavy: [number, number][];
  /** The aglycone's atom bound to C1 where it is turned: its new place. */
  moved: Map<number, Point>;
};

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
  // (the chair's bond to x exactly on its place, one bond long: the reducing end's chair as it is laid out free, never turned)
  const own = unitOnChair(units[chain.reducing].atoms, knownChair(input, units[chain.reducing])!.way);
  const spot = own?.hints.get(c1)?.get(x);
  if (!own || !spot) return [];
  const bond = unit({ x: own.pos.get(c1)!.x - spot.x, y: own.pos.get(c1)!.y - spot.y });
  const ok = turnsAt(mol, c1, x, flat, bond);
  const inSide = (k: number) => k < side.length;
  const back = (k: number) => all[k];
  const stub = (k: number) => k > side.length;
  const pairs = (list: readonly [number, number][]) => list.filter(([p, q]) => (inSide(p) || inSide(q)) && !stub(p) && !stub(q)).map(([p, q]) => [back(p), back(q)] as [number, number]);
  return ok
    .filter((w, i) => i === 0 || Math.abs(w.t / AGLYCONE_EVERY - Math.round(w.t / AGLYCONE_EVERY)) < 1e-9)
    .map(({ t, to: xAt }): Way => {
      const shift = { x: xAt.x + bond.x - at(c1).x, y: xAt.y + bond.y - at(c1).y };
      const place = (p: Point): Point => ({ x: p.x + shift.x, y: p.y + shift.y });
      return {
        pos: new Map(side.map((a) => [a, place(at(a))])),
        depth: new Map(side.flatMap((a) => (laid.depth[to.get(a)!] != null ? [[a, laid.depth[to.get(a)!]!] as [number, number]] : []))),
        solid: new Set(side.filter((a) => laid.solid[to.get(a)!])),
        marked: new Set(side.filter((a) => laid.marked?.[to.get(a)!])),
        wedges: laid.wedges.filter((w) => inSide(w.from)).map((w) => ({ ...w, from: back(w.from), to: w.to < 0 ? w.to : back(w.to) })),
        hydrogens: laid.hydrogens.filter((h) => inSide(h.on)).map((h) => ({ on: back(h.on), at: place(h.at) })),
        bold: pairs(laid.bold),
        toward: pairs(laid.toward),
        dashed: pairs(laid.dashed),
        wavy: pairs(laid.wavy ?? []),
        moved: t ? new Map([[x, xAt]]) : new Map(),
      };
    });
}

/**
 * The places of the aglycone's atom `x` in `flat` at which the chair's bond to it, `bond` (from `x` to C1, one bond long, exactly on its
 * place), keeps the angles at `x` within a link's bounds (`chainWays`): where `x` has one other bond, `x` turned about that bond's other
 * atom by at most `AGLYCONE_TURN` degrees, at least `AGLYCONE_KEPT` degrees kept there from each other bond, the least turn first; where it
 * has more, `x` where it is, the bond at least the link's least angle from each other bond there.
 */
function turnsAt(mol: Molecule, c1: number, x: number, flat: Layout2D, bond: Point): { t: number; to: Point }[] {
  const others = mol.neighbours[x].filter((b) => b !== c1);
  const here = { x: flat.x[x], y: flat.y[x] };
  const d = unit(bond);
  if (others.length !== 1) {
    const clear = others.every((b) => angleOf(d, unit({ x: flat.x[b] - here.x, y: flat.y[b] - here.y })) >= LINK_ANGLE.least - 1e-6);
    return clear ? [{ t: 0, to: here }] : [];
  }
  const y = others[0];
  const centre = { x: flat.x[y], y: flat.y[y] };
  const rest = mol.neighbours[y].filter((b) => b !== x).map((b) => unit({ x: flat.x[b] - centre.x, y: flat.y[b] - centre.y }));
  const ok: { t: number; to: Point }[] = [];
  const most = Math.round(AGLYCONE_TURN / AGLYCONE_STEP);
  for (let k = -most; k <= most; k++) {
    const t = k * AGLYCONE_STEP;
    const v = turned({ x: here.x - centre.x, y: here.y - centre.y }, t);
    const to = { x: centre.x + v.x, y: centre.y + v.y };
    if (rest.some((w) => angleOf(unit(v), w) < AGLYCONE_KEPT - 1e-6)) continue;
    if (!linkAngleHeld(angleOf(d, unit({ x: centre.x - to.x, y: centre.y - to.y })))) continue;
    ok.push({ t, to });
  }
  return ok.sort((p, q) => before([Math.abs(p.t), p.t], [Math.abs(q.t), q.t]));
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
  if (way.marked.size) out.marked = out.solid.map((_, a) => way.marked.has(a) || (!side.has(a) && !!out.marked?.[a]));
  for (const [a, p] of way.moved) {
    const by = { x: p.x - out.x[a], y: p.y - out.y[a] };
    out.x[a] = p.x;
    out.y[a] = p.y;
    out.hydrogens = out.hydrogens.map((h) => (h.on === a ? { ...h, at: { x: h.at.x + by.x, y: h.at.y + by.y } } : h));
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
  const l = ownMath.hypot(v.x, v.y);
  return l > 1e-12 ? { x: v.x / l, y: v.y / l } : { x: 0, y: 0 };
};
const turned = (v: Point, deg: number): Point => {
  const r = (deg * Math.PI) / 180;
  return { x: ownMath.cos(r) * v.x - ownMath.sin(r) * v.y, y: ownMath.sin(r) * v.x + ownMath.cos(r) * v.y };
};
/** The angle between two directions, in degrees. */
const angleOf = (u: Point, v: Point) => (ownMath.acos(Math.max(-1, Math.min(1, u.x * v.x + u.y * v.y))) * 180) / Math.PI;
/** A tuple compared in order. */
const before = (p: readonly number[], q: readonly number[]) => {
  for (let i = 0; i < Math.min(p.length, q.length); i++) if (Math.abs(p[i] - q[i]) > 1e-9) return p[i] - q[i];
  return p.length - q.length;
};
