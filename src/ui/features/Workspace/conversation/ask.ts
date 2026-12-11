/**
 * A question a conversation puts to the person (docs/CONVERSATIONS.md, *A
 * question answered by a pick*): by one structure in its scope, answered by
 * the atom the person picks there - by their own click: no tool picks an
 * atom - or by none, where they press Escape or stop the turn. On the page
 * it is a card by the structure, the structure lit (components/AskCard2D);
 * nothing of it is a step of the page's history, nor a change to the file.
 */
import { refText } from "../../../../lib/chem/reference";
import { isDeselectKey } from "../../../../lib/doc/shortcuts";
import type { DrawingStyle } from "../../../../lib/chem/style";
import type { WorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { inkBox } from "./change";
import { inScope, nameRead, seenId, structureHolding, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

/** The tool to ask, by name: what it is given, and what it gives. Offered where a conversation may read. */
export const ASK_TOOL = {
  ask: [
    'A question put to the person by one structure in scope, answered by the atom they pick in it: {"id": "structure:12", "question": "..."}.',
    'Gives {"atom": "atom:14", "el": "O"} - the atom by the name read and put_structure give it - or {"atom": null} where the person picks none.',
    "Only the person picks: ask where you cannot tell which atom they mean.",
  ].join(" "),
} as const;

/** The most characters a question has. */
export const QUESTION_MOST = 300;

/** What the tool says of a question not given as one. */
export const NOT_A_QUESTION = `Give the structure and the question, in at most ${QUESTION_MOST} characters: {"id": "structure:12", "question": "..."}`;

/** What the tool says of a name that is not a structure's. */
export const NOT_A_STRUCTURE = "A question is put by a structure: name one as list names it, as structure:12";

/** What the tool says where a question is before the person already: one at a time. */
export const BUSY = "The person has a question before them already: ask again once it is answered";

/** What the tool says where there is no page to put a question on. */
export const NO_ONE = "There is no one to ask here";

/** A question put to the person: whose (the conversation's id), by which structure - its name's id, and its atoms as they were asked about - and its words. */
export type Asked = { conversation: number; structure: number; atoms: readonly number[]; question: string };

/** The person's answer: the atom they picked, none, or that a question is before them already. */
export type Picked = number | null | "busy";

/** How the page puts a question to the person (the store's `askPerson`): answered as they answer it. */
export type AskCalls = { askPerson: (q: Asked) => Promise<Picked> };

/** A tool's answer, and the things of the page it gave, each by its id and its characters (for the send log). */
export type AskAnswer = { ok: boolean; answer: unknown; gave: { id: string; chars: number }[] };

/** A question as Meno puts it: by a structure in `scope` - named by any of its atoms, as read takes one - with its words; or why it is not put. */
export function questionOf(d: WorkspaceDocument, scope: Scope, conversation: number, args: Record<string, unknown> | undefined): { asked: Asked } | { why: string } {
  const question = typeof args?.question === "string" ? args.question.trim() : "";
  if (!question || question.length > QUESTION_MOST) return { why: NOT_A_QUESTION };
  const named = nameRead(args?.id);
  if (named && "why" in named) return { why: named.why };
  if (named && named.kind !== "structure") return { why: NOT_A_STRUCTURE };
  const s = inScope(d, scope);
  const id = named ? structureHolding(s, named.id) : undefined;
  if (id == null) return { why: NO_SUCH };
  return { asked: { conversation, structure: id, atoms: s.structureAtoms.get(id) ?? [], question } };
}

/**
 * What the tool gives once the person has answered `q`: the atom of its
 * structure they picked, by its name - as read and put_structure give it -
 * and its element, where it lies in `scope` still; none, where they picked
 * none; or why there is no answer.
 */
export function pickAnswered(d: WorkspaceDocument, scope: Scope, q: Asked, picked: Picked | undefined): AskAnswer {
  if (picked === undefined) return { ok: false, answer: NO_ONE, gave: [] };
  if (picked === "busy") return { ok: false, answer: BUSY, gave: [] };
  if (picked === null) return { ok: true, answer: { atom: null }, gave: [] };
  // (the atom as the page is now: in a structure in scope - one moved out since is not the conversation's to be told of)
  const holder = structureHolding(inScope(d, scope), picked);
  const atom = d.model.atoms.find((a) => a.id === picked);
  if (holder == null || !atom || !q.atoms.includes(picked)) return { ok: false, answer: NO_SUCH, gave: [] };
  const answer = { atom: refText({ atom: picked }), el: atom.el };
  return { ok: true, answer, gave: [{ id: seenId("structure", holder), chars: JSON.stringify(answer).length }] };
}

/** Where the atoms `ids` of `model` lie as drawn in `style`, labels and all - what a question is shown by: none where none of them is left. */
export function structureBox(model: Model, ids: readonly number[], style: DrawingStyle): { x0: number; y0: number; x1: number; y1: number } | null {
  const of = new Set(ids);
  const atoms = model.atoms.filter((a) => of.has(a.id));
  if (!atoms.length) return null;
  return inkBox({ atoms, bonds: model.bonds.filter((b) => of.has(b.a) && of.has(b.b)) }, style);
}

/**
 * What Escape, pressed as `e`, does to a question before the person: it
 * answers none, wherever the keys are - the message box just sent from, too
 * - but while a word is being composed; and it is taken there, where the
 * page would let the selection go with it (lib/doc/shortcuts
 * `isDeselectKey`), so that the selection stays. A field typed in hears it
 * as well: its own Escape.
 */
export function escapeOnAsk(e: Parameters<typeof isDeselectKey>[0]): { none: boolean; taken: boolean } {
  if (e.key !== "Escape" || e.isComposing) return { none: false, taken: false };
  return { none: true, taken: isDeselectKey(e) };
}
