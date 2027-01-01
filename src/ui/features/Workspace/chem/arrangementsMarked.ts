/**
 * The mark a drawing nobody made carries where it is kept as it came: "which donors are next to each other is not given" (docs/LAYOUT-2D.md,
 * *A metal with four bonds*). Light: no layout engine.
 */
import { valencesAt } from "../../../../lib/chem/molecule";
import { isMetal, squarePlanarMetal, type FourView } from "../../../../lib/layout/perceive";
import { arrangementOpen, type IdentityInput } from "../../../../lib/chem/identity";
import { arrangedCentre } from "../../../../lib/chem/arrangement";
import { cagesCorner } from "../../../../lib/chem/perception/elements";
import type { Model } from "../store/types";
import { arrangementAs, arrangementSaid } from "../utils/arrangement";
import { drawingOf } from "./drawing";

const pairKey = (p: number, q: number) => (p < q ? `${p},${q}` : `${q},${p}`);

/**
 * Whether centre `a`'s arrangement is one a drawing nobody made would state though nothing gave it - the one place this is decided,
 * for a layout and for a drawing kept as it came: a surely square-planar centre (`squarePlanarMetal`, chelated or not: Pt(gly)2), a
 * metal of six donors, or a main-group atom of six bonds (SF4Cl2's S), bound to no pi system's centre and to no metal, whose
 * arrangement identity's own test leaves open (lib/chem/identity `arrangementOpen`: the whole structure `input`, so that two donors
 * alike next to the metal and different ligands further out are told apart - [Pt(NH2Me)2(NH2Et)2]2+). A hydrogen counted on the
 * centre and not drawn is a donor as any other (PtHCl(PMe3)2 with its H in the metal's label), whose place no drawing of it shows.
 */
export function arrangementNotGiven(input: IdentityInput, v: FourView, a: number): boolean {
  const nb = v.neighbours(a);
  if (nb.some((d) => v.el(d) === "*" || isMetal(v.el(d)))) return false;
  const donors = nb.length + v.hs(a);
  if (!arrangedCentre(v.el(a), donors) || (!isMetal(v.el(a)) && cagesCorner(nb, v.neighbours))) return false;
  if (donors === 4 && !squarePlanarMetal(hydrogensAsAtoms(v, a), a, donorValence, true)?.sure) return false;
  return arrangementOpen(input, a);
}

/** The valence a metal's oxidation state is counted by, of a donor `el` (`squarePlanarMetal`): a hydrogen's one, a hydride as a chloride. */
export const donorValence = (el: string, charge: number): number | undefined => (el === "H" ? 1 : valencesAt(el, charge)[0]);

/** `v` with the hydrogens counted on atom `a` atoms of their own, numbered below nought. */
function hydrogensAsAtoms(v: FourView, a: number): FourView {
  const hs = v.hs(a);
  if (!hs) return v;
  return {
    el: (i) => (i < 0 ? "H" : v.el(i)),
    charge: (i) => (i < 0 ? 0 : v.charge(i)),
    hs: (i) => (i < 0 || i === a ? 0 : v.hs(i)),
    neighbours: (i) => (i < 0 ? [a] : i === a ? [...v.neighbours(a), ...Array.from({ length: hs }, (_, k) => -1 - k)] : v.neighbours(i)),
    order: (p, q) => (p < 0 || q < 0 ? 1 : v.order(p, q)),
  };
}

/**
 * `model` kept as it came - a plugin's drawing of a typed SMILES or of a molecule in 3D, which could not be laid out anew - with each
 * surely square-planar centre whose donors can lie round it more than one way - and each metal of six donors, or main-group atom
 * of six bonds, that could be set round it with other pairs across - each where `arrangementNotGiven` says so - marked "which donors are next to each other is not
 * given", as a layout of it would mark it (`relayoutFrom`): nobody gave its arrangement, wherever the plugin put its donors. The
 * same model where there is none.
 */
export function arrangementsMarked(model: Model, arranged: ReadonlySet<number> = new Set()): Model {
  const { input, view } = donorsRead(model);
  let marked = false;
  const atoms = model.atoms.map((a, i) => {
    if (arranged.has(a.id)) return a;
    if (!arrangementNotGiven(input, view, i)) return a;
    marked = true;
    return { ...a, unsure: { said: [arrangementSaid(a.el)], as: arrangementAs(a, model.atoms, model.bonds) } };
  });
  return marked ? { ...model, atoms } : model;
}

/** What `arrangementNotGiven` is asked of a drawing: the structure, its labels as they are written, and each atom's neighbours in it. */
export function donorsRead(model: Model): { input: IdentityInput; view: FourView } {
  const drawing = drawingOf(model);
  const atoms = model.atoms.map((a, i) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), hs: drawing.atoms[i].hs }));
  return { input: { atoms, bonds: boundThrough(model, drawing.bonds) }, view: viewOf({ atoms, bonds: drawing.bonds }) };
}

/** A structure's atoms and each one's neighbours, as a metal's donors are read (lib/layout/perceive `FourView`). */
export function viewOf({ atoms, bonds }: { atoms: readonly { el: string; charge?: number; hs?: number }[]; bonds: readonly { a: number; b: number; order: number }[] }): FourView {
  const near = atoms.map(() => [] as number[]);
  const orders = new Map<string, number>();
  for (const { a, b, order } of bonds) {
    near[a].push(b);
    near[b].push(a);
    orders.set(pairKey(a, b), order);
  }
  return {
    el: (i) => atoms[i].el,
    charge: (i) => atoms[i].charge ?? 0,
    hs: (i) => atoms[i].hs ?? 0,
    neighbours: (i) => near[i],
    order: (p, q) => orders.get(pairKey(p, q)) ?? 1,
  };
}

/**
 * A drawing's bonds, by its atoms' places, a metal's to the star of a pi system bound face-on made its bonds to that system's atoms: so
 * that dppf's two P, joined through its iron, are a chelate's ends in PdCl2(dppf), and never across.
 */
function boundThrough(model: Model, bonds: readonly { a: number; b: number; order: number }[]): IdentityInput["bonds"] {
  const place = new Map(model.atoms.map((a, i) => [a.id, i]));
  const system = new Map<number, number[]>();
  for (const b of model.bonds) {
    const star = [b.a, b.b].find((id) => model.atoms[place.get(id) ?? -1]?.el === "*");
    if (star != null && b.endpoints?.length) system.set(place.get(star)!, b.endpoints.flatMap((id) => place.get(id) ?? []));
  }
  return bonds.flatMap(({ a, b, order }) => {
    const [star, metal] = system.has(a) ? [a, b] : [b, a];
    return system.get(star)?.map((atom) => ({ a: metal, b: atom, order })) ?? [{ a, b, order }];
  });
}

/**
 * `model` with atoms `made` (ids) just drawn out of a label that says no arrangement - SF4Cl, PtCl2(NH3)2: wherever its group was laid -
 * each centre among them that can be arranged another way marked "not given" (`arrangementsMarked`). The one place a label's reading is
 * told so, for a label drawn out on the page and for one read by what it stands for. The same model where there is none.
 */
export function labelsMarked(model: Model, made: ReadonlySet<number>): Model {
  const bonded = new Map<number, number>();
  const count = (id: number) => made.has(id) && bonded.set(id, (bonded.get(id) ?? 0) + 1);
  for (const b of model.bonds) {
    count(b.a);
    count(b.b);
  }
  // (a hydrogen counted on it and not drawn is none here: no label's centre has one that its group does not draw)
  const asked = new Set(model.atoms.flatMap((a) => (made.has(a.id) && arrangedCentre(a.el, bonded.get(a.id) ?? 0) ? [a.id] : [])));
  if (!asked.size) return model;
  // (each asked of its own structure alone)
  const own = structureOf(model, asked);
  const marked = arrangementsMarked(own, new Set(own.atoms.map((a) => a.id).filter((id) => !asked.has(id))));
  if (marked === own) return model;
  const marks = new Map(marked.atoms.map((a) => [a.id, a]));
  return { ...model, atoms: model.atoms.map((a) => (asked.has(a.id) ? marks.get(a.id)! : a)) };
}

/** The structures of `model` that hold the atoms `ids`, the atoms of a pi system bound face-on with them. */
function structureOf(model: Model, ids: ReadonlySet<number>): Model {
  const near = new Map<number, number[]>(model.atoms.map((a) => [a.id, []]));
  for (const b of model.bonds) {
    for (const end of [b.b, ...(b.endpoints ?? [])]) {
      near.get(b.a)?.push(end);
      near.get(end)?.push(b.a);
    }
  }
  const held = new Set(ids);
  for (const todo = [...ids]; todo.length; ) {
    for (const id of near.get(todo.pop()!) ?? []) {
      if (held.has(id)) continue;
      held.add(id);
      todo.push(id);
    }
  }
  return { atoms: model.atoms.filter((a) => held.has(a.id)), bonds: model.bonds.filter((b) => held.has(b.a) && held.has(b.b)) };
}
