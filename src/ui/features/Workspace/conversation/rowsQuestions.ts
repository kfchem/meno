/**
 * What a set of PDFs' compounds asks of its rows to check, read and answered
 * by the conversation the person handed it to (docs/CONVERSATIONS.md, *A
 * PDF's rows to check*; workflow/rowsAsked, workflow/rowsProposed): as a
 * step's questions are (./questions), the set lying in its frame. It is told
 * of the rows whose structures lie there too, and of no other but how many
 * they are; and is given the PDF's own figure of one - by its region, and by
 * `look` as a picture - only where that PDF lies there. What it answers is
 * proposed, and the row's only once the person keeps it.
 */
import type { WorkspaceDocument } from "../document";
import type { WorkflowSet } from "../store/types";
import { boxPicture } from "../../../../lib/pdf/reader";
import { refText } from "../../../../lib/chem/reference";
import { toBase64 } from "../../../../lib/chem/svgFonts";
import { offers, wordsOf } from "../workflow/asked";
import type { FigureAsked } from "../workflow/figureAsked";
import { rowsAsked, type RowAsked } from "../workflow/rowsAsked";
import type { Changed, PageCalls, Planned } from "./change";
import { ANOTHER_ANSWERED, NO_SUCH_CHOICE, QUESTIONS_MOST, questionsThing, saidGiven, type AnswerPlan } from "./questions";
import { inScope, seenId, type InScope, type Scope } from "./scope";
import { NO_SUCH } from "./tools";
import type { Looked } from "./types";

/** The mark of a set's questions among what an answer gave (./questions `questionsThing`). */
export const rowsThing = (set: number): string => questionsThing(`set:${set}`);

/** The sets whose questions a conversation may read and answer now: handed to it, and in its scope. */
export function setsHanded(d: WorkspaceDocument, scope: Scope, conversation: number): WorkflowSet[] {
  const handed = (d.sets ?? []).filter((b) => b.handed === conversation);
  if (!handed.length) return handed;
  const inside = new Set(inScope(d, scope).set);
  return handed.filter((b) => inside.has(b.id));
}

/** A set's questions of the rows in scope, each with its structures' names; and how many there are besides. */
function rowsSeen(d: WorkspaceDocument, scope: Scope, set: WorkflowSet): { s: InScope; asked: { w: RowAsked; of: (ids: readonly number[]) => number | undefined }[]; outside: number } {
  const s = inScope(d, scope);
  const inside = new Map([...s.structureAtoms].flatMap(([id, atoms]) => atoms.map((a) => [a, id] as const)));
  const { waiting } = rowsAsked(d, set);
  const asked = waiting.filter((w) => w.ids!.every((a) => inside.has(a))).map((w) => ({ w, of: (ids: readonly number[]) => (ids.length ? inside.get(ids[0]) : undefined) }));
  return { s, asked, outside: waiting.length - asked.length };
}

/** The region of the PDF a figure is, by name, where that PDF lies in scope. */
const figureNamed = (d: WorkspaceDocument, s: InScope, f: FigureAsked | undefined): string | undefined =>
  f && s.pdf.some((id) => d.pdfs?.find((p) => p.id === id)?.sha256 === f.pdf) ? refText({ pdf: f.pdf, page: f.page, box: f.box.map((v) => Math.round(v * 10) / 10) as unknown as FigureAsked["box"] }) : undefined;

/** What `rowsRead` gives. */
export type RowsRead = { questions: Record<string, unknown>[]; moreQuestions?: number; unseen?: number };

/** The questions of a set as the conversation they are handed to reads them - those with nothing proposed first -, and the structures they name; none, where they are not, or nothing is asked. */
export function rowsRead(d: WorkspaceDocument, scope: Scope, conversation: number, ref: string): { read: RowsRead; things: string[] } | null {
  const set = setsHanded(d, scope, conversation).find((b) => seenId("set", b.id) === ref);
  if (!set) return null;
  const { s, asked, outside } = rowsSeen(d, scope, set);
  if (!asked.length && !outside) return null;
  const at = new Map(d.model.atoms.map((a, i) => [a.id, i]));
  const things = new Set<string>();
  const structure = (id: number | undefined) => {
    if (id == null) return {};
    things.add(seenId("structure", id));
    return { structure: seenId("structure", id) };
  };
  const figure = (f: FigureAsked | undefined) => {
    const named = figureNamed(d, s, f);
    return named ? { figure: named } : {};
  };
  const first = [...asked].sort((p, q) => Number(!!set.proposed?.[p.w.question.key]) - Number(!!set.proposed?.[q.w.question.key])).slice(0, QUESTIONS_MOST);
  const questions = first.map(({ w, of }) => {
    const { question: q } = w;
    const p = set.proposed?.[q.key];
    const own = [...w.ids!].sort((a, b) => at.get(a)! - at.get(b)!);
    const rowOf = (choice: string) => of(w.idsBy?.get(choice) ?? []);
    return {
      question: q.key,
      row: w.place + 1,
      called: w.named,
      open: w.whole ?? q.said,
      ...(w.several ? {} : { ...structure(of(w.ids!)), atoms: [...new Set([...q.atoms, ...q.bonds.flat()])].map((i) => `atom:${own[i]}`), ...figure(w.figures[0]) }),
      choices: [...q.choices.map((choice) => ({ choice, is: w.drawn!.get(choice)!.name, ...structure(rowOf(choice)), ...figure(w.figureBy?.get(choice)) })), ...wordsOf(q).map(([choice, is]) => ({ choice, is }))],
      ...(p ? { proposed: { ...(p.choice != null ? { choice: p.choice } : {}), ...(p.why ? { why: p.why } : {}) } } : {}),
    };
  });
  return { read: { questions, ...(asked.length > first.length ? { moreQuestions: asked.length - first.length } : {}), ...(outside ? { unseen: outside } : {}) }, things: [rowsThing(set.id), ...things] };
}

/** Why a set's question is not answered, each a sentence of its own. */
export const ROWS_NOT_HANDED = "This set's questions are not handed to this conversation: the person hands them over on the card beside To check";
export const ROW_NOT_ASKED = "The set does not ask it: the person has settled it, or its structure has changed, or lies outside the frame. Read the set again";

/** Answers to a set's questions, checked against those asked now: all of them, or none is put down. */
export function planRows(d: WorkspaceDocument, scope: Scope, conversation: number, args: Record<string, unknown>): Planned<AnswerPlan> {
  const set = (d.sets ?? []).find((b) => seenId("set", b.id) === args.id);
  if (!set || !inScope(d, scope).set.includes(set.id)) return { ok: false, why: NO_SUCH };
  if (set.handed !== conversation) return { ok: false, why: ROWS_NOT_HANDED };
  const open = new Map(rowsSeen(d, scope, set).asked.map(({ w }) => [w.question.key, w.question]));
  const got = saidGiven(args, (key, choice) => {
    const q = open.get(key);
    if (!q) return ROW_NOT_ASKED;
    const standing = set.proposed?.[key];
    if (standing && standing.by !== conversation) return ANOTHER_ANSWERED;
    return choice != null && !offers(q, choice) ? NO_SUCH_CHOICE : null;
  });
  return got.ok ? { ok: true, plan: { set: set.id, conversation, said: got.said } } : got;
}

/** The answers put down as proposed: as a step's (./questions `makeAnswer`), of the rows in scope. */
export function makeRows(page: () => WorkspaceDocument, calls: PageCalls, scope: Scope, p: AnswerPlan & { set: number }): Changed {
  if (!calls.proposeRows(p.set, p.conversation, p.said)) return { ok: false, why: ROW_NOT_ASKED };
  const set = page().sets!.find((b) => b.id === p.set)!;
  const proposed = p.said.filter((a) => a.choice != null).length;
  return { ok: true, value: { id: seenId("set", p.set), proposed, leftOpen: p.said.length - proposed, notAnswered: rowsSeen(page(), scope, set).asked.filter(({ w }) => !set.proposed?.[w.question.key]).length } };
}

/** A figure's picture is at most so many pixels along its longer side, and drawn at most so finely, in dots per inch. */
const FIGURE_SIDE = 1200;
const FIGURE_DPI = 300;

/** The figure of a set's question as its PDF prints it, for `look`: of a number under several structures, that of the structure `choice` names. Only of a question handed over, its row and its PDF in the frame. */
export async function rowLooked(d: WorkspaceDocument, scope: Scope, conversation: number, args: Record<string, unknown>, draw: typeof boxPicture = boxPicture): Promise<Looked> {
  const no = (why: string): Looked => ({ ok: false, why });
  const s = inScope(d, scope);
  const set = (d.sets ?? []).find((b) => seenId("set", b.id) === args.id);
  if (!set || !s.set.includes(set.id)) return no(NO_SUCH);
  if (set.handed !== conversation) return no(ROWS_NOT_HANDED);
  const one = rowsSeen(d, scope, set).asked.find(({ w }) => w.question.key === args.question);
  if (!one) return no(ROW_NOT_ASKED);
  const { w, of } = one;
  if (w.several && !w.figureBy?.has(args.choice as string)) return no('Several structures have this number: give the "choice" whose figure to look at, as read of the set writes it');
  const f = w.several ? w.figureBy!.get(args.choice as string) : w.figures[0];
  if (!f) return no("No figure of it is known");
  const region = figureNamed(d, s, f);
  if (!region) return no("The PDF it was read from does not lie in the frame: its figure is not seen from here");
  const inches = Math.max(f.box[2] - f.box[0], f.box[3] - f.box[1], 1) / 72;
  const got = await draw(f.pdf, f.page, f.box, Math.min(FIGURE_DPI, FIGURE_SIDE / inches)).catch(() => null);
  if (!got) return no("No picture was made: the PDF's page could not be drawn");
  const pdf = seenId("pdf", s.pdf.find((id) => d.pdfs!.find((p) => p.id === id)!.sha256 === f.pdf)!);
  const row = of(w.several ? (w.idsBy!.get(args.choice as string) ?? []) : w.ids!);
  return {
    ok: true,
    answer: { picture: `${f.called ? `${w.named}, ${f.called}` : w.named}: its figure as the PDF prints it, ${got.width} by ${got.height} pixels`, shows: [region] },
    picture: { type: "image/png", data: toBase64(got.png), width: got.width, height: got.height },
    things: [seenId("set", set.id), pdf, ...(row != null ? [seenId("structure", row)] : []), rowsThing(set.id)],
  };
}
