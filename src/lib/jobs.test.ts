import { beforeEach, describe, expect, it, vi } from "vitest";

/** A job's backend, as the test has it: its states in turn, and its log growing. */
const backend = { states: [] as string[], log: "", asked: [] as { cmd: string; args: unknown }[] };

vi.mock("@tauri-apps/api/core", () => ({
  invoke: async (cmd: string, args: { from?: number }) => {
    backend.asked.push({ cmd, args });
    if (cmd === "job_state") {
      const state = backend.states.length > 1 ? backend.states.shift()! : backend.states[0];
      // (the program says a little more each time it is looked at)
      backend.log += `${state}\n`;
      return { id: "j", plugin: "tightbind", program: "tightbind", state, created: 1 };
    }
    if (cmd === "job_log") {
      // (four bytes at most at once: a long log comes in pieces)
      const from = args.from ?? 0;
      const text = backend.log.slice(from, from + 4);
      return { text, next: from + text.length };
    }
    return undefined;
  },
}));

import { appsJobs } from "../test/appsJobs";
import { coresCountedSaid, finished, processesOf, quietFor, quietSaid, quietShort, followJob, keptText, liveJobsOf, runningOf, threadsOf, pageThreadsOf, MOST_THREADS, limitsOf, overLimits, startJob, stopJobsAndWait, type Job } from "./jobs";

appsJobs();

describe("jobs", () => {
  beforeEach(() => {
    backend.states = [];
    backend.log = "";
    backend.asked = [];
  });

  it("says which states are over", () => {
    expect(["waiting", "running"].map((s) => finished(s as never))).toEqual([false, false]);
    expect(["done", "failed", "stopped", "gone"].every((s) => finished(s as never))).toBe(true);
  });

  it("gives one job all the cores jobs may use unless Settings says otherwise", () => {
    expect(runningOf({}, 8)).toEqual({ cores: 8 });
    expect(runningOf({ cores: 2 }, 8)).toEqual({ cores: 2 });
    expect(runningOf({ coresAll: 6 }, 8)).toEqual({ cores: 6 });
    // never more than jobs may use, nor than the computer has
    expect(runningOf({ cores: 7, coresAll: 4 }, 8)).toEqual({ cores: 4 });
    expect(runningOf({ cores: 32 }, 8)).toEqual({ cores: 8 });
  });

  it("gives a conformer search the threads one job would have: Settings' cores, or all that jobs may use, the share of searches side by side, never over what a plugin accepts", () => {
    expect(threadsOf({}, 8)).toBe(8);
    expect(threadsOf({ cores: 2 }, 8)).toBe(2);
    expect(threadsOf({ coresAll: 6 }, 8)).toBe(6);
    expect(threadsOf({ cores: 7, coresAll: 4 }, 8)).toBe(4);
    expect(threadsOf({}, 28, 4)).toBe(7);
    expect(threadsOf({}, 1)).toBe(1);
    expect(MOST_THREADS).toBe(1024);
    expect(threadsOf({}, 4096)).toBe(MOST_THREADS);
  });

  it("gives a search made on the page all but one of them where Settings sets no number, at least one - the chemist's number as it is", () => {
    expect(pageThreadsOf({}, 8)).toBe(7);
    expect(pageThreadsOf({ coresAll: 6 }, 8)).toBe(5);
    expect(pageThreadsOf({}, 1)).toBe(1);
    expect(pageThreadsOf({ cores: 8 }, 8)).toBe(8);
    expect(pageThreadsOf({ cores: 2 }, 8)).toBe(2);
    expect(pageThreadsOf({ cores: 7, coresAll: 4 }, 8)).toBe(4);
  });

  it("shares the cores jobs may use among a step's jobs where Settings sets none: all for one, one each for as many as there are cores", () => {
    expect(runningOf({}, 28, 1)).toEqual({ cores: 28 });
    expect(runningOf({}, 28, 2)).toEqual({ cores: 14 });
    expect(runningOf({}, 28, 19)).toEqual({ cores: 1 });
    expect(runningOf({}, 28, 588)).toEqual({ cores: 1 });
    // (shared within what jobs may use; none left over counted twice)
    expect(runningOf({ coresAll: 16 }, 32, 3)).toEqual({ cores: 5 });
    // (set: taken as it is, whatever the jobs)
    expect(runningOf({ cores: 4 }, 28, 588)).toEqual({ cores: 4 });
    expect(runningOf({ cores: 28 }, 28, 2)).toEqual({ cores: 28 });
    // (no jobs said: as one)
    expect(runningOf({}, 28, 0)).toEqual({ cores: 28 });
  });

  it("says how cores are counted where each physical core runs more than one thread - and nothing where each runs one", () => {
    expect(coresCountedSaid({ cores: 32, physical: 16 })).toBe("Cores here are logical: this computer has 16 physical cores with 2 threads each, 32 in all. A program that runs as separate processes uses 2 of them for each process.");
    // (as the queue counts a process - rounded up - where the threads are not even: some cores of one, some of two)
    expect(coresCountedSaid({ cores: 32, physical: 24 })).toBe("Cores here are logical: this computer has 24 physical cores and 32 threads. A program that runs as separate processes uses 2 of them for each process.");
    expect(coresCountedSaid({ cores: 20, physical: 14 })).toBe("Cores here are logical: this computer has 14 physical cores and 20 threads. A program that runs as separate processes uses 2 of them for each process.");
    expect(coresCountedSaid({ cores: 10, physical: 10 })).toBeNull();
    // (its physical cores not told: nothing said)
    expect(coresCountedSaid({ cores: 8 })).toBeNull();
  });

  it("gives a program running as processes as many as fit in its cores, two threads to a physical core where it runs two", () => {
    // (16 physical cores, 32 threads: 28 cores are 14 processes - 28 as the queue counts them - never 16, which it counts as 32)
    expect(processesOf(28, { cores: 32, physical: 16 })).toBe(14);
    expect(processesOf(32, { cores: 32, physical: 16 })).toBe(16);
    expect(processesOf(3, { cores: 32, physical: 16 })).toBe(1);
    // (one, however few: a process takes a whole core)
    expect(processesOf(1, { cores: 32, physical: 16 })).toBe(1);
    // (one thread to each core: one process to each, never past the physical cores)
    expect(processesOf(8, { cores: 10, physical: 10 })).toBe(8);
    expect(processesOf(12, { cores: 10, physical: 10 })).toBe(10);
    // (24 physical cores and 32 threads: two to each as the queue counts it)
    expect(processesOf(28, { cores: 32, physical: 24 })).toBe(14);
    // (physical cores not told: one to each core)
    expect(processesOf(6, { cores: 8 })).toBe(6);
  });

  it("lets jobs use all the computer's cores and three quarters of its memory, unless Settings says otherwise - never more than it has", () => {
    const computer = { cores: 10, memory: 32 * 1024 };
    expect(limitsOf({}, computer)).toEqual({ cores: 10, memory: 24 * 1024 });
    expect(limitsOf({ coresAll: 4, memoryAll: 8 * 1024 }, computer)).toEqual({ cores: 4, memory: 8 * 1024 });
    expect(limitsOf({ coresAll: 64, memoryAll: 64 * 1024 }, computer)).toEqual({ cores: 10, memory: 32 * 1024 });
    // (its memory not told: as Settings says, and none said, none counted)
    expect(limitsOf({}, { cores: 4, memory: 0 })).toEqual({ cores: 4, memory: 0 });
  });

  it("says where a step's jobs ask for more memory than jobs may use: nothing else that declares memory runs beside one", () => {
    const limits = { memory: 24 * 1024 };
    expect(overLimits([{ memory: 12000 }, {}], limits)).toBeNull();
    expect(overLimits([{ memory: 30 * 1024 }, { memory: 12000 }], limits)).toBe("1 job asks for more memory (30.0 GB) than jobs may use (24.0 GB): nothing else that declares memory runs beside it");
    expect(overLimits([{ memory: 30 * 1024 }, { memory: 28 * 1024 }], limits)).toBe("2 jobs ask for more memory (30.0 GB) than jobs may use (24.0 GB): nothing else that declares memory runs beside each");
    // (no limit on memory: nothing to say)
    expect(overLimits([{ memory: 30 * 1024 }], { memory: 0 })).toBeNull();
  });

  it("asks for a job as the backend takes it", async () => {
    await startJob({ plugin: "tightbind", program: "tightbind", args: ["in.xyz"], files: [{ name: "in.xyz", text: "1\n\nH 0 0 0\n" }], cores: 4, memory: 2000 });
    expect(backend.asked[0]).toEqual({
      cmd: "job_start",
      args: { payload: { plugin: "tightbind", program: "tightbind", args: ["in.xyz"], files: [{ name: "in.xyz", text: "1\n\nH 0 0 0\n" }], cores: 4, memory: 2000 } },
    });
  });

  it("follows a job's log and state until it has finished and everything it said is read", async () => {
    backend.states = ["waiting", "running", "running", "done"];
    const said: string[] = [];
    const states: string[] = [];
    const { done } = followJob("j", { log: (t) => said.push(t), state: (j) => states.push(j.state) }, 0);
    expect((await done).state).toBe("done");
    expect(said.join("")).toBe("waiting\nrunning\nrunning\ndone\n");
    // each state once, as it changed
    expect(states).toEqual(["waiting", "running", "done"]);
  });

  it("stops following when asked", async () => {
    backend.states = ["running"];
    const following = followJob("j", {}, 0);
    following.stop();
    expect((await following.done).state).toBe("running");
  });
});

describe("a plugin's jobs, as it is taken away", () => {
  const job = (id: string, plugin: string, state: Job["state"]): Job => ({ id, plugin, program: "p", state, created: 1 });

  it("knows those that wait or run, of that plugin alone", async () => {
    const list = async () => [job("a", "tightbind", "running"), job("b", "tightbind", "waiting"), job("c", "tightbind", "done"), job("d", "quanta", "running")];
    expect((await liveJobsOf("tightbind", list)).map((j) => j.id)).toEqual(["a", "b"]);
  });

  it("stops them, and waits until each has ended - or a while at most", async () => {
    const asked: string[] = [];
    let looks = 0;
    const look = async (id: string) => job(id, "tightbind", id === "a" && ++looks < 3 ? "running" : "stopped");
    const pauses: number[] = [];
    await stopJobsAndWait(["a", "b"], { stop: async (id) => void asked.push(id), look, pause: async (ms) => void pauses.push(ms) });
    expect(asked).toEqual(["a", "b"]);
    // (a looked at until it stopped; b ended at once)
    expect(looks).toBe(3);
    expect(pauses).toEqual([250, 250]);
    // (one that never ends: waited for no longer than said; one whose stop or look fails, taken as ended)
    let waited = 0;
    await stopJobsAndWait(["x"], { stop: async () => {}, look: async (id) => job(id, "tightbind", "running"), pause: async () => void waited++, most: 1000 });
    expect(waited).toBe(4);
    await stopJobsAndWait(["y"], { stop: () => Promise.reject(new Error("no")), look: () => Promise.reject(new Error("gone")), pause: async () => {} });
  });
});

describe("the finished jobs' files, as Settings says them", () => {
  it("says how many, and how much they hold where that is known", () => {
    expect(keptText(0, 0)).toBe("None");
    expect(keptText(1, 4_200_000)).toBe("1 job, 4 MB");
    expect(keptText(2, 1000)).toBe("2 jobs, 1 MB");
    expect(keptText(12, 1_430_000_000)).toBe("12 jobs, 1.4 GB");
    expect(keptText(3, null)).toBe("3 jobs");
  });
});

describe("a running job that has written nothing for long", () => {
  const MIN = 60_000;
  it("is said quiet, in whole minutes, once that is as long as Settings says or longer - running alone, and only where it said when it wrote", () => {
    const now = 1_000_000_000;
    expect(quietFor({ state: "running", lastWritten: now - 47.9 * MIN }, now, 30)).toBe(47);
    expect(quietFor({ state: "running", lastWritten: now - 30 * MIN }, now, 30)).toBe(30);
    expect(quietFor({ state: "running", lastWritten: now - 29.9 * MIN }, now, 30)).toBeNull();
    expect(quietFor({ state: "running" }, now, 30)).toBeNull();
    expect(quietFor({ state: "waiting", lastWritten: now - 99 * MIN }, now, 30)).toBeNull();
    expect(quietFor({ state: "done", lastWritten: now - 99 * MIN }, now, 30)).toBeNull();
    expect(quietFor(undefined, now, 30)).toBeNull();
  });

  it("says how long in minutes, and in hours and minutes from two hours", () => {
    expect([quietSaid(47), quietSaid(119), quietSaid(125), quietSaid(24 * 60)]).toEqual(["no output for 47 min", "no output for 119 min", "no output for 2 h 5 min", "no output for 24 h 0 min"]);
    expect([quietShort(47), quietShort(125)]).toEqual(["quiet 47 min", "quiet 2 h 5 min"]);
  });
});
