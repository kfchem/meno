/**
 * A PDB entry's waters (docs/WORKSPACE.md, *A protein's waters*): what can
 * be done with them (`watersSurvey`) - which have no hydrogens and can be
 * given two, which stand too near another atom to be there with it, and
 * which the entry has bonded, to a metal or by a LINK record, so that they
 * stay where the others are taken off; and whether its LINK records are
 * known at all, which they are not of an entry saved before Meno kept what
 * they say of its waters - and their hydrogens put
 * (`waterHydrogens`).
 *
 * An entry says where a water's oxygen is and not how the molecule is
 * turned. Its hydrogens are put at the water molecule's own length and
 * angle (./placeHydrogens `WATER`), each towards an atom near enough to be
 * hydrogen-bonded to that has a lone pair for it, where there is one, and
 * else away from what is about it: a start for an optimisation, and no
 * measurement. No atom there already is moved.
 *
 * Pure: over atoms, bonds and what the entry says of them.
 */
import { hydrogensAlone, isWater } from "./biopolymer";
import { crowdedBy, neighbours, residuesWithH, ROOM_MOST, surroundings, type Around, type ChainMolecule, type PlacedHydrogen } from "./chainHydrogens";
import { residueKind } from "./chainResidues";
import { metal } from "./perception/elements";
import { drained } from "../turns";
import { bondingDistance, bondRadii } from "../../utils/structureParsers";
import { across, add, cross, dot, size, sub, times, unit, waterAbout, waterAlong, WATER, type Point } from "./placeHydrogens";

/** An entry's waters, by residue. */
export type WatersSurvey = {
  /** All of them, in the entry's order. */
  all: number[];
  /** Those with no hydrogen that can be given two. */
  bare: number[];
  /** Those with none, too near another atom for both to be there: left without. */
  near: number[];
  /** Those that stay where the others are taken off: on a metal; and, on none here, named by a LINK record. */
  onMetal: number[];
  linked: number[];
  /** Whether which of them its LINK records name is known. */
  linksKnown: boolean;
};

/** Two atoms not bonded, neither a hydrogen nor a metal, are not nearer than this, in ångströms: the two atoms of the shortest hydrogen bonds are some 2.3 apart. A water nearer to another atom stands in its place, one of the two there at a time. */
const TOGETHER = 2.2;

/**
 * How far a water's oxygen and the atom it is hydrogen-bonded to are apart
 * at most, in ångströms, and how far at most the hydrogen's bond points
 * past that atom, in degrees: the limits a hydrogen bond of water is
 * commonly told by (Luzar and Chandler, Phys. Rev. Lett. 76, 928, 1996).
 */
export const BOND_REACH = 3.5;
export const BOND_BEND = 30;

/** The least angle a water's hydrogen makes with a metal its oxygen is on, in degrees: a lone pair is there, and the hydrogens stand about as far from it as a tetrahedron's corners do, or further. */
const OFF_METAL = 105;

const RADIANS = Math.PI / 180;
const between = (u: Point, v: Point) => Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) / RADIANS;

/** Each water's oxygen, where it is one oxygen and nothing else but hydrogens; by residue. */
function oxygens(m: ChainMolecule): Map<number, number> {
  const bp = m.biopolymer;
  const heavy = new Map<number, number[]>();
  m.atoms.forEach((a, i) => {
    const r = bp.residueOf[i];
    if (a.el !== "H" && isWater(bp.residues[r])) heavy.set(r, [...(heavy.get(r) ?? []), i]);
  });
  return new Map([...heavy].flatMap(([r, its]): [number, number][] => (its.length === 1 && m.atoms[its[0]].el === "O" ? [[r, its[0]]] : [])));
}

/**
 * The metals each atom is bonded to, by atom: of the atoms that are on one.
 * Of an entry whose own links are not known, a water's oxygen as near one as
 * a bond is, too: so its file, opened now, has it.
 */
function metalsOn(m: ChainMolecule): Map<number, number[]> {
  const on = new Map<number, number[]>();
  const put = (p: number, q: number) => {
    if (metal.has(m.atoms[q].el) && !metal.has(m.atoms[p].el) && !on.get(p)?.includes(q)) on.set(p, [...(on.get(p) ?? []), q]);
  };
  for (const { a1, a2 } of m.bonds) {
    put(a1, a2);
    put(a2, a1);
  }
  if (m.biopolymer.linksRead) return on;
  const metals = m.atoms.flatMap((a, i) => (metal.has(a.el) ? [i] : []));
  if (!metals.length) return on;
  for (const i of oxygens(m).values())
    for (const q of metals) {
      const [r, s] = bondRadii([m.atoms[i].el, m.atoms[q].el]);
      if (size(sub(m.atoms[i], m.atoms[q])) < bondingDistance(r, s)) put(i, q);
    }
  return on;
}

/** The atoms of an entry about a point. */
function aroundAll(m: ChainMolecule) {
  const around = surroundings();
  m.atoms.forEach((a, i) => around.put(a, a.el, i));
  return around;
}

/** What can be done with an entry's waters. */
export function watersSurvey(m: ChainMolecule): WatersSurvey {
  const bp = m.biopolymer;
  // (a file may list its hydrogens after all else, a water's in a residue by themselves: no water of its own)
  const alone = hydrogensAlone(bp, m.atoms);
  const all = bp.residues.flatMap((r, k) => (isWater(r) && !alone[k] ? [k] : []));
  const survey: WatersSurvey = { all, bare: [], near: [], onMetal: [], linked: [], linksKnown: bp.linksRead === true };
  if (!all.length) return survey;
  const { has } = residuesWithH(m, neighbours(m).near);
  const oxygen = oxygens(m);
  const metals = metalsOn(m);
  const on = new Set([...metals.keys()].map((i) => bp.residueOf[i]));
  const around = aroundAll(m);
  for (const r of all) {
    if (on.has(r)) survey.onMetal.push(r);
    else if (bp.residues[r].linked) survey.linked.push(r);
    const i = oxygen.get(r);
    if (has[r] || i == null) continue;
    const crowded = around.within(m.atoms[i], TOGETHER).some((q) => q.id !== i && q.el !== "H" && !metal.has(q.el));
    (crowded ? survey.near : survey.bare).push(r);
  }
  return survey;
}

/** The atoms of some of an entry's waters, their hydrogens listed elsewhere among them. */
export function atomsOfWaters(m: ChainMolecule, waters: readonly number[]): Set<number> {
  const those = new Set(waters);
  const { residueOf } = m.biopolymer;
  const out = new Set(m.atoms.flatMap((_, i) => (those.has(residueOf[i]) ? [i] : [])));
  for (const { a1, a2 } of m.bonds)
    for (const [p, q] of [[a1, a2], [a2, a1]]) if (those.has(residueOf[p]) && m.atoms[q].el === "H") out.add(q);
  return out;
}

/** Halogens: by themselves, an ion's. */
const HALOGENS = new Set(["F", "Cl", "Br", "I"]);

/**
 * Whether an atom has a lone pair for a hydrogen that comes from `from`: an
 * oxygen; a halide ion; a nitrogen whose pair is in no double bond's plane
 * and on no metal - two neighbours at an angle, or three in a pyramid, or
 * one - from the side its neighbours leave free. A nitrogen whose own
 * hydrogens are not there is not known to have one.
 */
function accepts(m: ChainMolecule, near: readonly number[][], withH: readonly boolean[], i: number, from: Point): boolean {
  const { el, charge = 0 } = m.atoms[i];
  if (charge > 0) return false;
  if (el === "O") return true;
  const its = near[i];
  if (HALOGENS.has(el)) return !its.length;
  if (el !== "N" || !its.length || its.length > 3) return false;
  const { name } = m.biopolymer.residues[m.biopolymer.residueOf[i]];
  // (a chain's own nitrogen beside a gap: given no hydrogen, and it has one)
  const inChain = residueKind(name)?.type === "protein" && m.biopolymer.names[i] === "N";
  if (!withH[m.biopolymer.residueOf[i]] || (inChain && !its.some((j) => m.atoms[j].el === "H"))) return false;
  const ways = its.map((j) => unit(sub(m.atoms[j], m.atoms[i])));
  // (three about it in a plane, or nearly: its pair is shared with a double bond beside it)
  if (its.length === 3 && between(ways[0], ways[1]) + between(ways[1], ways[2]) + between(ways[2], ways[0]) > 340) return false;
  const sum = ways.reduce(add, { x: 0, y: 0, z: 0 });
  return size(sum) > 0.2 && between(times(unit(sum), -1), unit(sub(from, m.atoms[i]))) <= 60;
}

/** A way a water can be turned: its hydrogens, and the atoms they are hydrogen-bonded to. */
type Pose = { h: [Point, Point]; to: number[] };
/**
 * Ways alike: to the same atoms, how many (`count`), and each made as it is
 * asked for (`way`). Of those that have their first hydrogen in one place,
 * how many ways on the same place comes again (`firsts`): 1, all of them.
 * And whether none of them points further from what is near than the first
 * does (`outmost`), which is then the one taken where it has room.
 */
type Alike = { to: number[]; count: number; way: (k: number) => [Point, Point]; firsts?: number; outmost?: boolean };
/** An atom about a water: its number, how far it is, and the way to it. */
type About = { id: number; far: number; way: Point };

/** Directions spread evenly about a point, by the golden angle. */
const ALL_ROUND = Array.from({ length: 100 }, (_, k): Point => {
  const z = 1 - (2 * k + 1) / 100;
  const r = Math.sqrt(1 - z * z);
  const t = k * Math.PI * (3 - Math.sqrt(5));
  return { x: r * Math.cos(t), y: r * Math.sin(t), z };
});

/**
 * The ways a water at `at` can be turned, the better before the others, those
 * alike together: between two of the atoms it could be hydrogen-bonded to
 * (`targets`), no hydrogen's bond bent past either by more than a hydrogen
 * bond is; straight to one of them, turned about it; to one, bent past it,
 * no further than a hydrogen bond is; and to none, its hydrogens either side
 * of a direction, turned about it - the one furthest from what is near
 * (`away`), and then all round. The nearest pair first, and the nearest atom;
 * and of those bent, the least bent.
 */
function* waysOf(at: Point, targets: readonly About[], away: Point): Generator<Alike> {
  const nearest = [...targets].sort((p, q) => p.far - q.far);
  const pairs = nearest.flatMap((p, k) => nearest.slice(k + 1).flatMap((q) => (Math.abs(between(p.way, q.way) - WATER.angle) / 2 <= BOND_BEND ? [[p, q]] : [])));
  for (const [p, q] of pairs.sort((a, b) => a[0].far + a[1].far - b[0].far - b[1].far)) yield { to: [p.id, q.id], count: 1, way: () => waterAbout(at, add(p.way, q.way), p.way) };
  // (turned from the side of `away`: unless that is straight on or straight back, where there is no such side)
  for (const p of nearest) yield { to: [p.id], count: 36, way: (k) => waterAlong(at, p.way, away, k * 10), firsts: 1, outmost: size(cross(p.way, away)) > 0.01 };
  for (const bent of [BOND_BEND / 3, (2 * BOND_BEND) / 3, BOND_BEND])
    for (const p of nearest) {
      const u = across(p.way);
      const v = unit(cross(p.way, u));
      const first = Array.from({ length: 8 }, (_, k) => {
        const t = k * 45 * RADIANS;
        return add(times(p.way, Math.cos(bent * RADIANS)), times(add(times(u, Math.cos(t)), times(v, Math.sin(t))), Math.sin(bent * RADIANS)));
      });
      yield { to: [p.id], count: 8 * 12, way: (k) => waterAlong(at, first[k % 8], away, Math.floor(k / 8) * 30), firsts: 8 };
    }
  for (const middle of [away, ...[...ALL_ROUND].sort((p, q) => dot(q, away) - dot(p, away))]) {
    const u = across(middle);
    const v = unit(cross(middle, u));
    yield { to: [], count: 12, way: (k) => waterAbout(at, middle, add(times(u, Math.cos(k * 15 * RADIANS)), times(v, Math.sin(k * 15 * RADIANS)))), outmost: true };
  }
}

/** How far what is about a water is looked at, in ångströms: past the hydrogens of any other water that one of its own could be in the way of. */
const BESIDE = 4;
/** How many times at most the waters with a hydrogen in some atom's way are turned anew, once all have theirs. */
const ANEW = 8;
/** Two ways to turn a water are in the way alike, or point as far out, where they differ by no more than this; and what is less than `NONE` in the way has room. */
const ALIKE = 1e-6;
const NONE = 1e-9;

/**
 * The two hydrogens of each of some of an entry's waters (`waters`, those
 * `watersSurvey` finds `bare`), one water after another in the entry's
 * order: each turned the way that is in no atom's way - as the chains' own
 * hydrogens are placed (./chainHydrogens `crowdedBy`), those of the waters
 * before it there too - and on a metal keeps its lone pair to the metal; of
 * those, the first of `waysOf`, and of those alike the one that points
 * furthest from what is about it. Where every way is in some atom's, the one
 * that is least. Once all have theirs, one whose hydrogen is still in some
 * atom's way is turned anew, where that leaves it more room. `m` as the
 * chains' hydrogens leave it.
 *
 * In turns, each over once it is `due`: after each, how many waters it has
 * been through.
 */
export function* waterHydrogensInTurns(m: ChainMolecule, waters: readonly number[], due: () => boolean): Generator<number, PlacedHydrogen[]> {
  const bp = m.biopolymer;
  const oxygen = oxygens(m);
  const metals = metalsOn(m);
  const near: number[][] = m.atoms.map(() => []);
  for (const { a1, a2 } of m.bonds) {
    near[a1].push(a2);
    near[a2].push(a1);
  }
  if (due()) yield 0;
  const { has } = residuesWithH(m, near);
  if (due()) yield 0;
  const around = aroundAll(m);
  // (each oxygen's way to be turned, as it stands; none yet, its hydrogens are not there)
  const turned = new Map<number, Pose>();

  /** The atoms about each, none of which moves, by water. */
  const atomsBy = new Map<number, Around[]>();
  const atomsAbout = (i: number) => {
    if (!atomsBy.has(i)) atomsBy.set(i, around.within(m.atoms[i], BESIDE).filter((q) => q.id !== i));
    return atomsBy.get(i)!;
  };

  /** A water among the atoms there and the others' hydrogens as they stand: how much a way it can be turned is in an atom's way, and the best of them. */
  function among(i: number) {
    const at = m.atoms[i];
    const there = [...atomsAbout(i)];
    for (const q of atomsAbout(i)) for (const h of turned.get(q.id)?.h ?? []) there.push({ x: h.x, y: h.y, z: h.z, el: "H", id: -1 });
    const about = there.map((q): About => ({ id: q.id, far: size(sub(q, at)), way: unit(sub(q, at)) }));
    const reached = there.filter((_, k) => about[k].far < WATER.length + ROOM_MOST);
    const held = (metals.get(i) ?? []).map((j) => unit(sub(m.atoms[j], at)));
    /** How much a hydrogen is in the way, beside what the other is (`sum`). */
    const more = (sum: number, h: Point, to: readonly number[]) => {
      let all = sum + crowdedBy(h, reached, to);
      for (const w of held) all += Math.max(0, dot(unit(sub(h, at)), w) - Math.cos(OFF_METAL * RADIANS));
      return all;
    };
    const inTheWay = (p: Pose) => {
      const sum = more(more(0, p.h[0], p.to), p.h[1], p.to);
      return sum < NONE ? 0 : sum;
    };
    return {
      inTheWay,
      best(): Pose {
        // (away from the metals it is on; else from all that is about it, the nearer the more)
        const from = held.length ? held : about.map((q) => times(q.way, 1 / (q.far * q.far)));
        const sum = from.reduce(add, { x: 0, y: 0, z: 0 });
        const away = size(sum) > 1e-3 ? times(unit(sum), -1) : across(from[0] ?? { x: 0, y: 0, z: 1 });
        const targets = about.filter((q) => q.far <= BOND_REACH && q.id >= 0 && accepts(m, near, has, q.id, at));
        const outward = (h: readonly Point[]) => h.reduce((s, q) => s + dot(sub(q, at), away), 0);
        // (the first with room, of those alike the one that points furthest from what is near; none has, the one least in the way)
        let least: { p: Pose; by: number } | undefined;
        for (const { to, count, way, firsts, outmost } of waysOf(at, targets, away)) {
          // (what its first hydrogen alone makes a way: in it by so much at the least, however the second is turned)
          const alone: number[] = [];
          let found: { h: [Point, Point]; by: number; out: number } | undefined;
          for (let k = 0; k < count; k++) {
            // (wherever its first hydrogen is, it is as much in the way as the least found: so is each way left)
            if (least && k === firsts && Math.min(...alone) >= Math.max(least.by - ALIKE, NONE)) break;
            const known = firsts ? alone[k % firsts] : undefined;
            if (found && known !== undefined && known >= Math.max(found.by + ALIKE, NONE)) continue;
            const h = way(k);
            const out = outward(h);
            // (it takes the place of the one found where it is less in the way; or, alike, where it points further out)
            const under: number = found ? found.by + (out > found.out + ALIKE ? ALIKE : -ALIKE) : Infinity;
            if (under <= 0) continue;
            const first = known ?? more(0, h[0], to);
            if (firsts) alone[k % firsts] = first;
            // (as much in the way by its first already: no need to look at its second)
            if (found && first >= Math.max(under, NONE)) continue;
            const both = more(first, h[1], to);
            const by = both < NONE ? 0 : both;
            if (!found || by < under) found = { h, by, out };
            if (outmost && !k && !by) break;
          }
          if (!found!.by) return { h: found!.h, to };
          if (!least || found!.by < least.by - ALIKE) least = { p: { h: found!.h, to }, by: found!.by };
        }
        return least!.p;
      },
    };
  }

  const its = waters.flatMap((r) => oxygen.get(r) ?? []);
  let done = 0;
  for (const i of its) {
    if (due()) yield done;
    turned.set(i, among(i).best());
    done++;
  }
  // (one turned later may stand in an earlier one's way, and either have another way free by now: looked at again as long as one near it is turned)
  const look = new Set(its);
  for (let time = 0; look.size && time < ANEW; time++)
    for (const i of its) {
      if (!look.delete(i)) continue;
      if (due()) yield done;
      const now = among(i);
      const was = now.inTheWay(turned.get(i)!);
      if (!was) continue;
      const next = now.best();
      if (now.inTheWay(next) > was - ALIKE) continue;
      turned.set(i, next);
      for (const q of atomsAbout(i)) if (turned.has(q.id)) look.add(q.id);
    }
  return its.flatMap((i) => {
    // (a heavy water's are deuterium, and named so: the CCD's DOD)
    const heavy = bp.residues[bp.residueOf[i]].name === "DOD";
    return turned.get(i)!.h.map((h, k) => ({ on: i, name: `${heavy ? "D" : "H"}${k + 1}`, x: h.x, y: h.y, z: h.z, ...(heavy ? { isotope: 2 as const } : {}) }));
  });
}

/** `waterHydrogensInTurns`, all at once. */
export const waterHydrogens = (m: ChainMolecule, waters: readonly number[]): PlacedHydrogen[] => drained(waterHydrogensInTurns(m, waters, () => false));
