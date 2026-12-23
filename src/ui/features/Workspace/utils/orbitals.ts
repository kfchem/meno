/**
 * The page's orbitals (docs/EDITOR-2D.md, *Orbital lobes*) - relations with one end, on an atom or a bond (lib/chem/relation, lib/chem/orbitals)
 * - as the workspace's document keeps them, put down, changed, turned over and carried through its edits; and as they are drawn, the
 * canvas and every picture alike.
 */
import { buildTextLabels, labelBox, labelSetOf, type Layout, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { atomLobes, bondLobes, onBond, ORBITAL_SHADE, orbitalSizeWithin, orbitalsSettled, turnedByHand, turnWithin, type AtomOrbital, type BondOrbital, type Lobe, type OrbitalForm, type OrbitalPage } from "../../../../lib/chem/orbitals";
import { boxClear, writtenH } from "../../../../lib/chem/relationArrow";
import { orbitalShape, orbitalsOf, relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { flattenedCurve } from "../../../../lib/chem/shapes";
import type { Ref } from "../../../../lib/chem/reference";
import { ACS_1996 } from "../../../../lib/chem/style";
import type { WorkspaceDocument } from "../document";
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

/** Whether the left of a bond, from its atom of the lower id to the other, is up the page - or, the bond upright, to the right. */
function firstIsUp(doc: Pick<WorkspaceDocument, "model">, bond: number): boolean {
  const ends = bondEnds(doc.model.bonds.find((b) => b.id === bond), new Map(doc.model.atoms.map((a) => [a.id, a])));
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

/** `doc` with each orbital of `ids` changed (`patch`: the same for all, or each its own): as it was where nothing changes. An atom's orbital stays one on an atom, a bond's one on a bond. */
export function updateOrbitals(doc: WorkspaceDocument, ids: Iterable<number>, patch: OrbitalPatch | ((r: Relation) => OrbitalPatch)): WorkspaceDocument {
  const named = new Set(ids);
  const relations = doc.relations ?? [];
  let changed = false;
  const out = relations.map((r) => {
    if (r.kind !== "orbital" || !named.has(r.id)) return r;
    const p = typeof patch === "function" ? patch(r) : patch;
    const s = shapeOf(r);
    const form = p.form && onBond(p.form) === onBond(s.form) ? p.form : s.form;
    const shape = orbitalShape({
      form,
      way: p.way === undefined ? (form === s.form ? s.way : undefined) : (p.way ?? undefined),
      size: p.size == null ? s.size : orbitalSizeWithin(p.size),
      ...((p.swapped ?? !!s.swapped) ? { swapped: true as const } : {}),
      other: p.other === undefined ? s.other : (p.other ?? undefined),
    });
    const color = p.color === undefined ? r.color : (p.color ?? undefined);
    if (color === r.color && JSON.stringify(shape) === JSON.stringify(orbitalShape(s))) return r;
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
      if (r.kind !== "orbital" || !relationAtoms(r, page)?.every((id) => ids.has(id))) return r;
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
  if (!relations?.length || (relations === before.relations && doc.model === before.model) || !orbitalsOf(relations).length) return doc;
  const settled = orbitalsSettled(relations, orbitalPageOf(doc.model), before.relations ?? [], orbitalPageOf(before.model));
  return settled === relations ? doc : { ...doc, relations: settled };
}

// --- drawn -----------------------------------------------------------------

/** How far past a label's ink a lobe begins, in ems. */
const LABEL_CLEAR = 0.12;

/** An atom as an orbital is drawn on it. */
type AtomAt = { id: number; x: number; y: number; magnified?: number };

/** An orbital as it is drawn: its lobes, in the page's units, and what they are drawn about - its atom, or the middle of its bond. */
export type OrbitalDrawn = { orbital: Relation; lobes: Lobe[]; about: P; bond: number };

/**
 * The orbitals of `relations` as they are drawn on `atoms` and `bonds`, laid out as `drawn` (its labels: a lobe begins past the
 * letters): each by its form, its size and its way - `ways`, where one is on its way to where it points, `sizes` to its size.
 */
export function orbitalShapes(
  relations: readonly Relation[],
  atoms: readonly AtomAt[],
  bonds: readonly { id: number; a: number; b: number }[],
  drawn: Pick<Layout, "texts">,
  opts: LayoutOptions,
  fontSize: number,
  bondLength: number,
  eased?: { ways?: ReadonlyMap<number, number>; sizes?: ReadonlyMap<number, number> },
): OrbitalDrawn[] {
  const orbitals = orbitalsOf(relations);
  if (!orbitals.length) return [];
  const at = new Map(atoms.map((a) => [a.id, a]));
  const index = new Map(atoms.map((a, i) => [a.id, i]));
  const labelOf = new Map(drawn.texts.filter((t) => t.atom != null).map((t) => [t.atom!, t]));
  const set = labelSetOf(opts);
  return orbitals.flatMap((r): OrbitalDrawn[] => {
    const s = shapeOf(r);
    const size = eased?.sizes?.get(r.id) ?? s.size ?? 1;
    const e = r.ends[0];
    if ("bond" in e) {
      const ends = bondEnds(
        bonds.find((b) => b.id === e.bond),
        at,
      );
      if (!ends) return [];
      const bond = bondLength * (ends[0].magnified ?? 1);
      return [{ orbital: r, lobes: bondLobes(s.form as BondOrbital, { a: ends[0], b: ends[1], bond, size }), about: { x: (ends[0].x + ends[1].x) / 2, y: (ends[0].y + ends[1].y) / 2 }, bond }];
    }
    const a = "atom" in e ? at.get(e.atom) : undefined;
    if (!a) return [];
    const k = a.magnified ?? 1;
    const label = labelOf.get(index.get(a.id)!);
    const em = label?.fontPx ?? fontSize * k;
    const clear = label && s.form !== "s" ? boxClear(labelBox(label, em, set), LABEL_CLEAR * em) : undefined;
    const way = eased?.ways?.get(r.id) ?? s.way ?? 90;
    return [{ orbital: r, lobes: atomLobes(s.form as AtomOrbital, { at: { x: a.x, y: a.y }, way, bond: bondLength * k, size, ...(clear ? { clear } : {}) }), about: { x: a.x, y: a.y }, bond: bondLength * k }];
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

