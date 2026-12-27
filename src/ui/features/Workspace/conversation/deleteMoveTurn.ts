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
import type { Caption, EditorState, Member } from "../store/types";
import { readRef, refText } from "../../../../lib/chem/reference";
import { isFree, relationAtoms, type FreeOrbital, type Relation } from "../../../../lib/chem/relation";
import { freeOrbitalBox } from "../utils/orbitals";
import { refPageOf } from "../utils/relations";
import { atOnce, type Steps } from "../utils/inTurns";
import { atomsMiddle } from "../utils/turnBy";
import { atomsTaken, turned } from "../utils/selection";
import { withDoubleHydrogens } from "../configuration/doubleHydrogens";
import { stepBox } from "../utils/frameAlone";
import type { Box } from "../utils/extent";
import { inside, setMembers } from "../workflow/entries";
import { flowLeaves, runningSteps } from "../workflow/leaves";
import { rowsChanged } from "./setRows";
import { no, readsOtherwise, type Changed, type Lit, type PageCalls, type Planned, type ReadNow } from "./change";
import { inScope, placingFrameOf, SEEN_KINDS, seenId, structureHolding, wordsSeen, type InScope, type Scope } from "./scope";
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

/** What a name not in scope - or not on the page - is answered: the same words either way, the name given back to the model. */
export const notThere = <P>(name: string, example: string): Planned<P> => no(NO_SUCH, `Not in the frame: ${name}`, example);

/** Each relation of the page whose ends all lie in a structure in scope, and each orbital free on the page in scope: those a conversation sees (docs/CONVERSATIONS.md, *Seven tools, one table of commands*: `read`). */
export function seenRelations(page: WorkspaceDocument, s: InScope): Map<number, Relation> {
  const at = refPageOf(page.model);
  return new Map(
    (page.relations ?? []).flatMap((r) => {
      if (isFree(r)) return s.orbitals.includes(r.id) ? [[r.id, r] as const] : [];
      const on = relationAtoms(r, at);
      return on?.length && on.every((a) => structureHolding(s, a) !== undefined) ? [[r.id, r] as const] : [];
    }),
  );
}

/** What is read of a change only tried: nothing. */
const NOTHING_READ: ReadNow = { atoms: [], bonds: [], relations: [] };

/** The structures of scope `s` holding any of `atoms`, read as `read` gives each, put together: what `readsOtherwise` compares. */
export function readsOf(page: WorkspaceDocument, s: InScope, atoms: Iterable<number>): ReadNow {
  // (a change only tried reads nothing: its answer is let go of with the copy it was made on - ../../../tried)
  return triedNow() ? NOTHING_READ : atOnce(readingOf(page, s, atoms));
}

/** `readsOf` in steps, a structure in each (utils/inTurns): for one who reads many before they are asked for. */
export function* readingOf(page: WorkspaceDocument, s: InScope, atoms: Iterable<number>): Steps<ReadNow> {
  const ids = new Set<number>();
  for (const a of atoms) {
    const id = structureHolding(s, a);
    if (id !== undefined) ids.add(id);
  }
  const reads: ReturnType<typeof structureRead>[] = [];
  for (const id of ids) {
    reads.push(structureRead(page, id, s.structureAtoms.get(id)!, s));
    yield;
  }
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
export function outOfRoom<P>(scope: Scope, places: readonly Pt[], example: string, done = "moved"): Planned<P> | null {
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
export type DeletePlan = {
  atoms: number[];
  bonds: number[];
  arrows: number[];
  pluses: number[];
  captions: number[];
  relations: number[];
  /** A workflow's steps, sets and wires named. */
  steps?: number[];
  sets?: number[];
  wires?: number[];
  names: string[];
};

/**
 * `delete` planned: each name a thing in scope - an atom, a bond or a structure of a drawing; a reaction arrow, a "+" or words; an
 * arrow between atoms or an electron arrow (`relation:5`), seen where all its ends are; a workflow's step, set, or wire (`wire:14`)
 * from a set in scope to a step in scope. Refused, saying which, where a name is not there, names the H's written in a label (written
 * anew by `set`), a part that is no thing (a ring, a gap), a kind of thing not deleted from here (a molecule in 3D, a picture, a text,
 * a PDF: the person's), a step that is running or has a run the person keeps, or a set that holds its molecules itself - each deleted
 * only on the person's yes, as their own Delete asks them first (workflow/leaves).
 */
export function planDelete(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, repeatPasses?: EditorState["repeatPasses"]): Planned<DeletePlan> {
  // (a Repeat runs from its first pass to its last, and so do the steps it holds)
  const running = runningSteps({ steps: page.steps, repeatPasses });
  const s = inScope(page, scope);
  const relations = seenRelations(page, s);
  const plan: DeletePlan = { atoms: [], bonds: [], arrows: [], pluses: [], captions: [], relations: [], steps: [], sets: [], wires: [], names: [] };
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
      } else if (r.thing === "step") {
        const step = page.steps?.find((x) => x.id === r.id);
        if (!step || !s.step.includes(r.id)) return notThere(name, DELETE_EXAMPLE);
        if (running.has(r.id)) return no("A step that is running is deleted only on the person's yes: ask them to delete it", `${name} is running`, DELETE_EXAMPLE);
        if (flowLeaves(page, { sets: [], steps: [r.id] }, "delete").stays.steps.length) return no("A step with a run the person keeps is deleted only on their yes, as the run goes with it: ask them to delete it", `${name} has one`, DELETE_EXAMPLE);
        add(plan.steps!, r.id);
      } else if (r.thing === "set") {
        const set = page.sets?.find((x) => x.id === r.id);
        if (!set || !s.set.includes(r.id)) return notThere(name, DELETE_EXAMPLE);
        if (flowLeaves(page, { sets: [r.id], steps: [] }, "delete").stays.sets.length) return no("A set that holds its molecules itself is deleted only on the person's yes, as they go with it: ask them to delete it", `${name} holds them`, DELETE_EXAMPLE);
        add(plan.sets!, r.id);
      } else if (r.thing === "wire") {
        const w = page.wires?.find((x) => x.id === r.id);
        if (!w || !s.set.includes(w.from.set) || !s.step.includes(w.to.step)) return notThere(name, DELETE_EXAMPLE);
        add(plan.wires!, r.id);
      } else if ((SEEN_KINDS as readonly string[]).includes(r.thing)) {
        return no("Only a drawing's atoms, bonds and structures, its arrows, \"+\" signs and words, and a workflow's steps, sets and wires are deleted from here: ask the person to delete the rest", `${name} is not one`, DELETE_EXAMPLE);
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
 * `made`, a change of what is there made from `before`, its answer with the arrows between atoms that went with an H it left written
 * nowhere (utils/relations `writtenHsSettled`) - named as a delete names them (`removed`), and which H each ended on said no more.
 */
export function withArrowsGone(before: WorkspaceDocument, after: WorkspaceDocument, scope: Scope, made: Changed): Changed {
  // (a change only tried is asked for no answer - ../../../tried)
  if (!made.ok || before.relations === after.relations || triedNow()) return made;
  const { removed, relationsGone } = wentWith(before, after, inScope(before, scope), inScope(after, scope));
  if (!relationsGone.length) return made;
  const { hydrogens, ...value } = made.value as { hydrogens?: Record<string, string> };
  const ends = new Set(relationsGone.flatMap((r) => r.ends.map(refText)));
  const which = Object.entries(hydrogens ?? {}).filter(([ref]) => !ends.has(ref));
  return { ...made, value: { ...value, removed, ...(which.length ? { hydrogens: Object.fromEntries(which) } : {}) } };
}

/**
 * What of a workflow went with a change beyond what it named, by name: each set - the empty set of a step's exit - and each wire. All
 * of it lies in the frame: a change that takes away a set or a wire outside it is refused (conversation/reach `reachedPast`).
 */
function flowGone(before: WorkspaceDocument, after: WorkspaceDocument, named: Pick<DeletePlan, "sets" | "wires">): string[] {
  const setsNow = new Set((after.sets ?? []).map((b) => b.id));
  const wiresNow = new Set((after.wires ?? []).map((w) => w.id));
  return [
    ...(before.sets ?? []).filter((b) => !setsNow.has(b.id) && !named.sets?.includes(b.id)).map((b) => seenId("set", b.id)),
    ...(before.wires ?? []).filter((w) => !wiresNow.has(w.id) && !named.wires?.includes(w.id)).map((w) => refText({ thing: "wire", id: w.id })),
  ];
}

/**
 * `delete` made, as the Delete key deletes those things selected and nothing else (store `deleteNamed`), and each arrow between atoms
 * or electron arrow named as its own menu deletes it (`removePush`), and each step, set and wire as its own menu deletes it
 * (`removeStep`, `removeSet`, `removeWire`) - one change set. Its answer: what was named and went; what went with it by the page's
 * rules (`alsoDeleted`: a carbon left with no bond; `removed`: arrows between atoms and electron arrows whose end went, words and
 * numbers that went with their structure, a step's wires and the empty sets of its exits, a set's wires); words now tied to another
 * atom of their structure (`retied`); what is left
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
  // (a workflow's, each as its own menu's Delete takes it away: a wire; a step, the wires into it and the sets of its exits that hold
  //  nothing with it; a set, the wires out of it with it - what it holds stays where it is)
  for (const id of p.wires ?? []) if (d().wires?.some((w) => w.id === id)) calls.removeWire(id);
  for (const id of p.steps ?? []) if (d().steps?.some((x) => x.id === id)) calls.removeStep(id);
  for (const id of p.sets ?? []) if (d().sets?.some((b) => b.id === id)) calls.removeSet(id);
  const after = d();
  if (after === before) return { ok: false, why: "It could not be deleted" };
  const s1 = inScope(after, scope);
  const atomsNow = new Set(after.model.atoms.map((a) => a.id));
  const bondsNow = new Set(after.model.bonds.map((b) => b.id));
  // (what of the drawing went that was not named: a carbon left with no bond goes with it, as for the person)
  const alsoDeleted = touchedAtoms.filter((a) => !atomsNow.has(a) && !p.atoms.includes(a)).map((a) => refText({ atom: a }));
  const went = wentWith(before, after, s0, s1, p);
  const { retied, relationsGone } = went;
  const removed = [...went.removed, ...flowGone(before, after, p)];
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
  // (which of the names, all as an arrow on atoms is named, were orbitals')
  const orbitals = (before.relations ?? []).filter((r) => r.kind === "orbital" && p.relations.includes(r.id)).map((r) => refText({ thing: "relation", id: r.id }));
  // (a set whose last row was deleted: a step that takes it has nothing to run on)
  const { emptied } = rowsMoved(before, after, scope);
  return {
    ok: true,
    value: {
      deleted: p.names,
      ...(orbitals.length ? { orbitals } : {}),
      ...(alsoDeleted.length ? { alsoDeleted } : {}),
      ...(removed.length ? { removed } : {}),
      ...(retied.length ? { retied } : {}),
      ...(left.length ? { left } : {}),
      ...(emptied ? { emptied } : {}),
      ...reads,
    },
  };
}

// --- move --------------------------------------------------------------------------

/**
 * What `move` will do, planned: the atoms it moves, and by how much - or each to its place - and the names as given; and the steps and
 * sets of a workflow it moves by as much, each as its own drag moves it - but those a Repeat or a set named takes along already.
 * `carried`: the atoms of the structures those sets hold, that go with them. `drawn`: the atoms each name of a drawing stands for.
 * `orbitals`: the orbitals free on the page it moves by as much.
 */
export type MovePlan = {
  atoms: number[];
  by?: Pt;
  places?: { id: number; x: number; y: number }[];
  steps?: number[];
  sets?: number[];
  carried?: number[];
  orbitals?: number[];
  names: string[];
  drawn?: readonly (readonly [string, readonly number[]])[];
};

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const pointOf = (v: unknown): Pt | null => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  return Object.keys(o).every((k) => k === "x" || k === "y") && finite(o.x) && finite(o.y) ? { x: o.x, y: o.y } : null;
};

/**
 * `move` planned: names - structures, atoms, bonds (their two atoms) of a drawing in scope, and a workflow's steps and sets - moved
 * together `by` so much; or atoms each to its own place (`places`), as `read` gives places. A step goes as its card is dragged - a
 * Repeat with the steps it holds and the sets they give - and a set as its tab is, with what it holds. Never out of the frame, nor
 * under its card: refused, saying the room there is. An orbital free on the page moves as its drag moves it; one on an atom or a bond,
 * and an arrow on atoms, with what it is on alone. Not to tidy a structure: that is `clean_up`'s (conversation/cleanUp). Reaction
 * arrows, "+" signs and words are not moved from here yet.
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
  const steps = new Set<number>();
  const sets = new Set<number>();
  const orbitals = new Map<number, FreeOrbital>();
  const relations = seenRelations(page, s);
  const names: string[] = [];
  const drawn: [string, number[]][] = [];
  for (const name of new Set(args.ids as string[])) {
    const read = readRef(name);
    if ("problem" in read) return no("That is not a name Meno gives", `${name}: ${read.problem}`, MOVE_EXAMPLE);
    const r = read.ref;
    if ("structure" in r) {
      if (!s.structureAtoms.has(r.structure)) return notThere(name, MOVE_EXAMPLE);
      drawn.push([name, s.structureAtoms.get(r.structure)!]);
    } else if ("atom" in r && !r.h) {
      if (structureHolding(s, r.atom) === undefined) return notThere(name, MOVE_EXAMPLE);
      drawn.push([name, [r.atom]]);
    } else if ("bond" in r) {
      const b = page.model.bonds.find((x) => x.id === r.bond);
      if (!b || structureHolding(s, b.a) === undefined || structureHolding(s, b.b) === undefined) return notThere(name, MOVE_EXAMPLE);
      drawn.push([name, [b.a, b.b]]);
    } else if ("thing" in r && (r.thing === "step" || r.thing === "set")) {
      if (!s[r.thing].includes(r.id)) return notThere(name, MOVE_EXAMPLE);
      (r.thing === "step" ? steps : sets).add(r.id);
    } else if ("thing" in r && r.thing === "relation") {
      const relation = relations.get(r.id);
      if (!relation) return notThere(name, MOVE_EXAMPLE);
      if (!isFree(relation)) return no(relation.kind === "orbital" ? "An orbital goes with the atom or the bond it is on" : "An arrow on atoms goes with them", `Move the structure ${name} is on`, MOVE_EXAMPLE);
      orbitals.set(r.id, relation);
    } else return no("Only a drawing's structures, atoms and bonds, an orbital on none of them, and a workflow's steps and sets, are moved from here", `${name} is not one`, MOVE_EXAMPLE);
    names.push(name);
  }
  const atoms = new Set(drawn.flatMap(([, own]) => own));
  // (what goes along already, moved once: the steps a Repeat named holds, the sets they give, and the structures each set holds)
  const flow = flowCarried(page, steps, sets);
  const carried = new Set(flow.atoms);
  // (and the H's that go with the atoms named, as a drag takes them: utils/selection `atomsTaken`)
  const moving = [...atomsTaken(page.model, { atoms: new Set([...atoms].filter((id) => !carried.has(id))), bonds: new Set() })];
  const shift = (p: Pt) => ({ x: p.x + by.x, y: p.y + by.y });
  const to = [
    ...[...moving, ...carried].map((id) => shift(at.get(id)!)),
    ...[...flow.boxes, ...[...orbitals.values()].map(freeOrbitalBox)].flatMap((b) => [shift({ x: b.x0, y: b.y0 }), shift({ x: b.x1, y: b.y1 })]),
  ];
  const plan: MovePlan = { atoms: moving, by, names, drawn, ...(flow.steps.length ? { steps: flow.steps } : {}), ...(flow.sets.length ? { sets: flow.sets } : {}), ...(carried.size ? { carried: [...carried] } : {}), ...(orbitals.size ? { orbitals: [...orbitals.keys()] } : {}) };
  return outOfRoom(scope, to, MOVE_EXAMPLE) ?? { ok: true, plan };
}

/**
 * The steps and sets named, each moved by itself - those a Repeat named takes along left out, and the sets its steps give - with the
 * atoms of the structures the sets that move hold (workflow/model `moveSet`, `moveStep`), and the boxes of all that moves: each step's
 * card, a Repeat's frame with it, and each set's frame.
 */
function flowCarried(page: WorkspaceDocument, steps: ReadonlySet<number>, sets: ReadonlySet<number>): { steps: number[]; sets: number[]; atoms: number[]; boxes: Box[] } {
  const named = (page.steps ?? []).filter((t) => steps.has(t.id));
  const held = new Set(named.flatMap((t) => (t.kind === "repeat" ? (t.holds ?? []) : [])));
  const own = named.filter((t) => !held.has(t.id));
  // (the sets the steps a Repeat holds give, moved with it)
  const along = (page.sets ?? []).filter((b) => b.made && held.has(b.made.step));
  const alongIds = new Set(along.map((b) => b.id));
  const moved = (page.sets ?? []).filter((b) => sets.has(b.id) && !alongIds.has(b.id));
  const atoms = new Set([...moved, ...along].flatMap((b) => setMembers(page, b).structures.flat()));
  return {
    steps: own.map((t) => t.id),
    sets: moved.map((b) => b.id),
    atoms: [...atoms],
    boxes: [...own.map((t) => stepBox(t)), ...[...moved, ...along].map((b) => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }))],
  };
}

/** A move made by a call: a step of its own, never coalesced with a gesture of the pointer. */
let moves = 0;

/**
 * `move` made: names moved by how far as a drag moves them selected and nothing else (store `moveDrawn`) - the arrows, "+" signs and
 * words among them with them; atoms each put at its place as a drag puts them (`moveAtoms`, then `settleMove`) - in the change set.
 * A set is moved as its tab's drag moves it, with what it holds (`moveSet`), and a step as its card's (`moveStep`). Then, whatever
 * moved, the frames are settled as the drag's release settles them (`settleFrames`): each set's frame fitted to what it holds, a
 * Repeat's to its steps, what no set holds eased off a frame or a conversation's card it lies over, and a set a frame grew over moved
 * clear of it. The atoms moved and their bonds are lit, those the settle moved with them. Its answer: what moved, what the settle moved
 * aside (`movedAside`), what is no longer a set's row or is one now (`rowsMoved`), and what reads otherwise now - a centre an atom moved across, which H a drawn H is - as `set`'s says it.
 * A drawing's part that could not be moved as a drag would not move it - a group under its label would say another E or Z - stays, whole,
 * while the steps, sets and orbitals named with it go: named apart (`notMoved`).
 */
export function makeMove(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: MovePlan): Changed {
  const before = d();
  const all = [...p.atoms, ...(p.carried ?? [])];
  const readBefore = readsOf(before, inScope(before, scope), all);
  const moving = new Set(p.atoms);
  const flow = !!(p.steps?.length || p.sets?.length);
  if (p.by) {
    const by = p.by;
    const gesture = `conversation-move-${++moves}`;
    // (the sets first, all at once, by what each holds as the move was planned: one put where the next lay yet would take what that holds;
    //  then the steps; then what is named of the drawing)
    if (p.sets?.length) calls.moveSet(p.sets, by.x, by.y, gesture);
    for (const id of p.steps ?? []) {
      const t = d().steps?.find((x) => x.id === id);
      if (t) calls.moveStep(id, t.x + by.x, t.y + by.y, gesture);
    }
    if (moving.size) calls.moveDrawn(moving, by);
    // (an orbital free on the page, as a drag of it with what is selected moves it)
    const free = (d().relations ?? []).filter((r): r is FreeOrbital => isFree(r) && !!p.orbitals?.includes(r.id));
    if (free.length) calls.moveAtoms([], gesture, { orbitals: free.map((r) => ({ id: r.id, x: r.at.x + by.x, y: r.at.y + by.y })) });
  } else {
    const gesture = `conversation-move-${++moves}`;
    // (and the H's drawn at a double bond it moves an end of, as a drag leads them: configuration/doubleHydrogens)
    calls.moveAtoms(withDoubleHydrogens(before.model, p.places!), gesture);
    calls.settleMove(gesture, moving, false);
  }
  const put = d();
  if (flow || p.orbitals ? put === before : put.model.atoms === before.model.atoms) return { ok: false, why: "It could not be moved" };
  calls.settleFrames(before);
  const after = d();
  const aside = movedAside(put, after, scope);
  const reads = readsOtherwise(readBefore, readsOf(after, inScope(after, scope), all));
  // (what stayed of the drawing named, before the frames were settled: what that moves aside is told by itself)
  const [wasAt, putAt] = [before, put].map((m) => new Map(m.model.atoms.map((a) => [a.id, a])));
  const stayed = new Set((p.drawn ?? []).filter(([, own]) => own.every((id) => wasAt.get(id)?.x === putAt.get(id)?.x && wasAt.get(id)?.y === putAt.get(id)?.y)).map(([name]) => name));
  const value = {
    moved: p.names.filter((n) => !stayed.has(n)),
    ...(stayed.size ? { notMoved: [...stayed] } : {}),
    ...(p.by ? { by: p.by } : {}),
    ...(aside.things.length ? { movedAside: aside.things } : {}),
    ...rowsMoved(before, after, scope),
    ...reads,
  };
  return { ok: true, value, lit: { ...litAround(after, new Set([...all, ...aside.atoms])), ...(p.orbitals ? { relations: p.orbitals } : {}) } };
}

/**
 * What the settle of a move moved besides, from `put` to `after`, by name and how far, and its atoms: each set in scope moved clear of a
 * frame that grew over it, with what it holds; then what no such set holds - a structure, a molecule in 3D or a picture in scope,
 * eased off a frame or a conversation's card it lay over. A set's frame only fitted to what it holds is not among them.
 */
function movedAside(put: WorkspaceDocument, after: WorkspaceDocument, scope: Scope): { things: { id: string; by: Pt }[]; atoms: number[] } {
  if (put === after) return { things: [], atoms: [] };
  const s = inScope(after, scope);
  const shift = (was: Pt | undefined, now: Pt | undefined): Pt | null => {
    const by = was && now ? { x: hundredths(now.x - was.x), y: hundredths(now.y - was.y) } : { x: 0, y: 0 };
    return by.x || by.y ? by : null;
  };
  const byId = <T extends { id: number }>(xs: readonly T[] | undefined) => new Map((xs ?? []).map((x) => [x.id, x]));
  const [atomsWere, atomsAre] = [byId(put.model.atoms), byId(after.model.atoms)];
  const [moleculesWere, moleculesAre] = [byId(put.molecules3d), byId(after.molecules3d)];
  const [picturesWere, picturesAre] = [byId(put.pictures), byId(after.pictures)];
  const structure = (atoms: readonly number[]) => shift(atomsWere.get(atoms[0]), atomsAre.get(atoms[0]));
  const molecule = (id: number) => shift(moleculesWere.get(id)?.at, moleculesAre.get(id)?.at);
  const picture = (id: number) => shift(picturesWere.get(id), picturesAre.get(id));
  const things: { id: string; by: Pt }[] = [];
  const atoms: number[] = [];
  const told = { structures: new Set<number>(), molecules: new Set<number>(), pictures: new Set<number>() };
  const setsWere = byId(put.sets);
  for (const b of after.sets ?? []) {
    const was = setsWere.get(b.id);
    if (!s.set.includes(b.id) || !was || (was.x0 === b.x0 && was.y0 === b.y0)) continue;
    const held = setMembers(after, b);
    // (a set moved clear takes what it holds with it; one whose frame is fitted holds what stayed; one that holds nothing is not fitted)
    const moved = [...held.structures.map(structure), ...held.molecules.map(molecule), ...held.pictures.map(picture)];
    const by = moved.length ? moved[0] : shift({ x: was.x0, y: was.y0 }, { x: b.x0, y: b.y0 });
    if (!by) continue;
    things.push({ id: refText({ thing: "set", id: b.id }), by });
    held.structures.flat().forEach((id) => told.structures.add(id));
    held.molecules.forEach((id) => told.molecules.add(id));
    held.pictures.forEach((id) => told.pictures.add(id));
  }
  for (const [id, ids] of s.structureAtoms) {
    const by = structure(ids);
    if (!by) continue;
    atoms.push(...ids);
    if (!ids.some((a) => told.structures.has(a))) things.push({ id: refText({ structure: id }), by });
  }
  const eased = (thing: "molecule" | "picture", ids: readonly number[], held: ReadonlySet<number>, far: (id: number) => Pt | null) =>
    ids.forEach((id) => {
      const by = held.has(id) ? null : far(id);
      if (by) things.push({ id: refText({ thing, id }), by });
    });
  eased("molecule", s.molecule, told.molecules, molecule);
  eased("picture", s.picture, told.pictures, picture);
  return { things, atoms };
}

/**
 * What a move - or a delete - did to the rows of the sets in scope, by name: what left which set (`leftSet`), what joined which (`joinedSet`), and each set
 * that holds nothing now, with the steps in scope that take it (`emptied`) - a step runs on what its set holds. None of them where nothing
 * did.
 */
function rowsMoved(before: WorkspaceDocument, after: WorkspaceDocument, scope: Scope) {
  const s = inScope(after, scope);
  const nameOf = (m: Member): string[] => {
    if ("molecule" in m) return s.molecule.includes(m.molecule) ? [refText({ thing: "molecule", id: m.molecule })] : [];
    if ("picture" in m) return s.picture.includes(m.picture) ? [refText({ thing: "picture", id: m.picture })] : [];
    const id = m.structure.map((a) => structureHolding(s, a)).find((x) => x !== undefined);
    return id === undefined ? [] : [refText({ structure: id })];
  };
  const rows = rowsChanged(before, after).filter((r) => s.set.includes(r.set));
  const said = (which: "gained" | "lost") => rows.flatMap((r) => r[which].flatMap(nameOf).map((id) => ({ id, set: refText({ thing: "set", id: r.set }) })));
  const [leftSet, joinedSet] = [said("lost"), said("gained")];
  const emptied = rows
    .filter((r) => r.emptied)
    .map((r) => {
      const steps = [...new Set((after.wires ?? []).flatMap((w) => (w.from.set === r.set && s.step.includes(w.to.step) ? [w.to.step] : [])))];
      return { id: refText({ thing: "set", id: r.set }), ...(steps.length ? { takenBy: steps.map((id) => refText({ thing: "step", id })) } : {}) };
    });
  return { ...(leftSet.length ? { leftSet } : {}), ...(joinedSet.length ? { joinedSet } : {}), ...(emptied.length ? { emptied } : {}) };
}

/** A length as `read` gives places: to a hundredth. */
const hundredths = (v: number) => Math.round(v * 100) / 100 + 0;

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
