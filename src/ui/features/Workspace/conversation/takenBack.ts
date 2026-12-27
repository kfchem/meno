/**
 * A conversation's change set taken back though the page has changed since (docs/CONVERSATIONS.md, *Discard*): as an edit of its own,
 * which puts what the set made or changed back as it was before it, and leaves all else as it now is - what another conversation did, or
 * the person elsewhere on the page. Only where the conversation's own frame is as the set left it: where anything the set made or
 * changed is otherwise now, or anything in its frame, or where something made since hangs on what it made - a bond, a wire, words tied
 * to it - nothing is taken back, never a page half put back.
 */
import type { DocumentStore } from "../../../../lib/doc";
import { relationAtoms } from "../../../../lib/chem/relation";
import type { WorkspaceDocument } from "../document";
import type { Molecule3D, Thing } from "../store/types";
import { refPageOf } from "../utils/relations";
import { inScope, type Scope } from "./scope";

/** Whether two states of one thing are the same: the same object, or one made anew the same in every field. */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What of a document is no part of the page as a change set changes it: the conversations, what is the view's or not saved. The counters of names (`next...`) neither: a name is never given twice. */
const NOT_THE_PAGE = new Set(["conversations", "expanded", "pageId", "slidesCut"]);
const partsOf = (...docs: WorkspaceDocument[]) => [...new Set(docs.flatMap((d) => Object.keys(d)))].filter((k) => !NOT_THE_PAGE.has(k) && !/^next[A-Z]/.test(k));

type Named = { id: number };
const isNamed = (v: unknown): v is readonly Named[] => Array.isArray(v) && v.every((x) => typeof (x as Named | null)?.id === "number");
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** What does not go back: the set's own is no longer as it left it. */
const NOT = Symbol("not as it was left");

/** `now` with what went from `was` to `after` put back as `was` had it, and nothing else touched: things by their names, records by their keys, any other whole. */
function putBack(was: unknown, after: unknown, now: unknown): unknown {
  if (same(was, after)) return now;
  const lists = [was, after, now].map((v) => v ?? []);
  if (lists.every(isNamed)) {
    const out = thingsBack(...(lists as [readonly Named[], readonly Named[], readonly Named[]]));
    // (no list where there was none, and nothing has come since)
    return was === undefined && out !== NOT && !out.length ? undefined : out;
  }
  if (isRecord(was) && isRecord(after) && isRecord(now)) {
    const out = { ...now };
    for (const k of new Set([...Object.keys(was), ...Object.keys(after)])) {
      const back = putBack(was[k], after[k], now[k]);
      if (back === NOT) return NOT;
      if (back === undefined) delete out[k];
      else out[k] = back;
    }
    return out;
  }
  return same(now, after) ? was : NOT;
}

/** Whether anything that went from `was` to `after` is in `now` as `after` had it: things by their names, records by their keys, any other whole. */
function anyAsLeft(was: unknown, after: unknown, now: unknown): boolean {
  if (same(was, after)) return false;
  const lists = [was, after, now].map((v) => v ?? []);
  if (lists.every(isNamed)) {
    const [w, a, n] = lists.map((l) => new Map((l as readonly Named[]).map((x) => [x.id, x])));
    return [...new Set([...w.keys(), ...a.keys()])].some((id) => !same(w.get(id), a.get(id)) && same(n.get(id), a.get(id)));
  }
  if (isRecord(was) && isRecord(after) && isRecord(now)) return [...new Set([...Object.keys(was), ...Object.keys(after)])].some((k) => anyAsLeft(was[k], after[k], now[k]));
  return same(now, after);
}

/** Whether anything a set changed, the page going from `was` to `after` with it, is on the page `now` as it left it. */
export const asLeft = (was: WorkspaceDocument, after: WorkspaceDocument, now: WorkspaceDocument): boolean =>
  partsOf(was, after).some((k) => anyAsLeft(was[k as keyof WorkspaceDocument], after[k as keyof WorkspaceDocument], now[k as keyof WorkspaceDocument]));

function thingsBack(was: readonly Named[], after: readonly Named[], now: readonly Named[]): readonly Named[] | typeof NOT {
  const [w, a, n] = [was, after, now].map((l) => new Map(l.map((x) => [x.id, x])));
  const touched = new Set([...w.keys(), ...a.keys()].filter((id) => !same(w.get(id), a.get(id))));
  for (const id of touched) if (!same(n.get(id), a.get(id))) return NOT;
  // (their order, where the set changed that of those there before and after: put back only where it is as the set left it)
  const kept = (l: readonly Named[]) => l.filter((x) => w.has(x.id) && a.has(x.id)).map((x) => x.id);
  if (!same(kept(was), kept(after))) return same(now.map((x) => x.id), after.map((x) => x.id)) ? was.map((x) => (touched.has(x.id) ? x : n.get(x.id)!)) : NOT;
  const out = now.flatMap((x) => (!touched.has(x.id) ? [x] : w.has(x.id) ? [w.get(x.id)!] : []));
  // (one the set took away: back where it stood, after the one it stood after)
  was.forEach((x, i) => {
    if (a.has(x.id)) return;
    let at = 0;
    for (let k = i - 1; k >= 0 && !at; k--) at = out.findIndex((y) => y.id === was[k].id) + 1;
    out.splice(at, 0, x);
  });
  return out;
}

/** The names of what two lists hold otherwise, or one of them alone. */
function otherwise(a: readonly Named[] | undefined, b: readonly Named[] | undefined): number[] {
  if (a === b) return [];
  const [x, y] = [a, b].map((l) => new Map((l ?? []).map((t) => [t.id, t])));
  return [...new Set([...x.keys(), ...y.keys()])].filter((id) => !same(x.get(id), y.get(id)));
}

/** The box round lines of points, each x and y in turn. */
const boxOf = (lines: readonly (readonly number[])[]) => {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const l of lines) for (let i = 0; i + 1 < l.length; i += 2) Object.assign(b, { x0: Math.min(b.x0, l[i]), y0: Math.min(b.y0, l[i + 1]), x1: Math.max(b.x1, l[i]), y1: Math.max(b.y1, l[i + 1]) });
  return b;
};

/** Whether anything in the reach of `scope` is otherwise in `now` than in `after`, or came there or went from there: of the whole page, anything at all. */
function changedIn(after: WorkspaceDocument, now: WorkspaceDocument, scope: Scope): boolean {
  if ("page" in scope) return partsOf(after, now).some((k) => !same(after[k as keyof WorkspaceDocument], now[k as keyof WorkspaceDocument]));
  const seen = [after, now].map((d) => inScope(d, scope));
  const atoms = new Set(seen.flatMap((s) => [...s.structureAtoms.values()].flat()));
  const there = (kind: "arrow" | "plus" | "caption" | "molecule" | "picture" | "text" | "pdf" | "set" | "step" | "orbitals") => new Set(seen.flatMap((s) => s[kind]));
  const any = (ids: number[], held: ReadonlySet<number>) => ids.some((id) => held.has(id));
  if (any(otherwise(after.model.atoms, now.model.atoms), atoms)) return true;
  const bonds = new Set(otherwise(after.model.bonds, now.model.bonds));
  if (bonds.size && [after, now].some((d) => d.model.bonds.some((b) => bonds.has(b.id) && (atoms.has(b.a) || atoms.has(b.b))))) return true;
  const [arrows, sets, steps] = [there("arrow"), there("set"), there("step")];
  if (any(otherwise(after.arrows, now.arrows), arrows) || any(otherwise(after.pluses, now.pluses), there("plus"))) return true;
  if (any(otherwise(after.sets, now.sets), sets) || any(otherwise(after.steps, now.steps), steps)) return true;
  if (any(otherwise(after.molecules3d, now.molecules3d), there("molecule")) || any(otherwise(after.pictures, now.pictures), there("picture"))) return true;
  if (any(otherwise(after.texts, now.texts), there("text")) || any(otherwise(after.pdfs, now.pdfs), there("pdf"))) return true;
  const words = new Set(otherwise(after.captions, now.captions));
  const free = there("caption");
  if (words.size && [after, now].some((d) => (d.captions ?? []).some((c) => words.has(c.id) && (free.has(c.id) || (c.arrow != null && arrows.has(c.arrow)))))) return true;
  const wires = new Set(otherwise(after.wires, now.wires));
  if (wires.size && [after, now].some((d) => (d.wires ?? []).some((x) => wires.has(x.id) && (sets.has(x.from.set) || steps.has(x.to.step))))) return true;
  const relations = new Set(otherwise(after.relations, now.relations));
  const orbitals = there("orbitals");
  if (relations.size && [after, now].some((d) => (d.relations ?? []).some((r) => relations.has(r.id) && (orbitals.has(r.id) || (relationAtoms(r, refPageOf(d.model)) ?? []).some((x) => atoms.has(x)))))) return true;
  // (a ring's fill or circle, by its ring's key: its atoms' names)
  for (const k of ["aromaticRings", "ringFills"] as const) {
    const [a, b] = [after[k] ?? {}, now[k] ?? {}] as Record<string, unknown>[];
    if (a !== b && [...new Set([...Object.keys(a), ...Object.keys(b)])].some((key) => !same(a[key], b[key]) && key.split("-").some((id) => atoms.has(Number(id))))) return true;
  }
  // (what the person alone puts there: a shape, a cycle, handwriting - by whether it reaches into the frame)
  const f = { x0: Math.min(scope.frame.x0, scope.frame.x1), y0: Math.min(scope.frame.y0, scope.frame.y1), x1: Math.max(scope.frame.x0, scope.frame.x1), y1: Math.max(scope.frame.y0, scope.frame.y1) };
  const reaches = (b: { x0: number; y0: number; x1: number; y1: number }) => Math.min(b.x0, b.x1) <= f.x1 && Math.max(b.x0, b.x1) >= f.x0 && Math.min(b.y0, b.y1) <= f.y1 && Math.max(b.y0, b.y1) >= f.y0;
  const drawn = <T extends Named>(of: (d: WorkspaceDocument) => readonly T[] | undefined, box: (x: T) => { x0: number; y0: number; x1: number; y1: number }) => {
    const ids = new Set(otherwise(of(after), of(now)));
    return ids.size > 0 && [after, now].some((d) => (of(d) ?? []).some((x) => ids.has(x.id) && reaches(box(x))));
  };
  return drawn((d) => d.shapes, (s) => s) || drawn((d) => d.cycles, (c) => ({ x0: c.x - c.r, y0: c.y - c.r, x1: c.x + c.r, y1: c.y + c.r })) || drawn((d) => d.inks, (k) => boxOf(k.strokes.map((s) => s.points)));
}

/** Whether anything on `page` names what is not on it: a bond an atom, a wire a step, words an arrow or a structure, a slide's step a thing. */
function hangs(page: WorkspaceDocument, gone: WorkspaceDocument): boolean {
  // (what was on the page and is no longer: a name that was of nothing before is not this change's)
  const left = (a: readonly Named[] | undefined, b: readonly Named[] | undefined) => {
    const stays = new Set((b ?? []).map((x) => x.id));
    return new Set((a ?? []).filter((x) => !stays.has(x.id)).map((x) => x.id));
  };
  const atoms = left(gone.model.atoms, page.model.atoms);
  const arrows = left(gone.arrows, page.arrows);
  const molecules = left(gone.molecules3d, page.molecules3d);
  const steps = left(gone.steps, page.steps);
  const sets = left(gone.sets, page.sets);
  const cycles = left(gone.cycles, page.cycles);
  const things: Record<string, ReadonlySet<number>> = {
    arrow: arrows,
    plus: left(gone.pluses, page.pluses),
    caption: left(gone.captions, page.captions),
    molecule: molecules,
    picture: left(gone.pictures, page.pictures),
    text: left(gone.texts, page.texts),
    pdf: left(gone.pdfs, page.pdfs),
    relation: left(gone.relations, page.relations),
    ink: left(gone.inks, page.inks),
    cycle: cycles,
    shape: left(gone.shapes, page.shapes),
  };
  const isGone = (t: Thing) => ("structure" in t ? atoms.has(t.structure) : (things[t.thing]?.has(t.id) ?? false));
  if (page.model.bonds.some((b) => atoms.has(b.a) || atoms.has(b.b))) return true;
  if ((page.captions ?? []).some((c) => (c.arrow != null && arrows.has(c.arrow)) || (c.of && ("atom" in c.of ? atoms.has(c.of.atom) : molecules.has(c.of.molecule))) || (c.branch && cycles.has(c.branch.cycle)))) return true;
  if ((page.wires ?? []).some((w) => sets.has(w.from.set) || steps.has(w.to.step))) return true;
  if ((page.sets ?? []).some((s) => s.made && steps.has(s.made.step))) return true;
  if ((page.texts ?? []).some((t) => t.of && ("step" in t.of ? steps.has(t.of.step) : molecules.has(t.of.molecule)))) return true;
  if ((page.molecules3d ?? []).some((m: Molecule3D) => (m.drawnFrom ?? []).some((a) => a != null && atoms.has(a)))) return true;
  if ((page.shapes ?? []).some((s) => (s.around ?? []).some((a) => atoms.has(a)))) return true;
  if (page.relations?.length && atoms.size) {
    const at = refPageOf(gone.model);
    if (page.relations.some((r) => (relationAtoms(r, at) ?? []).some((a) => atoms.has(a)))) return true;
  }
  return (page.slides ?? []).some((s) => (s.steps ?? []).some((x) => [...x.things, ...(x.into ? [x.into] : [])].some(isGone)));
}

/** The page before a set's first change and as its last left it. */
export type SetPages = { was: WorkspaceDocument; now: WorkspaceDocument };

/**
 * The page as it now is with a change set taken out of it - `pages`, the page before the set and as it left it - or null, where it is
 * not to be: `scopes`, what its conversation reaches, as the set left it and now, holds something otherwise than it was left; what the
 * set made or changed is itself otherwise; or what others did since hangs on it, by a name, or by what the page keeps together (tried
 * on a copy, where the page's own rules would then move or change something else).
 */
export function takenBack(doc: DocumentStore<WorkspaceDocument>, pages: SetPages, scopes: readonly Scope[]): WorkspaceDocument | null {
  const now = doc.getState();
  const { was, now: after } = pages;
  if (scopes.some((s) => changedIn(after, now, s))) return null;
  const out = { ...now } as unknown as Record<string, unknown>;
  for (const k of partsOf(was, after)) {
    const key = k as keyof WorkspaceDocument;
    const back = putBack(was[key], after[key], now[key]);
    if (back === NOT) return null;
    if (back === undefined) delete out[k];
    else out[k] = back;
  }
  const page = out as unknown as WorkspaceDocument;
  if (hangs(page, now)) return null;
  const tried = doc.fork();
  tried.edit("discard changes", () => page);
  const settled = tried.getState();
  // (which of two lies over the other is no more than a number to what is put back, and a set's frame fitted again to the members it had: no reason)
  const plain = (v: unknown) => JSON.stringify(v, (k, x: unknown) => (k === "level" ? undefined : x));
  const part = (d: WorkspaceDocument, k: string): unknown => (k === "sets" ? d.sets?.map(({ x0: _x0, y0: _y0, x1: _x1, y1: _y1, ...set }) => set) : d[k as keyof WorkspaceDocument]);
  return partsOf(page, settled).every((k) => page[k as keyof WorkspaceDocument] === settled[k as keyof WorkspaceDocument] || plain(part(page, k)) === plain(part(settled, k))) ? page : null;
}
