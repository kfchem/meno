/**
 * A step's earlier runs, as the chemist is told of them (docs/WORKFLOWS.md,
 * *Earlier runs*): a step keeps the run before its last in full, and every
 * run the chemist keeps; a run drops the others, and the menu that starts
 * it says which, and what they gave, before it is pressed.
 */
import { finished } from "../../../../lib/jobs";
import type { JobSeen, StepRunKept, WorkflowSet, WorkflowStep } from "../store/types";
import { passSaid, type PassUnderWay } from "./cardState";
import { allToRun, resultsOf, stepsAfter, stepsRun, type Flow } from "./flow";
import { kindInfo } from "./kinds";
import { dropsOnRun, standing } from "./setsLaid";
import { countedIn } from "./runGave";

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });
const TIME = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const SECONDS = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** When a run was, in few words: its time - to the second, where `seconds` - and its day, where that was not today. */
export function when(at: number, now = Date.now(), seconds = false): string {
  const same = new Date(at).toDateString() === new Date(now).toDateString();
  const time = (seconds ? SECONDS : TIME).format(at);
  return same ? time : `${DAY.format(at)} ${time}`;
}

/** Each of a step's runs by when it was (`when`), told apart: to the second where two would read the same to the minute. */
export function namesOf(ats: readonly number[], now = Date.now()): string[] {
  const minutes = ats.map((at) => when(at, now));
  return ats.map((at, i) => (minutes.some((m, j) => j !== i && m === minutes[i]) ? when(at, now, true) : minutes[i]));
}

const counted = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** What an earlier run gave, in words: how many of each kind of thing its exits held (runGave `countedIn`) - "118 molecules", "4 molecules and 1 table" - or none. */
export function gaveOf(run: StepRunKept): string {
  return countedIn(run).map(({ n, name }) => `${n.toLocaleString("en-US")} ${name}`).join(" and ") || "no results";
}

/** Whether anything stands in a step's set: on the page, or held in the set. */
const holdsAny = (b: WorkflowSet) => !!(b.members?.length || b.collection?.length || b.drawnCollection?.length || b.table || b.number || b.chart || b.unread || b.notKept);

/**
 * Whose results stand under a step whose last run brought nothing in (`nothing`), in few words - "results from 14:02", as the card's row
 * names that run - for its card to say with *Stopped* or *Failed*. None where nothing stands there. *Earlier results*, where a file of
 * before runs said so kept them with a run that was itself stopped.
 */
export function resultsFrom(doc: Flow, step: WorkflowStep, now = Date.now()): string | undefined {
  const of = step.ran?.nothing ? standing(step) : undefined;
  if (!of || !resultsOf(doc, step.id).some(holdsAny)) return undefined;
  if (of.stopped && of.kind !== "repeat") return "earlier results";
  return `results from ${namesOf([step.ran!, ...step.runs!].map((r) => r.at), now)[1 + step.runs!.indexOf(of)]}`;
}

/**
 * What the head of a Repeat's *Out* says while the Repeat goes round: the pass it is in - and, where it `holds` anything, whose that is: the
 * run's before, till the passes under way have ended and what they gave takes its place.
 */
export function outGoingRound(step: WorkflowStep, pass: PassUnderWay, holds: boolean, now = Date.now()): string {
  const { ran } = step;
  const of = !holds ? undefined : ran && !ran.nothing && (ran.ok || ran.took != null) ? ran : standing(step);
  const at = of && namesOf([...(ran ? [ran.at] : []), ...(step.runs ?? []).map((r) => r.at)], now)[of === ran ? 0 : (ran ? 1 : 0) + step.runs!.indexOf(of as StepRunKept)];
  return [passSaid({ ...pass, stopping: undefined }), ...(at ? [`results from ${at}`] : [])].join(" \u00b7 ");
}

/** The most runs named one by one; the rest are counted. */
const NAMED = 3;

/**
 * The earlier runs running `steps` drops, in words - "the run from 14:02
 * (120 molecules)" - each step's named where they are more than one
 * step's, or where `named`; none where nothing is dropped. A step running
 * already drops nothing more for being asked again.
 */
export function droppedBy(doc: { steps?: WorkflowStep[] }, steps: readonly number[], now = Date.now(), named = false): string | undefined {
  const drops = steps.flatMap((id) => {
    const s = doc.steps?.find((x) => x.id === id);
    if (!s || s.running) return [];
    // (each named as the card's row names it: among all the step's runs)
    const all = [...(s.ran ? [s.ran] : []), ...(s.runs ?? [])];
    const named = namesOf(all.map((x) => x.at), now);
    const names = new Map(all.map((r, i) => [r, named[i]]));
    return dropsOnRun(s).map((run) => ({ step: s, run, name: names.get(run)! }));
  });
  if (!drops.length) return undefined;
  const several = named || new Set(drops.map((d) => d.step.id)).size > 1;
  const said = drops.slice(0, NAMED).map(({ step, run, name }) => `${several ? `${kindInfo(step.kind).name}'s run` : "the run"} from ${name} (${gaveOf(run)})`);
  const more = drops.length - said.length;
  const all = more ? [...said, counted(more, "more run", "more runs")] : said;
  return all.length > 1 ? `${all.slice(0, -1).join(", ")} and ${all[all.length - 1]}` : all[0];
}

/**
 * What a step's menu says before it is run (`droppedBy`): what *Run* drops,
 * and what *Run from here* drops besides - the steps after it, run anew;
 * none where neither drops anything.
 */
export function runNote(doc: Parameters<typeof stepsRun>[0], id: number, now = Date.now()): string | undefined {
  const run = stepsRun(doc, [id]);
  const alone = droppedBy(doc, run, now);
  const besides = droppedBy(doc, stepsRun(doc, [id, ...stepsAfter(doc, id)]).filter((s) => !run.includes(s)), now, true);
  const lines = [...(alone ? [`Running drops ${alone} from this workspace.`] : []), ...(besides ? [`Running from here ${alone ? "also " : ""}drops ${besides}${alone ? "" : " from this workspace"}.`] : [])];
  return lines.length ? lines.join(" ") : undefined;
}

/** What *Run all* says before it is pressed: what it drops (`droppedBy`) - none, where it drops nothing. */
export function runAllNote(doc: Parameters<typeof allToRun>[0], now = Date.now()): string | undefined {
  const all = droppedBy(doc, allToRun(doc), now);
  return all ? `Drops ${all} from this workspace` : undefined;
}

/**
 * What *Stop all* says before it is pressed: how many of the running steps' jobs are done, which a step stopped does not bring in - its next
 * run takes them up again (docs/WORKFLOWS.md, *Stop*). None where none is done yet.
 */
export function stopAllNote(steps: readonly Pick<WorkflowStep, "running">[], jobsSeen: Readonly<Record<string, Pick<JobSeen, "state"> | undefined>>): string | undefined {
  const jobs = steps.flatMap((s) => s.running?.jobs ?? []);
  const done = jobs.filter((j) => finished(jobsSeen[j.id]?.state ?? "waiting")).length;
  return done ? `${done} of ${jobs.length} done ${done === 1 ? "is" : "are"} not brought in, but taken up by the next run` : undefined;
}
