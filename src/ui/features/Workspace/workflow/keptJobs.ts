/**
 * A step's jobs as a workspace's file keeps them (docs/FILE-IO.md, *A
 * step's jobs*): every job of its run and of the runs it keeps - what it
 * was given, what its program wrote, and its logs - by their SHA-256, as
 * the workspace is saved. Where a job's folder is on this computer, its
 * files are listed from it (src-tauri keptjobs.rs) and added to the file
 * from the disk as it is written (`appended`); where it is not - the
 * workspace opened from a file made elsewhere - and, of a folder that is,
 * each file it no longer has or could not give, they are kept again from
 * wherever Meno finds them whole (src-tauri keptjobs.rs `job_files_where`):
 * the file saved to before, as it is now, whoever wrote it; a copy kept
 * beside it; a file it was opened from or saved to this session; its job's
 * folder - each taken only if it is what its SHA-256 says (`appended`,
 * `from`). Only one found nowhere is sent from what the page holds of it,
 * one file at a time, each set down by Meno before the save is written
 * (`staged`); never all of them at once. A step's *Don't keep raw outputs* keeps only what
 * a job was given, what was read back of it, and its logs; what it leaves
 * out, or what is not to be had, each job's record names, with its size.
 */
import { keptAsSaid, type Unsaved } from "../utils/savedSaid";
import { clearSavedFolders, fileNow, jobFilesWhere, jobKept, logWrittenBack, openedKept, stageJobFile, unstageJobFiles, writeJobBack, type AskedJobFile, type ClearedSaved, type FoundJobFile, type JobFolderFiles, type NamedJobFile, type WrittenBack } from "../../../../lib/jobs";
import type { Appended } from "../../../../lib/io/writeDocument";
import { ENTRY_BYTES, JOB_FILE_MEDIA, MOST_FILE, MOST_FILES, MOST_WORKSPACE_FILE, type KeptFile, type MenoFile, withFilesAdded } from "../../../../lib/doc/menoFile";
import { platform } from "../../../../lib/platform";
import { kindInfo } from "./kinds";
import { keptName } from "./saved";
import type { KeptJob, KeptJobEntry, LeftJobEntry, StepRan, WorkflowStep } from "../store/types";

/** What a save keeps of the steps' jobs. */
export type JobsKept = {
  /** Each job's record, by its id: what is kept of it, and what is not. */
  records: Map<string, KeptJob>;
  /** The files to be added from the disk, listed with the workspace's files as it is written (`files.json`). */
  listed: KeptFile[];
  appended: Appended[];
  /** Where the files Meno found nowhere are set down, sent from what the page holds of them one at a time (`stageJobFile`): the save's own, none where none is. */
  staged: string | null;
  /** Those files, to be sent once the save is to be written (`sendPieces`) - never before the size warning is answered: each by its SHA-256 and name, read only as it is sent. */
  pending: Piece[];
  /** The jobs whose folder is here but did not give every file last kept of them: one thrown away there, or one there not to be read. No such folder is taken away for this save (`clearableJobs`). */
  short: Set<string>;
  /** How many job files this save could have from nowhere - not in the file, or anywhere Meno looked, and held of nothing by the page: each recorded as not had, and said (`jobFilesNotHadUnsaved`). */
  notHad: number;
  /** How many it kept as they were last kept though the folder's could not be read and are others - by their size: each kept still, and said (`jobFilesEarlierUnsaved`). */
  earlier: number;
  /** Those, each by its SHA-256. */
  earlierOf: string[];
  /** The jobs it keeps nothing of: no folder of theirs found that can be read, and none of their files kept before - each with the names of the steps that have it, and said (`jobsNotFoundUnsaved`). Each has a record of no files, by which a later save knows that it was said. */
  notFound: { steps: string[] }[];
  /** Those it could have from nowhere, each by its SHA-256: so that the file last saved to, where it may still hold one, is kept beside the new one (utils/workspace `workspaceFile`'s `lastHolds`). */
  lost: string[];
  /** About how much each step's jobs add to the file, deflated, largest first, and how many files. */
  steps: { step: number; bytes: number; files: number }[];
  /** About how much they all add. */
  bytes: number;
  /** About how much those added from the disk add, deflated: what the file as the page writes it does not hold. */
  adds: number;
  /** About how much each file kept comes to in the file, deflated, by SHA-256: held for the next save, where its folder goes once this one holds it. */
  packed: Map<string, number>;
  /** When each is given room, where the workspace's file has not enough for all (`inRoom`), by SHA-256. */
  turn: Map<string, Turn>;
  /** The files of the jobs' folders that are others now than the ones of their names kept before: each one kept before, to be kept still where there is no room for the folder's (`inRoom`). */
  older: Older[];
  /** Whether a job's folder holds more files than Meno looks at for a save: how many more is not known. */
  more: boolean;
  /** Whether the file last saved to, or opened, had left any out for want of room; and any that no job's folder had - of a save to another file, none (utils/workspace `workspaceFile`). */
  wasShort: boolean;
  wasGone: boolean;
  /** What this save leaves out for want of room; none where all find it. */
  noRoom: NoRoom | null;
  /** Of what it leaves out for want of room, each file no job's folder has, by its SHA-256, and how many of the jobs' files it is: looked for in the file the save takes the place of (utils/workspace `workspaceFile`). */
  onlyOut: { sha256: string; files: number }[];
  /** Of every job the steps name (`jobsNamedBy`), the files its folder gives now, by name - none said of a job whose run is under way, its folder not listed - and whether its raw outputs are kept (`goneOf`). */
  given: Map<string, { files?: readonly GivenFile[]; raw: boolean }>;
};

/** A file a job's folder gives now: its name there, its size and its SHA-256. */
type GivenFile = Pick<KeptJobEntry, "name" | "size" | "sha256">;

/**
 * Of the files of these steps' jobs that the workspace's file a save takes
 * the place of has (`theirs`, as its own records name them), each that will
 * be nowhere once it is replaced: not in the new file (`inNew`), nor in its
 * job's folder under its name, by its SHA-256; and not a raw output left
 * out by choice now (*Don't keep raw outputs*). Where that file is the
 * workspace's `own`, opened from it or last saved to it, one its folder has
 * another of now, no shorter, is not gone: the same output, later, which the
 * new file has. One shorter is another matter: emptied, or cut short as it
 * was copied, the one kept before is the good one. It is that file that is
 * asked, for it alone knows what it has: this workspace's own records may
 * say nothing of a file a save before left out - an earlier Meno's drops
 * such an entry - or of a whole job (utils/workspace `workspaceFile`).
 */
export async function goneOf(theirs: readonly NamedJobFile[], given: JobsKept["given"], inNew: ReadonlySet<string>, own: boolean, read = jobKept): Promise<NamedJobFile[]> {
  const left = theirs.filter((f) => !inNew.has(f.sha256) && !(f.role === "raw" && given.get(f.job)?.raw === false));
  const there = new Map<string, ReadonlyMap<string, GivenFile>>();
  for (const job of new Set(left.map((f) => f.job))) {
    const now = given.get(job);
    // (one whose run is under way: its folder looked through only now that the file replaced has something of it)
    const files = now && !now.files ? (await read(job, left.flatMap((f) => (f.job === job ? [f.name] : []))).catch(() => null))?.files : now?.files;
    there.set(job, new Map(files?.map((f) => [f.name, f])));
  }
  return left.filter((f) => {
    const now = there.get(f.job)!.get(f.name);
    return !now || (now.sha256 !== f.sha256 && !(own && now.size >= f.size));
  });
}

/**
 * When a job's file is given room in the workspace's file, the first first:
 * one no job's folder has any more, only a workspace's file - the one last
 * saved to (`last`), or one before it (`once`); then what the folders have:
 * what the file last saved to has too, or one of its name (`both`), and what
 * it has not (`new`). Among each of them what the job was given, what was
 * read back of it and its logs go before its raw outputs (`raw`). So one is
 * left out only where its job's folder has it still, while there is any
 * such - and a second save leaves out what the first did.
 */
export type Turn = { of: "last" | "once" | "both" | "new"; raw: boolean };
const TURNS: readonly Turn["of"][] = ["last", "once", "both", "new"];
const inTurn = (t: Turn) => 2 * TURNS.indexOf(t.of) + Number(t.raw);
const sooner = (a: Turn | undefined, b: Turn): Turn => (a && inTurn(a) <= inTurn(b) ? a : b);

/** A job's file kept before (`f`), its folder's of that name another now (`by`, its SHA-256): where it is to be had from, and about how much it comes to in the file. */
type Older = { job: string; by: string; f: KeptJobEntry; turn: Turn; appended: Appended; piece?: Piece; packed: number };

/**
 * The job files a save leaves out for want of room: how many (`files`) - and
 * more than that, where a folder holds more than Meno looks at (`more`) -
 * how many of them no job's folder has (`only`), how many of those the file
 * it is saved over has (`going`: that file is kept beside the new one - set
 * by utils/workspace `workspaceFile`, which looks in it), of how many,
 * changed since they were last kept, the file keeps the one before
 * (`earlier`), and which limit it was.
 */
export type NoRoom = { files: number; more?: true; only: number; going: number; earlier: number; most: "files" | "bytes" };

/** A job's file left out that no job's folder gives (`LeftJobEntry`): by its SHA-256 too, so that it is looked for again. */
const goneFor = ({ name, size, sha256, role }: KeptJobEntry, why: LeftJobEntry["why"]): LeftJobEntry => ({ name, size, why, gone: true, sha256, role });

/** Leaves the files `shas` out of each of `records` that has them, said why. */
function leftOutOf(records: Map<string, KeptJob>, shas: ReadonlySet<string>, entry: (f: KeptJobEntry, job: string) => LeftJobEntry): void {
  if (!shas.size) return;
  for (const [job, r] of records) {
    const gone = r.files.filter((f) => shas.has(f.sha256));
    if (!gone.length) continue;
    const names = new Set(gone.map((f) => f.name));
    records.set(job, { job, files: r.files.filter((f) => !shas.has(f.sha256)), left: [...gone.map((f) => entry(f, job)), ...(r.left ?? []).filter((l) => !names.has(l.name))] });
  }
}

/**
 * What a save keeps of its jobs (`jobs`) in the room the workspace's file
 * has besides its own files (`room`: how many more, and how many bytes),
 * each in its turn (`Turn`); one of its own files (`own`, by SHA-256) takes
 * none. What finds none is left out, in each job's record that has it, and
 * counted (`noRoom`) - so that kept job files never keep a workspace from
 * being saved. A file changed in its folder since it was last kept that
 * finds none leaves the one kept before in its place (`older`), which holds
 * its room until the folder's has found its own. A job of which any was left
 * out keeps its folder (`clearableJobs`). Where the file came to more than
 * was counted (`room.over`), one taken from another file is counted at half
 * as much again: packed harder there, it may be.
 */
export function inRoom(jobs: JobsKept, own: ReadonlySet<string>, room: { files: number; bytes: number; over?: boolean }): JobsKept {
  let { files, bytes } = room;
  let most: NoRoom["most"] = "bytes";
  const packedElsewhere = new Set(jobs.appended.filter((a) => a.from || a.staged).map((a) => a.sha256));
  const takes = (size: number, packed: number, elsewhere: boolean) => (room.over && elsewhere ? Math.max(packed, Math.min(size, packed * 1.5)) : packed) + ENTRY_BYTES;
  type One = { sha256: string; size: number; takes: number; turn: Turn; older?: true };
  const theirs = new Set(jobs.listed.map((f) => f.sha256));
  const ones = jobs.listed.map((f): One => ({ sha256: f.sha256, size: f.size, takes: takes(f.size, jobs.packed.get(f.sha256) ?? f.size, packedElsewhere.has(f.sha256)), turn: jobs.turn.get(f.sha256) ?? { of: "new", raw: true } }));
  // (one kept before, its folder's another now: held room for till that one has found its own - by the files that take its place; and for each of those, which it lets go)
  const heldFor = new Map<string, Set<string>>();
  const letsGo = new Map<string, Set<string>>();
  for (const o of jobs.older) {
    if (own.has(o.by) || own.has(o.f.sha256) || theirs.has(o.f.sha256)) continue;
    if (!heldFor.has(o.f.sha256)) ones.push({ sha256: o.f.sha256, size: o.f.size, takes: takes(o.f.size, o.packed, true), turn: o.turn, older: true });
    heldFor.set(o.f.sha256, (heldFor.get(o.f.sha256) ?? new Set()).add(o.by));
    letsGo.set(o.by, (letsGo.get(o.by) ?? new Set()).add(o.f.sha256));
  }
  const placed = new Map<string, number>();
  let freed = false;
  const place = (f: One) => {
    const waits = f.older ? [] : [...(letsGo.get(f.sha256) ?? [])];
    const lets = waits.filter((sha) => heldFor.get(sha)?.size === 1);
    const back = lets.filter((sha) => placed.has(sha));
    const more = back.reduce((n, sha) => n + placed.get(sha)!, 0);
    if (files + back.length < 1) most = "files";
    if (files + back.length < 1 || f.takes > bytes + more || f.size > MOST_FILE) return;
    for (const sha of waits) heldFor.get(sha)?.delete(f.sha256);
    for (const sha of lets) {
      heldFor.delete(sha);
      placed.delete(sha);
    }
    freed ||= back.length > 0;
    files += back.length - 1;
    bytes += more - f.takes;
    placed.set(f.sha256, f.takes);
  };
  ones.sort((a, b) => inTurn(a.turn) - inTurn(b.turn));
  // (one that finds no room does not keep a smaller one after it from what is left)
  for (const f of ones) if (!own.has(f.sha256)) place(f);
  const lacks = (f: One) => !own.has(f.sha256) && !placed.has(f.sha256) && (!f.older || heldFor.has(f.sha256));
  if (freed) for (const f of ones) if (lacks(f)) place(f);
  const out = new Set(jobs.listed.map((f) => f.sha256).filter((sha) => !own.has(sha) && !placed.has(sha)));
  const more = jobs.more ? { more: true as const } : {};
  if (!out.size) return jobs.more ? { ...jobs, noRoom: { files: 0, ...more, only: 0, going: 0, earlier: 0, most: "files" } } : jobs;
  const has = (sha: string) => own.has(sha) || placed.has(sha);
  const held = <T extends { sha256: string }>(of: readonly T[]) => of.filter((f) => !out.has(f.sha256));
  const instead = jobs.older.filter((o) => out.has(o.by) && has(o.f.sha256));
  // (and one kept before that finds no room itself: left out too, no folder having it)
  const lostToo = jobs.older.filter((o) => out.has(o.by) && !has(o.f.sha256));
  const both = new Map(lostToo.map((o) => [`${o.job} ${o.f.name}`, o.f]));
  const named = [...jobs.records.values()].flatMap((r) => r.files.filter((f) => out.has(f.sha256)));
  const inNone = (sha: string) => ["last", "once"].includes(jobs.turn.get(sha)?.of ?? "new");
  const onlyOut = [...named.map((f) => f.sha256).filter(inNone), ...lostToo.map((o) => o.f.sha256)];
  const records = new Map(jobs.records);
  leftOutOf(records, out, (f, job) => {
    const older = both.get(`${job} ${f.name}`);
    return older || inNone(f.sha256) ? goneFor(older ?? f, "no room") : { name: f.name, size: f.size, why: "no room" };
  });
  for (const o of instead) records.set(o.job, { ...records.get(o.job)!, files: [...records.get(o.job)!.files, o.f] });
  const added = [...new Map(instead.filter((o) => placed.has(o.f.sha256) && !theirs.has(o.f.sha256)).map((o) => [o.f.sha256, o])).values()];
  const pieces = added.flatMap((o) => o.piece ?? []);
  const pending = [...held(jobs.pending), ...pieces];
  const staged = pending.length ? (jobs.staged ?? crypto.randomUUID()) : null;
  const packed = new Map([...jobs.packed, ...added.map((o) => [o.f.sha256, o.packed] as const)]);
  const listed = [...held(jobs.listed), ...added.map((o) => ({ sha256: o.f.sha256, name: o.f.name, media: JOB_FILE_MEDIA, size: o.f.size }))];
  const earlierOf = jobs.earlierOf.filter((sha) => !out.has(sha));
  return {
    ...jobs,
    records,
    listed,
    appended: [...held(jobs.appended), ...added.map((o) => (o.piece ? { ...o.appended, staged: staged! } : o.appended))],
    staged,
    pending,
    packed,
    earlierOf,
    earlier: earlierOf.length,
    adds: listed.reduce((n, f) => n + (packed.get(f.sha256) ?? f.size), 0),
    noRoom: { files: named.length + lostToo.length, ...more, only: onlyOut.length, going: 0, earlier: instead.length, most },
    onlyOut: [...new Set(onlyOut)].map((sha256) => ({ sha256, files: onlyOut.filter((sha) => sha === sha256).length })),
  };
}

/** A file found nowhere but in what the page holds of it: read only as it is sent. */
export type Piece = { sha256: string; name: string; read: () => Promise<Uint8Array | null> | Uint8Array | null };

/**
 * The files a save found nowhere but in what the page holds of them
 * (`pending`), sent one at a time - each read as it is sent, and let go -
 * and set down by Meno for the save `staged` (`stage`) until it is written:
 * only once the save is to be written, its size warning answered. Where one
 * is no longer held, or is not set down, those set down for it are taken
 * away, and the save is not written.
 */
export async function sendPieces(of: { staged: string | null; pending: readonly Piece[] }, stage: (save: string, sha256: string, bytes: Uint8Array) => Promise<void> = stageJobFile): Promise<void> {
  if (!of.staged || !of.pending.length) return;
  try {
    for (const p of of.pending) {
      const bytes = await p.read();
      if (!bytes) throw new Error(`${p.name} could not be kept: it is no longer held`);
      await stage(of.staged, p.sha256, bytes);
    }
  } catch (e) {
    void unstageJobFiles(of.staged).catch(() => undefined);
    throw e;
  }
}

/** `bytes`, a workspace's file, with every file `of` it that the page holds put into it here: for a shell that adds none as it writes it (lib/platform `takesWhole`). One at a time read, as they are sent elsewhere. */
export async function piecesPutIn(bytes: Uint8Array, of: readonly { pending: readonly Piece[]; appended: readonly Appended[] }[]): Promise<Uint8Array> {
  const held = new Map<string, Uint8Array>();
  for (const p of of.flatMap((o) => o.pending)) {
    const its = await p.read();
    if (!its) throw new Error(`${p.name} could not be kept: it is no longer held`);
    held.set(p.sha256, its);
  }
  return held.size ? withFilesAdded(bytes, of.flatMap((o) => o.appended), (sha256) => held.get(sha256)) : bytes;
}

/** A step's jobs, of its run and the runs it keeps, each once. */
export const jobsOfStep = (s: WorkflowStep): string[] => [...new Set([s.ran, ...(s.runs ?? [])].flatMap((r) => r?.jobs ?? []))];

/** Every job a step names, each once: its runs' (`jobsOfStep`), and those of the run under way, or of one held for *Adopt*. */
export const jobsNamedBy = (s: WorkflowStep): string[] => {
  const runs = [s.ran, ...(s.runs ?? [])].flatMap((r) => r ?? []);
  const underWay = [s.running, ...runs.map((r) => r.held)].flatMap((r) => r ?? []);
  return [...new Set([...jobsOfStep(s), ...underWay.flatMap((r) => r.jobs.map((j) => j.id)), ...runs.flatMap((r) => r.unaccounted ?? []), ...[...runs, ...underWay].flatMap((r) => Object.keys(r.adopted ?? {}))])];
};

/** The records of the jobs whose folders this session's saves took away once the file held them whole, by job id: read as a file opened keeps them. */
const cleared = new Map<string, KeptJob>();

/** What is kept of a job, where its folder does not give it: what the file a workspace was opened from kept of it, or what a save this session kept of it before its folder was taken away. */
export const recordOf = (s: WorkflowStep, job: string): KeptJob | undefined => [s.ran, ...(s.runs ?? [])].flatMap((r) => r?.kept ?? []).find((k) => k.job === job) ?? cleared.get(job);

/**
 * What is kept of a job by the file last saved to (`saved`) and by the one
 * opened (`opened`), as one: each file as the last saved has it, and one it
 * lacks - it could be had from nowhere then, say - as the file opened had
 * it; what either left out that neither keeps, left out - but a folder the
 * file opened had not, which the last saved did.
 */
function keptTogether(saved: KeptJob | undefined, opened: KeptJob | undefined): KeptJob | undefined {
  if (!saved || !opened) return saved ?? opened;
  const names = new Set(saved.files.map((f) => f.name));
  const files = [...saved.files, ...opened.files.filter((f) => !names.has(f.name))];
  for (const f of files) names.add(f.name);
  // (every save says again what the one before it had not: a folder it no longer names, and has files of, it had whole)
  const folders = foldersOf(saved.files);
  const still = (opened.left ?? []).filter((l) => !folders.has(l.name));
  const left = [...(saved.left ?? []), ...still].filter((l) => !names.has(l.name) && names.add(l.name));
  return { job: saved.job, files, ...(left.length ? { left } : {}) };
}

/** Whether any of `files` is in the folder `folder`, or in one in it. */
const anyIn = (folder: string, files: readonly { name: string }[]): boolean => files.some((f) => f.name.startsWith(`${folder}/`));

/**
 * Whether `name` - left out of a file before - is a folder that a job's
 * folder, listed now, gives whole: files listed in it, and neither it, nor
 * one in it, nor one it is in not looked through. One of its files alone
 * does not say so; one in it that could not be read is named by itself.
 * One gone since, or empty now, is not had: what was in it is not known.
 * None does where it holds more than Meno looks at. `folders`: those the
 * files listed in it are in (`foldersOf`).
 */
function lookedThrough(name: string, here: JobFolderFiles, folders: ReadonlySet<string>): boolean {
  if (here.more || !folders.has(name)) return false;
  const shut = here.unread.filter((u) => u.folder);
  return !anyIn(name, shut) && !shut.some((u) => u.name === name || name.startsWith(`${u.name}/`));
}

/** Every folder `files` are in, each once: "work/a" and "work" of "work/a/b.out". */
function foldersOf(files: readonly { name: string }[]): Set<string> {
  const out = new Set<string>();
  const above = (n: string) => n.slice(0, Math.max(0, n.lastIndexOf("/")));
  for (const { name } of files) for (let n = above(name); n && !out.has(n); n = above(n)) out.add(n);
  return out;
}

/** A workspace's file opened this session, where it was: its path, and its size and when it was written as it was opened. */
export type OpenedFrom = { path: string; size: number; mtime: number | null };

/**
 * The job files the workspace files opened this session keep, by SHA-256:
 * where the file it was last opened from or saved to is (`from`), and how
 * much that file kept it at, packed: what it comes to in the next file,
 * deflated again as it is written (src-tauri keptjobs.rs). The page itself
 * holds one - read from the file opened, only when wanted (`read`) - only
 * until Meno has a copy of that file (`copy`, src-tauri openedcopy.rs), or
 * for the session, where none can be made.
 */
type HeldJobFile = { read: (() => Uint8Array | null) | null; from?: OpenedFrom; packed?: number; places?: string[]; copy?: string };
const held = new Map<string, HeldJobFile>();

/** How many workspace files a job file is remembered in, newest first: places for Meno to look in, never trusted as they are. */
const MOST_PLACES = 4;

/** `places` with `path` first, each once. */
const placedIn = (path: string, places: readonly string[] = []) => [path, ...places.filter((p) => p !== path)].slice(0, MOST_PLACES);

/** The workspace files a job file held was opened from or saved to this session, newest first, and the copy Meno has of one: where Meno is asked to look for it (`findJobFiles`). */
export const heldJobPlaces = (sha256: string): string[] => {
  const h = held.get(sha256);
  return [...(h?.places ?? []), ...(h?.copy ? [h.copy] : [])];
};

/**
 * Holds the job files a workspace's file keeps, as it is opened - from where
 * it was (`from`), where that is known: each read from it only when wanted,
 * and, held already - from another file, or this one opened or saved before
 * - had from this one from now on. So is all else it keeps with them: an
 * output its molecules were read from, or a picture put on the page, may be
 * a job's file too, listed once, as the text or the picture. Meno then makes
 * a copy of the file for the session (`copied`), with each of them in it,
 * and the page holds none of them here. Whether the page has every job file
 * without this file.
 */
export async function holdJobFilesOf(file: MenoFile, from?: OpenedFrom, copied: typeof openedKept = openedKept): Promise<boolean> {
  const ofJobs = new Set(file.files.filter((f) => f.media === JOB_FILE_MEDIA).map((f) => f.sha256));
  if (!ofJobs.size) return true;
  /** Those the page has of this file alone. */
  const only: { sha256: string; size: number }[] = [];
  for (const { sha256, size } of file.files) {
    const was = held.get(sha256);
    const packed = file.packed(sha256) ?? was?.packed;
    if (!was?.read && !was?.copy) only.push({ sha256, size });
    held.set(sha256, {
      ...was,
      read: was?.read ?? (was?.copy ? null : () => file.data(sha256)),
      ...(from ? { from, places: placedIn(from.path, was?.places) } : {}),
      ...(packed != null ? { packed } : {}),
    });
  }
  // (a text or a picture alone new to the page: held as the file's own are, whatever is made of the rest)
  if (!only.some((f) => ofJobs.has(f.sha256))) return true;
  const copy = from ? await copied(from.path, from.size, from.mtime, only) : null;
  if (!copy) return false;
  for (const { sha256 } of only) held.set(sha256, { ...held.get(sha256), read: null, copy });
  return true;
}

/** How much a job file held comes to in a workspace's file, packed: none where that is not known - then its size, unpacked, stands in. */
export const heldJobPacked = (sha256: string): number | undefined => held.get(sha256)?.packed;

/** A job file a workspace's file opened this session keeps, as its bytes, where the page holds it; none where it does not, or it does not read. */
export const heldJobFile = (sha256: string): Uint8Array | null => held.get(sha256)?.read?.() ?? null;

/** Whether the page itself still has one from a workspace's file opened this session, no copy being known to hold it. */
export const heldJobByPage = (sha256: string): boolean => !!held.get(sha256)?.read;

/** Where Meno has a copy of a workspace's file opened this session that a job file is in; none where it has none. */
export const heldJobCopy = (sha256: string): string | null => held.get(sha256)?.copy ?? null;

/** Where the workspace's file is that a job file held was opened from, where it is there still as it was opened - its size, and when it was written - else the copy Meno has of one it was opened from, so that Meno reads it from there (src-tauri keptjobs.rs); none else. */
export async function heldJobSource(sha256: string, now: (path: string) => Promise<{ size: number; mtime: number | null } | null> = (p) => fileNow(p).catch(() => null)): Promise<string | null> {
  const { from, copy } = held.get(sha256) ?? {};
  const is = from ? await now(from.path) : null;
  if (from && is && is.size === from.size && is.mtime === from.mtime) return from.path;
  return copy && (await now(copy)) ? copy : null;
}

/**
 * A file kept of the job `job` written back out, where its folder is not
 * here (*Show files*, *Show log*): from the workspace's file it was opened
 * from, or the copy Meno has of it; else from wherever Meno finds it whole,
 * as a save does - the file saved to (`savedPath`), whoever wrote it since,
 * a copy kept beside one; else from what the page holds of it. Written back
 * out before, it is left as it is there, and had. None where it is nowhere.
 */
export async function jobFileBack(job: string, f: KeptJobEntry, savedPath: string | null = null): Promise<WrittenBack | null> {
  const back = (source: Parameters<typeof writeJobBack>[3]) => writeJobBack(job, f.name, f.sha256, source).catch(() => null);
  const from = await heldJobSource(f.sha256);
  const first = from ? await back({ from }) : null;
  if (first) return first;
  const places = [...new Set([...(savedPath ? [savedPath] : []), ...heldJobPlaces(f.sha256)])];
  const [at] = places.length ? await jobFilesWhere(places[0], [{ sha256: f.sha256, job, name: f.name, size: f.size, from: places }], true).catch(() => [null]) : [null];
  const found = at?.from ? await back({ from: at.from, ...(at.via ? { via: at.via } : {}) }) : null;
  if (found) return found;
  const bytes = heldJobFile(f.sha256);
  // (let go by the page as it was looked for: Meno's copy of the file opened is there now, and was not looked in)
  const copy = bytes ? null : heldJobCopy(f.sha256);
  const late = copy && !places.includes(copy) ? await back({ from: copy }) : null;
  return late ?? back(bytes ? { bytes } : { there: true });
}

/**
 * The jobs a save holds every file of, each added from its folder: none of
 * its files left out (a step's *Don't keep raw outputs*, not had, or no room
 * in the file; or more in its folder than Meno looks at), none
 * its folder did not give (`short`), and none kept again from another file -
 * the jobs whose folders may go once the file is written (docs/WORKFLOWS.md,
 * *A job's folder*).
 */
export function clearableJobs(jobs: JobsKept): string[] {
  const fromFolder = new Set(jobs.appended.filter((a) => !a.from && !a.staged).map((a) => a.sha256));
  return [...jobs.records.values()].filter((r) => !r.left?.length && !jobs.short.has(r.job) && r.files.length > 0 && r.files.every((f) => fromFolder.has(f.sha256))).map((r) => r.job);
}

/**
 * After a save to `path`: every job file it holds - added from its folder,
 * copied from the file it was opened from, or carried by the page - noted
 * as kept there, as the file is now (`now`: its size, and when it was
 * written), so that the next save has Meno copy each from it as it writes
 * (src-tauri keptjobs.rs `append_job_files`, which takes one only if it is
 * what its SHA-256 says), never read back into the page and packed again:
 * a save then costs what the first did, however many came before it. A job
 * whose folder is here is still listed from its folder; nothing noted where
 * the file cannot be looked at.
 */
export async function noteJobFilesSaved(
  path: string,
  jobs: Pick<JobsKept, "listed" | "packed">,
  now: (path: string) => Promise<{ size: number; mtime: number | null } | null> = (p) => fileNow(p).catch(() => null),
): Promise<void> {
  const shas = jobs.listed.map((f) => f.sha256);
  if (!shas.length) return;
  const is = await now(path);
  if (!is) return;
  const from: OpenedFrom = { path, size: is.size, mtime: is.mtime };
  for (const sha256 of shas) {
    const was = held.get(sha256);
    const packed = jobs.packed.get(sha256) ?? was?.packed;
    held.set(sha256, { ...was, read: was?.read ?? null, from, places: placedIn(path, was?.places), ...(packed != null ? { packed } : {}) });
  }
}

/**
 * After a save failed, as Meno's backend said why (`message`): each file
 * its job files were to be copied from (`appended`'s `from`) that it found
 * no longer holding one, or not to be read (src-tauri keptjobs.rs
 * `carried`) - written over since it was noted - taken no longer as where
 * they are, so that a save made again keeps each from what the page holds
 * of it, or, where it holds nothing of it, says it is not had. Whether any
 * was: none, the failure was another's, and nothing is changed.
 */
export function dropNotedSources(message: string, appended: readonly Appended[]): boolean {
  const failed = new Set(
    appended.flatMap((a) => {
      const name = a.from?.split(/[\\/]/).pop();
      return a.from && name && (message.includes(`${name} no longer holds a file it kept`) || message.includes(`${name} could not be read`)) ? [a.from] : [];
    }),
  );
  if (!failed.size) return false;
  for (const [sha256, h] of held) {
    // (Meno's own copy stays a place to look in: read whole there first, as the save made again reads each)
    if (!h.from || !failed.has(h.from.path)) continue;
    const { from: _, ...rest } = h;
    held.set(sha256, rest);
  }
  return true;
}

/**
 * Whether a save failed (`message`, as Meno's backend said why) as a file
 * it was to take from a workspace's file, an output's own file, the PDFs
 * Meno holds, or from what the page sent,
 * was not there as it was asked for (src-tauri keptjobs.rs `carried`): the
 * file changed since Meno was asked where it is. Made again at once, Meno
 * then reads each whole to find where it is (`findJobFiles`, `whole`).
 */
export const takenFromElsewhereFailed = (message: string, appended: readonly Appended[]): boolean =>
  appended.some((a) => a.from || a.staged || a.at || a.pdf) && message.includes(" could not be kept: ");

/** Whether a save failed (`message`, as Meno's backend said why) as the file came to more than a workspace's may (src-tauri keptjobs.rs `within_most`). */
export const cameToMore = (message: string): boolean => message.includes("a workspace file Meno can open again holds at most");

/**
 * Where Meno's backend finds each job file asked for (`asked`), for a save
 * to `target`: in the workspace files each was opened from or saved to
 * this session (`heldJobPlaces`) and the one the canvas was last saved to
 * (`savedPath`), whoever has written them since; the file at `target` as it
 * is now; a copy kept beside any of them; its job's folder. Each by its
 * SHA-256 - where `whole`, read whole and checked; else by its name and
 * size alone, the save then checking it as it is written. None for one it
 * finds nowhere, nor for any where nothing has jobs (a page in a browser):
 * the page has what the file it was given kept.
 */
export const findJobFiles =
  (target: string, savedPath: string | null, whole: boolean, ask: typeof jobFilesWhere = jobFilesWhere) =>
  (asked: readonly Omit<AskedJobFile, "from">[]): Promise<(FoundJobFile | null)[]> =>
    asked.length && (ask !== jobFilesWhere || platform().jobs !== null)
      ? ask(target, asked.map((a) => ({ ...a, from: [...new Set([...heldJobPlaces(a.sha256), ...(savedPath ? [savedPath] : [])])] })), whole)
      : Promise.resolve(asked.map(() => null));

/**
 * After a save to `path`: the folders of the jobs it holds whole
 * (`clearableJobs`) moved to the system's Trash by Meno's backend - each
 * only where the file there, read back, holds every file of the job's
 * record, to its size and SHA-256; where the job has finished, and its
 * folder holds nothing the record does not (`clear`). For each that went,
 * its record held for the session, and the file - as it was read back -
 * noted as where its files are, so that the next save keeps them from it,
 * and Show log and Show files read them there; nothing noted for one that
 * stayed. The jobs whose folders went, and - once, whatever the number -
 * why those that stayed though finished did.
 */
export async function clearSavedJobs(
  path: string,
  jobs: JobsKept,
  clear: (path: string, jobs: { job: string; files: { name: string; sha256: string; size: number }[] }[]) => Promise<ClearedSaved> = clearSavedFolders,
): Promise<{ gone: string[]; said: string | null }> {
  const ids = clearableJobs(jobs);
  if (!ids.length) return { gone: [], said: null };
  const asked = ids.map((job) => ({ job, files: jobs.records.get(job)!.files.map(({ name, sha256, size }) => ({ name, sha256, size })) }));
  const done = await clear(path, asked).catch((e: unknown): ClearedSaved => ({ gone: [], left: ids.map((job) => ({ job, why: String(e), quiet: false })), at: null }));
  const at = done.at;
  // (gone only as the backend says - and noted only where it says what the file was as it read it back)
  const gone = at ? done.gone.filter((id) => ids.includes(id)) : [];
  const from: OpenedFrom | null = at && { path, size: at.size, mtime: at.mtime };
  for (const id of gone) {
    const record = jobs.records.get(id)!;
    cleared.set(id, record);
    // (and how much each came to in it, deflated, as this save counted it)
    for (const f of record.files) {
      const was = held.get(f.sha256);
      const packed = jobs.packed.get(f.sha256) ?? was?.packed;
      held.set(f.sha256, { ...was, read: was?.read ?? null, from: from!, places: placedIn(path, was?.places), ...(packed != null ? { packed } : {}) });
    }
  }
  const loud = done.left.filter((l) => !l.quiet);
  const said = loud.length ? `${loud.length === 1 ? "A job's folder was" : `${loud.length} jobs' folders were`} kept, though the workspace was saved: ${loud[0].why}.` : null;
  return { gone, said };
}

const logIn = (record: KeptJob | undefined) => record?.files.find((f) => f.name === "log.txt");

/**
 * Whether a step's log can be shown (*Show log*): wherever jobs run, it is asked for; where none do - a page in a browser -, only where the
 * page holds the first of its last run's, kept by the workspace's file.
 */
export function logHad(s: WorkflowStep): boolean {
  if (platform().jobs !== null) return true;
  const job = s.running ? undefined : s.ran?.jobs?.[0];
  const log = job && logIn(recordOf(s, job));
  return !!log && heldJobByPage(log.sha256);
}

/** A job's log as the workspace's file holds it, where the job's folder is not here: written back out (`jobs-kept`) and read; none where the file holds none, or it cannot be had. */
export async function keptLogOf(job: string, record: KeptJob | undefined, savedPath: string | null = null): Promise<string | null> {
  const log = logIn(record);
  if (!log) return null;
  // (nothing here has jobs, or their folders: as the page holds it)
  if (platform().jobs === null) {
    const bytes = heldJobFile(log.sha256);
    return bytes && new TextDecoder().decode(bytes);
  }
  const back = await jobFileBack(job, log, savedPath);
  if (!back) return null;
  // (one there that is not it, changed since: never shown as what its program said)
  if (back.differs) return "(The log was changed outside Meno, in the folder Show files opens.)";
  return logWrittenBack(back).catch(() => null);
}

/**
 * What a save keeps of `steps`' jobs: each job's files listed from its
 * folder (`read`) where it is on this computer; what the folder does not
 * give of them, or the folder not here, as the file it was last saved to
 * (`saved`) or opened from kept them - each taken by Meno from wherever it
 * finds it whole (`where`, `findJobFiles`), never through the page; and only
 * one found nowhere sent from what the page holds of it (`bytesOf`), read
 * and sent one at a time (`stage`, into the save's own `staged`), so that the
 * page never holds more than one of them. So a file thrown away in the
 * folder, or held there by another program as the workspace is saved, is
 * kept still: only a step's *Don't keep raw outputs* leaves one out. One
 * held nowhere is recorded as not had, and counted - but one the page let go
 * of meanwhile, Meno's copy of the file opened just made (`copyOf`), is
 * looked for again, there. A job with neither - its folder gone, and never
 * kept - has nothing to keep: said, by its steps' names, by the first save
 * that finds it so, and recorded with no files.
 */
export async function jobsToKeep(
  steps: readonly WorkflowStep[],
  read: (job: string, also: readonly string[]) => Promise<JobFolderFiles | null> = jobKept,
  bytesOf: (sha256: string) => Uint8Array | null = heldJobFile,
  where: (asked: readonly Omit<AskedJobFile, "from">[]) => Promise<(FoundJobFile | null)[]> = async (asked) => asked.map(() => null),
  packedOf: (sha256: string) => number | undefined = heldJobPacked,
  saved: ReadonlyMap<string, KeptJob> = new Map(),
  copyOf: (sha256: string) => string | null = heldJobCopy,
): Promise<JobsKept> {
  const out: JobsKept = { records: new Map(), listed: [], appended: [], staged: null, pending: [], short: new Set(), notHad: 0, earlier: 0, earlierOf: [], notFound: [], lost: [], steps: [], bytes: 0, adds: 0, packed: new Map(), turn: new Map(), older: [], more: false, wasShort: false, wasGone: false, noRoom: null, onlyOut: [], given: new Map() };
  // (the files the jobs' folders give, by SHA-256: each once, and when each is given room - and those asked for, each once, but one a folder gives)
  const seen = new Set<string>();
  const gives = new Map<string, Turn>();
  const wanted = new Set<string>();
  const stepAdds = new Map<number, { bytes: number; files: number }>();
  const add = (step: number, n: number) => {
    const was = stepAdds.get(step) ?? { bytes: 0, files: 0 };
    stepAdds.set(step, { bytes: was.bytes + n, files: was.files + 1 });
  };
  // (those the file last saved to left out, and no folder had, and why: kept again where they are found)
  const again = new Set<string>();
  const whyOut = new Map<string, LeftJobEntry["why"]>();
  const keptOnes = new Set<string>();
  // (the job files their folders do not give, each once: where Meno finds each is asked once for them all)
  const lacking: (Omit<AskedJobFile, "from"> & { step: number })[] = [];
  // (those they give another of now: each asked for with them, and kept where there is no room for the other)
  const olders: Omit<Older, "appended" | "packed">[] = [];
  // (those that could not be read, and that no file has: how many - and those a file has, but not as they are there now)
  let unread = 0;
  const earlier: string[] = [];
  // (a job of two steps, one having taken up again what the other's run gave: its raw outputs kept while either keeps them, and counted there)
  const keeps = new Map<string, number>();
  for (const s of steps)
    for (const job of jobsNamedBy(s)) {
      if (s.keepRaw !== false && !keeps.has(job)) keeps.set(job, s.id);
      out.given.set(job, { raw: keeps.has(job) });
    }
  for (const step of steps) {
    for (const job of jobsOfStep(step)) {
      if (out.records.has(job)) continue;
      const raw = keeps.has(job);
      const of = keeps.get(job) ?? step.id;
      const files: KeptJobEntry[] = [];
      const left: LeftJobEntry[] = [];
      const was = keptTogether(saved.get(job), recordOf(step, job));
      // (a note may be of a name no kept file can have: its file could be kept by none, and so is not asked for)
      const here = await read(job, [...(was?.files ?? []), ...(was?.left ?? [])].map((f) => f.name).filter(keptName)).catch(() => null);
      const given = new Map(here?.files.map((f) => [f.name, f.sha256]));
      out.given.set(job, { files: here?.files ?? [], raw });
      // (where nothing has jobs, no folder was looked in: a job the file kept nothing of is left as the file has it, and nothing is said)
      if (!here && !was && read === jobKept && platform().jobs === null) continue;
      if (!here && !was) {
        out.records.set(job, { job, files: [] });
        out.notFound.push({ steps: steps.filter((s) => jobsOfStep(s).includes(job)).map((s) => nameAmong(steps, s)) });
        continue;
      }
      // (what the file it was last saved to has of it, else the one opened)
      const inLast = saved.get(job) ?? recordOf(step, job);
      const last = new Set(inLast?.files.map((f) => f.sha256));
      const lastNamed = new Set(inLast?.files.map((f) => f.name));
      const short = inLast?.left?.filter((l) => l.why === "no room") ?? [];
      out.wasShort ||= short.length > 0;
      out.wasGone ||= short.some((l) => l.gone);
      // (one no folder has: when it is given room)
      const only = (f: KeptJobEntry) => out.turn.set(f.sha256, sooner(out.turn.get(f.sha256), { of: last.has(f.sha256) ? "last" : "once", raw: f.role === "raw" })).get(f.sha256)!;
      for (const f of here?.files ?? []) {
        if (!raw && f.role === "raw") {
          left.push({ name: f.name, size: f.size, why: "raw" });
          continue;
        }
        files.push({ name: f.name, sha256: f.sha256, size: f.size, role: f.role });
        gives.set(f.sha256, sooner(gives.get(f.sha256), { of: last.has(f.sha256) || lastNamed.has(f.name) ? "both" : "new", raw: f.role === "raw" }));
        if (seen.has(f.sha256)) continue;
        seen.add(f.sha256);
        out.listed.push({ sha256: f.sha256, name: f.name, media: JOB_FILE_MEDIA, size: f.size });
        out.appended.push({ sha256: f.sha256, job, name: f.name });
        out.packed.set(f.sha256, f.deflated);
        add(of, f.deflated);
        out.adds += f.deflated;
      }
      // (what its folder has not, or could not give now, as the file last kept it - never taken for left out on purpose)
      const kept = (was?.files ?? []).filter((f) => !given.has(f.name));
      if (here && kept.length) out.short.add(job);
      // (one that file left out, and no folder had then, still to be had perhaps: from a copy kept beside it, say)
      const were = (was?.left ?? []).flatMap((l): KeptJobEntry[] => (l.gone && l.sha256 && l.role ? [{ name: l.name, sha256: l.sha256, size: l.size, role: l.role }] : []));
      const back = were.filter((f) => !given.has(f.name));
      for (const l of was?.left ?? []) whyOut.set(`${job} ${l.name}`, l.why);
      for (const f of [...kept, ...back]) {
        if (!raw && f.role === "raw") {
          left.push({ name: f.name, size: f.size, why: "raw" });
          continue;
        }
        files.push(f);
        only(f);
        (back.includes(f) ? again : keptOnes).add(f.sha256);
        if (wanted.has(f.sha256)) continue;
        wanted.add(f.sha256);
        lacking.push({ sha256: f.sha256, job, name: f.name, size: f.size, step: of });
      }
      for (const f of [...(was?.files ?? []), ...were]) {
        const by = given.get(f.name);
        if (by && by !== f.sha256 && (raw || f.role !== "raw")) olders.push({ job, by, f, turn: { of: last.has(f.sha256) ? "last" : "once", raw: f.role === "raw" } });
      }
      // (one there that no file kept, itself or - a folder not looked through - anything in it: not had, and said. With no raw
      //  outputs kept, a folder the last save left files of out by that choice was looked through then)
      const had = here?.unread.length ? [...kept, ...(raw ? [] : (was?.left ?? []).filter((l) => l.why === "raw" && !given.has(l.name)))] : [];
      const known = new Set([...had.map((f) => f.name), ...foldersOf(had)]);
      const sizes = new Map(here?.unread.map((u) => [u.name, u.size]));
      for (const f of files) if (sizes.has(f.name) && sizes.get(f.name) !== null && sizes.get(f.name) !== f.size) earlier.push(f.sha256);
      for (const u of here?.unread ?? []) {
        if (known.has(u.name)) continue;
        // (a folder never: what is in it is not known, an output read back of the job perhaps)
        const byChoice = !raw && !u.folder && u.role === "raw";
        left.push({ name: u.name, size: u.size ?? 0, why: byChoice ? "raw" : "not had" });
        if (!byChoice) unread++;
      }
      // (more in its work folder than Meno looks at: what the job was given and what was read back of it looked for by their
      //  names, so that the rest are raw outputs, left out by choice where none are kept)
      if (here?.more) {
        out.more ||= raw;
        left.push({ name: "work", size: 0, why: raw ? "not had" : "raw" });
      }
      // (what that file had left out, still left out - and said; but a folder looked through whole now, its files all here)
      const said = new Set([...given.keys(), ...left.map((l) => l.name), ...back.map((f) => f.name)]);
      const folders = foldersOf(here ? [...here.files, ...here.unread] : []);
      const still = (was?.left ?? []).filter((l) => !said.has(l.name) && !(here && lookedThrough(l.name, here, folders)));
      // (one there was no room for, in its folder then and no longer, is not to be had)
      left.push(...still.map((l) => (here && l.why === "no room" && !l.gone ? { ...l, why: "not had" as const } : l)));
      out.records.set(job, { job, files, ...(left.length ? { left } : {}) });
    }
  }
  // (one a folder gives is taken from there)
  for (const [sha, turn] of gives) out.turn.set(sha, turn);
  const asked = lacking.filter((a) => !seen.has(a.sha256));
  const before = olders.filter((o) => !seen.has(o.f.sha256) && !wanted.has(o.f.sha256));
  const all = [...asked, ...before.map(({ job, f }) => ({ sha256: f.sha256, job, name: f.name, size: f.size }))].map(({ sha256, job, name, size }) => ({ sha256, job, name, size }));
  const found = await where(all);
  // (each found nowhere that the page holds no more, a copy of its file there: made, perhaps, as they were looked for - looked
  //  for once more; and so any let go of as those were)
  const twice = new Set<number>();
  for (;;) {
    const late = all.flatMap((a, k) => (!found[k] && !twice.has(k) && copyOf(a.sha256) && !bytesOf(a.sha256) ? [k] : []));
    if (!late.length) break;
    const again = await where(late.map((k) => all[k]));
    for (const [n, k] of late.entries()) {
      twice.add(k);
      found[k] = again[n] ?? null;
    }
  }
  const notHad = new Set<string>();
  const stillOut = new Set<string>();
  for (const [k, a] of asked.entries()) {
    const at = found[k];
    let staged: string | undefined;
    if (!at) {
      // (found nowhere: to be sent from what the page holds of it - this one alone, read as it is sent, once the save is
      //  to be written: whether it holds it known now, its bytes let go)
      if (!bytesOf(a.sha256)) {
        (again.has(a.sha256) && !keptOnes.has(a.sha256) ? stillOut : notHad).add(a.sha256);
        continue;
      }
      out.staged ??= crypto.randomUUID();
      out.pending.push({ sha256: a.sha256, name: a.name, read: () => bytesOf(a.sha256) });
      staged = out.staged;
    }
    out.listed.push({ sha256: a.sha256, name: a.name, media: JOB_FILE_MEDIA, size: a.size });
    out.appended.push({ sha256: a.sha256, job: a.job, name: a.name, ...(at?.from ? { from: at.from } : {}), ...(at?.via ? { via: at.via } : {}), ...(staged ? { staged } : {}) });
    // (deflated again as it is written: about what the file it comes from kept it at - not its size, unpacked)
    const packed = packedOf(a.sha256) ?? a.size;
    out.packed.set(a.sha256, packed);
    add(a.step, packed);
    out.adds += packed;
  }
  for (const o of olders) {
    const { f, job } = o;
    const k = before.indexOf(o);
    const at = found[asked.length + k];
    // (one there now under another name, or kept for another job, is in the file already; one to be had from nowhere is no help)
    if (k >= 0 && !at && !bytesOf(f.sha256)) continue;
    const appended = { sha256: f.sha256, job, name: f.name, ...(at?.from ? { from: at.from } : {}), ...(at?.via ? { via: at.via } : {}) };
    out.older.push({ ...o, appended, packed: packedOf(f.sha256) ?? f.size, ...(k >= 0 && !at ? { piece: { sha256: f.sha256, name: f.name, read: () => bytesOf(f.sha256) } } : {}) });
  }
  // (one found nowhere and held nowhere: not had, in every job's record that has it)
  out.notHad = notHad.size + unread;
  out.earlierOf = earlier.filter((sha) => !notHad.has(sha));
  out.earlier = out.earlierOf.length;
  out.lost = [...notHad];
  leftOutOf(out.records, notHad, (f) => goneFor(f, "not had"));
  // (and one left out before, found nowhere still: left out as it was, and why, said then)
  leftOutOf(out.records, stillOut, (f, job) => goneFor(f, whyOut.get(`${job} ${f.name}`) ?? "not had"));
  for (const step of steps) {
    const n = stepAdds.get(step.id);
    if (n) out.steps.push({ step: step.id, ...n });
    out.bytes += n?.bytes ?? 0;
  }
  out.steps.sort((a, b) => b.bytes - a.bytes);
  return out;
}

/** `steps` as a file writes them: each run's jobs with what is kept of them (`records`), and nothing else said of what was kept. */
export function withKeptJobs(steps: readonly WorkflowStep[], records: ReadonlyMap<string, KeptJob>): WorkflowStep[] {
  const ran = <R extends StepRan>(r: R): R => {
    const { kept: _, ...rest } = r;
    const kept = (r.jobs ?? []).flatMap((j) => records.get(j) ?? []);
    return (kept.length ? { ...rest, kept } : rest) as R;
  };
  return steps.map((s) => ({ ...s, ...(s.ran ? { ran: ran(s.ran) } : {}), ...(s.runs ? { runs: s.runs.map(ran) } : {}) }));
}

/** The job files a save could have from nowhere (`JobsKept`'s `notHad`), counted, as Save names them: none where it had them all. */
export const jobFilesNamed = (n: number): string | null => (n === 0 ? null : n === 1 ? "1 file of a step's job" : `${n.toLocaleString("en")} files of steps' jobs`);

/** What Save says of the job files a save could have from nowhere, alone (utils/workspace `notKeptUnsaved` says them with the rest): none where it had them all. */
export const jobFilesNotHadUnsaved = (n: number): Unsaved | null =>
  n === 0 ? null : { not: n === 1 ? "1 file of a step's job is not in the file: it could not be read" : `${jobFilesNamed(n)} are not in the file: they could not be read` };

/** What Save says of the job files it kept as they were last kept, those in their folders others that could not be read (`JobsKept`'s `earlier`): none where there is none. */
export const jobFilesEarlierUnsaved = (n: number): Unsaved | null =>
  n === 0 ? null : { not: `${jobFilesNamed(n)}, changed since, could not be read: the workspace keeps the earlier ${n === 1 ? "one" : "ones"}` };

/** What Save says of the jobs it keeps nothing of (`JobsKept`'s `notFound`), by the steps that have them, the first three named: none where there is none. */
export function jobsNotFoundUnsaved(jobs: JobsKept["notFound"]): Unsaved | null {
  if (!jobs.length) return null;
  const names = [...new Set(jobs.flatMap((j) => j.steps))];
  const last = names.length > 3 ? `${names.splice(3).length} more` : names.pop()!;
  const listed = names.length ? `${names.join(", ")} and ${last}` : last;
  const one = jobs.length === 1;
  return { not: `the files of ${one ? "1 job" : `${jobs.length.toLocaleString("en")} jobs`} of ${listed} are not in the file: ${one ? "its folder was" : "their folders were"} not found or could not be read` };
}

/** The size a save past which says the workspace is large, by default (docs/WORKFLOWS-FOUNDATION.md, answer Q), in MB. */
export const LARGE_WORKSPACE_MB = 500;

/**
 * Whether a save of `bytes` is one to say is large, past `threshold`: over
 * it, where the file it replaces - `before`, none where there is none - was
 * not; or grown by half of it, or more, since.
 */
export const takesPast = (bytes: number, before: number | null, threshold: number): boolean =>
  bytes > threshold && (before == null || before <= threshold || bytes - before >= threshold / 2);

/** What Show files says of the files it did not write back out: those there already that are not them, left as they are (`differs`); those it has not (`notHad`). None where it wrote them all. */
export function showFilesSaid(differs: readonly string[], notHad: readonly string[]): string | null {
  const list = (names: readonly string[]) => (names.length <= 3 ? names.join(", ") : `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`);
  const said = [
    ...(differs.length ? [`${list(differs)} ${differs.length === 1 ? "was" : "were"} there already, changed since, and left as ${differs.length === 1 ? "it is" : "they are"}.`] : []),
    ...(notHad.length ? [`${list(notHad)} ${notHad.length === 1 ? "is" : "are"} not in the workspace's file.`] : []),
  ];
  return said.length ? said.join(" ") : null;
}

/**
 * What a save asks before it is written (LargeWorkspaceAsk): how large the
 * file comes to, past what, and its largest steps - by name, numbered where
 * several are of a kind, those that share a job together (`ids`) - with
 * what their jobs add. Or, where a workspace's
 * file has no room for all its jobs' files (`noRoom`), what it would come to
 * with them all (`bytes`, `files`), and the steps that keep raw outputs
 * still, those that add most first.
 */
export type SizeAsk = { bytes: number; threshold: number; steps: { ids: number[]; name: string; bytes: number; files: number }[]; files?: number; noRoom?: NoRoom };
/** How it is answered: all saved - or what there is room for - no raw outputs of the steps named, or nothing saved. */
export type SizeAnswer = "all" | "no raw" | "cancel";

/** How many of the largest the size warning names: steps, or those that share a job, together. */
const STEPS_NAMED = 3;

/** A step's name among `steps`: numbered where several are of its kind. */
function nameAmong(steps: readonly WorkflowStep[], s: WorkflowStep): string {
  const name = kindInfo(s.kind).name;
  const same = steps.filter((x) => x.kind === s.kind);
  return same.length > 1 ? `${name} ${same.indexOf(s) + 1}` : name;
}

/**
 * The step `id` with every other that keeps raw outputs of a job it has, and
 * of one they have, in the workflow's order: a job's raw outputs are kept
 * while any of its steps keeps them (`jobsToKeep`), so that they are left
 * out only of all of them at once. Alone, where it keeps none.
 */
function sharingRaw(steps: readonly WorkflowStep[], id: number): WorkflowStep[] {
  const keeping = steps.filter((s) => s.keepRaw !== false).map((s) => ({ s, jobs: jobsNamedBy(s) }));
  const first = keeping.find((k) => k.s.id === id);
  if (!first) return steps.filter((s) => s.id === id);
  const found = new Set([first]);
  for (const f of found) for (const k of keeping) if (k.jobs.some((j) => f.jobs.includes(j))) found.add(k);
  return keeping.filter((k) => found.has(k)).map((k) => k.s);
}

/** The largest of `adding` by `by`, named among `steps`: those that share a job together, what they add as one. */
function stepsNamed(steps: readonly WorkflowStep[], adding: JobsKept["steps"], by: "bytes" | "files"): SizeAsk["steps"] {
  const named = new Map<number, SizeAsk["steps"][number]>();
  for (const a of adding) {
    const of = sharingRaw(steps, a.step);
    const was = named.get(of[0].id) ?? { ids: of.map((s) => s.id), name: of.map((s) => nameAmong(steps, s)).join(", "), bytes: 0, files: 0 };
    named.set(of[0].id, { ...was, bytes: was.bytes + a.bytes, files: was.files + a.files });
  }
  return [...named.values()].sort((a, b) => b[by] - a[by]).slice(0, STEPS_NAMED);
}

/**
 * The size warning a save of `steps` asks, where it takes the workspace past
 * `thresholdMB` (`takesPast`): the file as the page wrote it (`written`
 * bytes) with the job files added from the disk (`jobs`), against the file
 * it replaces (`before`, its size; none where there is none). None where it
 * does not, or there are no job files to leave out.
 */
export function sizeAsk(steps: readonly WorkflowStep[], jobs: Pick<JobsKept, "steps" | "adds">, written: number, before: number | null, thresholdMB: number): SizeAsk | null {
  const bytes = written + jobs.adds;
  const threshold = thresholdMB * 2 ** 20;
  if (!jobs.steps.length || !takesPast(bytes, before, threshold)) return null;
  return { bytes, threshold, steps: stepsNamed(steps, jobs.steps, "bytes") };
}

/**
 * What a save of `steps` asks where its file has no room for all their
 * jobs' files (`jobs.noRoom`), `whole` what it would come to with them all:
 * the first time any finds none, and the first time one is left out that
 * no job's folder has and the file saved over has - each time where that is
 * another file than the one last saved to - unless as many were agreed to
 * for this save already (`agreed`; none, where it was not asked). Else none:
 * those left out are said (`jobFilesNoRoomUnsaved`), and the file saved over
 * is kept beside the new, never over a copy kept before.
 */
export function roomAsk(
  steps: readonly WorkflowStep[],
  jobs: Pick<JobsKept, "steps" | "noRoom" | "wasShort" | "wasGone">,
  whole: { files: number; bytes: number },
  thresholdMB: number,
  agreed: number | null = null,
): SizeAsk | null {
  const { noRoom } = jobs;
  if (!noRoom?.files || (agreed == null ? jobs.wasShort && (!noRoom.going || jobs.wasGone) : jobs.wasGone || noRoom.going <= agreed)) return null;
  const raw = jobs.steps.filter((a) => steps.find((s) => s.id === a.step)?.keepRaw !== false);
  return { ...whole, threshold: thresholdMB * 2 ** 20, steps: stepsNamed(steps, raw, noRoom.most), noRoom };
}

/** What a workspace's file holds at most, as Meno says it: files, or bytes. */
export const mostSaid = (most: NoRoom["most"]) => (most === "files" ? `a workspace file keeps at most ${MOST_FILES.toLocaleString("en")} files` : `a workspace file Meno can open again holds at most ${megabytes(MOST_WORKSPACE_FILE)}`);

/** Where the job files there is no room for are: in their jobs' folders, or in none any more. */
export function noRoomWhere({ files: n, only, more }: NoRoom): string {
  const one = n === 1 && !more;
  if (!only) return one ? "It is in its job's folder." : "They are in their jobs' folders.";
  if (only === n && !more) return one ? "It is no longer to be had from its job's folder." : "They are no longer to be had from their jobs' folders.";
  return `${only.toLocaleString("en")} of them ${only === 1 ? "is" : "are"} no longer to be had from a job's folder; the rest are in theirs.`;
}

/**
 * What Save says of the job files there was no room for in the file: how
 * many, why, where they are, of which it keeps the one before, what makes
 * room while any step keeps raw outputs (`raw`) - and, where the file saved
 * over was kept beside the new one, as what (`kept`, its name). None where
 * all found room.
 */
export function jobFilesNoRoomUnsaved(noRoom: NoRoom | null, raw: boolean, kept?: string | null): Unsaved | null {
  if (!noRoom) return null;
  const { files: n, more, earlier } = noRoom;
  if (!n) return { not: "not every file of a step's job is in the file: its folder holds more than Meno looks through" };
  const one = n === 1 && !more;
  const changed = one
    ? "It changed since it was last saved: the file keeps the earlier one."
    : `${earlier.toLocaleString("en")} of them changed since ${earlier === 1 ? "it was" : "they were"} last saved: the file keeps the earlier ${earlier === 1 ? "one" : "ones"}.`;
  return {
    not: `${more ? "more than " : ""}${jobFilesNamed(n)} ${one ? "is" : "are"} not in the file: ${mostSaid(noRoom.most)}`,
    then: [noRoomWhere(noRoom), ...(earlier > 0 ? [changed] : []), ...(raw ? ["Don't keep raw outputs on a step makes room."] : [])],
    ...(kept ? { kept: keptAsSaid(kept) } : {}),
  };
}

/** A size in bytes as Meno says it of a workspace: whole megabytes, or gigabytes to a tenth from one up. */
export const megabytes = (n: number) => (n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)} GB` : `${Math.max(1, Math.round(n / 2 ** 20))} MB`);
