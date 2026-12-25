/**
 * A ligand bound to a metal through a ring or chain of its atoms (eta: Cp,
 * benzene, allyl) as the drawing holds it - one bond from the metal to a
 * star at the system's centre, its endpoints the system's atoms, as the
 * CTfile's multi-centre bond is (ENDPTS, ATTACH=ALL) - and drawn: one line
 * from the metal to the centre. The star is no atom to the user: it is not
 * hovered, picked or labelled, it stands at its atoms' centre wherever they
 * go, and it goes with its bond.
 */
import { isMetal } from "../../../../lib/layout/perceive";
import { setValenceOrder } from "../../../../lib/chem/molecule";
import { transitionMetal } from "../../../../lib/chem/perception/elements";
import { readAs, undrawnHydrogens } from "./drawing";
import { allylCurve } from "../../../../lib/chem/allylArc";
import { boundAt } from "../../../../lib/chem/perception/faceOn";
import { valenceCounts, type CountedBond } from "../../../../lib/chem/perception/hydrogens";
import type { Atom, Bond, Model } from "../store/types";
import { ringsOf } from "../utils/rings";

type Graph = { atoms: readonly Atom[]; bonds: readonly Bond[] };

const starsOf = new WeakMap<readonly Bond[], { atoms: readonly Atom[]; stars: Set<number> }>();

/** The atoms that are a haptic bond's star: the end of a bond with endpoints that is a "*". */
export function hapticStars(model: Graph): Set<number> {
  const kept = starsOf.get(model.bonds);
  if (kept && kept.atoms === model.atoms) return kept.stars;
  const stars = new Set<number>();
  if (model.bonds.some((b) => b.endpoints?.length)) {
    const el = new Map(model.atoms.map((a) => [a.id, a.el]));
    for (const b of model.bonds) {
      if (!b.endpoints?.length) continue;
      for (const e of [b.a, b.b]) if (el.get(e) === "*") stars.add(e);
    }
  }
  starsOf.set(model.bonds, { atoms: model.atoms, stars });
  return stars;
}

/**
 * What each atom of `systems` has to state as its valence, by id, to keep the hydrogens it has in `model` where a metal's lines to a ring or a
 * chain become one bond to its centre, `left` the bonds that stay: a pyrrolyl's N or a phosphole's P drawn with a line to the metal has no
 * H, the line one of its bonds, and one bond to the centre does not say so. None for an atom that keeps them as it is (a carbon), and none
 * for one that states its valence already.
 */
export function valencesKept(model: Graph, left: readonly Bond[], systems: readonly { metal: number; atoms: readonly number[] }[]): Map<number, number> {
  const index = new Map(model.atoms.map((a, i) => [a.id, i]));
  // (the stars the new bonds end at, after the drawing's own atoms)
  const atoms = [
    ...model.atoms.map((a) => ({ el: readAs(a), x: a.x, y: a.y, ...(a.charge ? { charge: a.charge } : {}), ...(a.radical ? { radical: a.radical } : {}) })),
    ...systems.map(() => ({ el: "*", hs: 0 })),
  ];
  const counted = (bonds: readonly Bond[]) => bonds.map((b): CountedBond => ({ ...b, a: index.get(b.a)!, b: index.get(b.b)!, ...boundAt(b, index) }));
  const centred = systems.map(({ metal, atoms: at }, k): CountedBond => ({
    a: index.get(metal)!,
    b: model.atoms.length + k,
    order: 1,
    coordination: true,
    endpoints: at.map((id) => index.get(id)!),
  }));
  const was = valenceCounts(atoms, counted(model.bonds));
  const now = valenceCounts(atoms, [...counted(left), ...centred]);
  const out = new Map<number, number>();
  for (const id of new Set(systems.flatMap((s) => s.atoms))) {
    const i = index.get(id)!;
    if (model.atoms[i].valence == null && was.hs[i] !== now.hs[i]) out.set(id, Math.round(now.drawn[i]) + was.hs[i]);
  }
  return out;
}

/** Each carbon of a C=C with a plain line to a transition metal (lib/chem/perception/faceOn: an alkene, or an alkyne's complex), by id, with what a valence it states counts of its bonds. */
function onMetalByLines({ atoms, bonds }: Graph): Map<number, number> {
  const at = new Map(atoms.map((a) => [a.id, a]));
  if (!atoms.some((a) => transitionMetal.has(a.el))) return new Map();
  const doubled = new Set(bonds.flatMap((b) => (b.order === 2 && at.get(b.a)?.el === "C" && at.get(b.b)?.el === "C" ? [b.a, b.b] : [])));
  const lined = new Set(bonds.flatMap((b) => (b.dative || b.coordination || b.order !== 1 ? [] : [[b.a, b.b], [b.b, b.a]].flatMap(([i, m]) => (doubled.has(i) && transitionMetal.has(at.get(m)?.el ?? "") ? [i] : [])))));
  return new Map([...lined].map((id) => [id, bonds.reduce((n, b) => n + (b.a === id || b.b === id ? setValenceOrder(b, "C") : 0), 0)]));
}

/**
 * What each carbon of a C=C on a metal has to state as its valence, by id, to keep in `now` the hydrogens it has in `was`: whether such a bond
 * is an alkene is read from where its groups lie, and Clean-up puts them elsewhere. None for one that keeps them, or states its valence.
 */
export function alkenesKept(was: Graph, now: Graph): Map<number, number> {
  const on = onMetalByLines(now);
  if (!on.size) return on;
  const [before, after] = [undrawnHydrogens(was), undrawnHydrogens(now)];
  const stated = new Set(now.atoms.flatMap((a) => (a.valence != null ? [a.id] : [])));
  return new Map([...on].flatMap(([id, taken]) => (!stated.has(id) && before.has(id) && before.get(id) !== after.get(id) ? [[id, taken + before.get(id)!] as const] : [])));
}

/**
 * What a carbon of such a C=C states as its valence, by id, where it was typed over with `count` hydrogens, one more than an alkyne's complex
 * leaves it: CH on a stilbene's carbon, CH2 at propene's end. It is the alkene's then, and its other carbon has its hydrogens too.
 */
export function alkeneTyped(model: Graph, ids: readonly number[], count: number): Map<number, number> {
  return new Map([...onMetalByLines(model)].flatMap(([id, taken]) => (ids.includes(id) && taken + count === 5 ? [[id, 5] as const] : [])));
}

/** The middle of `ids` among `at`, or null where any is missing. */
function middleOf(ids: readonly number[], at: ReadonlyMap<number, { x: number; y: number }>): { x: number; y: number } | null {
  let x = 0;
  let y = 0;
  for (const id of ids) {
    const p = at.get(id);
    if (!p) return null;
    x += p.x;
    y += p.y;
  }
  return { x: x / ids.length, y: y / ids.length };
}

/**
 * Of a haptic bond, its atoms as an η3-allyl - three, bonded in a chain,
 * its ends not bonded to each other - in order, an end first, then the
 * middle, then the other end; null for a ring or anything else.
 */
export function allylChain(b: Pick<Bond, "endpoints">, bonds: readonly Bond[]): [number, number, number] | null {
  const e = b.endpoints;
  if (e?.length !== 3) return null;
  const bonded = (u: number, v: number) => bonds.some((x) => !x.endpoints?.length && ((x.a === u && x.b === v) || (x.a === v && x.b === u)));
  for (const k of [0, 1, 2]) {
    const mid = e[k];
    const [p, q] = e.filter((_, i) => i !== k);
    if (bonded(p, mid) && bonded(q, mid) && !bonded(p, q)) return [p, mid, q];
  }
  return null;
}

/**
 * An η3-allyl's delocalisation curve (lib/chem/allylArc), its atoms at
 * `at`: the points along it - what is shaded and banded with its bond as it
 * is selected or under the pointer; null for any other bond.
 */
export function allylCurveOf(b: Bond, at: ReadonlyMap<number, { x: number; y: number }>, bonds: readonly Bond[]): { x: number; y: number }[] | null {
  const chain = allylChain(b, bonds);
  if (!chain) return null;
  const pts = chain.map((id) => at.get(id));
  if (!pts.every((p) => p)) return null;
  return allylCurve(pts[0]!, pts[1]!, pts[2]!).points;
}

/**
 * Where a haptic bond's star stands, its atoms at `at`: at their centre -
 * a ring's, Cp's - or, an η3-allyl's, at the middle of its delocalisation
 * curve, just inside its chain, where the metal's line ends
 * (lib/chem/allylArc); null where any is missing.
 */
export function starPlace(b: Bond, at: ReadonlyMap<number, { x: number; y: number }>, bonds: readonly Bond[]): { x: number; y: number } | null {
  const chain = allylChain(b, bonds);
  if (chain) {
    const pts = chain.map((id) => at.get(id));
    if (pts.every((p) => p)) return allylCurve(pts[0]!, pts[1]!, pts[2]!).middle;
  }
  return middleOf(b.endpoints!, at);
}

/**
 * A model's haptic bonds held to what they bind, after an edit: a bond
 * whose ring is no longer whole - an atom of it deleted, or merged onto
 * another - goes, with its star, as does a star whose bond has gone (the
 * bond deleted, its metal deleted), so that a star is never left on the
 * drawing as an atom of its own; and each star stands where its bond ends
 * (`starPlace`: its atoms' centre, an allyl's curve), where they have moved. `before` is the model as it was before the edit.
 */
export function etaHeld(model: Model, before?: Model): Model {
  const has = model.bonds.some((b) => b.endpoints?.length);
  const had = !!before && before.bonds !== model.bonds && hapticStars(before).size > 0;
  if (!has && !had) return model;
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const gone = new Set<number>();
  let bonds = model.bonds.filter((b) => {
    if (!b.endpoints?.length) return true;
    if (at.has(b.a) && at.has(b.b) && b.endpoints.every((e) => at.has(e))) return true;
    for (const e of [b.a, b.b]) if (at.get(e)?.el === "*") gone.add(e);
    return false;
  });
  const live = new Set<number>();
  for (const b of bonds) if (b.endpoints?.length) for (const e of [b.a, b.b]) if (at.get(e)?.el === "*") live.add(e);
  if (had) for (const s of hapticStars(before!)) if (at.has(s) && !live.has(s)) gone.add(s);
  for (const s of live) gone.delete(s);
  if (gone.size) bonds = bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b));
  // (each star at its atoms' centre - a variable attachment's, ATTACH=ANY, where it was put)
  const to = new Map<number, { x: number; y: number }>();
  for (const b of bonds) {
    if (!b.endpoints?.length || b.attach === "any") continue;
    const star = at.get(b.b)?.el === "*" ? b.b : at.get(b.a)?.el === "*" ? b.a : null;
    if (star == null) continue;
    const p = starPlace(b, at, bonds);
    const s = at.get(star)!;
    if (p && (Math.abs(p.x - s.x) > 1e-9 || Math.abs(p.y - s.y) > 1e-9)) to.set(star, p);
  }
  if (!gone.size && !to.size && bonds.length === model.bonds.length) return model;
  const atoms = model.atoms.flatMap((a) => (gone.has(a.id) ? [] : to.has(a.id) ? [{ ...a, ...to.get(a.id)! }] : [a]));
  return { ...model, atoms, bonds };
}

/**
 * The atoms as drawn, each star at the centre of its atoms where they are
 * drawn - while a ring is dragged, gliding, or moved with a selection that
 * holds no star - not where the model last put it.
 */
export function starsAtTheirAtoms<T extends { id: number; x: number; y: number }>(atoms: T[], model: Graph): T[] {
  const stars = hapticStars(model);
  if (!stars.size) return atoms;
  const at = new Map(atoms.map((a) => [a.id, a]));
  const to = new Map<number, { x: number; y: number }>();
  for (const b of model.bonds) {
    if (!b.endpoints?.length || b.attach === "any") continue;
    const star = stars.has(b.b) ? b.b : stars.has(b.a) ? b.a : null;
    const p = star == null ? null : starPlace(b, at, model.bonds);
    const s = star == null ? undefined : at.get(star);
    if (p && s && (s.x !== p.x || s.y !== p.y)) to.set(star!, p);
  }
  if (!to.size) return atoms;
  return atoms.map((a) => (to.has(a.id) ? { ...a, ...to.get(a.id)! } : a));
}

/**
 * Atoms `ids` with the stars whose atoms are all among them: a selection
 * takes a ring's star with the ring, so that the bond to it goes with it,
 * and never takes a star by itself.
 */
export function withTheirStars(model: Graph, ids: Set<number>): Set<number> {
  const stars = hapticStars(model);
  if (!stars.size) return ids;
  const out = new Set([...ids].filter((id) => !stars.has(id)));
  for (const b of model.bonds) {
    if (!b.endpoints?.length) continue;
    const star = stars.has(b.b) ? b.b : stars.has(b.a) ? b.a : null;
    if (star != null && b.endpoints.every((e) => out.has(e))) out.add(star);
  }
  return out;
}

/** Whether `p` is inside the outline `pts` (by the even-odd rule). */
function inside(p: { x: number; y: number }, pts: readonly { x: number; y: number }[]): boolean {
  let within = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

const ringsKept = new WeakMap<readonly Bond[], { atoms: readonly Atom[]; rings: number[][] }>();

/**
 * The ring a bond drawn from metal `metal` binds through all its atoms when
 * it ends at `p` inside it, on no atom: the smallest ring of the drawing
 * whose outline holds `p`, the metal not in it and not already bound to it
 * so - its atoms in order round it, and its centre, where the bond goes.
 */
export function etaRingAt(model: Graph, metal: number, p: { x: number; y: number }): { ring: number[]; centre: { x: number; y: number } } | null {
  const m = model.atoms.find((a) => a.id === metal);
  if (!m || !isMetal(readAs(m))) return null;
  let kept = ringsKept.get(model.bonds);
  if (!kept || kept.atoms !== model.atoms) {
    kept = { atoms: model.atoms, rings: ringsOf({ atoms: [...model.atoms], bonds: [...model.bonds] }).map((r) => r.ids) };
    ringsKept.set(model.bonds, kept);
  }
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  let best: { ring: number[]; area: number } | null = null;
  for (const ring of kept.rings) {
    if (ring.includes(metal)) continue;
    const pts = ring.map((id) => at.get(id)!);
    if (!inside(p, pts)) continue;
    const area = Math.abs(pts.reduce((s, q, i) => s + q.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * q.y, 0));
    if (!best || area < best.area) best = { ring, area };
  }
  if (!best) return null;
  const ring = best.ring;
  const inRing = new Set(ring);
  const bound = model.bonds.some(
    (b) => (b.a === metal || b.b === metal) && b.endpoints?.length === ring.length && b.endpoints.every((e) => inRing.has(e)),
  );
  return bound ? null : { ring, centre: middleOf(ring, at)! };
}

/**
 * The double or triple bond a bond drawn from metal `metal` binds through
 * both its atoms when it ends at `p` on that bond's middle, on no atom
 * (eta2: an alkene, an alkyne): a bond between two atoms other than metals,
 * the metal neither of them, whose middle half the point lies on - within
 * `across` of its line, the nearest - and not already bound to the metal
 * so; its two atoms, and its middle, where the bond goes. `onAtom` is how
 * near an atom the point is that atom's instead.
 */
export function etaBondAt(
  model: Graph,
  metal: number,
  p: { x: number; y: number },
  across: number,
  onAtom: number,
): { ring: number[]; centre: { x: number; y: number } } | null {
  const m = model.atoms.find((a) => a.id === metal);
  if (!m || !isMetal(readAs(m))) return null;
  if (model.atoms.some((a) => Math.hypot(a.x - p.x, a.y - p.y) <= onAtom)) return null;
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  let best: { ring: number[]; d: number } | null = null;
  for (const b of model.bonds) {
    if (b.order < 2 || b.endpoints?.length || b.a === metal || b.b === metal) continue;
    const u = at.get(b.a);
    const v = at.get(b.b);
    if (!u || !v || isMetal(readAs(u)) || isMetal(readAs(v)) || u.el === "*" || v.el === "*") continue;
    const dx = v.x - u.x;
    const dy = v.y - u.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-12) continue;
    const t = ((p.x - u.x) * dx + (p.y - u.y) * dy) / len2;
    if (t < 0.25 || t > 0.75) continue;
    const d = Math.abs((p.x - u.x) * dy - (p.y - u.y) * dx) / Math.sqrt(len2);
    if (d <= across && (!best || d < best.d)) best = { ring: [b.a, b.b], d };
  }
  if (!best) return null;
  const [a, z] = best.ring;
  const bound = model.bonds.some((b) => (b.a === metal || b.b === metal) && b.endpoints?.length === 2 && b.endpoints.includes(a) && b.endpoints.includes(z));
  return bound ? null : { ring: best.ring, centre: middleOf(best.ring, at)! };
}
