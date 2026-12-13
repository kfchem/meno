/**
 * A conversation's `delete`, `move` and `turn` (docs/CONVERSATIONS.md, *To delete, move and turn*), each a plan and its making
 * (conversation/table), in its frame only: a plan checks the names it is given against the page and the scope as they are now, and
 * changes nothing; its making is the call the person's own Delete key, drag, turn handle or Turn over ends in - with nothing else
 * selected, the page's selection never touched - at once, inside the turn's change set.
 *
 * What the page's own rules take with what is named - a carbon left with no bond, an arrow between atoms whose end went, a compound's
 * number with its structure - goes as it goes for the person, and the answer says it: `removed`, each by name and by what it tied,
 * and `retied`, words now on another atom of their structure (utils/tiedCaptions). What it would take, move or stretch outside the
 * frame - words tied to it there, an arrow drawn to an atom there, an arrow or "+" a move would carry - is never taken: the turn tries
 * each change on a copy of the page first, and refuses it, nothing changed (conversation/reach). Called otherwise (table `changeTool`),
 * a relation or words with an end outside the frame are said without a name. What reads otherwise after - a centre's R or S, a double
 * bond's E or Z, which H a drawn H is - is said, as `set`'s answer says it.
 *
 * A refusal's first sentence is the person's, on the card: no name, no form. What follows it is the model's.
 */
import type { WorkspaceDocument } from "../document";
import type { Caption } from "../store/types";
import { readRef, refText } from "../../../../lib/chem/reference";
import { relationAtoms, type Relation } from "../../../../lib/chem/relation";
import { refPageOf } from "../utils/relations";
import { atomsMiddle } from "../utils/turnBy";
import { turned } from "../utils/selection";
import { inside } from "../workflow/entries";
import { readsOtherwise, type Changed, type Lit, type PageCalls, type Planned, type ReadNow } from "./change";
import { inScope, placingFrameOf, SEEN_KINDS, structureHolding, wordsSeen, type InScope, type Scope } from "./scope";
import { NO_SUCH, RELATION_KIND, structureRead } from "./tools";
import { triedNow } from "../../../tried";

type Pt = { x: number; y: number };

/** How many names one call deletes or moves at most. */
export const NAMES_MOST = 200;

/** The turns `turn` gives over: the menu's own words. */
export const OVER: Readonly<Record<string, "vertical" | "horizontal">> = { "left to right": "vertical", "top to bottom": "horizontal" };

const DELETE_EXAMPLE = '{"command": "delete", "ids": ["atom:3", "arrow:2"]}';
const MOVE_EXAMPLE = '{"command": "move", "ids": ["structure:12"], "by": {"x": 4, "y": 0}}';
const PLACES_EXAMPLE = '{"command": "move", "places": {"atom:3": {"x": 12.5, "y": 8}}}';
const TURN_EXAMPLE = '{"command": "turn", "id": "structure:12", "angle": 90}';
const OVER_EXAMPLE = '{"command": "turn", "id": "structure:12", "over": "left to right"}';

/** A refusal: the person's words first, a sentence; then, where there is any, what of it is the model's, and the form that works. */
export const no = <P>(said: string, more: string, example: string): Planned<P> => ({ ok: false, why: more ? `${said}. ${more}: ${example}` : `${said}: ${example}` });

/** What a name not in scope - or not on the page - is answered: the same words either way, the name given back to the model. */
export const notThere = <P>(name: string, example: string): Planned<P> => no(NO_SUCH, `Not in the frame: ${name}`, example);

/** Each relation of the page whose ends all lie in a structure in scope: those a conversation sees (docs/CONVERSATIONS.md, *Seven tools, one table of commands*: `read`). */
export function seenRelations(page: WorkspaceDocument, s: InScope): Map<number, Relation> {
  const at = refPageOf(page.model);
  return new Map(
    (page.relations ?? []).flatMap((r) => {
      const on = relationAtoms(r, at);
      return on && on.every((a) => structureHolding(s, a) !== undefined) ? [[r.id, r] as const] : [];
    }),
  );
}

/** What is read of a change only tried: nothing. */
const NOTHING_READ: ReadNow = { atoms: [], bonds: [], relations: [] };

/** The structures of scope `s` holding any of `atoms`, read as `read` gives each, put together: what `readsOtherwise` compares. */
export function readsOf(page: WorkspaceDocument, s: InScope, atoms: Iterable<number>): ReadNow {
  // (a change only tried reads nothing: its answer is let go of with the copy it was made on - ../../../tried)
  if (triedNow()) return NOTHING_READ;
  const ids = new Set<number>();
  for (const a of atoms) {
    const id = structureHolding(s, a);
    if (id !== undefined) ids.add(id);
  }
  const reads = [...ids].map((id) => structureRead(page, id, s.structureAtoms.get(id)!, s));
  return { atoms: reads.flatMap((r) => r.atoms), bonds: reads.flatMap((r) => r.bonds), relations: reads.flatMap((r) => r.relations ?? []) };
}

/** Where what a conversation moves may go: its frame, the card's room left out - anywhere, for one of the whole page. */
export const roomOf = (scope: Scope) => ("page" in scope ? null : placingFrameOf(scope.frame));

/** The room's bounds, for the model: to a hundredth. */
export const roomSaid = (room: { x0: number; y0: number; x1: number; y1: number }) => {
  const r = (v: number) => Math.round(v * 100) / 100;
  return `x from ${r(Math.min(room.x0, room.x1))} to ${r(Math.max(room.x0, room.x1))}, y from ${r(Math.min(room.y0, room.y1))} to ${r(Math.max(room.y0, room.y1))}`;
};

/** Why places do not fit the room: the person's words, then the room's bounds - none where they fit. */
function outOfRoom<P>(scope: Scope, places: readonly Pt[], example: string, done = "moved"): Planned<P> | null {
  const room = roomOf(scope);
  if (!room || places.every((p) => inside(room, p))) return null;
  return no(`It would reach outside the frame, or under its card: nothing was ${done}`, `Room in the frame: ${roomSaid(room)}`, example);
}

/** The atoms and bonds a change of the atoms `atoms` lights: those atoms, and each bond of one of them. */
function litAround(page: WorkspaceDocument, atoms: ReadonlySet<number>): Lit {
  return { atoms: [...atoms], bonds: page.model.bonds.filter((b) => atoms.has(b.a) || atoms.has(b.b)).map((b) => b.id) };
}

// --- delete ------------------------------------------------------------------------

/** What `delete` will do, planned: what is named, each by kind - a structure by its atoms - and the names as given. */
export type DeletePlan = { atoms: number[]; bonds: number[]; arrows: number[]; pluses: number[]; captions: number[]; relations: number[]; names: string[] };

/**
 * `delete` planned: each name a thing in scope - an atom, a bond or a structure of a drawing; a reaction arrow, a "+" or words; an
 * arrow between atoms or an electron arrow (`relation:5`), seen where all its ends are. Refused, saying which, where a name is not
 * there, names the H's written in a label (written anew by `set`), a part that is no thing (a ring, a gap), or a kind of thing not
 * deleted from here (a molecule in 3D, a picture, a text, a PDF, a set, a step: the person's).
 */
export function planDelete(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<DeletePlan> {
  const s = inScope(page, scope);
  const relations = seenRelations(page, s);
  const plan: DeletePlan = { atoms: [], bonds: [], arrows: [], pluses: [], captions: [], relations: [], names: [] };
  const add = (xs: number[], id: number) => void (xs.includes(id) || xs.push(id));
  for (const name of new Set(args.ids as string[])) {
    const read = readRef(name);
    if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, DELETE_EXAMPLE);
    const r = read.ref;
    if ("atom" in r) {
      if (r.h) return no("The H's written in a label go when the label is written anew", `${name} names them`, `{"command": "set", "id": "${refText({ atom: r.atom })}", "label": "..."}`);
      if (structureHolding(s, r.atom) === undefined) return notThere(name, DELETE_EXAMPLE);
      add(plan.atoms, r.atom);
    } else if ("bond" in r) {
      const b = page.model.bonds.find((x) => x.id === r.bond);
      if (!b || structureHolding(s, b.a) === undefined || structureHolding(s, b.b) === undefined) return notThere(name, DELETE_EXAMPLE);
      add(plan.bonds, b.id);
    } else if ("structure" in r) {
      if (!s.structureAtoms.has(r.structure)) return notThere(name, DELETE_EXAMPLE);
      for (const a of s.structureAtoms.get(r.structure)!) add(plan.atoms, a);
    } else if ("thing" in r) {
      if (r.thing === "relation") {
        if (!relations.has(r.id)) return notThere(name, DELETE_EXAMPLE);
        add(plan.relations, r.id);
      } else if (r.thing === "arrow" || r.thing === "plus" || r.thing === "caption") {
        // (words over an arrow, seen with it)
        if (r.thing === "caption" ? !wordsSeen(page, s, r.id) : !s[r.thing].includes(r.id)) return notThere(name, DELETE_EXAMPLE);
        add(r.thing === "arrow" ? plan.arrows : r.thing === "plus" ? plan.pluses : plan.captions, r.id);
      } else if ((SEEN_KINDS as readonly string[]).includes(r.thing)) {
        return no("Only a drawing's atoms, bonds and structures, its arrows, \"+\" signs and words are deleted from here: ask the person to delete the rest", `${name} is not one`, DELETE_EXAMPLE);
      } else return notThere(name, DELETE_EXAMPLE);
    } else return no("Only whole things are deleted, and a drawing's atoms and bonds", `${name} names a part of a drawing`, DELETE_EXAMPLE);
    plan.names.push(name);
  }
  return { ok: true, plan };
}

/** A relation that went, as an answer names it - by name, kind and ends where it was seen; else only that it went, nothing of its outside end named. */
function relationGone(r: Relation, seen: boolean): unknown {
  if (!seen) return "an arrow to an atom outside the frame went with it";
  return { id: refText({ thing: "relation", id: r.id }), kind: RELATION_KIND[r.kind], ends: r.ends.map(refText) };
}

/** What words are tied to, by name, where it lies in scope: a structure, by the atom it is tied to. */
function tiedTo(c: Caption, s: InScope, byAtom: boolean): string | undefined {
  if (!c.of) return undefined;
  if ("molecule" in c.of) return s.molecule.includes(c.of.molecule) ? refText({ thing: "molecule", id: c.of.molecule }) : undefined;
  if (byAtom) return structureHolding(s, c.of.atom) !== undefined ? refText({ atom: c.of.atom }) : undefined;
  const id = structureHolding(s, c.of.atom);
  return id !== undefined ? refText({ structure: id }) : undefined;
}

/** Words that went with what was deleted, as an answer names them: by name, their words, and what they were tied to - or, lying outside the frame, only that they went. */
function wordsGone(c: Caption, s: InScope): unknown {
  if (!s.caption.includes(c.id)) return "words outside the frame went with it";
  const of = tiedTo(c, s, false);
  return { id: refText({ thing: "caption", id: c.id }), words: c.text.slice(0, 80), ...(c.number ? { number: true } : {}), ...(of ? { of } : {}) };
}

/**
 * What went with a change by the page's rules, beyond what it named (`named`'s relations and words) - each arrow between atoms or
 * electron arrow whose end went, and words and numbers that went with their structure - each as an answer names it (`removed`), with
 * the relations among them; and words, a number, now tied to another atom of their structure (`retied`: the page's own pass,
 * utils/tiedCaptions). `s0` and `s1`, the scope before and after.
 */
export function wentWith(
  before: WorkspaceDocument,
  after: WorkspaceDocument,
  s0: InScope,
  s1: InScope,
  named: { relations?: readonly number[]; captions?: readonly number[] } = {},
): { removed: unknown[]; retied: unknown[]; relationsGone: Relation[] } {
  const seen0 = seenRelations(before, s0);
  const relationsNow = new Set((after.relations ?? []).map((r) => r.id));
  const relationsGone = (before.relations ?? []).filter((r) => !relationsNow.has(r.id) && !named.relations?.includes(r.id));
  const captionsNow = new Map((after.captions ?? []).map((c) => [c.id, c]));
  const captionsGone = (before.captions ?? []).filter((c) => !captionsNow.has(c.id) && !named.captions?.includes(c.id));
  const removed = [...relationsGone.map((r) => relationGone(r, seen0.has(r.id))), ...captionsGone.map((c) => wordsGone(c, s0))];
  const retied = (before.captions ?? []).flatMap((c) => {
    const now = captionsNow.get(c.id);
    if (!now?.of || !c.of || JSON.stringify(now.of) === JSON.stringify(c.of) || !s1.caption.includes(c.id)) return [];
    const of = tiedTo(now, s1, true);
    return of ? [{ id: refText({ thing: "caption", id: c.id }), words: c.text.slice(0, 80), of }] : [];
  });
  return { removed, retied, relationsGone };
}

/**
 * `delete` made, as the Delete key deletes those things selected and nothing else (store `deleteNamed`), and each arrow between atoms
 * or electron arrow named as its own menu deletes it (`removePush`) - one change set. Its answer: what was named and went; what went
 * with it by the page's rules (`alsoDeleted`: a carbon left with no bond; `removed`: arrows between atoms and electron arrows whose end
 * went, words and numbers that went with their structure); words now tied to another atom of their structure (`retied`); what is left
 * of each structure it took from, by name - a structure named by an atom deleted named anew, one split in two each piece (`left`); and
 * what reads otherwise in what is left.
 */
export function makeDelete(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: DeletePlan): Changed {
  const before = d();
  const s0 = inScope(before, scope);
  // (the structures it takes from - by what of them it names - and what of them stands)
  const ends = before.model.bonds.filter((b) => p.bonds.includes(b.id)).flatMap((b) => [b.a, b.b]);
  const touched = new Set([...p.atoms, ...ends].flatMap((a) => (structureHolding(s0, a) !== undefined ? [structureHolding(s0, a)!] : [])));
  const touchedAtoms = [...touched].flatMap((id) => s0.structureAtoms.get(id)!);
  const readBefore = readsOf(before, s0, touchedAtoms);
  if (p.atoms.length || p.bonds.length || p.arrows.length || p.pluses.length || p.captions.length)
    calls.deleteNamed({ atoms: p.atoms, bonds: p.bonds, arrows: p.arrows, pluses: p.pluses, captions: p.captions });
  for (const id of p.relations) if (d().relations?.some((r) => r.id === id)) calls.removePush(id);
  const after = d();
  if (after === before) return { ok: false, why: "It could not be deleted" };
  const s1 = inScope(after, scope);
  const atomsNow = new Set(after.model.atoms.map((a) => a.id));
  const bondsNow = new Set(after.model.bonds.map((b) => b.id));
  // (what of the drawing went that was not named: a carbon left with no bond goes with it, as for the person)
  const alsoDeleted = touchedAtoms.filter((a) => !atomsNow.has(a) && !p.atoms.includes(a)).map((a) => refText({ atom: a }));
  const { removed, retied, relationsGone } = wentWith(before, after, s0, s1, p);
  // (each structure left of those it took from, by its name now - and what it was named, where that differs)
  const leftIds = new Set(touchedAtoms.filter((a) => atomsNow.has(a)).flatMap((a) => (structureHolding(s1, a) !== undefined ? [structureHolding(s1, a)!] : [])));
  const left = (triedNow() ? [] : [...leftIds]).map((id) => {
    const r = structureRead(after, id, s1.structureAtoms.get(id)!);
    const was = [...touched].find((t) => s0.structureAtoms.get(t)!.some((a) => s1.structureAtoms.get(id)!.includes(a)));
    return { id: r.ref, smiles: r.smiles, ...(was !== undefined && was !== id ? { was: refText({ structure: was }) } : {}) };
  });
  // (what reads otherwise in what is left: the H's of a relation that went, and what is gone, said by what took them, never as "none")
  const hydrogensLet = new Set(relationsGone.concat((before.relations ?? []).filter((r) => p.relations.includes(r.id))).flatMap((r) => r.ends.map(refText)));
  const gone = (ref: string) => {
    const read = readRef(ref);
    if (!("ref" in read)) return false;
    const r = read.ref;
    return ("atom" in r && (!atomsNow.has(r.atom) || hydrogensLet.has(ref))) || ("bond" in r && !bondsNow.has(r.bond));
  };
  const reads = readsOtherwise(readBefore, readsOf(after, s1, touchedAtoms), { gone });
  return {
    ok: true,
    value: {
      deleted: p.names,
      ...(alsoDeleted.length ? { alsoDeleted } : {}),
      ...(removed.length ? { removed } : {}),
      ...(retied.length ? { retied } : {}),
      ...(left.length ? { left } : {}),
      ...reads,
    },
  };
}

// --- move --------------------------------------------------------------------------

/** What `move` will do, planned: the atoms it moves, and by how much - or each to its place - and the names as given. */
export type MovePlan = { atoms: number[]; by?: Pt; places?: { id: number; x: number; y: number }[]; names: string[] };

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pointOf = (v: unknown): Pt | null => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return Object.keys(o).every((k) => k === "x" || k === "y") && finite(o.x) && finite(o.y) ? { x: o.x, y: o.y } : null;
};

/**
 * `move` planned: names - structures, atoms, bonds (their two atoms) of a drawing in scope - moved together `by` so much; or atoms
 * each to its own place (`places`), as `read` gives places. Never out of the frame, nor under its card: refused, saying the room
 * there is. Not to tidy a structure: that is Clean-up's, the person's. Arrows, "+" signs and words are not moved from here yet.
 */
export function planMove(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<MovePlan> {
  const s = inScope(page, scope);
  const at = new Map(page.model.atoms.map((a) => [a.id, a]));
  if (args.places !== undefined) {
    if (args.ids !== undefined || args.by !== undefined) return no('Move names by "by", or atoms to places by "places": not both', "", MOVE_EXAMPLE);
    const given = args.places as Record<string, unknown>;
    const names = Object.keys(given);
    if (!names.length) return no("Say which atoms go where", "", PLACES_EXAMPLE);
    if (names.length > NAMES_MOST) return no(`Move at most ${NAMES_MOST} atoms at once`, "", PLACES_EXAMPLE);
    const places: { id: number; x: number; y: number }[] = [];
    for (const name of names) {
      const read = readRef(name);
      if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, PLACES_EXAMPLE);
      const r = read.ref;
      if (!("atom" in r) || r.h) return no("Only atoms are put at places: a structure is moved by how far", `${name} is not an atom`, MOVE_EXAMPLE);
      if (structureHolding(s, r.atom) === undefined) return notThere(name, PLACES_EXAMPLE);
      const p = pointOf(given[name]);
      if (!p) return no("A place is where on the page, as read gives atoms' places", `${name}'s is not {"x": number, "y": number}`, PLACES_EXAMPLE);
      places.push({ id: r.atom, ...p });
    }
    const moving = places.filter((q) => at.get(q.id)!.x !== q.x || at.get(q.id)!.y !== q.y);
    if (!moving.length) return no("Every atom is there already: nothing was moved", "", PLACES_EXAMPLE);
    return outOfRoom(scope, places, PLACES_EXAMPLE) ?? { ok: true, plan: { atoms: places.map((q) => q.id), places, names } };
  }
  if (args.ids === undefined || args.by === undefined) return no("Say what to move and how far, or which atoms go where", "", `${MOVE_EXAMPLE} or ${PLACES_EXAMPLE}`);
  const by = pointOf(args.by);
  if (!by) return no('"by" is how far, along the page and up it', 'Give it as {"x": number, "y": number}', MOVE_EXAMPLE);
  if (!by.x && !by.y) return no("It would not move: nothing was moved", "", MOVE_EXAMPLE);
  const atoms = new Set<number>();
  const names: string[] = [];
  for (const name of new Set(args.ids as string[])) {
    const read = readRef(name);
    if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, MOVE_EXAMPLE);
    const r = read.ref;
    if ("structure" in r) {
      if (!s.structureAtoms.has(r.structure)) return notThere(name, MOVE_EXAMPLE);
      for (const a of s.structureAtoms.get(r.structure)!) atoms.add(a);
    } else if ("atom" in r && !r.h) {
      if (structureHolding(s, r.atom) === undefined) return notThere(name, MOVE_EXAMPLE);
      atoms.add(r.atom);
    } else if ("bond" in r) {
      const b = page.model.bonds.find((x) => x.id === r.bond);
      if (!b || structureHolding(s, b.a) === undefined || structureHolding(s, b.b) === undefined) return notThere(name, MOVE_EXAMPLE);
      atoms.add(b.a);
      atoms.add(b.b);
    } else return no("Only a drawing's structures, atoms and bonds are moved from here", `${name} is not one`, MOVE_EXAMPLE);
    names.push(name);
  }
  const to = [...atoms].map((id) => ({ x: at.get(id)!.x + by.x, y: at.get(id)!.y + by.y }));
  return outOfRoom(scope, to, MOVE_EXAMPLE) ?? { ok: true, plan: { atoms: [...atoms], by, names } };
}

/** A move made by a call: a step of its own, never coalesced with a gesture of the pointer. */
let moves = 0;

/**
 * `move` made: names moved by how far as a drag moves them selected and nothing else (store `moveDrawn`) - the arrows, "+" signs and
 * words among them with them; atoms each put at its place as a drag puts them (`moveAtoms`, then `settleMove`) - in the change set.
 * The atoms moved and their bonds are lit. Its answer: what moved, and what reads otherwise now - a centre an atom moved across, which
 * H a drawn H is - as `set`'s says it.
 */
export function makeMove(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: MovePlan): Changed {
  const before = d();
  const readBefore = readsOf(before, inScope(before, scope), p.atoms);
  const moving = new Set(p.atoms);
  if (p.by) calls.moveDrawn(moving, p.by);
  else {
    const gesture = `conversation-move-${++moves}`;
    calls.moveAtoms(p.places!, gesture);
    calls.settleMove(gesture, moving);
  }
  const after = d();
  if (after.model.atoms === before.model.atoms) return { ok: false, why: "It could not be moved" };
  const reads = readsOtherwise(readBefore, readsOf(after, inScope(after, scope), p.atoms));
  return { ok: true, value: { moved: p.names, ...(p.by ? { by: p.by } : {}), ...reads }, lit: litAround(after, moving) };
}

// --- turn --------------------------------------------------------------------------

/** What `turn` will do, planned: a structure's atoms, its name, and the angle in degrees - or which way it is turned over. */
export type TurnPlan = { atoms: number[]; name: string; angle?: number; over?: string };

/**
 * `turn` planned: one structure in scope, named by itself or any of its atoms, turned by an angle - in degrees, anticlockwise as the
 * page is seen - about its middle, as its turn handle turns it, or turned over, left to right or top to bottom, as the menu's Turn
 * over does. Refused where it would reach outside the frame or under its card.
 */
export function planTurn(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<TurnPlan> {
  const name = args.id as string;
  if ((args.angle === undefined) === (args.over === undefined)) return no('Turn by an angle, or turn over: one of "angle" and "over"', "", `${TURN_EXAMPLE} or ${OVER_EXAMPLE}`);
  const read = readRef(name);
  if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, TURN_EXAMPLE);
  const r = read.ref;
  const s = inScope(page, scope);
  const at = "structure" in r ? r.structure : "atom" in r && !r.h ? r.atom : null;
  if (at == null) return no("Only a structure is turned", `${name} is not one`, TURN_EXAMPLE);
  const id = structureHolding(s, at);
  if (id === undefined || ("structure" in r && id !== r.structure)) return { ok: false, why: NO_SUCH };
  const atoms = s.structureAtoms.get(id)!;
  const structure = refText({ structure: id });
  if (args.over !== undefined) return { ok: true, plan: { atoms, name: structure, over: args.over as string } };
  const angle = args.angle as number;
  if (angle % 360 === 0) return no("It would not turn: nothing was turned", "", TURN_EXAMPLE);
  const ids = new Set(atoms);
  const about = atomsMiddle(page.model, ids)!;
  const to = turned(page.model.atoms.filter((a) => ids.has(a.id)), about, (angle * Math.PI) / 180);
  return outOfRoom<TurnPlan>(scope, to, TURN_EXAMPLE, "turned") ?? { ok: true, plan: { atoms, name: structure, angle } };
}

/**
 * `turn` made, as the turn handle turns the structure selected and nothing else (store `turnDrawn`), or as the menu's Turn over turns
 * it over (`turnOver`) - in the change set: every configuration kept, the page's own rules for it. The structure is lit. Its answer:
 * what was turned, how, and what reads otherwise - which nothing should.
 */
export function makeTurn(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: TurnPlan): Changed {
  const before = d();
  const readBefore = readsOf(before, inScope(before, scope), p.atoms);
  const ids = new Set(p.atoms);
  if (p.over !== undefined) calls.turnOver(ids, OVER[p.over]);
  else calls.turnDrawn(ids, (p.angle! * Math.PI) / 180);
  const after = d();
  if (after.model.atoms === before.model.atoms) return { ok: false, why: "It could not be turned" };
  const reads = readsOtherwise(readBefore, readsOf(after, inScope(after, scope), p.atoms));
  return { ok: true, value: { turned: p.name, ...(p.over !== undefined ? { over: p.over } : { angle: p.angle }), ...reads }, lit: litAround(after, ids) };
}
