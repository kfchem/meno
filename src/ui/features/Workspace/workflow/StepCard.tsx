import clsx from "clsx";
import { ArrowPathIcon, CheckCircleIcon, ClockIcon, ExclamationCircleIcon, StopCircleIcon } from "@heroicons/react/24/outline";
import type { ComponentProps, CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { DURATION, EASE, LEAVE } from "../../../theme/motion";
import { Leaving } from "../../../theme/leaving";
import OptionsForm from "../../../options/OptionsForm";
import type { Option, OptionValues } from "../../../../lib/options";
import type { JobSeen, WorkflowStep } from "../store/types";
import { finished } from "../../../../lib/jobs";
import type { StepState } from "./flow";
import { StepGlyph } from "./icons";
import { cardHighOf, inputPlace, type KindInfo, type StepKind } from "./kinds";
import { EXIT_NAME_RISE } from "./exitNames";
import { CARD_W, countRoom, INPUT_NAME_OUT, PORT_STEP, portDown, PX, COUNT_PX } from "./look";
import { portSize } from "./wireLanes";
import { cardState, runningFor, type CardState, type PassUnderWay } from "./cardState";
import { useSeconds } from "../../../controls/seconds";
import { renderWords } from "../render/renderer";
import { COPYABLE } from "../hooks/useKeepUnselected";
import { settingLines, settingWhole, WORDS_COL } from "../pageGl/cardFace";

/**
 * A port's look (docs/WORKFLOWS.md, *How it looks*): as it is; or, while a
 * wire is drawn, filled with the accent where the wire may join it.
 */
export type PortLook = "plain" | "lit";

/** A line a page pixel wide - a device pixel where it would be thinner - and how much of its colour it takes there: the page's layer of HTML sets them (Workflow2D). */
export const HAIR = "var(--hair, 1px)";
/** A colour `color` (a CSS colour) as much fainter as the page's hair is (`--hair-ink`, 1 where it is a page pixel). */
const hairInk = (color: string) => `color-mix(in srgb, ${color} calc(var(--hair-ink, 1) * 100%), transparent)`;
/**
 * A box's line a hair thick, just inside its edge, in the colour of an
 * `inset-ring-*` class: drawn as a shadow, not a border. Chromium (Windows'
 * WebView2) draws a border thinner than a pixel of the page's layer a whole
 * one of them wide, and zoomed in the layer magnifies it - six pixels on
 * the screen at six times (found 2026-10-31); a shadow it draws as thin as
 * it is. The room the border took is kept as padding (`HAIR`), so that
 * nothing inside moves.
 */
export const HAIR_LINE = "inset-ring-[length:var(--hair,1px)]";
/**
 * A port, centred where it stands in its parent: a small ring, a pixel
 * thick. `of`: its set's or card's height, on the page, in px. HTML, not
 * drawn by WebGL as the page's placed objects are: the step cards are HTML
 * over the page's canvas, and a port half on a card must be drawn, and
 * taken hold of, over it.
 */
export function Port({
  look,
  style,
  onPointerDown,
  data,
  label,
  of,
  onContextMenu,
  onHover,
}: {
  look: PortLook;
  style: CSSProperties;
  onPointerDown: (e: ReactPointerEvent) => void;
  data: Record<string, string>;
  label: string;
  of?: number;
  /** Its menu, where it has one: an exit's port, its set's (a set held off the page has no frame to right-click). */
  onContextMenu?: (e: ReactMouseEvent) => void;
  /** The pointer come onto it, or gone off it: what an exit's port says of its set (`exitPortHovered`). */
  onHover?: (on: boolean) => void;
}) {
  const size = portSize(of);
  return (
    <div
      {...data}
      role="button"
      aria-label={label}
      // (Meno's crosshair over it, as over a port the page draws: theme/cursors)
      data-cursor="crosshair"
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      {...(onHover ? { onPointerEnter: () => onHover(true), onPointerLeave: () => onHover(false) } : {})}
      className={clsx(
        // (a press on it begins no selection of the page's text: one left over turns a later drag on the drawing into the system's own drag-and-drop, Workspace.tsx)
        // (taken hold of over at least 12 px about its middle, however small it is drawn: meno-port)
        "meno-port absolute rounded-full select-none transition-colors duration-150 ease-meno",
        look === "lit" ? "bg-accel-base border-accel-base" : "bg-white border-gh-gray hover:bg-accel-lightbase hover:border-accel-base",
      )}
      style={{
        ["--port" as string]: size,
        width: size,
        height: size,
        // (laid out in the screen's pixels, the layer's scale undone on it, and centred by the same transform: laid out in the layer's,
        //  Chromium rounds its width, its height, its edges and its ring each to a whole one of them, and zoomed in the layer magnifies
        //  that - ovals, rings as thick as dots, and out of place, on Windows; in the screen's, each is rounded to a pixel there)
        transformOrigin: "0 0",
        transform: "scale(calc(1 / var(--scale, 1))) translate(-50%, -50%)",
        // (its ring a page pixel, or a fifth of it across where it is that small: scaled with the page as the port is)
        borderWidth: `min(calc(var(--scale, 1) * 1px), calc(${size} / 5))`,
        borderStyle: "solid",
        pointerEvents: "auto",
        ...style,
      }}
    />
  );
}

/**
 * How a step's jobs are getting on, as last looked at: where they wait,
 * their place among those waiting; where they run, since when, how many of
 * how many have ended, and what the log says last.
 */
export type RunView = { /** Saved while it ran, and not to be looked at here: that it was running is all there is to say (runViews). */ left?: true; place?: number; since?: number; ended: number; total: number; /** How many of its jobs wait their turn still. */ waiting?: number; /** Of a Repeat, the pass it is in. */ pass?: PassUnderWay; line?: string; share?: number; /** How many minutes the quietest of its running jobs has written nothing, where past what Settings says (lib/jobs `quietFor`). */ quiet?: number };

/**
 * How far a run's jobs are, as a share - where a running one says how far
 * it is ("progress 12/240" in its log): each ended counted whole, each
 * running as far as it says; none, where none says.
 */
export function shareOf(seen: readonly (Pick<JobSeen, "state" | "progress"> | undefined)[]): number | undefined {
  if (!seen.some((x) => x?.state === "running" && x.progress)) return undefined;
  const ended = seen.filter((x) => x && finished(x.state)).length;
  const partly = seen.reduce((n, x) => n + (x?.state === "running" && x.progress ? x.progress.done / x.progress.total : 0), 0);
  return seen.length ? (ended + partly) / seen.length : undefined;
}

/**
 * What a running step's card says besides its state, under it: the last line
 * a running job's log says - except for a Render step, whose card says how far
 * it is in Meno's own words (`renderWords`) and never a line of its program's,
 * which can hold a folder's path.
 */
export function lineOf(kind: string, seen: readonly (Pick<JobSeen, "state" | "progress" | "line"> | undefined)[]): string | undefined {
  if (kind !== "render") return seen.find((x) => x?.state === "running" && x.line)?.line;
  if (!seen.some((x) => x?.state === "running")) return undefined;
  const share = shareOf(seen);
  return renderWords(false, undefined, share != null ? { done: share, total: 1 } : null);
}

/** A run as its card lists it: when, named apart from the step's other runs (workflow/earlierRuns `namesOf`); what it said; what of how it was set differs from the others (`apart`), and the rest of it; its place among the earlier runs, or -1 where it is the one shown; and whether it is kept. */
export type RunRow = { at: number; name: string; said: string; apart?: string; how: string; index: number; keep: boolean };

/** Each of a card's state icons by name (cardState), as Heroicons' outline set draws them. */
const STATE_ICONS = { waiting: ClockIcon, running: ArrowPathIcon, stopped: StopCircleIcon, done: CheckCircleIcon, failed: ExclamationCircleIcon } as const;
/** Each tone's words' colour (Meno's palette). */
const TONE_CLASS = { quiet: "text-gh-gray", base: "text-accel-base", attention: "text-accel-accent" } as const;

/** What a state says, with its icon and its words' colour (cardState). */
export function stateLine(...args: Parameters<typeof cardState>): { Icon?: typeof CheckCircleIcon; text: string; tone: string; turning?: true; why?: string; clock?: CardState["clock"] } {
  const c = cardState(...args);
  return { ...(c.icon ? { Icon: STATE_ICONS[c.icon] } : {}), text: c.text, tone: TONE_CLASS[c.tone], ...(c.turning ? { turning: true as const } : {}), ...(c.why ? { why: c.why } : {}), ...(c.clock ? { clock: c.clock } : {}) };
}

/** How long a step has run, going on by the second as its face's does (pageGl/RunningClocks). */
function RunFor({ since }: { since: number }) {
  const [s] = useSeconds([since]);
  return <>{runningFor(s)}</>;
}

export type StepCardProps = {
  /** On a page given to be looked at: its options and runs are read, and nothing that would change them can be pressed. */
  looked?: boolean;
  /** Whether nothing can run where it is shown: what running again would drop is not said. */
  runsNothing?: boolean;
  step: WorkflowStep;
  info: KindInfo;
  /** Who does it - a plugin, or Meno - by name: its title. */
  who: string;
  /** How it does it, in a line: its options' values. */
  how: string;
  state: StepState;
  /** Selected, with the rest: its border in the accent, as a set's chosen. */
  selected?: boolean;
  open: boolean;
  /** Its options shut: by its Close, or Escape - as by a double-click on it; never by themselves, while the page is worked on. */
  onClose: () => void;
  /** Its inputs, in the kind's order: named beside their ports down its left side, where there is more than one (the ports themselves are on the workflow's ports layer, Workflow2D), with how many wires come into it, where several do. What it gives is its exits' sets, beside it, each from a port of its own down its right side, its set's (on the same layer). */
  inputs: readonly { id: string; name: string; look: PortLook; wires?: number }[];
  /** How its jobs are getting on, where it runs any. */
  run?: RunView;
  /** Why it cannot run as it is, said where *Ready* would be (stepNeeds `notReadyFor`): a program installed separately it runs, found nowhere or too old ("ORCA not found") - its *Run* opens Settings, Plugins, to locate it - or what it still needs of its options ("Give a charge, a multiplicity, or both"). */
  missing?: string;
  /** Whose results stand under it, where its last run brought nothing in (workflow/earlierRuns `resultsFrom`): said after *Stopped*, or *Failed*. */
  from?: string;
  /** A wire just let go on it that it does not take: why, in plain words (flow `wireRefusal`), said where its state is. */
  refused?: string;
  /** The options it takes, as who does it declares them; and their values. */
  optionList: readonly Option[];
  options: OptionValues;
  /** None to show, who declares them not being here, though how it was set is known and said in its line (workflow/doerKept): not said to have none. */
  setAs?: boolean;
  /** The kinds of step who does it fills: another of them can be chosen in it. */
  kinds: readonly { kind: StepKind; name: string }[];
  /** Its runs, newest first - the one shown first: when, what it said, how it was set, whether it is kept; an earlier one can be shown again. */
  runs: readonly RunRow[];
  /** What running it again drops of its earlier runs, and of those it runs first (workflow/earlierRuns `droppedBy`) - none, where it drops none. */
  drops?: string;
  onOptions: (values: OptionValues) => void;
  /** Its options that may take their value from a property, those that do, the names coming in, and a change (ui/options/OptionsForm `binds`). */
  binds?: ComponentProps<typeof OptionsForm>["binds"];
  /** Its atoms option being chosen on the drawing, by id; and choosing begun or ended (OptionsForm `onChoose`). */
  choosing?: string | null;
  onChoose?: (id: string | null) => void;
  /** It still needs a value of its options (stepNeeds `optionsNeed`): opened, its first number that holds none is focused, to be given at once. */
  asks?: boolean;
  onKind: (kind: StepKind) => void;
  onShowRun: (index: number) => void;
  /** A run kept, or no longer: the one shown at -1, an earlier one by its place among them. */
  onKeepRun: (index: number, keep: boolean) => void;
  onCardDown: (e: ReactPointerEvent) => void;
  /** Whether a press on its head now leaves the keys in the field that has them (cardOpen `opensStill`). */
  keepsKeys?: () => boolean;
  onContextMenu: (e: ReactMouseEvent) => void;
  onHover: (on: boolean) => void;
};

/** Where the name of an input stands beside its port, or its count, `out` px from the card: as its shut card has it (workflow/inputNames `inputNameAt`). */
function besidePort(kind: StepKind, port: string, out: number): CSSProperties {
  const { k, right } = inputPlace(kind, port);
  const top = right ? portDown(k) / PX - EXIT_NAME_RISE : (portDown(k) - PORT_STEP / 2) / PX;
  return { [right ? "left" : "right"]: `calc(100% + ${out}px)`, top, transform: "translateY(-50%)" };
}

/**
 * A step's card (docs/WORKFLOWS.md, *What is on the page*), drawn as
 * Meno's cards are: who does it - a plugin, or Meno - with the icon of
 * what it does; what it does and how; and what state it is in, in words
 * and an icon - running several jobs, a thin bar saying how many have
 * ended. It takes on its left edge and gives on its right - a Repeat takes
 * what its own steps give under what it gives (kinds `StepPort.right`).
 * Clicked, it opens in place to what it does - another of the kinds who
 * does it fills - and its options.
 */
export default function StepCard(p: StepCardProps) {
  const line: ReturnType<typeof stateLine> = p.refused ? { Icon: ExclamationCircleIcon, text: p.refused, tone: TONE_CLASS.attention } : stateLine(p.state, p.step.ran?.said, p.run, Date.now(), p.missing, p.from, p.step.ran?.anew);
  // (what it does and how, under its name - its kind alone where its state line, or the mark beside the card, says the same: what it
  //  still needs, said once - Workflow2D draws that mark, why it cannot run or failed, its words in its tip)
  const summary = [p.info.name, p.how && p.how !== line.text && p.how !== line.why ? p.how : ""].filter(Boolean).join(" \u00b7 ");
  const said = p.state === "running" && p.run?.line ? p.run.line : undefined;
  // (how far a run is, as a share: of several jobs, how many have ended - and how far each running one says it is)
  const progress = p.state === "running" && p.run && (p.run.share != null || p.run.total > 1) ? (p.run.share ?? p.run.ended / p.run.total) : undefined;
  // (shut, four lines at most; opened, the lines past them eased in under them, the last of the four then said whole)
  const shutLines = settingLines(summary, WORDS_COL);
  const wholeLines = settingWhole(summary, WORDS_COL);
  const lines = p.open ? wholeLines.slice(0, shutLines.length) : shutLines;
  const more = wholeLines.slice(shutLines.length);
  const w = CARD_W / PX;
  // (at least as tall as its kind's ports make it: one port's step taller for each past three - look `cardHigh`)
  const high = cardHighOf(p.step.kind) / PX;
  return (
    <div
      className="meno-fade-in relative select-none"
      style={{ width: w, pointerEvents: "auto" }}
      onPointerEnter={() => p.onHover(true)}
      onPointerLeave={() => p.onHover(false)}
      onContextMenu={p.onContextMenu}
    >
      <div
        role="group"
        aria-label={`Step: ${p.who}, ${p.info.name}`}
        onPointerDown={p.onCardDown}
        className={clsx("rounded-xl bg-white shadow-sm transition-shadow duration-150 ease-meno", HAIR_LINE)}
        style={{ padding: HAIR, cursor: "default", ["--tw-inset-ring-color" as string]: hairInk(p.selected ? "var(--color-accel-base)" : "var(--color-gh-line)") }}
      >
        <div className="grid" onMouseDown={(e) => p.keepsKeys?.() && e.preventDefault()}>
          {/* (two columns: the icons - what it does, and its state - and the words beside them; its first line level with its ports) */}
          <div className="grid items-start gap-x-2 px-3 pt-2 pb-2.5" style={{ gridArea: "1 / 1", gridTemplateColumns: "16px minmax(0, 1fr)", minHeight: high }}>
            <span className="flex h-5 items-center text-gh-gray">
              <StepGlyph icon={p.info.icon} />
            </span>
            <span className="h-5 truncate text-[13px] font-medium leading-5 text-gh-black">{p.who}</span>
            <span />
            {/* (laid as its face lays it, pageGl/cardFace `settingLines`: broken between its parts, the face under it the same - opened, whole) */}
            <span className="text-[11px] leading-4 text-gh-gray" title={summary}>
              {lines.map((l, i) => (
                <span key={i} className="block whitespace-nowrap">
                  {l}
                </span>
              ))}
              <AnimatePresence initial={false}>
                {p.open && more.length > 0 && (
                  <motion.span
                    key="more"
                    className="block overflow-hidden"
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0, transition: LEAVE }}
                    transition={{ duration: DURATION.base, ease: EASE }}
                  >
                    {more.map((l, i) => (
                      <span key={i} className="block whitespace-nowrap">
                        {l}
                      </span>
                    ))}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <span className={clsx("mt-1.5 flex h-4 items-center transition-colors duration-200 ease-meno", line.tone)}>
              {line.Icon && <line.Icon className={clsx("h-3.5 w-3.5", line.turning && "animate-spin motion-reduce:animate-none [animation-duration:2s]")} aria-hidden />}
            </span>
            {/* (a failure's words - a program's own error among them - can be selected and copied: COPYABLE) */}
            <span
              {...(line.tone === "text-accel-accent" ? COPYABLE : {})}
              className={clsx("mt-1.5 line-clamp-2 text-[11px] leading-4 transition-colors duration-200 ease-meno", line.tone, line.tone === "text-accel-accent" && "select-text")}
              title={[line.clock ? "" : line.text, p.step.ran?.named].filter(Boolean).join("\n")}
            >
              {line.clock ? (
                <>
                  <RunFor since={line.clock.since} />
                  {line.text.slice(line.clock.words.length)}
                </>
              ) : (
                line.text
              )}
            </span>
            {said && (
              <>
                <span />
                <span {...COPYABLE} className={clsx("truncate select-text text-[10px] leading-4 text-gh-gray", p.step.kind !== "render" && "font-mono")} title={said}>
                  {said}
                </span>
              </>
            )}
            {progress != null && (
              <>
                <span />
                {/* (how far its jobs have got: a thin bar, filling as each ends) */}
                <span role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-gh-line">
                  <span className="block h-full rounded-full bg-accel-base transition-[width] duration-300 ease-meno" style={{ width: `${progress * 100}%` }} />
                </span>
              </>
            )}
          </div>
        </div>
        {/* (its options open and shut as a card does, never at a jump: the card grows and shrinks with them) */}
        <AnimatePresence initial={false}>
        {p.open && (
          // (shut, it gives up the keys as it goes: what is typed in a field of it is set)
          <Leaving key="options">
          {(held) => (
          <motion.div
            {...held}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0, transition: LEAVE }}
            transition={{ duration: DURATION.base, ease: EASE }}
            style={{ overflow: "hidden" }}
          >
          <div className="px-3 py-2.5" style={{ paddingTop: `calc(10px + ${HAIR})`, boxShadow: `inset 0 ${HAIR} ${hairInk("var(--color-gh-line)")}` }} onPointerDown={(e) => e.stopPropagation()}>
            {/* (another kind its doer fills to switch to - none for a kind not among them, a Repeat's: no empty choice) */}
            {!p.looked && p.kinds.length > 1 && p.kinds.some((k) => k.kind === p.step.kind) && (
              <div className="mb-3">
                <OptionsForm
                  options={[{ id: "kind", label: "Calculation", type: "choice", choices: p.kinds.map((k) => ({ value: k.kind, label: k.name })), default: p.step.kind }]}
                  values={{ kind: p.step.kind }}
                  onChange={(v) => p.onKind(v.kind as StepKind)}
                />
              </div>
            )}
            {p.optionList.length ? (
              <fieldset disabled={p.looked} className="contents">
                <OptionsForm options={p.optionList} values={p.options} onChange={p.onOptions} choosing={p.choosing} onChoose={p.onChoose} asks={p.asks && !p.looked} binds={p.binds} />
              </fieldset>
            ) : p.setAs ? null : (
              <div className="text-xs text-gh-gray">No options</div>
            )}
            {p.runs.some((r) => r.index >= 0) && (
              <div className="mt-3">
                <div className="text-xs text-gh-gray mb-1">Runs</div>
                <div className="space-y-1.5">
                  {p.runs.map((r, i) => (
                    <div key={`${r.at}-${i}`} className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div {...COPYABLE} className="text-[11px] leading-4 text-gh-black truncate select-text" title={r.said}>
                          {`${r.name} \u00b7 ${r.said}`}
                        </div>
                        {/* (what sets it apart from the others whole, on the lines it needs: cut, two runs would read alike) */}
                        {r.apart && <div className="text-[10px] leading-4 text-gh-black break-words">{r.apart}</div>}
                        {r.how && (
                          <div className="text-[10px] leading-4 text-gh-gray truncate" title={r.how}>
                            {r.how}
                          </div>
                        )}
                      </div>
                      {!p.looked && <button
                        onClick={() => p.onKeepRun(r.index, !r.keep)}
                        aria-pressed={r.keep}
                        title={r.keep ? "Kept until this is pressed again" : "Keep this run: running again never drops it"}
                        className={clsx("h-6 shrink-0 rounded-md border px-2 text-[11px] transition-colors duration-150 ease-meno", r.keep ? "border-accel-base bg-accel-base/5 text-accel-base" : "border-gh-line bg-white text-gh-black hover:bg-gh-base")}
                      >
                        {r.keep ? "Kept" : "Keep"}
                      </button>}
                      {r.index < 0 ? (
                        <span className="shrink-0 text-[11px] leading-6 text-gh-gray">Shown</span>
                      ) : p.looked ? null : (
                        <button
                          onClick={() => p.onShowRun(r.index)}
                          className="h-6 shrink-0 rounded-md border border-gh-line bg-white px-2 text-[11px] text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base"
                        >
                          Show
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {p.drops && !p.runsNothing && <div className="mt-1.5 text-[11px] leading-4 text-gh-gray">{`Running again drops ${p.drops} from this workspace`}</div>}
              </div>
            )}
            <div className="mt-3 flex justify-end">
              {/* (pressed, a field typed in keeps the keys till the click: set as they left it, its value could make the card taller, and this go from under the press) */}
              <button onMouseDown={(e) => e.preventDefault()} onClick={p.onClose} className="h-6 rounded-md border border-gh-line bg-white px-2 text-[11px] text-gh-black transition-colors duration-150 ease-meno hover:bg-gh-base">
                Close
              </button>
            </div>
          </div>
          </motion.div>
          )}
          </Leaving>
        )}
        </AnimatePresence>
      </div>
      {/* (an input's name, where there is more than one: outside the card, half a port's step above its port - between its wire, coming in level with the port, and the one above: through neither; on the right side as an exit's name stands there) */}
      {p.inputs.length > 1 &&
        p.inputs.map((input) => (
          <div
            key={`n${input.id}`}
            className="pointer-events-none absolute select-none whitespace-nowrap text-right text-[10px] leading-none text-gh-gray"
            style={besidePort(p.step.kind, input.id, INPUT_NAME_OUT + countRoom(input.wires ?? 1))}
          >
            {input.name}
          </div>
        ))}
      {/* (and how many wires come into it, where several do: as its shut card has it, between the name and the card - pageGl/ports `portCount`) */}
      {p.inputs.length > 1 &&
        p.inputs.map((input) =>
          (input.wires ?? 1) > 1 ? (
            <div
              key={`c${input.id}`}
              className="pointer-events-none absolute select-none whitespace-nowrap text-right font-medium leading-none text-gh-gray"
              style={{ ...besidePort(p.step.kind, input.id, INPUT_NAME_OUT), fontSize: COUNT_PX }}
            >
              {input.wires}
            </div>
          ) : null,
        )}
    </div>
  );
}
