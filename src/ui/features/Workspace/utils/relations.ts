/**
 * The page's relations - its electron-pushing arrows (lib/chem/relation, docs/REFERENCES.md) - as the workspace's document keeps them:
 * read on its drawing, kept through each edit of it, opened, carried in with what is added to it, and drawn, changed and taken away.
 * Each end is a reference, kept as the reference is kept (lib/chem/reference); what else is kept is what the chemist chose of it.
 */
import { endsTaken, relationAtoms, relationsCopied, relationsSettled, type Relation, type RelationShape } from "../../../../lib/chem/relation";
import { refText, type Ref, type RefPage } from "../../../../lib/chem/reference";
import type { PushBend } from "../../../../lib/chem/pushArrow";
import type { WorkspaceDocument } from "../document";
import type { Model } from "../store/types";

const pages = new WeakMap<object, RefPage>();

/**
 * A drawing as references are read on it (lib/chem/reference `RefPage`): its atoms and bonds as they are, once per drawing. Its
 * structures are not worked out: no relation's end names a structure yet (`endsTaken`).
 */
export function refPageOf(model: Pick<Model, "atoms" | "bonds">): RefPage {
  let page = pages.get(model);
  if (!page) {
    page = { atoms: model.atoms, bonds: model.bonds, structures: [] };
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

/** The relations a file or a record brings: those whose ends are on `model`, numbered from one. */
export function relationsOpened(relations: readonly Relation[] | undefined, model: Pick<Model, "atoms" | "bonds">): Pick<WorkspaceDocument, "relations" | "nextRelationId"> {
  const page = refPageOf(model);
  const kept = (relations ?? []).filter((r) => endsTaken(r.kind, r.ends) && relationAtoms(r, page)).map((r, i) => ({ ...r, id: i + 1 }));
  return { relations: kept, nextRelationId: kept.length + 1 };
}

/**
 * The relations a drawing added to the page brings, on its atoms' and bonds' new ids (`atomIds`, `bondIds`: each id it came with, to
 * the page's), numbered on from the page's own - those whose every end came with it (lib/chem/relation `relationsCopied`). Where one
 * of its bonds had an atom's id - one counter gives both, so none should - an end on that bond is not carried, never tied to the atom.
 */
export function relationsAdded(
  doc: Pick<WorkspaceDocument, "relations" | "nextRelationId">,
  relations: readonly Relation[] | undefined,
  atomIds: ReadonlyMap<number, number>,
  bondIds: ReadonlyMap<number, number>,
): Partial<Pick<WorkspaceDocument, "relations" | "nextRelationId">> {
  if (!relations?.length) return {};
  const copied = new Map(atomIds);
  const twice = new Set<number>();
  for (const [was, now] of bondIds) {
    if (copied.has(was)) twice.add(was);
    else copied.set(was, now);
  }
  const first = doc.nextRelationId ?? 1;
  const added = relationsCopied(twice.size ? relations.filter((r) => !r.ends.some((e) => "bond" in e && twice.has(e.bond))) : relations, copied, first);
  return added.length ? { relations: [...(doc.relations ?? []), ...added], nextRelationId: first + added.length } : {};
}

/**
 * Relations whose every atom was laid out again (`laid`), their bends let go - bent as Meno bends them again, as marks are put back
 * after a layout. The same list where none is let go.
 */
export function bendsLetGo(relations: readonly Relation[] | undefined, model: Pick<Model, "atoms" | "bonds">, laid: { has(id: number): boolean }): readonly Relation[] | undefined {
  if (!relations?.some((r) => r.shape?.bend)) return relations;
  const page = refPageOf(model);
  return relations.map((r) => {
    const on = r.shape?.bend && relationAtoms(r, page);
    if (!on || !on.every((id) => laid.has(id))) return r;
    const { bend: _bend, ...shape } = r.shape!;
    const { shape: _shape, ...rest } = r;
    return Object.keys(shape).length ? { ...rest, shape } : rest;
  });
}

/** `doc` with the electron-pushing arrows on the atoms `ids` alone turned over with them: each bent to its other side. */
export function turnPushesOver(doc: WorkspaceDocument, ids: ReadonlySet<number>): WorkspaceDocument {
  const relations = doc.relations;
  if (!relations?.some((r) => r.shape?.bend)) return doc;
  const page = refPageOf(doc.model);
  return {
    ...doc,
    relations: relations.map((r) => {
      const bend = r.shape?.bend;
      const on = bend && relationAtoms(r, page);
      return bend && on && on.every((id) => ids.has(id)) ? { ...r, shape: { ...r.shape, bend: { along: bend.along, out: -bend.out } } } : r;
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
  if (sameShape && ends.every((e, k) => refText(e) === refText(was.ends[k]))) return doc;
  const shape: RelationShape = { ...(half ? { half: true } : {}), ...(bend ? { bend } : {}), ...(noPair ? { noPair: true } : {}), ...(fromPair ? { fromPair: true } : {}) };
  const { shape: _was, ...rest } = was;
  const out = relations.slice();
  out[i] = { ...rest, ends, ...(Object.keys(shape).length ? { shape } : {}) };
  return { ...doc, relations: out };
}

/** `doc` without the electron-pushing arrow `id`. */
export function removePush(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const relations = (doc.relations ?? []).filter((r) => r.id !== id);
  return relations.length === (doc.relations ?? []).length ? doc : { ...doc, relations };
}

/**
 * Of `relations`, those a copy of the atoms `atoms` carries: each whose every atom is among them, and each bond it names one of the
 * drawing's (`model`).
 */
export function relationsWithin(relations: readonly Relation[] | undefined, model: Pick<Model, "atoms" | "bonds">, atoms: ReadonlySet<number>): Relation[] {
  if (!relations?.length) return [];
  const page = refPageOf(model);
  return relations.filter((r) => {
    const on = relationAtoms(r, page);
    return !!on && on.every((id) => atoms.has(id));
  });
}
