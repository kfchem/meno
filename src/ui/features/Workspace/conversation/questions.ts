/**
 * What a step asks, read and answered by the conversation the person handed
 * it to (docs/CONVERSATIONS.md, *A step's questions*; workflow/asked): that
 * one alone, while the step's card lies in its frame. It is given each
 * question that waits, with the answers there are to choose from; what it
 * answers is proposed, and is the step's only once the person keeps it. The
 * frame does not grow by it: a structure asked about that lies outside is
 * told by its question alone, never by a name of the page. Each stereoisomer
 * is given with its R and S, E and Z (./choiceStereo), which the page shows a
 * person only where they ask. What was answered already it reads too, each
 * with its answer, and may not change: that is the person's, on the card.
 */
import type { WorkspaceDocument } from "../document";
import type { WorkflowStep } from "../store/types";
import { EVERY, offers, waitingAt, WHY_MOST, wordsOf, type Answered, type Waiting } from "../workflow/asked";
import type { Changed, PageCalls, Planned } from "./change";
import { choicesTold, choiceStereo } from "./choiceStereo";
import { inScope, seenId, stepWithin, type Scope } from "./scope";
import { NO_SUCH } from "./tools";

/** How many questions are read at once, and answered in one call: those with nothing proposed first. */
export const QUESTIONS_MOST = 40;

/** The mark of a step's questions among what an answer gave (types `Said`), by its number - or of a set's (./rowsQuestions) -: held back once they are taken back, or it has left the frame. */
export const questionsThing = (of: number | string): string => `questions:${of}`;

/** The steps whose questions a conversation may read and answer now: handed to it, and in its scope. */
export const stepsHanded = (d: Pick<WorkspaceDocument, "steps">, scope: Scope, conversation: number): WorkflowStep[] => (d.steps ?? []).filter((s) => s.handed === conversation && stepWithin(s, scope));

/** Whether a question's choices are SMILES of its row's stereoisomers: what `choiceStereo` reads. */
const ofStereo = (w: Waiting) => !w.drawn;

const stereoSaid = (choice: string) => {
  const stereo = choiceStereo(choice);
  return stereo ? { stereo } : {};
};

/** What waits at a step that `read` gives now: those with nothing proposed first. */
const readNow = (d: WorkspaceDocument, step: WorkflowStep) => {
  const { waiting, answered } = waitingAt(d, step);
  return { waiting, answered, had: answered.slice(0, QUESTIONS_MOST), first: [...waiting].sort((p, q) => Number(!!step.proposed?.[p.question.key]) - Number(!!step.proposed?.[q.question.key])).slice(0, QUESTIONS_MOST) };
};
const stepRead = (d: WorkspaceDocument, scope: Scope, conversation: number, ref: unknown) => stepsHanded(d, scope, conversation).find((s) => seenId("step", s.id) === ref);

/** The R or S, E or Z of each choice `questionsRead` is about to give, worked out before it is asked: a few at a time, the page going on meanwhile. */
export async function questionsReady(d: WorkspaceDocument, scope: Scope, conversation: number, ref: unknown): Promise<void> {
  const step = stepRead(d, scope, conversation, ref);
  if (!step) return;
  const { first, had } = readNow(d, step);
  await choicesTold([...first.flatMap((w) => (ofStereo(w) ? w.question.choices : [])), ...had.flatMap((w) => (ofStereo(w) && w.question.choices.includes(w.answer.choice) ? [w.answer.choice] : []))]);
}

/** What a question is about, as `read` gives it: its name, the row - and the structure and atoms on the page, where all of it lies in scope (`at`: each atom's place among the page's) -, and what is open. */
function aboutRead(w: Waiting, seen: ReadonlySet<number>, at: ReadonlyMap<number, number>) {
  const { question: q, ids } = w;
  // (what a question is about it names by the atoms' places in the structure drawn, which has them in the page's order: `Waiting.ids` in no order)
  const inside = ids?.length && ids.every((id) => seen.has(id)) ? [...ids].sort((a, b) => at.get(a)! - at.get(b)!) : undefined;
  const named = [...new Set([...q.atoms, ...q.bonds.flat()])];
  return {
    question: q.key,
    row: w.place + 1,
    ...(inside ? { structure: seenId("structure", Math.min(...inside)), atoms: named.map((i) => `atom:${inside[i]}`) } : {}),
    open: q.said,
  };
}
/** One of its choices, with what it is. */
const choiceRead = (w: Waiting, choice: string) => ({ choice, ...(!w.question.choices.includes(choice) ? {} : ofStereo(w) ? stereoSaid(choice) : w.drawn ? { is: w.drawn.get(choice)!.name } : {}) });

/** One question as `read` gives it, with the answers there are, and what is proposed for it already. */
function questionRead(w: Waiting, seen: ReadonlySet<number>, at: ReadonlyMap<number, number>, step: WorkflowStep) {
  const { question: q } = w;
  const p = step.proposed?.[q.key];
  return {
    ...aboutRead(w, seen, at),
    choices: [...q.choices.map((choice) => choiceRead(w, choice)), ...wordsOf(q).map(([choice]) => (choice === EVERY ? { choice, makes: q.every } : { choice }))],
    ...(p ? { proposed: { ...(p.choice != null ? { choice: p.choice } : {}), ...(p.why ? { why: p.why } : {}) } } : {}),
  };
}

/** One answered, as `read` gives it: what it was about, the answer it has, and whose - the person's own, or a conversation's that they kept. */
const answeredRead = (w: Answered, seen: ReadonlySet<number>, at: ReadonlyMap<number, number>) => ({ ...aboutRead(w, seen, at), answer: { ...choiceRead(w, w.answer.choice), by: w.answer.by ?? "person" } });

/** What `questionsRead` gives. */
export type QuestionsRead = { questions: ReturnType<typeof questionRead>[]; moreQuestions?: number; answered?: ReturnType<typeof answeredRead>[]; moreAnswered?: number };

/** The questions of a step as the conversation they are handed to reads them, those that wait and those answered; none, where they are not, or there are neither. */
export function questionsRead(d: WorkspaceDocument, scope: Scope, conversation: number, ref: string): QuestionsRead | null {
  const step = stepRead(d, scope, conversation, ref);
  if (!step) return null;
  const { waiting, answered, first, had } = readNow(d, step);
  if (!waiting.length && !answered.length) return null;
  const seen = new Set([...inScope(d, scope).structureAtoms.values()].flat());
  const at = new Map(d.model.atoms.map((a, i) => [a.id, i]));
  return { questions: first.map((w) => questionRead(w, seen, at, step)), ...(waiting.length > first.length ? { moreQuestions: waiting.length - first.length } : {}), ...(had.length ? { answered: had.map((w) => answeredRead(w, seen, at)) } : {}), ...(answered.length > had.length ? { moreAnswered: answered.length - had.length } : {}) };
}

export const ANSWER_EXAMPLE = '{"command": "answer", "id": "step:4", "answers": [{"question": "1k2j3-9x8y7", "choice": "C[C@H](O)CO", "why": "The name on the page says so"}]}';

/** Why a question handed over is not answered, each a sentence of its own. */
export const NOT_HANDED = "This step's questions are not handed to this conversation: the person hands them over on the step's card";
export const ANSWERED_BY_PERSON = "The person has answered it themselves: their answer stands";
export const ANOTHER_ANSWERED = "Another conversation has answered it, and the person has not kept or discarded that yet";
export const ASKED_NO_MORE = "The step no longer asks it: what it was about has changed, or gone. Read the step again";

export const NO_SUCH_CHOICE = `no such choice. Give one of its own, exactly as read of the step writes it`;

type SaidOf = { key: string; choice?: string; why?: string };
/** Answers to put down: of a step's questions, or of a set's (./rowsQuestions). */
export type AnswerPlan = { step?: number; set?: number; conversation: number; said: SaidOf[] };

/** The "answers" of a call, each a question once with a choice, a why or both - and `refused` of none of them, by its question and its choice; or why not. */
export function saidGiven(args: Record<string, unknown>, refused: (key: string, choice: string | undefined) => string | null): { ok: true; said: SaidOf[] } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  const said = new Map<string, SaidOf>();
  for (const a of (args.answers ?? []) as Record<string, unknown>[]) {
    const other = Object.keys(a).find((k) => !["question", "choice", "why"].includes(k));
    if (other || typeof a.question !== "string") return no(`Each of "answers" is a "question", as read gives it, with a "choice", a "why", or both: ${ANSWER_EXAMPLE}`);
    const about = `Question ${JSON.stringify(a.question.slice(0, 40))}`;
    if (a.why !== undefined && (typeof a.why !== "string" || a.why.length > WHY_MOST)) return no(`${about}: "why" is text of at most ${WHY_MOST} characters`);
    const why = typeof a.why === "string" ? a.why.replace(/\s+/g, " ").trim() : "";
    if (said.has(a.question)) return no(`${about}: answered twice in one call`);
    // (which choices there are, not said again here: a refusal goes on being sent once the questions are taken back, what read gave does not)
    if (a.choice != null && typeof a.choice !== "string") return no(`${about}: ${refused(a.question, undefined) ?? NO_SUCH_CHOICE}`);
    const choice = a.choice ?? undefined;
    const not = refused(a.question, choice);
    if (not) return no(`${about}: ${not}`);
    if (choice == null && !why) return no(`${about}: give a "choice", or a "why" where you leave it open`);
    said.set(a.question, { key: a.question, ...(choice != null ? { choice } : {}), ...(why ? { why } : {}) });
  }
  return { ok: true, said: [...said.values()] };
}

/** Answers to a step's questions, checked against the questions as they are now: all of them, or none is put down. */
export function planAnswer(d: WorkspaceDocument, scope: Scope, conversation: number, args: Record<string, unknown>): Planned<AnswerPlan> {
  const no = (why: string): Planned<AnswerPlan> => ({ ok: false, why });
  const step = (d.steps ?? []).find((s) => seenId("step", s.id) === args.id);
  if (!step || !stepWithin(step, scope)) return no(NO_SUCH);
  if (step.handed !== conversation) return no(NOT_HANDED);
  const open = new Map(waitingAt(d, step).waiting.map((w) => [w.question.key, w.question]));
  const got = saidGiven(args, (key, choice) => {
    const q = open.get(key);
    if (!q) return step.answers?.[key] ? ANSWERED_BY_PERSON : ASKED_NO_MORE;
    const standing = step.proposed?.[key];
    if (standing && standing.by !== conversation) return ANOTHER_ANSWERED;
    // (one of the answers there are, as they are written: never another stereoisomer, nor another writing that may be one)
    return choice != null && !offers(q, choice) ? NO_SUCH_CHOICE : null;
  });
  return got.ok ? { ok: true, plan: { step: step.id, conversation, said: got.said } } : got;
}

/** The answers put down as proposed: how many, how many left open with a reason, and how many still wait with nothing said of them. */
export function makeAnswer(page: () => WorkspaceDocument, calls: PageCalls, p: AnswerPlan & { step: number }): Changed {
  if (!calls.proposeAnswers(p.step, p.conversation, p.said)) return { ok: false, why: ASKED_NO_MORE };
  const step = page().steps!.find((s) => s.id === p.step)!;
  const proposed = p.said.filter((a) => a.choice != null).length;
  const notSaid = waitingAt(page(), step).waiting.filter((w) => !step.proposed?.[w.question.key]).length;
  return { ok: true, value: { id: seenId("step", p.step), proposed, leftOpen: p.said.length - proposed, notAnswered: notSaid } };
}
