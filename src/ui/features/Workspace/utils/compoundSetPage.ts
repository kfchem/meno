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
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { readRef } from "../../../../lib/chem/reference";
import { appendModel, type WorkspaceDocument } from "../document";
import type { CompoundSource, CompoundsKept, DrawnRecord, Member, Model, Relation, RingFills, WorkflowSet } from "../store/types";
import { boxOf } from "../chem/blocks3d";
import { partOf } from "../chem/structuresIn";
import { memberRecord, setMembers, structureMember } from "../workflow/entries";
import { framesFitted, structureBox } from "../workflow/fitFrames";
import { findSet } from "../workflow/flow";
import { BETWEEN, CARD_H, CARD_W, LEAST_W, ROW_MOST, SET_PAD, SET_TOP } from "../workflow/look";
import { addSet } from "../workflow/model";
import { laidOut } from "../workflow/setsLaid";
import { generic, inPdfOrder, placeKey, regionOf, sameSources, type CompoundRow } from "./compoundSet";
import { isFilled, sameFilled } from "./filledMarks";
import { noteRoom } from "./figureNotes";
import { relationsWithin } from "./relations";
import { movedBy, numberedApart } from "./renumbered";
import { fillsAmong } from "./rings";
import { overlap, thingBoxes, type Box } from "./thingBoxes";

/** What the set of a PDF's compounds is named: by its PDF - or of several, by the first and the other, or by how many more there are. */
export const compoundsName = (...pdfNames: string[]): string => `Compounds of ${pdfNames[0]}${pdfNames.length > 2 ? ` and ${pdfNames.length - 1} more PDFs` : pdfNames.length === 2 ? ` and ${pdfNames[1]}` : ""}`;

/** How large the set is made, empty, before any row is in it: a card's width, half its height - as an exit's set waits. */
export const COMPOUND_SET_SIZE = { w: CARD_W, h: CARD_H / 2 } as const;

/** `doc` with an empty set of a PDF's compounds - or of several PDFs', in their order - its top left at `at`, named by them: a chemist's set, holding nothing yet. */
export function compoundSetAdded(doc: WorkspaceDocument, at: { x: number; y: number }, ...pdfs: { name: string; sha256: string }[]): WorkspaceDocument {
  const { w, h } = COMPOUND_SET_SIZE;
  const id = doc.nextWorkflowId ?? 1;
  const next = addSet(doc, { x0: at.x, x1: at.x + w, y0: at.y - h, y1: at.y }, undefined, compoundsName(...pdfs.map((p) => p.name)));
  return withKept(next, id, { pdfs: pdfs.map((p) => p.sha256), put: [] });
}

/**
 * `doc` with PDFs added to those set `id` is filled from, after them: a set of a paper's compounds, its supporting information's with
 * them from now on. Its name says them too, where it still is the one Meno gave it (`names`: the PDFs' names, by SHA-256). As it was
 * where it is filled from them all already.
 */
export function compoundPdfsAdded(doc: WorkspaceDocument, id: number, pdfs: readonly string[], names: Readonly<Record<string, string>>): WorkspaceDocument {
  const set = findSet(doc, id);
  if (!set) return doc;
  const had = compoundPdfsOf(set);
  const all = [...new Set([...had, ...pdfs])];
  if (all.length === had.length) return doc;
  const named = (of: readonly string[]) => (of.length && of.every((p) => names[p]) ? compoundsName(...of.map((p) => names[p])) : null);
  const name = set.name != null && set.name === named(had) ? named(all) : null;
  return { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, ...(name ? { name } : {}), compounds: { put: set.compounds?.put ?? [], pdfs: all } } : b)) };
}

/** The PDFs a set is filled from, by SHA-256, in their order: as it says - or, of one saved before sets said so, those its rows' sources are in. */
export const compoundPdfsOf = (set: WorkflowSet): readonly string[] => set.compounds?.pdfs ?? [...new Set((set.members ?? []).flatMap((m) => ("structure" in m ? (m.record?.sources ?? []) : [])).flatMap((s) => regionOf(s.at)?.pdf ?? []))];

/** `doc` with what set `id` keeps of its PDFs' compounds. */
const withKept = (doc: WorkspaceDocument, id: number, compounds: CompoundsKept): WorkspaceDocument => ({ ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, compounds } : b)) });

/** Whether a source is of a PDF: its region names it. */
const ofPdf = (s: CompoundSource, sha256: string) => {
  const r = readRef(s.at);
  return "ref" in r && "pdf" in r.ref && r.ref.pdf === sha256;
};

/**
 * The set of a PDF's compounds, where there is one: the set that says it is
 * filled from it (`WorkflowSet.compounds`) - else, of the sets that say
 * nothing of the kind, as a file saved before they did holds them, a
 * chemist's with a member whose record has a source in it. Its own, filled
 * from it alone, before one it is in with other PDFs.
 */
export function compoundSetOf(doc: Pick<WorkspaceDocument, "sets">, sha256: string): number | null {
  const sets = (doc.sets ?? []).filter((b) => !b.made);
  const set =
    sets.find((b) => b.compounds?.pdfs.length === 1 && b.compounds.pdfs[0] === sha256) ??
    sets.find((b) => b.compounds?.pdfs.includes(sha256)) ??
    sets.find((b) => !b.compounds && (b.members ?? []).some((m) => "structure" in m && m.record?.sources?.some((s) => ofPdf(s, sha256))));
  return set?.id ?? null;
}

/** The set of several PDFs' compounds, where there is one: filled from them and no other, else from them and more, else the one of the first of them that has one. */
export function compoundSetOfAll(doc: Pick<WorkspaceDocument, "sets">, pdfs: readonly string[]): number | null {
  if (pdfs.length === 1) return compoundSetOf(doc, pdfs[0]);
  const holding = (doc.sets ?? []).filter((b) => !b.made && pdfs.every((p) => b.compounds?.pdfs.includes(p)));
  const all = holding.find((b) => b.compounds!.pdfs.length === pdfs.length) ?? holding[0];
  if (all) return all.id;
  for (const p of pdfs) {
    const id = compoundSetOf(doc, p);
    if (id != null) return id;
  }
  return null;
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

/**
 * A member's sources with what a row says of the same places now: each it
 * has, as the row has it (a mark of doubt come since, or gone), and each
 * the row has that it has not, after them - none dropped, a place the row
 * no longer has kept as it was. What the chemist said of a number stands
 * (workflow/rowsAsked): another structure's, or this one's.
 */
function sourcesNow(had: readonly CompoundSource[], rows: readonly CompoundRow[]): CompoundSource[] {
  const now = new Map<string, CompoundSource>();
  for (const r of rows) for (const s of r.sources) if (!now.has(placeKey(s))) now.set(placeKey(s), s);
  const out = had.map((s) => {
    const says = s.was ? undefined : now.get(placeKey(s));
    return says ? { ...says, ...(s.checked ? { checked: s.checked } : {}) } : s;
  });
  const there = new Set(out.map(placeKey));
  for (const s of now.values()) if (!there.has(placeKey(s))) out.push(s);
  return out;
}

/** Why a row is to check whose places another row of the set has too: two rows put before a PDF read since showed them to be one compound. */
export const ON_ANOTHER_ROW = "another row of this set has the same places";

/** `atoms` with the marks of groups filled in as the row of each says them now (`rowOf`): gone where a PDF read since draws the compound whole, else naming the PDF they are from. As they were where none changes. */
function filledNow(atoms: Model["atoms"], rowOf: ReadonlyMap<number, CompoundRow>): Model["atoms"] {
  let changed = false;
  const next = atoms.map((a) => {
    const row = a.unsure?.said.some(isFilled) ? rowOf.get(a.id) : undefined;
    if (!row || generic(row.model)) return a;
    const now = row.model.atoms.flatMap((x) => x.unsure?.said.filter(isFilled) ?? []);
    const said = now.length ? a.unsure!.said.map((w) => now.find((n) => sameFilled(n, w)) ?? w) : a.unsure!.said.filter((w) => !isFilled(w));
    if (said.length === a.unsure!.said.length && said.every((w, i) => w === a.unsure!.said[i])) return a;
    changed = true;
    const { unsure, ...rest } = a;
    return said.length ? { ...rest, unsure: { ...unsure!, said } } : rest;
  });
  return changed ? next : atoms;
}

/**
 * `doc` with set `id` holding `rows` (./compoundSet `compoundRows`) as
 * they stand now:
 * - a row one of its members already is - they share a place - gives that
 *   member its sources as the row has them (`sourcesNow`): its drawing,
 *   edited or not, is the chemist's - but a group filled in is said as the
 *   row says it now, and no longer once a PDF draws the compound whole;
 * - a member that is several rows now - a drawing with no number, on one
 *   number's row till a PDF read since gave the structure another - keeps
 *   the numbered one, the others put as rows of their own; and two members
 *   that are one row now both stay, each to check (`ON_ANOTHER_ROW`);
 * - a place where a PDF only names a number, which no row has now that
 *   every page has been gone through (`gone`: those PDFs), goes from its
 *   member: another PDF sets that number under another structure;
 * - a row put before (the set's `compounds.put`) and since taken out by the
 *   chemist is not put again - but where it is asked for by its number
 *   (`again`: a conversation's);
 * - each other row is put, its drawing as it was read, a member with its
 *   sources, and its record's lasting id (workflow/entries `memberRecord`);
 * - the rows lie in the PDF's order, by page and then as on the page
 *   (./compoundSet `inPdfOrder`), whatever order its pages were read in, no
 *   wider than a result set's (`laidOut`) - all of them, while those held lie
 *   as a fill laid them (`laidByFill`); else, and for a conversation's
 *   (`again`), those stay where they are, and the new ones go below, in that
 *   order.
 * The set then keeps the places of every row given, and their PDFs, as put -
 * and its frame is fitted to what it holds. As it was where there is no such
 * set, or nothing changes. Of each state a workspace's history holds alike,
 * by what that state's own set was given.
 */
export function compoundsFilled(doc: WorkspaceDocument, id: number, rows: readonly CompoundRow[], how: { again?: boolean; gone?: ReadonlySet<string> } = {}): WorkspaceDocument {
  const set = findSet(doc, id);
  if (!set) return doc;
  const members = set.members ?? [];
  const compounds = keptWith(set.compounds, rows);
  // (which rows each member is: by any place they share)
  const rowOfPlace = new Map<string, CompoundRow>();
  for (const r of rows) for (const s of r.sources) if (!rowOfPlace.has(placeKey(s))) rowOfPlace.set(placeKey(s), r);
  // (a place where a number is only named, and which no row has any more: another PDF's structure has the number too)
  const gone = (s: CompoundSource) => s.named != null && s.named === s.at && !rowOfPlace.has(placeKey(s)) && !!how.gone?.has(regionOf(s.at)?.pdf ?? "");
  const had = new Set<CompoundRow>();
  const apart = new Set<CompoundRow>();
  const rowsOf = members.map((m): CompoundRow[] => {
    if (!("structure" in m) || !m.record?.sources?.length) return [];
    const mine = [...new Set(m.record.sources.flatMap((s) => rowOfPlace.get(placeKey(s)) ?? []))];
    // (several rows now, every page gone through: the one with a number, of those no member before it is - the others put anew)
    const own = mine.length > 1 && how.gone ? (mine.find((r) => !had.has(r) && r.sources.some((s) => s.label)) ?? mine[0]) : null;
    if (own) for (const r of mine) if (r !== own) apart.add(r);
    for (const r of own ? [own] : mine) had.add(r);
    return own ? [own] : mine;
  });
  const times = new Map<CompoundRow, number>();
  for (const mine of rowsOf) for (const r of mine) times.set(r, (times.get(r) ?? 0) + 1);
  let changed = false;
  const kept: Member[] = members.map((m, k) => {
    const mine = rowsOf[k];
    if (!("structure" in m) || !mine.length) return m;
    const theirs = m.record!.sources!.filter((s) => !gone(s) && !apart.has(rowOfPlace.get(placeKey(s))!));
    const twice = mine.some((r) => times.get(r)! > 1);
    const sources = sourcesNow(theirs, mine).map((s) => (twice ? { ...s, unsure: s.unsure ? `${s.unsure}; ${ON_ANOTHER_ROW}` : ON_ANOTHER_ROW } : s));
    if (sameSources(sources, m.record!.sources)) return m;
    changed = true;
    return { ...m, record: { ...m.record, sources } };
  });
  const before = how.again ? () => false : putBefore(set.compounds?.put ?? []);
  const pdfs = compounds?.pdfs ?? [];
  const unsorted = rows.filter((r) => !had.has(r) && (apart.has(r) || !r.sources.some(before)));
  const fresh = inPdfOrder(unsorted.map((r) => r.sources), pdfs).map((k) => unsorted[k]);
  const takenOut = rows.some((r) => !had.has(r) && !fresh.includes(r));
  const rowOfAtom = new Map(members.flatMap((m, k) => ("structure" in m && rowsOf[k].length === 1 ? m.structure.map((a) => [a, rowsOf[k][0]] as const) : [])));
  const atoms = filledNow(doc.model.atoms, rowOfAtom);
  const marked = atoms === doc.model.atoms ? doc : { ...doc, model: { ...doc.model, atoms } };
  if (!changed && !fresh.length) return compounds === set.compounds ? marked : withKept(marked, id, compounds!);
  let next: WorkspaceDocument = { ...marked, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, members: changed ? kept : members, compounds } : b)) };
  // (a conversation's rows move none the set holds: below them)
  const lain = members.length && !takenOut && !how.again ? laidByFill(marked, set) : null;
  const anew = lain && laidInOrder(marked, set, lain, [...kept.map(sourcesOf), ...fresh.map((r) => r.sources)], fresh.map((r) => boxOf(r.model)), pdfs);
  // (what the frame is fitted against: the page with the rows held where they go, none of them being dragged)
  let from: WorkspaceDocument = doc;
  if (anew) {
    const stand = (d: WorkspaceDocument): WorkspaceDocument => (anew.moved.size ? { ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (anew.moved.has(a.id) ? { ...a, x: a.x + anew.moved.get(a.id)!.x, y: a.y + anew.moved.get(a.id)!.y } : a)) } } : d);
    from = stand(doc);
    const added = withRows(stand(next), id, fresh, anew.at);
    const all = [...kept, ...added.put];
    next = { ...added.doc, sets: (added.doc.sets ?? []).map((b) => (b.id === id ? { ...b, members: anew.order.map((k) => all[k]) } : b)) };
  } else if (fresh.length) {
    // (below what it holds now - its frame's top where it holds nothing - in rows no wider than a result set's, or the set is;
    //  a note's mark at a row's top right stands in the gap beside it, clear of the row beside and of the one above)
    const boxes = fresh.map((r) => boxOf(r.model));
    const rooms = boxes.map((b) => ({ ...b, chip: 0 }));
    const lay = laidOut(rooms, LEAST_W, Math.max(ROW_MOST, set.x1 - set.x0 - 2 * SET_PAD, ...rooms.map((r) => r.x1 - r.x0)));
    const held = setMembers(next, { ...set, members: kept }).structures.flat();
    const lowest = held.length ? boxOf(partOf(next.model, new Set(held))).y0 : null;
    // (laid out from its frame's top, under its name: so its first row's top a row's gap under the lowest it holds)
    const top = lowest != null && Number.isFinite(lowest) ? lowest - BETWEEN + SET_TOP : set.y1;
    const added = withRows(next, id, fresh, lay.at.map((p) => ({ x: set.x0 + p.x, y: top + p.y })));
    next = { ...added.doc, sets: (added.doc.sets ?? []).map((b) => (b.id === id ? { ...b, members: [...kept, ...added.put] } : b)) };
  }
  return framesFitted(next, from, undefined);
}

/** `doc` with rows' drawings put at `at`, each its own, and the member of set `id` each is - with its record's lasting id at once, the one the next edit would give it: they come in with no edit of their own. */
function withRows(doc: WorkspaceDocument, id: number, rows: readonly CompoundRow[], at: readonly { x: number; y: number }[]): { doc: WorkspaceDocument; put: Member[] } {
  if (!rows.length) return { doc, put: [] };
  const there = new Set(doc.model.atoms.map((a) => a.id));
  const next = appendModel(doc, numberedApart(rows.map((r, i) => movedBy(r.model, at[i].x, at[i].y))));
  // (each row's atoms, as many as its drawing brought, in order)
  const added = next.model.atoms.filter((a) => !there.has(a.id)).map((a) => a.id);
  let from = 0;
  const put = rows.map((r) => {
    const ids = added.slice(from, (from += r.model.atoms.length));
    return structureMember(ids, memberRecord({ sources: r.sources }, next.model, ids, id));
  });
  return { doc: next, put };
}

/** The sources a member's record holds: none of one a person put in the set. */
const sourcesOf = (m: Member): readonly CompoundSource[] => ("structure" in m && m.record?.sources) || [];

/** How far from where a fill laid it a row may lie and still lie there: what a saved file rounds off. */
const STANDS = NOMINAL_BOND_LENGTH / 100;

/** A set's rows as a fill laid them: each one's atoms and its box, the top left they are laid out from, and how wide its rows go. */
type Lain = { rows: { ids: number[]; box: Box }[]; at: { x: number; y: number }; most: number };

/**
 * A set's rows, where they lie as a fill laid them - all of them its PDFs', each where laying them out puts it (`laidOut`), wherever the
 * set has been moved to: nothing in it that a person put in, moved or drew to another size, and no gap where one was. Else none.
 */
function laidByFill(doc: WorkspaceDocument, set: WorkflowSet): Lain | null {
  const members = set.members ?? [];
  if (members.some((m) => !sourcesOf(m).length)) return null;
  const { structures } = setMembers(doc, set);
  if (structures.length !== members.length) return null;
  const byId = new Map(doc.model.atoms.map((a) => [a.id, a]));
  const rows = structures.map((ids) => ({ ids, box: structureBox(doc.model, byId, ids) }));
  const widest = Math.max(ROW_MOST, ...rows.map((r) => r.box.x1 - r.box.x0));
  // (as wide as its frame, where a person has sized that out)
  for (const most of set.sized ? [Math.max(widest, set.x1 - set.x0 - 2 * SET_PAD), widest] : [widest]) {
    const { at } = laidOut(rows.map((r) => ({ ...r.box, chip: 0 })), LEAST_W, most);
    // (a box where it lies is moved by nothing but where the whole is laid out from)
    if (at.every((p) => Math.abs(p.x - at[0].x) <= STANDS && Math.abs(p.y - at[0].y) <= STANDS)) return { rows, at: { x: -at[0].x, y: -at[0].y }, most };
  }
  return null;
}

/**
 * Where the rows a set holds (`lain`) and the new ones (`fresh`, their boxes) lie, laid out together in the PDF's order, by the sources of
 * each, the held first (`sources`): the order, by their places in `sources`; how far each atom held moves; and where each new drawing
 * goes. None where a row held would move from under something else a person has on the page there - words beside it, an arrow.
 */
function laidInOrder(doc: WorkspaceDocument, set: WorkflowSet, lain: Lain, sources: readonly (readonly CompoundSource[])[], fresh: readonly Box[], pdfs: readonly string[]): { order: number[]; moved: ReadonlyMap<number, { x: number; y: number }>; at: { x: number; y: number }[] } | null {
  const held = lain.rows.length;
  const boxes = [...lain.rows.map((r) => r.box), ...fresh];
  const order = inPdfOrder(sources, pdfs);
  const lay = laidOut(order.map((k) => ({ ...boxes[k], chip: 0 })), LEAST_W, Math.max(lain.most, ...fresh.map((b) => b.x1 - b.x0)));
  const by: { x: number; y: number }[] = [];
  order.forEach((k, i) => (by[k] = { x: lain.at.x + lay.at[i].x, y: lain.at.y + lay.at[i].y }));
  const moved = new Map(lain.rows.flatMap((r, k) => (Math.abs(by[k].x) > STANDS || Math.abs(by[k].y) > STANDS ? r.ids.map((a) => [a, by[k]] as const) : [])));
  if (moved.size) {
    const own = new Set(lain.rows.flatMap((r) => r.ids));
    if (thingBoxes(doc, (kind, id) => kind !== "pdf" && !(kind === "structure" && own.has(id))).some((t) => overlap(t.box, set))) return null;
  }
  return { order, moved, at: by.slice(held) };
}

/** Of a drawing, what is on some of its atoms: them, the bonds among them, the arrows on them and the fills of their rings - on the ids they have. */
export function drawingOf(drawing: Drawing, atoms: Set<number>): Drawing {
  const { relations, ringFills, ...model } = drawing;
  return { ...partOf(model, atoms), relations: relationsWithin(relations, model, atoms), ringFills: fillsAmong(ringFills, atoms) };
}
type Drawing = Model & { relations?: readonly Relation[]; ringFills?: RingFills };

/**
 * `doc` with structures of a drawing (`from`, each by its atoms' ids, with
 * its record) copied as a set of their own, in their order: each as it is
 * drawn, laid out as a run lays its results, a member with its record as
 * `recordOn` gives it, told the page's drawing and its atoms there. Named
 * `name`, its top left where `placed` says, told how large it is; `also`,
 * what else the set says of itself.
 */
export function drawnAsSet(
  doc: WorkspaceDocument,
  from: Drawing,
  chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[],
  name: string,
  placed: (width: number, height: number) => { x: number; y: number },
  recordOn: (record: DrawnRecord, model: Model, ids: readonly number[], k: number) => DrawnRecord,
  also: Partial<WorkflowSet> = {},
): WorkspaceDocument {
  if (!chosen.length) return doc;
  const parts = chosen.map((c) => partOf(from, new Set(c.ids)));
  const rooms = parts.map((m) => ({ ...boxOf(m), ...noteRoom(m.atoms), chip: 0 }));
  const lay = laidOut(rooms);
  // (its right side further out where a row's mark would come too near it, as the frame is fitted from then on: workflow/fitFrames `frameAround`)
  const width = Math.max(lay.width, ...rooms.map((r, k) => lay.at[k].x + r.x1 + SET_PAD + (r.note ?? 0)));
  const at = placed(width, lay.height);
  // (each moved to its place, all still on the ids they have on the page, which are apart: so all that names an atom by its id finds it as
  //  they are numbered anew)
  const by = new Map(parts.flatMap((m, k) => m.atoms.map((a) => [a.id, lay.at[k]] as const)));
  const copied = drawingOf(from, new Set(by.keys()));
  const atoms = copied.atoms.map((a) => ({ ...a, x: a.x + at.x + by.get(a.id)!.x, y: a.y + at.y + by.get(a.id)!.y }));
  const id = doc.nextWorkflowId ?? 1;
  const framed = addSet(doc, { x0: at.x, x1: at.x + width, y0: at.y - lay.height, y1: at.y }, undefined, name);
  const next = appendModel(framed, { ...copied, atoms });
  // (the atoms it added, in the order they were given)
  const added = new Map(next.model.atoms.slice(framed.model.atoms.length).map((a, i) => [atoms[i].id, a.id]));
  const members = chosen.map(({ ids, record }, k) => {
    const there = ids.map((a) => added.get(a)!);
    return structureMember(there, record && recordOn(record, next.model, there, k));
  });
  return framesFitted({ ...next, sets: (next.sets ?? []).map((b) => (b.id === id ? { ...b, ...also, members } : b)) }, doc, undefined);
}

/**
 * The rows chosen in the table of a PDF's compounds, put on the page as a
 * set of their own (`drawnAsSet`): each with its record - its sources, so
 * its numbers, its pages and why it is to check - but not its lasting id, a
 * copy being another structure. The set is filled from no PDF
 * (`compounds.pdfs`): it is never taken for the PDF's own.
 */
export const chosenAsSet = (doc: WorkspaceDocument, from: Drawing, chosen: readonly { ids: readonly number[]; record?: DrawnRecord }[], name: string, placed: (width: number, height: number) => { x: number; y: number }): WorkspaceDocument =>
  drawnAsSet(doc, from, chosen, name, placed, ({ id: _id, ...kept }) => kept, { compounds: { pdfs: [], put: [] } });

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
