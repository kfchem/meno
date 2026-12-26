/**
 * The room a workspace's file has for its steps' job files (keptJobs
 * `inRoom`; docs/FILE-IO.md, *A step's jobs*): which are left out where it
 * has not enough, how that is counted, asked and said - and that no kept job
 * file ever keeps a workspace from being saved.
 */
import { describe, expect, it, vi } from "vitest";
import { sha256Hex } from "../../../../lib/binary/sha256";
import { ENTRY_BYTES, MOST_FILE, MOST_FILES, MOST_WORKSPACE_FILE, readMenoFile } from "../../../../lib/doc/menoFile";
import type { JobFolderFiles, KeptJobFile, KeptRole } from "../../../../lib/jobs";
import type { KeptJob, WorkflowStep } from "../store/types";
import { MOST_COUNTED, workspaceFile } from "../utils/workspace";
import { clearableJobs, goneOf, inRoom, jobFilesNoRoomUnsaved, jobsToKeep, noRoomWhere, roomAsk, type JobsKept, type NoRoom } from "./keptJobs";
import { readWorkflow } from "./saved";
import { savedSaid } from "../utils/savedSaid";

// (what a save says of this one thing alone)
const jobFilesNoRoomSaid = (...a: Parameters<typeof jobFilesNoRoomUnsaved>) => savedSaid([jobFilesNoRoomUnsaved(...a)]);

vi.mock("../../../../lib/doc/menoFileWriter", async () => {
  const { menoFileBytes } = await import("../../../../lib/doc/menoFile");
  return { writeMenoFile: async (...a: Parameters<typeof menoFileBytes>) => menoFileBytes(...a) };
});

const job = (n: number) => `0b6f5c1e-0000-4000-8000-${String(n).padStart(12, "0")}`;
const J = job(1);
const NONE: ReadonlySet<string> = new Set();
const ALL = Infinity;

/** A made-up file of a job, its content its `content`'s own; 100 bytes in the file, unless said. */
const file = (name: string, role: KeptRole = "raw", content = name, deflated = 100): KeptJobFile => ({ name: `work/${name}`, size: deflated * 2, sha256: sha256Hex(new TextEncoder().encode(content)), deflated, role });
const many = (n: number, of = "x") => Array.from({ length: n }, (_, i) => file(`${of}${String(i).padStart(5, "0")}`));
const step = (id: number, jobs: string[], more: Partial<WorkflowStep> = {}): WorkflowStep => ({ id, kind: "optimise", x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs }, ...more });
/** What a workspace's file has of a job. */
const has = (files: KeptJobFile[], j = J) => new Map<string, KeptJob>([[j, { job: j, files: files.map(({ deflated: _, ...f }) => f) }]]);

/** What a save keeps of `steps`, their jobs' folders as `folders` has them, the file last saved to as `saved`; every file it asks for found in that one, at 100 bytes. */
const kept = (steps: WorkflowStep[], folders: Record<string, KeptJobFile[]>, saved: ReadonlyMap<string, KeptJob> = new Map(), more: Partial<JobFolderFiles> = {}) =>
  jobsToKeep(
    steps,
    async (j): Promise<JobFolderFiles | null> => (folders[j] ? { files: folders[j], unread: [], ...more } : null),
    () => null,
    async (asked) => asked.map(() => ({ from: "/made/up/last.meno" })),
    () => 100,
    saved,
  );
const names = (of: JobsKept, j = J) => of.records.get(j)!.files.map((f) => f.name.replace("work/", ""));
const out = (of: JobsKept, j = J) => (of.records.get(j)!.left ?? []).map((l) => `${l.name.replace("work/", "")}: ${l.why}${l.gone ? ", gone" : ""}`);
const room = (files: number, bytes = ALL) => ({ files, bytes });
const said = (more: Partial<NoRoom>): NoRoom => ({ files: 0, only: 0, going: 0, earlier: 0, most: "files", ...more });

describe("the room a workspace's file has for its steps' job files", () => {
  it("keeps every one at the limit; one over, leaves one out, in its job's record, said and counted, and its job's folder stays", async () => {
    const at = await kept([step(1, [J])], { [J]: many(10) });
    expect(inRoom(at, NONE, room(10))).toBe(at);
    expect(clearableJobs(at)).toEqual([J]);
    const over = inRoom(at, NONE, room(9));
    expect(out(over)).toEqual(["x00009: no room"]);
    expect(names(over)).toEqual(names(at).slice(0, 9));
    expect(over.noRoom).toEqual(said({ files: 1 }));
    expect([over.listed.length, over.appended.length, over.adds]).toEqual([9, 9, 900]);
    expect(clearableJobs(over)).toEqual([]);
    // (the jobs as they were asked of: as they were)
    expect([at.records.get(J)!.left, at.listed.length, at.noRoom]).toEqual([undefined, 10, null]);
  });

  it("counts bytes with what the zip takes for each: at the limit, one byte short, and a smaller one after one that finds no room", async () => {
    const at = await kept([step(1, [J])], { [J]: [file("a", "raw", "a", 1000), file("b", "raw", "b", 5000), file("c", "raw", "c", 300)] });
    const all = 6300 + 3 * ENTRY_BYTES;
    expect(inRoom(at, NONE, room(ALL, all))).toBe(at);
    const over = inRoom(at, NONE, room(ALL, all - 1));
    expect(out(over)).toEqual(["c: no room"]);
    expect(over.noRoom).toEqual(said({ files: 1, most: "bytes" }));
    expect(out(inRoom(at, NONE, room(ALL, 1300 + 2 * ENTRY_BYTES)))).toEqual(["b: no room"]);
    // (one larger, unpacked, than any file a workspace's file keeps finds none, however well it packs)
    const vast = await kept([step(1, [J])], { [J]: [{ ...file("vast"), size: MOST_FILE + 1 }, file("small")] });
    expect(out(inRoom(vast, NONE, room(ALL)))).toEqual(["vast: no room"]);
  });

  it("gives room first to what no job's folder has any more, then to what the file last saved to has too, then the rest - among each, raw outputs last", async () => {
    // (the file last saved to had "old", "old.log" and "both.*"; the first two are gone from the folder since)
    const saved = has([file("old"), file("old.log", "log"), file("both.tmp"), file("both.out", "read")]);
    const now = await kept([step(1, [J])], { [J]: [file("a.tmp"), file("both.out", "read"), file("both.tmp"), file("in", "input"), file("log", "log"), file("out", "read")] }, saved);
    const order = ["old.log", "old", "both.out", "both.tmp", "in", "log", "out", "a.tmp"];
    for (let n = 0; n < order.length; n++) expect([n, new Set(names(inRoom(now, NONE, room(n))))]).toEqual([n, new Set(order.slice(0, n))]);
    expect(inRoom(now, NONE, room(8))).toBe(now);
    expect(inRoom(now, NONE, room(2)).noRoom).toEqual(said({ files: 6 }));
    // (one that no folder has: counted, marked so, and told apart, to be looked for in the file saved over)
    const gone = inRoom(now, NONE, room(1));
    expect(gone.noRoom).toEqual(said({ files: 7, only: 1 }));
    expect(out(gone)).toContain("old: no room, gone");
    expect([gone.onlyOut, gone.lost]).toEqual([[{ sha256: file("old").sha256, files: 1 }], []]);
  });

  it("leaves out raw outputs before the input and the output read back, whatever their names, where a folder is saved the first time", async () => {
    const folder = [...Array.from({ length: 104 }, (_, i) => file(`a${i}/f1.dat`)), file("input.inp", "input"), file("run.out", "read")];
    const now = inRoom(await kept([step(1, [J])], { [J]: folder }), NONE, room(100));
    expect(names(now)).toEqual(expect.arrayContaining(["input.inp", "run.out"]));
    expect(now.noRoom).toEqual(said({ files: 6 }));
  });

  it("leaves out the same, save after save with nothing changed - and none that only a file has, where files were deleted or renamed in a full folder", async () => {
    const steps = [step(1, [J])];
    let folder = many(104);
    let last: ReadonlyMap<string, KeptJob> = new Map();
    const save = async () => {
      const now = inRoom(await kept(steps, { [J]: folder }, last), NONE, room(100));
      last = now.records;
      expect(now.listed).toHaveLength(100);
      return now;
    };
    const first = await save();
    expect(first.noRoom).toEqual(said({ files: 4 }));
    const again = await save();
    expect([out(again), again.noRoom]).toEqual([out(first), first.noRoom]);
    expect([first.wasShort, again.wasShort, again.wasGone]).toEqual([false, true, false]);
    // (one deleted, then twenty renamed: all the file had stays in it, and what it has no room for is in the folder)
    folder = folder.slice(1);
    expect((await save()).noRoom).toEqual(said({ files: 4 }));
    folder = folder.map((f, i) => (i < 20 ? { ...f, name: `${f.name}-new` } : f));
    const renamed = await save();
    expect(renamed.noRoom).toMatchObject({ only: 0 });
    expect(names(renamed)).toEqual(expect.arrayContaining(names(first)));
    const lies = new Set(folder.map((f) => f.name));
    expect(renamed.records.get(J)!.left!.every((l) => l.why === "no room" && !l.gone && lies.has(l.name))).toBe(true);
    const after = await save();
    expect([out(after).sort(), after.noRoom]).toEqual([out(renamed).sort(), renamed.noRoom]);
  });

  it("counts the files of many small jobs together", async () => {
    const steps = Array.from({ length: 5 }, (_, s) => step(s + 1, Array.from({ length: 100 }, (_, j) => job(s * 100 + j + 1))));
    const folders = Object.fromEntries(steps.flatMap((s) => s.ran!.jobs!).map((j) => [j, many(20, `${j}/`)]));
    const at = await kept(steps, folders);
    expect(at.listed).toHaveLength(MOST_FILES);
    expect(at.steps.map((s) => s.files)).toEqual([2000, 2000, 2000, 2000, 2000]);
    expect(inRoom(at, NONE, room(MOST_FILES))).toBe(at);
    const over = inRoom(at, NONE, room(MOST_FILES - 3));
    expect(over.noRoom).toEqual(said({ files: 3 }));
    // (the last job's alone: every other job is whole in the file, its folder no longer needed)
    expect(clearableJobs(over)).toHaveLength(499);
  });

  it("keeps what only the file it was opened from has, its jobs' folders gone, as a new large job is run on top", async () => {
    const OLD = job(2);
    const opened = step(1, [OLD]);
    opened.ran!.kept = [...has(many(30, "old"), OLD).values()];
    const now = inRoom(await kept([step(2, [J]), opened], { [J]: many(50) }), NONE, room(40));
    expect([names(now, OLD).length, now.records.get(OLD)!.left]).toEqual([30, undefined]);
    expect(names(now)).toHaveLength(10);
    expect(now.noRoom).toEqual(said({ files: 40 }));
  });

  it("counts one content two jobs have once in the room, and leaves it out of both, said of both", async () => {
    const both = [file("same", "raw", "same")];
    const at = await kept([step(1, [J, job(2)])], { [J]: both, [job(2)]: both });
    expect(inRoom(at, NONE, room(1))).toBe(at);
    const over = inRoom(at, NONE, room(0));
    expect([out(over), out(over, job(2)), over.noRoom!.files]).toEqual([["same: no room"], ["same: no room"], 2]);
  });

  it("takes no room for one that is a file of the workspace's own", async () => {
    const at = await kept([step(1, [J])], { [J]: [file("result", "read"), file("a.tmp")] });
    const over = inRoom(at, new Set([file("result").sha256]), room(0, 0));
    expect([names(over), out(over)]).toEqual([["result"], ["a.tmp: no room"]]);
  });

  it("counts one from another file at half as much again, where the file came to more than was counted", async () => {
    const at = await kept([step(1, [J])], { [J]: [file("new")] }, has([{ ...file("old"), size: 1000 }]));
    const bytes = 200 + 2 * ENTRY_BYTES;
    expect(inRoom(at, NONE, room(ALL, bytes))).toBe(at);
    expect(out(inRoom(at, NONE, { ...room(ALL, bytes), over: true }))).toEqual(["new: no room"]);
  });

  describe("one left out that no job's folder had", () => {
    const steps = [step(1, [J])];
    const left = async () => inRoom(await kept(steps, {}, has([file("a"), file("b", "read")])), NONE, room(1)).records;
    const known = { ...file("a"), why: "no room", gone: true, deflated: undefined };

    it("is known in its job's record, and kept again with the next save that has room for it, where a file Meno looks in has it", async () => {
      const last = await left();
      expect(last.get(J)!.left).toEqual([known]);
      const wide = inRoom(await kept(steps, {}, last), NONE, room(2));
      expect([names(wide), wide.records.get(J)!.left, wide.noRoom, wide.turn.get(file("a").sha256)]).toEqual([["b", "a"], undefined, null, { of: "once", raw: true }]);
      // (no room still: as it was, and counted as each save's are)
      const again = inRoom(await kept(steps, {}, last), NONE, room(1));
      expect([again.records, again.noRoom, again.notHad]).toEqual([last, said({ files: 1, only: 1 }), 0]);
    });

    it("stays left out as it was, and is not said to be unreadable, where none has it - and is left out by choice where its step keeps no raw outputs", async () => {
      const last = await left();
      const b = file("b", "read").sha256;
      const nowhere = await jobsToKeep(steps, async () => null, () => null, async (asked) => asked.map((a) => (a.sha256 === b ? { from: "/made/up/last.meno" } : null)), () => 100, last);
      expect([nowhere.records, nowhere.notHad, nowhere.lost, nowhere.listed.length]).toEqual([last, 0, [], 1]);
      expect(out(await kept([step(1, [J], { keepRaw: false })], {}, last))).toEqual(["a: raw"]);
      // (one the file has under that name, for another job, and that is to be had from nowhere, is not had there)
      const both = new Map([...last, [job(2), { job: job(2), files: [{ name: "work/a", sha256: file("a").sha256, size: 200, role: "raw" as const }] }]]);
      const two = await jobsToKeep([step(1, [J, job(2)])], async () => null, () => null, async (asked) => asked.map(() => null), () => 100, both);
      expect([two.notHad, out(two, job(2))]).toEqual([2, ["a: not had, gone"]]);
    });

    it("keeps what was left out before left out, each saying why as it did - and one it finds nowhere now, known by its SHA-256", async () => {
      const sha = (n: string) => file(n).sha256;
      const known = (name: string, why: "not had" | "no room") => ({ name: `work/${name}`, size: 200, why, gone: true as const, sha256: sha(name), role: "raw" as const });
      const was: KeptJob = { job: J, files: [{ name: "work/f", size: 200, sha256: sha("f"), role: "raw" }], left: [known("n", "not had"), known("r", "no room"), { name: "work/o", size: 200, why: "not had" }, { name: "work/p", size: 200, why: "no room" }, { name: "work/q", size: 200, why: "raw" }] };
      const none = await jobsToKeep([step(1, [J])], async () => null, () => null, async (asked) => asked.map(() => null), () => 100, new Map([[J, was]]));
      expect(out(none).sort()).toEqual(["f: not had, gone", "n: not had, gone", "o: not had", "p: no room", "q: raw", "r: no room, gone"]);
      expect([none.notHad, none.lost]).toEqual([1, [sha("f")]]);
    });

    it("is gone with the file a save replaces where that has it, and neither the new file nor its job's folder has the same", async () => {
      const looked: string[] = [];
      const goes = async (of: JobsKept, has: KeptJobFile[], j = J, folder: KeptJobFile[] | null = null, own = false) =>
        (
          await goneOf(
            has.map(({ name, role, size, sha256 }) => ({ job: j, name, role: j ? role : "", size, sha256 })),
            of.given,
            new Set(of.listed.map((f) => f.sha256)),
            own,
            async (id, names) => (looked.push(`${id === J ? "" : "2 "}${names!.join(" ")}`), folder && { files: folder, unread: [] }),
          )
        ).map((f) => f.name.replace("work/", ""));
      const at = await kept([step(1, [J])], { [J]: [file("a"), file("b")] }, has([file("a", "raw", "a before"), file("c")]));
      // (in the new file, under any name; one it has nothing of, whatever it is to the job, or of no job said)
      expect(await goes(at, [file("a"), file("c"), file("other name", "raw", "b")])).toEqual([]);
      expect(await goes(at, [file("d"), file("e", "read"), file("a")])).toEqual(["d", "e"]);
      expect(await goes(at, [file("d"), file("a")], "")).toEqual(["d"]);
      // (another of its name in its folder is not it - but, in the workspace's own file, the same output as it was before, unless it was longer)
      expect(await goes(at, [file("a", "raw", "a before")])).toEqual(["a"]);
      for (const [size, gone] of [[99, []], [100, []], [101, ["a"]]] as const) expect(await goes(at, [file("a", "raw", "a before", size), file("c")], J, null, true)).toEqual(gone);
      expect(await goes(at, [file("d")], J, null, true)).toEqual(["d"]);
      // (no room for what its folder has: it is there)
      const one = inRoom(at, NONE, room(1));
      expect(names(one)).toEqual(["c"]);
      expect(await goes(one, [file("a"), file("b"), file("c")])).toEqual([]);
      // (by choice: no raw output)
      expect(await goes(await kept([step(1, [J], { keepRaw: false })], {}), [file("d"), file("e", "read")])).toEqual(["e"]);
      expect(looked).toEqual([]);
      // (a run under way: its job's folder looked in then, and only where something is asked of it)
      const underWay = await kept([{ id: 1, kind: "optimise", x: 0, y: 0, running: { at: 1, input: "in", options: {}, jobs: [{ id: J, entries: [0], reads: [] }] } }], { [J]: [file("a")] });
      expect(underWay.listed).toEqual([]);
      expect(await goes(underWay, [])).toEqual([]);
      expect(looked).toEqual([]);
      expect(await goes(underWay, [file("a"), file("b"), file("c", "read")], J, [file("a"), file("b", "raw", "b now")])).toEqual(["b", "c"]);
      expect(await goes(underWay, [file("a")])).toEqual(["a"]);
      expect(looked).toEqual(["work/a work/b work/c", "work/a"]);
    });

    it("leaves a raw output out only where every step that has its job does, and counts it to one that keeps it", async () => {
      const folder = { [J]: [file("a"), file("b", "read")], [job(2)]: [file("c")] };
      const off = { keepRaw: false as const };
      for (const [steps, all, counted] of [
        [[step(1, [J], off), step(2, [J, job(2)])], ["a", "b"], [2]],
        [[step(1, [J, job(2)]), step(2, [J], off)], ["a", "b"], [1]],
        [[step(1, [J], off), step(2, [J, job(2)], off)], ["b"], [1]],
      ] as const) {
        const at = await kept([...steps], folder);
        expect(names(at)).toEqual(all);
        expect(at.steps.map((s) => s.step)).toEqual(counted);
        expect(at.given.get(J)!.raw).toBe(all.length === 2);
      }
    });

    it("is there no more where its job's folder has another of its name, which finds room", async () => {
      const now = inRoom(await kept(steps, { [J]: [file("a", "raw", "a now"), file("b", "read")] }, await left()), NONE, room(2));
      expect([names(now), now.records.get(J)!.left, now.noRoom]).toEqual([["a", "b"], undefined, null]);
    });
  });

  describe("a file changed in its folder since it was last saved", () => {
    const old = file("run.out", "read", "before", 100);
    const now = (deflated: number) => file("run.out", "read", "after", deflated);

    it("is kept as it is there, where that finds room - though only in the place of the one before", async () => {
      const at = await kept([step(1, [J])], { [J]: [now(100), file("a.tmp")] }, has([old]));
      const over = inRoom(at, NONE, room(1));
      expect([over.records.get(J)!.files.map((f) => f.sha256), out(over)]).toEqual([[now(100).sha256], ["a.tmp: no room"]]);
      expect(over.noRoom).toEqual(said({ files: 1 }));
      expect(over.listed.map((f) => f.sha256)).toEqual([now(100).sha256]);
    });

    it("finding none, leaves the one before in the file: neither lost, and said - and the same with the next save", async () => {
      const bytes = 300 + 2 * ENTRY_BYTES;
      const at = await kept([step(1, [J])], { [J]: [now(5000), file("a.tmp")] }, has([old]));
      const over = inRoom(at, NONE, room(ALL, bytes));
      expect(over.records.get(J)).toMatchObject({ files: [{ name: "work/a.tmp" }, { name: "work/run.out", sha256: old.sha256 }], left: [{ name: "work/run.out", size: 10000, why: "no room" }] });
      expect(over.appended).toEqual([{ sha256: file("a.tmp").sha256, job: J, name: "work/a.tmp" }, { sha256: old.sha256, job: J, name: "work/run.out", from: "/made/up/last.meno" }]);
      expect(over.listed.map((f) => f.sha256)).toEqual([file("a.tmp").sha256, old.sha256]);
      expect(over.noRoom).toEqual(said({ files: 1, earlier: 1, most: "bytes" }));
      expect([over.lost, clearableJobs(over)]).toEqual([[], []]);
      const again = inRoom(await kept([step(1, [J])], { [J]: [now(5000), file("a.tmp")] }, over.records), NONE, room(ALL, bytes));
      expect([again.records, again.noRoom, again.wasShort]).toEqual([over.records, over.noRoom, true]);
      // (and there is room for it: it alone, as ever)
      const wide = inRoom(await kept([step(1, [J])], { [J]: [now(5000), file("a.tmp")] }, over.records), NONE, room(ALL));
      expect([wide.noRoom, wide.records.get(J)!.left, names(wide)]).toEqual([null, undefined, ["run.out", "a.tmp"]]);
    });

    it("finding none, the one before none either: said as one that no job's folder has", async () => {
      const at = await kept([step(1, [J])], { [J]: [now(5000)] }, has([old]));
      const over = inRoom(at, NONE, room(ALL, 10));
      expect([names(over), out(over)]).toEqual([[], ["run.out: no room, gone"]]);
      expect(over.noRoom).toEqual(said({ files: 2, only: 1, most: "bytes" }));
      expect(over.onlyOut).toEqual([{ sha256: old.sha256, files: 1 }]);
      // (the one before by what it is known by: kept again with the next save, where that has room for it alone)
      expect(over.records.get(J)!.left).toEqual([{ name: "work/run.out", size: 200, why: "no room", gone: true, sha256: old.sha256, role: "read" }]);
      const next = inRoom(await kept([step(1, [J])], { [J]: [now(5000)] }, over.records), NONE, room(ALL, 100 + ENTRY_BYTES));
      expect([next.records.get(J)!.files.map((f) => f.sha256), out(next), next.noRoom]).toEqual([[old.sha256], ["run.out: no room"], said({ files: 1, earlier: 1, most: "bytes" })]);
    });

    it("gives back the room held for the one before to what found none for it", async () => {
      // ("gone.out" only the file has, and run.out as it was takes the room it would need, till run.out as it is now is in)
      const last = [file("run.out", "read", "before", 100), file("gone.out")];
      const at = await kept([step(1, [J])], { [J]: [{ ...now(10), size: 20 }] }, has(last));
      const over = inRoom(at, NONE, room(ALL, 110 + 2 * ENTRY_BYTES));
      expect([over.noRoom, names(over).sort()]).toEqual([null, ["gone.out", "run.out"]]);
    });

    it("lets go of one kept before of two names, or two jobs, only once both that are there now are in", async () => {
      const before = [file("a.out", "read", "same"), file("b.out", "read", "same")];
      const at = await kept([step(1, [J])], { [J]: [file("a.out", "read", "a now"), file("b.out", "read", "b now")] }, has(before));
      const both = inRoom(at, NONE, room(2));
      expect([names(both), out(both), both.noRoom]).toEqual([["a.out", "b.out"], [], null]);
      // (room for one: the one before of them stays, each kept as it was or as it is)
      const one = inRoom(at, NONE, room(1));
      expect(one.listed.map((f) => f.sha256)).toEqual([before[0].sha256]);
      expect([names(one), out(one), one.noRoom]).toEqual([["a.out", "b.out"], ["a.out: no room", "b.out: no room"], said({ files: 2, earlier: 2 })]);
    });

    it("holds no room for the one before where nothing waits for it: the file has it as another's, or has what is there now as its own", async () => {
      // (as it was, it is there now under another name)
      const moved = await kept([step(1, [J])], { [J]: [now(100), { ...old, name: "work/first.out" }] }, has([old]));
      expect(moved.older).toHaveLength(1);
      expect(inRoom(moved, NONE, room(2))).toBe(moved);
      // (what is there now is what a result on the page was read from)
      const read = await kept([step(1, [J])], { [J]: [now(100), file("x")] }, has([old]));
      expect(inRoom(read, new Set([now(100).sha256]), room(1))).toBe(read);
    });

    it("goes before one new there, where the one before is to be had from nowhere", async () => {
      const at = await jobsToKeep([step(1, [J])], async () => ({ files: [file("a.new", "read"), now(100)], unread: [] }), () => null, async (asked) => asked.map(() => null), () => 100, has([old]));
      const over = inRoom(at, NONE, room(1));
      expect([names(over), out(over)]).toEqual([["run.out"], ["a.new: no room"]]);
    });

    it("is sent from what the page holds of the one before, where Meno finds that nowhere", async () => {
      const at = await jobsToKeep([step(1, [J])], async () => ({ files: [now(5000)], unread: [] }), (sha) => (sha === old.sha256 ? new Uint8Array(3) : null), async (asked) => asked.map(() => null), () => 100, has([old]));
      expect([at.staged, at.pending]).toEqual([null, []]);
      const over = inRoom(at, NONE, room(ALL, 1000));
      expect(over.pending.map((p) => p.sha256)).toEqual([old.sha256]);
      expect(over.staged).toBeTruthy();
      expect(over.appended).toEqual([{ sha256: old.sha256, job: J, name: "work/run.out", staged: over.staged }]);
    });

    it("is not kept as it was where its step keeps no raw outputs, and it is one", async () => {
      const at = await kept([step(1, [J], { keepRaw: false })], { [J]: [file("a.tmp", "raw", "after")] }, has([file("a.tmp", "raw", "before")]));
      expect([at.older, names(at)]).toEqual([[], []]);
    });
  });

  describe("a job's folder with more in it than Meno looks at", () => {
    it("is said to hold more than are counted, and never as one that could not be read", async () => {
      const at = await kept([step(1, [J])], { [J]: many(10) }, new Map(), { more: true });
      expect(at.notHad).toBe(0);
      const over = inRoom(at, NONE, room(8));
      expect(over.noRoom).toEqual(said({ files: 2, more: true }));
      expect(jobFilesNoRoomSaid(over.noRoom, false)).toBe("Saved, but more than 2 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are in their jobs' folders.");
      expect(clearableJobs(over)).toEqual([]);
      // (all that were looked at finding room: said still, nothing asked, and its folder stays)
      const rest = inRoom(at, NONE, room(10));
      expect([rest.noRoom, clearableJobs(rest)]).toEqual([said({ more: true }), []]);
      expect(jobFilesNoRoomSaid(rest.noRoom, true)).toBe("Saved, but not every file of a step's job is in the file: its folder holds more than Meno looks through.");
      expect(roomAsk([step(1, [J])], rest, { files: 10, bytes: 0 }, 500)).toBeNull();
    });

    it("is asked for by name for what the file has of it: none there taken for one only the file has", async () => {
      const asked: string[][] = [];
      const was: ReadonlyMap<string, KeptJob> = new Map([[J, { job: J, files: has([file("far.out", "read")]).get(J)!.files, left: [{ name: "work/z", size: 200, why: "no room" as const }] }]]);
      await jobsToKeep([step(1, [J])], async (_, also) => (asked.push([...also]), { files: many(3), unread: [], more: true }), () => null, async (a) => a.map(() => null), () => 100, was);
      expect(asked).toEqual([["work/far.out", "work/z"]]);
    });

    it("says of a folder in it not looked through before nothing else: the rest of it may be among what was not looked at", async () => {
      const was: ReadonlyMap<string, KeptJob> = new Map([[J, { job: J, files: [], left: [{ name: "work/sub", size: 0, why: "not had" as const }] }]]);
      const files = [file("sub/a.tmp")];
      expect(out(await kept([step(1, [J])], { [J]: files }, was, { more: true }))).toEqual(["work: not had", "sub: not had"]);
      expect(out(await kept([step(1, [J])], { [J]: files }, was))).toEqual([]);
    });

    it("says nothing where its step keeps no raw outputs: what the job was given and read back is looked for by name, the rest left out by choice", async () => {
      const at = await kept([step(1, [J], { keepRaw: false })], { [J]: [file("in", "input"), ...many(3)] }, new Map(), { more: true });
      expect([inRoom(at, NONE, room(10)).noRoom, at.notHad, names(at), clearableJobs(at)]).toEqual([null, 0, ["in"], []]);
    });
  });

  it("records one there was no room for as not to be had once it is gone from its folder; and as it was where the folder is not here, or had it not then", async () => {
    const left = (gone?: true): ReadonlyMap<string, KeptJob> => new Map([[J, { job: J, files: [], left: [{ name: "work/a", size: 200, why: "no room" as const, ...(gone ? { gone } : {}) }] }]]);
    expect(out(await kept([step(1, [J])], { [J]: [file("b")] }, left()))).toEqual(["a: not had"]);
    expect(out(await kept([step(1, [J])], {}, left()))).toEqual(["a: no room"]);
    expect(out(await kept([step(1, [J])], { [J]: [file("a")] }, left()))).toEqual([]);
    const gone = await kept([step(1, [J])], { [J]: [file("b")] }, left(true));
    expect([out(gone), gone.wasShort, gone.wasGone]).toEqual([["a: no room, gone"], true, true]);
  });
});

describe("what a save asks and says of job files there is no room for", () => {
  const steps = [step(1, [J]), step(2, [job(2)], { keepRaw: false }), step(3, [job(3)], { kind: "conformers" })];
  const adding = [
    { step: 1, bytes: 900, files: 2 },
    { step: 2, bytes: 800, files: 90 },
    { step: 3, bytes: 100, files: 7 },
  ];
  const whole = { files: 10_004, bytes: 5000 };

  it("asks the first time, and the first time one goes that only the file saved over has; else only says so", () => {
    const ask = (was: { short?: true; gone?: true }, n: NoRoom | null, agreed?: number) => roomAsk(steps, { steps: adding, wasShort: !!was.short, wasGone: !!was.gone, noRoom: n }, whole, 500, agreed);
    expect(ask({}, null)).toBeNull();
    const n = said({ files: 4 });
    expect(ask({}, n)).toEqual({ ...whole, threshold: 500 * 2 ** 20, noRoom: n, steps: [{ ids: [3], name: "Conformers", bytes: 100, files: 7 }, { ids: [1], name: "Optimise 1", bytes: 900, files: 2 }] });
    expect(ask({}, { ...n, most: "bytes" })!.steps.map((s) => s.ids)).toEqual([[1], [3]]);
    expect(ask({ short: true }, n)).toBeNull();
    expect(ask({ short: true }, said({ files: 4, only: 1, going: 1 }))).not.toBeNull();
    expect(ask({ short: true, gone: true }, said({ files: 4, only: 1, going: 1 }))).toBeNull();
    // (one that another file has than the one saved over: that one stays as it is)
    expect(ask({ short: true }, said({ files: 4, only: 1 }))).toBeNull();
    // (agreed to for this save: asked again only where more would go)
    expect(ask({}, n, 0)).toBeNull();
    expect(ask({}, said({ files: 4, only: 2, going: 2 }), 2)).toBeNull();
    expect(ask({}, said({ files: 4, only: 3, going: 3 }), 2)).not.toBeNull();
  });

  it("says how many, why, where they are, what makes room, and what the file as it was is kept as", () => {
    expect(jobFilesNoRoomSaid(null, true)).toBeNull();
    expect(jobFilesNoRoomSaid(said({ files: 104 }), true)).toBe("Saved, but 104 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are in their jobs' folders. Don't keep raw outputs on a step makes room.");
    expect(jobFilesNoRoomSaid(said({ files: 1, most: "bytes" }), false)).toBe("Saved, but 1 file of a step's job is not in the file: a workspace file Meno can open again holds at most 1.0 GB. It is in its job's folder.");
    expect(jobFilesNoRoomSaid(said({ files: 1, only: 1, going: 1 }), false, "Route.meno.bak")).toBe(
      "Saved, but 1 file of a step's job is not in the file: a workspace file keeps at most 10,000 files. It is no longer to be had from its job's folder. The file as it was is kept beside it as Route.meno.bak.",
    );
    expect(jobFilesNoRoomSaid(said({ files: 1, earlier: 1 }), false)).toContain("It is in its job's folder. It changed since it was last saved: the file keeps the earlier one.");
    expect(jobFilesNoRoomSaid(said({ files: 9, earlier: 1 }), false)).toContain("1 of them changed since it was last saved: the file keeps the earlier one.");
    expect(jobFilesNoRoomSaid(said({ files: 9, earlier: 2 }), false)).toContain("2 of them changed since they were last saved: the file keeps the earlier ones.");
    expect([1, 3, 4].map((only) => noRoomWhere(said({ files: 4, only })))).toEqual([
      "1 of them is no longer to be had from a job's folder; the rest are in theirs.",
      "3 of them are no longer to be had from a job's folder; the rest are in theirs.",
      "They are no longer to be had from their jobs' folders.",
    ]);
  });
});

describe("a workspace's file with no room for its steps' job files", () => {
  const state = (more: object = {}) => ({ model: { atoms: [], bonds: [] }, arrows: [], pluses: [], captions: [], molecules3d: [], turns3d: {}, frames3d: {}, lists3d: {}, aromaticEnabled: false, aromaticRings: {}, ...more }) as unknown as Parameters<typeof workspaceFile>[0];
  const steps = [step(1, [J])];
  /** What the file, as the page writes it, says it keeps of the job. */
  const record = (bytes: Uint8Array) => (JSON.parse(readMenoFile(bytes).workspace) as { steps: WorkflowStep[] }).steps[0].ran!.kept![0];

  it("counts its own files first: a text on the page is kept, and one job file the fewer - and the record written says what was left out", async () => {
    const texts = [{ id: 1, name: "notes.txt", text: "made up", x: 0, y: 0 }];
    const jobs = await kept(steps, { [J]: many(3) });
    const made = await workspaceFile(state({ steps, texts }), jobs, { most: room(3) });
    expect(made.whole.files).toBe(4);
    expect(made.jobs!.noRoom).toEqual(said({ files: 1 }));
    expect(readMenoFile(made.bytes).files.map((f) => f.name)).toEqual(["notes.txt", "work/x00000", "work/x00001"]);
    expect(record(made.bytes).left).toEqual([{ name: "work/x00002", size: 200, why: "no room" }]);
    // (read back as it was written; and that no folder had it, where that is said)
    const back = (more: object = {}) => {
      const written = JSON.parse(readMenoFile(made.bytes).workspace) as { steps: WorkflowStep[] };
      Object.assign(written.steps[0].ran!.kept![0].left![0], more);
      return readWorkflow(written)!.steps[0].ran!.kept![0].left;
    };
    expect(back()).toEqual([{ name: "work/x00002", size: 200, why: "no room" }]);
    expect(back({ gone: true })).toEqual([{ name: "work/x00002", size: 200, why: "no room", gone: true }]);
    expect(back({ gone: "yes" })).toEqual(back());
    // (and by what it is known then, whole or not at all)
    const known = { gone: true, sha256: "a".repeat(64), role: "raw" };
    expect(back(known)).toEqual([{ name: "work/x00002", size: 200, why: "no room", ...known }]);
    for (const more of [{ sha256: "a" }, { role: "other" }, { role: undefined }]) expect(back({ ...known, ...more })).toEqual(back({ gone: true }));
    expect(back({ sha256: known.sha256, role: "raw" })).toEqual(back());
  });

  it("keeps the output a result was read from where there is no room for any job's file: it is the workspace's own, and counted once", async () => {
    const output = "made-up output of a made-up program";
    const result = { ...file("job.out", "read", output), size: output.length };
    const molecule = { id: 1, atoms: [], bonds: [], at: { x: 0, y: 0 }, calc: { source: { sha256: result.sha256, name: "job.out", path: "/made/up/job.out" } } };
    const jobs = await kept(steps, { [J]: [result, file("a.tmp")] });
    const made = await workspaceFile(state({ steps, molecules3d: [molecule] }), jobs, { target: "/made/up/new.meno", most: room(1), where: async (_t, _s, _p, asked) => ({ found: asked.map(() => ({ at: true as const, size: output.length, packed: output.length })), holds: false }) });
    expect(made.notKept).toEqual([]);
    expect(made.appended.map((a) => a.sha256)).toEqual([result.sha256]);
    expect(made.whole.files).toBe(2);
    expect(record(made.bytes)).toMatchObject({ files: [{ name: "work/job.out" }], left: [{ name: "work/a.tmp", why: "no room" }] });
  });

  it("fills a file to a little less than the most it may come to, what its job files come to being only about known; and to its last file", () => {
    expect(MOST_COUNTED.files).toBe(MOST_FILES);
    expect(MOST_WORKSPACE_FILE - MOST_COUNTED.bytes).toBe(2 ** 20);
  });

  it("leaves none out where the workspace's own files alone are past the most: that would not help", async () => {
    const jobs = await kept(steps, { [J]: many(3) });
    const made = await workspaceFile(state({ steps }), jobs, { most: room(10, 10) });
    expect(made.jobs!.noRoom).toBeNull();
    // (and with room for its own and one of theirs: that one)
    const own = (await workspaceFile(state({ steps }), jobs)).bytes.length;
    const fits = await workspaceFile(state({ steps }), jobs, { most: room(10, own + 100 + ENTRY_BYTES) });
    expect(fits.jobs!.listed).toHaveLength(1);
    expect(fits.whole.bytes).toBe(own + 3 * (100 + ENTRY_BYTES));
  });
});
