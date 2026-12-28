/**
 * Jobs (src-tauri/src/jobs.rs; docs/WORKFLOWS.md): a program a plugin
 * names, run for a workflow's step in a folder of its own, by a runner
 * (lib/runners) - this computer's: Meno's executable started apart from
 * Meno, so that it goes on when Meno closes. Jobs wait their turn, those
 * asked for first first, running as many at once as their cores and memory
 * fit what Settings lets jobs use; each has its log, and a record of how it
 * ended.
 */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { targetOf } from "./io/chosen";
import { platform } from "./platform";
import type { CalculationSettings } from "./settings/appSettings";
import { runnerOf } from "./runners";

/** Where a job is. *Gone*: what ran it is no longer there, and never said how it ended (the computer was restarted, say). */
export type JobState = "waiting" | "running" | "done" | "failed" | "stopped" | "gone";

/** A job, as Meno's record of it has it. Times in ms since 1970. */
export type Job = {
  id: string;
  /** The plugin that asked for it, and the program it runs, by its name. */
  plugin: string;
  program: string;
  state: JobState;
  created: number;
  started?: number;
  ended?: number;
  /** The program's exit code, where it ended with one. */
  code?: number;
  /** Why it failed, where it failed before its program could say. */
  why?: string;
  /** Its key, as Meno asked for it with one (lib/jobKeys). */
  key?: string;
  /** When its program last wrote anything - its log, or a file of its work folder - in ms: a running job's alone (src-tauri jobs.rs `last_written`). */
  lastWritten?: number;
};

/**
 * How many whole minutes a running job has written nothing - no line of its
 * log, no file of its work folder - where that is `afterMin` minutes or
 * more; none else, and none for a job not running or that never said.
 * Said only: Meno never ends a job for it (docs/WORKFLOWS.md, *A job that
 * writes nothing*).
 */
export function quietFor(job: { state: string; lastWritten?: number } | undefined, now: number, afterMin: number): number | null {
  if (job?.state !== "running" || job.lastWritten == null) return null;
  const min = Math.floor((now - job.lastWritten) / 60_000);
  return min >= afterMin ? min : null;
}

/** How long, said: "47 min", or "2 h 5 min" from two hours. */
const minutesSaid = (min: number) => (min < 120 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
/** A job quiet so long, said on its step's line: "no output for 47 min". */
export const quietSaid = (min: number) => `no output for ${minutesSaid(min)}`;
/** And in a job's place in a list, where there is less room - for a job running, in place of "running": "quiet 47 min". */
export const quietShort = (min: number) => `quiet ${minutesSaid(min)}`;

/** A file written into a job's folder before it starts, by its path there. */
export type JobFile = { name: string; text: string };

/** What a plugin asks to run (`prepare`): its program, files and arguments; the cores it takes, and the memory it declares. */
export type JobAsk = {
  plugin: string;
  /** A program the plugin's manifest names, in its environment. */
  program: string;
  args?: string[];
  files?: JobFile[];
  /** One of its files, given to its program as what it reads (its standard input). */
  stdin?: string;
  cores?: number;
  /** The memory it takes, in MiB, where its plugin declared it: counted against what jobs may use. */
  memory?: number;
  /** Where its program is, where it is one installed separately (lib/plugins/installed). */
  path?: string;
  /** Programs installed beside its own to run after it, by their names in its manifest (`installed[].beside`), with their arguments. */
  then?: { program: string; args: string[] }[];
  /** Its key (lib/jobKeys), kept with it: what Meno checks it by when it takes it up. */
  key?: string;
  /** What it is called, in words - its entry's name and its step's (`water Optimise`): its folder is named from it, path-safe (`water-optimise-3f9a2c1d`). */
  label?: string;
  /** The files of its folder its plugin reads back once it is done: kept, with what it was given, where its step keeps no raw outputs (lib/doc/keptJobs). */
  reads?: string[];
  /** Other plugins whose programs it needs, by id - each its plugin's manifest declares (`needs`): found as their own jobs would find them, and named in its folder. */
  needs?: string[];
  /** Preset plugins whose files it is handed, by id - each a plugin that uses its plugin through an interface that one declares (docs/PLUGINS.md, *Presets*): copied unread into its folder, `presets/<id>/`, never kept. */
  presets?: string[];
};

/** Whether a job is over - and will say nothing more. */
export const finished = (state: JobState) => state !== "waiting" && state !== "running";

/** A job made and started on the runner given (this computer's, unless another is named): its id. It waits its turn. */
export const startJob = (ask: JobAsk, runner?: string) => runnerOf(runner).start(ask);
export const jobOf = (id: string) => runnerOf(id).state(id);
/** Every job of every runner, those asked for first first. */
export const listJobs = () => runnerOf().list();
/** What a job's log says from byte `from` on, and where to read from next. */
export const readJobLog = (id: string, from: number) => runnerOf(id).log(id, from);
/** The files in a job's folder, by their paths there. */
export const jobFiles = (id: string) => runnerOf(id).files(id);
export const readJobFile = (id: string, name: string) => runnerOf(id).read(id, name);
/** What a job gave, as one digest - compared when it is taken up again. */
export const jobDigest = (id: string) => runnerOf(id).digest(id);
/** A program installed separately as it is now, for a job's key: where it is, its size, and when it was written. */
export const programStamp = (path: string) => invoke<string>("program_stamp", { path });
/** Where a job's files are, for *Show files*. */
export const jobFolder = (id: string) => runnerOf(id).folder(id);

/** What a job's file is to it, kept in a workspace (src-tauri keptjobs.rs): given it, read back of it, what its programs said, or anything else it wrote. */
export type KeptRole = "input" | "read" | "log" | "raw";
/** A job's file a workspace may keep: its name in the job's folder (`work/...`, `log.txt`, `after.txt`), size, SHA-256, about how much it comes to deflated, and what it is to the job - `unsure` where the job never said (made by an older Meno). */
export type KeptJobFile = { name: string; size: number; sha256: string; deflated: number; role: KeptRole; unsure?: true };
/** A file in a job's folder that could not be read as it was listed - another program holds it, say - or a folder in it that could not be looked through (`folder`; `size` none, as where it is not known, and its `role` says nothing): never one that is gone. */
export type UnreadJobFile = { name: string; size: number | null; role: KeptRole; folder?: true };
/** What a job's folder gives a workspace's file to keep (src-tauri keptjobs.rs `kept_files`): its files, and those there that could not be read; and whether it holds more than Meno looks at (`more`), files of it then in neither list. */
export type JobFolderFiles = { files: KeptJobFile[]; unread: UnreadJobFile[]; more?: true };
/** A job's files a workspace may keep, and those that could not be read, where its folder is on this computer; null where it is not. `also`: the names of those a workspace's file has of it, looked for by name where the folder holds more than Meno looks at. */
export const jobKept = (id: string, also: readonly string[] = []) => invoke<JobFolderFiles | null>("job_kept", { id, also });
/** A file the page may read, as it is now: its size, and when it was last written (ms); none where it is not there or may not be read (src-tauri keptjobs.rs `file_now`). */
export const fileNow = async (path: string): Promise<{ size: number; mtime: number | null } | null> => (await platform().files?.now?.(targetOf(path))) ?? null;
/** A job file a save keeps whose job's folder the page did not find (src-tauri keptjobs.rs `job_files_where`): by its SHA-256, its job, its name and size there, and the workspace files to look in first (`from`). */
export type AskedJobFile = { sha256: string; job: string; name: string; size: number; from: string[] };
/** Where Meno found one: in the workspace file `from` (through the place `via`, where it is a copy kept beside one), or - none said - in its job's folder, or the one it was written back out to. */
export type FoundJobFile = { from?: string; via?: string };
/**
 * Where Meno finds each job file `asked` for a save to `target` - none for
 * one it finds nowhere: in the files each names, `target` as it is now, a
 * copy kept beside any of them, its job's folder, or the one it was written
 * back out to; each where `whole` read whole and checked by its SHA-256,
 * else by its name and size alone.
 */
export const jobFilesWhere = (target: string, asked: readonly AskedJobFile[], whole: boolean) => invoke<(FoundJobFile | null)[]>("job_files_where", { target, asked, whole });
/** One of a workspace's own files a save keeps - an output, a text, a PDF, a picture - asked for by its SHA-256: its size, where known without reading it; an output's own file, where it was read from (`at`); whether it is a PDF Meno may hold (`pdf`). */
/** Or a step's job (`of`, its SHA-256 then none): what the file saved over keeps of it, asked of that file alone (`KeptFilesWhere`'s `named`). */
export type AskedKeptFile = { sha256: string; size?: number; at?: string; pdf?: boolean; of?: string };
/** Where Meno finds one: in the workspace file `from` (through the place `via`, where it is a copy kept beside one), its own file where it was (`at`), or where Meno holds its PDFs (`pdf`); its size, and about what it comes to in a workspace's file (`packed`). */
export type FoundKeptFile = { from?: string; via?: string; at?: true; pdf?: true; size: number; packed: number };
/** Where Meno finds each, and whether the file last saved to may still hold something of one found nowhere, or of a step's job file the save has from nowhere (`holds`) - as it could not be looked in (`shut`), perhaps -; and each file it has of the steps' jobs asked of, as its own records name it, and each job's file in it that none of them names (`named`). */
export type KeptFilesWhere = { found: (FoundKeptFile | null)[]; holds: boolean; shut?: boolean; named?: NamedJobFile[] };
/** A step's job file a workspace's file has, as its own record of the job names it: its name in the job's folder, what it is to the job, its size and its SHA-256 - of no job, and nothing to it, where no record names it. */
export type NamedJobFile = { job: string; name: string; role: KeptRole | ""; size: number; sha256: string };
/**
 * Where Meno finds each of a workspace's own files `asked` for a save to
 * `target` (keptjobs.rs `kept_files_where`): in the files the page names
 * (`places`), `target` as it is now, a copy kept beside any of them, an
 * output's own file, the PDFs Meno holds - so that the page sends only
 * those found nowhere; and whether `saved` holds something of one found
 * nowhere, or of the steps' job files the save has from nowhere (`lost`,
 * by SHA-256), or does not read as a whole workspace.
 */
export const keptFilesWhere = (target: string, saved: string | null, places: readonly string[], asked: readonly AskedKeptFile[], whole: boolean, lost: readonly string[] = []) =>
  invoke<KeptFilesWhere>("kept_files_where", { target, saved, places, asked, lost, whole });
/** One job file's bytes, sent alone, set down by Meno for the save `save` - checked by its SHA-256 - to be added to the file as it is written (keptjobs.rs `job_file_staged`). */
export const stageJobFile = async (save: string, sha256: string, bytes: Uint8Array): Promise<void> => void (await invoke("job_file_staged", bytes, { headers: { save, sha256 } }));
/** The job files set down for the save `save` taken away: a save that was not written (keptjobs.rs `job_files_unstaged`). */
export const unstageJobFiles = (save: string) => invoke<void>("job_files_unstaged", { save });
/** A copy of the workspace file at `path` made by Meno for the session, as the page read it and with each of `files` in it, and where it is (src-tauri openedcopy.rs); none where none was made, or the page has no Meno behind it. */
export const openedKept = async (path: string, size: number, mtime: number | null, files: readonly { sha256: string; size: number }[]): Promise<string | null> => (isTauri() ? invoke<string>("opened_kept", { path, size, mtime, files }).catch(() => null) : null);
export type WrittenBack = { work: string; differs: boolean };
/**
 * A file a workspace kept of the job `id` written back out (src-tauri
 * keptjobs.rs `job_write_back`): read by Meno from the workspace's file it
 * was opened from (`from`, a path), or a copy kept beside one (`via`), or
 * else sent as its bytes - or as none (`there`), only one written back out
 * before told of. Where its work folder is; and whether a file there that
 * is not it was left as it is.
 */
export const writeJobBack = (id: string, name: string, sha256: string, source: { from: string; via?: string } | { bytes: Uint8Array } | { there: true }) =>
  "from" in source
    ? invoke<WrittenBack>("job_write_back", new Uint8Array(), { headers: { job: id, name, sha256, from: encodeURIComponent(source.from), ...(source.via ? { via: encodeURIComponent(source.via) } : {}) } })
    : invoke<WrittenBack>("job_write_back", "bytes" in source ? source.bytes : new Uint8Array(), { headers: { job: id, name, sha256 } });
/** Asks a job to stop: its program, and everything it started - or, waiting, it never starts. */
export const stopJob = (id: string) => runnerOf(id).stop(id);
/** Asks a job alone to stop - as `stopJob`, but recorded failed, "stopped by you" (`STOPPED_ALONE`): its step goes on, bringing in what its other jobs gave. */
export const stopJobAlone = (id: string) => runnerOf(id).stopAlone(id);
/** Why a job stopped alone is recorded failed (src-tauri jobs.rs `STOPPED_ALONE`). */
export const STOPPED_ALONE = "stopped by you";
/** What a save's job folders came to (src-tauri keptjobs.rs `job_clear_saved`): the jobs whose folders went to the Trash; those left, and why - `quiet` where nothing is amiss, a job not finished; and the saved file as it was read back, none where it could not be. */
export type ClearedSaved = { gone: string[]; left: { job: string; why: string; quiet: boolean }[]; at: { size: number; mtime: number | null } | null };
/** After a save to `path`: the folders of `jobs` moved to the system's Trash, each only where the file there, read back, holds every file of its record whole (src-tauri keptjobs.rs `job_clear_saved`). This computer's runner's: the only one there is yet. */
export const clearSavedFolders = (path: string, jobs: { job: string; files: { name: string; sha256: string; size: number }[] }[]) => invoke<ClearedSaved>("job_clear_saved", { path, jobs });
/** A finished job's folder taken away. */
export const removeJob = (id: string) => runnerOf(id).remove(id);
/** Every finished job's folder taken away: how many. */
export const clearFinishedJobs = () => runnerOf().clearFinished();
/** What a finished job's program made taken out of its folder, its log and what it was given kept: the bytes freed. (This computer's runner's: the only one there is yet.) */
export const trimJob = (id: string) => invoke<number>("job_trim", { id });
/** How many bytes the finished jobs' folders hold, all together. (This computer's runner's, as `trimJob`.) */
export const finishedJobsBytes = () => invoke<number>("jobs_finished_bytes");

/** How many finished jobs' files are kept, and how much they hold where that is known: "None", "1 job, 4 MB". */
export function keptText(kept: number, bytes: number | null): string {
  if (kept === 0) return "None";
  return `${kept === 1 ? "1 job" : `${kept} jobs`}${bytes == null ? "" : bytes >= 1e9 ? `, ${(bytes / 1e9).toFixed(1)} GB` : `, ${Math.max(1, Math.round(bytes / 1e6))} MB`}`;
}

/** Where this computer's jobs are made (Settings, *Calculations*, *Jobs*). */
export type JobsFolder = {
  /** The working folder chosen (Meno makes its `meno-jobs` in it), or Meno's own. */
  path: string;
  own: boolean;
  /** The folder chosen is not there - a drive not connected, say: no job is made until it is, or another is chosen. */
  missing: boolean;
};
/** The working folder this computer's jobs are made in, whether it is Meno's own, and whether it is there. */
export const jobsFolder = () => invoke<JobsFolder>("jobs_folder");
/** Jobs made in a working folder chosen - or in Meno's own again (null): refused, saying why, while any job waits or runs. */
export const chooseJobsFolder = (path: string | null) => invoke<JobsFolder>("jobs_folder_choose", { path });

/**
 * This computer's cores - each a thread it runs at once, two to a physical
 * core where it runs two on each - its physical cores, and its memory in MiB
 * (nought where it could not be told), as its system says.
 */
export const computerResources = () => invoke<{ cores: number; physical: number; memory: number }>("computer_resources");

/** A plugin's jobs that wait or run: those taking it away would stop. */
export async function liveJobsOf(plugin: string, list: () => Promise<Job[]> = listJobs): Promise<Job[]> {
  return (await list()).filter((j) => j.plugin === plugin && !finished(j.state));
}

/**
 * Jobs stopped, and waited for until each has ended - its program gone, so
 * that nothing it runs from is taken away under it - for `most` ms at most;
 * a job gone or ended already is ended.
 */
export async function stopJobsAndWait(
  ids: readonly string[],
  w: { stop?: (id: string) => Promise<void>; look?: (id: string) => Promise<Job>; pause?: (ms: number) => Promise<void>; most?: number } = {},
): Promise<void> {
  const { stop = stopJob, look = jobOf, pause = (ms) => new Promise((go) => setTimeout(go, ms)), most = 20_000 } = w;
  await Promise.all(ids.map((id) => stop(id).catch(() => {})));
  let left = [...ids];
  for (let waited = 0; left.length && waited < most; waited += 250) {
    const states = await Promise.all(left.map((id) => look(id).then((j) => j.state).catch((): JobState => "gone")));
    left = left.filter((_, i) => !finished(states[i]));
    if (left.length) await pause(250);
  }
}

/** This computer's cores, as far as the webview can tell. */
export const computerCores = () => Math.max(1, (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 1);

/**
 * How many cores each of a step's `jobs` takes, as Settings, *Calculations*,
 * has it: set, that many; unset, those jobs may use shared among them - all
 * of them for one job, one each for as many jobs as there are cores - so
 * that a step of many small jobs runs them side by side, not one after
 * another each with every core (the maintainer, 2026-11-06). Never more
 * than they may use, nor than the computer has, and at least one.
 */
export function runningOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores(), jobs = 1): { cores: number } {
  const all = Math.min(c.coresAll ?? cores, cores);
  const shared = Math.floor(all / Math.max(1, Math.min(jobs, all)));
  return { cores: Math.max(1, Math.min(c.cores ?? shared, all)) };
}

/** The most threads a search may be told it can use: what the plugins that take the number accept. */
export const MOST_THREADS = 1024;

/**
 * How many threads one conformer search may use, as Settings, *Calculations*,
 * has its cores (`runningOf`): the cores a job may take, a search being one -
 * or, where `searches` run side by side, those shared among them - sent to the
 * plugin with the request, which uses every core where it is told none. Never
 * more than `MOST_THREADS`.
 */
export function threadsOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores(), searches = 1): number {
  return Math.min(MOST_THREADS, runningOf(c, cores, searches).cores);
}

/**
 * How many threads a search made on the page may use - a 3D structure made
 * from a drawing, an atom map's: the cores Settings, *Calculations*, gives
 * a job, where the chemist set them; where not - every core, Settings' own -
 * all but one of them, at least one, so that the page is drawn on the one
 * left while it searches: a search on every core starved the page of its
 * frames (docs/WORKSPACE.md, *Conformers tried*). A workflow's steps take
 * theirs as ever (`threadsOf`).
 */
export function pageThreadsOf(c: Pick<CalculationSettings, "cores" | "coresAll">, cores = computerCores()): number {
  const threads = threadsOf(c, cores);
  return c.cores != null ? threads : Math.max(1, threads - 1);
}

/**
 * How Settings' cores are counted, in plain words, where it matters: on a
 * computer that runs more than one thread on each physical core, as its
 * threads - and a program running as processes takes one physical core,
 * that many of them, for each process (lib/jobs `processesOf`; the queue's
 * `taken`). None where each core runs one thread, or its physical cores
 * cannot be told.
 */
export function coresCountedSaid(c: { cores: number; physical?: number }): string | null {
  if (!c.physical || c.physical < 1 || c.cores <= c.physical) return null;
  // (what a process takes, as the queue counts it - jobs.rs `taken`: rounded up - and its threads said as even only where they are)
  const per = Math.ceil(c.cores / c.physical);
  const has = c.cores === per * c.physical ? `${c.physical} physical cores with ${per} threads each, ${c.cores} in all` : `${c.physical} physical cores and ${c.cores} threads`;
  return `Cores here are logical: this computer has ${has}. A program that runs as separate processes uses ${per} of them for each process.`;
}

/**
 * How many processes a job of a program running as processes takes (a
 * manifest's `installed[].parallel`: MPI), of the cores Settings gives it:
 * each process a whole physical core - the threads the computer runs on
 * one, as the queue counts it (jobs.rs `taken`) - so as many as fit in
 * those cores, and never more than its physical cores. At least one, which
 * takes a whole core however few it is given. Where its physical cores
 * cannot be told, one process to each core.
 */
export function processesOf(cores: number, here: { cores: number; physical?: number }): number {
  const physical = here.physical && here.physical >= 1 ? here.physical : here.cores;
  const perProcess = Math.max(1, Math.ceil(here.cores / physical));
  return Math.max(1, Math.min(Math.floor(cores / perProcess), physical));
}

/**
 * What this computer's jobs may use at once, in all, as Settings has it:
 * unset, all its cores and three quarters of its memory (in MiB) - never
 * more than it has. What its runner is told (`writeJobLimits`).
 */
export function limitsOf(c: Pick<CalculationSettings, "coresAll" | "memoryAll">, computer: { cores: number; memory: number }): { cores: number; memory: number } {
  const cores = Math.max(1, Math.min(c.coresAll ?? computer.cores, computer.cores));
  const most = computer.memory > 0 ? computer.memory : Infinity;
  const memory = Math.min(c.memoryAll ?? Math.floor((computer.memory * 3) / 4), most);
  return { cores, memory: Number.isFinite(memory) ? memory : 0 };
}

/**
 * What a step says of its jobs that ask for more memory than jobs may use
 * (`limits`, MiB) - none more than the computer has: those are refused -
 * in plain words: each starts once no job that declares memory runs, and
 * none that declares memory starts beside it - one that declares none
 * still may, where cores allow. Nothing where none
 * does, or where jobs may use memory without limit (nought).
 */
export function overLimits(jobs: readonly { memory?: number }[], limits: { memory: number }): string | null {
  const over = jobs.filter((j) => limits.memory > 0 && (j.memory ?? 0) > limits.memory);
  if (!over.length) return null;
  const gb = (mib: number) => `${(mib / 1024).toFixed(1)} GB`;
  const most = Math.max(...over.map((j) => j.memory!));
  return `${over.length === 1 ? "1 job asks" : `${over.length} jobs ask`} for more memory (${gb(most)}) than jobs may use (${gb(limits.memory)}): nothing else that declares memory runs beside ${over.length === 1 ? "it" : "each"}`;
}

/** What jobs may use, told to this computer's runner: every job waiting takes it up at once. */
export const writeJobLimits = (limits: { cores: number; memory: number; awake: boolean }) => invoke<void>("jobs_limits", limits);

/** How often a job followed is looked at. */
const FOLLOW_MS = 500;

/**
 * Follows a job: what its log says as it says it, and where it is when that
 * changes, until it has finished and everything it said has been read.
 * `done` is the job as it ended; `stop` stops following it.
 */
export function followJob(
  id: string,
  on: { log?: (text: string) => void; state?: (job: Job) => void },
  every = FOLLOW_MS,
): { done: Promise<Job>; stop: () => void } {
  let stopped = false;
  let from = 0;
  let was: JobState | undefined;
  const done = (async () => {
    for (;;) {
      const job = await jobOf(id);
      // (all of it read: a long log comes in pieces)
      for (;;) {
        const read = await readJobLog(id, from);
        if (stopped) return job;
        if (read.next === from) break;
        from = read.next;
        if (read.text) on.log?.(read.text);
      }
      if (job.state !== was) {
        was = job.state;
        on.state?.(job);
      }
      if (stopped || finished(job.state)) return job;
      await new Promise((go) => setTimeout(go, every));
    }
  })();
  return {
    done,
    stop: () => {
      stopped = true;
    },
  };
}
