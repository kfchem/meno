/**
 * Runners (docs/WORKFLOWS-FOUNDATION.md, *Where jobs run, and when a job is
 * the same job*): a program plugin says what to run; a runner says where.
 * It submits a job, says how it stands, gives its log and files, stops it
 * and takes it away. This computer's is Meno's own (src-tauri/src/jobs.rs);
 * one for another machine is a plugin of its own, later, hung on this same
 * seam - its jobs named by its id before theirs (`<runner>:<job>`), so that
 * every job says which runner has it. Core knows no scheduler.
 */
import { fileOf } from "./io/chosen";
import type { Job, JobAsk } from "./jobs";
import { platform } from "./platform";
import type { Jobs } from "./platform/types";

/** What a runner does: each of a job's ways, by the job's id. */
export type Runner = {
  /** Its id, and what it is called where the chemist chooses one. */
  id: string;
  name: string;
  start(ask: JobAsk): Promise<string>;
  state(id: string): Promise<Job>;
  /** Every job it has, those asked for first first. */
  list(): Promise<Job[]>;
  log(id: string, from: number): Promise<{ text: string; next: number }>;
  files(id: string): Promise<string[]>;
  read(id: string, name: string): Promise<string>;
  /** What a job gave, as one digest: its log and every file it wrote, hashed (jobs.rs `digest_of`). */
  digest(id: string): Promise<string>;
  /** Where a job's files are, where the chemist can open them. */
  folder(id: string): Promise<string>;
  stop(id: string): Promise<void>;
  /** A job alone stopped, recorded failed - "stopped by you" - so that its step brings in the rest. */
  stopAlone(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  /** Every finished job's folder taken away: how many. */
  clearFinished(): Promise<number>;
};

/** `what` asked of the shell's jobs (lib/platform `jobs`), as it is wanted; refused where no program can be run. */
export const ofJobs = <T>(what: (jobs: Jobs) => Promise<T>): Promise<T> => {
  const jobs = platform().jobs;
  return jobs ? what(jobs) : Promise.reject(new Error("Jobs run in the app only."));
};

/** The jobs asked to stop in this turn, told to the runner together: those of a step of many entries end at once, not one after another. */
let stopping: { ids: string[]; asked: Promise<Record<string, string>> } | null = null;

function stopTogether(id: string): Promise<void> {
  if (!stopping) {
    const ids: string[] = [];
    const asked = Promise.resolve().then(() => {
      stopping = null;
      return ofJobs((jobs) => jobs.stop(ids));
    });
    stopping = { ids, asked };
  }
  stopping.ids.push(id);
  return stopping.asked.then((not) => {
    if (not?.[id] != null) throw not[id];
  });
}

/** This computer's runner: Meno's executable, started apart from Meno for each job as its turn nears, in Meno's own jobs folder. */
export const THIS_COMPUTER: Runner = {
  id: "this-computer",
  name: "This computer",
  start: (ask) => ofJobs((jobs) => jobs.start(ask)),
  state: (id) => ofJobs((jobs) => jobs.state(id)),
  list: () => ofJobs((jobs) => jobs.list()),
  log: (id, from) => ofJobs((jobs) => jobs.log(id, from)),
  files: (id) => ofJobs((jobs) => jobs.files(id)),
  read: (id, name) => ofJobs((jobs) => jobs.read(id, name)),
  digest: (id) => ofJobs((jobs) => jobs.digest(id)),
  folder: (id) => ofJobs((jobs) => jobs.folder(id)).then(fileOf),
  stop: stopTogether,
  stopAlone: (id) => ofJobs((jobs) => jobs.stopAlone(id)),
  remove: (id) => ofJobs((jobs) => jobs.remove(id)),
  clearFinished: () => ofJobs((jobs) => jobs.clearFinished()),
};

const RUNNERS = new Map<string, Runner>([[THIS_COMPUTER.id, THIS_COMPUTER]]);

/**
 * The runner a job - by its id - or a runner's id names: one named before a
 * job's own (`<runner>:<job>`), else this computer's, whose jobs' ids are
 * its own alone. Unknown, this computer's: it says it has no such job.
 */
export function runnerOf(idOrJob?: string): Runner {
  if (!idOrJob) return THIS_COMPUTER;
  const named = RUNNERS.get(idOrJob) ?? (idOrJob.includes(":") ? RUNNERS.get(idOrJob.slice(0, idOrJob.indexOf(":"))) : undefined);
  return named ?? THIS_COMPUTER;
}

/** The runners there are, this computer's first. */
export const runners = (): Runner[] => [...RUNNERS.values()];
