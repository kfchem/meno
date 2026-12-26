/**
 * What a set of PDFs' compounds asks beside its *To check* exit
 * (docs/PDF.md, *Asked beside To check*): of each row that exit gives, by
 * the same rule (utils/rowCheck), what the chemist is to say of it -
 * whether it is as the figure has it, or which structure has a number the
 * PDF sets under several. Worked out of the page as it is, and kept
 * nowhere: a row put right by hand is no row to check, so nothing is asked
 * of it again. An answer is an edit of its row, as one made by hand is.
 * Pure.
 */
import { setFigureChecked, type WorkspaceDocument } from "../document";
import type { CompoundSource, FigureSpot, Model, WorkflowSet } from "../store/types";
import { numberDoubted, pagesSaid, rowNumbers, rowPages } from "../utils/compoundSet";
import { rowCheck, rowDoubts, type RowDoubts } from "../utils/rowCheck";
import { EVERY, offers, proposedLess, questionOn, type Waiting } from "./asked";
import { CHECKED } from "./answers";
import { setMembers } from "./entries";
import type { ChoiceDrawn } from "./entryRows";
import { figureOf, type FigureAsked } from "./figureAsked";
import { findSet, setsAside, type Flow } from "./flow";

/** A question about rows of the set: as one that waits at a step is told, with the page's figures beside it, what its row is called, and whether its structure is drawn in its row - not where several are asked about, which its answers draw; `figureBy` and `idsBy`, the figure and the atoms of each of those, by its answer; `whole`, all that is in doubt, where the card says the first of it. */
export type RowAsked = Waiting & { figures: readonly FigureAsked[]; named: string; several?: true; figureBy?: ReadonlyMap<string, FigureAsked>; idsBy?: ReadonlyMap<string, readonly number[]>; whole?: string };

/** A row to check: its place in the set, its atoms, its sources, and what its drawing has in doubt. */
type Row = { place: number; id: string; ids: readonly number[]; sources: readonly CompoundSource[]; doubts?: RowDoubts };

const calledBy = (sources: readonly CompoundSource[]): string => [rowNumbers(sources).join(", "), pagesSaid(rowPages(sources))].filter(Boolean).join(" \u00b7 ");

/** `said`, the first of it, and how much more there is. */
const firstSaid = (said: readonly string[]): string => (said.length > 1 ? `${said[0]} \u00b7 ${said.length - 1} more` : (said[0] ?? ""));

const NONE: { waiting: RowAsked[]; rows: number; of: number } = { waiting: [], rows: 0, of: 0 };

/** What set `set` of PDFs' compounds asks: each question, in the set's order - a number's at the first row that has it to check -, how many rows are to check, and of how many. */
export function rowsAsked(doc: Flow, set: WorkflowSet): { waiting: RowAsked[]; rows: number; of: number } {
  if (!setsAside(set)) return NONE;
  const { structures, records } = setMembers(doc, set);
  const all = structures.map((ids, place): Row => ({ place, id: records[place]?.id ?? `row:${place}`, ids, sources: records[place]?.sources ?? [] }));
  const open = all.filter((r) => rowCheck(doc.model, r.ids, r.sources) != null);
  if (!open.length) return { ...NONE, of: all.length };
  const placeOf = new Map(doc.model.atoms.map((a, i) => [a.id, i]));
  const spotsOf = (ids: readonly number[]): FigureSpot[] => ids.flatMap((id) => doc.model.atoms[placeOf.get(id) ?? -1]?.seen ?? []);
  const drawn = (ids: readonly number[]) => (): Model => {
    const own = new Set(ids);
    return { atoms: doc.model.atoms.filter((a) => own.has(a.id)), bonds: doc.model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
  };
  const asked = new Set<string>();
  const waiting = open.flatMap((r): RowAsked[] => {
    // (first whose its number is: the rows that have it too, where any is left)
    const doubted = [...new Set(r.sources.filter(numberDoubted).map((s) => s.label!))];
    const numbers = doubted.flatMap((label) => {
      const rows = all.filter((x) => x.sources.some((s) => s.label === label));
      return rows.length > 1 ? [{ label, rows }] : [];
    });
    if (numbers.length) return numbers.flatMap(({ label, rows }) => (asked.has(label) ? [] : (asked.add(label), [numberAsked(label, rows, r.place, spotsOf, drawn)])));
    return [readingAsked(doc.model, r, placeOf, spotsOf)];
  });
  return { waiting, rows: open.length, of: all.length };
}

/** Which of the rows `rows` has the number `label`. */
function numberAsked(label: string, rows: readonly Row[], place: number, spotsOf: (ids: readonly number[]) => FigureSpot[], drawn: (ids: readonly number[]) => () => Model): RowAsked {
  const own = rows.map((r) => r.sources.filter((s) => s.label === label));
  const called = own.map((s, i) => [i ? "That one" : "This one", pagesSaid(rowPages(s))].filter(Boolean).join(" \u00b7 "));
  const figures = rows.map((r, i) => figureOf(own[i], spotsOf(r.ids), [], called[i]));
  const question = questionOn(label, { kind: "number", said: `Which structure is ${label}?`, atoms: [], bonds: [], choices: rows.map((r) => r.id), every: rows.length });
  return {
    question,
    place,
    ids: rows.flatMap((r) => r.ids),
    drawn: new Map(rows.map((r, i): [string, ChoiceDrawn] => [r.id, { name: called[i], drawn: drawn(r.ids) }])),
    figures: figures.flatMap((f) => f ?? []),
    idsBy: new Map(rows.map((r) => [r.id, r.ids])),
    figureBy: new Map(rows.flatMap((r, i) => (figures[i] ? [[r.id, figures[i]] as const] : []))),
    named: label,
    several: true,
  };
}

/** Whether row `r` is as its figure has it. */
function readingAsked(model: Model, r: Row, placeOf: ReadonlyMap<number, number>, spotsOf: (ids: readonly number[]) => FigureSpot[]): RowAsked {
  const { atoms, bonds, said, filled } = rowDoubts(model, r.ids);
  const own = [...r.ids].sort((a, b) => placeOf.get(a)! - placeOf.get(b)!);
  const at = new Map(own.map((id, i) => [id, i]));
  const ends = bonds.length ? model.bonds.filter((b) => bonds.includes(b.id)).map((b): [number, number] => [b.a, b.b]) : [];
  const of = r.sources.flatMap((s) => (s.unsure && !s.checked ? [s.unsure] : []));
  const all = [...new Set([...of, ...filled, ...said])];
  return {
    ...(all.length > 1 ? { whole: all.join(" \u00b7 ") } : {}),
    question: questionOn(r.id, { kind: "reading", said: firstSaid(all), atoms: atoms.map((id) => at.get(id)!), bonds: ends.map(([a, b]) => [at.get(a)!, at.get(b)!]), choices: [], every: 0 }),
    place: r.place,
    ids: r.ids,
    figures: [figureOf(r.sources, spotsOf(r.ids), spotsOf([...atoms, ...ends.flat()]))].flatMap((f) => f ?? []),
    named: calledBy(r.sources),
  };
}

/** `doc` with a set's sources changed, by the member each is of. */
const sourcesAs = (doc: WorkspaceDocument, set: WorkflowSet, as: (id: string, s: CompoundSource) => CompoundSource): WorkspaceDocument => ({
  ...doc,
  sets: doc.sets!.map((b) => (b.id !== set.id ? b : { ...b, members: b.members!.map((m, place) => ("structure" in m && m.record?.sources ? { ...m, record: { ...m.record, sources: m.record.sources.map((s) => as(m.record!.id ?? `row:${place}`, s)) } } : m)) })),
});

/** A source whose tie to its number the chemist has said is so; and one whose number they have said is another structure's. */
const asSaid = (s: CompoundSource): CompoundSource => (s.unsure ? { ...s, checked: true } : s);
const notIts = ({ label, unsure: _unsure, checked: _checked, ...s }: CompoundSource): CompoundSource => ({ ...s, was: label! });

/**
 * `doc` with questions of set `id` answered, each with its choice: a row
 * said to be as its figure has it is checked, as *Checked against the
 * figure* in its menu checks it; a number is the row's that has it, and no
 * longer the others', whose structures stay - or all of theirs. `doc` itself
 * where none of them is asked, or offered.
 */
export function rowsAnswered(doc: WorkspaceDocument, id: number, given: readonly { key: string; choice: string }[]): WorkspaceDocument {
  return given.reduce((d, { key, choice }) => {
    const set = findSet(d, id);
    const w = set && rowsAsked(d, set).waiting.find((x) => x.question.key === key);
    if (!w || !offers(w.question, choice)) return d;
    const now = rowAnswered(d, set, w, choice);
    // (what a conversation proposed for it goes with the question: ./rowsProposed)
    return now === d || !set.proposed ? now : { ...now, sets: now.sets!.map((b) => (b.id === id ? proposedLess(b, [key]) : b)) };
  }, doc);
}

function rowAnswered(doc: WorkspaceDocument, set: WorkflowSet, { question: q, ids }: RowAsked, choice: string): WorkspaceDocument {
  if (q.kind === "number") return sourcesAs(doc, set, (row, s) => (s.label !== q.row ? s : choice === EVERY || choice === row ? asSaid(s) : notIts(s)));
  if (choice !== CHECKED) return doc;
  const checked = setFigureChecked(doc, ids!, true);
  // (one no atom of which was read from a figure any more, drawn anew: what is in doubt is its number alone)
  return checked === doc ? sourcesAs(doc, set, (row, s) => (row === q.row ? asSaid(s) : s)) : checked;
}
