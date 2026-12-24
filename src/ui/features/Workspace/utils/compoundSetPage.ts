/**
 * A PDF's compounds as a set on the page (docs/PDF.md, *A PDF's compounds
 * as a set*): a chemist's set beside the PDF, filled with its rows
 * (./compoundSet) as its pages are read - each row a structure drawn as it
 * was read, its record holding its sources. A row put once is never put
 * again: one the chemist took out stays out, and one they edited keeps its
 * sources and only gains more (`compoundsFilled`). The set itself says
 * which PDF it is of and which rows it was given (`WorkflowSet.compounds`),
 * so that both hold after the workspace is saved and opened again.
 */
import { readRef } from "../../../../lib/chem/reference";
import { appendModel, type WorkspaceDocument } from "../document";
import type { CompoundSource, CompoundsKept, DrawnRecord, Member, Model, Relation, RingFills } from "../store/types";
import { boxOf } from "../chem/make3d";
import { partOf } from "../chem/cleanUp";
import { memberRecord, setMembers, structureMember } from "../workflow/entries";
import { framesFitted } from "../workflow/fitFrames";
import { findSet } from "../workflow/flow";
import { BETWEEN, CARD_H, CARD_W, SET_PAD, SET_TOP } from "../workflow/look";
import { addSet } from "../workflow/model";
import { laidOut, LEAST_W, numberedApart, ROW_MOST } from "../workflow/run";
import { regionOf, sameSources, type CompoundRow } from "./compoundSet";
import { relationsWithin } from "./relations";
import { fillsAmong } from "./rings";

/** What the set of a PDF's compounds is named: by its PDF. */
export const compoundsName = (pdfName: string): string => `Compounds of ${pdfName}`;

/** How large the set is made, empty, before any row is in it: a card's width, half its height - as an exit's set waits. */
export const COMPOUND_SET_SIZE = { w: CARD_W, h: CARD_H / 2 } as const;

/** `doc` with an empty set of a PDF's compounds, its top left at `at`, named by the PDF: a chemist's set, holding nothing yet. */
export function compoundSetAdded(doc: WorkspaceDocument, at: { x: number; y: number }, pdf: { name: string; sha256: string }): WorkspaceDocument {
  const { w, h } = COMPOUND_SET_SIZE;
  const id = doc.nextWorkflowId ?? 1;
  const next = addSet(doc, { x0: at.x, x1: at.x + w, y0: at.y - h, y1: at.y }, undefined, compoundsName(pdf.name));
  return withKept(next, id, { pdfs: [pdf.sha256], put: [] });
}

/** `doc` with what set `id` keeps of its PDFs' compounds. */
const withKept = (doc: WorkspaceDocument, id: number, compounds: CompoundsKept): WorkspaceDocument => ({ ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, compounds } : b)) });

/** A source as one row's place: the region it is drawn in, its number, and the member of its family it is - two alike are one place. */
const placeKey = (s: CompoundSource) => `${s.at}|${s.label ?? ""}|${s.named ?? ""}`;

/** Whether a source is of a PDF: its region names it. */
const ofPdf = (s: CompoundSource, sha256: string) => {
  const r = readRef(s.at);
  return "ref" in r && "pdf" in r.ref && r.ref.pdf === sha256;
};

/**
 * The set of a PDF's compounds, where there is one: the set that says it is
 * filled from it (`WorkflowSet.compounds`) - else, of the sets that say
 * nothing of the kind, as a file saved before they did holds them, a
 * chemist's with a member whose record has a source in it.
 */
export function compoundSetOf(doc: Pick<WorkspaceDocument, "sets">, sha256: string): number | null {
  const sets = (doc.sets ?? []).filter((b) => !b.made);
  const set =
    sets.find((b) => b.compounds?.pdfs.includes(sha256)) ??
    sets.find((b) => !b.compounds && (b.members ?? []).some((m) => "structure" in m && m.record?.sources?.some((s) => ofPdf(s, sha256))));
  return set?.id ?? null;
}

/**
 * Whether a source is a place a row was put from before (`put`): that
 * place - or the same drawing where one of the two has no number, a number
 * found, or lost, since then.
 */
function putBefore(put: readonly string[]): (s: CompoundSource) => boolean {
  const places = new Set(put);
  const drawings = new Set(put.map((k) => k.slice(0, k.indexOf("|"))));
  return (s) => places.has(placeKey(s)) || places.has(placeKey({ at: s.at })) || (!s.label && drawings.has(s.at));
}

/**
 * `doc` with set `id`, asked for again once the chemist had emptied it, to
 * be filled anew: a set holding nothing forgets what was taken out of it.
 * As it was where it holds anything.
 */
export function compoundsAnew(doc: WorkspaceDocument, id: number): WorkspaceDocument {
  const set = findSet(doc, id);
  return set?.compounds?.put.length && !set.members?.length ? withKept(doc, id, { ...set.compounds, put: [] }) : doc;
}

export { holdsCompounds } from "./rowCheck";

/** A structure drawn moved whole by (dx, dy): its atoms and the marks placed by hand on them. */
function movedBy(m: Model, dx: number, dy: number): Model {
  const at = <P extends { x: number; y: number } | undefined>(p: P): P => (p ? { ...p, x: p.x + dx, y: p.y + dy } : p);
  return {
    atoms: m.atoms.map((a) => ({ ...a, x: a.x + dx, y: a.y + dy, ...(a.chargeAt ? { chargeAt: at(a.chargeAt) } : {}), ...(a.stereoAt ? { stereoAt: at(a.stereoAt) } : {}) })),
    bonds: m.bonds.map((b) => (b.stereoAt ? { ...b, stereoAt: at(b.stereoAt) } : b)),
  };
}

/**
 * A member's sources with what a row says of the same places now: each it
 * has, as the row has it (a mark of doubt come since, or gone), and each
 * the row has that it has not, after them - none dropped, a place the row
 * no longer has kept as it was.
 */
function sourcesNow(had: readonly CompoundSource[], rows: readonly CompoundRow[]): CompoundSource[] {
  const now = new Map<string, CompoundSource>();
  for (const r of rows) for (const s of r.sources) if (!now.has(placeKey(s))) now.set(placeKey(s), s);
  const out = had.map((s) => now.get(placeKey(s)) ?? s);
  const there = new Set(out.map(placeKey));
  for (const s of now.values()) if (!there.has(placeKey(s))) out.push(s);
  return out;
}

/**
 * `doc` with set `id` holding `rows` (./compoundSet `compoundRows`) as
 * they stand now:
 * - a row one of its members already is - they share a place - gives that
 *   member its sources as the row has them (`sourcesNow`): its drawing,
 *   edited or not, is the chemist's;
 * - a row put before (the set's `compounds.put`) and since taken out by the
 *   chemist is not put again - but where it is asked for by its number
 *   (`again`: a conversation's);
 * - each other row is put, its drawing as it was read, below what the set
 *   holds - in rows no wider than a result set's (`laidOut`) - a member with
 *   its sources, and its record's lasting id (workflow/entries `memberRecord`).
 * The set then keeps the places of every row given, and their PDFs, as put -
 * and its frame is fitted to what it holds. As it was where there is no such
 * set, or nothing changes. Of each state a workspace's history holds alike,
 * by what that state's own set was given.
 */
export function compoundsFilled(doc: WorkspaceDocument, id: number, rows: readonly CompoundRow[], how: { again?: boolean } = {}): WorkspaceDocument {
  const set = findSet(doc, id);
  if (!set) return doc;
  const members = set.members ?? [];
  const compounds = keptWith(set.compounds, rows);
  // (which rows each member is: by any place they share)
  const rowOfPlace = new Map<string, CompoundRow>();
  for (const r of rows) for (const s of r.sources) if (!rowOfPlace.has(placeKey(s))) rowOfPlace.set(placeKey(s), r);
  const had = new Set<CompoundRow>();
  let changed = false;
  const kept: Member[] = members.map((m) => {
    if (!("structure" in m) || !m.record?.sources?.length) return m;
    const mine = [...new Set(m.record.sources.flatMap((s) => (rowOfPlace.has(placeKey(s)) ? [rowOfPlace.get(placeKey(s))!] : [])))];
    if (!mine.length) return m;
    for (const r of mine) had.add(r);
    const sources = sourcesNow(m.record.sources, mine);
    if (sameSources(sources, m.record.sources)) return m;
    changed = true;
    return { ...m, record: { ...m.record, sources } };
  });
  const before = how.again ? () => false : putBefore(set.compounds?.put ?? []);
  const fresh = rows.filter((r) => !had.has(r) && !r.sources.some(before));
  if (!changed && !fresh.length) return compounds === set.compounds ? doc : withKept(doc, id, compounds!);
  let next: WorkspaceDocument = { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, members: changed ? kept : members, compounds } : b)) };
  if (fresh.length) {
    // (below what it holds now - its frame's top where it holds nothing - in rows no wider than a result set's, or the set is;
    //  a note's mark at a row's top right stands in the gap beside it, clear of the row beside and of the one above)
    const boxes = fresh.map((r) => boxOf(r.model));
    const rooms = boxes.map((b) => ({ ...b, chip: 0 }));
    const lay = laidOut(rooms, LEAST_W, Math.max(ROW_MOST, set.x1 - set.x0 - 2 * SET_PAD, ...rooms.map((r) => r.x1 - r.x0)));
    const held = setMembers(next, { ...set, members: kept }).structures.flat();
    const lowest = held.length ? boxOf(partOf(next.model, new Set(held))).y0 : null;
    // (laid out from its frame's top, under its name: so its first row's top a row's gap under the lowest it holds)
    const top = lowest != null && Number.isFinite(lowest) ? lowest - BETWEEN + SET_TOP : set.y1;
    const at = lay.at.map((p) => ({ x: set.x0 + p.x, y: top + p.y }));
    const moved = fresh.map((r, i) => movedBy(r.model, at[i].x, at[i].y));
    const there = new Set(next.model.atoms.map((a) => a.id));
    next = appendModel(next, numberedApart(moved));
    // (each row's atoms, as many as its drawing brought, in order)
    const added = next.model.atoms.filter((a) => !there.has(a.id)).map((a) => a.id);
    let from = 0;
    // (each with its record's lasting id at once, the one the next edit would give it: this comes in with no edit of its own)
    const put = fresh.map((r) => {
      const ids = added.slice(from, (from += r.model.atoms.length));
      return structureMember(ids, memberRecord({ sources: r.sources }, next.model, ids, id));
    });
    next = { ...next, sets: (next.sets ?? []).map((b) => (b.id === id ? { ...b, members: [...kept, ...put] } : b)) };
  }
  return framesFitted(next, doc, undefined);
}

/** Of a drawing, what is on some of its atoms: them, the bonds among them, the arrows on them and the fills of their rings - on the ids they have. */
export function drawingOf(drawing: Drawing, atoms: Set<number>): Drawing {
  const { relations, ringFills, ...model } = drawing;
  return { ...partOf(model, atoms), relations: relationsWithin(relations, model, atoms), ringFills: fillsAmong(ringFills, atoms) };
}
type Drawing = Model & { relations?: readonly Relation[]; ringFills?: RingFills };

/**
 * `doc` with structures of a drawing (`from`, each by its atoms' ids, with
 * its record) copied as a set of their own, in their order - the rows
 * chosen in the table of a PDF's compounds, put on the page: each as it is
 * drawn, laid out as a run lays its results, a member with its record - its
 * sources, so its numbers, its pages and why it is to check - but not its
 * lasting id, a copy being another structure. Named `name`, its top left
 * where `placed` says, told how large it is. The set is filled from no PDF
 * (`compounds.pdfs`): it is never taken for the PDF's own.
 */
export function chosenAsSet(doc: WorkspaceDocument, from: Drawing, chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[], name: string, placed: (width: number, height: number) => { x: number; y: number }): WorkspaceDocument {
  if (!chosen.length) return doc;
  const parts = chosen.map((c) => partOf(from, new Set(c.ids)));
  const lay = laidOut(parts.map((m) => ({ ...boxOf(m), chip: 0 })));
  const at = placed(lay.width, lay.height);
  // (each moved to its place, all still on the ids they have on the page, which are apart: so all that names an atom by its id finds it as
  //  they are numbered anew)
  const by = new Map(parts.flatMap((m, k) => m.atoms.map((a) => [a.id, lay.at[k]] as const)));
  const copied = drawingOf(from, new Set(by.keys()));
  const atoms = copied.atoms.map((a) => ({ ...a, x: a.x + at.x + by.get(a.id)!.x, y: a.y + at.y + by.get(a.id)!.y }));
  const id = doc.nextWorkflowId ?? 1;
  const framed = addSet(doc, { x0: at.x, x1: at.x + lay.width, y0: at.y - lay.height, y1: at.y }, undefined, name);
  const next = appendModel(framed, { ...copied, atoms });
  // (the atoms it added, in the order they were given)
  const added = new Map(next.model.atoms.slice(framed.model.atoms.length).map((a, i) => [atoms[i].id, a.id]));
  const members = chosen.map(({ ids, record }) => {
    const { id: _id, ...kept } = record ?? {};
    return structureMember(ids.map((a) => added.get(a)!), record && kept);
  });
  return framesFitted({ ...next, sets: (next.sets ?? []).map((b) => (b.id === id ? { ...b, members, compounds: { pdfs: [], put: [] } } : b)) }, doc, undefined);
}

/** What a set keeps once `rows` were given it: their places and their PDFs among those it had - the same where it had them all. */
function keptWith(had: CompoundsKept | undefined, rows: readonly CompoundRow[]): CompoundsKept | undefined {
  const sources = rows.flatMap((r) => r.sources);
  const put = [...new Set([...(had?.put ?? []), ...sources.map(placeKey)])];
  const pdfs = [...new Set([...(had?.pdfs ?? []), ...sources.flatMap((s) => regionOf(s.at)?.pdf ?? [])])];
  return !sources.length || (had && put.length === had.put.length && pdfs.length === had.pdfs.length) ? had : { pdfs, put };
}

/** Whether set `id` holds `rows` already, as they stand now: given them again, none of its structures would change. */
export const compoundsThere = (doc: WorkspaceDocument, id: number, rows: readonly CompoundRow[]): boolean =>
  findSet(compoundsFilled(doc, id, rows, { again: true }), id)?.members === findSet(doc, id)?.members;
