/**
 * A conversation's `rewrite` (docs/CONVERSATIONS.md, *To rewrite a structure*): one structure in its frame made as it should be, in one
 * step - a group swapped, a ring added, a centre inverted - from its mapped SMILES as `read` gives it (conversation/mapped), edited.
 *
 * First a plan: the structure drafted as the form says, every atom mapped kept by its name and in its place, and read back - on the page
 * as it is, nothing changed (conversation/rewriteDraft), off the drawing's thread where there are workers (conversation/rewriteWorker).
 * Then one page edit (store `rewriteStructure`, document `structureRewritten`), inside the turn's change set: what the page's rules
 * take with it - an arrow between atoms whose end went - goes as it goes for the person, and the answer says it.
 */
import { readRef, refText } from "../../../../lib/chem/reference";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { StructureEdit, WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { readsOtherwise, type Changed, type Lit, type PageCalls, type Planned } from "./change";
import { no, readsOf, roomOf, roomSaid, wentWith } from "./deleteMoveTurn";
import { rewritten, type DraftAsked, type Drafted } from "./rewriteDraft";
import { inScope, structureHolding, type Scope } from "./scope";
import { NO_SUCH, structureRead } from "./tools";
import { triedNow } from "../../../tried";

/** A call that works: what a refusal ends with. */
export const REWRITE_EXAMPLE = '{"command": "rewrite", "id": "structure:1", "smiles": "[CH3:1][CH2:2][O:3]C(C)=O"}';

/** What `rewrite` will do, planned: the structure by its name and its atoms before; the page edit; what it lights; what it adds, takes away and marks anew. */
export type RewritePlan = { name: string; atoms: number[]; edit: StructureEdit; lit: Lit; added: number[]; removed: number[]; marked: number[] };

type Refused = { ok: false; why: string };

/**
 * What a rewrite is drafted from, or why it is not: the structure in scope `args` names, by itself or any of its atoms; and the page's
 * drawing as the draft needs it - the structure, every atom in scope, and every other atom near enough to be in its new atoms' way.
 */
function asked(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): { ok: true; name: string; atoms: number[]; asked: DraftAsked } | Refused {
  const name = args.id as string;
  const read = readRef(name);
  if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, REWRITE_EXAMPLE) as Refused;
  const r = read.ref;
  const s = inScope(page, scope);
  const at = "structure" in r ? r.structure : "atom" in r && !r.h ? r.atom : null;
  if (at == null) return no("Only a structure is rewritten", `${name} is not one`, REWRITE_EXAMPLE) as Refused;
  const id = structureHolding(s, at);
  if (id === undefined || ("structure" in r && id !== r.structure)) return { ok: false, why: NO_SUCH };
  const atoms = s.structureAtoms.get(id)!;
  const structure = refText({ structure: id });
  const inFrame = [...s.structureAtoms.values()].flat();
  const room = roomOf(scope);
  return { ok: true, name: structure, atoms, asked: { model: around(page.model, atoms, inFrame), nextId: page.nextId, ids: atoms, name: structure, text: args.smiles as string, where: { room, roomSaid: room ? roomSaid(room) : "", inFrame } } };
}

/**
 * Of `model`, what a draft of the structure `ids` reads: its atoms and their bonds, the atoms `inFrame`, and every other atom within six
 * of its longest bonds of it - more than the draft looks round it for (rewriteDraft: six of its usual bonds).
 */
function around(model: Model, ids: readonly number[], inFrame: readonly number[]): Model {
  const mine = new Set(ids);
  const seen = new Set(inFrame);
  const part = model.atoms.filter((a) => mine.has(a.id));
  const bonds = model.bonds.filter((b) => mine.has(b.a) || mine.has(b.b));
  const at = new Map(model.atoms.map((a) => [a.id, a]));
  const longest = Math.max(NOMINAL_BOND_LENGTH, ...bonds.map((b) => (at.has(b.a) && at.has(b.b) ? Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y) : 0)));
  const reach = 6 * longest + 1;
  const xs = part.map((a) => a.x);
  const ys = part.map((a) => a.y);
  const [x0, x1, y0, y1] = [Math.min(...xs) - reach, Math.max(...xs) + reach, Math.min(...ys) - reach, Math.max(...ys) + reach];
  return { atoms: model.atoms.filter((a) => mine.has(a.id) || seen.has(a.id) || (a.x >= x0 && a.x <= x1 && a.y >= y0 && a.y <= y1)), bonds };
}

/** A draft as the table plans it: refused in the person's words, then the model's - or the plan. */
function plannedFrom(name: string, atoms: number[], d: Drafted): Planned<RewritePlan> {
  if (!d.ok) return d.notThere ? no(NO_SUCH, d.more, REWRITE_EXAMPLE) : no(d.said, d.more, d.example ?? REWRITE_EXAMPLE);
  const { ok: _ok, ...made } = d;
  return { ok: true, plan: { name, atoms, ...made } };
}

/**
 * `rewrite` planned, here and now: one structure in scope, named by itself or any of its atoms, and the form it should have - its mapped
 * SMILES as read gives it, edited. Refused, saying why, where the form does not come out as written in place, a map names an atom of
 * another structure or none, or it would reach outside the frame or under its card. Nothing is changed.
 */
export function planRewrite(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<RewritePlan> {
  const a = asked(page, scope, args);
  if (!a.ok) return a;
  const { model, nextId, ids, name, text, where } = a.asked;
  return plannedFrom(a.name, a.atoms, rewritten(model, nextId, ids, name, text, where));
}

type Answer = { id: number; ok: true; drafted: Drafted } | { id: number; ok: false; error: string };

let worker: Worker | null = null;
let draftsAsked = 0;
const waiting = new Map<number, { done: (d: Drafted) => void; fail: (e: Error) => void }>();

function started(): Worker {
  if (worker) return worker;
  const w = new Worker(new URL("./rewriteWorker.ts", import.meta.url), { type: "module" });
  w.onmessage = (e: MessageEvent<Answer>) => {
    const a = e.data;
    const one = waiting.get(a.id);
    if (!one) return;
    waiting.delete(a.id);
    if (a.ok) one.done(a.drafted);
    else one.fail(new Error(a.error));
  };
  w.onerror = (e) => {
    // (a worker that fails to run fails all it was asked: drafted here instead)
    for (const one of waiting.values()) one.fail(new Error(e.message || "the rewrite's worker stopped"));
    waiting.clear();
    worker = null;
  };
  worker = w;
  return w;
}

/** A draft made in the worker - here, where there are no workers (tests), or where the worker fails. */
function draftedOffThread(d: DraftAsked): Promise<Drafted> {
  const here = () => rewritten(d.model, d.nextId, d.ids, d.name, d.text, d.where);
  if (typeof Worker === "undefined") return Promise.resolve().then(here);
  return new Promise<Drafted>((done, fail) => {
    const id = ++draftsAsked;
    waiting.set(id, { done, fail });
    started().postMessage({ id, asked: d });
  }).catch(here);
}

/** `rewrite` planned as `planRewrite` plans it, its draft made off the drawing's thread: the turn waits on it, and the page is not held. */
export async function planRewriteOffThread(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Promise<Planned<RewritePlan>> {
  const a = asked(page, scope, args);
  if (!a.ok) return a;
  return plannedFrom(a.name, a.atoms, await draftedOffThread(a.asked));
}

/**
 * `rewrite` made: the structure made as planned, in one page edit (store `rewriteStructure`) - in the change set. What changed is lit.
 * Its answer: the structure by its name now - and what it was named, where that differs; each piece, where it is now in several - with
 * its SMILES and its mapped SMILES, ready for the next rewrite; the atoms added, those deleted, the centres whose marks were drawn anew
 * (`marked`); what went with it by the page's rules (`removed`: an arrow between atoms whose end went), words now on another atom
 * (`retied`); and what reads otherwise.
 */
export function makeRewrite(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: RewritePlan): Changed {
  const before = d();
  const s0 = inScope(before, scope);
  const readBefore = readsOf(before, s0, p.atoms);
  if (!calls.rewriteStructure(p.edit)) return { ok: false, why: "It could not be rewritten" };
  const after = d();
  const s1 = inScope(after, scope);
  const { removed, retied, relationsGone } = wentWith(before, after, s0, s1);
  const atomsNow = new Set(after.model.atoms.map((a) => a.id));
  const bondsNow = new Set(after.model.bonds.map((b) => b.id));
  const standing = p.edit.atoms.map((a) => a.id).filter((a) => atomsNow.has(a));
  // (each structure it is now, by its name - a piece of it outside the frame named by nothing)
  const now = (triedNow() ? [] : [...new Set(standing.flatMap((a) => (structureHolding(s1, a) !== undefined ? [structureHolding(s1, a)!] : [])))]).map((id) => {
    const r = structureRead(after, id, s1.structureAtoms.get(id)!);
    return { id: r.ref, smiles: r.smiles, mappedSmiles: r.mappedSmiles };
  });
  const atom = (id: number) => refText({ atom: id });
  const ends = new Set(relationsGone.flatMap((r) => r.ends.map(refText)));
  const gone = (ref: string) => {
    const read = readRef(ref);
    if (!("ref" in read)) return false;
    const r = read.ref;
    return ("atom" in r && (!atomsNow.has(r.atom) || ends.has(ref))) || ("bond" in r && !bondsNow.has(r.bond));
  };
  const reads = readsOtherwise(readBefore, readsOf(after, s1, standing), { gone });
  const one = now.length === 1 ? now[0] : null;
  return {
    ok: true,
    value: {
      ...(one ? { id: one.id, ...(one.id !== p.name ? { was: p.name } : {}), smiles: one.smiles, mappedSmiles: one.mappedSmiles } : { was: p.name, pieces: now }),
      ...(p.added.length ? { added: p.added.map(atom) } : {}),
      ...(p.removed.length ? { deleted: p.removed.map(atom) } : {}),
      ...(p.marked.length ? { marked: p.marked.map(atom) } : {}),
      ...(removed.length ? { removed } : {}),
      ...(retied.length ? { retied } : {}),
      ...reads,
    },
    lit: p.lit,
  };
}
