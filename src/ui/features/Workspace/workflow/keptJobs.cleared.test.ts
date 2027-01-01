import { describe, expect, it } from "vitest";
import type { ClearedSaved, JobFolderFiles, KeptJobFile } from "../../../../lib/jobs";
import type { WorkflowStep } from "../store/types";
import { clearableJobs, clearSavedJobs, heldJobFile, heldJobPacked, heldJobSource, holdJobFilesOf, jobFilesNotHadUnsaved, jobsToKeep, dropNotedSources, noteJobFilesSaved, recordOf, sizeAsk, type JobsKept } from "./keptJobs";
import { JOB_FILE_MEDIA, menoFileBytes, readMenoFile } from "../../../../lib/doc/menoFile";
import { sha256Hex } from "../../../../lib/binary/sha256";
import { savedSaid } from "../utils/savedSaid";

// (what a save says of this one thing alone)
const jobFilesNotHadSaid = (...a: Parameters<typeof jobFilesNotHadUnsaved>) => savedSaid([jobFilesNotHadUnsaved(...a)]);

// A job's folder moved to the Trash once a workspace's file holds all of it, read back (docs/WORKFLOWS.md, *A job's
// folder*) - and the next save keeping its files all the same, from the file just written. The backend that reads the
// file back and moves the folders (src-tauri keptjobs.rs `job_clear_saved`, tested there) stood in for.
const J1 = "0b6f5c1e-0000-4000-8000-000000000011";
const J2 = "0b6f5c1e-0000-4000-8000-000000000012";
const J3 = "0b6f5c1e-0000-4000-8000-000000000013";
const sha = (c: string) => c.repeat(64);
const folder = (tag: "a" | "b"): KeptJobFile[] => [
  { name: "work/job.inp", size: 100, sha256: sha(tag === "a" ? "1" : "2"), deflated: 60, role: "input" },
  { name: "work/job.out", size: 1000, sha256: sha(tag === "a" ? "3" : "4"), deflated: 200, role: "read" },
  { name: "work/job.tmp", size: 5000, sha256: sha(tag === "a" ? "5" : "6"), deflated: 4000, role: "raw" },
  { name: "log.txt", size: 10, sha256: sha(tag === "a" ? "7" : "8"), deflated: 8, role: "log" },
];
/** A job's folder on this computer, giving `files`, every one read. */
const here = (files: KeptJobFile[]): JobFolderFiles => ({ files, unread: [] });
const step = (id: number, jobs: string[], more: Partial<WorkflowStep> = {}): WorkflowStep => ({ id, kind: "optimise", x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs }, ...more });
const SAVED = "/work/page.meno";
/** Meno's backend asked where each job file is, as `place` says of each by its SHA-256. */
const where = (place: (sha256: string) => Promise<string | null>) => async (asked: readonly { sha256: string }[]) =>
  Promise.all(asked.map(async (a) => ((p) => (p ? { from: p } : null))(await place(a.sha256))));
const AS_SAVED = { size: 12345, mtime: 1700000000 };

/** The backend, as asked: every job asked for gone - or those `left`, each why - and what it was asked. */
function backend(left: Record<string, { why: string; quiet?: boolean }> = {}, at: ClearedSaved["at"] = AS_SAVED) {
  const asked: { path: string; jobs: { job: string; files: { name: string; sha256: string; size: number }[] }[] }[] = [];
  const clear = async (path: string, jobs: (typeof asked)[number]["jobs"]): Promise<ClearedSaved> => {
    asked.push({ path, jobs });
    return { gone: jobs.map((j) => j.job).filter((j) => !left[j]), left: Object.entries(left).map(([job, l]) => ({ job, why: l.why, quiet: l.quiet ?? false })), at };
  };
  return { asked, clear };
}

describe("a job's folder, once the workspace's file holds all of it", () => {
  it("may go only where every file of it was added from it - not where its raw outputs were left out", async () => {
    const kept = await jobsToKeep([step(1, [J1]), step(2, [J2], { keepRaw: false })], async (j) => here(folder(j === J1 ? "a" : "b")));
    expect(clearableJobs(kept)).toEqual([J1]);
  });

  it("may not go where any one of its files - not only all - is kept again from another file, the save not holding it from its folder", async () => {
    const kept = await jobsToKeep([step(1, [J1])], async () => here(folder("a")));
    expect(clearableJobs(kept)).toEqual([J1]);
    // (one file of four from the file it was opened from: not cleared)
    const one: JobsKept = { ...kept, appended: kept.appended.map((a, k) => (k === 0 ? { ...a, from: "/elsewhere/opened.meno" } : a)) };
    expect(clearableJobs(one)).toEqual([]);
    // (one of them sent by the page, found nowhere else: not cleared)
    expect(clearableJobs({ ...kept, appended: kept.appended.map((a, k) => (k === 0 ? { ...a, staged: "0b6f5c1e-0000-4000-8000-0000000000ff" } : a)) })).toEqual([]);
    // (one file of four not appended at all: not cleared)
    expect(clearableJobs({ ...kept, appended: kept.appended.slice(1) })).toEqual([]);
  });

  it("may not go where its record holds no file at all", async () => {
    const kept = await jobsToKeep([step(1, [J1])], async () => here(folder("a")));
    const empty: JobsKept = { ...kept, records: new Map([[J1, { job: J1, files: [] }]]) };
    expect(clearableJobs(empty)).toEqual([]);
  });

  it("is asked of the backend with every file of its record - name, SHA-256, size - and the path saved to", async () => {
    const kept = await jobsToKeep([step(1, [J1])], async () => here(folder("a")));
    const b = backend();
    await clearSavedJobs(SAVED, kept, b.clear);
    expect(b.asked).toEqual([{ path: SAVED, jobs: [{ job: J1, files: folder("a").map(({ name, sha256, size }) => ({ name, sha256, size })) }] }]);
  });

  it("goes, and the next save keeps its files all the same, from the file just written as it was read back", async () => {
    const steps = [step(1, [J1])];
    const kept = await jobsToKeep(steps, async () => here(folder("a")));
    expect(await clearSavedJobs(SAVED, kept, backend().clear)).toEqual({ gone: [J1], said: null });
    // (its record held for the session, as a file opened keeps one)
    expect(recordOf(steps[0], J1)).toEqual(kept.records.get(J1));
    // (saved again, its folder gone: every file read by Meno from the file just written, where that is as it was)
    const again = await jobsToKeep(steps, async () => null, () => null, where((s) => heldJobSource(s, async () => AS_SAVED)));
    expect(again.records.get(J1)).toEqual(kept.records.get(J1));
    expect(again.appended.map((a) => [a.name, a.from])).toEqual(folder("a").map((f) => [f.name, SAVED]));
    // (that file changed since - moved, or written by another - not read from it: said not to be had, never taken from a file it no longer is)
    const changed = await jobsToKeep(steps, async () => null, () => null, where((s) => heldJobSource(s, async () => ({ ...AS_SAVED, size: 1 }))));
    expect(changed.records.get(J1)?.left?.map((l) => [l.name, l.why])).toEqual(folder("a").map((f) => [f.name, "not had"]));
    // (and, gone, never asked to go again: its files now kept from the file, not its folder)
    expect(clearableJobs(again)).toEqual([]);
  });

  it("stays, nothing noted of it, where the backend leaves it - the file not holding it whole as read back, or it not finished", async () => {
    const steps = [step(1, [J2]), step(2, [J3])];
    const kept = await jobsToKeep(steps, async (j) => here(j === J2 ? folder("b") : folder("a").map((f) => ({ ...f, sha256: f.sha256.replace(/./g, "9") }))));
    const b = backend({ [J2]: { why: "the file saved does not hold its work/job.out" }, [J3]: { why: "it has not finished", quiet: true } });
    expect(await clearSavedJobs(SAVED, kept, b.clear)).toEqual({ gone: [], said: "A job's folder was kept, though the workspace was saved: the file saved does not hold its work/job.out." });
    // (never noted as gone: its folder read from as before, its files never looked for in the file)
    expect(recordOf(steps[0], J2)).toBeUndefined();
    expect(await heldJobSource(sha("2"), async () => AS_SAVED)).toBeNull();
  });

  it("stays, nothing noted, where the backend fails or cannot read the file back - said once, however many jobs", async () => {
    const steps = [step(1, [J1]), step(2, [J2])];
    const kept = await jobsToKeep(steps, async (j) => here(folder(j === J1 ? "a" : "b")));
    const failed = await clearSavedJobs(SAVED, kept, async () => Promise.reject(new Error("the file saved could not be read back")));
    expect(failed).toEqual({ gone: [], said: "2 jobs' folders were kept, though the workspace was saved: Error: the file saved could not be read back." });
    // (the backend saying a job went, but not what the file was as it read it back: none noted)
    const unsure = await clearSavedJobs(SAVED, kept, backend({}, null).clear);
    expect(unsure.gone).toEqual([]);
    // (one it was never asked about, said gone: not noted)
    const stray = await clearSavedJobs(SAVED, { ...kept, records: new Map([[J1, kept.records.get(J1)!]]) }, async () => ({ gone: [J1, J2], left: [], at: AS_SAVED }));
    expect(stray.gone).toEqual([J1]);
  });

  it("comes to the same in the next save, its folder gone: its files counted as the file just written keeps them, deflated - never at their size, unpacked", async () => {
    // (a page's job, its folder on this computer: saved, the file holding it whole, the folder gone)
    const J = "0b6f5c1e-0000-4000-8000-000000000021";
    const files: KeptJobFile[] = folder("a").map((f, k) => ({ ...f, sha256: sha("cdef"[k]) }));
    const steps = [step(1, [J])];
    const first = await jobsToKeep(steps, async () => here(files));
    expect(first.bytes).toBe(60 + 200 + 4000 + 8);
    expect((await clearSavedJobs(SAVED, first, backend().clear)).gone).toEqual([J]);
    // (edited, and saved again: the same files, now from the file saved - about what the first save counted them at)
    const second = await jobsToKeep(steps, async () => null, () => null, where(async () => SAVED));
    expect(second.appended.map((a) => a.from)).toEqual(files.map(() => SAVED));
    expect([second.bytes, second.adds]).toEqual([first.bytes, first.adds]);
    for (const f of files) expect(heldJobPacked(f.sha256)).toBe(f.deflated);
    // (so the size warning, past a threshold the first save crossed, is not asked of it again)
    expect(sizeAsk(steps, second, 100, 100 + first.adds, 0.001)).toBeNull();
  });

  it("counts a job's file kept from a file opened at what that file kept it at, packed", async () => {
    const data = new TextEncoder().encode("a job's output, the same line again and again\n".repeat(400));
    const hash = sha256Hex(data);
    const bytes = menoFileBytes("{}", [{ sha256: hash, name: "work/job.out", media: JOB_FILE_MEDIA, data }]);
    const file = readMenoFile(bytes);
    holdJobFilesOf(file, { path: "/w/opened.meno", size: bytes.length, mtime: 1 });
    const packed = file.packed(hash)!;
    expect(packed).toBeLessThan(data.length / 10);
    expect(heldJobPacked(hash)).toBe(packed);
    const opened = step(1, ["0b6f5c1e-0000-4000-8000-000000000022"]);
    opened.ran!.kept = [{ job: "0b6f5c1e-0000-4000-8000-000000000022", files: [{ name: "work/job.out", sha256: hash, size: data.length, role: "read" }] }];
    // (read again from that file by Meno, or carried by the page where it has changed: either way at its packed size)
    const there = await jobsToKeep([opened], async () => null, () => data, where(async () => "/w/opened.meno"));
    expect([there.adds, there.bytes]).toEqual([packed, packed]);
    const carried = await jobsToKeep([opened], async () => null, () => data, where(async () => null));
    expect(carried.bytes).toBe(packed);
  });

  it("notes every job file a save holds as kept in the file it just wrote, as that file is - and the next save copies each from there, while it is so", async () => {
    const data = new TextEncoder().encode("another job's output, made up\n".repeat(300));
    const hash = sha256Hex(data);
    const bytes = menoFileBytes("{}", [{ sha256: hash, name: "work/job.out", media: JOB_FILE_MEDIA, data }]);
    holdJobFilesOf(readMenoFile(bytes), { path: "/w/elsewhere.meno", size: bytes.length, mtime: 1 });
    const job = "0b6f5c1e-0000-4000-8000-000000000033";
    const opened = step(1, [job]);
    opened.ran!.kept = [{ job, files: [{ name: "work/job.out", sha256: hash, size: data.length, role: "read" }] }];
    const disk = new Map([["/w/elsewhere.meno", { size: bytes.length, mtime: 1 }]]);
    const now = async (p: string) => disk.get(p) ?? null;
    // (saved over the file it was opened from: that file is no longer as it was opened)
    const first = await jobsToKeep([opened], async () => null, undefined, where((h) => heldJobSource(h, now)));
    expect(first.appended.map((a) => a.from)).toEqual(["/w/elsewhere.meno"]);
    disk.set("/w/elsewhere.meno", { size: 999, mtime: 2 });
    // (nothing noted where the file just written cannot be looked at)
    await noteJobFilesSaved("/w/elsewhere.meno", first, async () => null);
    expect(await heldJobSource(hash, now)).toBeNull();
    await noteJobFilesSaved("/w/elsewhere.meno", first, now);
    const second = await jobsToKeep([opened], async () => null, () => { throw new Error("read into the page"); }, where((h) => heldJobSource(h, now)));
    expect(second.appended.map((a) => a.from)).toEqual(["/w/elsewhere.meno"]);
    expect(second.staged).toBeNull();
    expect(heldJobPacked(hash)).toBe(first.packed.get(hash));
    // (changed again by something else: no longer taken from there)
    disk.set("/w/elsewhere.meno", { size: 5, mtime: 3 });
    expect(await heldJobSource(hash, now)).toBeNull();
  });

  // (the texts as Meno's backend builds them, word for word - pinned there too: src-tauri/src/keptjobs.rs, the test
  //  `carries_a_kept_file_from_the_workspace_file_it_was_opened_from_streamed_and_checked`)
  it.each([
    ["work/run.out could not be kept: noted.meno no longer holds a file it kept"],
    ["work/run.out could not be kept: noted.meno no longer holds a file it kept as it was"],
    ["work/run.out could not be kept: noted.meno could not be read: invalid Zip archive: Could not find EOCD"],
  ])("takes a file its job files were noted in as no longer where they are, where the backend says %s", async (said) => {
    const data = new TextEncoder().encode(`a made-up output for ${said}\n`.repeat(50));
    const hash = sha256Hex(data);
    const path = "/w/noted.meno";
    const at = { size: 10, mtime: 1 };
    holdJobFilesOf(readMenoFile(menoFileBytes("{}", [{ sha256: hash, name: "work/run.out", media: JOB_FILE_MEDIA, data }])), { path, ...at });
    const now = async () => at;
    expect(await heldJobSource(hash, now)).toBe(path);
    const appended = [{ sha256: hash, job: "0b6f5c1e-0000-4000-8000-000000000044", name: "work/run.out", from: path }];
    // (another failure - the disk full - leaves the note as it is)
    expect(dropNotedSources("No space left on device (os error 28)", appended)).toBe(false);
    expect(await heldJobSource(hash, now)).toBe(path);
    expect(dropNotedSources(said, appended)).toBe(true);
    expect(await heldJobSource(hash, now)).toBeNull();
  });
});

// The job files a save could not have, as a save from the disk alone and a save through the page count them: by the
// one rule, whichever way it goes (docs/FILE-IO.md, *A step's jobs*). Where each is - the file saved to, a job's
// folder, what the page holds of the file opened - stood in for, as the backend would answer.
describe("a step's job files no save can have, counted the same whichever way the save goes", () => {
  const J4 = "0b6f5c1e-0000-4000-8000-000000000061";
  const J5 = "0b6f5c1e-0000-4000-8000-000000000062";
  const J6 = "0b6f5c1e-0000-4000-8000-000000000063";
  const J7 = "0b6f5c1e-0000-4000-8000-000000000064";
  const PAGE = "/work/opened.meno";
  // (J4: run here, its folder moved to the Trash once the file saved to held it)
  const ranHere: KeptJobFile[] = [
    { name: "work/a.out", size: 300, sha256: sha("9"), deflated: 100, role: "read" },
    { name: "log.txt", size: 20, sha256: sha("a"), deflated: 10, role: "log" },
  ];
  // (J5: kept by the file the workspace was opened from, which the page holds as opened)
  const opened = new TextEncoder().encode("a made-up output kept by the file opened\n".repeat(40));
  const openedSha = sha256Hex(opened);
  // (J6: its record names a file the file opened never held; J7: the same, but a raw output its step does not keep)
  const neverHeld = { name: "work/c.out", size: 400, sha256: sha("b"), role: "read" as const };
  const rawNeverHeld = { name: "work/d.tmp", size: 900, sha256: sha("c"), role: "raw" as const };
  const ran = (jobs: string[], kept: { job: string; files: { name: string; size: number; sha256: string; role: "read" | "raw" | "log" | "input" }[] }[]) => ({ at: 1, ok: true, said: "done", input: "in", jobs, kept });

  it("counts a file only where it is in no place Meno looks and the page holds nothing of it - and never one its step does not keep", async () => {
    // (the first save: J4's files from its folder - then the folder gone, its record held)
    const first = await jobsToKeep([step(4, [J4])], async () => here(ranHere));
    expect(await clearSavedJobs(SAVED, first, backend().clear)).toEqual({ gone: [J4], said: null });
    holdJobFilesOf(readMenoFile(menoFileBytes("{}", [{ sha256: openedSha, name: "work/b.out", media: JOB_FILE_MEDIA, data: opened }])), { path: PAGE, size: 1, mtime: 1 });
    const steps = [
      step(4, [J4]),
      step(5, [J5], { ran: ran([J5], [{ job: J5, files: [{ name: "work/b.out", size: opened.length, sha256: openedSha, role: "read" }] }]) }),
      step(6, [J6], { ran: ran([J6], [{ job: J6, files: [neverHeld] }]) }),
      step(7, [J7], { keepRaw: false, ran: ran([J7], [{ job: J7, files: [rawNeverHeld] }]) }),
    ];
    const inSaved = new Set([...ranHere.map((f) => f.sha256), openedSha]);
    // (from the disk alone: the file saved to holds J4's and J5's files as it was written)
    const light = await jobsToKeep(steps, async () => null, heldJobFile, where(async (h) => (inSaved.has(h) ? SAVED : null)));
    expect(light.pending).toEqual([]);
    // (through the page: that file written over from outside by a copy holding none of them - J5's sent from what the page holds)
    const page = await jobsToKeep(steps, async () => null, heldJobFile, where(async () => null));
    expect(page.pending.map((p) => p.name)).toEqual(["work/b.out"]);
    // (J6's, which no file ever held, on both; J4's - whose one copy was the file written over - only once that copy is gone; J5's and J7's on neither)
    expect(light.lost).toEqual([neverHeld.sha256]);
    expect(page.lost.sort()).toEqual([...ranHere.map((f) => f.sha256), neverHeld.sha256].sort());
    expect([light.notHad, page.notHad]).toEqual([1, 3]);
    expect(page.records.get(J4)?.left).toEqual(ranHere.map((f) => ({ name: f.name, size: f.size, why: "not had", gone: true, sha256: f.sha256, role: f.role })));
    expect(page.records.get(J7)?.left).toEqual([{ name: rawNeverHeld.name, size: rawNeverHeld.size, why: "raw" }]);
    // (the same words, by the same count)
    expect(jobFilesNotHadSaid(light.notHad)).toBe("Saved, but 1 file of a step's job is not in the file: it could not be read.");
    expect(jobFilesNotHadSaid(page.notHad)).toBe("Saved, but 3 files of steps' jobs are not in the file: they could not be read.");
  });

  it("says the same for the same workspace whether its files come from the disk or through the page", async () => {
    const steps = [step(5, [J5], { ran: ran([J5], [{ job: J5, files: [{ name: "work/b.out", size: opened.length, sha256: openedSha, role: "read" }] }]) }), step(6, [J6], { ran: ran([J6], [{ job: J6, files: [neverHeld] }]) })];
    holdJobFilesOf(readMenoFile(menoFileBytes("{}", [{ sha256: openedSha, name: "work/b.out", media: JOB_FILE_MEDIA, data: opened }])), { path: PAGE, size: 1, mtime: 1 });
    const light = await jobsToKeep(steps, async () => null, heldJobFile, where(async (h) => (h === openedSha ? SAVED : null)));
    const page = await jobsToKeep(steps, async () => null, heldJobFile, where(async () => null));
    expect([light.pending.length, page.pending.length]).toEqual([0, 1]);
    expect([light.notHad, light.lost, jobFilesNotHadSaid(light.notHad)]).toEqual([page.notHad, page.lost, jobFilesNotHadSaid(page.notHad)]);
  });
});
