/**
 * Which groups of a complex put down are written by name (docs/LAYOUT-2D.md, *A complex put down*): those of its ligands' groups that,
 * drawn out, lie on another part of it or across a bond, or keep the cis or trans its source gives from showing - and no other. The one
 * place this is chosen, for every way a structure is put down (./cleanUp `laidOut`), and for the Clean-up key where the drawing it makes
 * by its own rule lies on itself (./cleanUp `drawnAfresh`).
 *
 * Pure but for the layout, which the door gives.
 */
import { buildAllPrimitives } from "../../../../lib/chem/layout2d";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { MENO } from "../../../../lib/chem/style";
import { labelsLandingIn } from "../../../../lib/layout/labelsRead";
import { isMetal } from "../../../../lib/layout/perceive";
import * as ownMath from "../../../../lib/ownMath";
import type { WrittenAsLabel } from "../document";
import type { Model } from "../store/types";
import { middleBond, ON_EACH_OTHER, onEachOther } from "../utils/onEachOther";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { readAs } from "./drawing";
import { segmentsCross } from "./engineLayout";
import { closedRings, insideRings, LARGEST } from "./insideRings";

/** What a layout is asked of the groups that have a name: those of `groups`, of `model`, to write by it, every other drawn out; null, the layout's own way with each drawn out. */
export type NamedOf = (model: Model, groups: readonly WrittenAsLabel[]) => readonly WrittenAsLabel[] | null;

/** The most layouts tried of one structure: every one takes as long as a structure put down does. */
const MOST_TRIED = 8;

/**
 * How near, as a share of the drawing's own middle bond, two atoms not bound to each other are too near to be read apart: a ring of a
 * PPh3 so near an allyl's end (0.42) reads as joined to it, while the ligands' rings of the complexes that show well drawn out -
 * Pd(PPh3)4, RhCl(PPh3)3, both Grubbs, PdCl2(dppf), XPhos Pd G3 - keep 0.51 and more.
 */
const TOO_NEAR = 0.5;

/**
 * How near, as a share of that bond, a ring on either side of a ligand's bond stands to both its atoms where the ligand is squeezed between
 * the two (`squeezed`): the CO of Vaska's complex between two phenyls, 0.54, and 0.84 with those turned edge on. The next of the complexes measured,
 * W(CO)4(dppb), has 1.5.
 */
const SQUEEZED = 1;
/** From how far round the atom, in degrees, two rings are on either side of it. */
const EITHER_SIDE = 120;

/**
 * Where the drawing of `model` lies on itself, each place as the atoms it is of: two bonds that cross, an atom on another or on a bond
 * (utils/onEachOther), a bond's bare end on a line of a double or a triple one (`endsOnLines`), two atoms not bound to each other nearer
 * than half a bond (`TOO_NEAR`), a label's letters on a bond, a label inside a ring it is no part of (./insideRings), be it clear of
 * every line of it, and a ligand squeezed between the rings of others (`squeezed`), though it touches neither. A haptic bond and its star lie over their pi system by design: left out - and so is a place of metals and the atoms
 * bound to them alone: a cluster's own bonds, a diene's two double bonds seen in depth, a donor's H on the bond beside it, which no
 * group's name would change.
 */
export function liesOnItself(model: Model): number[][] {
  const at = new Map(model.atoms.flatMap((a) => (a.el === "*" ? [] : [[a.id, { x: a.x, y: a.y }] as const])));
  const bonds = model.bonds.filter((b) => !b.endpoints?.length && at.has(b.a) && at.has(b.b));
  const out: number[][] = [];
  bonds.forEach((b, i) => {
    for (const c of bonds.slice(i + 1)) {
      if (c.a === b.a || c.a === b.b || c.b === b.a || c.b === b.b) continue;
      if (segmentsCross(at.get(b.a)!, at.get(b.b)!, at.get(c.a)!, at.get(c.b)!)) out.push([b.a, b.b, c.a, c.b]);
    }
  });
  const pairs = bonds.map((b) => [b.a, b.b] as const);
  for (const k of onEachOther(at, pairs)) out.push(k.split(/[|@-]/).map(Number));
  const joined = new Set(pairs.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
  const bond = middleBond(at, pairs);
  const placed = [...at];
  placed.forEach(([id, p], i) => {
    for (const [other, q] of placed.slice(i + 1)) {
      const apart = ownMath.hypot(p.x - q.x, p.y - q.y) / bond;
      if (apart >= ON_EACH_OTHER && apart < TOO_NEAR && !joined.has(`${id}|${other}`)) out.push([id, other]);
    }
  });
  // (as the page draws it: a ring's bold front edge is as wide as it is drawn)
  const place = new Map(model.atoms.map((a, i) => [a.id, i]));
  const [atoms, drawnBonds, as] = [model.atoms.map((a) => layoutAtomOf(a)), layoutBonds(bonds, place), editorLayoutOptions(MENO, { minLinePx: 0, ownCuts: false })];
  const lines = () => buildAllPrimitives(atoms, drawnBonds.map((b, k) => ({ ...b, color: lineOf(k) })), as, ZOOM).lines;
  // (one on the line between a bond's atoms too is counted above)
  const had = new Set(out.map((ids) => ids.join()));
  out.push(...endsOnLines(model, bonds, at, ON_EACH_OTHER * bond, lines).filter((ids) => !had.has(ids.join())));
  for (const k of labelsLandingIn(atoms, drawnBonds, as)) {
    const ids = k.split(/[/~-]/).map((i) => model.atoms[Number(i)]);
    if (ids.every((a) => a.el !== "*")) out.push(ids.map((a) => a.id));
  }
  const labelled = model.atoms.flatMap((a, i) => (a.el !== "C" && a.el !== "*" && a.z == null ? [i] : []));
  for (const { atom, ring } of insideRings(model.atoms, labelled, closedRings(model))) out.push([atom, ...ring].map((i) => model.atoms[i].id));
  const metals = metalsOf(model);
  out.push(...squeezed(model, metals));
  if (!out.length) return out;
  const bound = new Set(metals);
  for (const b of model.bonds) if (metals.has(b.a) || metals.has(b.b)) for (const id of [b.a, b.b, ...(b.endpoints ?? [])]) bound.add(id);
  return out.filter((ids) => !ids.every((id) => bound.has(id)));
}

const metalsOf = (model: Model): Set<number> => new Set(model.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));

/**
 * Where a ligand of a complex stands squeezed between the rings of its other ligands, by its bond and the two rings: a bond with a ring near
 * both its atoms on either side of each (`SQUEEZED`, `EITHER_SIDE`). A ligand of one atom - a chloride - ends where the rings begin and has
 * the page before it: it is read however near they are.
 */
function squeezed(model: Model, metals: ReadonlySet<number>): number[][] {
  if (!metals.size) return [];
  const at = new Map(model.atoms.flatMap((a) => (a.el === "*" ? [] : [[a.id, { x: a.x, y: a.y }] as const])));
  const pairs = model.bonds.flatMap((b) => (!b.endpoints?.length && at.has(b.a) && at.has(b.b) ? [[b.a, b.b] as const] : []));
  const bond = middleBond(at, pairs);
  const near = new Map<number, number[]>();
  for (const [a, b] of pairs) if (!metals.has(a) && !metals.has(b)) for (const [p, q] of [[a, b], [b, a]]) near.set(p, [...(near.get(p) ?? []), q]);
  const ligandOf = new Map<number, number>();
  for (const id of near.keys()) {
    if (ligandOf.has(id)) continue;
    const all = new Set([id]);
    for (const a of all) for (const b of near.get(a)!) all.add(b);
    for (const a of all) ligandOf.set(a, id);
  }
  // (a phenyl turned edge on as well: `closedRings` has the flat ones)
  const place = new Map(model.atoms.map((a, i) => [a.id, i]));
  const rings = factsOf({ atoms: model.atoms.map((a) => ({ el: readAs(a) })), bonds: pairs.map(([a, b]) => ({ a: place.get(a)!, b: place.get(b)!, order: 1 })) })
    .rings.map((ring) => ring.map((i) => model.atoms[i].id))
    .filter((ring) => ring.length <= LARGEST && !ring.some((id) => metals.has(id)));
  const nearest = (p: { x: number; y: number }, ring: readonly number[]) =>
    ring
      .map((a, i) => {
        const [q, r] = [at.get(a)!, at.get(ring[(i + 1) % ring.length])!];
        const [dx, dy] = [r.x - q.x, r.y - q.y];
        const t = Math.max(0, Math.min(1, ((p.x - q.x) * dx + (p.y - q.y) * dy) / (dx * dx + dy * dy || 1)));
        const [x, y] = [q.x + t * dx - p.x, q.y + t * dy - p.y];
        return { x, y, d: ownMath.hypot(x, y) };
      })
      .reduce((m, v) => (v.d < m.d ? v : m));
  const cos = ownMath.cos((EITHER_SIDE * Math.PI) / 180);
  return pairs.flatMap(([a, b]) => {
    if (!ligandOf.has(a) || ligandOf.get(a) !== ligandOf.get(b)) return [];
    const ends = [at.get(a)!, at.get(b)!];
    const beside = rings.flatMap((ring) => {
      if (!ring.every((id) => at.has(id)) || ligandOf.get(ring[0]) === ligandOf.get(a)) return [];
      const to = ends.map((p) => nearest(p, ring));
      return to.every((v) => v.d > 0 && v.d < SQUEEZED * bond) ? [{ ring, to }] : [];
    });
    return beside.flatMap((r, i) => beside.slice(i + 1).flatMap((q) => (r.to.every((v, k) => v.x * q.to[k].x + v.y * q.to[k].y <= cos * v.d * q.to[k].d) ? [[a, b, ...r.ring, ...q.ring]] : [])));
  });
}

/** What is drawn is worked out at: no length of it changes with it, the least width of a line in pixels being none. */
const ZOOM = 40;

/** What each line drawn is told by: its bond's place. */
const lineOf = (k: number): string => `#line-${k}`;

/**
 * Each bond's bare end - an atom of one bond, no letters at it - within `near` of a line of a double or a triple bond it is no part of, as
 * that is drawn: `[end, a, b]`. A double bond's lines stand off the line between its atoms, which an atom on a bond is measured to
 * (utils/onEachOther): a CH3 that ends on the outer line of an S=O reads as joined to it no less than one on a single bond.
 */
function endsOnLines(
  model: Model,
  bonds: Model["bonds"],
  at: ReadonlyMap<number, { x: number; y: number }>,
  near: number,
  lines: () => ReturnType<typeof buildAllPrimitives>["lines"],
): number[][] {
  const of = new Map<number, number>();
  for (const b of bonds) for (const id of [b.a, b.b]) of.set(id, (of.get(id) ?? 0) + 1);
  const ends = model.atoms.filter((a) => a.el === "C" && of.get(a.id) === 1);
  // (what is drawn is asked for only where one ends beside such a bond: its lines stand well under half its length off its middle)
  const beside = bonds.flatMap((b, k) => {
    const [p, q] = [at.get(b.a)!, at.get(b.b)!];
    const reach = near + ownMath.hypot(p.x - q.x, p.y - q.y) / 2;
    return b.order === 1 ? [] : ends.flatMap((e) => (e.id !== b.a && e.id !== b.b && toLine(e, p, q) < reach ? [{ e, b, k }] : []));
  });
  if (!beside.length) return [];
  const drawn = lines();
  return beside.flatMap(({ e, b, k }) => (drawn.some((l) => l.color === lineOf(k) && toLine(e, { x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }) < near) ? [[e.id, Math.min(b.a, b.b), Math.max(b.a, b.b)]] : []));
}

/** How far `p` is from the line from `a` to `b`. */
function toLine(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const all = dx * dx + dy * dy;
  const t = all ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / all)) : 0;
  return ownMath.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** The groups of `groups` alike, by what they are and what they are on: both PPh3 of a palladium, the two Cy of a phosphorus - written by name together, or drawn out together. */
export function alike(model: Model, groups: readonly WrittenAsLabel[]): Map<string, WrittenAsLabel[]> {
  const el = new Map(model.atoms.map((a) => [a.id, readAs(a)]));
  const out = new Map<string, WrittenAsLabel[]>();
  for (const g of groups) {
    const inside = new Set(g.atoms);
    const on = model.bonds.flatMap((b) => (inside.has(b.a) === inside.has(b.b) ? [] : [el.get(inside.has(b.a) ? b.b : b.a)]));
    const key = `${g.label} on ${on.sort().join()}`;
    out.set(key, [...(out.get(key) ?? []), g]);
  }
  return out;
}

/**
 * The groups of `groups` that are on a metal or on a heteroatom of its ligands, and hold no metal themselves: of a salt's ions, those of
 * the ions with a metal alone. One on a carbon - an aryl's isopropyl - is its ligand's skeleton, and drawn; so is one of an atom or two,
 * whose name takes as much room.
 */
function ofComplexes(model: Model, groups: readonly WrittenAsLabel[]): WrittenAsLabel[] {
  const metals = new Set(model.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  const near = new Map<number, number[]>();
  for (const b of model.bonds) for (const [p, q] of [[b.a, b.b], [b.b, b.a]]) near.set(p, [...(near.get(p) ?? []), q, ...(b.endpoints ?? [])]);
  const theirs = new Set(metals);
  for (const id of theirs) for (const n of near.get(id) ?? []) theirs.add(n);
  const el = new Map(model.atoms.map((a) => [a.id, readAs(a)]));
  const onCarbon = (g: WrittenAsLabel) => (near.get(g.at) ?? []).some((id) => !g.atoms.includes(id) && el.get(id) === "C");
  const small = (g: WrittenAsLabel) => g.atoms.filter((id) => el.get(id) !== "H").length < 3;
  return groups.filter((g) => theirs.has(g.at) && !small(g) && !onCarbon(g) && !g.atoms.some((id) => metals.has(id)));
}

/**
 * A complex laid out by `lay` with as few of its groups written by name as will do. Drawn out whole where that shows well: lying on
 * itself nowhere (`liesOnItself`), and showing what its source gives (`shows`). Else with the groups by name that lie on something there -
 * each of its groups in turn, where none does but the rest has no room beside them, or it could not be laid out at all or does not show
 * what is given -, alike ones together, the fewest names first, each such drawing judged as the first: the first that shows well. Where
 * none does, the one that lies on itself at the fewest places, and of those the one with the fewest names. What `lay` throws of the
 * structure drawn out, where no drawing of it can be made.
 *
 * Where nothing lies on anything and a ligand is only squeezed between the rings of others (`squeezed`), the groups with those rings are
 * written by name where they stand (`write`), no other atom moved: the drawing is right as it is, its donors across from each other as they
 * were - two triphenylphosphines on an iridium, laid out anew as names, came side by side.
 */
export async function fewestNamed(
  lay: (named: NamedOf) => Promise<Model>,
  shows: (drawn: Model) => boolean,
  over: (e: unknown) => boolean,
  write?: (drawn: Model, groups: readonly WrittenAsLabel[]) => Model,
): Promise<Model> {
  let sets = new Map<string, WrittenAsLabel[]>();
  const tried = new Set<string>();
  const waiting: { keys: readonly string[]; names: number }[] = [{ keys: [], names: 0 }];
  let best: { drawn: Model; faults: number } | null = null;
  let refused: { why: unknown } | null = null;
  for (let n = 0; waiting.length && n < MOST_TRIED; n++) {
    const { keys } = waiting.shift()!;
    let drawn: Model | null = null;
    try {
      drawn = await lay((model, groups) => {
        if (!sets.size) sets = alike(model, ofComplexes(model, groups));
        return keys.length ? keys.flatMap((k) => sets.get(k)!) : null;
      });
    } catch (e) {
      if (over(e)) throw e;
      refused ??= { why: e };
    }
    const shown = !!drawn && shows(drawn);
    const lying = drawn ? liesOnItself(drawn) : [];
    const touched = [...sets].filter(([, gs]) => gs.some((g) => lying.some((ids) => inGroup(g, ids))));
    if (drawn) {
      if (shown && !lying.length) return drawn;
      if (shown && write && !keys.length && lying.length === squeezed(drawn, metalsOf(drawn)).length) {
        const written = write(drawn, touched.flatMap(([, gs]) => gs));
        if (shows(written) && !liesOnItself(written).length) return written;
      }
      const faults = lying.length + (shown ? 0 : NOT_SHOWN);
      if (!best || faults < best.faults) best = { drawn, faults };
    }
    for (const [k] of shown && touched.length ? touched : sets) {
      if (keys.includes(k)) continue;
      const next = [...keys, k].sort();
      if (tried.has(next.join("|"))) continue;
      tried.add(next.join("|"));
      waiting.push({ keys: next, names: next.reduce((t, x) => t + sets.get(x)!.length, 0) });
    }
    waiting.sort((p, q) => p.names - q.names);
  }
  if (!best) throw refused!.why;
  return best.drawn;
}

/** Whether a place a drawing lies on itself (`ids`) is of group `g`: of its atoms but the one it is joined by, whose bond its name has too. */
const inGroup = (g: WrittenAsLabel, ids: readonly number[]): boolean => ids.some((id) => id !== g.at && g.atoms.includes(id));

/** What a drawing that does not show what its source gives counts for, in places it lies on itself: more than any has. */
const NOT_SHOWN = 1e6;
