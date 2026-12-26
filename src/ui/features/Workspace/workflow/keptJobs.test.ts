import { describe, expect, it } from "vitest";
import type { JobFolderFiles, KeptJobFile, UnreadJobFile } from "../../../../lib/jobs";
import { JOB_FILE_MEDIA, menoFileBytes, MOST_WORKSPACE_FILE, readMenoFile } from "../../../../lib/doc/menoFile";
import type { KeptJob, WorkflowStep } from "../store/types";
import { readFileSync } from "node:fs";
import { readWorkflow } from "./saved";
import { clearableJobs, heldJobFile, heldJobSource, holdJobFilesOf, jobFilesEarlierUnsaved, jobsNamedBy, jobsNotFoundUnsaved, jobsOfStep, jobsToKeep, sendPieces, showFilesSaid, sizeAsk, takesPast, withKeptJobs, type JobsKept } from "./keptJobs";
import { savedSaid } from "../utils/savedSaid";

// (what a save says of this one thing alone)
const jobFilesEarlierSaid = (...a: Parameters<typeof jobFilesEarlierUnsaved>) => savedSaid([jobFilesEarlierUnsaved(...a)]);
const jobsNotFoundSaid = (...a: Parameters<typeof jobsNotFoundUnsaved>) => savedSaid([jobsNotFoundUnsaved(...a)]);

const J1 = "0b6f5c1e-0000-4000-8000-000000000001";
const J2 = "0b6f5c1e-0000-4000-8000-000000000002";
const J3 = "0b6f5c1e-0000-4000-8000-000000000003";
const J4 = "0b6f5c1e-0000-4000-8000-000000000004";
const sha = (c: string) => c.repeat(64);

/** A job's folder as src-tauri keptjobs.rs lists it: what it was given, what was read back, its log, and a scratch file. */
const folder = (tag: "a" | "b"): KeptJobFile[] => [
  { name: "work/job.inp", size: 100, sha256: sha(tag === "a" ? "1" : "2"), deflated: 60, role: "input" },
  { name: "work/job.out", size: 1000, sha256: sha("e"), deflated: 200, role: "read" },
  { name: "work/job.tmp", size: 5000, sha256: sha(tag), deflated: 4000, role: "raw" },
  { name: "log.txt", size: 10, sha256: sha("f"), deflated: 8, role: "log" },
];
/** A job's folder on this computer, giving `files` - and `unread`, there but not to be read. */
const here = (files: KeptJobFile[], unread: UnreadJobFile[] = []): JobFolderFiles => ({ files, unread });

const step = (id: number, jobs: string[], more: Partial<WorkflowStep> = {}): WorkflowStep => ({
  id,
  kind: "optimise",
  x: 0,
  y: 0,
  ran: { at: 1, ok: true, said: "done", input: "in", jobs },
  ...more,
});

describe("what a save keeps of the steps' jobs", () => {
  it("keeps every file of a job on this computer, each once however many jobs share it, and says about how much each step adds", async () => {
    const steps = [step(1, [J1]), step(2, [J2])];
    const kept = await jobsToKeep(steps, async (j) => here(folder(j === J1 ? "a" : "b")));
    expect(kept.records.get(J1)).toEqual({ job: J1, files: folder("a").map(({ deflated: _, ...f }) => f) });
    // (the output and the log alike in both jobs: listed and added once)
    expect(kept.appended.map((a) => [a.job, a.name])).toEqual([
      [J1, "work/job.inp"],
      [J1, "work/job.out"],
      [J1, "work/job.tmp"],
      [J1, "log.txt"],
      [J2, "work/job.inp"],
      [J2, "work/job.tmp"],
    ]);
    expect(kept.listed.every((f) => f.media === JOB_FILE_MEDIA)).toBe(true);
    expect(kept.steps).toEqual([
      { step: 1, bytes: 60 + 200 + 4000 + 8, files: 4 },
      { step: 2, bytes: 60 + 4000, files: 2 },
    ]);
    expect(kept.bytes).toBe(4268 + 4060);
    expect(kept.adds).toBe(4268 + 4060);
  });

  it("counts a job of two steps at the first of them that keeps its raw outputs: what leaving those out there makes room for", async () => {
    const at = async (...keepRaw: boolean[]) => (await jobsToKeep(keepRaw.map((k, i) => step(i + 1, [J1], k ? {} : { keepRaw: false })), async () => here(folder("a")))).steps;
    const all = { bytes: 60 + 200 + 4000 + 8, files: 4 };
    expect(await at(true, true)).toEqual([{ step: 1, ...all }]);
    expect(await at(true, false)).toEqual([{ step: 1, ...all }]);
    expect(await at(false, true)).toEqual([{ step: 2, ...all }]);
  });

  it("with Don't keep raw outputs, keeps what a job was given, what was read back and its logs, and names each file left out with its size", async () => {
    const kept = await jobsToKeep([step(1, [J1], { keepRaw: false })], async () => here(folder("a")));
    expect(kept.records.get(J1)!.files.map((f) => f.name)).toEqual(["work/job.inp", "work/job.out", "log.txt"]);
    expect(kept.records.get(J1)!.left).toEqual([{ name: "work/job.tmp", size: 5000, why: "raw" }]);
    expect(kept.appended.map((a) => a.name)).not.toContain("work/job.tmp");
  });

  it("keeps the jobs of the runs a step keeps as well as its last, whatever was kept of their results", async () => {
    const s = step(1, [J1], { runs: [{ at: 0, ok: true, said: "done", input: "in", kind: "optimise", jobs: [J2] }] });
    expect(jobsOfStep(s)).toEqual([J1, J2]);
    // (and every other place a step names one: its run under way, one held for Adopt, and those said of there)
    const run = (...ids: string[]) => ({ at: 1, input: "in", options: {}, jobs: ids.map((id) => ({ id, entries: [0], reads: [] })) });
    expect(jobsNamedBy(s)).toEqual([J1, J2]);
    expect(jobsNamedBy({ ...s, running: { ...run("a"), adopted: { b: 1 } }, ran: { ...s.ran!, held: run("c", J1), unaccounted: ["d"], adopted: { e: 1 } } }).sort()).toEqual([J1, J2, "a", "b", "c", "d", "e"].sort());
    const kept = await jobsToKeep([s], async () => here(folder("a")));
    expect([...kept.records.keys()]).toEqual([J1, J2]);
  });

  it("says a work folder of more than Meno looks at, once the file is opened again and saved without that folder - and asks for no file by a name none can have", async () => {
    const unread: UnreadJobFile[] = [{ name: "work/c:run.out", size: null, role: "raw" }];
    const first = await jobsToKeep([step(1, [J1])], async () => ({ ...here(folder("a"), unread), more: true }));
    const left = [
      { name: "work/c:run.out", size: 0, why: "not had" },
      { name: "work", size: 0, why: "not had" },
    ];
    expect(first.records.get(J1)!.left).toEqual(left);
    // (written, and read back)
    const [opened] = readWorkflow(JSON.parse(JSON.stringify({ sets: [], wires: [], steps: [step(1, [J1], { ran: { ...step(1, [J1]).ran!, kept: [first.records.get(J1)!] } })] })))!.steps;
    const asked: string[] = [];
    const again = await jobsToKeep([opened], async (_, also) => (asked.push(...also), null), () => new Uint8Array(1));
    expect(again.records.get(J1)!.left).toEqual(left);
    expect(asked).toEqual(folder("a").map((f) => f.name));
  });

  it("keeps again, from the file it was opened from, a job not on this computer - and says what is not to be had", async () => {
    const opened = step(1, [J3]);
    opened.ran!.kept = [
      {
        job: J3,
        files: [
          { name: "work/job.out", sha256: sha("1"), size: 3, role: "read" },
          { name: "work/gone.bin", sha256: sha("2"), size: 7, role: "raw" },
        ],
        left: [{ name: "work/big.tmp", size: 9, why: "raw" }],
      },
    ];
    const bytes = new Map([[sha("1"), new Uint8Array([1, 2, 3])]]);
    const sent: { save: string; sha256: string; bytes: Uint8Array }[] = [];
    const kept = await jobsToKeep([opened], async () => null, (s) => bytes.get(s) ?? null);
    // (nothing sent until the save is to be written)
    expect(sent).toEqual([]);
    await sendPieces(kept, async (save, sha256, b) => void sent.push({ save, sha256, bytes: b }));
    expect(kept.records.get(J3)).toEqual({
      job: J3,
      files: [{ name: "work/job.out", sha256: sha("1"), size: 3, role: "read" }],
      left: [
        { name: "work/gone.bin", size: 7, why: "not had", gone: true, sha256: sha("2"), role: "raw" },
        { name: "work/big.tmp", size: 9, why: "raw" },
      ],
    });
    // (found nowhere by Meno: sent from what the page holds of it, alone, and added from where Meno set it down)
    expect(sent).toEqual([{ save: kept.staged, sha256: sha("1"), bytes: new Uint8Array([1, 2, 3]) }]);
    expect(kept.appended).toEqual([{ sha256: sha("1"), job: J3, name: "work/job.out", staged: kept.staged }]);
    expect(kept.listed.map((f) => [f.sha256, f.media])).toEqual([[sha("1"), JOB_FILE_MEDIA]]);
  });

  describe("where a job's folder is here, but does not give all of what the file opened kept of it", () => {
    const [input, output, scratch, log] = folder("a").map(({ deflated: _, ...f }) => f);
    const opened = (more: Partial<WorkflowStep> = {}): WorkflowStep => {
      const s = step(1, [J1], more);
      s.ran!.kept = [{ job: J1, files: [input, output, scratch, log] }];
      return s;
    };
    const without = (...names: string[]) => folder("a").filter((f) => !names.includes(f.name));
    /** Found by Meno in the file opened, every one; and what was asked for, by name. */
    const inTheFile = () => {
      const names: string[] = [];
      return { names, where: async (asked: readonly { name: string }[]): Promise<({ from: string } | null)[]> => (names.push(...asked.map((a) => a.name)), asked.map(() => ({ from: "/work/opened.meno" }))) };
    };
    const save = (s: WorkflowStep, there: JobFolderFiles | null, where = inTheFile().where, saved?: ReadonlyMap<string, KeptJob>) => jobsToKeep([s], async () => there, () => null, where, undefined, saved);
    const names = (k: JobsKept) => k.records.get(J1)!.files.map((f) => f.name).sort();
    const every = ["log.txt", "work/job.inp", "work/job.out", "work/job.tmp"];

    it("keeps an output thrown away in the folder, or that could not be read there, from that file - as it does where the folder is gone, and where the folder is empty", async () => {
      const cannot: UnreadJobFile = { name: "work/job.out", size: 1000, role: "read" };
      for (const [there, taken] of [
        [here(folder("a")), []],
        [here(without("work/job.out")), ["work/job.out"]],
        [here(without("work/job.out"), [cannot]), ["work/job.out"]],
        [here([]), ["work/job.inp", "work/job.out", "work/job.tmp", "log.txt"]],
        [null, ["work/job.inp", "work/job.out", "work/job.tmp", "log.txt"]],
      ] as const) {
        const asked = inTheFile();
        const k = await save(opened(), there, asked.where);
        expect(names(k)).toEqual(every);
        expect(k.records.get(J1)!.left).toBeUndefined();
        expect(asked.names).toEqual(taken);
        expect(k.appended.filter((a) => a.from).map((a) => [a.name, a.sha256, a.from])).toEqual(taken.map((n) => [n, folder("a").find((f) => f.name === n)!.sha256, "/work/opened.meno"]));
        expect([k.notHad, k.lost]).toEqual([0, []]);
        // (each listed and added once)
        expect(k.listed).toHaveLength(4);
        expect(k.appended).toHaveLength(4);
      }
    });

    it("takes one its folder has no more from another job's folder that gives the same, looked for nowhere else, and kept once", async () => {
      const asked = inTheFile();
      const k = await jobsToKeep([opened(), step(2, [J2])], async (j) => here(j === J1 ? without("work/job.out") : folder("b")), () => null, asked.where);
      expect(asked.names).toEqual([]);
      expect(names(k)).toEqual(every);
      expect(k.appended.filter((a) => a.sha256 === output.sha256)).toEqual([{ sha256: output.sha256, job: J2, name: "work/job.out" }]);
      expect(k.listed.filter((f) => f.sha256 === output.sha256)).toHaveLength(1);
      expect(k.notHad).toBe(0);
      expect(clearableJobs(k)).toEqual([J2]);
    });

    it("takes a file changed in the folder since, and one new in it, from the folder", async () => {
      const changed = folder("a").map((f) => (f.name === "work/job.out" ? { ...f, sha256: sha("9"), size: 7 } : f));
      const asked = inTheFile();
      const k = await save(opened(), here([...changed, { name: "work/new.out", size: 5, sha256: sha("8"), deflated: 5, role: "raw" }]), asked.where);
      // (the one before asked for too, to be kept where the file has no room for the one there now)
      expect(asked.names).toEqual(["work/job.out"]);
      expect(names(k)).toEqual([...every, "work/new.out"].sort());
      expect(k.records.get(J1)!.files.find((f) => f.name === "work/job.out")).toMatchObject({ sha256: sha("9"), size: 7 });
    });

    it("counts, and says, one kept as it was last kept while the folder's, changed since, could not be read - never where it is as large, or how large it is is not known", async () => {
      const at = (size: number | null, more: Partial<WorkflowStep> = {}, where?: (asked: readonly { name: string }[]) => Promise<({ from: string } | null)[]>) =>
        save(opened(more), here(without("work/job.out", "work/job.tmp"), [{ name: "work/job.out", size, role: "read" }, { name: "work/job.tmp", size: 1, role: "raw" }]), where);
      const both = await at(9000);
      expect(names(both)).toEqual(every);
      expect([both.earlier, both.notHad]).toEqual([2, 0]);
      expect(jobFilesEarlierSaid(both.earlier)).toBe("Saved, but 2 files of steps' jobs, changed since, could not be read: the workspace keeps the earlier ones.");
      // (the scratch file alone: the output as large as it was, or its size not known - and an empty one is a size)
      expect((await at(1000)).earlier).toBe(1);
      expect((await at(null)).earlier).toBe(1);
      expect((await at(0)).earlier).toBe(2);
      // (left out by Don't keep raw outputs: not kept, so nothing earlier of it - the output's own said)
      expect((await at(9000, { keepRaw: false })).earlier).toBe(1);
      // (found nowhere: not had, and said so alone)
      const nowhere = await at(9000, {}, async (asked) => asked.map(() => null));
      expect([nowhere.earlier, nowhere.notHad]).toEqual([0, 2]);
      expect((await save(opened(), here(folder("a")))).earlier).toBe(0);
      expect(jobFilesEarlierSaid(0)).toBeNull();
      expect(jobFilesEarlierSaid(1)).toBe("Saved, but 1 file of a step's job, changed since, could not be read: the workspace keeps the earlier one.");
    });

    it("names, and counts, one that could not be read and that no file ever kept - and one kept but found nowhere: never left out without a word", async () => {
      const cannot: UnreadJobFile = { name: "work/other.out", size: 12, role: "read" };
      const never = await save(step(1, [J1]), here(folder("a"), [cannot]));
      expect(names(never)).toEqual(every);
      expect(never.records.get(J1)!.left).toEqual([{ name: "work/other.out", size: 12, why: "not had" }]);
      expect([never.notHad, never.lost]).toEqual([1, []]);
      const nowhere = await save(opened(), here(without("work/job.out")), async (asked) => asked.map(() => null));
      expect(names(nowhere)).toEqual(every.filter((n) => n !== "work/job.out"));
      expect(nowhere.records.get(J1)!.left).toEqual([{ name: "work/job.out", size: 1000, why: "not had", gone: true, sha256: sha("e"), role: "read" }]);
      expect([nowhere.notHad, nowhere.lost]).toEqual([1, [sha("e")]]);
    });

    it("keeps what the file kept of a folder that could not be looked through, and says one it kept nothing of", async () => {
      const s = step(1, [J1]);
      s.ran!.kept = [{ job: J1, files: [input, { name: "work/deep/a.out", sha256: sha("5"), size: 3, role: "read" }] }];
      const folders: UnreadJobFile[] = [{ name: "work/deep", size: null, role: "raw", folder: true }, { name: "work/de", size: null, role: "raw", folder: true }];
      const k = await save(s, here([folder("a")[0]], folders));
      expect(names(k)).toEqual(["work/deep/a.out", "work/job.inp"]);
      expect(k.records.get(J1)!.left).toEqual([{ name: "work/de", size: 0, why: "not had" }]);
      expect(k.notHad).toBe(1);
    });

    describe("a folder in a job's folder that could not be looked through", () => {
      const shut = (name: string): UnreadJobFile => ({ name, size: null, role: "raw", folder: true });
      const sub: KeptJobFile[] = [
        { name: "work/sub/run.out", size: 7, sha256: sha("7"), deflated: 5, role: "read" },
        { name: "work/sub/run.tmp", size: 9, sha256: sha("9"), deflated: 6, role: "raw" },
      ];
      const all = [...folder("a"), ...sub];
      const notHad = { name: "work/sub", size: 0, why: "not had" as const };
      const leftOf = (k: Awaited<ReturnType<typeof save>>) => k.records.get(J1)!.left;

      it("is had once it is: no longer named as left out, by that save or any after it, and its job's folder may go", async () => {
        const ran = step(1, [J1]);
        const denied = await save(ran, here(folder("a"), [shut("work/sub")]));
        expect([leftOf(denied), denied.notHad, clearableJobs(denied)]).toEqual([[notHad], 1, []]);
        const given = await save(ran, here(all), undefined, denied.records);
        expect(names(given)).toEqual(all.map((f) => f.name).sort());
        expect([leftOf(given), given.notHad, clearableJobs(given)]).toEqual([undefined, 0, [J1]]);
        // (the same of a workspace opened, its file saying so - and once its job's folder has gone)
        const opened = step(1, [J1]);
        opened.ran!.kept = [denied.records.get(J1)!];
        const again = await save(opened, here(all));
        expect([leftOf(again), clearableJobs(again)]).toEqual([undefined, [J1]]);
        const gone = await save(opened, null, undefined, again.records);
        expect([leftOf(gone), names(gone)]).toEqual([undefined, names(again)]);
        // (one of its files not to be read now: that one named, not the folder)
        const one = await save(opened, here([...folder("a"), sub[0]], [{ name: "work/sub/run.tmp", size: 9, role: "raw" }]));
        expect(leftOf(one)).toEqual([{ name: "work/sub/run.tmp", size: 9, why: "not had" }]);
        const none = await save(opened, here(folder("a"), [{ name: "work/sub/run.out", size: 7, role: "read" }]));
        expect(leftOf(none)).toEqual([{ name: "work/sub/run.out", size: 7, why: "not had" }]);
      });

      it("is still not had where only some of it was looked through, or nothing is in it now", async () => {
        const opened = step(1, [J1]);
        opened.ran!.kept = [{ job: J1, files: [], left: [notHad] }];
        // (it, a folder in it, or the one it is in - more in it than is looked at - not looked through, though a file of it is listed)
        for (const u of ["work/sub", "work/sub/deep", "work"]) {
          const k = await save(opened, here(all, [shut(u)]));
          expect(leftOf(k), u).toContainEqual(notHad);
          expect(clearableJobs(k), u).toEqual([]);
          // (nor by the save after it, its job's folder gone)
          expect(leftOf(await save(opened, null, undefined, k.records)), u).toContainEqual(notHad);
        }
        // (looked through in part, the file opened keeping something of it)
        const some = step(1, [J1]);
        some.ran!.kept = [{ job: J1, files: [{ name: "work/sub/run.out", size: 7, sha256: sha("7"), role: "read" }], left: [notHad] }];
        expect(leftOf(await save(some, here([...folder("a"), sub[1]], [shut("work/sub")])))).toEqual([notHad]);
        // (gone, or emptied: what was in it is not known; one named alike is another)
        expect(leftOf(await save(opened, here(folder("a"))))).toEqual([notHad]);
        expect(leftOf(await save(opened, here([...folder("a"), { ...sub[0], name: "work/sub2/run.out" }])))).toEqual([notHad]);
        // (another not looked through says nothing of it)
        expect(leftOf(await save(opened, here(all, [shut("work/su")])))).toEqual([{ ...notHad, name: "work/su" }]);
      });

      it("is never left out by choice with Don't keep raw outputs: said, and named as not had - but where all in it was left out so before", async () => {
        const s = step(1, [J1], { keepRaw: false });
        const k = await save(s, here(folder("a"), [shut("work/sub"), { name: "work/other.tmp", size: 9, role: "raw" }]));
        expect(leftOf(k)).toEqual([{ name: "work/job.tmp", size: 5000, why: "raw" }, notHad, { name: "work/other.tmp", size: 9, why: "raw" }]);
        expect(k.notHad).toBe(1);
        // (looked through by the save before, which left its one file out by that choice: nothing of it not had)
        const first = await save(s, here([...folder("a"), sub[1]]));
        const then = await save(s, here(folder("a"), [shut("work/sub")]), undefined, first.records);
        expect([leftOf(then), then.notHad]).toEqual([leftOf(first), 0]);
        // (one of its files not had then: that says nothing of the rest)
        const lacked = new Map([[J1, { job: J1, files: [], left: [{ name: "work/sub/run.out", size: 7, why: "not had" as const }] }]]);
        const still = await save(s, here(folder("a"), [shut("work/sub")]), undefined, lacked);
        expect([leftOf(still), still.notHad]).toEqual([[{ name: "work/job.tmp", size: 5000, why: "raw" }, notHad, { name: "work/sub/run.out", size: 7, why: "not had" }], 1]);
        // (more in it than is looked at, by every save: said by every one)
        const many = await save(s, here(folder("a"), [shut("work")]));
        expect([many.notHad, (await save(s, here(folder("a"), [shut("work")]), undefined, many.records)).notHad]).toEqual([1, 1]);
        // (raw outputs kept from then on: that file is not had)
        const raw = await save(step(1, [J1]), here(folder("a"), [shut("work/sub")]), undefined, first.records);
        expect([leftOf(raw)![0], raw.notHad]).toEqual([notHad, 1]);
      });
    });

    it("with Don't keep raw outputs, leaves the raw ones out by that choice, wherever they are, and still keeps the rest", async () => {
      const s = opened({ keepRaw: false });
      const cannot: UnreadJobFile[] = [{ name: "work/other.tmp", size: 9, role: "raw" }];
      const asked = inTheFile();
      const k = await save(s, here(without("work/job.out", "work/job.tmp"), cannot), asked.where);
      expect(asked.names).toEqual(["work/job.out"]);
      expect(names(k)).toEqual(["log.txt", "work/job.inp", "work/job.out"]);
      expect(k.records.get(J1)!.left).toEqual([
        { name: "work/job.tmp", size: 5000, why: "raw" },
        { name: "work/other.tmp", size: 9, why: "raw" },
      ]);
      expect(k.notHad).toBe(0);
    });

    it("never takes such a folder for one the file holds whole", async () => {
      expect(clearableJobs(await save(opened(), here(folder("a"))))).toEqual([J1]);
      expect(clearableJobs(await save(opened(), here(without("work/job.out"))))).toEqual([]);
      expect(clearableJobs(await save(opened(), here(without("work/job.out"), [{ name: "work/job.out", size: 1000, role: "read" }])))).toEqual([]);
      // (the bytes it lacks given by another file of the folder: every byte from the folder, yet not that file)
      const twice = [...folder("a"), { ...folder("a")[1], name: "work/copy.out" }];
      const s = opened();
      s.ran!.kept![0].files.push({ ...output, name: "work/copy.out" });
      expect(clearableJobs(await save(s, here(twice)))).toEqual([J1]);
      expect(clearableJobs(await save(s, here(twice.slice(0, 4))))).toEqual([]);
    });

    it("keeps what the last save of this session kept, and what that one could not have still from the file opened", async () => {
      // (run here, saved, and its output thrown away since: nothing of it in the step, only in the last save)
      const ran = step(1, [J1]);
      const first = await save(ran, here(folder("a")));
      const again = await save(ran, here(without("work/job.out")), undefined, first.records);
      expect(names(again)).toEqual(every);
      expect(again.appended.filter((a) => a.from).map((a) => a.name)).toEqual(["work/job.out"]);
      // (the whole folder thrown away)
      expect(names(await save(ran, null, undefined, first.records))).toEqual(every);
      // (nothing saved this session: none to keep it from, and none that held it)
      expect(names(await save(ran, here(without("work/job.out"))))).toEqual(every.filter((n) => n !== "work/job.out"));
      // (not had by the last save, and there again: kept, no longer named as left out)
      const lacked = await save(opened(), here(without("work/job.out")), async (asked) => asked.map(() => null));
      expect(names(lacked)).not.toContain("work/job.out");
      const back = await save(opened(), here(without("work/job.out")), undefined, lacked.records);
      expect(names(back)).toEqual(every);
      expect(back.records.get(J1)!.left).toBeUndefined();
      // (one the last save has another version of: that one, never the older)
      const newer = new Map([[J1, { job: J1, files: [{ ...output, sha256: sha("9") }] }]]);
      expect((await save(opened(), here(without("work/job.out")), undefined, newer)).records.get(J1)!.files.filter((f) => f.name === "work/job.out").map((f) => f.sha256)).toEqual([sha("9")]);
    });
  });

  it("has Meno read a job's files again from the file it was opened from, where that is as it was - never through the page", async () => {
    const opened = step(1, [J3]);
    opened.ran!.kept = [{ job: J3, files: [{ name: "work/job.out", sha256: sha("1"), size: 3, role: "read" }] }];
    const bytes = new Map([[sha("1"), new Uint8Array([1, 2, 3])]]);
    const there = await jobsToKeep([opened], async () => null, (s) => bytes.get(s) ?? null, async (asked) => asked.map(() => ({ from: "/work/opened.meno" })));
    expect(there.appended).toEqual([{ sha256: sha("1"), job: J3, name: "work/job.out", from: "/work/opened.meno" }]);
    expect(there.listed.map((f) => f.sha256)).toEqual([sha("1")]);
    expect(there.staged).toBeNull();
    expect(there.adds).toBe(3);
    // (found nowhere by Meno: sent from what was held of it as it was opened, alone)
    const sent: string[] = [];
    const changed = await jobsToKeep([opened], async () => null, (s) => bytes.get(s) ?? null, async (asked) => asked.map(() => null));
    await sendPieces(changed, async (_save, sha256) => void sent.push(sha256));
    expect(changed.appended.map((a) => [a.sha256, !!a.staged, a.from])).toEqual([[sha("1"), true, undefined]]);
    expect(sent).toEqual([sha("1")]);
  });

  it("reads again from where a file was opened only while it is there as it was", async () => {
    const data = new TextEncoder().encode("kept");
    const { sha256Hex } = await import("../../../../lib/binary/sha256");
    const real = sha256Hex(data);
    holdJobFilesOf(readMenoFile(menoFileBytes("{}", [{ sha256: real, name: "work/b.out", media: JOB_FILE_MEDIA, data }])), { path: "/w/a.meno", size: 10, mtime: 5 });
    expect(await heldJobSource(real, async () => ({ size: 10, mtime: 5 }))).toBe("/w/a.meno");
    expect(await heldJobSource(real, async () => ({ size: 10, mtime: 6 }))).toBeNull();
    expect(await heldJobSource(real, async () => ({ size: 11, mtime: 5 }))).toBeNull();
    expect(await heldJobSource(real, async () => null)).toBeNull();
    expect(await heldJobSource(sha("7"), async () => ({ size: 10, mtime: 5 }))).toBeNull();
  });

  it("says a job neither on this computer nor kept before, by the names of the steps that have it, and that no later save says it again", async () => {
    const steps = [step(1, [J1]), step(2, [J1]), step(3, [J2])];
    const first = await jobsToKeep(steps, async () => null);
    expect(first.notFound).toEqual([{ steps: ["Optimise 1", "Optimise 2"] }, { steps: ["Optimise 3"] }]);
    expect(jobsNotFoundSaid(first.notFound)).toBe("Saved, but the files of 2 jobs of Optimise 1, Optimise 2 and Optimise 3 are not in the file: their folders were not found or could not be read.");
    // (each with a record of no files, in the file too, and none of them taken for a file not had, or for one whose folder may go)
    expect([...first.records]).toEqual([J1, J2].map((job) => [job, { job, files: [] }]));
    expect([first.notHad, first.lost, clearableJobs(first)]).toEqual([0, [], []]);
    const written = withKeptJobs(steps, first.records);
    expect(written[0].ran!.kept).toEqual([{ job: J1, files: [] }]);
    // (the next save of the session, and one of the workspace opened again)
    for (const next of [await jobsToKeep(steps, async () => null, undefined, undefined, undefined, first.records), await jobsToKeep(written, async () => null)]) {
      expect(next.notFound).toEqual([]);
      expect(next.records).toEqual(first.records);
    }
    // (its folder found after all: kept as any other's)
    const back = await jobsToKeep(steps, async (job) => (job === J1 ? here([{ name: "log.txt", sha256: sha("1"), size: 1, deflated: 1, role: "log" }]) : null), undefined, undefined, undefined, first.records);
    expect(back.records.get(J1)).toEqual({ job: J1, files: [{ name: "log.txt", sha256: sha("1"), size: 1, role: "log" }] });
  });

  it("says a job whose folder could not be looked in as one not found, or not to be read - and nothing of one kept before", async () => {
    const no = async () => Promise.reject(new Error("no leave to"));
    const kept = await jobsToKeep([step(1, [J1])], no);
    expect(jobsNotFoundSaid(kept.notFound)).toBe("Saved, but the files of 1 job of Optimise are not in the file: its folder was not found or could not be read.");
    const opened = step(1, [J3]);
    opened.ran!.kept = [{ job: J3, files: [{ name: "work/job.out", sha256: sha("1"), size: 3, role: "read" }] }];
    expect((await jobsToKeep([opened], no)).notFound).toEqual([]);
    expect(jobsNotFoundSaid([])).toBeNull();
  });

  it("names the first three steps of such jobs, and how many more there are", async () => {
    const said = async (n: number) => jobsNotFoundSaid((await jobsToKeep(Array.from({ length: n }, (_, i) => step(i + 1, [`0b6f5c1e-0000-4000-8000-${String(i + 1).padStart(12, "0")}`])), async () => null)).notFound);
    const of = (jobs: string, steps: string) => `Saved, but the files of ${jobs} of ${steps} are not in the file: ${jobs === "1 job" ? "its folder was" : "their folders were"} not found or could not be read.`;
    expect(await said(1)).toBe(of("1 job", "Optimise"));
    expect(await said(2)).toBe(of("2 jobs", "Optimise 1 and Optimise 2"));
    expect(await said(3)).toBe(of("3 jobs", "Optimise 1, Optimise 2 and Optimise 3"));
    expect(await said(4)).toBe(of("4 jobs", "Optimise 1, Optimise 2, Optimise 3 and 1 more"));
    expect(await said(60)).toBe(of("60 jobs", "Optimise 1, Optimise 2, Optimise 3 and 57 more"));
  });

  it("writes each run's record afresh: an old one, of a file opened, is not written where this save keeps none", () => {
    const opened = step(1, [J1]);
    opened.ran!.kept = [{ job: J1, files: [{ name: "log.txt", sha256: sha("1"), size: 1, role: "log" }] }];
    expect(withKeptJobs([opened], new Map())[0].ran!.kept).toBeUndefined();
    const record = { job: J1, files: [{ name: "log.txt", sha256: sha("2"), size: 2, role: "log" as const }] };
    expect(withKeptJobs([opened], new Map([[J1, record]]))[0].ran!.kept).toEqual([record]);
  });

  it("holds the job files a workspace's file keeps, as it is opened, read only if they are what their SHA-256 says", () => {
    const data = new TextEncoder().encode("kept");
    const real = "5d0e1f0e9f1d6a5c1c5e2a0f4c9c3f8b0a5b1f6b2e5d4c8a9f7e6d5c4b3a2918";
    const bytes = menoFileBytes("{}", [{ sha256: real, name: "work/a.out", media: JOB_FILE_MEDIA, data }]);
    holdJobFilesOf(readMenoFile(bytes));
    // (the SHA-256 forged: not what the bytes are, so none)
    expect(heldJobFile(real)).toBeNull();
  });
});

describe("a workspace's file with its jobs' files", () => {
  it("lists the files to be added from the disk with the rest, and deflates those it carries", async () => {
    const enc = new TextEncoder();
    const out = enc.encode("SCF DONE ".repeat(5000));
    const { sha256Hex } = await import("../../../../lib/binary/sha256");
    const carried = { sha256: sha256Hex(out), name: "work/run.out", media: JOB_FILE_MEDIA, data: out };
    const bytes = menoFileBytes("{}", [carried], [{ sha256: sha("9"), name: "work/run.chk", media: JOB_FILE_MEDIA, size: 12345 }]);
    const file = readMenoFile(bytes);
    expect(file.files.map((f) => [f.name, f.size])).toEqual([
      ["work/run.out", out.length],
      ["work/run.chk", 12345],
    ]);
    expect(file.data(carried.sha256)).toEqual(out);
    // (deflated: the file far smaller than the output it carries)
    expect(bytes.length).toBeLessThan(out.length / 10);
    // (one listed but not yet added: nothing to read)
    expect(file.data(sha("9"))).toBeNull();
    holdJobFilesOf(file);
    expect(heldJobFile(carried.sha256)).toEqual(out);
  });
});

describe("the size warning", () => {
  const T = 500 * 2 ** 20;
  it("says so when a save takes the workspace past the threshold, and not again while it stays past", () => {
    expect(takesPast(T + 1, T, T)).toBe(true);
    expect(takesPast(T + 1, null, T)).toBe(true);
    expect(takesPast(T + 1, T + 5, T)).toBe(false);
    expect(takesPast(T, 0, T)).toBe(false);
    // (past it already, and grown by half of it or more since: said again)
    expect(takesPast(T + T / 2 + 10, T + 10, T)).toBe(true);
    expect(takesPast(T + T / 2 + 9, T + 10, T)).toBe(false);
  });

  it("holds the same most as the save that refuses one past it (src-tauri keptjobs.rs)", () => {
    const rust = readFileSync(new URL("../../../../../src-tauri/src/keptjobs.rs", import.meta.url), "utf8");
    const most = /pub const MOST_WORKSPACE_FILE: u64 = 1 << (\d+);/.exec(rust);
    expect(most && 2 ** Number(most[1])).toBe(MOST_WORKSPACE_FILE);
  });

  it("names the largest steps, numbered where several are of a kind, with the file the page wrote and the job files added from the disk", () => {
    const MB = 2 ** 20;
    const steps = [step(1, [J1]), step(2, [J2]), step(3, [J3], { kind: "conformers" })];
    const jobs = { steps: [{ step: 2, bytes: 400 * MB, files: 40 }, { step: 3, bytes: 90 * MB, files: 9 }, { step: 1, bytes: 20 * MB, files: 2 }], adds: 510 * MB };
    expect(sizeAsk(steps, jobs, 10 * MB, null, 500)).toEqual({
      bytes: 520 * MB,
      threshold: 500 * MB,
      steps: [
        { ids: [2], name: "Optimise 2", bytes: 400 * MB, files: 40 },
        { ids: [3], name: "Conformers", bytes: 90 * MB, files: 9 },
        { ids: [1], name: "Optimise 1", bytes: 20 * MB, files: 2 },
      ],
    });
    // (the file there past it already; or under the threshold Settings says; or no job files to leave out: nothing asked)
    expect(sizeAsk(steps, jobs, 10 * MB, 600 * MB, 500)).toBeNull();
    expect(sizeAsk(steps, jobs, 10 * MB, null, 1000)).toBeNull();
    expect(sizeAsk(steps, { steps: [], adds: 0 }, 900 * MB, null, 500)).toBeNull();
  });

  it("names the steps that share a job together, with those that share another of theirs, and what they add as one: its raw outputs are left out only of them all", () => {
    const MB = 2 ** 20;
    const run = (jobs: string[]) => ({ at: 1, ok: true, said: "done", input: "in", kind: "optimise" as const, jobs });
    // (1 and 4 have one job, 4 and 6 another; 5 has it too, and keeps no raw outputs already; 2 and 3 have each its own, 3 no raw outputs)
    const steps = [step(1, [J1]), step(2, [J2]), step(3, [J3], { keepRaw: false }), step(4, [], { runs: [run([J1]), run([J4])] }), step(5, [J1], { keepRaw: false }), step(6, [J4], { kind: "conformers" })];
    const rows = (adding: [number, number, number][]) => {
      const added = adding.map(([id, bytes, files]) => ({ step: id, bytes: bytes * MB, files }));
      return sizeAsk(steps, { steps: added, adds: 900 * MB }, 0, null, 500)!.steps.map((s) => [s.ids, s.name, s.bytes / MB, s.files]);
    };
    const shared = [[1, 4, 6], "Optimise 1, Optimise 4, Conformers", 500, 5];
    expect(rows([[2, 400, 9], [1, 300, 3], [4, 200, 2]])).toEqual([shared, [[2], "Optimise 2", 400, 9]]);
    // (and as many as before are named: those of one job are one of them)
    expect(rows([[1, 300, 3], [4, 200, 2], [3, 90, 1], [2, 80, 1]])).toEqual([shared, [[3], "Optimise 3", 90, 1], [[2], "Optimise 2", 80, 1]]);
  });
});

describe("what Show files says of what it did not write back out", () => {
  it("names each file left as it was, and each the workspace's file does not hold; nothing where it wrote them all", () => {
    expect(showFilesSaid([], [])).toBeNull();
    expect(showFilesSaid(["work/a.out"], [])).toBe("work/a.out was there already, changed since, and left as it is.");
    expect(showFilesSaid(["a", "b"], ["c", "d", "e", "f"])).toBe("a, b were there already, changed since, and left as they are. c, d, e and 1 more are not in the workspace's file.");
  });
});
