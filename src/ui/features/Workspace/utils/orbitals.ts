/**
 * The page's orbitals (docs/EDITOR-2D.md, *Orbital lobes*) - relations with one end, on an atom or a bond, or with none, free on the
 * page at a place of their own (lib/chem/relation, lib/chem/orbitals) - as the workspace's document keeps them, put down, changed,
 * turned over and carried through its edits; and as they are drawn, the canvas and every picture alike.
 */
import { buildTextLabels, labelBox, labelSetOf, type Layout, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { atomLobes, bondLobes, freeWay, onBond, ORBITAL_SHADE, orbitalSizeWithin, orbitalsSettled, turnedByHand, turnWithin, type AtomOrbital, type BondOrbital, type Lobe, type OrbitalForm, type OrbitalPage } from "../../../../lib/chem/orbitals";
import { boxClear, writtenH } from "../../../../lib/chem/relationArrow";
import { freeOrbitals, isFree, orbitalShape, orbitalsOf, relationAtoms, type FreeOrbital, type Relation } from "../../../../lib/chem/relation";
import { flattenedCurve } from "../../../../lib/chem/shapes";
import { sameRef, type Ref } from "../../../../lib/chem/reference";
import { levelOf, onLevel } from "../../../../lib/doc/level";
import { ACS_1996 } from "../../../../lib/chem/style";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { MarkPlaces, WorkspaceDocument } from "../document";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import type { EditorState, Model } from "../store/types";
import type { FieldAim } from "./fieldAim";
import { refPageOf } from "./relations";

type P = { x: number; y: number };

/** An orbital's shape, as one always has it. */
const shapeOf = (r: Relation) => r.shape as NonNullable<Relation["shape"]> & { form: OrbitalForm };

// --- the page --------------------------------------------------------------

const pages = new WeakMap<Pick<Model, "atoms" | "bonds">, OrbitalPage>();

/** A drawing as an orbital's way is read on it (lib/chem/orbitals), once per drawing: what is written of an atom's H asked only of one with a lone pair's lobe. */
export function orbitalPageOf(model: Pick<Model, "atoms" | "bonds">): OrbitalPage {
  let page = pages.get(model);
  if (!page) {
    const written = new Map<number, number | null>();
    page = {
      atoms: model.atoms,
      bonds: model.bonds,
      written: (atom) => {
        if (!written.has(atom)) written.set(atom, writtenWay(model, atom));
        return written.get(atom)!;
      },
    };
    pages.set(model, page);
  }
  return page;
}

/** Which way the H written in the label of `atom` lies from its symbol - rightward, up, leftward or down, in degrees - as the label is drawn (lib/chem/layout2d); null, none written. */
function writtenWay(model: Pick<Model, "atoms" | "bonds">, atom: number): number | null {
  const bonds = model.bonds.filter((b) => b.a === atom || b.b === atom);
  const near = new Set([atom, ...bonds.flatMap((b) => [b.a, b.b])]);
  const atoms = model.atoms.filter((a) => near.has(a.id));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  // (the side is the same in every style)
  const opts = editorLayoutOptions(ACS_1996);
  const label = buildTextLabels(
    atoms.map((a) => layoutAtomOf(a)),
    opts,
    layoutBonds(bonds, index),
  ).find((t) => t.atom === index.get(atom) && t.markOf == null);
  const h = label ? writtenH(label, opts.fontPx, labelSetOf(opts)) : null;
  // (its symbol lies first of what lies round it)
  return h ? turnWithin((Math.round(Math.atan2(-h.away[0].y, -h.away[0].x) / (Math.PI / 2)) * 360) / 4) : null;
}

/** Whether any of the orbitals `ids` was turned by hand, and so can be laid again (lib/chem/orbitals `turnedByHand`). */
export function orbitalsTurned(st: Pick<EditorState, "relations" | "model">, orbitals: readonly Relation[]): boolean {
  return orbitals.some((r) => turnedByHand(r, st.relations, orbitalPageOf(st.model)));
}

// --- the document ----------------------------------------------------------

/** `doc` with an orbital of the form `form` on each of `on` - an atom's on atoms, a bond's on bonds - pointing as Meno lays them; as it was where none can be. */
export function addOrbitals(doc: WorkspaceDocument, form: OrbitalForm, on: readonly Ref[]): WorkspaceDocument {
  const page = refPageOf(doc.model);
  let id = doc.nextRelationId ?? 1;
  const added = on.flatMap((end): Relation[] => {
    if (!((onBond(form) ? "bond" in end : "atom" in end && !end.h) && relationAtoms({ ends: [end] }, page))) return [];
    // (a pi's first phase on the side of its bond that is up the page)
    const swapped = form === "pi" && "bond" in end && !firstIsUp(doc, end.bond);
    return [{ id: id++, kind: "orbital", ends: [end], shape: orbitalShape({ form, ...(swapped ? { swapped: true } : {}) }) }];
  });
  if (!added.length) return doc;
  const relations = [...(doc.relations ?? []), ...added];
  return { ...doc, nextRelationId: id, relations: orbitalsSettled(relations, orbitalPageOf(doc.model), doc.relations ?? [], orbitalPageOf(doc.model)) };
}

/** Where an orbital is put: on an atom or a bond, or at a point of the page, free; and, where it is said, the way it points - else, on an atom, as Meno lays it, free, as it lay - its size, and its phases swapped. */
export type OrbitalPut = ({ on: Ref } | { at: P }) & { way?: number; size?: number; swapped?: boolean };

/** Whether an orbital of the form `form` can be on `end`: an atom's on an atom that is there, a bond's on a bond that is. */
const goesOn = (model: Pick<Model, "atoms" | "bonds">, form: OrbitalForm, end: Ref): boolean =>
  onBond(form) ? "bond" in end && model.bonds.some((b) => b.id === end.bond) : "atom" in end && !end.h && model.atoms.some((a) => a.id === end.atom);

/** The way an orbital lies, on what it is on: the way it points; a bond's, that of its bond from the atom of the lower id. */
export function wayOf(model: Pick<Model, "atoms" | "bonds">, r: Relation): number {
  const s = shapeOf(r);
  if (s.way != null) return s.way;
  const e = r.ends[0];
  const ends = e && "bond" in e ? endsOfBond(model, e.bond) : null;
  return ends ? turnWithin((Math.atan2(ends[1].y - ends[0].y, ends[1].x - ends[0].x) * 180) / Math.PI) : freeWay(s.form);
}

/**
 * `r` put where `to` says, not yet laid (lib/chem/orbitals `orbitalsSettled`); null where it cannot be there. A pi keeps its filled
 * phase on the side it was: taken off its bond it stays as it is drawn, and put on one, it is filled on the side of the bond nearer
 * to where it was filled - up the page, one just put down.
 */
function putWhere(model: Pick<Model, "atoms" | "bonds">, r: Relation, to: OrbitalPut): Relation | null {
  const s = shapeOf(r);
  const { ends: _ends, at: _at, ...rest } = r;
  const size = to.size == null ? s.size : orbitalSizeWithin(to.size);
  let swapped = to.swapped ?? !!s.swapped;
  const lay = wayOf(model, r);
  if ("at" in to) return { ...rest, ends: [], at: { x: to.at.x, y: to.at.y }, shape: orbitalShape({ ...s, way: to.way ?? lay, size, swapped: swapped || undefined } as Parameters<typeof orbitalShape>[0], true) };
  if (!goesOn(model, s.form, to.on)) return null;
  if (s.form === "pi" && "bond" in to.on && to.swapped == null) {
    const filled = ((lay + (swapped ? -90 : 90)) * Math.PI) / 180;
    const [a, b] = endsOfBond(model, to.on.bond)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const left = (-(b.y - a.y) * Math.cos(filled) + (b.x - a.x) * Math.sin(filled)) / len;
    swapped = Math.abs(left) > 1e-6 ? left < 0 : !firstIsUp({ model }, to.on.bond);
  }
  // (put on an atom or a bond, it lies as that does, whatever it lay over free: ./pageOrder)
  return { ...(isFree(r) ? onLevel(rest, 0) : rest), ends: [to.on], shape: orbitalShape({ ...s, way: to.way, size, swapped: swapped || undefined } as Parameters<typeof orbitalShape>[0]) };
}

/** Relations laid by the edit that made them: not laid again from how they were a step of the same drag before (`orbitalsDocSettled`). */
const laidAlready = new WeakSet<readonly Relation[]>();

/** A page's relations with `r` on it laid (lib/chem/orbitals `orbitalsSettled`): a p put on an atom with its first phase on the side it was, `lay` (degrees), of the two ways along its axis. */
function laidWith(model: Pick<Model, "atoms" | "bonds">, relations: readonly Relation[], id: number, before: readonly Relation[], lay: number | null): readonly Relation[] {
  const page = orbitalPageOf(model);
  const settled = orbitalsSettled(relations, page, before, page);
  const laid = settled.map((r) => {
    if (lay == null || r.id !== id || r.shape?.form !== "p" || r.shape.way == null || Math.cos(((r.shape.way - lay) * Math.PI) / 180) > -1e-6) return r;
    return { ...r, shape: { ...r.shape, way: turnWithin(r.shape.way + 180) } };
  });
  laidAlready.add(laid);
  return laid;
}

/** An orbital of the form `form` as it is put down: its way and its size the usual ones. */
export const newOrbital = (form: OrbitalForm, id: number): Relation => ({ id, kind: "orbital", ends: [], at: { x: 0, y: 0 }, shape: orbitalShape({ form, way: freeWay(form) }, true) });

/** `doc` with an orbital of the form `form` put where `to` says: as it was where it cannot be there. */
export function putOrbital(doc: WorkspaceDocument, form: OrbitalForm, to: OrbitalPut): WorkspaceDocument {
  const id = doc.nextRelationId ?? 1;
  const was = doc.relations ?? [];
  const r = putWhere(doc.model, newOrbital(form, id), to);
  if (!r) return doc;
  return { ...doc, nextRelationId: id + 1, relations: laidWith(doc.model, [...was, r], id, was, "on" in to && to.way == null ? freeWay(form) : null) as Relation[] };
}

/**
 * `doc` with the orbital `id` put where `to` says - onto an atom or a bond, or off it, free: as it was where it cannot be there. `was`:
 * the page's relations as the drag that puts it there began, from which each of its steps is laid - the orbitals of an atom it goes
 * over make room for it, and are as they were once it has gone by. One put on another atom comes after those there: they stay, and it
 * takes the room they leave.
 */
export function placeOrbital(doc: WorkspaceDocument, id: number, to: OrbitalPut, was: readonly Relation[] = doc.relations ?? []): WorkspaceDocument {
  const relations = doc.relations ?? [];
  const began = new Map(was.map((r) => [r.id, r]));
  const now = relations.find((r) => r.id === id);
  const own = began.get(id) ?? now;
  if (own?.kind !== "orbital" || !now) return doc;
  const laid = putWhere(doc.model, own, to);
  if (!laid) return doc;
  // (free already, it stays on the level it lies on: ./newOnTop)
  const put = isFree(laid) && isFree(now) ? onLevel(laid, levelOf(now)) : laid;
  // (the others the way they pointed as it began)
  const base = relations.map((r) => {
    const w = began.get(r.id);
    return r.id === id ? own : r.kind === "orbital" && w && w.shape?.way !== r.shape?.way ? { ...r, shape: { ...r.shape, way: w.shape?.way } } : r;
  });
  const [e, f] = [own.ends[0], put.ends[0]];
  const elsewhere = !!f && !(e && sameRef(e, f));
  const next = elsewhere ? [...base.filter((r) => r.id !== id), put] : base.map((r) => (r.id === id ? put : r));
  const lay = "on" in to && to.way == null ? wayOf(doc.model, own) : null;
  return { ...doc, relations: laidWith(doc.model, next, id, base, lay) as Relation[] };
}

/** The id of an orbital on its way from Quick Add to the page, which has none there yet. */
export const DRAFT_ORBITAL = -1;

/** An orbital on its way from Quick Add to the page: as it would be put down now; the page's relations with it there, those it would make move over laid so; and whether it has let go of the steps it is turned by. */
export type OrbitalDraft = { orbital: Relation; relations: readonly Relation[]; free: boolean };

/** The orbital `r`, not on the page yet, put where `to` says as it would be there, laid as Meno lays it; null where it cannot be there. */
export function orbitalPut(page: { model: Pick<Model, "atoms" | "bonds">; relations: readonly Relation[] }, r: Relation, to: OrbitalPut): Pick<OrbitalDraft, "orbital" | "relations"> | null {
  const put = putWhere(page.model, r, to);
  if (!put) return null;
  const all = [...page.relations, put];
  // (free, it lies as it is put, and no other makes room for it)
  if (!("on" in to)) return { orbital: put, relations: all };
  const relations = laidWith(page.model, all, r.id, page.relations, to.way == null ? wayOf(page.model, r) : null);
  return { orbital: relations.find((x) => x.id === r.id)!, relations };
}

/**
 * What an orbital of the form `form` typed in Quick Add's field goes on, the field aimed at `aim` (./fieldAim): on an atom, that atom;
 * on a bond, a bond's orbital on it, an atom's on each of its two atoms. Several atoms or bonds selected, the field aimed at one of
 * them or at the page: all of them. Nothing at a point with nothing selected, nor a bond's on an atom.
 */
export function orbitalEnds(st: Pick<EditorState, "sel" | "model">, aim: FieldAim, form: OrbitalForm): Ref[] {
  const { atoms, bonds } = st.sel;
  const among = "atom" in aim ? atoms.has(aim.atom) : "bond" in aim ? bonds.has(aim.bond) : true;
  const those = st.model.bonds.filter((b) => (among && atoms.size + bonds.size > 1 ? bonds.has(b.id) || (atoms.has(b.a) && atoms.has(b.b) && !bonds.size) : "bond" in aim ? b.id === aim.bond : among && bonds.has(b.id)));
  if (onBond(form)) return those.map((b) => ({ bond: b.id }));
  const on = new Set(among && atoms.size ? atoms : "atom" in aim ? [aim.atom] : []);
  if (!on.size || !atoms.size) for (const b of those) on.add(b.a).add(b.b);
  return st.model.atoms.filter((a) => on.has(a.id)).map((a) => ({ atom: a.id }));
}

/** The two atoms of the bond `id` of a drawing, the one of the lower id first (`bondEnds`). */
const endsOfBond = (model: Pick<Model, "atoms" | "bonds">, id: number) => bondEnds(model.bonds.find((b) => b.id === id), new Map(model.atoms.map((a) => [a.id, a])));

/** Whether the left of a bond, from its atom of the lower id to the other, is up the page - or, the bond upright, to the right. */
function firstIsUp(doc: { model: Pick<Model, "atoms" | "bonds"> }, bond: number): boolean {
  const ends = endsOfBond(doc.model, bond);
  if (!ends) return true;
  const n = { x: -(ends[1].y - ends[0].y), y: ends[1].x - ends[0].x };
  return Math.abs(n.y) > 1e-6 ? n.y > 0 : n.x > 0;
}

/** A bond's two atoms, the one of the lower id first: the way an orbital on it is laid, whichever way round the bond is kept. */
function bondEnds<A extends P>(b: { a: number; b: number } | undefined, at: ReadonlyMap<number, A>): [A, A] | null {
  const p = b && at.get(Math.min(b.a, b.b));
  const q = b && at.get(Math.max(b.a, b.b));
  return p && q ? [p, q] : null;
}

/** What may be changed of an orbital: what it is, the way it points (null: as Meno lays it), its size, its phases swapped, the colours its two phases are filled with (null: none of its own). */
export type OrbitalPatch = { form?: OrbitalForm; way?: number | null; size?: number; swapped?: boolean; color?: string | null; other?: string | null };

/** `doc` with each orbital of `ids` changed (`patch`: the same for all, or each its own): as it was where nothing changes. An atom's orbital stays an atom's, a bond's a bond's, on what it is on or free. */
export function updateOrbitals(doc: WorkspaceDocument, ids: Iterable<number>, patch: OrbitalPatch | ((r: Relation) => OrbitalPatch)): WorkspaceDocument {
  const named = new Set(ids);
  const relations = doc.relations ?? [];
  let changed = false;
  const out = relations.map((r) => {
    if (r.kind !== "orbital" || !named.has(r.id)) return r;
    const p = typeof patch === "function" ? patch(r) : patch;
    const s = shapeOf(r);
    const form = p.form && onBond(p.form) === onBond(s.form) ? p.form : s.form;
    const free = isFree(r);
    const way = p.way === undefined ? (form === s.form || free ? s.way : undefined) : (p.way ?? undefined);
    const shape = orbitalShape(
      {
        form,
        // (free on the page, nothing lays it: it lies as it did, or as one put down does)
        way: free ? (way ?? freeWay(form)) : way,
        size: p.size == null ? s.size : orbitalSizeWithin(p.size),
        ...((p.swapped ?? !!s.swapped) ? { swapped: true as const } : {}),
        other: p.other === undefined ? s.other : (p.other ?? undefined),
      },
      free,
    );
    const color = p.color === undefined ? r.color : (p.color ?? undefined);
    if (color === r.color && JSON.stringify(shape) === JSON.stringify(orbitalShape(s, free))) return r;
    changed = true;
    const { color: _color, ...rest } = r;
    return { ...rest, shape, ...(color ? { color } : {}) };
  });
  if (!changed) return doc;
  return { ...doc, relations: orbitalsSettled(out, orbitalPageOf(doc.model), relations, orbitalPageOf(doc.model)) };
}

/**
 * `doc` - its atoms, as they were in `before`, turned over already - with the orbitals on the atoms `ids` turned over with them, as in a
 * mirror standing upright (`vertical`) or lying: each pointing the way its image does, a pi's first phase on the side its image has it.
 * One Meno laid beside an H written in its atom's label, which is written on the other side now (OH, not HO), is laid again.
 */
export function turnOrbitalsOver(doc: WorkspaceDocument, before: WorkspaceDocument, ids: ReadonlySet<number>, axis: "vertical" | "horizontal"): WorkspaceDocument {
  const relations = doc.relations;
  if (!relations || !orbitalsOf(relations).length) return doc;
  const page = refPageOf(doc.model);
  const [now, was] = [orbitalPageOf(doc.model), orbitalPageOf(before.model)];
  const image = (way: number) => turnWithin(axis === "vertical" ? 180 - way : -way);
  /** Whether an atom's written H is not where the mirror shows it. */
  const written = (atom: number) => {
    const [h, w] = [now.written!(atom), was.written!(atom)];
    return h !== (w == null ? null : image(w));
  };
  return {
    ...doc,
    relations: relations.map((r) => {
      // (one free on the page is on none of them: it is turned over by its place, utils/turnOver)
      if (r.kind !== "orbital" || !r.ends.length || !relationAtoms(r, page)?.every((id) => ids.has(id))) return r;
      const s = shapeOf(r);
      // (a new one each time, though it points as it did: the edit says which way it points, and it is not turned with its bonds too)
      if (s.form === "pi") return { ...r, shape: orbitalShape({ ...s, swapped: s.swapped ? undefined : true }) };
      if (s.way == null) return r;
      const imaged = { ...r, shape: { ...s, way: image(s.way) } };
      const again = s.form !== "p" && "atom" in r.ends[0] && written(r.ends[0].atom) && !turnedByHand(r, relations, was) && turnedByHand(imaged, relations, now);
      return again ? { ...r, shape: { ...s, way: undefined } } : imaged;
    }),
  };
}

/** `doc` - made by an edit of `before` - with its orbitals pointing as they do after it (lib/chem/orbitals `orbitalsSettled`): the document's own part of every edit. */
export function orbitalsDocSettled(doc: WorkspaceDocument, before: WorkspaceDocument): WorkspaceDocument {
  const relations = doc.relations;
  if (!relations?.length || (doc.model === before.model && (relations === before.relations || laidAlready.has(relations))) || !orbitalsOf(relations).length) return doc;
  const settled = orbitalsSettled(relations, orbitalPageOf(doc.model), before.relations ?? [], orbitalPageOf(before.model));
  return settled === relations ? doc : { ...doc, relations: settled };
}

// --- free on the page ------------------------------------------------------

/** Where a move of the page's things puts an orbital free on it (document `MarkPlaces`): its middle, and, turned or turned over with them, its way and its phases. */
export type OrbitalPlace = NonNullable<MarkPlaces["orbitals"]>[number];

/** The orbitals free on the page that are selected. */
export function freeSelected(st: Pick<EditorState, "relations" | "selPushes">): readonly FreeOrbital[] {
  return st.selPushes.size ? freeOrbitals(st.relations).filter((r) => st.selPushes.has(r.id)) : [];
}

/** `doc` with the orbitals free on its page `places` names where it says. */
export function placeFreeOrbitals(doc: WorkspaceDocument, places: readonly OrbitalPlace[]): WorkspaceDocument {
  const at = new Map(places.map((p) => [p.id, p]));
  const relations = (doc.relations ?? []).map((r) => {
    const p = isFree(r) ? at.get(r.id) : undefined;
    if (!p) return r;
    const s = shapeOf(r);
    const swapped = p.swapped ?? !!s.swapped;
    return { ...r, at: { x: p.x, y: p.y }, shape: orbitalShape({ ...s, way: p.way ?? s.way, swapped: swapped || undefined } as Parameters<typeof orbitalShape>[0], true) };
  });
  return { ...doc, relations };
}

/** An orbital free on the page carried round `about` by `angle` (radians, anticlockwise): its middle, and the way it points as far round. */
export function orbitalTurned(r: FreeOrbital, about: P, angle: number): OrbitalPlace {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const [dx, dy] = [r.at.x - about.x, r.at.y - about.y];
  const way = r.shape?.way;
  return { id: r.id, x: about.x + dx * c - dy * s, y: about.y + dx * s + dy * c, ...(way != null ? { way: turnWithin(way + (angle * 180) / Math.PI) } : {}) };
}

/**
 * An orbital free on the page turned over about `about`, as in a mirror standing upright (`vertical`) or lying: its middle, and the way
 * it points, where its image has them. A pi's first phase lies on the left of its way, which in a mirror is the right: its phases are
 * swapped, and each stays with the lobe it filled.
 */
export function orbitalTurnedOver(r: FreeOrbital, about: P, axis: "vertical" | "horizontal"): OrbitalPlace {
  const { way, form, swapped } = shapeOf(r);
  return {
    id: r.id,
    x: axis === "vertical" ? 2 * about.x - r.at.x : r.at.x,
    y: axis === "vertical" ? r.at.y : 2 * about.y - r.at.y,
    ...(way != null ? { way: turnWithin(axis === "vertical" ? 180 - way : -way) } : {}),
    ...(form === "pi" ? { swapped: !swapped } : {}),
  };
}

const boxes = new WeakMap<FreeOrbital, { x0: number; y0: number; x1: number; y1: number }>();

/** The box round an orbital free on the page, all its lobes draw - their line's width left out - as the page is drawn. */
export function freeOrbitalBox(r: FreeOrbital): { x0: number; y0: number; x1: number; y1: number } {
  let box = boxes.get(r);
  if (!box) {
    const pts = lobesLaid(shapeOf(r).form, laidFree(r, NOMINAL_BOND_LENGTH)).flatMap((l) => flattenedCurve(l.curve, 12));
    box = { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) };
    boxes.set(r, box);
  }
  return box;
}

// --- drawn -----------------------------------------------------------------

/** How far past a label's ink a lobe begins, in ems. */
const LABEL_CLEAR = 0.12;

/** An atom as an orbital is drawn on it. */
type AtomAt = { id: number; x: number; y: number; magnified?: number };

/** An orbital as it is drawn: its lobes, in the page's units, and what they are drawn about - its atom, the middle of its bond, or its own place. */
export type OrbitalDrawn = { orbital: Relation; lobes: Lobe[]; about: P; bond: number };

/**
 * How an orbital lies: its middle; its way, in degrees - a bond's, the way of its bond; how far apart the two atoms of its bond are
 * (free on the page, a bond's length); a bond's length there, and its size; and the room its atom's label takes along a unit vector.
 */
export type OrbitalLaid = { about: P; way: number; long: number; bond: number; size: number; clear?: (u: P) => number };

/** The lobes of an orbital that lies so. */
function lobesLaid(form: OrbitalForm, l: OrbitalLaid): Lobe[] {
  if (!onBond(form)) return atomLobes(form as AtomOrbital, { at: l.about, way: l.way, bond: l.bond, size: l.size, ...(l.clear ? { clear: l.clear } : {}) });
  const half = { x: (Math.cos((l.way * Math.PI) / 180) * l.long) / 2, y: (Math.sin((l.way * Math.PI) / 180) * l.long) / 2 };
  return bondLobes(form as BondOrbital, { a: { x: l.about.x - half.x, y: l.about.y - half.y }, b: { x: l.about.x + half.x, y: l.about.y + half.y }, bond: l.bond, size: l.size });
}

/** How an orbital free on the page lies. */
const laidFree = (r: FreeOrbital, bondLength: number): OrbitalLaid => ({ about: r.at, way: shapeOf(r).way ?? freeWay(shapeOf(r).form), long: bondLength, bond: bondLength, size: shapeOf(r).size ?? 1 });

/**
 * The orbitals of `relations` as they are drawn on `atoms` and `bonds`, laid out as `drawn` (its labels: a lobe begins past the
 * letters): each by its form, its size and its way, where it is. `shown`: how one lies now that is on its way to where it goes.
 */
export function orbitalShapes(
  relations: readonly Relation[],
  atoms: readonly AtomAt[],
  bonds: readonly { id: number; a: number; b: number }[],
  drawn: Pick<Layout, "texts">,
  opts: LayoutOptions,
  fontSize: number,
  bondLength: number,
  shown?: (orbital: Relation, laid: OrbitalLaid) => OrbitalLaid,
): OrbitalDrawn[] {
  const orbitals = orbitalsOf(relations);
  if (!orbitals.length) return [];
  const at = new Map(atoms.map((a) => [a.id, a]));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const labelOf = new Map(drawn.texts.filter((t) => t.atom != null).map((t) => [t.atom!, t]));
  const set = labelSetOf(opts);
  const laidOf = (r: Relation): OrbitalLaid | null => {
    if (isFree(r)) return laidFree(r, bondLength);
    const s = shapeOf(r);
    const size = s.size ?? 1;
    const e = r.ends[0];
    if (!e) return null;
    if ("bond" in e) {
      const ends = bondEnds(
        bonds.find((b) => b.id === e.bond),
        at,
      );
      if (!ends) return null;
      const d = { x: ends[1].x - ends[0].x, y: ends[1].y - ends[0].y };
      return {
        about: { x: (ends[0].x + ends[1].x) / 2, y: (ends[0].y + ends[1].y) / 2 },
        way: turnWithin((Math.atan2(d.y, d.x) * 180) / Math.PI),
        long: Math.hypot(d.x, d.y),
        bond: bondLength * (ends[0].magnified ?? 1),
        size,
      };
    }
    const a = "atom" in e ? at.get(e.atom) : undefined;
    if (!a) return null;
    const k = a.magnified ?? 1;
    const label = labelOf.get(index.get(a.id)!);
    const em = label?.fontPx ?? fontSize * k;
    const clear = label && s.form !== "s" ? boxClear(labelBox(label, em, set), LABEL_CLEAR * em) : undefined;
    return { about: { x: a.x, y: a.y }, way: s.way ?? 90, long: bondLength * k, bond: bondLength * k, size, ...(clear ? { clear } : {}) };
  };
  return orbitals.flatMap((r): OrbitalDrawn[] => {
    const laid = laidOf(r);
    if (!laid) return [];
    const l = shown?.(r, laid) ?? laid;
    return [{ orbital: r, lobes: lobesLaid(shapeOf(r).form, l), about: l.about, bond: l.bond }];
  });
}

/** The points an orbital is drawn round: its lobes' edges and their middles, and halfway through them what it is on. */
export function orbitalPoints(o: OrbitalDrawn): P[] {
  const round = o.lobes.flatMap((l) => [...flattenedCurve(l.curve, 3), l.middle]);
  const half = Math.floor((round.length + 1) / 2);
  return [...round.slice(0, half), o.about, ...round.slice(half)];
}

/** Whether a lobe is of the phase drawn filled: the first, or - its phases swapped - the other. */
export function lobeFilled(orbital: Relation, lobe: Pick<Lobe, "first">): boolean {
  return lobe.first !== !!orbital.shape?.swapped;
}

/** What one lobe is filled with: the colour its phase was given, or the grey of the filled one; nothing, the other left open. Its line is the bonds' ink whatever fills it, to be seen round a pale colour as round none. */
export function lobeFill(orbital: Relation, lobe: Pick<Lobe, "first">): string | null {
  return lobeFilled(orbital, lobe) ? (orbital.color ?? ORBITAL_SHADE) : (orbital.shape?.other ?? null);
}

/** The relations a colour given to the relation `id` colours: it alone, or - an orbital among several selected - every orbital selected with it. */
export function orbitalsWith(relations: readonly Relation[], selected: ReadonlySet<number>, id: number): number[] {
  const orbital = (r: Relation) => r.kind === "orbital";
  return selected.has(id) && relations.some((r) => r.id === id && orbital(r)) ? relations.filter((r) => orbital(r) && selected.has(r.id)).map((r) => r.id) : [id];
}

// --- words -----------------------------------------------------------------

/** What an orbital is called in the menus and in a tip: "p orbital", "sp3 orbital", "pi orbital". */
export function orbitalName(form: OrbitalForm): string {
  return `${orbitalLetter(form)} orbital`;
}

/** An orbital's own name, as its label is written: the powers of a hybrid raised, a bond's by its Greek letter. */
export function orbitalLetter(form: OrbitalForm): string {
  return form === "sp2" ? "sp\u00b2" : form === "sp3" ? "sp\u00b3" : form === "sigma" ? "\u03c3" : form === "pi" ? "\u03c0" : form;
}

/** The orbital a text typed names - "p orbital", "sp3 orbital", "pi orbital" - or null. */
export function orbitalNamed(text: string): OrbitalForm | null {
  const m = /^\s*(sp3|sp2|sp|s|p|sp\u00b3|sp\u00b2|sigma|pi|\u03c3|\u03c0)[\s-]*(?:orbitals?|lobes?)\s*$/i.exec(text);
  if (!m) return null;
  const word = m[1].toLowerCase();
  const read: Record<string, OrbitalForm> = { "sp\u00b3": "sp3", "sp\u00b2": "sp2", "\u03c3": "sigma", "\u03c0": "pi" };
  return read[word] ?? (word as OrbitalForm);
}

