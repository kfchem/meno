import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useThree } from "@react-three/fiber";
import clsx from "clsx";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { smilesMadeDrawn } from "../chem/fromSmiles";
import { drawingSvg } from "../fileActions";
import { styleOf } from "../../../../lib/chem/style";
import { COLORS } from "../../../theme/colors";
import { EASE, eased } from "../../../theme/motion";
import { MOV_PX } from "../constants";
import { answerLines, ANSWERS, answersAll, answersHigh, ASKED, ASKED_W, firstShown, ROWS_SHOWN } from "../workflow/askedCard";
import { ASIDE, EVERY, everyOf, type Waiting } from "../workflow/asked";
import { HTML_DISTANCE, onLayer, PX } from "../workflow/look";
import { useEasedValues, useFaded } from "../pageGl/faded";
import type { HitHandlers } from "../pageGl/PageHits";
import PageLayer from "../pageGl/PageLayer";
import { CHOOSE, questionCard, structures } from "../pageGl/questionCard";
import CardDrawing2D from "./CardDrawing2D";
import { useLitShade } from "./litShade";
import PageHtml from "./PageHtml";
import { POINTED_SHADE } from "./selectionShade";
import SelectionShade2D from "./SelectionShade2D";
import { HAIR_LINE } from "../workflow/StepCard";
import { useEditorStore, useEditor } from "../store";
import type { Model } from "../store/types";

type Look = Parameters<typeof drawingSvg>[1];
type Style = ReturnType<typeof styleOf>;

/** Pictures drawn once, by what they are of and how they look; the oldest let go past so many. */
const pictures = new Map<string, string>();
const PICTURES_KEPT = 300;
function pictureOf(key: string, part: () => Model, look: Look, style: Style): string {
  const had = pictures.get(key);
  if (had) return had;
  const svg = drawingSvg(part(), look, style).replace(/^<svg([^>]*?) width="([\d.e+-]+)" height="([\d.e+-]+)"/, (_m, rest, w, h) => `<svg${rest} width="${w}" height="${h}" style="max-width:100%;max-height:100%;width:auto;height:auto"`);
  if (pictures.size >= PICTURES_KEPT) pictures.delete(pictures.keys().next().value!);
  pictures.set(key, svg);
  return svg;
}

/** One answer as a drawing, laid out as the step will draw it: its room kept while it is drawn; one that cannot be drawn, its SMILES. */
function ChoicePicture({ smiles, seen, look, style }: { smiles: string; seen: string; look: Look; style: Style }) {
  const key = `${smiles}|${seen}`;
  const [drawn, setDrawn] = useState<{ key: string; svg?: string } | null>(() => (pictures.has(key) ? { key, svg: pictures.get(key) } : null));
  useEffect(() => {
    if (drawn?.key === key) return;
    let on = true;
    smilesMadeDrawn(smiles, style).then(
      (m) => on && setDrawn({ key, svg: pictureOf(key, () => m, look, style) }),
      () => on && setDrawn({ key }),
    );
    return () => void (on = false);
  }, [drawn, key, smiles, look, style]);
  if (drawn && !drawn.svg) return <span className="break-all text-[10px] leading-3">{smiles}</span>;
  return <span className={clsx("flex h-full w-full items-center justify-center transition-opacity duration-200 ease-meno", drawn?.svg ? "opacity-100" : "opacity-0")} dangerouslySetInnerHTML={{ __html: drawn?.svg ?? "" }} />;
}

const EDGE = clsx("rounded-md bg-white text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base", HAIR_LINE);

/** An open row's answers, as they are offered: the stereoisomers drawn, then those in words. */
type Offered = { pictures: readonly string[]; words: readonly (readonly [choice: string, name: string])[] };

const offeredOf = ({ question: q }: Waiting): Offered => ({ pictures: q.choices, words: [[EVERY, q.every === 2 ? "Both" : `Every stereoisomer \u00b7 ${q.every}`], [ASIDE, "Set aside"]] });
const offeredAll = (waiting: readonly Waiting[]): Offered => ({ pictures: [], words: [[EVERY, `Every stereoisomer \u00b7 ${structures(everyOf(waiting.map((w) => w.question)))}`], [ASIDE, "Set aside"]] });
const linesOf = (o: Offered) => answerLines(o.pictures.length, o.words.map(([, name]) => name));

/**
 * A row of choices while it is open or on its way: its one line, over the
 * one drawn on the card, and its answers eased out below it (`level`, 0 to
 * 1), as tall as the card has made room for.
 */
export function OpenChoices({ label, offered, level, open, onShut, onPick, picture }: { label: string; offered: Offered; level: number; open: boolean; onShut: () => void; onPick: (choice: string) => void; picture: (smiles: string) => ReactNode }) {
  const lines = linesOf(offered);
  return (
    <div inert={!open} style={{ width: ASKED_W / PX - 2 * ASKED.side, pointerEvents: open ? "auto" : "none", opacity: Math.min(1, level * 2) }} onPointerDown={(e) => e.stopPropagation()}>
      <button aria-label={label} aria-expanded={open} className={clsx("flex w-full items-center justify-between px-2 text-[11px] text-gh-gray", EDGE)} style={{ height: ASKED.choice }} onClick={onShut}>
        {CHOOSE}
        <ChevronDownIcon className="h-3 w-3" style={{ transform: `rotate(${180 * level}deg)` }} aria-hidden />
      </button>
      <div className="overflow-hidden" style={{ height: answersHigh(lines) * level }}>
        <div className="grid grid-cols-2" style={{ gap: ANSWERS.gap, paddingTop: ANSWERS.gap, gridTemplateRows: lines.map((h) => `${h}px`).join(" ") }}>
          {offered.pictures.map((smiles, k) => (
            <button key={smiles} aria-label={`Stereoisomer ${k + 1} of ${offered.pictures.length}`} className={clsx("flex min-h-0 items-center justify-center p-1", EDGE)} onClick={() => onPick(smiles)}>
              {picture(smiles)}
            </button>
          ))}
          {offered.words.map(([choice, name]) => (
            <button key={choice} className={clsx("px-1 text-[11px] leading-4", EDGE)} onClick={() => onPick(choice)}>
              {name}
            </button>
          ))}
        </div>
      </div>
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
 * layer; its structures by the drawing's own, CardDrawing2D) from `order`;
 * HTML only a row's choices while they are open. A row pointed at lights its
 * structure on the page.
 */
export default function QuestionCard2D({ step, x, y, waiting, of, order, opacity = 1, going = false, onAnswer }: { step: number; x: number; y: number; waiting: readonly Waiting[]; of: number; order: number; opacity?: number; going?: boolean; onAnswer: (answers: { key: string; choice: string }[]) => void }) {
  const store = useEditorStore();
  const invalidate = useThree((st) => st.invalidate);
  const docStyle = useEditor((st) => st.docStyle);
  const aromaticEnabled = useEditor((st) => st.aromaticEnabled);
  const aromaticRings = useEditor((st) => st.aromaticRings);
  const model = useEditor((st) => st.model);
  const style = useMemo(() => styleOf(docStyle), [docStyle]);
  const look = useMemo(() => ({ aromaticEnabled, aromaticRings }), [aromaticEnabled, aromaticRings]);
  const seen = `${JSON.stringify(docStyle)}|${aromaticEnabled}`;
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
  const values = useEasedValues(
    new Map([
      ["rows", shown.length],
      ["all", all ? 1 : 0],
      ["open:all", all && open === "all" ? 1 : 0],
      ...rows.flatMap((r): [string, number][] => [[`slot:${r.key}`, r.item.slot], [`open:${r.key}`, !r.leaving && open === r.key ? 1 : 0]]),
    ]),
    200,
  );
  const lights = useEasedValues(new Map(["choice:all", "earlier", "later", ...rows.map((r) => `choice:${r.key}`)].map((p) => [p, pointed === p ? 1 : 0])));
  const out = (key: string) => eased(EASE, values.get(`open:${key}`) ?? 0);
  // (what the row that answers all offers, kept as it last was while it goes)
  const allOffered = useRef<Offered>({ pictures: [], words: [] });
  if (all) allOffered.current = offeredAll(waiting);
  const card = questionCard({
    key: `asked:${step}`,
    x,
    y,
    waiting: waiting.length,
    of,
    rows: rows.map(({ key, item: { w, slot }, opacity: there, leaving }) => ({
      key,
      slot: values.get(`slot:${key}`) ?? slot,
      more: out(key) * answersHigh(linesOf(offeredOf(w))),
      place: w.place,
      said: w.question.said,
      there,
      onPage: !!w.ids,
      going: leaving,
    })),
    count: values.get("rows")!,
    all: { there: values.get("all")!, more: out("all") * answersHigh(linesOf(allOffered.current)) },
    earlier: first,
    later: waiting.length - first - shown.length,
    pointed: (part) => lights.get(part) ?? 0,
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
    hover: (_key, part, over) => setPointed((was) => (over ? part : was === part ? null : was)),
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
  const pointedRow = pointed?.match(/^(?:row|show|choice):(.*)$/s)?.[1];
  const lit = going ? undefined : shown.find((w) => w.question.key === pointedRow)?.ids;
  const picture = (smiles: string) => <ChoicePicture smiles={smiles} seen={seen} look={look} style={style} />;
  const opened = [
    ...(card.choices.has("all") ? [{ key: "all", label: `Answer all ${waiting.length}`, offered: allOffered.current, pick: (choice: string) => onAnswer(waiting.map((w) => ({ key: w.question.key, choice }))) }] : []),
    ...rows.map(({ key, item: { w } }) => ({ key, label: `Choose for structure ${w.place + 1}`, offered: offeredOf(w), pick: (choice: string) => onAnswer([{ key, choice }]) })),
  ].filter((r) => out(r.key) > 0);
  return (
    <>
      <RowLit ids={lit} />
      <PageLayer shapes={card.shapes} texts={card.texts} icons={card.icons} regions={card.regions} on={on} order={order} />
      {rows.map(({ key, item: { w }, opacity: there }) => (
        <CardDrawing2D key={key} part={partOf(key, w)} rect={card.drawings.get(key)!} order={order} opacity={opacity * there} />
      ))}
      {opened.length > 0 && (
        <PageHtml transform distanceFactor={HTML_DISTANCE} position={[0, 0, 0]} zIndexRange={[17, 17]} pointerEvents="none">
          <div style={{ position: "relative", width: 0, height: 0 }}>
            {opened.map((r) => {
              const at = card.choices.get(r.key)!;
              return (
                <div key={r.key} style={onLayer(at.x, at.y)}>
                  <OpenChoices label={r.label} offered={r.offered} level={out(r.key)} open={!going && open === r.key} onShut={() => toggle(r.key)} onPick={r.pick} picture={picture} />
                </div>
              );
            })}
          </div>
        </PageHtml>
      )}
    </>
  );
}

/** The structure of atoms `ids` as the page draws it, its atoms in their order. */
function drawnAt(model: Model, ids: readonly number[]): Model {
  const own = new Set(ids);
  return { atoms: model.atoms.filter((a) => own.has(a.id)), bonds: model.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
}
