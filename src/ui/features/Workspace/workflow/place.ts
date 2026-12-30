/**
 * Where a workflow's sets go on the page (docs/WORKFLOWS.md, *Where a
 * result set goes*): clear of its other sets, its steps' cards, its
 * structures, its molecules in 3D and its wires - never over one. One
 * place for the rule, for a step's result sets as it runs (run), its
 * exits' frames as it is added (model `withExits`), and a card put down
 * (`placeCard`) - where a wire was let go, kept clear (`placeNearest`), for a
 * card a wire from an exit or a set brought.
 */
import { answeredOnes, setToAsk, unanswered } from "./asked";
import { ASKED_GAP, ASKED_W, askedHigh, checkCardAt, CHECK_HIGH, FOOT, proposedHigh, ROWS_SHOWN } from "./askedCard";
import type { WorkspaceDocument } from "../document";
import type { WireEnd, WorkflowSet, WorkflowStep } from "../store/types";
import { inside, setMembers, structuresOf, type Frame } from "./entries";
import { boxOf } from "../chem/blocks3d";
import { conversationRooms, cycleRooms } from "../utils/conversationRooms";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { cardHighOf, exitPlace, exitsOf, inputAt, inputPlace, ONE_EXIT, rightInputs, type StepKind } from "./kinds";
import { isHeld, unseenSets } from "./onPage";
import { emptyAt, setsAside, TO_CHECK } from "./flow";
import { gapPast } from "./exitNames";
import { inputRoomsOf, intoNamed } from "./inputNames";
import { BETWEEN, CARD_H, CARD_TALL, CARD_W, checkGives, GAP, givesAt, nearWire, PORT_DOWN, setGives, setTakes, stepGives, wirePath, type WireEnds } from "./look";

/** A frame `w` by `h`, its top left at (x, y). */
export const frameAt = (x: number, y: number, w: number, h: number): Frame => ({ x0: x, x1: x + w, y0: y - h, y1: y });

/**
 * Where a step's result set goes (docs/WORKFLOWS.md, *Where a result set
 * goes*): to the right of the step, level with it - or, where something is
 * there already, lower, as far as it must to keep clear of the page's sets,
 * steps' cards, structures, molecules and wires, its own line from its
 * exit's port on the step's card crossing no card or set (`clearOf`).
 * Below all of them is clear, so there is always a place: it never lies
 * over another. `exit`: which of the step's exits it is the set of, its
 * line leaving that exit's port (`lineFrom`) - said, never assumed, for a
 * set not made yet. `self`: the set it is, where it was made before, and
 * what goes with it.
 */
export function placeFor(doc: WorkspaceDocument, step: { id: number; x: number; y: number; kind?: StepKind }, exit: string, width: number, height: number, self?: Self): Frame {
  // (half a card at a time, down to below all that is on the page)
  const kind = step.kind ?? doc.steps?.find((s) => s.id === step.id)?.kind;
  return placeBelow(doc, step.x + CARD_W + (kind ? gapPast(kind, exit) : GAP), step.y, width, height, { ...self, step: step.id, exit });
}

/**
 * A set being placed: itself, the molecules it holds, and other sets that
 * go with it - none of them in its way; and the step whose result it is,
 * its line from its exit's port on the card to be clear too, as the wires
 * from it to the steps it goes into are (`lineFrom`): the exit it was made
 * by, where it is made - `exit`, where it is not yet. `card`: it is no set but
 * a step's card, put where the person points: kept clear of what is seen
 * there alone.
 */
export type Self = { card?: true; set?: number; molecules?: ReadonlySet<number>; sets?: ReadonlySet<number>; step?: number; exit?: string; within?: Pt; outside?: boolean };

/**
 * The conversations' frames and the catalytic cycles' circles a card or a
 * set being placed keeps clear of: what lies inside a frame is what it may
 * send, and what stands on or in a cycle is of it, so nothing a step gives,
 * nor a step added, goes into one by itself (utils/conversationRooms).
 * Not in the way: a frame round `self.within` - where the person let a wire
 * go, or the card whose exits these are - nor, for a set that stands on the
 * page already, one it lies in or over: it was put there. `self.outside`:
 * all of them, for the exits just made of a card the person put in one -
 * they put the card there, not what it gives.
 */
function roomsKept(doc: WorkspaceDocument, self?: Self): Frame[] {
  if (self?.outside) return roomsOf(doc);
  if (self?.within) return roomsOf(doc, self.within);
  const b = self?.set != null ? doc.sets?.find((x) => x.id === self.set) : undefined;
  return roomsOf(doc).filter((c) => !(b && b.x0 < c.x1 && c.x0 < b.x1 && b.y0 < c.y1 && c.y0 < b.y1));
}

const roomsOf = (doc: WorkspaceDocument, by?: Pt): Frame[] => [...conversationRooms(doc, by), ...cycleRooms(doc, by)];

/**
 * Where a step's result set's line leaves the step's card: its exit's
 * port (look `stepGives`, kinds `exitPlace`) - where Workflow2D draws it
 * from, and what placing a set keeps clear.
 */
export const exitStart = (step: { x: number; y: number; kind: StepKind }, exit: string): Pt => stepGives(step, exitPlace(step.kind, exit));

/**
 * Where the line of a set being placed leaves its step's card
 * (`exitStart`): from the exit the set was made by, where it is made
 * already - whatever else is said - or from the exit `self` says, for one
 * not made yet; from the first, where neither is known. None where it is
 * no step's.
 */
export function lineFrom(doc: Pick<WorkspaceDocument, "sets" | "steps">, self?: Self): Pt | undefined {
  const step = self?.step != null ? doc.steps?.find((s) => s.id === self.step) : undefined;
  if (!step) return undefined;
  const made = self?.set != null ? doc.sets?.find((b) => b.id === self.set)?.made : undefined;
  return exitStart(step, (made?.step === step.id ? made.exit : undefined) ?? self?.exit ?? exitsOf(step.kind)[0].id);
}

/**
 * Where a wire out of a set starts: a step's result set's at its exit's
 * port on the step's card (look `stepGives`), held or not - its frame,
 * where it has one on the page, gives from no port of its own; a set the
 * chemist made, at its frame's right side.
 */
export function wireStart(steps: readonly Pick<WorkflowStep, "id" | "x" | "y" | "kind">[] | ReadonlyMap<number, Pick<WorkflowStep, "id" | "x" | "y" | "kind">>, set: Frame & Pick<WorkflowSet, "made">, exit?: WireEnd["exit"]): Pt {
  const s = set.made ? ("get" in steps ? steps.get(set.made.step) : steps.find((x) => x.id === set.made!.step)) : undefined;
  return s && set.made ? exitStart(s, set.made.exit) : givesAt(set, exit);
}

/** The sets on the page (`shown`) that the exits of step `by` above its exit `exit` give: what a wire out of that exit passes under (look `WireEnds` `above`). */
export const givenAbove = <T extends Frame & Pick<WorkflowSet, "made">>(shown: readonly T[], by: Pick<WorkflowStep, "id" | "kind">, exit: string): T[] =>
  shown.filter((b) => b.made?.step === by.id && exitPlace(by.kind, b.made.exit) < exitPlace(by.kind, exit));

/**
 * Which lane the line from step `by` to its set `set` turns up or down in, from the left, where the lines to others of its sets `shown`
 * turn in the same room beside the card (look `WireEnds` `lane`): of those going down, the lower exit's further left, of those going up,
 * the higher's - so that none runs on another, through its end, or across it. The room is one for them all: from the card's right side -
 * from that of what stands under the card and out past it, of `around`, where they go down beside it: its questions - to the nearest of the
 * sets. A set level with its exit, whose line turns nowhere, keeps its lane, so that the others stay where they are as it is dragged past.
 * None where it is the only one.
 */
export function exitLane(shown: readonly (Frame & Pick<WorkflowSet, "id" | "made">)[], by: Pick<WorkflowStep, "id" | "x" | "y" | "kind">, set: Pick<WorkflowSet, "id">, around: readonly Frame[]): Pick<WireEnds, "lane"> {
  const turning = shown
    .filter((b) => b.made?.step === by.id)
    .map((b) => ({ id: b.id, k: exitPlace(by.kind, b.made!.exit), p: exitStart(by, b.made!.exit), q: setTakes(b) }))
    .filter(({ p, q }) => q.x > p.x)
    .map((l) => ({ ...l, up: l.q.y > l.p.y }))
    .sort((a, b) => Number(b.up) - Number(a.up) || (a.up ? a.k - b.k : b.k - a.k));
  const k = turning.findIndex((l) => l.id === set.id);
  if (k < 0 || turning.length < 2) return {};
  const x1 = Math.min(...turning.map((l) => l.q.x));
  const foot = Math.min(...turning.map((l) => l.q.y));
  const beside = around.filter((f) => f.x0 <= by.x + CARD_W && f.x1 > by.x + CARD_W && f.x1 < x1 && f.y1 < by.y - PORT_DOWN && f.y1 > foot);
  return { lane: { k, of: turning.length, x0: Math.max(by.x + CARD_W, ...beside.map((f) => f.x1)), x1 } };
}

/**
 * What a line out of the port `row` down the right side of step `by`'s card, or into it, keeps to there (look `WireEnds`), of what is `around`: the names
 * beside the card, its exits' `words` - and, where inputs stand under its exits (kinds `StepPort.right`: a Repeat's *Again* and *Done*, `wires` into each),
 * theirs too, and a lane for each port's lines, whichever way they go: the lowest port's the nearest the card, so that none runs on another's there, those that
 * go down cross none, and none runs through a name under its port. They share the room from the names to what stands beside the card, half a bond each at most.
 * No lane for a card with none, or with something dragged up against its names.
 */
export function besideCard(by: Pick<WorkflowStep, "id" | "x" | "y" | "kind">, row: number, around: readonly Frame[], words: WireEnds["words"], wires: (port: string) => number): Pick<WireEnds, "words" | "lane"> {
  const right = rightInputs(by.kind);
  if (!right) return words ? { words } : {};
  const card = cardFrameOf(by);
  const names = [...(words ?? []), ...inputRoomsOf(by, wires).filter((f) => f.x0 > card.x1)];
  const past = Math.max(...names.map((f) => f.x1));
  const of = exitsOf(by.kind).length + right;
  const x1 = Math.min(past + of * BETWEEN, ...around.filter((f) => f.x0 > card.x1 && f.y1 > card.y0 - BETWEEN && f.y0 < card.y1 + BETWEEN).map((f) => f.x0));
  if (x1 <= past) return { words: names };
  // (the first where the names end, each next as far on: look `laneIn`)
  return { words: names, lane: { k: of - 1 - row, of, x0: past - (x1 - past) / of, x1, kept: true } };
}

/** The frame of the Repeat a wire stays in (look `WireEnds` `within`): the one that holds the step it goes into - or, into `port` on its card's right side (kinds `StepPort.right`), that Repeat itself -, where what step `from` gives comes from inside it too: *This pass*, or another of its steps. None else. */
export function withinRepeat(steps: readonly WorkflowStep[], from: number | undefined, to: number, port?: string): Pick<WireEnds, "within"> {
  const r = steps.find((s) => s.kind === "repeat" && s.frame && (s.id === to ? port != null && inputPlace(s.kind, port).right : s.holds?.includes(to)));
  return r?.frame && from != null && (from === r.id || r.holds!.includes(from)) ? { within: frameAt(r.x, r.y, r.frame.w, r.frame.h) } : {};
}

/** A step's card, shut: where it stands on the page, as tall as its kind's ports make it (kinds `cardHighOf`) - what wires go round, and where a step's text flies from (utils/textBody). */
export const cardFrameOf = (s: { x: number; y: number; kind: StepKind }): Frame => frameAt(s.x, s.y, CARD_W, cardHighOf(s.kind));

/** A wire as Workflow2D draws it - but for its going past the names beside its card's ports (exitNames `exitWords`), between the card and what stands `gapPast` from it, where nothing is placed -: round its ends, and the sets and cards near it (look `nearWire`) - its whole path, close enough everywhere to stand for it (look `wirePath`). */
const routed = (p: Pt, q: Pt, e: WireEnds, round: readonly Frame[]) => wirePath(p, q, e, nearWire(p, q, e, round));


type Pt = { x: number; y: number };
/** What a frame keeps clear of: frames - a card's with its step, and its own step's questions, which it may stand `beside` - and points; and the lines its own wires would be, each with the card at its far end, which it meets. */
type Taken = { frames: (Frame & { card?: number; beside?: true })[]; round: Frame[]; points: Pt[]; from?: { step: number; at: Pt; card: Frame }; to: { step: number; at: Pt; card: Frame; into: Pick<WireEnds, "lead" | "names" | "right"> }[] };

/** How far a structure's ink may reach past its atoms, about: its labels' letters - "OSiPh2tBu" written out from its O. A structure whose atoms lie further than this from where a frame is looked for cannot reach it. */
const INK_REACH = 8 * NOMINAL_BOND_LENGTH;

/** Where the questions a step's run left waiting stand, and those answered (workflow/askedCard): under the step's card, as tall as they are closed, those answered folded; none where there are neither. Its top at `y`, where the step's card as it is now leaves it; else under the tallest its card gets closed. */
export function askedFrame(s: WorkflowStep, y = s.y - CARD_TALL - ASKED_GAP): Frame[] {
  const n = unanswered(s).length;
  const had = answeredOnes(s).length > 0;
  if (!n && !had) return [];
  // (and what is proposed in the rows it shows, at its tallest, and its foot)
  const proposed = Object.values(s.proposed ?? {}).map(proposedHigh).sort((a, b) => b - a).slice(0, ROWS_SHOWN);
  const more = proposed.reduce((sum, h) => sum + h, 0) + (proposed.length > 1 ? FOOT.line : 0) + (s.handed != null ? FOOT.line : 0) + (had ? FOOT.line : 0);
  return [frameAt(s.x, y, ASKED_W, askedHigh(n, more))];
}

/**
 * The room under the card of a step set to ask that its questions will take,
 * at their most, where none are there yet: a set put into it before the step
 * runs would lie under them, and one that holds results is not moved.
 */
function askedRoom(s: WorkflowStep): Frame[] {
  const now = askedFrame(s);
  return now.length || !setToAsk(s) ? now : [frameAt(s.x, s.y - CARD_TALL - ASKED_GAP, ASKED_W, askedHigh(ROWS_SHOWN + 1))];
}

/**
 * What the page's wires go round (look `wireRoute`): its sets `shown`, its
 * steps' cards, each shut, and under them the cards of the questions they
 * left waiting (`askedFrame`) - those of `askedAt` alone, by step, each its
 * top where it is drawn, where given; and the cards of the rows to check of
 * the sets `checks`, folded (`checkFrameOf`).
 */
export function wiresPass(shown: readonly Frame[], steps: readonly WorkflowStep[], askedAt?: ReadonlyMap<number, number>, checks: readonly Frame[] = []): Frame[] {
  const asking = askedAt ? steps.filter((s) => askedAt.has(s.id)) : steps;
  return [...shown, ...steps.map(cardFrameOf), ...asking.flatMap((s) => askedFrame(s, askedAt?.get(s.id))), ...checks.map(checkFrameOf)];
}

/** Where the card of a set's rows to check stands, folded (workflow/rowsAsked): beside that exit. */
export function checkFrameOf(set: Frame): Frame {
  const { x, y } = checkCardAt(checkGives(set));
  return frameAt(x, y, ASKED_W, CHECK_HIGH);
}
/** Whether a set has that card: while that exit gives any. */
const hasChecks = (doc: WorkspaceDocument, set: WorkflowSet): boolean => setsAside(set) && !emptyAt(doc, { set: set.id, exit: TO_CHECK });

/**
 * What a frame keeps clear of on the page: its sets and steps' cards, as
 * frames; its structures' atoms, its molecules in 3D, and its wires - each
 * a curve as Workflow2D draws it (look `wirePath`), its points along it -
 * as points; and each structure as far as its ink, its labels' letters too
 * (chem/make3d `boxOf`, as a set's frame keeps round it), as a frame -
 * those near `along`, the stretch across the page frames are looked for in.
 * Not `self`, nor what it holds, nor the wires to and from it: those move
 * with it, and are kept clear of the rest themselves.
 */
function takenOn(doc: WorkspaceDocument, self?: Self, along?: { x0: number; x1: number }): Taken {
  const own = (id: number) => id === self?.set || !!self?.sets?.has(id);
  const sets = new Map((doc.sets ?? []).map((b) => [b.id, b]));
  const steps = new Map((doc.steps ?? []).map((s) => [s.id, s]));
  // (into a card that names its inputs: in level under the name, as Workflow2D draws it)
  const lead = (s: WorkflowStep, port: string) => intoNamed(s, port, (id) => (doc.wires ?? []).filter((w) => w.to.step === s.id && w.to.port === id).length);
  // (a set drawn nowhere lies nowhere: held off the page, or an exit's for what its step sets aside, holding nothing - workflow/held)
  const unseen = unseenSets(doc);
  const shown = (doc.sets ?? []).filter((b) => !own(b.id) && !unseen.has(b.id));
  // (what wires go round: the sets and cards, as Workflow2D has them go round - look `wireCurve`)
  const checks = shown.filter((b) => hasChecks(doc, b));
  const round = wiresPass(shown, doc.steps ?? [], undefined, checks);
  // (and what is kept clear of: each card as tall as its words can draw it closed - look `CARD_TALL`)
  const frames: Taken["frames"] = [...shown, ...(doc.steps ?? []).map((s) => ({ ...frameAt(s.x, s.y, CARD_W, CARD_TALL), card: s.id })), ...(doc.steps ?? []).flatMap((s) => (self?.card ? askedFrame(s) : s.id === self?.step ? askedFrame(s).map((f) => ({ ...f, beside: true as const })) : askedRoom(s))), ...checks.map(checkFrameOf), ...roomsKept(doc, self), ...inkOf(doc, own, along)];
  const points: Pt[] = [...doc.model.atoms.map((a) => ({ x: a.x, y: a.y })), ...(doc.molecules3d ?? []).filter((m) => !self?.molecules?.has(m.id)).map((m) => m.at)];
  const to: Taken["to"] = [];
  // (each wire from a set into a step's input - a step's result set's from its exit's port on the card, which a frame placed does
  //  not move: `wireStart` - and each line from a step to its result set on the page)
  for (const w of doc.wires ?? []) {
    const b = sets.get(w.from.set);
    const s = steps.get(w.to.step);
    if (!b || !s) continue;
    const by = b.made ? steps.get(b.made.step) : undefined;
    if (b.id === self?.set && !by) to.push({ step: s.id, at: inputAt(s, w.to.port), card: cardFrameOf(s), into: lead(s, w.to.port) });
    else if (by || !own(b.id)) {
      const e = { ...(by ? { from: cardFrameOf(by), above: givenAbove(shown, by, b.made!.exit) } : { from: b }), to: cardFrameOf(s), ...lead(s, w.to.port) };
      const p = wireStart(steps, b, w.from.exit);
      const q = inputAt(s, w.to.port);
      points.push(...wirePath(p, q, e, nearWire(p, q, e, round)));
    }
  }
  for (const b of doc.sets ?? []) {
    const s = b.made ? steps.get(b.made.step) : undefined;
    if (s && !own(b.id) && !unseen.has(b.id)) {
      const e = { from: cardFrameOf(s), to: b };
      const p = exitStart(s, b.made!.exit);
      points.push(...wirePath(p, setTakes(b), e, nearWire(p, setTakes(b), e, round)));
    }
  }
  const step = self?.step != null ? steps.get(self.step) : undefined;
  const at = lineFrom(doc, self);
  return { frames, round, points, ...(step && at ? { from: { step: step.id, at, card: cardFrameOf(step) } } : {}), to };
}

/**
 * Each structure on the page but those the sets `own` hold, as far as its
 * ink (chem/make3d `boxOf`) - where its atoms come within `INK_REACH` of
 * `along` (all, where none is given): measuring a structure's ink lays it
 * out, so a page of a thousand is not laid out for each frame looked for.
 */
function inkOf(doc: WorkspaceDocument, own: (id: number) => boolean, along?: { x0: number; x1: number }): Frame[] {
  const held = new Set((doc.sets ?? []).filter((b) => own(b.id)).flatMap((b) => setMembers(doc, b).structures.flat()));
  const byId = new Map(doc.model.atoms.map((a) => [a.id, a]));
  const out: Frame[] = [];
  for (const ids of structuresOf(doc.model, true)) {
    if (ids.some((id) => held.has(id))) continue;
    const atoms = ids.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
    if (along && !atoms.some((a) => a.x > along.x0 - INK_REACH && a.x < along.x1 + INK_REACH)) continue;
    const these = new Set(ids);
    out.push(boxOf({ atoms, bonds: doc.model.bonds.filter((b) => these.has(b.a) && these.has(b.b)) }));
  }
  return out;
}

/**
 * Whether frame `f` keeps `BETWEEN` clear of what is `taken` - and, `lines`,
 * its own lines, to it from its step and from it to the steps it goes into,
 * cross no card, set or structure's ink but those they meet - nor `f`
 * itself: a wire from it into a step to the left of its right side would
 * turn back over what it holds. Beside its own step's questions it may stand as near as they reach (askedCard `ASKED_W`, 8 px short of
 * where it goes): they come under the step's card once its run asks, and it stays beside that card.
 */
function clearIn(taken: Taken, f: Frame, lines = true): boolean {
  const near = { x0: f.x0 - BETWEEN, x1: f.x1 + BETWEEN, y0: f.y0 - BETWEEN, y1: f.y1 + BETWEEN };
  if (taken.frames.some((t) => t.x0 < near.x1 && t.x1 > (t.beside ? f.x0 : near.x0) && t.y0 < near.y1 && t.y1 > near.y0) || taken.points.some((p) => inside(near, p))) return false;
  if (!lines) return true;
  const over = [...taken.frames, f];
  const crosses = (pts: readonly Pt[], meets: number) => pts.some((p) => over.some((t) => (t as { card?: number }).card !== meets && p.x > t.x0 && p.x < t.x1 && p.y > t.y0 && p.y < t.y1));
  if (taken.from && crosses(routed(taken.from.at, setTakes(f), { from: taken.from.card, to: f }, taken.round), taken.from.step)) return false;
  return !taken.to.some((w) => crosses(routed(setGives(f), w.at, { from: f, to: w.card, ...w.into }, taken.round), w.step));
}

/**
 * Whether a frame keeps `BETWEEN` clear of what is on the page - its sets,
 * its steps' cards, its structures, its molecules in 3D and its wires - but
 * for the set `self`, the molecules it holds and the sets `self.sets`; and
 * its own lines cross none.
 */
export function clearOf(doc: WorkspaceDocument, f: Frame, self?: Self): boolean {
  return clearIn(takenOn(doc, self, f), f);
}

/**
 * Where a step's result set made before goes as it runs again, `width` by
 * `height` now: where it was, its top left kept - or, where that would now
 * reach over something beside it (it grew), where `placeFor` puts it. Its
 * step's other exits' sets are no hindrance: they keep under it (run
 * `keepExitsUnder`).
 */
export function placeAgain(doc: WorkspaceDocument, step: { id: number; x: number; y: number }, was: Frame & { id: number }, width: number, height: number): Frame {
  const siblings = new Set((doc.sets ?? []).filter((b) => b.made?.step === step.id && b.id !== was.id).map((b) => b.id));
  // (its line from the exit it was made by: `lineFrom`, by the set itself)
  const self: Self = { set: was.id, sets: siblings, step: step.id };
  const there = frameAt(was.x0, was.y1, width, height);
  const made = doc.sets?.find((b) => b.id === was.id)?.made;
  return clearOf(doc, there, self) ? there : placeFor(doc, step, made?.exit ?? ONE_EXIT, width, height, self);
}

/** A step's exit's frame not run yet: made for the step, holding nothing yet ("Not run yet", workflow/entriesMade `countSaid`). */
const notRunYet = (b: WorkflowSet): boolean => !!b.made && !b.made.holds && !b.notKept;

/** `doc` with set `id`'s frame now `f`: a frame alone, what it holds left where it is - for a frame not run yet, which holds nothing. */
const framed = (doc: WorkspaceDocument, id: number, f: Frame): WorkspaceDocument => ({ ...doc, sets: (doc.sets ?? []).map((b) => (b.id === id ? { ...b, x0: f.x0, x1: f.x1, y0: f.y0, y1: f.y1 } : b)) });

/**
 * `doc` with room made, where it can be, for a step's result set made before as it runs again, grown to `width` by `height`
 * (`placeAgain`): where what stands in the way of it where it was, its top left kept, is frames not run yet alone - other steps' exits,
 * empty - each is pushed down just clear of it, as far as it must (`placeBelow`), its wires with it, in the same edit as the run. A
 * card or a set the chemist placed, or one that holds results, is never moved: where one is in the way, or the frames pushed would
 * not clear its place, `doc` as it was, and the set goes lower (`placeFor`), as docs/WORKFLOWS.md says.
 */
export function roomMadeFor(doc: WorkspaceDocument, step: { id: number; x: number; y: number }, was: Frame & { id: number }, width: number, height: number): WorkspaceDocument {
  const siblings = new Set((doc.sets ?? []).filter((b) => b.made?.step === step.id && b.id !== was.id).map((b) => b.id));
  const self: Self = { set: was.id, sets: siblings, step: step.id };
  const there = frameAt(was.x0, was.y1, width, height);
  // (asked of the grown set and its step's later exits together: its own place clear is not theirs - a small growth too, found in
  //  review)
  // (the grown set and, under it, where its step's later exits' frames go as they are kept under it (run `keepExitsUnder`): what is
  //  pushed goes below them all, never onto one of them - found in review)
  const kind = (doc.steps ?? []).find((x) => x.id === step.id)?.kind;
  // (each kept under it whether or not it is drawn - an empty exit for what its step sets aside too - but one held off the page)
  const block: Frame[] = [there];
  for (const e of kind ? exitsOf(kind).slice(1) : []) {
    const b = (doc.sets ?? []).find((x) => x.made?.step === step.id && x.made.exit === e.id);
    if (!b || b.id === was.id || isHeld(doc, b)) continue;
    const top = block[block.length - 1].y0 - BETWEEN;
    block.push(frameAt(b.x0, top, b.x1 - b.x0, b.y1 - b.y0));
  }
  const foot = Math.min(...block.map((f) => f.y0));
  const near = (b: Frame) => block.some((f) => b.x0 < f.x1 + BETWEEN && f.x0 < b.x1 + BETWEEN && b.y0 < f.y1 + BETWEEN && f.y0 < b.y1 + BETWEEN);
  const inWay = (doc.sets ?? []).filter((b) => b.id !== was.id && !siblings.has(b.id) && notRunYet(b) && near(b));
  if (!inWay.length) return doc;
  // (the grown set where it was, then each frame in its way pushed down just clear of it and its step's later exits - the highest first)
  let d = framed(doc, was.id, there);
  for (const b of [...inWay].sort((p, q) => q.y1 - p.y1)) {
    const f = placeBelow(d, b.x0, Math.min(b.y1, foot - BETWEEN), b.x1 - b.x0, b.y1 - b.y0, { set: b.id });
    d = framed(d, b.id, f);
  }
  return clearOf(d, there, self) ? framed(d, was.id, doc.sets!.find((b) => b.id === was.id) ?? was) : doc;
}

/**
 * Where a frame `width` by `height` goes under one at (x, `top`): there, or
 * lower, half a card at a time, as far as it must to keep clear (`clearOf`).
 */
export function placeBelow(doc: WorkspaceDocument, x: number, top: number, width: number, height: number, self?: Self): Frame {
  const taken = takenOn(doc, self, { x0: x, x1: x + width });
  const lowest = Math.min(top, ...taken.frames.map((t) => t.y0), ...taken.points.map((p) => p.y));
  const most = Math.ceil((top - lowest + height + BETWEEN) / (CARD_H / 2)) + 1;
  // (its own lines crossing nothing, where there is such a place; else - steps laid so close that a wire turns back on
  //  itself, say - clear of all the rest still, its own line crossing what it must: never over a set, a card or a wire)
  for (const lines of [true, false])
    for (let k = 0; k <= most; k++) {
      const f = frameAt(x, top - k * (CARD_H / 2), width, height);
      if (clearIn(taken, f, lines)) return f;
    }
  return frameAt(x, lowest - BETWEEN, width, height);
}

/**
 * Where a step's card goes, put down with its top left at (x, y) - where a
 * wire was let go, or Quick Add opened: there, where it is clear of the
 * page's sets, cards, structures, molecules and wires; else lower, half a
 * card at a time, as far as it must (`placeBelow`) - never over one, nor in
 * a conversation's frame but one round `within`. Its top left.
 */
export function placeCard(doc: WorkspaceDocument, x: number, y: number, within?: Pt): { x: number; y: number } {
  const f = placeBelow(doc, x, y, CARD_W, CARD_TALL, { card: true, ...(within ? { within } : {}) });
  return { x: f.x0, y: f.y1 };
}

/** What a step's card put down in the frame the point `within` lies in keeps clear of, by `placeCard`'s own rule, as boxes: a wire's points and a structure's atoms each a box of no size. */
export function cardKeepsOff(doc: WorkspaceDocument, within: Pt): Frame[] {
  const { frames, points } = takenOn(doc, { card: true, within });
  return [...frames, ...points.map((p) => ({ x0: p.x, x1: p.x, y0: p.y, y1: p.y }))];
}

/**
 * Where the card goes of a step added from an exit's port or a set, a wire
 * let go on empty space, the step chosen there (docs/WORKFLOWS.md, *A step
 * added from an exit*): where it was let go - the card's top left at (x, y),
 * so that the wire ends at its input - or, where the card would come within
 * `BETWEEN` of a set, a card, a structure, a molecule or a wire (counted as
 * tall as its words can draw it, `CARD_TALL`), at the nearest place that is
 * clear of all of them: searched outward from there in steps of `BETWEEN`,
 * ring by ring, in each ring straight down first, then right, then the rest
 * nearest first. The set the wire comes from is no hindrance where it is held
 * off the page (workflow/held), or the exit's - but where the chemist opened
 * it. `self`: what goes with the wire. Its top left; where no place within
 * the search is clear, lower (`placeBelow`), where there always is one.
 */
export function placeNearest(doc: WorkspaceDocument, x: number, y: number, self?: Self): { x: number; y: number } {
  const taken = takenOn(doc, { ...self, card: true, within: { x, y } }, { x0: x - NEAREST_RINGS * BETWEEN, x1: x + CARD_W + NEAREST_RINGS * BETWEEN });
  const at = (i: number, j: number) => frameAt(x + i * BETWEEN, y - j * BETWEEN, CARD_W, CARD_TALL);
  const free = (i: number, j: number) => clearIn(taken, at(i, j), false);
  for (let r = 0; r <= NEAREST_RINGS; r++) {
    const ring: [number, number][] = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r) ring.push([i, j]);
    // (straight down, then right, then the rest nearest first)
    const rank = ([i, j]: [number, number]) => (i === 0 && j > 0 ? 0 : j === 0 && i > 0 ? 1 : 2);
    ring.sort((p, q) => rank(p) - rank(q) || Math.hypot(...p) - Math.hypot(...q) || q[1] - p[1] || p[0] - q[0]);
    const hit = ring.find(([i, j]) => free(i, j));
    if (hit) {
      const f = at(hit[0], hit[1]);
      return { x: f.x0, y: f.y1 };
    }
  }
  const f = placeBelow(doc, x, y, CARD_W, CARD_TALL, { ...self, card: true });
  return { x: f.x0, y: f.y1 };
}

/** How many steps of `BETWEEN` out from where a wire was let go a card is looked for (`placeNearest`): about 7 cards' widths each way. */
const NEAREST_RINGS = 60;

/**
 * What goes with a wire out of set `from` as a card is put down for it
 * (`placeNearest`): a step's exit's set held off the page is no hindrance,
 * nor the molecules it holds; where the chemist opened it, its frame stays and
 * is kept clear of; a set the chemist made is kept clear of too.
 */
export function selfOfWire(doc: WorkspaceDocument, from: { set: number }): Self | undefined {
  const set = doc.sets?.find((b) => b.id === from.set);
  const step = set?.made ? doc.steps?.find((s) => s.id === set.made!.step) : undefined;
  if (!set?.made || !step) return undefined;
  return set.opened ? { step: step.id, exit: set.made.exit } : { set: set.id, molecules: new Set(setMembers(doc, set).molecules), step: step.id };
}

/**
 * How wide a step's result set may be and stay in its own column: from
 * where it goes (`placeFor`) to `BETWEEN` short of the next step's card to
 * the right in the same row - its card's height overlapping the step's -
 * so that the steps after it have their lines clear; none (Infinity) where
 * there is no such card.
 */
export function columnWidth(doc: WorkspaceDocument, step: { id: number; x: number; y: number; kind: StepKind }): number {
  const x = step.x + CARD_W + gapPast(step.kind);
  const next = (doc.steps ?? []).filter((s) => s.id !== step.id && s.x > step.x && s.y - cardHighOf(s.kind) < step.y && s.y > step.y - cardHighOf(step.kind)).map((s) => s.x);
  return next.length ? Math.min(...next) - BETWEEN - x : Infinity;
}
