/**
 * What a step asks the chemist (docs/WORKFLOWS.md, *A step that asks*): a
 * row that came in with something left open that only the person can say is
 * neither kept nor set aside - it waits, and all the rest goes on. What
 * waits is a line of data, kept with the run that left it waiting
 * (`StepRan.asked`), so that Undo, an earlier run shown again and a file
 * opened bring back the questions of that run; what the person answered is
 * kept with the step (`WorkflowStep.answers`), and is part of what the step
 * runs on (flow `inputKey`).
 */
import type { WorkspaceDocument } from "../document";
import { CHECKED, PAIR, RADICAL } from "./answers";
import { CARRIER, UNSAID } from "./checkOptions";
import { kindInfo, type StepKind } from "./kinds";
import type { AnsweredQuestion, AskedAnswer, AskedQuestion, DrawnRecord, ProposedAnswer, StepRan, WorkflowStep } from "../store/types";
import type { OptionValues } from "../../../../lib/options";
import { drawnKey, hash, structureIdAt, type DrawnEntry } from "./entries";
import type { Offered } from "./askedCard";
import { choicesDrawn, type ChoiceDrawn } from "./entryRows";
import type { FigureAsked } from "./figureAsked";
import { cameIn, entriesIn, stepOf, type Flow } from "./flow";
import { stepValues } from "./doers";

/** The value of the option by which a step asks. */
export const ASK = "ask";
/** The answers a question has in words, beside those it draws: every one of what it could be made into, or set aside. */
export const EVERY = "every";
export const ASIDE = "aside";
/** The answer of a row that is in none of the step's exits, and waits no more. */
export const LEAVE = "leave";
/** The option of a step that matches on a property that says what it does where several match (workflow/kinds `severalMatch`). */
export const SEVERAL = "several";
/** The option of *Atom map* that says which of a side's maps is taken. */
export const MAPS = "maps";
/** The kinds that can ask, each with the options that say so - or that ask whenever something is not known, where they would else do nothing at all. */
const ASKS: Partial<Record<StepKind, readonly string[] | true>> = {
  stereoisomers: ["open"],
  "as-conformers": true,
  "check-structures": [UNSAID, CARRIER],
  rebond: [SEVERAL],
  "compare-bonding": [SEVERAL],
  "compare-torsions": [SEVERAL],
  "torsion-restraints": [SEVERAL],
  "atom-map": [SEVERAL, MAPS],
  "path-search": [SEVERAL],
  "saddle-point": [SEVERAL],
  barrier: [SEVERAL],
};

/** Whether a step of `kind` asks how an entry without its hydrogens is protonated (workflow/hydrogensAsked): one that needs whole molecules, each worked at by itself - none paired with another, whose atoms must be the same ones. */
export const asksHydrogens = (kind: StepKind): boolean => !!kindInfo(kind).whole && ASKS[kind] == null;

/** Whether a step of `kind` so set asks: by an option its card shows as it is set - `of`, by that one. */
export const asks = (kind: StepKind, options: OptionValues | undefined, of?: string): boolean => {
  if (of == null && asksHydrogens(kind)) return true;
  const by = ASKS[kind];
  if (by == null || by === true) return by === true;
  const { options: its = [], own = [] } = kindInfo(kind);
  // (an option that hangs on another, itself hung on a third: *Torsion restraints* matches nothing where its torsions are typed)
  const shown = (id: string): boolean => {
    const when = [...its, ...own].find((o) => o.id === id)?.when;
    return !when || (when.in.includes(options?.[when.id] as string) && shown(when.id));
  };
  return by.some((id) => (of == null || id === of) && options?.[id] === ASK && shown(id));
};

/** Whether a step is set to ask by an option on its card, as the person chose: its questions' card is to be looked for under it, asked yet or not. */
export const setToAsk = (step: Pick<WorkflowStep, "kind" | "options">): boolean => Array.isArray(ASKS[step.kind]) && asks(step.kind, step.options);

/** What a step finds open in a row, before it is known which row: the kind of question, what is open in plain words, its atoms and bonds by their places in the structure, and each answer it can draw, by its SMILES - with how many *Every* makes. */
export type Open = Pick<AskedQuestion, "kind" | "said" | "atoms" | "bonds" | "choices" | "every" | "pair">;

/** What a row is known by: its lasting id - another once its drawing says another structure (workflow/entries `memberRecord`) - or, with none, its place and its drawing. */
export function rowOf(e: Pick<DrawnEntry, "place" | "drawn" | "record">): string {
  return e.record?.id ?? structureIdAt("row", e.place, drawnKey(e.drawn, e.drawn.atoms.map((a) => a.id)));
}

/**
 * The question about one row. Its key says all an answer hangs on: the kind,
 * the row - another as soon as its drawing is -, the parts asked about and
 * the answers there are. So an answer holds for as long as the question is
 * the same one, and is never carried over to another.
 */
export const questionOf = (e: DrawnEntry, open: Open): AskedQuestion => questionOn(rowOf(e), open);
/** The question about the row known by `row` (`questionOf`): of an entry in 3D, workflow/entryRows `entryRow`. A match hangs besides on what is matched - which input, on which value, as it is said -, and on `also`, what goes with the row. */
export function questionOn(row: string, open: Open, also: readonly string[] = []): AskedQuestion {
  const text = JSON.stringify([open.kind, row, open.atoms, open.bonds, open.choices, open.every, ...(open.kind === "match" ? [open.said, ...also] : [])]);
  return { key: `${hash(text).toString(36)}-${hash(text, 0x01000193).toString(36)}`, row, ...open };
}

/** The answer to a question, where it has one it still offers. */
export function answerTo(answers: WorkflowStep["answers"], q: AskedQuestion): AskedAnswer | undefined {
  const a = answers?.[q.key];
  return a && offers(q, a.choice) ? a : undefined;
}

/**
 * The answer given to `q` on an earlier run, where the SMILES of what it offers were written otherwise then - by another writer - and its
 * key was so another (`questionOn`): of the same kind, row and parts asked about, with as many answers, each the `same` as one offered now.
 */
export function answerRespelt(step: Pick<WorkflowStep, "answers" | "ran">, q: AskedQuestion, same: (a: string, b: string) => boolean): AskedAnswer | undefined {
  const parts = (x: AskedQuestion) => JSON.stringify([x.kind, x.row, x.atoms, x.bonds, x.every, x.choices.length]);
  const now = parts(q);
  for (const before of step.ran?.answered ?? []) {
    const given = step.answers?.[before.key];
    if (!given || before.key === q.key || parts(before) !== now) continue;
    const at = before.choices.map((c) => q.choices.findIndex((x) => same(c, x)));
    if (at.includes(-1) || new Set(at).size !== at.length) continue;
    const k = before.choices.indexOf(given.choice);
    const choice = k < 0 ? given.choice : q.choices[at[k]];
    if (offers(q, choice)) return { ...given, choice };
  }
  return undefined;
}

/** What a step's run found open in what came into it: the questions that wait, those answered - each with the answer it went on by -, and the key of every one it met. */
export type LeftAsked = { asked: AskedQuestion[]; answered: AnsweredQuestion[]; met: Set<string> };
export const nothingAsked = (): LeftAsked => ({ asked: [], answered: [], met: new Set() });
/** A step's run has met question `q`, `given` its answer or none: kept as the one or the other, once however often it is met - of one structure that came in twice. */
export function questionMet(left: LeftAsked, q: AskedQuestion, given: Pick<AskedAnswer, "choice"> | undefined): void {
  if (left.met.has(q.key)) return;
  left.met.add(q.key);
  if (given) left.answered.push({ ...q, chosen: given.choice });
  else left.asked.push(q);
}

/** What is asked, by the kind of question, as the card's head says it. */
export const ASKED_AS: Record<AskedQuestion["kind"], string> = { stereo: "Which stereoisomer?", half: "Which of the two?", isomer: "Stereoisomer not known", match: "Which entry?", map: "Which map?", hydrogens: "How is it protonated?", electrons: "Are its electrons paired?", carrier: "Which atom carries the H?", reading: "Compare with the PDF", number: "Compare with the PDF" };
/** Whether stereoisomers are all that is asked about, left open or an OR group's. */
const ofStereo = (questions: readonly Pick<AskedQuestion, "kind">[]): boolean => questions.every((q) => q.kind === "stereo" || q.kind === "half");
/** What is asked by all of `questions`, at the card's head: their own kind's, where they are of one; of stereo left open and OR groups together, which stereoisomer; of others together, each kind's. */
export const askedAs = (questions: readonly Pick<AskedQuestion, "kind">[]): string => {
  const kinds = [...new Set(questions.map((q) => q.kind))];
  return kinds.length > 1 && !ofStereo(questions) ? kinds.map((k) => ASKED_AS[k]).filter((said, i, all) => all.indexOf(said) === i).join(" ") : ASKED_AS[kinds.length === 1 ? kinds[0] : "stereo"];
};
/** What `Every` makes of a question's row, by its name on the card. */
const everyNamed = (q: Pick<AskedQuestion, "kind" | "every">): string => (q.kind === "map" ? `Every map \u00b7 ${q.every}` : q.kind === "number" && q.every > 2 ? "All of them" : q.every === 2 ? "Both" : `Every stereoisomer \u00b7 ${q.every}`);
/** Those of electrons in no bond, for one structure and for all alike. */
const OF_ELECTRONS = [[PAIR, "Paired"], [RADICAL, "A radical"], [ASIDE, "Set aside"]] as const;
/** The kinds whose answers are all drawn, but to set aside. */
const DRAWN_ALONE: ReadonlySet<AskedQuestion["kind"]> = new Set(["match", "hydrogens", "carrier"]);
/** The answers a question has in words, after those it draws: each with its name on the card. */
export const wordsOf = (q: Pick<AskedQuestion, "kind" | "every">): (readonly [choice: string, name: string])[] =>
  q.kind === "electrons" ? [...OF_ELECTRONS] : q.kind === "reading" ? [[CHECKED, "Checked against the figure"]] : q.kind === "number" ? [[EVERY, everyNamed(q)]] : q.kind === "isomer" ? [[LEAVE, "Leave this one out"], [ASIDE, "Set aside"]] : DRAWN_ALONE.has(q.kind) ? [[ASIDE, "Set aside"]] : [[EVERY, everyNamed(q)], [ASIDE, "Set aside"]];
/** Those that mean the same for every one of `questions`, for the row that answers them all. */
export const wordsForAll = (questions: readonly Pick<AskedQuestion, "kind" | "every">[]): (readonly [choice: string, name: string])[] => {
  if (!ofStereo(questions) && questions.some((q) => q.kind !== questions[0].kind)) return [[ASIDE, "Set aside"]];
  if (questions[0]?.kind === "electrons") return [...OF_ELECTRONS];
  if (questions[0]?.kind === "isomer") return [[LEAVE, "Leave all out"], [ASIDE, "Set aside"]];
  if (questions.length && DRAWN_ALONE.has(questions[0].kind)) return [[ASIDE, "Set aside"]];
  const n = everyOf(questions);
  if (questions[0]?.kind === "map") return [[EVERY, `Every map \u00b7 ${n}`], [ASIDE, "Set aside"]];
  return [[EVERY, `Every stereoisomer \u00b7 ${n} structure${n === 1 ? "" : "s"}`], [ASIDE, "Set aside"]];
};

/** The answers drawn that mean the same for every one of `questions`: the forms of one molecule without its hydrogens, or with one its file does not place, where all of them are of it - its conformers. */
export const drawnForAll = (questions: readonly Pick<AskedQuestion, "kind" | "choices">[]): readonly string[] =>
  questions.length && questions.every((q) => (q.kind === "hydrogens" || q.kind === "carrier") && q.choices.join("\n") === questions[0].choices.join("\n")) ? questions[0].choices : [];

/**
 * What the `i`-th of `n` answers drawn is, in words, for who does not see it (its button on the card): a form of the molecule, or a
 * tautomer of it - the first as drawn (workflow/carriersAsked `waysDrawn`) -, else a stereoisomer. One that is called something, a map
 * or an entry, is called that.
 */
export const drawnNamed = (kind: AskedQuestion["kind"] | undefined, i: number, n: number): string =>
  `${kind === "hydrogens" ? "Form" : kind === "carrier" ? "Tautomer" : "Stereoisomer"} ${i + 1} of ${n}${kind === "carrier" && i === 0 ? ", as drawn" : ""}`;

/** What an answer a question has is called: as it is offered, in words, or by what is drawn. */
export const answerNamed = (w: Waiting, choice: string): string => {
  const { question: q, drawn } = w;
  return wordsOf(q).find(([c]) => c === choice)?.[1] ?? drawn?.get(choice)?.name ?? drawnNamed(q.kind, q.choices.indexOf(choice), q.choices.length);
};

/** What a row's question offers. */
export const offeredOf = ({ question: q, drawn }: Waiting): Offered => ({ pictures: q.choices, words: wordsOf(q), ...(drawn ? { called: q.choices.map((c) => drawn.get(c)!.name) } : {}), ...(q.kind === "map" ? { wide: true } : {}), of: q.kind });
/** What the row that answers them all offers. */
export const offeredAll = (waiting: readonly Waiting[]): Offered => ({ of: waiting[0]?.question.kind, pictures: drawnForAll(waiting.map((w) => w.question)), words: wordsForAll(waiting.map((w) => w.question)) });

/** Whether a question offers an answer. */
export const offers = (q: Pick<AskedQuestion, "kind" | "every" | "choices">, choice: string): boolean => q.choices.includes(choice) || wordsOf(q).some(([c]) => c === choice);

/** The answers a run went on by, of `answers`, the step's now: none to those it left waiting, and to those it met answered what it was answered then. */
export const answersRan = (answers: WorkflowStep["answers"], { asked = [], answered = [] }: Pick<StepRan, "asked" | "answered">): WorkflowStep["answers"] => {
  const waited = new Set(asked.map((q) => q.key));
  const then = new Map(answered.map((q) => [q.key, q.chosen]));
  const kept = Object.entries(answers ?? {}).flatMap(([key, a]) => (waited.has(key) ? [] : [[key, { ...a, choice: then.get(key) ?? a.choice }] as const]));
  return kept.length ? Object.fromEntries(kept) : undefined;
};

/** What a step's answers add to the key of what it runs on: nothing where it does not ask, or has none. */
export function answersStamp(step: Pick<WorkflowStep, "kind" | "answers">, options: OptionValues): string {
  const all = asks(step.kind, options) ? Object.entries(step.answers ?? {}) : [];
  return all.length ? `|answers${JSON.stringify(all.map(([key, a]) => [key, a.choice]).sort())}` : "";
}

/** A step's answers after a run that met the questions `met`, answered or not: one no question of this run matched, nor of the run before it, dropped; one missed for the first time kept, for an edit undone brings its question back. */
export function answersKept(answers: WorkflowStep["answers"], met: ReadonlySet<string>): WorkflowStep["answers"] {
  const kept = Object.entries(answers ?? {}).flatMap(([key, a]): [string, AskedAnswer][] => {
    const { missed, ...rest } = a;
    return met.has(key) ? [[key, rest]] : missed ? [] : [[key, { ...rest, missed: true }]];
  });
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** A question that waits: with its row's place among what comes into the step now, from 0, its atoms on the page where it is drawn there - in no order: a question's places are those of the page's -, what it is drawn as where it is held off it, and its choices that are no SMILES, called and drawn. One of a PDF's compounds (./rowsAsked): with the figures it was read from beside it, and called as the PDF calls it. */
export type Waiting = { question: AskedQuestion; place: number; ids?: readonly number[]; held?: DrawnEntry["drawn"]; drawn?: ReadonlyMap<string, ChoiceDrawn>; figures?: readonly FigureAsked[]; named?: string; several?: true };

/** The questions of a step's last run not answered since, whatever became of their rows: none where the step no longer asks. */
export function unanswered(step: Pick<WorkflowStep, "kind" | "ran" | "answers" | "options">): AskedQuestion[] {
  if (!step.ran?.asked?.length || !asks(step.kind, stepValues(step))) return [];
  return step.ran.asked.filter((q) => !answerTo(step.answers, q));
}

/** Those answered, each with the answer the step has now: the ones its last run met so, and the ones it left waiting that have been answered since. */
export function answeredOnes(step: Pick<WorkflowStep, "kind" | "ran" | "answers" | "options">): { question: AskedQuestion; answer: AskedAnswer }[] {
  const { asked = [], answered = [] } = step.ran ?? {};
  if ((!asked.length && !answered.length) || !asks(step.kind, stepValues(step))) return [];
  return [...answered, ...asked].flatMap((question) => {
    const answer = answerTo(step.answers, question);
    return answer ? [{ question, answer }] : [];
  });
}

/** What was answered at a step, as it stands: its question as one that waits is told, and the answer it has now. */
export type Answered = Waiting & { answer: AskedAnswer };

/**
 * What waits for an answer at a step, and of how many rows - or sides, where
 * several rows are mapped as one: the questions its
 * last run left, not answered since, each whose row still comes in as it was
 * drawn then. One whose row was drawn as another, or taken away, asks
 * nothing any more; the next run says what is open in it now. Nor does one
 * of whose choices an entry comes in no more. Apart from them, those that
 * have an answer, which may be another: they wait for nothing.
 */
export function waitingAt(doc: Flow, step: WorkflowStep): { waiting: Waiting[]; answered: Answered[]; of: number } {
  const had = new Map(answeredOnes(step).map((a) => [a.question.key, a.answer]));
  const open = [...unanswered(step), ...answeredOnes(step).map((a) => a.question)];
  if (!open.length) return { waiting: [], answered: [], of: 0 };
  const rows = cameIn(doc, step.id);
  const at = new Map(rows.map((r, i) => [r.id ?? "", i]));
  const [mine, others] = open.some((q) => q.kind === "match" || q.kind === "map") ? entriesIn(doc, step.id) : [new Map(), new Map()];
  const all = open.flatMap((question): Waiting[] => {
    // (one with no lasting id: known by its place and its drawing, worked out for those alone)
    const place = at.get(question.row) ?? rows.findIndex((r, i) => r.id == null && rowOf({ place: i, drawn: r.drawn() }) === question.row);
    const row = rows[place];
    const drawn = choicesDrawn(question, mine, others);
    return row && drawn !== null ? [{ question, place, ...(row.ids ? { ids: row.ids } : { held: row.drawn() }), ...(drawn ? { drawn } : {}) }] : [];
  });
  all.sort((p, q) => p.place - q.place);
  // (several entries mapped as one side are asked of once, by the first of them)
  const oneSide = all.reduce((n, { question }) => n + (question.kind === "map" && question.pair ? question.pair.side.length - 1 : 0), 0);
  return {
    waiting: all.filter((w) => !had.has(w.question.key)),
    answered: all.flatMap((w) => (had.has(w.question.key) ? [{ ...w, answer: had.get(w.question.key)! }] : [])),
    of: rows.length - oneSide,
  };
}

/** What has questions a conversation may be handed: a step, or a set of PDFs' compounds (./rowsProposed). */
export type Asker = Pick<WorkflowStep, "handed" | "proposed">;

/** `step` without what was proposed for the questions `keys`: itself, where nothing was. */
export function proposedLess<T extends Asker>(step: T, keys: Iterable<string>): T {
  const gone = new Set(keys);
  const { proposed, ...rest } = step;
  const left = Object.entries(proposed ?? {}).filter(([key]) => !gone.has(key));
  if (left.length === Object.keys(proposed ?? {}).length) return step;
  return (left.length ? { ...rest, proposed: Object.fromEntries(left) } : rest) as T;
}

/** `doc` with questions of a step answered, each with its choice - one answered before, with another: those it does not ask, or does not offer, and those answered so already, left out - `doc` itself where none is left. `at`: when; `by`: a conversation's, kept. What was proposed for them goes. */
export function answered(doc: WorkspaceDocument, id: number, given: readonly { key: string; choice: string }[], at: number, by?: "conversation"): WorkspaceDocument {
  const step = stepOf(doc, id);
  const askedNow = new Map([...(step?.ran?.answered ?? []), ...(step?.ran?.asked ?? [])].map((q) => [q.key, q]));
  const good = given.filter((g) => askedNow.has(g.key) && offers(askedNow.get(g.key)!, g.choice) && step?.answers?.[g.key]?.choice !== g.choice);
  if (!step || !good.length) return doc;
  const answers = { ...step.answers, ...Object.fromEntries(good.map((g) => [g.key, { choice: g.choice, at, ...(by ? { by } : {}) }])) };
  return { ...doc, steps: doc.steps!.map((s) => (s.id === id ? { ...proposedLess(s, good.map((g) => g.key)), answers } : s)) };
}

/**
 * `doc` with step `id`'s questions handed to a conversation, or to none: one
 * at a time holds them. To none in a state of the page that has no such
 * conversation - before it was made, or once it is deleted -: another may
 * be given its number there, and was handed nothing.
 */
export function handedTo(doc: WorkspaceDocument, id: number, conversation: number | null): WorkspaceDocument {
  const step = stepOf(doc, id);
  const now = step && askerHanded(doc, step, conversation);
  return now === step ? doc : { ...doc, steps: doc.steps!.map((s) => (s.id === id ? now! : s)) };
}
/** One that asks, handed to a conversation of `doc`, or to none: itself, where it was so. */
export function askerHanded<T extends Asker>(doc: Pick<WorkspaceDocument, "conversations">, of: T, conversation: number | null): T {
  const to = conversation != null && doc.conversations?.some((c) => c.id === conversation) ? conversation : undefined;
  if (of.handed === to) return of;
  const { handed: _handed, ...rest } = of;
  return { ...rest, ...(to != null ? { handed: to } : {}) } as T;
}

/** Who proposed what a conversation no longer there did: none's number (they begin at 1). */
const NO_CONVERSATION = 0;

/** `steps` - or sets - with the conversations they name - handed their questions, or having proposed for them - each by the number `to` gives it: handed to none where it gives none, what that one proposed kept for the person. A file numbers its conversations by their places (conversation/saved). */
export function conversationsNumbered<T extends Asker>(steps: readonly T[], to: (id: number) => number | undefined): T[] {
  return steps.map((step) => {
    if (step.handed == null && !step.proposed) return step;
    const { handed, proposed: said, ...rest } = step;
    const now = handed != null ? to(handed) : undefined;
    return { ...rest, ...(now != null ? { handed: now } : {}), ...(said ? { proposed: Object.fromEntries(Object.entries(said).map(([key, p]) => [key, { ...p, by: to(p.by) ?? NO_CONVERSATION }])) } : {}) } as T;
  });
}

/**
 * `doc` with what conversation `by` says of step `id`'s questions put down as
 * proposed: each question that still waits and that no other conversation's
 * proposal stands on, its choice one it offers - or none, left open. The
 * person's own answer is never written over: a question they answered waits
 * no more.
 */
export function proposed(doc: WorkspaceDocument, id: number, by: number, said: readonly { key: string; choice?: string; why?: string }[], at: number): WorkspaceDocument {
  const step = stepOf(doc, id);
  const now = step && askerProposed(step, waitingAt(doc, step).waiting, by, said, at);
  return now === step ? doc : { ...doc, steps: doc.steps!.map((s) => (s.id === id ? now! : s)) };
}
/** One that asks, with those of `said` put down as proposed that are of `waiting`, its questions now: itself, where none is. */
export function askerProposed<T extends Asker>(of: T, waiting: readonly Waiting[], by: number, said: readonly { key: string; choice?: string; why?: string }[], at: number): T {
  if (of.handed !== by) return of;
  const open = new Map(waiting.map((w) => [w.question.key, w.question]));
  const good = said.filter((g) => {
    const q = open.get(g.key);
    const other = of.proposed?.[g.key];
    return q && (g.choice == null || offers(q, g.choice)) && (!other || other.by === by);
  });
  if (!good.length) return of;
  return { ...of, proposed: { ...of.proposed, ...Object.fromEntries(good.map((g): [string, ProposedAnswer] => [g.key, { ...(g.choice != null ? { choice: g.choice } : {}), ...(g.why ? { why: g.why } : {}), by, at }])) } };
}

/** `doc` with the answers proposed for the questions `keys` kept as the step's: those whose question still waits as it was then; one that has changed or gone since is let go, and one left open stays so, with why. */
export function proposedKept(doc: WorkspaceDocument, id: number, keys: readonly string[], at: number): WorkspaceDocument {
  const step = stepOf(doc, id);
  if (!step) return doc;
  const open = new Set(waitingAt(doc, step).waiting.map((w) => w.question.key));
  const given = keys.flatMap((key) => (open.has(key) && step.proposed?.[key]?.choice != null ? [{ key, choice: step.proposed[key].choice }] : []));
  return proposedDiscarded(given.length ? answered(doc, id, given, at, "conversation") : doc, id, keys.filter((key) => !open.has(key)));
}

/** `doc` with what was proposed for the questions `keys` let go: they wait as before. */
export function proposedDiscarded(doc: WorkspaceDocument, id: number, keys: readonly string[]): WorkspaceDocument {
  const step = stepOf(doc, id);
  const less = step && proposedLess(step, keys);
  return !step || less === step ? doc : { ...doc, steps: doc.steps!.map((s) => (s.id === id ? less! : s)) };
}


type Askers = Pick<WorkspaceDocument, "sets" | "steps">;

/** Whether two states of a page differ in what is proposed for steps' questions, and sets', alone, whatever was said in its conversations. */
function onlyProposed(was: WorkspaceDocument, now: WorkspaceDocument): boolean {
  const same = (a: object, b: object, but: readonly string[]) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => but.includes(k) || (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
  const alike = (p: readonly object[] = [], q: readonly object[] = []) => p === q || (p.length === q.length && p.every((s, i) => same(s, q[i], ["proposed"])));
  return same(was, now, ["conversations", "sets", "steps"]) && alike(was.steps, now.steps) && alike(was.sets, now.sets);
}

/** A step that asks, or a set of PDFs' compounds, by its id. */
export type AskerId = { step: number; set?: undefined } | { set: number; step?: undefined };
/** The one `of` names, as it is in `doc`. */
export const askerOf = (doc: Askers, of: AskerId): Asker | undefined => (of.set != null ? doc.sets?.find((b) => b.id === of.set) : doc.steps?.find((s) => s.id === of.step));

/** What a turn proposed for steps' questions and sets', by step or set - its *Keep* and *Discard* are of those too -, and whether that is all it did to the page. */
export type Proposed = { of: (AskerId & { keys: string[] })[]; alone: boolean };
export const proposedOf = (was: WorkspaceDocument, now: WorkspaceDocument): Proposed | undefined => {
  const of = proposedBetween(was, now);
  return of.length ? { of, alone: onlyProposed(was, now) } : undefined;
};

/** The questions proposed answers were put down for between two states of a page, by step or set: what a turn's Keep and Discard are of. */
export function proposedBetween(was: Askers, now: Askers): Proposed["of"] {
  const news = <T>(p: readonly (Asker & { id: number })[] = [], q: readonly (Asker & { id: number })[] = [], as: (id: number, keys: string[]) => T): T[] => {
    const before = new Map(p.map((s) => [s.id, s.proposed]));
    return q.flatMap((s) => {
      const had = before.get(s.id);
      if (!s.proposed || s.proposed === had) return [];
      const keys = Object.entries(s.proposed).flatMap(([key, one]) => (had?.[key] === one ? [] : [key]));
      return keys.length ? [as(s.id, keys)] : [];
    });
  };
  return [...news(was.steps, now.steps, (step, keys) => ({ step, keys })), ...news(was.sets, now.sets, (set, keys) => ({ set, keys }))];
}

/** `doc` with what step `id`'s run left waiting, and what it met answered, kept with that run, and its answers settled by the questions it met. */
export function askedKept(doc: WorkspaceDocument, id: number, { asked, answered, met }: LeftAsked): WorkspaceDocument {
  return {
    ...doc,
    steps: doc.steps?.map((s) => {
      if (s.id !== id || !s.ran) return s;
      // (what was proposed, for the questions met again alone: one no longer asked has nothing to be kept for)
      const { answers, ...rest } = proposedLess(s, Object.keys(s.proposed ?? {}).filter((key) => !met.has(key)));
      const kept = answersKept(answers, met);
      return { ...rest, ran: { ...s.ran, ...(asked.length ? { asked: [...asked] } : {}), ...(answered.length ? { answered: [...answered] } : {}) }, ...(kept ? { answers: kept } : {}) };
    }),
  };
}

/** How many structures *Every* makes of all of `questions`, as the row that answers them all says it. */
export const everyOf = (questions: readonly Pick<AskedQuestion, "every">[]): number => questions.reduce((n, q) => n + q.every, 0);

const isText = (v: unknown, most: number): v is string => typeof v === "string" && v.length > 0 && v.length <= most;
const isPlace = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
const KEY = 40;
/** A question's pair a file kept, whole for its `n` choices - each map each place once - or none. */
function readPair(v: unknown, n: number): AskedQuestion["pair"] {
  const p = v as Partial<Record<keyof NonNullable<AskedQuestion["pair"]>, unknown>> | null;
  const rows = (x: unknown): x is string[] => Array.isArray(x) && x.length > 0 && x.every((id) => isText(id, 200));
  if (!p || typeof p !== "object" || !rows(p.side) || !rows(p.onto) || !Array.isArray(p.orders) || p.orders.length !== n) return undefined;
  if (!p.orders.every((o) => Array.isArray(o) && o.every(isPlace) && new Set(o).size === o.length && Math.max(-1, ...o) === o.length - 1)) return undefined;
  return { side: [...p.side], onto: [...p.onto], orders: (p.orders as number[][]).map((o) => [...o]) };
}
const SMILES_MOST = 4000;
/** How long why an answer is proposed may be: a line or two on the card. */
export const WHY_MOST = 160;

/** The questions a file kept with a run: each whole, or left out. */
export function readAsked(v: unknown): AskedQuestion[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((q: Partial<Record<keyof AskedQuestion, unknown>> | null): AskedQuestion[] => {
    if (!q || !isText(q.key, KEY) || typeof q.kind !== "string" || !Object.keys(ASKED_AS).includes(q.kind) || !isText(q.row, 200) || !isText(q.said, 400) || !isPlace(q.every)) return [];
    if (!Array.isArray(q.atoms) || !q.atoms.every(isPlace) || !Array.isArray(q.bonds) || !q.bonds.every((b) => Array.isArray(b) && b.length === 2 && b.every(isPlace))) return [];
    if (!Array.isArray(q.choices) || !q.choices.every((c) => isText(c, SMILES_MOST))) return [];
    const pair = readPair(q.pair, q.choices.length);
    if (q.kind === "map" && !pair) return [];
    return [{ key: q.key, kind: q.kind as AskedQuestion["kind"], row: q.row, said: q.said, atoms: [...(q.atoms as number[])], bonds: (q.bonds as [number, number][]).map(([a, b]) => [a, b]), choices: [...(q.choices as string[])], every: q.every, ...(q.kind === "map" ? { pair: pair! } : {}) }];
  });
}

/** Those a file kept with a run as answered: each whole, with an answer it offers, or left out. */
export const readAnswered = (v: unknown): AnsweredQuestion[] =>
  (Array.isArray(v) ? v : []).flatMap((one: { chosen?: unknown } | null) => {
    const chosen = one?.chosen;
    return typeof chosen === "string" ? readAsked([one]).flatMap((q) => (offers(q, chosen) ? [{ ...q, chosen }] : [])) : [];
  });

/** The answers a file kept with a step: each whole, or left out; none, where there are none. */
export function readAnswers(v: unknown): WorkflowStep["answers"] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const all = Object.entries(v as Record<string, Partial<Record<keyof AskedAnswer, unknown>> | null>).flatMap(([key, a]): [string, AskedAnswer][] =>
    isText(key, KEY) && a && isText(a.choice, SMILES_MOST) && typeof a.at === "number" && Number.isFinite(a.at) ? [[key, { choice: a.choice, at: a.at, ...(a.by === "conversation" ? { by: "conversation" as const } : {}), ...(a.missed === true ? { missed: true as const } : {}) }]] : [],
  );
  return all.length ? Object.fromEntries(all) : undefined;
}

/** What a file kept as proposed for a step's questions: each whole, or left out; none, where there is none. */
export function readProposed(v: unknown): WorkflowStep["proposed"] {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const all = Object.entries(v as Record<string, Partial<Record<keyof ProposedAnswer, unknown>> | null>).flatMap(([key, p]): [string, ProposedAnswer][] => {
    if (!isText(key, KEY) || !p || !isPlace(p.by) || typeof p.at !== "number" || !Number.isFinite(p.at)) return [];
    const [choice, why] = [isText(p.choice, SMILES_MOST) ? p.choice : undefined, isText(p.why, WHY_MOST) ? p.why : undefined];
    if (p.choice !== undefined && choice === undefined) return [];
    return [[key, { ...(choice ? { choice } : {}), ...(why ? { why } : {}), by: p.by, at: p.at }]];
  });
  return all.length ? Object.fromEntries(all) : undefined;
}

/** A row as what comes into a step has it: its lasting id, its atoms on the page where it is drawn there, and itself, drawn. */
export type RowIn = { id?: string; ids?: readonly number[]; drawn: () => DrawnEntry["drawn"]; record?: DrawnRecord };
