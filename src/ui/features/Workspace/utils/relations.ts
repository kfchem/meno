/**
 * The page's relations - its electron-pushing arrows and its arrows between atoms (lib/chem/relation, docs/REFERENCES.md) - as the workspace's document keeps them:
 * read on its drawing, kept through each edit of it, opened, carried in with what is added to it, and drawn, changed and taken away.
 * Each end is a reference, kept as the reference is kept (lib/chem/reference); what else is kept is what the chemist chose of it.
 */
import { linksFromGroups } from "../../../../lib/chem/linkSgroups";
import { nearlyOff } from "../../../../lib/doc/nearly";
import { endsTaken, relationAtoms, relationsCopied, relationsSettled, type LinkHead, type Relation, type RelationShape } from "../../../../lib/chem/relation";
import { hydrogenWritten, type WrittenH } from "../../../../lib/chem/labelHydrogen";
import { refText, type Ref, type RefPage } from "../../../../lib/chem/reference";
import type { PushBend } from "../../../../lib/chem/pushArrow";
import { undrawnHydrogens } from "../../../../lib/layout/drawingOf";
import { isElementSymbol } from "../../../../lib/chem/elements";
import type { Numbers } from "../../../../utils/renumbered";
import type { WorkspaceDocument } from "../document";
import type { Model } from "../store/types";

const pages = new WeakMap<object, RefPage>();

/**
 * The H an atom's label writes: a group's, as its label is read (lib/chem/labelHydrogen); an element's, where it carries an H the
 * drawing does not draw (lib/layout/drawingOf `undrawnHydrogens`) - whether or not the style shows it. Counted on the atom and its
 * bonds alone, which are all it depends on: asked at each step of a drag, on a page of any size.
 */
function writtenH(model: Pick<Model, "atoms" | "bonds">): NonNullable<RefPage["writtenH"]> {
  const asked = new Map<number, WrittenH | null>();
  const of = (id: number): WrittenH | null => {
    const atom = model.atoms.find((a) => a.id === id);
    if (!atom) return null;
    if (atom.abbrev || !isElementSymbol(atom.el)) return hydrogenWritten(atom.el);
    const bonds = model.bonds.filter((b) => b.a === id || b.b === id);
    const near = new Set([id, ...bonds.flatMap((b) => [b.a, b.b])]);
    return undrawnHydrogens({ atoms: model.atoms.filter((a) => near.has(a.id)), bonds }).get(id) ? { on: atom.el, bonded: true } : null;
  };
  return (id) => {
    let h = asked.get(id);
    if (h === undefined) asked.set(id, (h = of(id)));
    return h;
  };
}

/**
 * A drawing as references are read on it (lib/chem/reference `RefPage`): its atoms and bonds as they are, once per drawing. Its
 * structures are not worked out: no relation's end names a structure yet (`endsTaken`).
 */
export function refPageOf(model: Pick<Model, "atoms" | "bonds">): RefPage {
  let page = pages.get(model);
  if (!page) {
    page = { atoms: model.atoms, bonds: model.bonds, structures: [], writtenH: writtenH(model) };
    pages.set(model, page);
  }
  return page;
}

/**
 * `doc` - made by an edit of `before` - with its relations as they stand after it (lib/chem/relation `relationsSettled`): each end
 * where what it names now is, and a relation gone with any end gone, or with its two ends now one. `merged`: atoms dropped onto
 * others, each by the id of the atom it became. `doc` itself where none changed - at once, where it has none.
 */
export function relationsOn(doc: WorkspaceDocument, before: Pick<WorkspaceDocument, "model">, merged?: ReadonlyMap<number, number>): WorkspaceDocument {
  const relations = doc.relations;
  if (!relations?.length || (doc.model === before.model && !merged)) return doc;
  const kept = relationsSettled(relations, refPageOf(before.model), refPageOf(doc.model), merged);
  return kept === relations ? doc : { ...doc, relations: kept };
}

/**
 * `doc` with each arrow between atoms that ends on an H written in a label gone with that H, or on it where the edit that made `doc`
 * of `before` drew it out (lib/chem/reference `referencesSettled`): OH made O by its C=O, retyped Cl, given a negative charge, or
 * bonded on. Any edit's - so asked of each - and of the arrows `before` had, as they were: one that came with the edit, a file opened
 * over the page, is on the atoms that came with it. As it was where none changed.
 */
export function writtenHsSettled(doc: WorkspaceDocument, before: Pick<WorkspaceDocument, "model" | "relations">): WorkspaceDocument {
  if (doc.model === before.model || !doc.relations?.length) return doc;
  const onHs = doc.relations.filter((r) => r.ends.some((e) => "atom" in e && e.h) && before.relations?.includes(r));
  if (!onHs.length) return doc;
  const settled = relationsSettled(onHs, refPageOf(before.model), refPageOf(doc.model));
  if (settled === onHs) return doc;
  const now = new Map(settled.map((r) => [r.id, r]));
  return { ...doc, relations: doc.relations.flatMap((r) => (onHs.includes(r) ? (now.get(r.id) ?? []) : r)) };
}

/**
 * `given` with the arrows between atoms a MOL or SD file wrote as data Sgroups on its atoms (lib/chem/linkSgroups) taken off them and
 * put with its relations: as it is where it has none.
 */
export function linksRead<M extends Pick<Model, "atoms"> & { relations?: readonly Relation[] }>(given: M): M {
  const first = 1 + (given.relations ?? []).reduce((most, r) => Math.max(most, r.id), 0);
  const { model, links } = linksFromGroups(given, first);
  return links.length ? { ...model, relations: [...(given.relations ?? []), ...links] } : model;
}

/** The relations a file or a record brings: those whose ends are on `model`, numbered from one. */
export function relationsOpened(relations: readonly Relation[] | undefined, model: Pick<Model, "atoms" | "bonds">): Pick<WorkspaceDocument, "relations" | "nextRelationId"> {
  const page = refPageOf(model);
  const kept = (relations ?? []).filter((r) => endsTaken(r.kind, r.ends) && relationAtoms(r, page)).map((r, i) => ({ ...r, id: i + 1 }));
  return { relations: kept, nextRelationId: kept.length + 1 };
}

/**
 * The relations a drawing added to the page brings, on its atoms' and bonds' new ids (`to`: each id it came with, to
 * the page's - utils/renumbered), numbered on from the page's own - those whose every end came with it (lib/chem/relation `relationsCopied`). Where one
 * of its bonds had an atom's id - one counter gives both, so none should - an end on that bond is not carried, never tied to the atom.
 */
export function relationsAdded(
  doc: Pick<WorkspaceDocument, "relations" | "nextRelationId">,
  relations: readonly Relation[] | undefined,
  to: Numbers,
): Partial<Pick<WorkspaceDocument, "relations" | "nextRelationId">> {
  if (!relations?.length) return {};
  const copied = new Map(to.atoms);
  const twice = new Set<number>();
  for (const [was, now] of to.bonds) {
    if (copied.has(was)) twice.add(was);
    else copied.set(was, now);
  }
  const first = doc.nextRelationId ?? 1;
  const added = relationsCopied(twice.size ? relations.filter((r) => !r.ends.some((e) => "bond" in e && twice.has(e.bond))) : relations, copied, first);
  return added.length ? { relations: [...(doc.relations ?? []), ...added], nextRelationId: first + added.length } : {};
}

/** How far an atom goes before a Clean-up is said to have moved it, in the drawing's units: anything past rounding. */
const MOVED = 1e-6;

/**
 * Relations as they stand after a Clean-up has laid out `before` again as `after` (docs/REFERENCES.md, *Through an edit*): each with an end
 * on an atom or a bond the Clean-up moved laid again for the new drawing - its bend and the side its arc was set on let go, Meno's rule
 * laying it - and what it means kept: its ends, its head or heads, its lone pair, its dashes and its colour. One with no end moved is
 * the same object, as it was. The same list where none is let go.
 */
export function laidAgainWhereMoved(relations: readonly Relation[] | undefined, before: Pick<Model, "atoms" | "bonds">, after: Pick<Model, "atoms">): readonly Relation[] | undefined {
  if (!relations?.some((r) => r.shape?.bend || r.shape?.side)) return relations;
  const page = refPageOf(before);
  const was = new Map(before.atoms.map((a) => [a.id, a]));
  const now = new Map(after.atoms.map((a) => [a.id, a]));
  // (an atom gone counts as moved: where its relation goes, relationsOn says)
  const moved = (id: number) => {
    const a = was.get(id);
    const b = now.get(id);
    return !a || !b || Math.hypot(b.x - a.x, b.y - a.y) > MOVED;
  };
  let changed = false;
  const out = relations.map((r) => {
    if (!r.shape?.bend && !r.shape?.side) return r;
    const on = relationAtoms(r, page);
    if (!on?.some(moved)) return r;
    changed = true;
    const { bend: _bend, side: _side, ...shape } = r.shape;
    const { shape: _shape, ...rest } = r;
    return Object.keys(shape).length ? { ...rest, shape } : rest;
  });
  return changed ? out : relations;
}

/**
 * `doc` with the arrows on the atoms `ids` alone turned over with them: an electron-pushing arrow bent to its other side, an arrow
 * between atoms set on a side by hand on its other side.
 */
export function turnPushesOver(doc: WorkspaceDocument, ids: ReadonlySet<number>): WorkspaceDocument {
  const relations = doc.relations;
  if (!relations?.some((r) => r.shape?.bend || r.shape?.side)) return doc;
  const page = refPageOf(doc.model);
  return {
    ...doc,
    relations: relations.map((r) => {
      const bend = r.shape?.bend;
      const side = r.shape?.side;
      const on = (bend || side) && relationAtoms(r, page);
      if (!on || !on.every((id) => ids.has(id))) return r;
      return { ...r, shape: { ...r.shape, ...(bend ? { bend: { along: bend.along, out: -bend.out } } : {}), ...(side ? { side: side === 1 ? (-1 as const) : (1 as const) } : {}) } };
    }),
  };
}

/** Whether `ends` are an electron-pushing arrow's on the drawing of `doc`: two, each an atom, a bond or a gap there, not one thing. */
const arrowEndsOn = (doc: WorkspaceDocument, ends: readonly Ref[]): boolean => endsTaken("electrons", ends) && !!relationAtoms({ ends }, refPageOf(doc.model));

/** `doc` with an electron-pushing arrow from `from` to `to`, its head half where `half`, numbered `nextRelationId` - as it was where its ends are not an arrow's. */
export function addPush(doc: WorkspaceDocument, from: Ref, to: Ref, half: boolean): WorkspaceDocument {
  if (!arrowEndsOn(doc, [from, to])) return doc;
  const id = doc.nextRelationId ?? 1;
  const added: Relation = { id, kind: "electrons", ends: [from, to], ...(half ? { shape: { half: true } } : {}) };
  return { ...doc, nextRelationId: id + 1, relations: [...(doc.relations ?? []), added] };
}

/** What may be changed of an electron-pushing arrow: its head, its bend (null: as Meno bends it), where it leaves and where it goes, its lone pair's dots, whether an anion's arrow leaves from a lone pair. */
export type PushPatch = { half?: boolean; bend?: PushBend | null; from?: Ref; to?: Ref; noPair?: boolean; fromPair?: boolean };

/** `doc` with the electron-pushing arrow `id` changed (`PushPatch`): as it was where nothing changes, or its ends would not be an arrow's. */
export function updatePush(doc: WorkspaceDocument, id: number, patch: PushPatch): WorkspaceDocument {
  const relations = doc.relations ?? [];
  const i = relations.findIndex((r) => r.id === id && r.kind === "electrons");
  if (i < 0) return doc;
  const was = relations[i];
  const s = was.shape ?? {};
  const half = patch.half ?? !!s.half;
  const bend = patch.bend === undefined ? s.bend : (patch.bend ?? undefined);
  const noPair = patch.noPair ?? !!s.noPair;
  const fromPair = patch.fromPair ?? !!s.fromPair;
  const ends = [patch.from ?? was.ends[0], patch.to ?? was.ends[1]];
  if (!arrowEndsOn(doc, ends)) return doc;
  const sameShape = !!s.half === half && !!s.noPair === noPair && !!s.fromPair === fromPair && s.bend?.along === bend?.along && s.bend?.out === bend?.out;
  const sameEnds = ends.every((e, k) => refText(e) === refText(was.ends[k]));
  if (sameShape && sameEnds) return doc;
  const shape: RelationShape = { ...(half ? { half: true } : {}), ...(bend ? { bend } : {}), ...(noPair ? { noPair: true } : {}), ...(fromPair ? { fromPair: true } : {}) };
  // (put on another thing, it is no longer as it was read: utils/nearlyRead)
  const { shape: _was, ...rest } = sameEnds ? was : nearlyOff(was);
  const out = relations.slice();
  out[i] = { ...rest, ends, ...(Object.keys(shape).length ? { shape } : {}) };
  return { ...doc, relations: out };
}

/** Whether `ends` are an arrow between atoms' on the drawing of `doc`: two atoms there - or the H's written in their labels - not one. */
const linkEndsOn = (doc: WorkspaceDocument, ends: readonly Ref[]): boolean => endsTaken("link", ends) && !!relationAtoms({ ends }, refPageOf(doc.model));

/** `doc` with an arrow between atoms from `from` to `to`, as Meno draws one - a head at each end, open - numbered `nextRelationId`; as it was where its ends are not two atoms. */
export function addLink(doc: WorkspaceDocument, from: Ref, to: Ref): WorkspaceDocument {
  if (!linkEndsOn(doc, [from, to])) return doc;
  const id = doc.nextRelationId ?? 1;
  const added: Relation = { id, kind: "link", ends: [from, to] };
  return { ...doc, nextRelationId: id + 1, relations: [...(doc.relations ?? []), added] };
}

/** What may be changed of an arrow between atoms: which ends have heads, how they are drawn, its line in dashes, its side (null: as Meno lays it), and its ends. */
export type LinkPatch = { heads?: readonly [boolean, boolean]; head?: LinkHead; dash?: boolean; side?: 1 | -1 | null; from?: Ref; to?: Ref };

/** `doc` with the arrow between atoms `id` changed (`LinkPatch`): as it was where nothing changes, or its ends would not be two atoms. */
export function updateLink(doc: WorkspaceDocument, id: number, patch: LinkPatch): WorkspaceDocument {
  const relations = doc.relations ?? [];
  const i = relations.findIndex((r) => r.id === id && r.kind === "link");
  if (i < 0) return doc;
  const was = relations[i];
  const s = was.shape ?? {};
  const heads = patch.heads ?? s.heads ?? [true, true];
  const head = patch.head ?? s.head ?? "open";
  const dash = patch.dash ?? !!s.dash;
  const side = patch.side === undefined ? s.side : (patch.side ?? undefined);
  const ends = [patch.from ?? was.ends[0], patch.to ?? was.ends[1]];
  if (!linkEndsOn(doc, ends)) return doc;
  const shape: RelationShape = {
    ...(heads[0] && heads[1] ? {} : { heads: [heads[0], heads[1]] as const }),
    ...(head === "filled" ? { head } : {}),
    ...(dash ? { dash: true } : {}),
    ...(side ? { side } : {}),
  };
  const sameEnds = ends.every((e, k) => refText(e) === refText(was.ends[k]));
  if (JSON.stringify(shape) === JSON.stringify(s) && sameEnds) return doc;
  // (put on another thing, it is no longer as it was read: utils/nearlyRead)
  const { shape: _was, ...rest } = sameEnds ? was : nearlyOff(was);
  const out = relations.slice();
  out[i] = { ...rest, ends, ...(Object.keys(shape).length ? { shape } : {}) };
  return { ...doc, relations: out };
}

/** `doc` without the arrow `id` - an electron-pushing arrow, or an arrow between atoms. */
export function removePush(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const relations = (doc.relations ?? []).filter((r) => r.id !== id);
  return relations.length === (doc.relations ?? []).length ? doc : { ...doc, relations };
}

/**
 * Of `relations`, those a copy of the atoms `atoms` carries: each whose every atom is among them, and each bond it names one of the
 * drawing's (`model`). An orbital free on the page is on none of them, and goes where it is itself selected.
 */
export function relationsWithin(relations: readonly Relation[] | undefined, model: Pick<Model, "atoms" | "bonds">, atoms: ReadonlySet<number>): Relation[] {
  if (!relations?.length) return [];
  const page = refPageOf(model);
  return relations.filter((r) => {
    const on = r.ends.length ? relationAtoms(r, page) : null;
    return !!on && on.every((id) => atoms.has(id));
  });
}
