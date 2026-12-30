/**
 * What a step's card says of its state (docs/WORKFLOWS.md, *How it looks*):
 * its words, its icon by name - one of the page's (pageGl/icons: waiting,
 * running, stopped, done, failed) - turning while it runs, and the tone of
 * its words: Meno's colour for done and running, the attention colour for a
 * failure, grey for the rest. Its HTML (StepCard) and WebGL (pageGl/cardFace)
 * say the same. Short: why it failed, or why it cannot run, is said in the
 * mark beside the card's top right corner (components/NotesMark3D, its
 * words in its tip), not in the line.
 */
import { quietSaid } from "../../../../lib/jobs";
import { secondsFrom } from "../../../controls/seconds";
import { clock } from "./programsKept";
import type { StepState } from "./flow";
import type { RanAnew } from "../store/types";
import { anewSaid } from "../../../../lib/entry";

/** How a step's jobs are getting on: where they wait, their place among those waiting; where they run, since when, how many of how many have ended, how many wait their turn still, and how many minutes the quietest has written nothing, where past what Settings says (lib/jobs `quietFor`). Of a Repeat, the pass it is in. */
export type RunPlace = { left?: true; place?: number; since?: number; ended: number; total: number; waiting?: number; quiet?: number; pass?: PassUnderWay };

/** The pass a Repeat is in: which, of how many - none said where it goes on until none goes again - and whether it makes no more after it. */
export type PassUnderWay = { pass: number; of?: number; stopping?: true };

/** The pass a Repeat is in, said: "pass 2 of 3" - or, no more to come after it, that it stops. */
export const passSaid = (p: PassUnderWay): string => (p.stopping ? "Stopping after the jobs running" : `pass ${p.pass}${p.of ? ` of ${p.of}` : ""}`);

export type CardState = {
  icon?: "waiting" | "running" | "stopped" | "done" | "failed";
  turning?: true;
  text: string;
  /** How long it has run, where `text` says it, as its first words: since when, and those words as they are in `text` - gone on with by the second (pageGl/RunningClocks). */
  clock?: { since: number; words: string };
  tone: "quiet" | "base" | "attention";
  /** Why it failed, or why it cannot run, or what of its input Meno reads otherwise since: said in the mark beside the card's top right corner, its state's line kept short. */
  why?: string;
};

/** What a step's card says where it would say *Ready*, but cannot run: why, in its mark (`CardState` `why`). */
export const CANNOT_RUN = "Cannot run";

/** How many structures read otherwise a card's mark names, before it says how many more. */
const ANEW_NAMED = 3;
/** Which of the structures a step ran on an earlier version read otherwise, a line for each: "Structure 2 is read as C10H10Fe now, C10H12Fe then". */
export function ranAnewSaid(anew: readonly RanAnew[]): string {
  const more = anew.length - ANEW_NAMED;
  return [...anew.slice(0, ANEW_NAMED).map((x) => `Structure ${x.structure} is read ${anewSaid(x)}`), ...(more > 0 ? [`and ${more} more`] : [])].join("\n");
}

/** How long a step has run, on its card, `seconds` gone. */
export const runningFor = (seconds: number) => `Running ${clock(seconds * 1000)}`;

/** A place in the queue, as it is said: 1st, 2nd, 3rd, 4th... */
export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/**
 * What `state` says: what its run said (`said`), how its jobs are getting on
 * (`run`) at `now`; where a program installed separately is found nowhere,
 * or its options still need something (`missing`), *Cannot run* where
 * Ready would be, and that, why. Failed, *Failed*, and what its run said,
 * why. With nothing brought in - stopped, failed, or an earlier run shown
 * again whose results are not to be had -, whose results stand under it
 * (`from`: earlierRuns `resultsFrom`), after it. Changed as an earlier
 * version read what came in otherwise (`anew`: `StepRan.anew`), which.
 */
export function cardState(state: StepState, said: string | undefined, run: RunPlace | undefined, now: number, missing?: string, from?: string, anew?: readonly RanAnew[]): CardState {
  if (missing && (state === "ready" || state === "changed")) return { icon: "failed", text: CANNOT_RUN, tone: "quiet", why: [missing, ...(state === "changed" && anew?.length ? [ranAnewSaid(anew)] : [])].join("\n") };
  const standing = from ? ` \u00b7 ${from}` : "";
  switch (state) {
    case "no-input":
      return { text: "No input", tone: "quiet" };
    case "ready":
      return { text: "Ready", tone: "quiet" };
    case "waiting":
      return { icon: "waiting", text: run?.place ? `Waiting · ${ordinal(run.place)}` : "Waiting", tone: "quiet" };
    case "running": {
      // (nothing turning, no time going on: it is not known whether it runs still)
      if (run?.left) return { icon: "running", text: "Running", tone: "base" };
      if (run?.pass) return { icon: "running", turning: true, text: run.pass.stopping ? passSaid(run.pass) : `Running \u00b7 ${passSaid(run.pass)}`, tone: "base" };
      const several = run && run.total > 1;
      const words = several ? `Running · ${run.ended} of ${run.total}${run.waiting ? ` · ${run.waiting} waiting` : ""}` : runningFor(run?.since != null ? secondsFrom(run.since, now) : 0);
      return {
        icon: "running",
        turning: true,
        text: `${words}${run?.quiet != null ? ` · ${quietSaid(run.quiet)}` : ""}`,
        ...(!several && run?.since != null ? { clock: { since: run.since, words } } : {}),
        tone: "base",
      };
    }
    case "stopped":
      return { icon: "stopped", text: `${said ?? "Stopped"}${standing}`, tone: "quiet" };
    case "done":
      return { icon: "done", text: `${said ?? "Done"}${standing}`, tone: "base" };
    case "failed":
      return { icon: "failed", text: `Failed${standing}`, tone: "attention", ...(said ? { why: said } : {}) };
    case "changed":
      return { icon: "running", text: "Changed · run again", tone: "quiet", ...(anew?.length ? { why: ranAnewSaid(anew) } : {}) };
  }
}

/** A wire just let go on a card that it does not take: why, said where its state is, in the attention colour. */
export const refusedState = (why: string): CardState => ({ icon: "failed", text: why, tone: "attention" });
