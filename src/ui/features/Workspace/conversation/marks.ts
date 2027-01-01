/**
 * What a conversation puts and sets of the marks on a drawing (docs/CONVERSATIONS.md, *Arrows, words, numbers and colours*): an arrow
 * between atoms and an electron arrow put between things named; an orbital put on an atom or a bond, or at a place; words put on the
 * page, over or under a reaction arrow, or under a structure as its own; a scheme's compounds numbered; and, set where it is, a
 * colour, a highlight, a label bold, a reaction arrow's form, an arrow's heads and line, words written anew. Each ends in the call a
 * person's own gesture, menu or card ends in - `addLink`, `addPush`, `putOrbital`, `addCaption`, `numberCompounds`,
 * `colourTogether`, `colourParts`, `setLabelWeight`, `setArrowForm`, `updateLink`, `updatePush`, `updateCaption` - so that it holds
 * no drawing rule of its own.
 *
 * An arrow between atoms holds no meaning, and none is given or taken: what it says is in the chemist's words, if anywhere. Words
 * stay apart from the arrow they stand by: deleting or moving the arrow alone leaves them, as on the page. The workspace's style is
 * never changed: only single atoms, bonds, arrows and words in the frame are coloured.
 */
import { arrowsAsLaid, seenArrow, wordsAsLaid, wordsLaidAmong } from "../utils/arrowWords";
import { setArrowForm as arrowFormSet, type WorkspaceDocument } from "../document";
import type { ArrowFormPatch, Caption } from "../store/types";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { captionPlace, captionSet, stylesOf, wordsSet } from "../../../../lib/chem/captions";
import { labelSetOf } from "../../../../lib/chem/layout2d";
import { arrowReach, headsOf } from "../../../../lib/chem/arrowBranches";
import type { ArrowKind } from "../../../../lib/chem/reactionArrow";
import { readRef, refAtoms, refText, type Ref } from "../../../../lib/chem/reference";
import { endsTaken, isFree, type Relation } from "../../../../lib/chem/relation";
import { onBond, turnable, type OrbitalForm } from "../../../../lib/chem/orbitals";
import { styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import { labelWeightOf } from "../utils/labelWeight";
import { numberParts } from "../../../../lib/chem/compoundMentions";
import { notNumberedSaid, numberedFrom, schemeArrows } from "../utils/compoundNumbers";
import { foundTied, numberedAnew, numbersFound } from "../utils/numbersFound";
import type { NumberInWords } from "../utils/numbersLit";
import { captionBox, type Box } from "../utils/extent";
import { DRAFT_ORBITAL, freeOrbitalBox, newOrbital, orbitalPut, type OrbitalPut } from "../utils/orbitals";
import { freePlace, labelBoxes, labelledPart } from "../utils/freePlace";
import { refPageOf, updateLink as linkUpdated, type LinkPatch } from "../utils/relations";
import { belowItsName } from "../utils/nameFollows";
import { drawnStructureBox, tiedCaptionOf } from "../utils/tiedCaptions";
import { atomSaid, bondSaid, clearSpot, frameOf, makeSet, no, NO_ROOM, onPdf, pdfsCover, planSet, SET_EXAMPLE, SET_WHAT, taken, type Changed, type Lit, type PageCalls, type Planned, type SetPlan } from "./change";
import { notThere, outOfRoom, seenRelations, withArrowsGone } from "./deleteMoveTurn";
import { asSentence, theSaid } from "./said";
import { inScope, NOT_A_NAME, placingFrameOf, seenId, structureHolding, wordsSeen, type InScope, type Scope } from "./scope";
import { arrowFormSaid, laidRelations, NO_SUCH, relationMiddle, relationSaid, structureRead, wordsColour, type View3D } from "./tools";
import { makeView3d, planView3d, VIEW_EXAMPLES, VIEW_KEYS, type View3DPlan, type ViewKey } from "./view3d";

const LINK_EXAMPLE = '{"what": "arrow between atoms", "from": "atom:3", "to": "atom:11"}';
const PUSH_EXAMPLE = '{"what": "electron arrow", "from": "bond:7", "to": "atom:3"}';
const WORDS_EXAMPLE = '{"what": "words", "text": "attack", "at": {"x": 12, "y": 8}}';
const ORBITAL_EXAMPLE = '{"what": "orbital", "orbital": "p", "on": "atom:3"}';
const PI_EXAMPLE = '{"what": "orbital", "orbital": "pi", "on": "bond:7"}';
const NUMBER_EXAMPLE = '{"command": "number", "id": "arrow:2"}';

/** The most letters words put by a conversation hold. */
export const WORDS_MOST = 2000;

/** The highest number a scheme is numbered from. */
export const NUMBER_FROM_MOST = 9999;

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** The page's own size for words, and the letters they are set in: what words put down are measured by, as typed ones are. */
function sizesOf(d: WorkspaceDocument) {
  const style = styleOf(d.style);
  const opts = editorLayoutOptions(style);
  return { style, opts, set: labelSetOf(opts) };
}

// ---- put: an arrow between atoms, an electron arrow ----

/** An arrow between atoms or an electron arrow, planned: its two ends, and an electron arrow's head. */
export type RelationPlan = { kind: Relation["kind"]; from: Ref; to: Ref; half?: boolean };

type End = { end: Ref } | { refused: Planned<never> };

/**
 * One end of an arrow between atoms, as a name gives it: an atom of a structure in scope, or the H's written in its label where its
 * label writes any (`hInLabel`, as `read` gives it) - an H not written there is drawn first. Never a bond, a gap or a whole structure.
 */
function linkEnd(page: WorkspaceDocument, s: InScope, v: unknown): End {
  const name = str(v);
  const read = readRef(name);
  if ("problem" in read) return { refused: no(NOT_A_NAME, asSentence(read.problem), LINK_EXAMPLE) };
  const r = read.ref;
  if (!("atom" in r)) return { refused: no("An arrow between atoms ends on atoms", `Name an atom, or the H's written in its label, as atom:12/h - not ${name.slice(0, 40)}`, LINK_EXAMPLE) };
  const holding = structureHolding(s, r.atom);
  if (holding === undefined) return { refused: notThere(name.slice(0, 60), LINK_EXAMPLE) };
  if (r.h) {
    // (the H's its label writes, where it writes any: as the person ends an arrow on the H of an OH)
    const atoms = (structureRead(page, holding, s.structureAtoms.get(holding)!, s).atoms ?? []) as { ref: string; hInLabel?: string }[];
    if (!atoms.some((a) => a.hInLabel === name)) return { refused: no("No H is written there to end on: draw the H first", `${refText({ atom: r.atom })}'s label writes no H`, LINK_EXAMPLE) };
  }
  return { end: r };
}

/** One end of an electron arrow: an atom, a bond, or the gap between two atoms, of structures in scope. */
function pushEnd(page: WorkspaceDocument, s: InScope, v: unknown): End {
  const name = str(v);
  const read = readRef(name);
  if ("problem" in read) return { refused: no(NOT_A_NAME, asSentence(read.problem), PUSH_EXAMPLE) };
  const r = read.ref;
  if (!(("atom" in r && !r.h) || "bond" in r || "gap" in r)) return { refused: no("An electron arrow goes from and to an atom, a bond or the gap between two atoms", `Name one, as atom:12, bond:7 or gap:3-9 - not ${name.slice(0, 40)}`, PUSH_EXAMPLE) };
  const atoms = refAtoms(r, refPageOf(page.model));
  if (!atoms?.length || atoms.some((a) => structureHolding(s, a) === undefined)) return { refused: notThere(name.slice(0, 60), PUSH_EXAMPLE) };
  return { end: r };
}

/** `put` an arrow between atoms planned: both ends named, in structures in scope, two atoms - not one and the H's in its label. */
export function planLink(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<RelationPlan> {
  const s = inScope(page, scope);
  const from = linkEnd(page, s, args.from);
  if ("refused" in from) return from.refused;
  const to = linkEnd(page, s, args.to);
  if ("refused" in to) return to.refused;
  if (!endsTaken("link", [from.end, to.end])) return no("An arrow between atoms joins two atoms", "Name two atoms, not one twice", LINK_EXAMPLE);
  return { ok: true, plan: { kind: "link", from: from.end, to: to.end } };
}

/** `put` an electron arrow planned: from and to things named, in structures in scope, not the same; its head full or a fishhook. */
export function planPush(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<RelationPlan> {
  const s = inScope(page, scope);
  const from = pushEnd(page, s, args.from);
  if ("refused" in from) return from.refused;
  const to = pushEnd(page, s, args.to);
  if ("refused" in to) return to.refused;
  if (!endsTaken("electrons", [from.end, to.end])) return no("An electron arrow goes from one thing to another", "Name two things, not one twice", PUSH_EXAMPLE);
  return { ok: true, plan: { kind: "electrons", from: from.end, to: to.end, half: args.head === "fishhook" } };
}

/** The arrow put down, as the person draws one: its name, kind and ends, and where its middle is laid. Lit till kept or discarded. */
export function makeRelation(d: () => WorkspaceDocument, calls: PageCalls, p: RelationPlan): Changed {
  const id = p.kind === "link" ? calls.addLink(p.from, p.to) : calls.addPush(p.from, p.to, !!p.half);
  return drawnNow(d(), id);
}

/** What a relation just put on the page answers: what it is, by its name, and where its middle is laid - one free on the page, by its place alone. Lit till kept or discarded. */
function drawnNow(d: WorkspaceDocument, id: number | null): Changed {
  const r = d.relations?.find((x) => x.id === id);
  if (id == null || !r) return { ok: false, why: "It could not be drawn" };
  const { ref, ...said } = relationSaid(r);
  const middle = isFree(r) ? undefined : relationMiddle(d, id);
  return { ok: true, value: { id: ref, ...said, ...(middle ? { middle } : {}) }, lit: { atoms: [], bonds: [], relations: [id] } };
}

// ---- put: an orbital ----

/** An orbital put down, planned: which, and where - on an atom or a bond, or at a place of the page. */
export type OrbitalPlan = { form: OrbitalForm; to: OrbitalPut };

/**
 * `put` an orbital planned: on an atom or a bond of a structure in scope, as Quick Add's lets it go there - an atom's on an atom, a
 * bond's on a bond, turned as Meno lays it; at a place given, by itself, exactly there; or, neither given, where there is room. The
 * way it points, its size and its phases swapped, where they are given. Free on the page, always whole inside the frame - else
 * refused, nothing put; one on an atom or a bond is held to it as all a change draws is (conversation/reach `leftRoom`).
 */
export function planOrbital(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<OrbitalPlan> {
  const form = args.orbital as OrbitalForm;
  if (args.on !== undefined && args.at !== undefined) return no("Say one place for the orbital", 'Give "on", an atom or a bond, or "at", a place - or neither, and it goes where there is room', ORBITAL_EXAMPLE);
  if (args.way !== undefined && !turnable(form, args.on === undefined))
    return no(form === "s" ? "An s orbital is round: it points no way" : "An orbital on a bond lies along it", 'Leave "way" out', form === "s" ? '{"what": "orbital", "orbital": "s", "on": "atom:3"}' : PI_EXAMPLE);
  const how = {
    ...(args.way !== undefined ? { way: args.way as number } : {}),
    ...(args.size !== undefined ? { size: args.size as number } : {}),
    ...(args.swapped !== undefined ? { swapped: args.swapped as boolean } : {}),
  };
  if (args.on !== undefined) {
    const example = onBond(form) ? PI_EXAMPLE : ORBITAL_EXAMPLE;
    const name = str(args.on);
    const read = readRef(name);
    if ("problem" in read) return no("Not a name", read.problem, example);
    const r = read.ref;
    if (!(onBond(form) ? "bond" in r : "atom" in r && !r.h)) return no(`${/^s(p\d?)?$/.test(form) ? "An" : "A"} ${form} orbital goes on ${onBond(form) ? "a bond" : "an atom"}`, `Name one - not ${name.slice(0, 40)}`, example);
    const s = inScope(page, scope);
    const atoms = refAtoms(r, refPageOf(page.model));
    if (!atoms?.length || atoms.some((a) => structureHolding(s, a) === undefined)) return notThere(name.slice(0, 60), example);
    return { ok: true, plan: { form, to: { on: r, ...how } } };
  }
  /** The box it is drawn in, its middle at a point. */
  const boxAt = (at: { x: number; y: number }): Box => {
    const { orbital } = orbitalPut({ model: page.model, relations: page.relations ?? [] }, newOrbital(form, DRAFT_ORBITAL), { at, ...how })!;
    return isFree(orbital) ? freeOrbitalBox(orbital) : { x0: at.x, y0: at.y, x1: at.x, y1: at.y };
  };
  if (args.at === undefined) {
    const b = boxAt({ x: 0, y: 0 });
    const spot = clearSpot(page, frameOf(page, scope), b.x1 - b.x0, b.y1 - b.y0);
    if (!spot.clear) return { ok: false, why: NO_ROOM };
    return { ok: true, plan: { form, to: { at: { x: spot.at.x - (b.x0 + b.x1) / 2, y: spot.at.y - (b.y0 + b.y1) / 2 }, ...how } } };
  }
  const { x, y } = args.at as Record<string, unknown>;
  const example = '{"what": "orbital", "orbital": "p", "at": {"x": 12, "y": 8}}';
  if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return no("Give the place as two numbers", 'Say "x" and "y" as read gives places', example);
  const b = boxAt({ x, y });
  return outOfRoom<OrbitalPlan>(scope, [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }], example, "put down") ?? { ok: true, plan: { form, to: { at: { x, y }, ...how } } };
}

/** The orbital put down, as Quick Add's icon puts one: its name, what it is on or where it lies, and how. Lit till kept or discarded. */
export function makeOrbital(d: () => WorkspaceDocument, calls: PageCalls, p: OrbitalPlan): Changed {
  const id = calls.putOrbital(p.form, p.to);
  return drawnNow(d(), id);
}

// ---- put: words ----

/** Words put down, planned: what they say, where their middle goes, and the arrow they are over, or the structure they belong to. */
export type WordsPlan = { text: string; x: number; y: number; arrow?: number; of?: number };

const halves = (r: { halfW: number; halfH: number }) => ({ halfW: r.halfW, halfH: r.halfH });

/** What words are kept clear of where they are put at a place: each bond's line, each label, each arrow, "+" and words, and what else lies there. */
function drawnBoxes(d: WorkspaceDocument): Box[] {
  const { style, opts } = sizesOf(d);
  const out: Box[] = [];
  const at = new Map(d.model.atoms.map((a) => [a.id, a]));
  const pad = NOMINAL_BOND_LENGTH * 0.08;
  // (a bond's line in four short pieces: a slanting line's box is not the room beside it)
  for (const b of d.model.bonds) {
    const p = at.get(b.a);
    const q = at.get(b.b);
    if (!p || !q) continue;
    for (let k = 0; k < 4; k++) {
      const u = { x: p.x + ((q.x - p.x) * k) / 4, y: p.y + ((q.y - p.y) * k) / 4 };
      const v = { x: p.x + ((q.x - p.x) * (k + 1)) / 4, y: p.y + ((q.y - p.y) * (k + 1)) / 4 };
      out.push({ x0: Math.min(u.x, v.x) - pad, y0: Math.min(u.y, v.y) - pad, x1: Math.max(u.x, v.x) + pad, y1: Math.max(u.y, v.y) + pad });
    }
  }
  for (const a of d.model.atoms) out.push({ x0: a.x - pad, y0: a.y - pad, x1: a.x + pad, y1: a.y + pad });
  out.push(...labelBoxes(labelledPart(d.model), style));
  for (const a of arrowsAsLaid(d, opts)) {
    const pts = arrowReach(a);
    out.push({ x0: Math.min(...pts.map((q) => q.x)) - pad, y0: Math.min(...pts.map((q) => q.y)) - pad, x1: Math.max(...pts.map((q) => q.x)) + pad, y1: Math.max(...pts.map((q) => q.y)) + pad });
  }
  const r = opts.fontPx / 2;
  for (const p of d.pluses) out.push({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r });
  for (const c of wordsAsLaid(d, opts)) out.push(captionBox(c, opts));
  // (the arrows between atoms and electron arrows, along their curves)
  for (const pts of laidRelations(d).values()) for (const q of pts) out.push({ x0: q.x - pad, y0: q.y - pad, x1: q.x + pad, y1: q.y + pad });
  // (and what else lies there - a sheet, a picture, a step, a molecule in 3D - by where it stands, as a thing put down is kept clear of it; a PDF by all it covers)
  const m = 1.5;
  const drawn = new Set<object>([...d.model.atoms, ...d.arrows, ...d.pluses, ...(d.captions ?? [])]);
  for (const q of taken(d)) if (!drawn.has(q)) out.push({ x0: q.x - m, y0: q.y - m, x1: q.x + m, y1: q.y + m });
  out.push(...pdfsCover(d));
  return out;
}

/** A box's being wholly inside a frame. */
const within = (b: Box, f: Box) => b.x0 >= f.x0 && b.x1 <= f.x1 && b.y0 >= f.y0 && b.y1 <= f.y1;

/** The frame words must lie in: the conversation's, its card's room aside - none for one of the whole page. */
const wordsFrame = (scope: Scope): Box | null => ("frame" in scope && scope.frame ? placingFrameOf(scope.frame) : null);

/**
 * `put` words planned: what they say, and where - over or under a reaction arrow in scope, as words typed by it are put there
 * (lib/chem/captions `captionPlace`); under a structure in scope as its own, as *Add text* puts them; near a place given, at the
 * nearest point clear of the drawing; or, none given, where there is room. Always inside the frame - else refused, nothing put.
 */
export function planWords(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<WordsPlan> {
  const text = str(args.text).replace(/\r\n?/g, "\n").trim();
  if (!text) return no("Give the words", 'Say what they are in "text"', WORDS_EXAMPLE);
  const places = (["at", "over", "under", "of"] as const).filter((k) => args[k] !== undefined);
  if (places.length > 1) return no("Say one place for the words", 'Give one of "at", "over", "under" or "of" - or none, and they go where there is room', WORDS_EXAMPLE);
  const s = inScope(page, scope);
  const { opts, set } = sizesOf(page);
  const r = captionSet(text, 0, 0, opts.fontPx, set);
  const half = { w: r.halfW, h: r.halfH };
  const frame = wordsFrame(scope);
  const box = (x: number, y: number): Box => ({ x0: x - half.w, y0: y - half.h, x1: x + half.w, y1: y + half.h });
  const inside = (x: number, y: number) => !frame || within(box(x, y), frame);
  const place = places[0];
  if (place === "over" || place === "under") {
    const name = str(args[place]);
    const read = readRef(name);
    const id = "problem" in read || !("thing" in read.ref) || read.ref.thing !== "arrow" ? null : read.ref.id;
    if (id == null) return no("Words go over or under a reaction arrow", `Name one, as arrow:2 - not ${name.slice(0, 40)}`, '{"what": "words", "text": "NaH, THF", "over": "arrow:2"}');
    if (!s.arrow.includes(id)) return notThere(name.slice(0, 60), '{"what": "words", "text": "NaH, THF", "over": "arrow:2"}');
    const a = page.arrows.find((x) => x.id === id)!;
    // (which of its heads they are for is not said by the arrow's name)
    if (headsOf(a) > 1) return no("That arrow has several heads, and words go by one of them", "Put them at a place, over the line to the head they are for", WORDS_EXAMPLE);
    // (on the side asked: over it, the side up the page - an upright arrow's left - under it the other)
    const nx = -Math.sin(a.angle);
    const ny = Math.cos(a.angle);
    const up = ny > 1e-9 || (Math.abs(ny) <= 1e-9 && nx < 0) ? 1 : -1;
    const side = place === "over" ? up : -up;
    const others = (page.captions ?? []).map((c) => ({ ...c, ...halves(wordsSet(c, opts, set)) }));
    const at = captionPlace({ x: a.x + nx * side * 1e-3, y: a.y + ny * side * 1e-3 }, half, [a], opts.fontPx, others);
    // (nor on a PDF, laid as they will be: in lines, where they are too long for the room there)
    const lies = captionBox(wordsLaidAmong(page, { id: -1, text, x: at.x, y: at.y, arrow: id }, opts), opts);
    if (at.arrow !== id || onPdf(page, lies)) return no("There is no room by that arrow for those words", "Put them at a place instead", WORDS_EXAMPLE);
    if (frame && !within(lies, frame)) return { ok: false, why: NO_ROOM };
    return { ok: true, plan: { text, x: at.x, y: at.y, arrow: id } };
  }
  if (place === "of") {
    const name = str(args.of);
    const read = readRef(name);
    const atom = "problem" in read ? null : "structure" in read.ref ? read.ref.structure : "atom" in read.ref && !read.ref.h ? read.ref.atom : null;
    if (atom == null) return no("Words belong to a structure", `Name one, as structure:12 - not ${name.slice(0, 40)}`, '{"what": "words", "text": "crude", "of": "structure:12"}');
    const holding = structureHolding(s, atom);
    if (holding === undefined) return notThere(name.slice(0, 60), '{"what": "words", "text": "crude", "of": "structure:12"}');
    const tied = tiedCaptionOf(page, { atom: holding });
    if (tied)
      return no(
        `${tied.number ? "That structure has its number under it" : "That structure has its words already"}: nothing was changed`,
        `Write them anew instead, as ${seenId("caption", tied.id)}`,
        `{"command": "set", "id": "${seenId("caption", tied.id)}", "text": "..."}`,
      );
    // (its middle across, a line's height under it: as *Add text* opens them under a structure)
    const b = drawnStructureBox(page.model, new Set(s.structureAtoms.get(holding)!), page.style);
    if (!b) return notThere(name.slice(0, 60), '{"what": "words", "text": "crude", "of": "structure:12"}');
    const at = { x: (b.x0 + b.x1) / 2, y: belowItsName(page, holding, b.y0) - opts.fontPx };
    if (!inside(at.x, at.y) || onPdf(page, box(at.x, at.y))) return { ok: false, why: NO_ROOM };
    return { ok: true, plan: { text, ...at, of: holding } };
  }
  if (place === "at") {
    const at = args.at as Record<string, unknown>;
    const x = at?.x;
    const y = at?.y;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return no("Give the place as two numbers", 'Say "x" and "y" as read gives places', WORDS_EXAMPLE);
    if (frame && !(x >= frame.x0 && x <= frame.x1 && y >= frame.y0 && y <= frame.y1)) return no("That place lies outside the frame", "Give a place inside it, as read gives places", WORDS_EXAMPLE);
    // (by the line to one of the heads of an arrow with several: over it or under it there, as words put down by it go - which head, its place says)
    const branched = page.arrows.filter((a) => s.arrow.includes(a.id) && headsOf(a) > 1);
    if (branched.length) {
      const others = (page.captions ?? []).map((c) => ({ ...c, ...halves(wordsSet(c, opts, set)) }));
      const by = captionPlace({ x, y }, half, branched, opts.fontPx, others, seenArrow(page, opts));
      const lies = by.arrow == null ? null : captionBox(wordsLaidAmong(page, { id: -1, text, x: by.x, y: by.y, arrow: by.arrow }, opts), opts);
      if (lies && !onPdf(page, lies) && (!frame || within(lies, frame))) return { ok: true, plan: { text, x: by.x, y: by.y, arrow: by.arrow } };
    }
    // (the nearest point clear of what is drawn - the frame's edges kept, as walls)
    const there = drawnBoxes(page);
    if (frame) {
      const far = 1e6;
      there.push({ x0: -far, y0: -far, x1: frame.x0, y1: far }, { x0: frame.x1, y0: -far, x1: far, y1: far }, { x0: -far, y0: -far, x1: far, y1: frame.y0 }, { x0: -far, y0: frame.y1, x1: far, y1: far });
    }
    const step = NOMINAL_BOND_LENGTH / 6;
    const gap = NOMINAL_BOND_LENGTH / 12;
    const foot = { x0: -half.w, y0: -half.h, x1: half.w, y1: half.h };
    const clear = (p: { x: number; y: number }) => {
      const b = box(p.x, p.y);
      return inside(p.x, p.y) && there.every((o) => o.x1 <= b.x0 - gap || o.x0 >= b.x1 + gap || o.y1 <= b.y0 - gap || o.y0 >= b.y1 + gap);
    };
    // (looked for about the place; where that lies well inside a page of a PDF, about the points just off its four sides too)
    const off = pdfsCover(page).flatMap((o) =>
      x > o.x0 && x < o.x1 && y > o.y0 && y < o.y1
        ? [{ x: o.x1 + gap + half.w, y }, { x: o.x0 - gap - half.w, y }, { x, y: o.y0 - gap - half.h }, { x, y: o.y1 + gap + half.h }]
        : [],
    );
    const far = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - y);
    const p = [{ x, y }, ...off].map((q) => freePlace(there, foot, q, step, gap, 30)).filter(clear).sort((a, b) => far(a) - far(b))[0];
    if (!p) return { ok: false, why: NO_ROOM };
    return { ok: true, plan: { text, x: p.x, y: p.y } };
  }
  const spot = clearSpot(page, frameOf(page, scope), 2 * half.w, 2 * half.h);
  if (!spot.clear) return { ok: false, why: NO_ROOM };
  return { ok: true, plan: { text, ...spot.at } };
}

/** The words put down as typed ones are: their name and where they stand, and what they are over or belong to. Lit till kept or discarded. */
export function makeWords(d: () => WorkspaceDocument, calls: PageCalls, p: WordsPlan): Changed {
  const id = calls.addCaption(p.text, p.x, p.y, p.arrow, undefined, undefined, undefined, p.of != null ? { of: { atom: p.of } } : undefined);
  const c = d().captions?.find((x) => x.id === id);
  if (!c) return { ok: false, why: "They could not be put down" };
  const at = (v: number) => Math.round(v * 100) / 100;
  return {
    ok: true,
    value: { id: seenId("caption", id), x: at(c.x), y: at(c.y), ...(c.arrow != null ? { over: seenId("arrow", c.arrow) } : {}), ...(p.of != null ? { of: seenId("structure", p.of) } : {}) },
    lit: { atoms: [], bonds: [], captions: [id] },
  };
}

// ---- change number: a scheme's compounds numbered ----

/** A scheme numbered, planned: its arrows, by id, the number it starts at, and the numbers in words tied to its compounds first. */
export type NumberPlan = { arrows: number[]; from: number; tie: NumberInWords[] };

/** The numbers in words in scope that read as the compounds of the scheme of `arrows` and are not tied. */
const readIn = (page: WorkspaceDocument, s: InScope, arrows: number[]) => numbersFound(page, arrows).filter((m) => s.caption.includes(m.caption));

/**
 * `number` planned, as *Number compounds* numbers a scheme: the scheme of the reaction arrow named - it and those joined to it by a
 * compound they share - its compounds numbered in reading order from `from`, else from the number it was numbered from. All of it
 * must lie in the frame, and the numbers fit there; refused where it would change nothing. With `tie`, the numbers in words in the
 * frame that read as theirs are tied first, as *Tie them* ties them.
 */
export function planNumber(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>): Planned<NumberPlan> {
  const name = str(args.id);
  const read = readRef(name);
  const id = "problem" in read || !("thing" in read.ref) || read.ref.thing !== "arrow" ? null : read.ref.id;
  if (id == null) return no("Compounds are numbered by a scheme's reaction arrow", `Name one, as arrow:2 - not ${name.slice(0, 40)}`, NUMBER_EXAMPLE);
  const s = inScope(page, scope);
  if (!s.arrow.includes(id)) return notThere(name.slice(0, 60), NUMBER_EXAMPLE);
  const arrows = schemeArrows(page, id, new Set());
  if (!arrows.length) return no("There are no compounds to number by that arrow", "A reaction arrow with a structure at its tail or past its point is numbered - not a line with no head, nor one with a head at both ends", NUMBER_EXAMPLE);
  if (arrows.some((a) => !s.arrow.includes(a))) return no("That scheme reaches past the frame: nothing was numbered", "Ask the person to make the frame larger, or to number it themselves", NUMBER_EXAMPLE);
  const from = typeof args.from === "number" ? args.from : numberedFrom(page, arrows);
  const tie = args.tie === true ? readIn(page, s, arrows) : [];
  const after = numberedAnew(foundTied(page, tie), arrows, from);
  if (after === page) return no("The compounds are numbered so already: nothing was changed", "", NUMBER_EXAMPLE);
  // (each number that comes or changes on a structure in the frame, and itself in it: nothing written past the frame, nor on a PDF)
  const frame = wordsFrame(scope);
  const { opts } = sizesOf(page);
  for (const c of after.captions ?? []) {
    const was = page.captions?.find((x) => x.id === c.id);
    if (was && was.text === c.text) continue;
    if (c.of && "atom" in c.of && structureHolding(s, c.of.atom) === undefined) return no("That scheme reaches past the frame: nothing was numbered", "Ask the person to make the frame larger, or to number it themselves", NUMBER_EXAMPLE);
    if ((frame && !within(captionBox(c, opts), frame)) || onPdf(page, captionBox(c, opts))) return { ok: false, why: NO_ROOM };
  }
  return { ok: true, plan: { arrows, from, tie } };
}

/** The scheme numbered as *Number compounds* numbers it: each structure by name with its number now, and the words it is. Lit till kept or discarded. */
export function makeNumber(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: NumberPlan): Changed {
  const before = d();
  if (p.tie.length) calls.tieFound(p.tie);
  calls.numberCompounds(p.arrows, p.from);
  const now = d();
  if (now === before) return { ok: false, why: "They could not be numbered" };
  const s = inScope(now, scope);
  const numbers = (now.captions ?? []).filter((c) => c.number && c.of && "atom" in c.of && structureHolding(s, c.of.atom) !== undefined);
  const changed = numbers.filter((c) => before.captions?.find((x) => x.id === c.id)?.text !== c.text).map((c) => c.id);
  const numbered = numbers
    .map((c) => ({ structure: seenId("structure", structureHolding(s, (c.of as { atom: number }).atom)!), number: c.text, words: seenId("caption", c.id) }))
    .sort((a, b) => (numberParts(a.number)?.digits ?? 1e9) - (numberParts(b.number)?.digits ?? 1e9) || a.number.localeCompare(b.number));
  // (and the compounds that have none, with why)
  const without = notNumberedSaid(now, p.arrows);
  // (the numbers in words tied, or that read as theirs and are not: by the words, and the letters there as they were)
  const named = (its: readonly NumberInWords[], page: WorkspaceDocument) =>
    its.map((m) => ({ words: seenId("caption", m.caption), letters: page.captions!.find((c) => c.id === m.caption)!.text.slice(m.from, m.to), structure: seenId("structure", structureHolding(s, m.of) ?? m.of) }));
  const read = named(readIn(now, s, p.arrows), now);
  const tied = named(p.tie, before);
  return {
    ok: true,
    value: { numbered, ...(without ? { without } : {}), ...(tied.length ? { tied } : {}), ...(read.length ? { read } : {}) },
    lit: { atoms: [], bonds: [], captions: [...new Set([...changed, ...p.tie.map((m) => m.caption)])] },
  };
}

// ---- change set: colours, arrows' forms, words written anew ----

/**
 * What `set` sets of a mark, besides what it sets of an atom, bond or step (conversation/change `SET_WHAT`), and on what: a colour on
 * an atom, a bond, a whole structure, an arrow of any kind and words; a highlight on an atom, a bond or a structure; a reaction
 * arrow's kind and line; an equilibrium's lengths; whether an atom's label is bold, or a structure's labels; an arrow's heads and how
 * they are drawn, and whether its line is dashed; words written anew.
 */
export const MARK_ON = {
  colour: "an atom, a bond, a structure, an arrow, an orbital or words",
  highlight: "an atom, a bond or a structure",
  bold: "an atom or a structure",
  kind: "a reaction arrow",
  heads: "a reaction arrow or an arrow between atoms",
  head: "an arrow between atoms or an electron arrow",
  line: "a reaction arrow",
  lengths: "an equilibrium arrow",
  dash: "a reaction arrow or an arrow between atoms",
  text: "words",
} as const;
export type MarkKey = keyof typeof MARK_ON;
export const MARK_KEYS = Object.keys(MARK_ON) as MarkKey[];

/** A reaction arrow's kinds, by the words its menu names them in (lowercase): the kind each is - a plain reaction arrow none. */
export const ARROW_KINDS: Readonly<Record<string, ArrowKind | null>> = { "reaction arrow": null, equilibrium: "equilibrium", retrosynthetic: "retrosynthetic", "no reaction": "noReaction", dipole: "dipole" };

/** Which ends of an arrow between atoms have a head, by the words its menu names them in. */
export const LINK_HEADS: Readonly<Record<string, readonly [boolean, boolean]>> = { "at both ends": [true, true], "at the first end": [true, false], "at the second end": [false, true], none: [false, false] };

/** A reaction arrow's heads, by its menu's words: one or two; an equilibrium's half or full. */
const ARROW_HEADS: Readonly<Record<string, ArrowFormPatch>> = { "at the end": { heads: 1 }, "at both ends": { heads: 2 }, half: { full: false }, full: { full: true } };

/** Every word `heads` may be: a reaction arrow's and an arrow between atoms'. */
export const HEADS_WORDS = [...new Set([...Object.keys(ARROW_HEADS), ...Object.keys(LINK_HEADS)])];

/** How an arrow's head may be drawn: an arrow between atoms' open or filled, an electron arrow's full or a fishhook. */
export const HEAD_WORDS = ["open", "filled", "full", "fishhook"] as const;

/** Which of an equilibrium's two lines is the longer, by its menu's words. */
export const ARROW_LENGTHS: Readonly<Record<string, NonNullable<ArrowFormPatch["longer"]>>> = { even: "even", "forward longer": "forward", "backward longer": "backward" };

/** How heavy a reaction arrow's line may be. */
export const LINE_WORDS = ["thin", "regular", "thick"] as const;

const COLOUR = /^#[0-9a-f]{6}$/;

/** What `set` will do of a mark, planned: through which of the page's calls, on what, and what is lit. */
export type MarkPlan =
  | { key: "colour"; name: string; color: string | null; parts: { atoms: number[]; bonds: number[]; pushes: number[]; words: number[]; arrows: number[] } }
  | { key: "highlight"; name: string; color: string | null; atoms: number[]; bonds: number[] }
  | { key: "bold"; name: string; bold: boolean; atoms: number[] }
  | { key: "arrow"; name: string; id: number; patch: ArrowFormPatch }
  | { key: "link"; name: string; id: number; patch: LinkPatch }
  | { key: "push"; name: string; id: number; half: boolean }
  | { key: "text"; name: string; id: number; text: string };

/** What a name names among what a mark is set on: an atom, a bond, a structure, a reaction arrow, an arrow between atoms or electron arrow, words. */
type Named =
  | { kind: "atom"; id: number }
  | { kind: "bond"; id: number }
  | { kind: "structure"; id: number; atoms: number[] }
  | { kind: "arrow"; id: number }
  | { kind: "relation"; id: number; relation: Relation }
  | { kind: "caption"; id: number; caption: Caption };

const KIND_SAID: Record<Named["kind"], string> = { atom: "an atom", bond: "a bond", structure: "a structure", arrow: "a reaction arrow", relation: "an arrow", caption: "words" };

/** The thing a mark is set on, as a refusal says it to the person: an atom or a bond by what is drawn there, any other by its kind. */
function namedSaid(page: WorkspaceDocument, n: Named): string {
  const atom = n.kind === "atom" ? page.model.atoms.find((a) => a.id === n.id) : undefined;
  const bond = n.kind === "bond" ? page.model.bonds.find((b) => b.id === n.id) : undefined;
  return atom ? atomSaid(atom) : bond ? bondSaid(page.model, bond) : theSaid(n.kind);
}

/** A name read as a mark is set on it, in scope - or why not, as every tool answers a name not there. */
function namedIn(page: WorkspaceDocument, s: InScope, name: string, example: string): Named | { refused: Planned<never> } {
  const read = readRef(name);
  if ("problem" in read) return { refused: no(NOT_A_NAME, asSentence(read.problem), example) };
  const r = read.ref;
  // (as set answers any name not there: the same words, whatever it is)
  const gone = { refused: { ok: false as const, why: NO_SUCH } };
  if ("atom" in r) {
    if (r.h) return { refused: no("The H's written in a label are set with their atom", `Set it on ${refText({ atom: r.atom })}`, example) };
    return structureHolding(s, r.atom) === undefined ? gone : { kind: "atom", id: r.atom };
  }
  if ("bond" in r) {
    const b = page.model.bonds.find((x) => x.id === r.bond);
    return !b || structureHolding(s, b.a) === undefined || structureHolding(s, b.b) === undefined ? gone : { kind: "bond", id: r.bond };
  }
  if ("structure" in r) {
    const holding = structureHolding(s, r.structure);
    return holding === undefined ? gone : { kind: "structure", id: holding, atoms: s.structureAtoms.get(holding)! };
  }
  if ("thing" in r && r.thing === "arrow") return s.arrow.includes(r.id) ? { kind: "arrow", id: r.id } : gone;
  if ("thing" in r && r.thing === "relation") {
    const relation = seenRelations(page, s).get(r.id);
    return relation ? { kind: "relation", id: r.id, relation } : gone;
  }
  if ("thing" in r && r.thing === "caption") {
    const caption = wordsSeen(page, s, r.id) ? page.captions?.find((c) => c.id === r.id) : undefined;
    return caption ? { kind: "caption", id: r.id, caption } : gone;
  }
  return { refused: no("Only an atom, a bond, a structure, an arrow, an orbital or words are set so", "Name one as read gives it", example) };
}

/** A call that works for each key: what a refusal about it ends with. */
export const MARK_EXAMPLES: Readonly<Record<MarkKey, string>> = {
  colour: '{"command": "set", "id": "atom:3", "colour": "#317689"}',
  highlight: '{"command": "set", "id": "structure:12", "highlight": "#b2d9e4"}',
  kind: '{"command": "set", "id": "arrow:2", "kind": "equilibrium"}',
  heads: '{"command": "set", "id": "relation:5", "heads": "at the second end"}',
  head: '{"command": "set", "id": "relation:5", "head": "filled"}',
  bold: '{"command": "set", "id": "atom:12", "bold": true}',
  line: '{"command": "set", "id": "arrow:2", "line": "thick"}',
  lengths: '{"command": "set", "id": "arrow:2", "lengths": "forward longer"}',
  dash: '{"command": "set", "id": "arrow:2", "dash": true}',
  text: '{"command": "set", "id": "caption:4", "text": "NaH, THF"}',
};

/**
 * A mark's `set` planned: the thing named, in scope, and the one thing set of it, checked as its menu or card offers it - a colour as
 * #rrggbb or "none"; a reaction arrow's kind, heads, lengths and line by its menu's words; an arrow between atoms' heads and head; an electron
 * arrow's head - and refused where it would change nothing.
 */
export function planMark(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, key: MarkKey): Planned<MarkPlan> {
  const example = MARK_EXAMPLES[key];
  const name = str(args.id);
  const s = inScope(page, scope);
  const n = namedIn(page, s, name, example);
  if ("refused" in n) return n.refused;
  const wrong = () => no<never>(`"${key}" is set on ${MARK_ON[key]}, not on ${n.kind === "relation" && n.relation.kind === "orbital" ? "an orbital" : KIND_SAID[n.kind]}`, "Name one as read gives it", example);
  const already = { ok: false as const, why: `${asSentence(namedSaid(page, n))} ${n.kind === "caption" ? "are" : "is"} so already: nothing was changed` };
  if (key === "colour" || key === "highlight") {
    const v = str(args[key]).trim().toLowerCase();
    if (v !== "none" && !COLOUR.test(v)) return no(`A colour is given as #rrggbb, or "none"`, `Not ${str(args[key]).slice(0, 20)}`, example);
    const color = v === "none" ? null : v;
    const atoms = n.kind === "atom" ? [n.id] : n.kind === "structure" ? n.atoms : [];
    const mine = new Set(atoms);
    const bonds = n.kind === "bond" ? [n.id] : n.kind === "structure" ? page.model.bonds.filter((b) => mine.has(b.a) && mine.has(b.b)).map((b) => b.id) : [];
    if (key === "highlight") {
      if (n.kind !== "atom" && n.kind !== "bond" && n.kind !== "structure") return wrong();
      const had = [...page.model.atoms.filter((a) => mine.has(a.id)), ...page.model.bonds.filter((b) => bonds.includes(b.id))].map((x) => x.highlight ?? null);
      if (had.every((h) => h === color)) return already;
      return { ok: true, plan: { key, name, color, atoms, bonds } };
    }
    const parts = { atoms, bonds, pushes: n.kind === "relation" ? [n.id] : [], words: n.kind === "caption" ? [n.id] : [], arrows: n.kind === "arrow" ? [n.id] : [] };
    const had = [
      ...page.model.atoms.filter((a) => mine.has(a.id)).map((a) => a.color ?? null),
      ...page.model.bonds.filter((b) => bonds.includes(b.id)).map((b) => b.color ?? null),
      ...(n.kind === "relation" ? [n.relation.color ?? null] : []),
      ...(n.kind === "arrow" ? [page.arrows.find((a) => a.id === n.id)?.color ?? null] : []),
      ...(n.kind === "caption" ? stylesOf(n.caption.text.length, n.caption.marks).map((st) => st?.color ?? null) : []),
    ];
    if (had.every((h) => h === color)) return already;
    return { ok: true, plan: { key, name, color, parts } };
  }
  if (key === "bold") {
    if (n.kind !== "atom" && n.kind !== "structure") return wrong();
    const atoms = n.kind === "atom" ? [n.id] : n.atoms;
    // (as its menu's Label weight offers it: utils/labelWeight)
    const now = labelWeightOf(page.model, new Set(atoms), editorLayoutOptions(styleOf(page.style)));
    if (!now) return no(`${name.slice(0, 40)} has no label to make bold`, "Name an atom whose label is drawn, as read gives it", example);
    const bold = args.bold === true;
    if (now.bold === bold) return already;
    return { ok: true, plan: { key, name, bold, atoms } };
  }
  if (key === "text") {
    if (n.kind !== "caption") return wrong();
    const text = str(args.text).replace(/\r\n?/g, "\n").trim();
    if (!text) return no("Give the words", "Delete words with delete instead", example);
    if (text === n.caption.text) return already;
    return { ok: true, plan: { key, name, id: n.id, text } };
  }
  // (an arrow's form: a reaction arrow's through its menu's form, an arrow between atoms' and an electron arrow's through theirs)
  const v = args[key];
  if (n.kind === "arrow") {
    const a = page.arrows.find((x) => x.id === n.id)!;
    let patch: ArrowFormPatch;
    if ((key === "kind" || key === "heads") && headsOf(a) > 1) return no(`An arrow with several heads on branches keeps its ${key}`, "Its colour, line and dashes can be set", '{"command": "set", "id": "arrow:2", "line": "thick"}');
    if (key === "kind") {
      if (!Object.prototype.hasOwnProperty.call(ARROW_KINDS, str(v))) return no("No such kind of arrow", `A reaction arrow is one of ${Object.keys(ARROW_KINDS).map((k) => `"${k}"`).join(", ")}`, example);
      patch = { kind: ARROW_KINDS[str(v)] };
    } else if (key === "heads") {
      const kind = a.kind ?? null;
      const offered = kind === "equilibrium" ? ["half", "full"] : kind === "retrosynthetic" || kind === "dipole" ? [] : ["at the end", "at both ends"];
      if (!offered.length) return no(`A ${kind} arrow has no heads to choose`, "", example);
      if (!offered.includes(str(v))) return no(`This arrow's heads are ${offered.map((k) => `"${k}"`).join(" or ")}`, "", `{"command": "set", "id": "${name.slice(0, 40)}", "heads": "${offered[offered.length - 1]}"}`);
      patch = ARROW_HEADS[str(v)];
    } else if (key === "lengths") {
      if (a.kind !== "equilibrium") return no("Only an equilibrium's lines have lengths to choose", "", example);
      if (!Object.prototype.hasOwnProperty.call(ARROW_LENGTHS, str(v))) return no(`An equilibrium's lengths are ${Object.keys(ARROW_LENGTHS).map((k) => `"${k}"`).join(", ")}`, "", example);
      patch = { longer: ARROW_LENGTHS[str(v)] };
    } else if (key === "line") {
      if (!(LINE_WORDS as readonly string[]).includes(str(v))) return no("A line is thin, regular or thick", "", example);
      patch = { weight: str(v) as (typeof LINE_WORDS)[number] };
    } else if (key === "dash") {
      patch = { dash: v === true };
    } else return wrong();
    if (arrowFormSet(page, [n.id], patch) === page) return already;
    return { ok: true, plan: { key: "arrow", name, id: n.id, patch } };
  }
  if (n.kind === "relation" && n.relation.kind === "link") {
    let patch: LinkPatch;
    if (key === "heads") {
      if (!Object.prototype.hasOwnProperty.call(LINK_HEADS, str(v))) return no(`An arrow between atoms' heads are ${Object.keys(LINK_HEADS).map((k) => `"${k}"`).join(", ")}`, "", example);
      patch = { heads: LINK_HEADS[str(v)] };
    } else if (key === "head") {
      if (v !== "open" && v !== "filled") return no('An arrow between atoms\' head is "open" or "filled"', "", example);
      patch = { head: v };
    } else if (key === "dash") {
      patch = { dash: v === true };
    } else return wrong();
    if (linkUpdated(page, n.id, patch) === page) return already;
    return { ok: true, plan: { key: "link", name, id: n.id, patch } };
  }
  if (n.kind === "relation" && n.relation.kind === "electrons" && key === "head") {
    if (v !== "full" && v !== "fishhook") return no('An electron arrow\'s head is "full" or "fishhook"', "", '{"command": "set", "id": "relation:5", "head": "fishhook"}');
    const half = v === "fishhook";
    if (!!n.relation.shape?.half === half) return already;
    return { ok: true, plan: { key: "push", name, id: n.id, half } };
  }
  return wrong();
}

/** A mark's `set` made through the page's own call, as its menu or card makes it: what it now is, read back. Lit till kept or discarded. */
export function makeMark(d: () => WorkspaceDocument, calls: PageCalls, p: MarkPlan): Changed {
  const before = d();
  const none: Lit = { atoms: [], bonds: [] };
  switch (p.key) {
    case "colour": {
      calls.colourTogether(p.parts, p.color);
      if (d() === before) return { ok: false, why: "It could not be coloured" };
      const lit: Lit = { atoms: p.parts.atoms, bonds: p.parts.bonds, ...(p.parts.pushes.length ? { relations: p.parts.pushes } : {}), ...(p.parts.words.length ? { captions: p.parts.words } : {}), ...(p.parts.arrows.length ? { arrows: p.parts.arrows } : {}) };
      // (an orbital's name is as an arrow's on atoms: which it is, said)
      const orbital = p.parts.pushes.some((id) => d().relations?.some((r) => r.id === id && r.kind === "orbital"));
      return { ok: true, value: { id: p.name, ...(orbital ? { kind: "orbital" } : {}), colour: p.color ?? "none" }, lit };
    }
    case "highlight": {
      calls.colourParts({ atoms: p.atoms, bonds: p.bonds }, "highlight", p.color);
      if (d() === before) return { ok: false, why: "It could not be highlighted" };
      return { ok: true, value: { id: p.name, highlight: p.color ?? "none" }, lit: { atoms: p.atoms, bonds: p.bonds } };
    }
    case "bold": {
      calls.setLabelWeight(p.atoms, p.bold ? "bold" : null);
      if (d() === before) return { ok: false, why: "It could not be changed" };
      return { ok: true, value: { id: p.name, bold: p.bold }, lit: { ...none, atoms: p.atoms } };
    }
    case "arrow": {
      calls.setArrowForm([p.id], p.patch);
      const a = d().arrows.find((x) => x.id === p.id);
      if (!a || d() === before) return { ok: false, why: "It could not be changed" };
      return { ok: true, value: { id: p.name, ...arrowFormSaid(a) }, lit: { ...none, arrows: [p.id] } };
    }
    case "link":
    case "push": {
      if (p.key === "link") calls.updateLink(p.id, p.patch);
      else calls.updatePush(p.id, { half: p.half });
      const r = d().relations?.find((x) => x.id === p.id);
      if (!r || d() === before) return { ok: false, why: "It could not be changed" };
      const { ref, ...said } = relationSaid(r);
      return { ok: true, value: { id: ref, ...said }, lit: { ...none, relations: [p.id] } };
    }
    case "text": {
      calls.updateCaption(p.id, { text: p.text });
      const c = d().captions?.find((x) => x.id === p.id);
      if (!c || c.text !== p.text) return { ok: false, why: "They could not be written anew" };
      const colour = wordsColour(c);
      return { ok: true, value: { id: p.name, text: c.text, ...(colour ? { colour } : {}) }, lit: { ...none, captions: [p.id] } };
    }
  }
}

/** A call that works for each key `set` takes: what a refusal about it ends with (conversation/table gives them too). */
export const SET_EXAMPLES: Readonly<Record<string, string>> = { ...SET_EXAMPLE, ...MARK_EXAMPLES, ...VIEW_EXAMPLES };

/** Every key `set` takes, the atom's, bond's and step's first, then a mark's and a molecule in 3D's: what "set one thing at a time" names. */
export const SET_KEYS = [...Object.keys(SET_WHAT), ...MARK_KEYS, ...VIEW_KEYS];

/** What `set` will do: of an atom, bond or step (conversation/change), of a mark, or of a molecule in 3D (conversation/view3d). */
export type AnySetPlan = SetPlan | { what: "mark"; mark: MarkPlan } | { what: "3d"; plan: View3DPlan };

/**
 * `set` planned: one key, of an atom, bond or step, of a mark, or of a molecule in 3D as the page shows it now (`view`) - refused where
 * none is set, or more than one, or a value with no measurement, or a mark with no atoms.
 */
export function planAnySet(page: WorkspaceDocument, scope: Scope, args: Record<string, unknown>, view?: View3D): Planned<AnySetPlan> {
  const asked = readRef(String(args.id));
  const keys = SET_KEYS.filter((k) => args[k] !== undefined);
  if ("problem" in asked) return no(NOT_A_NAME, asSentence(asked.problem), SET_EXAMPLES[keys[0] ?? "order"]);
  if (args.value !== undefined && args.measure === undefined) return { ok: false, why: 'Only a measurement is set to a value: give its atoms with it, {"command": "set", "id": "molecule:3", "measure": [1, 2], "value": 1.5}' };
  if (args.marked !== undefined && args.forming === undefined) return { ok: false, why: 'Only a forming bond is marked or not: give its two atoms with it, {"command": "set", "id": "molecule:3", "forming": [1, 5], "marked": false}' };
  if (keys.length !== 1) return { ok: false, why: `Set one thing at a time, one of ${SET_KEYS.map((k) => `"${k}"`).join(", ")}: ${SET_EXAMPLE.order}` };
  const key = keys[0];
  if ((VIEW_KEYS as readonly string[]).includes(key)) {
    const planned = planView3d(page, scope, asked.ref, args, key as ViewKey, view);
    return planned.ok ? { ok: true, plan: { what: "3d", plan: planned.plan } } : planned;
  }
  if (!(MARK_KEYS as string[]).includes(key)) return planSet(page, scope, args);
  const planned = planMark(page, scope, args, key as MarkKey);
  return planned.ok ? { ok: true, plan: { what: "mark", mark: planned.plan } } : planned;
}

/** `set` made: of a mark, or of an atom, bond or step - and, of these, the arrows between atoms that went with an H it left written nowhere. */
export function makeAnySet(d: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: AnySetPlan): Changed {
  if (p.what === "mark") return makeMark(d, calls, p.mark);
  if (p.what === "3d") return makeView3d(d, calls, p.plan);
  const before = d();
  const made = makeSet(d, calls, scope, p);
  return withArrowsGone(before, d(), scope, made);
}
