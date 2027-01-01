/**
 * What a conversation on the page sees (docs/CONVERSATIONS.md, *The frame
 * is its scope*): what lies inside its frame - each thing whose middle is
 * inside it, as a set's members are found (workflow/entries `lyingIn`)
 * and as a box selects - or, a conversation the person made one of the
 * whole page, all of it. Worked out anew from the page as it is, each time
 * a tool asks: what is moved out is no longer seen, what is moved in is.
 *
 * A text without a sheet of its own - a step's log, a calculation's output
 * shown from a molecule - lies nowhere on the page, and is never seen: a
 * whole log or output is not a conversation's to read.
 */
import { pdfBounds, pointOf } from "../../../../lib/pdf/layout";
import { readRef, refText } from "../../../../lib/chem/reference";
import { freeOrbitals, isFree, orbitalsOf } from "../../../../lib/chem/relation";
import type { WorkspaceDocument } from "../document";
import { inside, lyingIn, type Frame } from "../workflow/entries";
import { setMiddle, stepMiddle } from "../workflow/parts";
import { sheetMiddle } from "../utils/textSheets";
import { cardRect } from "../pageGl/conversationFrame";
import { asSentence } from "./sentence";

/** A conversation's scope: its frame, or the whole page. */
export type Scope = { frame: Frame } | { page: true };

/** The kinds of thing a conversation sees, as its tools name them. */
export const SEEN_KINDS = ["structure", "molecule", "picture", "text", "pdf", "arrow", "plus", "caption", "set", "step"] as const;
export type SeenKind = (typeof SEEN_KINDS)[number];

/**
 * A thing on the page as a conversation's tools name it: a reference's text
 * (lib/chem/reference `refText`), its kind and its id - a structure drawn
 * by its lowest atom's id, which it keeps however it is edited, while that
 * atom stays. Given to a tool, a structure is named by any of its atoms.
 */
export type SeenId = `${SeenKind}:${number}`;

/**
 * What a scope holds, by kind, each in the order it lies on the page where that is kept (structures, molecules, pictures), else the
 * page's; and the orbitals free on the page in it, each named as any drawn on an atom or a bond is (`relation:6`).
 */
export type InScope = { [K in SeenKind]: number[] } & { structureAtoms: Map<number, number[]>; orbitals: number[] };

/** Where a frame's card lies (pageGl/conversationCard `cardRect`): its room is never scope - a thing whose middle is on it is not seen. None for a scope of the whole page. */
export const cardRoomOf = (scope: Scope): Frame | null => ("page" in scope ? null : cardRect(scope.frame));

/**
 * The part of a scope a thing is put down in: its frame to the left of its card, where the
 * card lies - nothing a conversation puts down goes under its own card. A scope of the
 * whole page is as it is.
 */
export function placingFrameOf(frame: Frame): Frame {
  const room = cardRect(frame);
  return room ? { ...frame, x1: Math.max(room.x0, frame.x0) } : frame;
}

/** Whether a step lies in a scope: by its card's middle, as `inScope` takes it. */
export function stepWithin(s: Parameters<typeof stepMiddle>[0], scope: Scope): boolean {
  if ("page" in scope) return true;
  const [p, room] = [stepMiddle(s), cardRoomOf(scope)];
  return inside(scope.frame, p) && !(room && inside(room, p));
}

/** Whether a set lies in a scope: by its middle, as `inScope` takes it. */
export function setWithin(b: Parameters<typeof setMiddle>[0], scope: Scope): boolean {
  if ("page" in scope) return true;
  const [p, room] = [setMiddle(b), cardRoomOf(scope)];
  return inside(scope.frame, p) && !(room && inside(room, p));
}

/** What lies inside a scope, on the page as it is now - the room of its card excepted. */
/** What of a page a scope is told from: the document's, or the editor's - which holds the same. */
type Seen = Pick<WorkspaceDocument, "model" | "molecules3d" | "pictures" | "texts" | "pdfs" | "arrows" | "pluses" | "captions" | "sets" | "steps" | "relations">;

export function inScope(d: Seen, scope: Scope): InScope {
  const all = "page" in scope;
  const frame: Frame = all ? { x0: -Infinity, y0: -Infinity, x1: Infinity, y1: Infinity } : scope.frame;
  const room = cardRoomOf(scope);
  const within = (p: { x: number; y: number }) => all || (inside(frame, p) && !(room && inside(room, p)));
  const lying = lyingIn({ model: d.model, molecules3d: d.molecules3d, pictures: d.pictures }, frame, room ?? undefined);
  // (a structure by its first atom: its lowest id)
  const structureAtoms = new Map(lying.structures.map((ids) => [Math.min(...ids), ids]));
  return {
    structure: [...structureAtoms.keys()],
    structureAtoms,
    molecule: lying.molecules,
    picture: lying.pictures,
    text: (d.texts ?? []).flatMap((t) => (t.at && !t.of && within(sheetMiddle(t.at, t.text, !!t.markdown, pointOf(t))) ? [t.id] : [])),
    pdf: (d.pdfs ?? []).flatMap((p) => (within(setMiddle(pdfBounds(p))) ? [p.id] : [])),
    arrow: d.arrows.flatMap((a) => (within(a) ? [a.id] : [])),
    plus: d.pluses.flatMap((p) => (within(p) ? [p.id] : [])),
    // (words that go with an arrow: the arrow's, seen with it)
    caption: (d.captions ?? []).flatMap((c) => (c.arrow == null && within(c) ? [c.id] : [])),
    // (a set by its frame's middle, a step by its card's - as a box takes them: workflow/parts)
    set: (d.sets ?? []).flatMap((s) => (within(setMiddle(s)) ? [s.id] : [])),
    step: (d.steps ?? []).flatMap((s) => (within(stepMiddle(s)) ? [s.id] : [])),
    orbitals: d.relations ? freeOrbitals(d.relations).flatMap((r) => (within(r.at) ? [r.id] : [])) : [],
  };
}

/** A thing's name for the tools: "molecule:3". */
export const seenId = (kind: SeenKind, id: number): SeenId => `${kind}:${id}`;

/** What the person reads of a name that is written as no name is: the reference's own reason is the model's. */
export const NOT_A_NAME = "That is not a name Meno gives";

/** A call that names a thing, where a refusal has none of its own to end with. */
const THING_EXAMPLE = '{"id": "structure:12"}';

/** What a tool says of a name that is an atom's, a bond's or any other part of a thing, where it takes a thing: the person's words, then the model's. */
const notAThing = (example: string) => `That is a part of a thing on the page, not a thing of its own. Name one as list names it - an atom, a bond or a ring is read with its structure: ${example}`;
export const NOT_A_THING = notAThing(THING_EXAMPLE);

/**
 * A name a tool was given, read as a reference (lib/chem/reference `readRef`): the thing it names, by kind and id - a structure by
 * the atom it was named by, any of its atoms (`structureHolding`); why it names none - that Meno gives no such name, then for the
 * model the reference's own reason - or that it names a part of a drawing, not a thing, each ending in a call that works (`example`);
 * or null where it names a kind of thing the page has none of (`file:1`), which is said as
 * any thing not there is.
 */
export function nameRead(v: unknown, example = THING_EXAMPLE): { kind: SeenKind; id: number } | { why: string } | null {
  if (typeof v !== "string") return { why: `${NOT_A_NAME}. Name a thing as list names it: ${example}` };
  const read = readRef(v);
  if ("problem" in read) return { why: `${NOT_A_NAME}. ${asSentence(read.problem)}: ${example}` };
  const r = read.ref;
  if ("structure" in r) return { kind: "structure", id: r.structure };
  if (!("thing" in r)) return { why: notAThing(example) };
  return (SEEN_KINDS as readonly string[]).includes(r.thing) ? { kind: r.thing as SeenKind, id: r.id } : null;
}

/** The structure in scope that holds atom `atom`, by its name's id (its lowest atom's): none where no structure in scope holds it. */
export function structureHolding(s: InScope, atom: number): number | undefined {
  for (const [id, atoms] of s.structureAtoms) if (atoms.includes(atom)) return id;
  return undefined;
}

/** Whether a scope holds a thing. */
export const holds = (s: InScope, kind: SeenKind, id: number): boolean => s[kind].includes(id);

/** Whether words are seen: lying in scope by their middle - or, over an arrow, with the arrow they go with (`read` gives them with it). */
export function wordsSeen(d: Pick<WorkspaceDocument, "captions">, s: InScope, id: number): boolean {
  if (s.caption.includes(id)) return true;
  const c = d.captions?.find((x) => x.id === id);
  return c?.arrow != null && s.arrow.includes(c.arrow);
}

/** What the person has selected, by kind and id, as the page holds it: what `list` gives of it inside the frame - never outside. */
export type Selected = {
  atoms: ReadonlySet<number>;
  bonds: ReadonlySet<number>;
  arrows?: ReadonlySet<number>;
  pluses?: ReadonlySet<number>;
  captions?: ReadonlySet<number>;
  texts?: ReadonlySet<number>;
  pictures?: ReadonlySet<number>;
  pdfs?: ReadonlySet<number>;
  molecules?: ReadonlySet<number>;
  sets?: ReadonlySet<number>;
  steps?: ReadonlySet<number>;
  /** Its orbitals, and its arrows on atoms, by their ids as relations: of these the orbitals are named. */
  relations?: ReadonlySet<number>;
};

/**
 * What of the person's selection lies in a scope, by name: a structure selected whole by its name, else its atoms and the bonds
 * between them that are selected; and each other thing in scope that is selected. Nothing outside the scope is named.
 */
export function selectedIn(d: Pick<WorkspaceDocument, "model" | "captions" | "relations">, s: InScope, sel: Selected): string[] {
  const out: string[] = [];
  for (const [id, atoms] of s.structureAtoms) {
    if (atoms.every((a) => sel.atoms.has(a))) {
      out.push(seenId("structure", id));
      continue;
    }
    const mine = new Set(atoms);
    out.push(...atoms.filter((a) => sel.atoms.has(a)).map((a) => `atom:${a}`));
    out.push(...d.model.bonds.filter((b) => sel.bonds.has(b.id) && mine.has(b.a) && mine.has(b.b)).map((b) => `bond:${b.id}`));
  }
  const things: [SeenKind, ReadonlySet<number> | undefined][] = [
    ["molecule", sel.molecules],
    ["picture", sel.pictures],
    ["text", sel.texts],
    ["pdf", sel.pdfs],
    ["arrow", sel.arrows],
    ["plus", sel.pluses],
    ["set", sel.sets],
    ["step", sel.steps],
  ];
  for (const [kind, ids] of things) if (ids) out.push(...s[kind].filter((id) => ids.has(id)).map((id) => seenId(kind, id)));
  for (const c of d.captions ?? []) if (sel.captions?.has(c.id) && wordsSeen(d, s, c.id)) out.push(seenId("caption", c.id));
  // (an orbital, free on the page or on an atom or a bond of a structure in scope)
  const onBond = new Map(d.model.bonds.map((b) => [b.id, b.a]));
  for (const r of sel.relations?.size && d.relations ? orbitalsOf(d.relations) : []) {
    if (!sel.relations!.has(r.id)) continue;
    const e = r.ends[0];
    const atom = !e ? undefined : "atom" in e ? e.atom : "bond" in e ? onBond.get(e.bond) : undefined;
    if (isFree(r) ? s.orbitals.includes(r.id) : atom !== undefined && structureHolding(s, atom) !== undefined) out.push(refText({ thing: "relation", id: r.id }));
  }
  return out;
}
