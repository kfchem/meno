import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import { styleOf } from "../../../../lib/chem/style";
import { EASE, eased } from "../../../theme/motion";
import { MOV_PX } from "../constants";
import { answersAll, answersHigh, answersLaid, ASKED, ASKED_W, firstShown, lineOver, linesOf, proposedHigh, ROWS_SHOWN, soleAnswer, type Offered, type ProposedShown } from "../workflow/askedCard";
import { answersOn } from "../workflow/answerOn";
import { answerNamed, askedAs, drawnForAll, drawnNamed, offeredAll, offeredOf, type Answered, type Waiting } from "../workflow/asked";
import { PX } from "../workflow/look";
import { HTML_DISTANCE, onLayer } from "../workflow/wireLanes";
import { useEasedValues, useFaded } from "../pageGl/faded";
import type { HitHandlers } from "../pageGl/PageHits";
import PageLayer from "../pageGl/PageLayer";
import { ANSWERED, answeredKey, answerPart, HEAD, questionCard, structures } from "../pageGl/questionCard";
import { figuresLaid, type FigureAsked } from "../workflow/figureAsked";
import { askedLit } from "./askedLit";
import CardDrawing2D from "./CardDrawing2D";
import CardFigure2D from "./CardFigure2D";
import { useLitShade } from "./litShade";
import PageHtml from "./PageHtml";
import { viewToSee } from "../utils/writingRoom";
import { setViewGoal, viewGoalOf } from "./viewGoal";
import { POINTED_SHADE } from "./selectionShade";
import SelectionShade2D from "./SelectionShade2D";
import { useEditorStore, useEditor } from "../store";
import type { Model, ProposedAnswer } from "../store/types";

/** Answers laid out once, by their SMILES and the style they are drawn in - none, one that cannot be; the oldest let go past so many. */
const laidOut = new Map<string, Model | null>();
const LAID_KEPT = 300;

/** An answer to be drawn: its SMILES, on the drawing of what is asked about - the row `of`, the first of those one answer is for. */
type Wanted = { choice: string; of: Waiting };

/** A drawing as it lies, wherever on the page that is: what an answer laid on it is kept by. */
const lying = (m: Model): string => {
  let is = lie.get(m);
  if (is == null) {
    const { x = 0, y = 0 } = m.atoms[0] ?? {};
    is = JSON.stringify([m.atoms.map((a) => [a.id, a.el, a.charge ?? 0, (a.x - x).toFixed(3), (a.y - y).toFixed(3)]), m.bonds.map((b) => [b.a, b.b, b.order, b.stereo, b.narrow])]);
    lie.set(m, is);
  }
  return is;
};
const lie = new WeakMap<Model, string>();

/** The answers `wanted` as drawings, each on the question's own drawing (workflow/answerOn), or where it cannot be laid out as its SMILES is: `undefined` till it is, `null` one that cannot be drawn. */
function useAnswersDrawn(wanted: readonly Wanted[], rowModel: (w: Waiting) => Model): (choice: string, of: Waiting) => Model | null | undefined {
  const docStyle = useEditor((st) => st.docStyle);
  const style = useMemo(() => styleOf(docStyle), [docStyle]);
  const seen = useMemo(() => JSON.stringify(docStyle), [docStyle]);
  const [, came] = useReducer((n: number) => n + 1, 0);
  // (those this card shows, kept as long as it does: by the question and the choice, the one last drawn till another has come)
  const own = useRef(new Map<string, Model | null>());
  const asked = useRef(new Set<string>());
  const keyOf = (choice: string, of: Waiting) => `${choice}|${of.question.key}`;
  const rows = new Map([...new Set(wanted.map((w) => w.of))].map((of) => [of, rowModel(of)]));
  const each = wanted.map(({ choice, of }) => ({ choice, of, key: keyOf(choice, of), laid: `${choice}|${of.question.kind}|${of.question.atoms}|${of.question.bonds}|${lying(rows.get(of)!)}|${seen}` }));
  for (const { key, laid } of each) if (laidOut.has(laid)) own.current.set(key, laidOut.get(laid)!);
  const there = useRef(true);
  useEffect(() => {
    there.current = true;
    return () => void (there.current = false);
  }, []);
  useEffect(() => {
    const news = each.filter(({ laid }) => !laidOut.has(laid) && !asked.current.has(laid));
    for (const { laid } of news) asked.current.add(laid);
    const put = (one: (typeof each)[number], m: Model | null) => {
      asked.current.delete(one.laid);
      if (laidOut.size >= LAID_KEPT) laidOut.delete(laidOut.keys().next().value!);
      laidOut.set(one.laid, m);
      own.current.set(one.key, m);
      if (there.current) came();
    };
    for (const of of new Set(news.map((n) => n.of))) {
      const these = news.filter((n) => n.of === of);
      const asSmiles = (choice: string) => smilesMadeDrawn(choice, style);
      void answersOn(rows.get(of)!, { ...of.question, choices: these.map((t) => t.choice) }, asSmiles)
        .catch(() => new Map<string, Model>())
        .then((on) => {
          for (const one of these) {
            const m = on.get(one.choice);
            if (m) put(one, m);
            else asSmiles(one.choice).then((drawn) => put(one, drawn), () => put(one, null));
          }
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- by what is wanted, as it lies
  }, [JSON.stringify(each.map((e) => e.laid)), style]);
  return (choice, of) => own.current.get(keyOf(choice, of));
}

/** What is proposed for a question, as its row shows it: a stereoisomer drawn, or the answer's words as they are offered. */
const proposedShown = (w: Waiting, p: ProposedAnswer | undefined): ProposedShown | undefined => {
  if (!p) return undefined;
  const name = offeredOf(w).words.find(([choice]) => choice === p.choice)?.[1];
  return { ...(p.choice != null ? { choice: p.choice } : {}), ...(name ? { name } : {}), ...(p.why ? { why: p.why } : {}) };
};
/** A conversation as the card names it. */
const conversationNamed = (id: number): string => `Conversation ${id}`;

/**
 * An open row's choices for the hand, the keyboard and the screen reader:
 * a button, itself unseen, over its one line and over each answer as the
 * card draws them (`at`, the top left of what opens); the one pointed at or
 * tabbed to is told (`onPoint`, an answer's place, or the line) and lit by
 * the card. `chosen`: the one that is the answer now.
 */
export function ChoiceButtons({ label, offered, chosen, at, onShut, onPick, onPoint }: { label: string; offered: Offered; chosen?: string; at: { x: number; y: number }; onShut: () => void; onPick: (choice: string) => void; onPoint: (what: number | "line", on: boolean) => void }) {
  const button = (what: number | "line", box: { x: number; top: number; w: number; h: number }) => ({
    className: "pointer-events-auto absolute cursor-pointer bg-transparent outline-none",
    style: { left: box.x, top: box.top, width: box.w, height: box.h },
    onPointerEnter: () => onPoint(what, true),
    onPointerLeave: () => onPoint(what, false),
    onFocus: () => onPoint(what, true),
    onBlur: () => onPoint(what, false),
  });
  return (
    <div style={onLayer(at.x, at.y)} onPointerDown={(e) => e.stopPropagation()}>
      <button aria-label={label} aria-expanded onClick={onShut} {...button("line", { x: 0, top: -ASKED.choice, w: ASKED_W / PX - 2 * ASKED.side, h: ASKED.choice })} />
      {answersLaid(offered).map(({ choice, name, called, ...box }, i) => (
        <button key={choice} aria-label={name ?? called?.join(" ") ?? drawnNamed(offered.of, i, offered.pictures.length)} aria-current={choice === chosen || undefined} onClick={() => onPick(choice)} {...button(i, box)} />
      ))}
    </div>
  );
}

/** What of the page's drawing a row pointed at is of, lit as a structure pointed at is (docs/LOOK.md, *Highlights*). */
function RowLit({ ids }: { ids: readonly number[] | undefined }) {
  const model = useEditor((st) => st.model);
  const lit = useMemo(() => {
    const atoms = new Set(ids);
    return { atoms, bonds: new Set(ids ? model.bonds.filter((b) => atoms.has(b.a) && atoms.has(b.b)).map((b) => b.id) : []) };
  }, [ids, model]);
  const { shown, atoms, bonds, ...going } = useLitShade(model, lit);
  return <SelectionShade2D shown={shown} atoms={atoms} bonds={bonds} color={POINTED_SHADE} {...going} />;
}

/**
 * The card of what a step asks (docs/WORKFLOWS.md, *A step that asks*),
 * under the step's own (its top left at `x`, `y`): how many of what came in
 * wait for an answer, three of them at a time - each as it is drawn, what is
 * open in it, and one row of choices that opens in place on the answers
 * drawn, then those in words - and, where more wait than it shows, one row
 * that answers them all. An answer takes its row off them, to those answered
 * (`answered`): one line at the card's foot, how many, folded till it is
 * pressed, that eases open on their rows in place - each with the answer it
 * has, whose same choices open on it, for another. Where none waits the card
 * is that line alone. Drawn with the page (pageGl/questionCard, by the page's
 * layer; its structures and the answers by the drawing's own, CardDrawing2D)
 * from `order`, at every zoom; HTML only the unseen buttons over an open
 * row's answers. A row pointed at lights its structure on the page.
 *
 * At its foot its questions are handed to a conversation whose frame holds
 * the step (`holding`), or taken back; what that one proposes (`proposed`)
 * stands under each row's choices, with why, kept or discarded there or all
 * at once, and folded away while the row is open.
 *
 * Of a set of PDFs' compounds (`set`), it stands beside the *To check* exit
 * and asks of the rows that gives (`rows` of them; workflow/rowsAsked), its
 * head alone till that is pressed: then one of them at a time, under the
 * page's own figure of it (components/CardFigure2D), *Earlier* and *Later*
 * going on to the others. There is no row that answers all, nor one that
 * keeps all proposed: each is compared by itself. Its foot is as a step's.
 */
export default function QuestionCard2D({ step, set, rows: rowsToCheck, x, y, waiting, answered = NONE_ANSWERED, of, order, opacity = 1, going = false, proposed, handed, holding = NO_ONE, onAnswer, onHand, onSettle }: { step?: number; set?: number; rows?: number; x: number; y: number; waiting: readonly Waiting[]; answered?: readonly Answered[]; of: number; order: number; opacity?: number; going?: boolean; proposed?: Readonly<Record<string, ProposedAnswer>>; handed?: number; holding?: readonly number[]; onAnswer: (answers: { key: string; choice: string }[]) => void; onHand?: (conversation: number | null) => void; onSettle?: (how: "keep" | "discard", keys: string[]) => void }) {
  const store = useEditorStore();
  const { camera, size, invalidate } = useThree();
  const model = useEditor((st) => st.model);
  const [from, setFrom] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  // (a set's: folded to its head, or out, one row at a time)
  const folds = set != null;
  const [unfolded, setUnfolded] = useState(false);
  const per = folds ? 1 : ROWS_SHOWN;
  const first = firstShown(from, waiting.length, per);
  const shown = folds && !unfolded ? NONE_WAITING : waiting.slice(first, first + per);
  // (those answered: folded away, or out, so many at a time as those that wait)
  const [seen, setSeen] = useState(false);
  const [fromHad, setFromHad] = useState(0);
  const firstHad = firstShown(fromHad, answered.length);
  const hadShown = seen ? answered.slice(firstHad, firstHad + ROWS_SHOWN) : NONE_ANSWERED;
  const all = !folds && answersAll(waiting.length);
  const toggle = (key: string) => setOpen((was) => (was === key ? null : key));
  const go = (by: number) => {
    setFrom(firstShown(Math.max(0, first + by), waiting.length, per));
    setOpen(null);
  };
  const goHad = (by: number) => {
    setFromHad(firstShown(Math.max(0, firstHad + by), answered.length));
    setOpen(null);
  };

  // (each row coming in and going out, those under one gone moving up, the card as tall as they make it: all eased, frame by frame)
  const paged = folds && unfolded && waiting.length > per;
  const rows = useFaded(shown.map((w, slot) => ({ w, slot, paged })), (r) => r.w.question.key);
  const hadRows = useFaded(hadShown.map((w, slot) => ({ w, slot, paged: false })), (r) => answeredKey(r.w.question.key));
  const every: { key: string; item: { w: Waiting; slot: number; paged: boolean }; opacity: number; leaving: boolean }[] = [...rows, ...hadRows];
  const outWas = useRef(new Map<string, number>());
  // (what an open row offers drawn: laid out as it opens, each coming as it is)
  const openHad = hadShown.find((w) => answeredKey(w.question.key) === open);
  const openRow: Waiting | undefined = shown.find((w) => w.question.key === open) ?? openHad;
  // (and what is proposed in the rows shown)
  const wants = (w: Waiting, is: (choice: string) => boolean): Wanted[] => (w.drawn ? [] : w.question.choices.filter(is).map((choice) => ({ choice, of: w })));
  const wanted = [
    ...(openRow ? wants(openRow, () => true) : open === "all" && waiting.length ? drawnForAll(waiting.map((w) => w.question)).map((choice) => ({ choice, of: waiting[0] })) : []),
    ...shown.flatMap((w) => wants(w, (c) => c === proposed?.[w.question.key]?.choice)),
    ...hadShown.flatMap((w) => wants(w, (c) => c === w.answer.choice)),
  ];
  // (each row's structure as it is drawn, made again only as the page's drawing changes; gone from the page while its row goes: as it last was)
  const rowsDrawn = useRef(new Map<string, { of: Waiting; model: Model; row: Model }>());
  const rowModel = (w: Waiting): Model => {
    const had = rowsDrawn.current.get(w.question.key);
    if (had && (w.held ? had.of.held === w.held : had.model === model)) return had.row;
    const row = w.held ?? drawnAt(model, w.ids!);
    if (had && !row.atoms.length) return had.row;
    // (unchanged by an edit elsewhere: the same one, so that nothing is laid out again)
    const now = { of: w, model, row: had && had.row.atoms.length === row.atoms.length && had.row.bonds.length === row.bonds.length && row.atoms.every((x, i) => x === had.row.atoms[i]) && row.bonds.every((x, i) => x === had.row.bonds[i]) ? had.row : row };
    rowsDrawn.current.set(w.question.key, now);
    return now.row;
  };
  const laid = useAnswersDrawn(wanted, rowModel);
  /** The question a drawing on the card is an answer to: the row's, or for one answer to all the first's. */
  const askedOf = (row: string): Waiting | undefined => (row === "all" ? waiting[0] : every.find((r) => r.key === row)?.item.w);
  // (a choice that is no SMILES: an entry, or a map on its pair, drawn as it is - workflow/entryRows `choicesDrawn` - once its row is open, or it is proposed)
  const own = new Map(every.flatMap((r) => (r.item.w.drawn && (open === r.key || r.leaving || proposed?.[r.key]?.choice != null || (outWas.current.get(r.key) ?? 0) > 0) ? [...r.item.w.drawn] : [])));
  const answerModel = (choice: string, row: string) => {
    const of = askedOf(row);
    return own.get(choice)?.drawn() ?? (of && laid(choice, of));
  };
  // (what stands proposed on the rows, each kept as it last was while it goes; and on all of them, those with an answer to keep)
  const blocks = useRef(new Map<string, ProposedShown>());
  for (const r of rows) {
    const now = proposedShown(r.item.w, proposed?.[r.key]);
    if (now) blocks.current.set(r.key, now);
  }
  for (const key of [...blocks.current.keys()]) if (!rows.some((r) => r.key === key)) blocks.current.delete(key);
  const standing = waiting.flatMap((w) => (proposed?.[w.question.key]?.choice != null ? [w.question.key] : []));
  const standingWas = useRef(standing.length);
  if (standing.length > 1) standingWas.current = standing.length;
  // (whom its questions may be handed to, or are)
  const handOffered = useRef<Offered>({ pictures: [], words: [] });
  if (holding.length) handOffered.current = { pictures: [], words: holding.map((id) => [String(id), conversationNamed(id)] as const) };
  const handedWas = useRef(handed);
  if (handed != null) handedWas.current = handed;
  // (offered while any waits; one they are with goes on reading what was answered, and can have it taken back)
  const canHand = !!onHand && (handed != null || (holding.length > 0 && waiting.length > 0));
  const values = useEasedValues(
    new Map([
      ["rows", shown.length],
      ["unfolded", folds && !unfolded ? 0 : 1],
      ["all", all ? 1 : 0],
      ["open:all", all && open === "all" ? 1 : 0],
      // (a set's rows are each compared by itself: what is proposed for them is kept one by one; its foot is out with it)
      ["foot:all", standing.length > 1 && !folds ? 1 : 0],
      ["foot:hand", canHand && (!folds || unfolded) ? 1 : 0],
      ["handed", handed != null ? 1 : 0],
      ["open:hand", handed == null && canHand && open === "hand" ? 1 : 0],
      ["head", waiting.length ? 1 : 0],
      ["had", answered.length ? 1 : 0],
      ["seen", seen && answered.length ? 1 : 0],
      ["hadRows", hadShown.length],
      ["hadPaged", seen && answered.length > ROWS_SHOWN ? 1 : 0],
      ...rows.flatMap((r): [string, number][] => [[`proposed:${r.key}`, proposed?.[r.key] ? 1 : 0], [`paged:${r.key}`, r.item.paged ? 1 : 0]]),
      ...every.flatMap((r): [string, number][] => [[`slot:${r.key}`, r.item.slot], [`open:${r.key}`, !r.leaving && open === r.key ? 1 : 0]]),
      ...hadRows.map((r): [string, number] => [`line:${r.key}`, lineOver(answerNamed(r.item.w, r.item.w.answer.choice))]),
      ...every.flatMap((r) => r.item.w.question.choices.map((choice): [string, number] => [`drawn:${r.key}:${choice}`, answerModel(choice, r.key) ? 1 : 0])),
      ...(all && waiting.length ? waiting[0].question.choices.map((choice): [string, number] => [`drawn:all:${choice}`, answerModel(choice, "all") ? 1 : 0]) : []),
    ]),
    200,
  );
  // (how far each row's answers are out; those of one going, as far as they were and gone with the row, by its own fade)
  const levels = new Map<string, number>(["all", "hand"].map((k) => [k, eased(EASE, values.get(`open:${k}`) ?? 0)]));
  for (const r of every) levels.set(r.key, r.leaving ? (outWas.current.get(r.key) ?? 0) * r.opacity : eased(EASE, values.get(`open:${r.key}`) ?? 0));
  for (const r of every) if (!r.leaving) outWas.current.set(r.key, levels.get(r.key)!);
  for (const key of [...outWas.current.keys()]) if (!levels.has(key)) outWas.current.delete(key);
  const out = (key: string) => levels.get(key) ?? 0;
  // (what the row that answers all offers, kept as it last was while it goes)
  const allOffered = useRef<Offered>({ pictures: [], words: [] });
  if (all) allOffered.current = offeredAll(waiting);
  const offers = new Map<string, Offered>([["all", allOffered.current], ["hand", handOffered.current], ...every.map((r): [string, Offered] => [r.key, offeredOf(r.item.w)])]);
  const pointable = [...offers].flatMap(([key, o]) => [`choice:${key}`, ...(out(key) > 0 ? answersLaid(o).map((_a, i) => answerPart(key, i)) : [])]);
  /** How much of a row what is proposed for it takes now, in page px: folded away as the row opens. */
  const blockOf = (key: string) => {
    const p = blocks.current.get(key);
    return p ? (values.get(`proposed:${key}`) ?? 0) * (1 - out(key)) * proposedHigh(p) : 0;
  };
  const settles = [...rows.map((r) => r.key), "all"].flatMap((key) => [`keep:${key}`, `discard:${key}`]);
  const lights = useEasedValues(new Map(["earlier", "later", "back", HEAD, ANSWERED, `${ANSWERED}-earlier`, `${ANSWERED}-later`, ...settles, ...pointable].map((p) => [p, pointed === p ? 1 : 0])));
  // (what is asked, and of how many, kept as it last was while its head goes; and how many are answered, while their line does)
  const asksWas = useRef({ asks: "", waiting: 0 });
  if (waiting.length) asksWas.current = { asks: askedAs(waiting.map((w) => w.question)), waiting: waiting.length };
  const hadWas = useRef(answered.length);
  if (answered.length) hadWas.current = answered.length;
  // (a set's one row and the next stand in one place, one going as the other comes: each has its share of the card, the two one whole between
  //  them - so that the card goes from the one's height straight to the other's, and both lie under the room their figures have now)
  const there = rows.reduce((sum, r) => sum + r.opacity, 0);
  const whole = !folds ? 1 : rows.length > 1 ? there || 1 : Math.max(1, there);
  const between = (each: (r: (typeof rows)[number]) => number) => rows.reduce((sum, r) => sum + (r.opacity / whole) * each(r), 0);
  const figuresNow = folds ? between((r) => figuresOf(r.item.w).high) : 0;
  const openOf = (key: string) => answersHigh(linesOf(offers.get(key)!));
  const faced = ({ key, item: { w, slot }, opacity: there, leaving }: (typeof every)[number]) => ({
    key,
    slot: values.get(`slot:${key}`) ?? slot,
    more: folds ? (there / whole) * ((leaving ? (outWas.current.get(key) ?? 0) : out(key)) * openOf(key) + blockOf(key) + figuresOf(w).high) : out(key) * openOf(key) + blockOf(key) + figuresOf(w).high * there,
    open: out(key) * openOf(key),
    ...(w.figures ? { figures: { laid: figuresOf(w).figures, high: folds ? figuresNow : figuresOf(w).high * there, called: w.figures.map((f) => f.called) } } : {}),
    ...(w.named != null ? { named: w.named } : {}),
    ...(w.several ? { several: true as const } : {}),
    block: blockOf(key),
    proposed: blocks.current.get(key),
    out: out(key),
    offered: offers.get(key),
    place: w.place,
    said: w.question.said,
    there,
    onPage: !!w.ids,
    going: leaving,
  });
  const rowsWas = useRef({ rows: 0, of });
  if (waiting.length) rowsWas.current = { rows: rowsToCheck ?? 0, of };
  const card = questionCard({
    key: folds ? `asked:set:${set}` : `asked:${step}`,
    ...(folds ? { folds: { out: values.get("unfolded")!, paged: between((r) => values.get(`paged:${r.key}`)!) }, counted: `${rowsWas.current.rows} of ${structures(rowsWas.current.of)} to check` } : {}),
    x,
    y,
    ...asksWas.current,
    of,
    head: values.get("head")!,
    rows: rows.map(faced),
    answered: {
      there: values.get("had")!,
      n: hadWas.current,
      out: eased(EASE, values.get("seen")!),
      rows: hadRows.map((r) => {
        const { answer, question, drawn } = r.item.w;
        // (its answer whole, on the lines it needs, the rows under it eased down for them)
        const row = faced(r);
        const line = values.get(`line:${r.key}`)! * r.opacity;
        return { ...row, more: row.more + line, line, answer: { choice: answer.choice, name: answerNamed(r.item.w, answer.choice), drawn: !drawn && question.choices.includes(answer.choice) } };
      }),
      count: values.get("hadRows")!,
      paged: values.get("hadPaged")!,
      earlier: firstHad,
      later: Math.max(0, answered.length - firstHad - ROWS_SHOWN),
    },
    count: values.get("rows")!,
    all: { there: values.get("all")!, more: out("all") * answersHigh(linesOf(allOffered.current)), out: out("all"), offered: allOffered.current },
    foot: {
      all: { there: values.get("foot:all")!, n: standingWas.current },
      hand: { there: values.get("foot:hand")!, handed: values.get("handed")!, with: conversationNamed(handedWas.current ?? 0), more: out("hand") * answersHigh(linesOf(handOffered.current)), out: out("hand"), offered: handOffered.current },
    },
    earlier: first,
    later: Math.max(0, waiting.length - first - per),
    pointed: (part) => lights.get(part) ?? 0,
    drawn: (choice, row) => (answerModel(choice, row) === null ? null : (values.get(`drawn:${row}:${choice}`) ?? 0)),
    opacity,
    going,
  });
  useEffect(() => invalidate());
  // (a row's answers out past the canvas's edge: once they are all out the view eases along for the row to be seen, as for a menu made larger, and stays)
  const allOut = open != null && out(open) >= 1 ? open : null;
  const box = useRef(card.regions);
  box.current = card.regions;
  useEffect(() => {
    const rects = allOut == null ? [] : box.current.flatMap((r) => ("rect" in r && r.part.slice(r.part.indexOf(":") + 1) === allOut ? [r.rect] : []));
    if (!rects.length) return;
    const cam = camera as THREE.OrthographicCamera;
    const seen = { x0: Math.min(...rects.map((r) => r.x0)), y0: Math.min(...rects.map((r) => r.y0)), x1: Math.max(...rects.map((r) => r.x1)), y1: Math.max(...rects.map((r) => r.y1)) };
    const to = viewToSee(seen, viewGoalOf(cam) ?? { x: cam.position.x, y: cam.position.y, zoom: cam.zoom || 1 }, size, store.getState().cover);
    if (!to) return;
    setViewGoal(cam, to);
    invalidate();
    // (as a row's answers have come out: the page moved after that is where the chemist put it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allOut]);

  // (each row's structure, what is asked about in it lit, made again only as it or the page's drawing changes)
  const parts = useRef(new Map<string, { of: Waiting; model: Model; part: Model }>());
  const partOf = (key: string, w: Waiting): Model => {
    const had = parts.current.get(key);
    if (had && had.of.question === w.question && (w.held ? had.of.held === w.held : had.model === model)) return had.part;
    const m = rowModel(w);
    const about = new Set([...w.question.atoms, ...w.question.bonds.flat()]);
    const part = askedLit(m, about);
    parts.current.set(key, { of: w, model, part });
    return part;
  };
  for (const key of [...parts.current.keys()]) if (!every.some((r) => r.key === key)) parts.current.delete(key);
  for (const key of [...rowsDrawn.current.keys()]) if (![...waiting, ...answered].some((w) => w.question.key === key) && !every.some((r) => r.item.w.question.key === key)) rowsDrawn.current.delete(key);

  /** The atoms on the page of the row `key`, where it is drawn there. */
  const idsOf = (key: string | undefined) => every.find((r) => r.key === key && !r.leaving)?.item.w.ids;
  const act = (part: string) => {
    if (part === HEAD) {
      setUnfolded((was) => !was);
      return setOpen(null);
    }
    if (part === "earlier") return go(-per);
    if (part === "later") return go(per);
    if (part === "back") return onHand?.(null);
    if (part === `${ANSWERED}-earlier`) return goHad(-ROWS_SHOWN);
    if (part === `${ANSWERED}-later`) return goHad(ROWS_SHOWN);
    if (part === ANSWERED) {
      setSeen((was) => !was);
      if (openHad) setOpen(null);
      return;
    }
    const [what, key] = [part.slice(0, part.indexOf(":")), part.slice(part.indexOf(":") + 1)];
    if (what === "choice") {
      // (a question with one answer alone: its line is that answer)
      const one = shown.some((w) => w.question.key === key) ? soleAnswer(offers.get(key)) : undefined;
      return one ? onAnswer([{ key, choice: one[0] }]) : toggle(key);
    }
    if (what === "keep" || what === "discard") return onSettle?.(what, key === "all" ? standing : [key]);
    const ids = what === "show" ? idsOf(key) : undefined;
    const atoms = ids ? store.getState().model.atoms.filter((a) => ids.includes(a.id)) : [];
    if (!atoms.length) return;
    const [xs, ys] = [atoms.map((a) => a.x), atoms.map((a) => a.y)];
    store.getState().requestShow({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
  };
  const on: HitHandlers = {
    hover: (_key, part, over) => setPointed((was) => pointedNow(was, part, over)),
    // (a press let go where it was: a click)
    down: (_key, part, e) => {
      if (part === "card" || part.startsWith("row:")) return;
      const up = (u: PointerEvent) => {
        window.removeEventListener("pointerup", up, true);
        if (Math.hypot(u.clientX - e.screen.x, u.clientY - e.screen.y) <= MOV_PX) act(part);
      };
      window.addEventListener("pointerup", up, true);
    },
  };
  const pointedRow = pointed?.match(/^(?:row|show|choice|keep|discard|answer\d+):(.*)$/s)?.[1];
  const lit = going ? undefined : idsOf(pointedRow);
  const answering = going
    ? null
    : openRow
      ? openHad
        ? {
            row: answeredKey(openHad.question.key),
            label: `Change the answer for structure ${openHad.place + 1}`,
            chosen: openHad.answer.choice,
            // (its row stays, with what it was answered now)
            pick: (choice: string) => {
              setOpen(null);
              setPointed(null);
              onAnswer([{ key: openHad.question.key, choice }]);
            },
          }
        : { row: openRow.question.key, label: `Choose for ${openRow.named ?? `structure ${openRow.place + 1}`}`, pick: (choice: string) => onAnswer([{ key: openRow.question.key, choice }]) }
      : open === "all" && all
        ? { row: open, label: `Answer all ${waiting.length}`, pick: (choice: string) => onAnswer(waiting.map((w) => ({ key: w.question.key, choice }))) }
        : open === "hand" && handed == null && canHand
          ? {
              row: open,
              label: "Hand to a conversation",
              pick: (id: string) => {
                setOpen(null);
                setPointed(null);
                onHand?.(Number(id));
              },
            }
          : null;
  // (a conversation pointed at among those it may be handed to: its frame lit, as its own card pointed at lights it)
  const frame = answering?.row === "hand" ? holding.find((_id, i) => pointed === answerPart("hand", i)) : undefined;
  useEffect(() => {
    if (frame == null) return;
    store.getState().setHoveredConversation(frame);
    return () => store.getState().setHoveredConversation(null);
  }, [frame, store]);
  return (
    <>
      <RowLit ids={lit} />
      <PageLayer shapes={card.shapes} texts={card.texts} icons={card.icons} regions={card.regions} on={on} order={order} />
      {every.map(({ key, item: { w } }) => {
        // (one answered whose line has not begun to open: nowhere yet)
        const rect = card.drawings.get(key);
        return rect && <CardDrawing2D key={key} part={partOf(key, w)} rect={rect} order={order} opacity={card.strong.get(key)!} />;
      })}
      {rows.flatMap(({ key, item: { w } }) =>
        (card.figures.get(key) ?? []).map((rect, i) => <CardFigure2D key={`${key}:${i}`} pdf={w.figures![i].pdf} page={w.figures![i].page} box={figuresOf(w).figures[i].box} rect={rect} order={order} opacity={card.strong.get(key)!} />),
      )}
      {card.answers.map((a) => {
        const part = answerModel(a.choice, a.row);
        const of = askedOf(a.row);
        // (as large as the question's own drawing, so that they differ in what is asked alone; an entry or a map as large as it fits)
        return part && <CardDrawing2D key={a.key} part={part} like={of && !of.drawn ? rowModel(of) : undefined} rect={a.rect} order={order} opacity={a.opacity} />;
      })}
      {answering && (
        <PageHtml transform distanceFactor={HTML_DISTANCE} position={[0, 0, 0]} zIndexRange={[17, 17]} pointerEvents="none">
          <div style={{ position: "relative", width: 0, height: 0 }}>
            <ChoiceButtons
              key={answering.row}
              label={answering.label}
              offered={offers.get(answering.row)!}
              chosen={"chosen" in answering ? answering.chosen : undefined}
              at={card.choices.get(answering.row)!}
              onShut={() => toggle(answering.row)}
              onPick={answering.pick}
              onPoint={(what, over) => setPointed((was) => pointedNow(was, what === "line" ? `choice:${answering.row}` : answerPart(answering.row, what), over))}
            />
          </div>
        </PageHtml>
      )}
    </>
  );
}

const NO_ONE: readonly number[] = [];
const NONE_ANSWERED: readonly Answered[] = [];
const NONE_WAITING: readonly Waiting[] = [];

/** Where a question's figures lie in its row, and how tall they are: worked out once for each. */
const laidFigures = new WeakMap<readonly FigureAsked[], ReturnType<typeof figuresLaid>>();
function figuresOf({ figures }: Pick<Waiting, "figures">): ReturnType<typeof figuresLaid> {
  if (!figures) return NO_FIGURES;
  const had = laidFigures.get(figures);
  if (had) return had;
  const made = figuresLaid(figures, ASKED_W / PX - 2 * ASKED.side);
  laidFigures.set(figures, made);
  return made;
}
const NO_FIGURES: ReturnType<typeof figuresLaid> = { figures: [], high: 0 };

/** What is pointed at once the pointer comes onto `part` or leaves it. */
const pointedNow = (was: string | null, part: string, over: boolean): string | null => (over ? part : was === part ? null : was);

/** The structure of atoms `ids` as the page draws it, its atoms in their order. */
function drawnAt(model: Model, ids: readonly number[]): Model {
  const own = new Set(ids);
  return { atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
}
