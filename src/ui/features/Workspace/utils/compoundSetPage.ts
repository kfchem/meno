/**
 * A PDF's compounds as a set on the page (docs/PDF.md, *A PDF's compounds
 * as a set*): a chemist's set beside the PDF, filled with its rows
 * (./compoundSet) as its pages are read - each row a structure drawn as it
 * was read, its record holding its sources. A row put once is never put
 * again: one the chemist took out stays out, and one they edited keeps its
 * sources and only gains more (`compoundsFilled`).
 */
import { readRef } from "../../../../lib/chem/reference";
import { appendModel, type WorkspaceDocument } from "../document";
import type { CompoundSource, Member, Model } from "../store/types";
import { boxOf } from "../chem/make3d";
import { partOf } from "../chem/cleanUp";
import { memberRecord, setMembers, structureMember } from "../workflow/entries";
import { framesFitted } from "../workflow/fitFrames";
import { findSet } from "../workflow/flow";
import { BETWEEN, CARD_H, CARD_W, SET_PAD, SET_TOP } from "../workflow/look";
import { addSet } from "../workflow/model";
import { laidOut, LEAST_W, numberedApart, ROW_MOST } from "../workflow/run";
import { sameSources, type CompoundRow } from "./compoundSet";

/** What the set of a PDF's compounds is named: by its PDF. */
export const compoundsName = (pdfName: string): string => `Compounds of ${pdfName}`;

/** How large the set is made, empty, before any row is in it: a card's width, half its height - as an exit's set waits. */
export const COMPOUND_SET_SIZE = { w: CARD_W, h: CARD_H / 2 } as const;

/** `doc` with an empty set of a PDF's compounds, its top left at `at`, named `name`: a chemist's set, holding nothing yet. */
export function compoundSetAdded(doc: WorkspaceDocument, at: { x: number; y: number }, name: string): WorkspaceDocument {
  const { w, h } = COMPOUND_SET_SIZE;
  return addSet(doc, { x0: at.x, x1: at.x + w, y0: at.y - h, y1: at.y }, undefined, name);
}

/** A source as one row's place: the region it is drawn in, its number, and the member of its family it is - two alike are one place. */
const placeKey = (s: CompoundSource) => `${s.at}|${s.label ?? ""}|${s.named ?? ""}`;

/** Whether a source is of a PDF: its region names it. */
const ofPdf = (s: CompoundSource, sha256: string) => {
  const r = readRef(s.at);
  return "ref" in r && "pdf" in r.ref && r.ref.pdf === sha256;
};

/** The set that holds a PDF's compounds, where one does: a chemist's set with a member whose record has a source in it - none where none has. */
export function compoundSetOf(doc: Pick<WorkspaceDocument, "sets">, sha256: string): number | null {
  const set = (doc.sets ?? []).find((b) => !b.made && (b.members ?? []).some((m) => "structure" in m && m.record?.sources?.some((s) => ofPdf(s, sha256))));
  return set?.id ?? null;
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
 * - a row put before (`placed`, by its key) and since taken out by the
 *   chemist is not put again;
 * - each other row is put, its drawing as it was read, below what the set
 *   holds - in rows no wider than a result set's (`laidOut`) - a member with
 *   its sources, and its record's lasting id (workflow/entries `memberRecord`).
 * The set's frame is then fitted to what it holds. As it was where there is
 * no such set, or nothing changes. Of each state a workspace's history
 * holds alike: the caller keeps every row's key in `placed` once all are.
 */
export function compoundsFilled(doc: WorkspaceDocument, id: number, rows: readonly CompoundRow[], placed: ReadonlySet<string>): WorkspaceDocument {
  const set = findSet(doc, id);
  if (!set) return doc;
  const members = set.members ?? [];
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
  const fresh = rows.filter((r) => !had.has(r) && !placed.has(r.key));
  if (!changed && !fresh.length) return doc;
  let next: WorkspaceDocument = { ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, members: kept } : b)) };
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
