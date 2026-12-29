/**
 * The steps of the talk's slides, listed in the column (docs/PRESENTING.md, *Steps*): one list for the whole talk, its slides in their
 * order, under each the steps that happen on it, and between two how the talk comes to the next.
 *
 * - A step's row: the click that brings it, what it is on, drawn small, what it does and how long it takes. Pressed, what it is on is
 *   selected on the page, and brought into view; and what is selected on the page lights its rows here, and brings the first into view.
 *   Its choices - when it starts, what it does, its length, deleting it - ease open under it.
 * - A row dragged goes elsewhere among its slide's steps, a slide's name elsewhere in the talk: a line shows where, the list moves on
 *   near its ends, Escape lets go of it.
 * - The row between two slides says how the talk comes to the next, and eases open to its choices: the view's move or a fade, and how
 *   long - and to what becomes something else as it does, each pair pressed as a step is.
 * - A step, or a pair, of one thing becoming another shows the two; of two structures, with what stays in Meno's colour.
 * - A slide's steps are shown while it is the one most nearly in view, or what is selected has a step on it; opened or folded by hand,
 *   they stay so. Under them, its notes (./SlideNotes).
 * - At the foot, a step added for what is selected; and, while a thing waits for the one it becomes, what to press.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { useShallow } from "zustand/react/shallow";
import { ArrowDownIcon, ArrowLongRightIcon, ChatBubbleBottomCenterTextIcon, ChevronDownIcon, ClockIcon, CubeIcon, CursorArrowRaysIcon, DocumentTextIcon, PhotoIcon, PlayIcon, PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import NumberField from "../../../controls/NumberField";
import { heardAt, usePage } from "../../../page";
import { DURATION, EASE } from "../../../theme/motion";
import MenuChoice, { ChoiceOptions, ChoicesEasing, ChoicesOpen } from "../MenuChoice";
import { useEditor, useEditorStore } from "../store";
import type { EditorState, PairOf, Slide, SlideStep, StepStart, Thing } from "../store/types";
import { useDrawingStyle } from "../useDrawingStyle";
import { sharedOff } from "../utils/atomsSharedOff";
import { around } from "../utils/guiding";
import { gathered, pairSeen } from "./morphs";
import { morphOffered } from "./pairs";
import { talkOf } from "./printFrames";
import { movesOn, placeAmong } from "./rowDrag";
import { boxOf } from "./slides";
import { clicksOf, MORPH_INTO, MOTION_SAID, MOTIONS_OFFERED, SECONDS_RANGE, START_SAID, startOf, startsOffered, STEP_SECONDS, thingKeys, thingsNamed } from "./slideSteps";
import { SlideNotes } from "./SlideNotes";
import { matchedPictures, smallPicture, thingName } from "./stepPicture";
import { oneSeenFor, seenFor } from "./stepsOnStacks";
import { anyThingSelected, boxOfThing, pairsLit, stepsLit, stepTargets } from "./stepThings";
import { useHost } from "../../../../lib/page/host";

/** How far a press moves before it is a drag, in px. */
const DRAG_PX = 4;
/** How long the page has rested, in ms, before the small drawings of it are made again. */
const RESTED_MS = 250;

const seconds = (s: number) => `${s.toFixed(1)} s`;

/** The page as it last rested: what the small drawings show, so that none is made while things on it are dragged. */
function useRestedPage(): EditorState {
  const store = useEditorStore();
  const parts = useEditor(useShallow((s) => [s.model, s.molecules3d, s.stacksShown, s.pictures, s.pdfs, s.texts, s.arrows, s.pluses, s.captions, s.shapes, s.inks, s.cycles, s.relations, s.slides, s.docStyle]));
  const [page, setPage] = useState(() => store.getState());
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = window.setTimeout(() => setPage(store.getState()), RESTED_MS);
    return () => window.clearTimeout(t);
  }, [parts, store]);
  return page;
}

/** What has no small drawing: its kind, and its name. */
function Named({ thing }: { thing: Thing }) {
  const store = useEditorStore();
  const Icon = "structure" in thing ? null : thing.thing === "molecule" ? CubeIcon : thing.thing === "picture" ? PhotoIcon : thing.thing === "caption" ? ChatBubbleBottomCenterTextIcon : DocumentTextIcon;
  return (
    <>
      {Icon && <Icon aria-hidden className="h-4 w-4 shrink-0 text-gh-gray" />}
      <span className="min-w-0 truncate">{thingName(store.getState(), thing)}</span>
    </>
  );
}

/** What a step is on, as a small drawing of it - or, of what has none, its kind and its name; of a stack, what it shows. */
const Small = memo(function Small({ thing: named, page, wide }: { thing: Thing; page: EditorState; wide: boolean }) {
  const store = useEditorStore();
  const thing = useMemo(() => oneSeenFor(page)(named), [page, named]);
  const style = useDrawingStyle();
  // (put on the page since it last rested: as it is now)
  const svg = useMemo(() => smallPicture(page, thing, style) ?? smallPicture(store.getState(), thing, style), [page, thing, style, store]);
  const box = clsx("shrink-0 h-8 flex items-center overflow-hidden", wide ? "w-24" : "w-14");
  if (svg) return <span aria-hidden className={clsx(box, "justify-center")} dangerouslySetInnerHTML={{ __html: svg }} />;
  return (
    <span className={clsx(box, "gap-1.5")}>
      <Named thing={thing} />
    </span>
  );
});

/** One thing and the one it becomes, side by side - of two structures, what stays in Meno's colour, and where `others` become the same one with it, its own part of that: worked out once they are seen, each pair after the other, so that nothing waits for them. */
const Matched = memo(function Matched({ from: first, into: second, others: rest, page, before, slide }: PairOf<Thing> & { others?: readonly Thing[]; page: EditorState; before?: Slide; slide?: Slide }) {
  const [from, into, ...others] = useMemo(() => [first, second, ...(rest ?? [])].map(oneSeenFor(page)), [page, first, second, rest]);
  const named = JSON.stringify(others);
  const style = useDrawingStyle();
  const [of, setOf] = useState<Awaited<ReturnType<typeof matchedPictures>>>(null);
  useEffect(() => {
    const left = new AbortController();
    const t = window.setTimeout(() => {
      matchedPictures(page, from, into, style, (two) => sharedOff(two, left.signal), before && slide ? { from: before, to: slide } : undefined, JSON.parse(named)).then(
        (now) => !left.signal.aborted && setOf(now),
        // (not worked out in time: the two as they are, and nothing said of what they share)
        () => !left.signal.aborted && setOf(null),
      );
    }, 0);
    return () => (window.clearTimeout(t), left.abort());
  }, [page, from, into, named, style, before, slide]);
  const plain = useMemo(() => [from, into].map((t) => smallPicture(page, t, style)), [page, from, into, style]);
  const [a, b] = [of?.from ?? plain[0], of?.into ?? plain[1]];
  const sideBox = clsx(a || b ? "h-16" : "h-8", "flex-1 min-w-0 flex items-center overflow-hidden");
  const side = (svg: string | null, thing: Thing) =>
    svg ? (
      <span aria-hidden className={clsx(sideBox, "justify-center")} dangerouslySetInnerHTML={{ __html: svg }} />
    ) : (
      <span className={clsx(sideBox, "gap-1.5")}>
        <Named thing={thing} />
      </span>
    );
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
        {side(a, from)}
        <ArrowLongRightIcon aria-hidden className="h-4 w-4 shrink-0 text-gh-gray" />
        {side(b, into)}
      </div>
      {of && !of.alike && <div className="pb-1 text-gh-gray">{others.length ? "Too different: they fade into the other" : "Too different: one fades into the other"}</div>}
    </div>
  );
});

function StartMark({ start }: { start: StepStart }) {
  const said = START_SAID[start];
  if (start === "click") return <CursorArrowRaysIcon role="img" aria-label={said} title={said} className="h-3.5 w-3.5 text-gh-gray" />;
  if (start === "after" || start === "come") return <ClockIcon role="img" aria-label={said} title={said} className="h-3.5 w-3.5 text-gh-gray" />;
  return <span role="img" aria-label={said} title={said} className="block h-3.5 w-px bg-gh-line" />;
}

/** The mark at a row's end that opens what is under it. */
function Chevron({ open, name, onPress }: { open: boolean; name: string; onPress: () => void }) {
  return (
    <button aria-label={name} title={name} aria-expanded={open} onClick={onPress} className="h-6 w-6 shrink-0 rounded flex items-center justify-center text-gh-gray hover:bg-gh-line">
      <ChevronDownIcon aria-hidden className={clsx("h-3.5 w-3.5 transition-transform duration-150 ease-meno", open && "rotate-180")} />
    </button>
  );
}

/** A length typed in seconds. */
function Length({ of, value, onChange }: { of: string; value: number; onChange: (s: number) => void }) {
  return (
    <div className="h-8 px-3 flex items-center justify-between gap-4">
      <span>Length</span>
      <span className="flex items-center gap-1 text-gh-gray">
        <NumberField label={`Length of ${of} in seconds`} value={value} min={SECONDS_RANGE[0]} max={SECONDS_RANGE[1]} step={0.1} onChange={onChange} className="h-7 w-14 text-right tabular-nums text-gh-black" />s
      </span>
    </div>
  );
}

/** Something done to what the row is of. */
function Does({ name, onPress }: { name: string; onPress: () => void }) {
  return (
    <button onClick={onPress} className="w-full h-8 px-3 flex items-center text-left transition-colors duration-150 ease-meno hover:bg-gh-base">
      {name}
    </button>
  );
}

/** What eases open under a row: its choices, one of them open at a time. */
function Under({ open, name, children }: { open: boolean; name: string; children: ReactNode }) {
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <ChoicesEasing open={open} name={name}>
      <div className="pl-9 pb-1 bg-gh-base/60 text-xs">
        <ChoicesOpen value={{ open: choice, setOpen: setChoice }}>{children}</ChoicesOpen>
      </div>
    </ChoicesEasing>
  );
}

/** How many things become one, in the words of a row. */
const intoOne = (n: number) => `${n} into 1`;

/** Takes one that becomes another off again. */
function TakeOff({ onPress }: { onPress: () => void }) {
  return (
    <button aria-label="Delete morph" title="Delete morph" onClick={onPress} className="h-6 w-6 shrink-0 rounded flex items-center justify-center text-gh-gray hover:bg-gh-line">
      <XMarkIcon aria-hidden className="h-3.5 w-3.5" />
    </button>
  );
}

type RowDoes = {
  open: (key: string | null) => void;
  show: (things: readonly Thing[]) => void;
  press: (e: ReactPointerEvent, what: Carried) => void;
  /** Whether the press now ending dragged a row: no click of it. */
  dragged: () => boolean;
};
type Carried = { kind: "step" | "slide"; id: number };

/** A step in the list, and - `open` - its choices under it. */
export const StepRow = memo(function StepRow({ step, click, start, first, last, lit, open, dy, page, does }: { step: SlideStep; click: number; start: StepStart; first: boolean; last: boolean; lit: boolean; open: boolean; dy: number | null; page: EditorState; does: RowDoes }) {
  const store = useEditorStore();
  const st = store.getState();
  const said = `${MOTION_SAID[step.motion]}, ${START_SAID[start].toLowerCase()}`;
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") does.show(thingsNamed(step));
    else if (e.key === "Delete" || e.key === "Backspace") st.removeSlideStep(step.id);
    else return;
    // (the list's: not the page's, whose keys act on what is selected there)
    e.preventDefault();
    e.stopPropagation();
  };
  const offered = MOTIONS_OFFERED.includes(step.motion);
  return (
    <div role="listitem" aria-label={said} data-step={step.id} data-glide={`step-${step.id}`} className={clsx("relative", dy != null && "z-10 shadow-md")} style={dy != null ? { transform: `translateY(${dy}px)` } : undefined}>
      <div
        role="button"
        tabIndex={0}
        aria-label={`Select what it is on: ${said}`}
        aria-pressed={lit}
        onKeyDown={onKey}
        onPointerDown={(e) => does.press(e, { kind: "step", id: step.id })}
        onClick={(e) => {
          if (does.dragged() || (e.target as Element).closest("button")) return;
          e.currentTarget.focus({ preventScroll: true });
          does.show(thingsNamed(step));
        }}
        className={clsx(
          "h-10 pl-3 pr-2 flex items-center gap-2 text-xs cursor-default outline-none transition-colors duration-150 ease-meno focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accel-base",
          lit ? "bg-accel-lightbase/50" : "bg-white hover:bg-gh-base",
          !last && "border-b border-gh-line/60",
        )}
      >
        <span className="w-4 shrink-0 text-right tabular-nums text-gh-gray">{start === "click" ? click : ""}</span>
        <span className="w-4 shrink-0 flex justify-center">
          <StartMark start={start} />
        </span>
        {step.into !== undefined ? (
          <>
            <Small thing={step.things[0]} page={page} wide={false} />
            <ArrowLongRightIcon aria-hidden className="h-4 w-4 shrink-0 text-gh-gray" />
            <Small thing={step.into} page={page} wide={false} />
          </>
        ) : (
          <>
            <Small thing={step.things[0]} page={page} wide />
            {step.things.length > 1 && <span className="shrink-0 text-gh-gray">+{step.things.length - 1}</span>}
          </>
        )}
        <span className="ml-auto whitespace-nowrap">{step.into !== undefined && step.things.length > 1 ? intoOne(step.things.length) : MOTION_SAID[step.motion]}</span>
        <span className="w-9 shrink-0 text-right tabular-nums text-gh-gray">{seconds(step.seconds)}</span>
        <Chevron open={open} name="Step's choices" onPress={() => does.open(open ? null : `step-${step.id}`)} />
      </div>
      <Under open={open} name="Step">
        {step.into !== undefined &&
          step.things.map((t) => (
            <div key={JSON.stringify(t)} className="pl-3 pr-2 pt-1 flex items-center gap-2">
              <Matched from={t} into={step.into!} others={step.things.filter((x) => x !== t)} page={page} />
              {step.things.length > 1 && <TakeOff onPress={() => st.leaveMorph(step.id, t)} />}
            </div>
          ))}
        <MenuChoice set={{ name: "Starts", now: START_SAID[start], options: startsOffered(first).map((k) => ({ name: START_SAID[k], on: start === k, pick: () => st.changeSlideStep(step.id, { start: k }) })) }} />
        {offered && <MenuChoice set={{ name: "Motion", now: MOTION_SAID[step.motion], options: MOTIONS_OFFERED.map((k) => ({ name: MOTION_SAID[k], on: step.motion === k, pick: () => st.changeSlideStep(step.id, { motion: k }) })) }} />}
        <Length of="the step" value={step.seconds} onChange={(s) => st.changeSlideStep(step.id, { seconds: s })} />
        {step.into !== undefined && step.things.length === 1 && <Does name="Swap the two" onPress={() => st.swapMorph(step.id)} />}
        <Does name="Delete step" onPress={() => st.removeSlideStep(step.id)} />
      </Under>
    </div>
  );
});

/** Something of the slide before that becomes something of this one as the talk comes to it: the two drawings, pressed as a step's row is; and why not, where the talk cannot show it. */
function PairRow({ pair, others, before, slide, seen, lit, page, onDelete, does }: { pair: PairOf<Thing>; others: readonly Thing[]; before: Slide; slide: Slide; seen: boolean; lit: boolean; page: EditorState; onDelete: () => void; does: RowDoes }) {
  const show = () => does.show([pair.from, pair.into]);
  return (
    <div role="listitem" className={clsx("pl-3 pr-2 flex items-center gap-2 transition-colors duration-150 ease-meno", lit && "bg-accel-lightbase/50")}>
      <div
        role="button"
        tabIndex={0}
        aria-label="Select the two"
        aria-pressed={lit}
        onClick={show}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") show();
          else if (e.key === "Delete" || e.key === "Backspace") onDelete();
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        className={clsx("flex-1 min-w-0 cursor-default outline-none rounded focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-accel-base", !seen && "text-gh-gray")}
      >
        <div className={clsx("flex", !seen && "opacity-50")}>
          <Matched from={pair.from} into={pair.into} others={others} page={page} before={before} slide={slide} />
        </div>
        {!seen && <div className="pb-1">Not on these two slides now</div>}
      </div>
      <TakeOff onPress={onDelete} />
    </div>
  );
}

/** How the talk comes to a slide from the one before it (`before`): the view's move, or a fade as long as it says; and what becomes something else as it does. */
export function ChangeRow({ slide, before, n, open, lit, page, does }: { slide: Slide; before: Slide; n: number; open: boolean; lit: ReadonlySet<string>; page: EditorState; does: RowDoes }) {
  const st = useEditorStore().getState();
  const { fade, pairs } = slide.change ?? {};
  // (those that become one together, one morph: what each is with, of those the talk sees)
  const keyOf = (t: Thing) => thingKeys(page.model)(oneSeenFor(page)(t));
  const morphs = gathered(pairs ?? [], keyOf);
  const withIt = (p: PairOf<Thing>) => (pairSeen(page, p, before, slide) ? morphs.find((its) => its.includes(p))!.flatMap((x) => (x !== p && pairSeen(page, x, before, slide) ? [x.from] : [])) : []);
  const put = (to: number | undefined) => st.changeToSlide(slide.id, { ...(to ? { fade: to } : {}), ...(pairs ? { pairs } : {}) });
  return (
    <div className="border-t border-gh-line bg-white text-xs">
      <div className={clsx("h-8 pl-3 pr-2 flex items-center gap-2 text-gh-gray transition-colors duration-150 ease-meno", pairs?.some((_, i) => lit.has(`${slide.id}-${i}`)) && "bg-accel-lightbase/50")}>
        <span className="w-4 shrink-0" />
        <span className="w-4 shrink-0 flex justify-center">
          <ArrowDownIcon aria-hidden className="h-3.5 w-3.5" />
        </span>
        <span>To slide {n}</span>
        {pairs && <span className="ml-auto whitespace-nowrap">{morphs.length > 1 ? `${morphs.length} morphs` : pairs.length > 1 ? intoOne(pairs.length) : "1 morph"}</span>}
        <span className={clsx("text-gh-black", !pairs && "ml-auto")}>{fade ? "Fade" : "Move"}</span>
        <span className="w-9 shrink-0 text-right tabular-nums">{fade ? seconds(fade) : ""}</span>
        <Chevron open={open} name={`How the talk goes to slide ${n}`} onPress={() => does.open(open ? null : `change-${slide.id}`)} />
      </div>
      <Under open={open} name="Change of slide">
        <MenuChoice
          set={{
            name: "Change of slide",
            now: fade ? "Fade" : "Move",
            options: [
              { name: "Move", on: !fade, pick: () => put(undefined) },
              { name: "Fade", on: !!fade, pick: () => put(STEP_SECONDS) },
            ],
          }}
        />
        {!!fade && <Length of="the change" value={fade} onChange={put} />}
        {pairs?.map((p, i) => (
          <PairRow key={`${JSON.stringify(p.from)}-${JSON.stringify(p.into)}`} pair={p} others={withIt(p)} before={before} slide={slide} seen={pairSeen(page, p, before, slide)} lit={lit.has(`${slide.id}-${i}`)} page={page} onDelete={() => st.removeSlidePair(slide.id, i)} does={does} />
        ))}
      </Under>
    </div>
  );
}

/** The row at the foot: a step for what is selected, where it lies on a slide of the talk. */
function AddRow({ page }: { page: EditorState }) {
  const store = useEditorStore();
  const [open, setOpen] = useState(false);
  const selected = useEditor(useShallow((s) => [s.sel, s.sel3d, s.selPictures, s.selPdfs, s.selTexts, s.selArrows, s.selPluses, s.selCaptions, s.selShapes, s.selInks, s.selCycles, s.selPushes]));
  // (where it lies: asked as the selection changes, and once the page has rested)
  const [can, morphs] = useMemo(() => {
    const st = store.getState();
    return anyThingSelected(st) && stepTargets(st, null).length > 0 ? [true, !!morphOffered(st, null)] : [false, false];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- (`selected` and `page` are what of the store it reads)
  }, [selected, page, store]);
  const waits = useEditor((s) => s.morphFrom != null);
  const seen = (): ReturnType<typeof boxOf> | null => {
    const st = store.getState();
    const slide = st.slides.find((s) => s.id === st.slideSeen);
    return slide ? boxOf(slide) : null;
  };
  const options = [
    ...MOTIONS_OFFERED.map((k) => ({ name: MOTION_SAID[k], on: false, pick: () => void store.getState().addStepsForSelection(k, seen()) })),
    ...(morphs ? [{ name: MORPH_INTO, on: false, pick: () => store.getState().morphSelected(seen()) }] : []),
  ];
  return (
    <div className="border-t border-gh-line text-xs">
      <button
        disabled={!can || waits}
        aria-expanded={can && open}
        onClick={() => setOpen(!open)}
        className={clsx("w-full h-9 pl-3 pr-2 flex items-center gap-2 text-left transition-colors duration-150 ease-meno", waits ? "" : can ? "hover:bg-gh-base" : "text-gh-gray")}
      >
        {waits ? <ArrowLongRightIcon aria-hidden className="h-4 w-4 shrink-0" /> : <PlusIcon aria-hidden className="h-4 w-4 shrink-0" />}
        <span aria-live="polite" className="min-w-0 truncate">{waits ? "Press what it becomes" : can ? "Add a step for what is selected" : "Select something on a slide to give it a step"}</span>
        {can && !waits && (
          <span className="ml-auto h-6 w-6 shrink-0 flex items-center justify-center text-gh-gray">
            <ChevronDownIcon aria-hidden className={clsx("h-3.5 w-3.5 transition-transform duration-150 ease-meno", open && "rotate-180")} />
          </span>
        )}
      </button>
      <ChoicesEasing open={can && open} name="Add a step">
        <div className="pl-3">
          <ChoiceOptions options={options} shut={() => setOpen(false)} />
        </div>
      </ChoicesEasing>
    </div>
  );
}

export default function StepList() {
  const host = useHost();
  const store = useEditorStore();
  const slides = useEditor((s) => s.slides);
  const talk = useMemo(() => talkOf(slides), [slides]);
  const inView = useEditor((s) => s.slideSeen);
  const litNow = useEditor((s) => stepsLit(s).join());
  const lit = useMemo(() => new Set(litNow ? litNow.split(",").map(Number) : []), [litNow]);
  const pairsNow = useEditor((s) => pairsLit(s).join());
  const litPairs = useMemo(() => new Set(pairsNow.split(",")), [pairsNow]);
  const page = useRestedPage();
  // which slides were opened or folded by hand; and whose choices are open, one row's at a time
  const [byHand, setByHand] = useState<ReadonlyMap<number, boolean>>(() => new Map());
  const [opened, setOpened] = useState<string | null>(null);
  const isOpen = (s: Slide) => byHand.get(s.id) ?? (s.id === inView || !!s.steps?.some((x) => lit.has(x.id)));

  const scroller = useRef<HTMLDivElement>(null);
  const [carry, setCarry] = useState<(Carried & { dy: number; line: number }) | null>(null);
  const wasDragged = useRef(false);
  const letGo = useRef<(() => void) | null>(null);
  useEffect(() => () => letGo.current?.(), []);

  const press = useCallback(
    (e: ReactPointerEvent, what: Carried) => {
      wasDragged.current = false;
      if (e.button !== 0 || (e.target as Element).closest("button, input")) return;
      const list = scroller.current;
      if (!list) return;
      const from = { y: e.clientY, scroll: list.scrollTop };
      let at = e.clientY;
      let frame = 0;
      let moving = false;
      let to: number | null = null;
      // (the rows it goes among: its slide's steps, or the talk's slides, each with its steps)
      const among = () => {
        const all = [...list.querySelectorAll<HTMLElement>(what.kind === "step" ? "[data-step]" : "[data-slide]")];
        const own = all.find((r) => Number(what.kind === "step" ? r.dataset.step : r.dataset.slide) === what.id);
        return { own, others: all.filter((r) => r !== own && (what.kind === "slide" || r.closest("[data-slide]") === own?.closest("[data-slide]"))) };
      };
      const place = () => {
        const { own, others } = among();
        if (!own) return end(false);
        const boxes = others.map((r) => r.getBoundingClientRect());
        to = placeAmong(boxes, at);
        const top = list.getBoundingClientRect().top - list.scrollTop;
        const line = to < boxes.length ? boxes[to].top : (boxes[boxes.length - 1]?.bottom ?? at);
        setCarry({ ...what, dy: at - from.y + list.scrollTop - from.scroll, line: line - top });
      };
      // (near the list's top or foot, it moves on, the faster the nearer)
      const tick = () => {
        const was = list.scrollTop;
        const by = movesOn(list.getBoundingClientRect(), at);
        if (by) list.scrollTop += by;
        if (list.scrollTop !== was) place();
        frame = requestAnimationFrame(tick);
      };
      const onMove = (m: PointerEvent) => {
        at = m.clientY;
        if (!moving) {
          if (Math.abs(at - from.y) < DRAG_PX) return;
          moving = true;
          wasDragged.current = true;
          setOpened(null);
          frame = requestAnimationFrame(tick);
        }
        place();
      };
      const onUp = () => end(true);
      const onKey = (k: globalThis.KeyboardEvent) => {
        if (k.key !== "Escape" || !moving) return;
        k.preventDefault();
        k.stopPropagation();
        end(false);
      };
      const end = (put: boolean) => {
        letGo.current = null;
        cancelAnimationFrame(frame);
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", cancelled, true);
        host.removeEventListener("keydown", onKey, true);
        if (!moving) return;
        // (put where the line is, every row gliding from where it was seen to where it now is)
        const seen = tops(list);
        flushSync(() => {
          setCarry(null);
          if (!put || to == null) return;
          const st = store.getState();
          if (what.kind === "step") st.orderSlideStep(what.id, to);
          else st.orderSlide(what.id, to);
        });
        glide(list, seen);
      };
      const cancelled = () => end(false);
      letGo.current = () => end(false);
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", cancelled, true);
      host.addEventListener("keydown", onKey, true);
    },
    [store, host],
  );

  /** What is at `boxes` brought into view, where it is not. */
  const bring = useCallback((boxes: readonly (ReturnType<typeof boxOf> | null)[]) => {
    const box = around(boxes.flatMap((b) => b ?? []));
    if (box) store.getState().requestShow(box);
  }, [store]);
  const does = useMemo<RowDoes>(
    () => ({
      open: setOpened,
      show: (things) => {
        store.getState().selectThings(things);
        const st = store.getState();
        bring(things.flatMap(seenFor(st)).map((t) => boxOfThing(st, t)));
      },
      press,
      dragged: () => wasDragged.current,
    }),
    [store, press, bring],
  );

  // (what is selected on the page: its first row brought into view, once its slide's steps have eased open)
  const firstLit = lit.values().next().value as number | undefined;
  useEffect(() => {
    if (firstLit === undefined) return;
    const t = window.setTimeout(() => scroller.current?.querySelector(`[data-step="${firstLit}"]`)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }), DURATION.move * 1000);
    return () => window.clearTimeout(t);
  }, [firstLit]);
  // (a press outside the list takes the keys from its row: they are the page's again)
  const root = useRef<HTMLDivElement>(null);
  const thisPage = usePage();
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const a = thisPage.root.activeElement;
      if (a instanceof HTMLElement && root.current?.contains(a) && !root.current.contains(heardAt(e) as Node)) a.blur();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [thisPage]);

  return (
    <div ref={root} className="absolute inset-0 flex flex-col bg-white text-gh-black select-none">
      <div ref={scroller} className="flex-1 min-h-0 overflow-y-auto">
        <div role="list" aria-label="Steps of the talk" className="relative">
          {talk.map((slide, i) => {
            const steps = slide.steps ?? [];
            const open = isOpen(slide);
            const clicks = clicksOf(steps);
            const dragged = carry?.kind === "slide" && carry.id === slide.id;
            return (
              <div key={slide.id} data-slide={slide.id} data-glide={`slide-${slide.id}`}>
                {i > 0 && <ChangeRow slide={slide} before={talk[i - 1]} n={i + 1} open={opened === `change-${slide.id}`} lit={litPairs} page={page} does={does} />}
                <div
                  onPointerDown={(e) => press(e, { kind: "slide", id: slide.id })}
                  onClick={(e) => {
                    if (wasDragged.current || (e.target as Element).closest("button")) return;
                    const st = store.getState();
                    st.clearSel();
                    st.selectSlides([slide.id]);
                    bring([boxOf(slide)]);
                  }}
                  className={clsx("relative h-9 pl-3 pr-2 flex items-center gap-2 text-xs border-y border-gh-line bg-gh-base cursor-default", dragged && "z-10 shadow-md")}
                  style={dragged ? { transform: `translateY(${carry.dy}px)` } : undefined}
                >
                  <span aria-hidden className="h-5 min-w-5 px-1 shrink-0 rounded-full bg-accel-base text-white flex items-center justify-center tabular-nums text-[11px]">
                    {i + 1}
                  </span>
                  <span className="font-medium">Slide {i + 1}</span>
                  <span className="ml-auto text-gh-gray">{`${steps.length === 0 ? "No steps" : steps.length === 1 ? "1 step" : `${steps.length} steps`}${slide.notes?.trim() ? ", notes" : ""}`}</span>
                  <button aria-label={`Present from slide ${i + 1}`} title="Present from here" onClick={() => store.getState().present(i)} className="h-6 w-6 shrink-0 rounded flex items-center justify-center text-gh-gray hover:bg-gh-line">
                    <PlayIcon aria-hidden className="h-3.5 w-3.5" />
                  </button>
                  <Chevron open={open} name={`${open ? "Fold" : "Show"} the steps and notes of slide ${i + 1}`} onPress={() => setByHand((was) => new Map(was).set(slide.id, !open))} />
                </div>
                <ChoicesEasing open={open} name={`Slide ${i + 1}`}>
                  <AnimatePresence initial={false}>
                    {steps.map((step, k) => (
                      <motion.div key={step.id} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DURATION.base, ease: EASE }}>
                        <StepRow
                          step={step}
                          click={clicks[k]}
                          start={startOf(steps, k)}
                          first={k === 0}
                          last={k === steps.length - 1}
                          lit={lit.has(step.id)}
                          open={opened === `step-${step.id}`}
                          dy={carry?.kind === "step" && carry.id === step.id ? carry.dy : null}
                          page={page}
                          does={does}
                        />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                  <SlideNotes slide={slide.id} n={i + 1} notes={slide.notes ?? ""} />
                </ChoicesEasing>
              </div>
            );
          })}
          {!talk.length && <div className="px-3 py-3 text-xs text-gh-gray">No slides on the page</div>}
          {carry && <div aria-hidden className="absolute inset-x-0 z-20 h-0.5 -mt-px bg-accel-base pointer-events-none transition-[top] duration-150 ease-meno" style={{ top: carry.line }} />}
        </div>
      </div>
      <AddRow page={page} />
    </div>
  );
}

/** Where each row of the list is seen, by its name (`data-glide`). */
const tops = (list: HTMLElement): Map<string, number> => new Map([...list.querySelectorAll<HTMLElement>("[data-glide]")].map((r) => [r.dataset.glide!, r.getBoundingClientRect().top]));

/** Each row eased from where it was seen (`was`) to where it is - a slide with its steps, and a step within its slide by what it moved besides. */
function glide(list: HTMLElement, was: ReadonlyMap<string, number>): void {
  const now = tops(list);
  const by = (r: HTMLElement) => {
    const name = r.dataset.glide!;
    return was.has(name) ? was.get(name)! - now.get(name)! : 0;
  };
  for (const r of list.querySelectorAll<HTMLElement>("[data-glide]")) {
    const slide = r.parentElement?.closest<HTMLElement>("[data-glide]");
    const dy = by(r) - (slide ? by(slide) : 0);
    if (Math.abs(dy) > 0.5) r.animate?.([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: DURATION.base * 1000, easing: `cubic-bezier(${EASE.join(",")})` });
  }
}
