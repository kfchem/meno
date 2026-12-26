import { describe, expect, it } from "vitest";
import { readWorkflow } from "./saved";

/** A workflow of one step, running the jobs given, as a file keeps it. */
const running = (ids: string[]) => ({
  sets: [],
  steps: [{ id: 1, kind: "optimise", x: 0, y: 0, by: "tightbind", running: { at: 1, input: "k", options: {}, jobs: ids.map((id) => ({ id, entries: [0], reads: [] })) } }],
  wires: [],
});

describe("a running step's jobs, as a file keeps them", () => {
  it("are taken up by their ids as Meno names them - its label, path-safe, and eight hex - or as it did, a UUID", () => {
    const ids = ["water-optimise-3f9a2c1d", "a-render-0011aabb", "4f1c2a9e-0b7d-4e55-9a3c-2f8e1d6b7a10"];
    expect(readWorkflow(running(ids))!.steps[0].running!.jobs.map((j) => j.id)).toEqual(ids);
    // (anything else is no job of Meno's: a path, capitals, a hyphen at either end or two together)
    for (const bad of ["../water-3f9a2c1d", "Water-3f9a2c1d", "water--x-3f9a2c1d", "-water-3f9a2c1d", "water-3F9A2C1D", "water optimise-3f9a2c1d"])
      expect(readWorkflow(running([bad]))!.steps[0].running).toBeUndefined();
  });
});

describe("how a run's jobs ended, as a file keeps them", () => {
  const job = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const statesOf = (states: unknown, jobs = [job(1), job(2), job(3)]) =>
    readWorkflow({ sets: [], wires: [], steps: [{ id: 1, kind: "optimise", by: "tightbind", x: 0, y: 0, ran: { at: 1, ok: false, said: "", input: "", jobs, states } }] })!.steps[0].ran!.states;

  it("reads one for each job, each a job's state - and anything else as none", () => {
    expect(statesOf(["done", "failed", "gone"])).toEqual(["done", "failed", "gone"]);
    // (one too few, one too many: none - one out of place would say a job's state of another)
    expect(statesOf(["done", "failed"])).toBeUndefined();
    expect(statesOf(["done", "failed", "done", "done"])).toBeUndefined();
    // (a state no job has, or not a word at all: none)
    expect(statesOf(["done", "exploded", "failed"])).toBeUndefined();
    expect(statesOf(["done", 3, "failed"])).toBeUndefined();
    expect(statesOf("done")).toBeUndefined();
    // (a run of one job keeps none)
    expect(statesOf(["done"], [job(1)])).toBeUndefined();
  });
});

describe("the files kept of a run's jobs, as a file keeps them", () => {
  const JOB = "00000000-0000-4000-8000-000000000001";
  const namesOf = (names: string[]) =>
    readWorkflow({
      sets: [],
      wires: [],
      steps: [{ id: 1, kind: "optimise", by: "tightbind", x: 0, y: 0, ran: { at: 1, ok: true, said: "", input: "", jobs: [JOB], kept: [{ job: JOB, files: names.map((name) => ({ name, sha256: "a".repeat(64), size: 1, role: "raw" })) }] } }],
    })!.steps[0].ran!.kept![0].files.map((f) => f.name);

  it("are read back whatever their names, as long as a path may be: none dropped from the record, and so from the next save", () => {
    // (folders of long names one in another, past what Windows took once; a name of two lines, as Linux and macOS allow; three dots)
    const names = ["log.txt", "work/run.out", `work/${"a scan of a dihedral angle/".repeat(9)}run.out`, `work/${"a".repeat(4096)}`, "work/two\nlines.out", "work/two\u2028lines.out", "work/...", "work/a..b/.hidden"];
    expect(namesOf(names)).toEqual(names);
  });

  it("are none outside the job's folder, nor by another way of writing it", () => {
    expect(namesOf(["job.json", "work/", "work/../job.json", "work/a/../../job.json", "work/two\nlines/../../job.json", "work/a\\..\\..\\job.json", "work/..", "work/a/.", "work//etc/passwd", "work/c:run.out", `work/${"a".repeat(4097)}`])).toEqual([]);
  });

  const notesOf = (left: object[]) =>
    readWorkflow({
      sets: [],
      wires: [],
      steps: [{ id: 1, kind: "optimise", by: "tightbind", x: 0, y: 0, ran: { at: 1, ok: true, said: "", input: "", jobs: [JOB], kept: [{ job: JOB, files: [], left }] } }],
    })!.steps[0].ran!.kept![0].left;

  it("come back with every note of what was not kept: the work folder itself, a folder in it, and a file by the nearest text to a name no file can have", () => {
    const names = ["work", "work/scan", "work/run.out", "log.txt", "after.txt", "work/c:run.out", "work/../run.out", "work/a/./run.out", `work/${"a".repeat(5000)}`];
    const left = names.map((name) => ({ name, size: 0, why: "not had" }));
    expect(notesOf(left)).toEqual(left);
    expect(notesOf(["raw", "no room"].map((why) => ({ name: "work", size: 0, why })))).toEqual(["raw", "no room"].map((why) => ({ name: "work", size: 0, why })));
    // (of a job's folder alone, and with no more said of a name no file can have than that it was not had: nothing is looked for by it)
    expect(notesOf(["job.json", "work/", "works", "", "../run.out"].map((name) => ({ name, size: 0, why: "not had" })))).toBeUndefined();
    const gone = { size: 3, why: "not had", gone: true, sha256: "a".repeat(64), role: "read" };
    expect(notesOf([{ name: "work/run.out", ...gone }, { name: "work/../run.out", ...gone }])).toEqual([{ name: "work/run.out", ...gone }, { name: "work/../run.out", size: 3, why: "not had", gone: true }]);
  });
});
