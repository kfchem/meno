import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import { styleOf } from "../../../../lib/chem/style";
import { COLORS } from "../../../theme/colors";
import { EASE, eased } from "../../../theme/motion";
import { MOV_PX } from "../constants";
import { answersAll, answersHigh, answersLaid, ASKED, ASKED_W, firstShown, linesOf, ROWS_SHOWN, type Offered } from "../workflow/askedCard";
import { ASIDE, EVERY, everyOf, type Waiting } from "../workflow/asked";
import { HTML_DISTANCE, onLayer, PX } from "../workflow/look";
import { useEasedValues, useFaded } from "../pageGl/faded";
import type { HitHandlers } from "../pageGl/PageHits";
import PageLayer from "../pageGl/PageLayer";
import { answerPart, questionCard, structures } from "../pageGl/questionCard";
import CardDrawing2D from "./CardDrawing2D";
import { useLitShade } from "./litShade";
import PageHtml from "./PageHtml";
import { POINTED_SHADE } from "./selectionShade";
import SelectionShade2D from "./SelectionShade2D";
import { useEditorStore, useEditor } from "../store";
import type { Model } from "../store/types";

/** Answers laid out once, by their SMILES and the style they are drawn in - none, one that cannot be; the oldest let go past so many. */
const laidOut = new Map<string, Model | null>();
const LAID_KEPT = 300;

/** The answers `smiles` as drawings, each laid out as the step will draw it: `undefined` till it is, `null` one that cannot be. */
function useAnswersDrawn(smiles: readonly string[]): (smiles: string) => Model | null | undefined {
  const docStyle = useEditor((st) => st.docStyle);
  const style = useMemo(() => styleOf(docStyle), [docStyle]);
  const seen = useMemo(() => JSON.stringify(docStyle), [docStyle]);
  const [, came] = useReducer((n: number) => n + 1, 0);
  // (those this card shows, kept as long as it does)
  const own = useRef(new Map<string, Model | null>());
  const asked = useRef(new Set<string>());
  const keyOf = (one: string) => `${one}|${seen}`;
  for (const one of smiles) if (!own.current.has(keyOf(one)) && laidOut.has(keyOf(one))) own.current.set(keyOf(one), laidOut.get(keyOf(one))!);
  const there = useRef(true);
  useEffect(() => {
    there.current = true;
    return () => void (there.current = false);
  }, []);
  useEffect(() => {
    for (const one of smiles) {
      const key = `${one}|${seen}`;
      if (own.current.has(key) || asked.current.has(key)) continue;
      asked.current.add(key);
      const put = (m: Model | null) => {
        if (laidOut.size >= LAID_KEPT) laidOut.delete(laidOut.keys().next().value!);
        laidOut.set(key, m);
        own.current.set(key, m);
        if (there.current) came();
      };
      smilesMadeDrawn(one, style).then(put, () => put(null));
    }
  }, [smiles, seen, style]);
  return (one) => own.current.get(keyOf(one));
}

const offeredOf = ({ question: q }: Waiting): Offered => ({ pictures: q.choices, words: [[EVERY, q.every === 2 ? "Both" : `Every stereoisomer \u00b7 ${q.every}`], [ASIDE, "Set aside"]] });
const offeredAll = (waiting: readonly Waiting[]): Offered => ({ pictures: [], words: [[EVERY, `Every stereoisomer \u00b7 ${structures(everyOf(waiting.map((w) => w.question)))}`], [ASIDE, "Set aside"]] });

/**
 * An open row's choices for the hand, the keyboard and the screen reader:
 * a button, itself unseen, over its one line and over each answer as the
 * card draws them (`at`, the top left of what opens); the one pointed at or
 * tabbed to is told (`onPoint`, an answer's place, or the line) and lit by
 * the card.
 */
export function ChoiceButtons({ label, offered, at, onShut, onPick, onPoint }: { label: string; offered: Offered; at: { x: number; y: number }; onShut: () => void; onPick: (choice: string) => void; onPoint: (what: number | "line", on: boolean) => void }) {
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
      {answersLaid(offered).map(({ choice, name, ...box }, i) => (
        <button key={choice} aria-label={name ?? `Stereoisomer ${i + 1} of ${offered.pictures.length}`} onClick={() => onPick(choice)} {...button(i, box)} />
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
 * that answers them all. An answer takes its row off the card; nothing more
 * is said of it. Drawn with the page (pageGl/questionCard, by the page's
 * layer; its structures and the answers by the drawing's own, CardDrawing2D)
 * from `order`, at every zoom; HTML only the unseen buttons over an open
 * row's answers. A row pointed at lights its structure on the page.
 */
export default function QuestionCard2D({ step, x, y, waiting, of, order, opacity = 1, going = false, onAnswer }: { step: number; x: number; y: number; waiting: readonly Waiting[]; of: number; order: number; opacity?: number; going?: boolean; onAnswer: (answers: { key: string; choice: string }[]) => void }) {
  const store = useEditorStore();
  const invalidate = useThree((st) => st.invalidate);
  const model = useEditor((st) => st.model);
  const [from, setFrom] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const first = firstShown(from, waiting.length);
  const shown = waiting.slice(first, first + ROWS_SHOWN);
  const all = answersAll(waiting.length);
  const toggle = (key: string) => setOpen((was) => (was === key ? null : key));
  const go = (by: number) => {
    setFrom(firstShown(Math.max(0, first + by), waiting.length));
    setOpen(null);
  };

  // (each row coming in and going out, those under one gone moving up, the card as tall as they make it: all eased, frame by frame)
  const rows = useFaded(shown.map((w, slot) => ({ w, slot })), (r) => r.w.question.key);
  // (what an open row offers drawn: laid out as it opens, each coming as it is)
  const openRow = shown.find((w) => w.question.key === open);
  const answerModel = useAnswersDrawn(openRow?.question.choices ?? NONE);
  const values = useEasedValues(
    new Map([
      ["rows", shown.length],
      ["all", all ? 1 : 0],
      ["open:all", all && open === "all" ? 1 : 0],
      ...rows.flatMap((r): [string, number][] => [[`slot:${r.key}`, r.item.slot], [`open:${r.key}`, !r.leaving && open === r.key ? 1 : 0]]),
      ...rows.flatMap((r) => r.item.w.question.choices.map((choice): [string, number] => [`drawn:${choice}`, answerModel(choice) ? 1 : 0])),
    ]),
    200,
  );
  // (how far each row's answers are out; those of one going, as far as they were and gone with the row, by its own fade)
  const outWas = useRef(new Map<string, number>());
  const levels = new Map<string, number>([["all", eased(EASE, values.get("open:all") ?? 0)]]);
  for (const r of rows) levels.set(r.key, r.leaving ? (outWas.current.get(r.key) ?? 0) * r.opacity : eased(EASE, values.get(`open:${r.key}`) ?? 0));
  for (const r of rows) if (!r.leaving) outWas.current.set(r.key, levels.get(r.key)!);
  for (const key of [...outWas.current.keys()]) if (!levels.has(key)) outWas.current.delete(key);
  const out = (key: string) => levels.get(key) ?? 0;
  // (what the row that answers all offers, kept as it last was while it goes)
  const allOffered = useRef<Offered>({ pictures: [], words: [] });
  if (all) allOffered.current = offeredAll(waiting);
  const offers = new Map<string, Offered>([["all", allOffered.current], ...rows.map((r): [string, Offered] => [r.key, offeredOf(r.item.w)])]);
  const pointable = [...offers].flatMap(([key, o]) => [`choice:${key}`, ...(out(key) > 0 ? answersLaid(o).map((_a, i) => answerPart(key, i)) : [])]);
  const lights = useEasedValues(new Map(["earlier", "later", ...pointable].map((p) => [p, pointed === p ? 1 : 0])));
  const card = questionCard({
    key: `asked:${step}`,
    x,
    y,
    waiting: waiting.length,
    of,
    rows: rows.map(({ key, item: { w, slot }, opacity: there, leaving }) => ({
      key,
      slot: values.get(`slot:${key}`) ?? slot,
      more: out(key) * answersHigh(linesOf(offers.get(key)!)),
      out: out(key),
      offered: offers.get(key),
      place: w.place,
      said: w.question.said,
      there,
      onPage: !!w.ids,
      going: leaving,
    })),
    count: values.get("rows")!,
    all: { there: values.get("all")!, more: out("all") * answersHigh(linesOf(allOffered.current)), out: out("all"), offered: allOffered.current },
    earlier: first,
    later: waiting.length - first - shown.length,
    pointed: (part) => lights.get(part) ?? 0,
    drawn: (choice) => (answerModel(choice) === null ? null : (values.get(`drawn:${choice}`) ?? 0)),
    opacity,
    going,
  });
  useEffect(() => invalidate());

  // (each row's structure, what is asked about in it lit, made again only as it or the page's drawing changes)
  const parts = useRef(new Map<string, { of: Waiting; model: Model; part: Model }>());
  const partOf = (key: string, w: Waiting): Model => {
    const had = parts.current.get(key);
    if (had && had.of.question === w.question && (w.held ? had.of.held === w.held : had.model === model)) return had.part;
    const m = w.held ?? drawnAt(model, w.ids!);
    // (gone from the page while its row goes: as it last was)
    if (had && !m.atoms.length) return had.part;
    const about = new Set([...w.question.atoms, ...w.question.bonds.flat()]);
    const part = { ...m, atoms: m.atoms.map((a, i) => (about.has(i) ? { ...a, highlight: COLORS.base } : a)) };
    parts.current.set(key, { of: w, model, part });
    return part;
  };
  for (const key of [...parts.current.keys()]) if (!rows.some((r) => r.key === key)) parts.current.delete(key);

  const act = (part: string) => {
    if (part === "earlier") return go(-ROWS_SHOWN);
    if (part === "later") return go(ROWS_SHOWN);
    const [what, key] = [part.slice(0, part.indexOf(":")), part.slice(part.indexOf(":") + 1)];
    if (what === "choice") return toggle(key);
    const ids = what === "show" ? shown.find((w) => w.question.key === key)?.ids : undefined;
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
  const pointedRow = pointed?.match(/^(?:row|show|choice|answer\d+):(.*)$/s)?.[1];
  const lit = going ? undefined : shown.find((w) => w.question.key === pointedRow)?.ids;
  const answering = going
    ? null
    : openRow
      ? { row: openRow.question.key, label: `Choose for structure ${openRow.place + 1}`, pick: (choice: string) => onAnswer([{ key: openRow.question.key, choice }]) }
      : open === "all" && all
        ? { row: open, label: `Answer all ${waiting.length}`, pick: (choice: string) => onAnswer(waiting.map((w) => ({ key: w.question.key, choice }))) }
        : null;
  return (
    <>
      <RowLit ids={lit} />
      <PageLayer shapes={card.shapes} texts={card.texts} icons={card.icons} regions={card.regions} on={on} order={order} />
      {rows.map(({ key, item: { w }, opacity: there }) => (
        <CardDrawing2D key={key} part={partOf(key, w)} rect={card.drawings.get(key)!} order={order} opacity={opacity * there} />
      ))}
      {card.answers.map((a) => {
        const part = answerModel(a.choice);
        return part && <CardDrawing2D key={a.key} part={part} rect={a.rect} order={order} opacity={a.opacity} />;
      })}
      {answering && (
        <PageHtml transform distanceFactor={HTML_DISTANCE} position={[0, 0, 0]} zIndexRange={[17, 17]} pointerEvents="none">
          <div style={{ position: "relative", width: 0, height: 0 }}>
            <ChoiceButtons
              key={answering.row}
              label={answering.label}
              offered={offers.get(answering.row)!}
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

const NONE: readonly string[] = [];

/** What is pointed at once the pointer comes onto `part` or leaves it. */
const pointedNow = (was: string | null, part: string, over: boolean): string | null => (over ? part : was === part ? null : was);

/** The structure of atoms `ids` as the page draws it, its atoms in their order. */
function drawnAt(model: Model, ids: readonly number[]): Model {
  const own = new Set(ids);
  return { atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
}
