/**
 * The drawing's R and S, E and Z worked out off the thread it runs on
 * (cipWorker.ts), by the one rule every such worker goes by
 * (lib/work/keptWorker): for as long as they are asked for (`signal`), and
 * said where they were not worked out in time. Where there are no workers -
 * tests - they are worked out here.
 */
import { keptWorker, LetGo } from "../../../../lib/work/keptWorker";
import { cipAnswersOf, cipJobsOf, cipMarksFrom, type CipAnswer, type CipJob, type CipMarks } from "./cipMarks";
import type { Model } from "../store/types";
import { fragmentsHolding } from "./cleanUp";
import { ownNames } from "../configuration/names";
import { hydrogenJobsOf, hydrogensSaidFrom } from "./hydrogensSaid";
import type { HydrogenSaid } from "../../../../lib/chem/hydrogenSaid";

type Question = { job: CipJob } | { names: { model: Model; ids: number[] } };
type Answer = { answers?: CipAnswer[]; names?: [number, string][] };

/** The longest one structure's R and S may take, in ms: a cage of centres takes a second. */
const MOST_MS = 30_000;
const worker = keptWorker<Question, Answer>(() => new Worker(new URL("./cipWorker.ts", import.meta.url), { type: "module" }), { most: MOST_MS, ahead: 16 });

/** Each structure's answers, asked one by one: one not worked out says so of each of its units, and takes none from the others. */
function answersAsked(jobs: readonly CipJob[], signal?: AbortSignal): Promise<CipAnswer[][]> {
  if (typeof Worker === "undefined") return Promise.resolve().then(() => jobs.map(cipAnswersOf));
  return Promise.all(
    jobs.map((job) =>
      worker.ask({ job }, { key: JSON.stringify(job), signal }).then(
        (a) => a.answers!,
        (why: unknown) => {
          if (why instanceof LetGo) throw why;
          return [...job.centres, ...job.bonds].map((): CipAnswer => ({ why: "late" }));
        },
      ),
    ),
  );
}

/** The R and S, E and Z asked for on `model` (`stereoShown`, or the atoms and bonds `units` by id), and what each with none says. */
export async function cipMarksAsked(model: Model, units?: { atoms: readonly number[]; bonds: readonly number[] }, signal?: AbortSignal): Promise<CipMarks> {
  const jobs = cipJobsOf(model, units);
  return cipMarksFrom(jobs, jobs.length ? await answersAsked(jobs, signal) : []);
}

/**
 * Which of the two H's on its atom each drawn H `ids` of `model` is - pro-R or pro-S (chem/hydrogensSaid) - each H's structure read
 * with it raised to deuterium, and the CIP worked out off the drawing's thread, as the page's R and S are. Only those it can be said
 * of are in the answer.
 */
export async function hydrogensSaidAsked(model: Model, ids: Iterable<number>, signal?: AbortSignal): Promise<Map<number, HydrogenSaid>> {
  const hs = hydrogenJobsOf(model, ids);
  return hs.length ? hydrogensSaidFrom(hs, await answersAsked(hs.map((x) => x.job), signal)) : new Map();
}

/**
 * The names of the atoms `ids` of `model` in what the page says of configuration (configuration/names `ownNames`): worked out off the
 * drawing's thread, on the molecules holding them alone.
 */
export async function atomNamesAsked(model: Model, ids: readonly number[], signal?: AbortSignal): Promise<Map<number, string>> {
  const held = new Set<number>();
  for (const f of fragmentsHolding(model, ids)) f.forEach((id) => held.add(id));
  if (!held.size) return new Map();
  const part: Model = { atoms: model.atoms.filter((a) => held.has(a.id)), bonds: model.bonds.filter((b) => held.has(b.a) && held.has(b.b)) };
  if (typeof Worker === "undefined") return Promise.resolve().then(() => ownNames(part, ids));
  return new Map((await worker.ask({ names: { model: part, ids: [...ids] } }, { signal })).names);
}
