/**
 * Which groups of a complex put down are written by name (docs/LAYOUT-2D.md, *A complex put down*): those of its ligands' groups that,
 * drawn out, lie on another part of it or across a bond, or keep the cis or trans its source gives from showing - and no other. The one
 * place this is chosen, for every way a structure is put down (./cleanUp `laidOut`), and for the Clean-up key where the drawing it makes
 * by its own rule lies on itself (./cleanUp `drawnAfresh`).
 *
 * Pure but for the layout, which the door gives.
 */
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
import { closedRings, insideRings } from "./insideRings";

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
 * Where the drawing of `model` lies on itself, each place as the atoms it is of: two bonds that cross, an atom on another or on a bond
 * (utils/onEachOther), two atoms not bound to each other nearer than half a bond (`TOO_NEAR`), a label's letters on a bond, and a label
 * inside a ring it is no part of (./insideRings), be it clear of every line of it. A haptic bond and its star lie over their pi system by design: left out - and so
 * is a place of metals and the atoms bound to them alone: a cluster's own bonds, a diene's two double bonds seen in depth, a donor's H on
 * the bond beside it, which no group's name would change.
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
  for (const k of labelsLandingIn(model.atoms.map((a) => layoutAtomOf(a)), layoutBonds(bonds, place), editorLayoutOptions(MENO, { minLinePx: 0, ownCuts: false }))) {
    const ids = k.split(/[/~-]/).map((i) => model.atoms[Number(i)]);
    if (ids.every((a) => a.el !== "*")) out.push(ids.map((a) => a.id));
  }
  const labelled = model.atoms.flatMap((a, i) => (a.el !== "C" && a.el !== "*" && a.z == null ? [i] : []));
  for (const { atom, ring } of insideRings(model.atoms, labelled, closedRings(model))) out.push([atom, ...ring].map((i) => model.atoms[i].id));
  if (!out.length) return out;
  const metals = new Set(model.atoms.flatMap((a) => (isMetal(readAs(a)) ? [a.id] : [])));
  const bound = new Set(metals);
  for (const b of model.bonds) if (metals.has(b.a) || metals.has(b.b)) for (const id of [b.a, b.b, ...(b.endpoints ?? [])]) bound.add(id);
  return out.filter((ids) => !ids.every((id) => bound.has(id)));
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
 */
export async function fewestNamed(lay: (named: NamedOf) => Promise<Model>, shows: (drawn: Model) => boolean, over: (e: unknown) => boolean): Promise<Model> {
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
