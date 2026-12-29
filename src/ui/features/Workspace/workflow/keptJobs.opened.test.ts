import { beforeEach, describe, expect, it, vi } from "vitest";
import * as v8 from "node:v8";
import * as vm from "node:vm";
import { holdOutputsOf, heldOutput } from "../../../../lib/calc/asks";
import { sha256Hex } from "../../../../lib/binary/sha256";
import { JOB_FILE_MEDIA, menoFileBytes, readMenoFile } from "../../../../lib/doc/menoFile";
import { workspaceOfFile } from "../../../views/openFile";
import { dropNotedSources, findJobFiles, heldJobFile, heldJobPacked, heldJobPlaces, heldJobSource, holdJobFilesOf, jobFileBack, jobsToKeep, keptLogOf, noteJobFilesSaved } from "./keptJobs";
import { appsDocuments } from "../../../../test/appsFiles";
import { appsJobs } from "../../../../test/appsJobs";

appsDocuments();
appsJobs();

// The job files of a workspace opened, had from the copy Meno makes of its file (docs/FILE-IO.md, *A step's jobs*),
// and written back out from wherever they are. Meno's backend stood in for, as src-tauri openedcopy.rs and
// keptjobs.rs answer: the files on the disk, each holding job files by their SHA-256; those written back out.
const disk = new Map<string, { size: number; mtime: number; holds: string[] }>();
/** Done as Meno has looked for job files and before it answers. */
let looked: (() => Promise<unknown>) | null = null;
const back = new Map<string, string>();
const calls: { cmd: string; from?: string; via?: string; sent?: number }[] = [];
let copies = true;
const plain = (p: string) => p.replace(/\.bak$/, "");
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => true,
  invoke: async (cmd: string, args: unknown, options?: { headers: Record<string, string> }) => {
    if (cmd === "file_now") {
      const f = disk.get((args as { path: string }).path);
      return f ? { size: f.size, mtime: f.mtime } : null;
    }
    if (cmd === "opened_kept") {
      const a = args as { path: string; size: number; mtime: number; files: { sha256: string }[] };
      const f = disk.get(a.path);
      calls.push({ cmd, from: a.path });
      if (!copies || !f || f.size !== a.size || f.mtime !== a.mtime || !a.files.every((x) => f.holds.includes(x.sha256))) throw new Error("no copy");
      const copy = `/data/opened/${calls.length}.meno`;
      disk.set(copy, { ...f });
      return copy;
    }
    if (cmd === "job_files_where") {
      const a = args as { target: string; asked: { sha256: string; name: string; from: string[] }[] };
      calls.push({ cmd });
      const found = a.asked.map((x) => {
        for (const p of [...x.from, a.target, `${a.target}.bak`]) if (disk.get(p)?.holds.includes(x.sha256)) return { from: p, ...(p.endsWith(".bak") ? { via: plain(p) } : {}) };
        return back.get(x.name) === x.sha256 ? {} : null;
      });
      const then = looked;
      looked = null;
      await then?.();
      return found;
    }
    if (cmd === "job_write_back") {
      const h = options!.headers;
      const from = h.from && decodeURIComponent(h.from);
      calls.push({ cmd, ...(from ? { from } : { sent: (args as Uint8Array).length }), ...(h.via ? { via: decodeURIComponent(h.via) } : {}) });
      if (back.has(h.name)) return { work: "/data/jobs-kept/j/work", differs: back.get(h.name) !== h.sha256 };
      if (from ? !disk.get(from)?.holds.includes(h.sha256) : sha256Hex(args as Uint8Array) !== h.sha256) throw new Error("it is not there");
      back.set(h.name, h.sha256);
      return { work: "/data/jobs-kept/j/work", differs: false };
    }
    return null;
  },
}));
vi.mock("@tauri-apps/plugin-fs", () => ({ readTextFile: async (p: string) => `read from ${p}`, readFile: async () => new Uint8Array() }));

const JOB = "0b6f5c1e-0000-4000-8000-0000000000a1";
let made = 0;
/** A workspace's file at `path` on the disk, holding a made-up output of a job: its bytes, and that output's SHA-256 - `more` before it in the file. */
function saved(path: string, more: { name: string; media: string; data: Uint8Array }[] = []) {
  const data = new TextEncoder().encode(`made-up output ${++made}\n`.repeat(500));
  const sha256 = sha256Hex(data);
  const bytes = menoFileBytes("{}", [...more.map((m) => ({ ...m, sha256: sha256Hex(m.data) })), { sha256, name: "work/job.out", media: JOB_FILE_MEDIA, data }]);
  const was = { path, size: bytes.length, mtime: 1 };
  disk.set(path, { size: was.size, mtime: 1, holds: [...more.map((m) => sha256Hex(m.data)), sha256] });
  return { data, sha256, bytes, was, entry: { name: "work/job.out", sha256, size: data.length, role: "read" as const } };
}

beforeEach(() => {
  disk.clear();
  back.clear();
  calls.length = 0;
  copies = true;
  looked = null;
});

/** A step whose job's files the workspace opened keeps, its folder not here. */
const stepOf = (files: { name: string; sha256: string; size: number; role: "read" | "raw" | "log" }[]) => ({ id: 1, kind: "optimise" as const, x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs: [JOB], kept: [{ job: JOB, files }] } });

describe("the job files of a workspace opened, once Meno has a copy of its file", () => {
  it("are held by the page no more, and had from the copy whatever becomes of the file opened", async () => {
    const f = saved("/w/study.meno");
    const had = holdJobFilesOf(readMenoFile(f.bytes), f.was);
    // (until the copy is there, the page's)
    expect(heldJobFile(f.sha256)).toEqual(f.data);
    expect(await had).toBe(true);
    expect(heldJobFile(f.sha256)).toBeNull();
    expect(await heldJobSource(f.sha256)).toBe("/w/study.meno");
    const copy = heldJobPlaces(f.sha256)[1];
    expect(copy).toMatch(/^\/data\/opened\//);
    // (thrown away: from the copy - where a save looks for it, and Show files reads it)
    disk.delete("/w/study.meno");
    expect(await heldJobSource(f.sha256)).toBe(copy);
    expect(await findJobFiles("/w/new.meno", null, false)([{ sha256: f.sha256, job: JOB, name: "work/job.out", size: f.data.length }])).toEqual([{ from: copy }]);
    // (and after a save elsewhere, still one of the places looked in)
    disk.set("/w/new.meno", { size: 5, mtime: 9, holds: [f.sha256] });
    await noteJobFilesSaved("/w/new.meno", { listed: [{ sha256: f.sha256, name: "work/job.out", media: JOB_FILE_MEDIA, size: f.data.length }], packed: new Map() });
    expect(heldJobPlaces(f.sha256)).toEqual(["/w/new.meno", "/w/study.meno", copy]);
    expect(heldJobPacked(f.sha256)).toBeGreaterThan(0);
  });

  it("are held by the page as before where no copy is made", async () => {
    copies = false;
    const f = saved("/w/full-disk.meno");
    expect(await holdJobFilesOf(readMenoFile(f.bytes), f.was)).toBe(false);
    disk.delete("/w/full-disk.meno");
    expect(await heldJobSource(f.sha256)).toBeNull();
    expect(heldJobFile(f.sha256)).toEqual(f.data);
    // (nor is one asked for where the file came without its place)
    const g = saved("/w/dropped.meno");
    calls.length = 0;
    expect(await holdJobFilesOf(readMenoFile(g.bytes))).toBe(false);
    expect(calls).toEqual([]);
    expect(heldJobFile(g.sha256)).toEqual(g.data);
  });

  it("are copied once: the file opened again, though written since, needs no other copy for the same job files", async () => {
    const f = saved("/w/again.meno");
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    expect(await holdJobFilesOf(readMenoFile(f.bytes), { ...f.was, mtime: 2 })).toBe(true);
    expect(calls.filter((c) => c.cmd === "opened_kept")).toHaveLength(1);
    expect(heldJobFile(f.sha256)).toBeNull();
  });

  it("leave the page holding nothing of the file but its outputs and pictures - and all of it where no copy is made", async () => {
    v8.setFlagsFromString("--expose_gc");
    const gc = vm.runInNewContext("gc") as () => void;
    const text = "a made-up output its molecules were read from\n".repeat(100);
    const output = { name: "a.out", media: "text/plain", data: new TextEncoder().encode(text) };
    /** (not among the names this project's TypeScript knows) */
    type Weak = { deref(): object | undefined };
    const { WeakRef } = globalThis as unknown as { WeakRef: new (of: object) => Weak };
    /** Opens one, and gives only what becomes of its bytes. */
    const opened = (path: string) => {
      const f = saved(path, [output, { name: "a.pdf", media: "application/pdf", data: new TextEncoder().encode(`a made-up page of ${path}`) }]);
      const bytes = f.bytes.slice();
      expect(workspaceOfFile(bytes, "a.meno", f.was)).toBe("{}");
      return new WeakRef(bytes.buffer);
    };
    const gone = async (ref: Weak) => {
      for (let k = 0; k < 20 && ref.deref(); k++) {
        await new Promise((r) => setTimeout(r, 5));
        gc();
      }
      return !ref.deref();
    };
    expect(await gone(opened("/w/large.meno"))).toBe(true);
    // (its output read still, from what was left of it)
    expect(await heldOutput(sha256Hex(output.data))).toEqual({ name: "a.out", text });
    // (no copy made: held, so that nothing is lost)
    copies = false;
    expect(await gone(opened("/w/larger.meno"))).toBe(false);
  });

  it("are looked for in the copy again after one read of it failed", async () => {
    const f = saved("/w/twice.meno");
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    disk.delete("/w/twice.meno");
    const copy = (await heldJobSource(f.sha256))!;
    const one = { sha256: f.sha256, job: JOB, name: "work/job.out", from: copy };
    expect(dropNotedSources(`work/job.out could not be kept: ${copy.split("/").pop()} could not be read: Access is denied. (os error 5)`, [one])).toBe(true);
    expect(await heldJobSource(f.sha256)).toBe(copy);
    expect(heldJobPlaces(f.sha256)).toContain(copy);
  });

  it("are had from the copy too where the file lists one as the output its molecules were read from", async () => {
    // (one file, by its SHA-256, listed once: as the text - an output of the file, and a job's)
    const text = { name: "job.out", media: "text/plain", data: new TextEncoder().encode("a made-up output, read into the page\n".repeat(50)) };
    const f = saved("/w/read.meno", [text]);
    const sha256 = sha256Hex(text.data);
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    disk.delete("/w/read.meno");
    const step = stepOf([{ name: "work/job.out", sha256, size: text.data.length, role: "read" }, { ...f.entry, name: "work/job.tmp" }]);
    const kept = await jobsToKeep([step], async () => null, undefined, findJobFiles("/w/elsewhere.meno", null, false));
    expect([kept.notHad, kept.staged]).toEqual([0, null]);
    expect(kept.appended.map((a) => a.from)).toEqual([await heldJobSource(sha256), await heldJobSource(sha256)]);
    expect(kept.records.get(JOB)!.left).toBeUndefined();
  });

  it("are had from the copy too where one is a picture put on the page", async () => {
    // (one file, listed once: as the picture)
    const picture = { name: "plot.png", media: "image/png", data: new TextEncoder().encode("a made-up picture\n".repeat(20)) };
    const f = saved("/w/plot.meno", [picture]);
    const plot = { name: "work/plot.png", sha256: sha256Hex(picture.data), size: picture.data.length, role: "raw" as const };
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    disk.delete("/w/plot.meno");
    const kept = await jobsToKeep([stepOf([f.entry, plot])], async () => null, undefined, findJobFiles("/w/elsewhere.meno", null, false));
    expect([kept.notHad, kept.lost]).toEqual([0, []]);
    expect(kept.records.get(JOB)).toEqual({ job: JOB, files: [f.entry, plot] });
    expect(await jobFileBack(JOB, plot)).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
  });

  it("are held by the page still where one alone is new to it, listed as a PDF, and no copy is made for it", async () => {
    // (a second file with the same job files as the first, but for a PDF the job made that is on the page too, listed once)
    const first = saved("/w/first.meno");
    expect(workspaceOfFile(first.bytes, "first.meno", first.was)).toBe("{}");
    await vi.waitFor(() => expect(heldJobFile(first.sha256)).toBeNull());
    const pdf = new TextEncoder().encode("a made-up PDF a job made");
    const plot = { name: "work/plot.pdf", sha256: sha256Hex(pdf), size: pdf.length, role: "raw" as const };
    const bytes = menoFileBytes("{}", [{ sha256: plot.sha256, name: "plot.pdf", media: "application/pdf", data: pdf }, { sha256: first.sha256, name: "work/job.out", media: JOB_FILE_MEDIA, data: first.data }]);
    const was = { path: "/w/second.meno", size: bytes.length, mtime: 1 };
    disk.set(was.path, { size: was.size, mtime: 1, holds: [plot.sha256, first.sha256] });
    expect(workspaceOfFile(bytes, "second.meno", was)).toBe("{}");
    await new Promise((r) => setTimeout(r, 20));
    expect(calls.filter((c) => c.cmd === "opened_kept")).toHaveLength(1);
    // (both files thrown away: the PDF from the page, the rest from the copy of the first)
    disk.delete(first.was.path);
    disk.delete(was.path);
    expect([heldJobFile(plot.sha256), heldJobFile(first.sha256)]).toEqual([pdf, null]);
    expect(await jobFileBack(JOB, plot)).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
    expect(await jobFileBack(JOB, first.entry)).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
  });

  it("stay with the page where the file copied is not the one opened, as large and as old", async () => {
    const f = saved("/w/swapped.meno");
    disk.get("/w/swapped.meno")!.holds = ["0".repeat(64)];
    expect(await holdJobFilesOf(readMenoFile(f.bytes), f.was)).toBe(false);
    expect([heldJobFile(f.sha256), heldJobPlaces(f.sha256)]).toEqual([f.data, ["/w/swapped.meno"]]);
  });

  it("are not said to be in a copy that is gone", async () => {
    const f = saved("/w/copy-gone.meno");
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    disk.clear();
    expect(await heldJobSource(f.sha256)).toBeNull();
  });

  // The file opened moved away already, and Meno's copy of it - made before that - told to the page only now.
  const becomingReady = (path: string) => {
    const f = saved(path);
    let tell = () => undefined as void;
    const told = new Promise<void>((r) => (tell = () => r()));
    const copy = `/data/opened/${path.split("/").pop()}`;
    const letGo = holdJobFilesOf(readMenoFile(f.bytes), f.was, async () => {
      await told;
      return copy;
    });
    disk.set(copy, { ...disk.get(path)! });
    disk.delete(path);
    const ready = async () => {
      tell();
      expect(await letGo).toBe(true);
      expect(heldJobFile(f.sha256)).toBeNull();
    };
    return { ...f, copy, ready };
  };

  it("are kept by a save that looked for them just before the copy was there", async () => {
    const f = becomingReady("/w/as-saved.meno");
    looked = f.ready;
    const kept = await jobsToKeep([stepOf([f.entry])], async () => null, undefined, findJobFiles("/w/new.meno", null, false));
    expect([kept.notHad, kept.lost, kept.staged]).toEqual([0, [], null]);
    expect(kept.appended).toEqual([{ sha256: f.sha256, job: JOB, name: "work/job.out", from: f.copy }]);
    expect(kept.records.get(JOB)!.left).toBeUndefined();
    expect(calls.filter((c) => c.cmd === "job_files_where")).toHaveLength(2);
  });

  it("are looked for twice at most, and said not to be had where the copy has none", async () => {
    const f = becomingReady("/w/copy-lost.meno");
    looked = async () => {
      await f.ready();
      disk.delete(f.copy);
    };
    const kept = await jobsToKeep([stepOf([f.entry])], async () => null, undefined, findJobFiles("/w/new.meno", null, false));
    expect([kept.notHad, kept.lost]).toEqual([1, [f.sha256]]);
    expect(calls.filter((c) => c.cmd === "job_files_where")).toHaveLength(2);
  });

  it("are shown by Show files that looked for them just before the copy was there", async () => {
    const f = becomingReady("/w/as-shown.meno");
    looked = f.ready;
    expect(await jobFileBack(JOB, f.entry, "/w/as-shown.meno")).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
    expect(calls[calls.length - 1]).toEqual({ cmd: "job_write_back", from: f.copy });
  });

  it("are let go of file by file: the others it keeps read as before", () => {
    const enc = new TextEncoder();
    const one = { sha256: sha256Hex(enc.encode("one ".repeat(99))), name: "one.txt", media: "text/plain", data: enc.encode("one ".repeat(99)) };
    const two = { sha256: sha256Hex(enc.encode("two")), name: "two.png", media: "image/png", data: enc.encode("two") };
    const file = readMenoFile(menoFileBytes("{}", [one, two]));
    file.letGo([two.sha256]);
    expect([file.data(one.sha256), file.holds(one.sha256), file.packed(one.sha256)! > 0]).toEqual([one.data, true, true]);
    expect([file.data(two.sha256), file.holds(two.sha256), file.packed(two.sha256)]).toEqual([null, false, null]);
    expect(file.files).toHaveLength(2);
    holdOutputsOf(file);
  });
});

describe("a job's file where its folder is not here", () => {
  it("is had from a file opened again after it was saved and written over from outside", async () => {
    const f = saved("/w/synced.meno");
    // (saved this session, its job's folder gone since; then the file written anew from outside, and opened again)
    await noteJobFilesSaved("/w/synced.meno", { listed: [{ sha256: f.sha256, name: "work/job.out", media: JOB_FILE_MEDIA, size: f.data.length }], packed: new Map() });
    disk.set("/w/synced.meno", { size: f.was.size, mtime: 7, holds: [f.sha256] });
    expect(await heldJobSource(f.sha256)).toBeNull();
    await holdJobFilesOf(readMenoFile(f.bytes), { ...f.was, mtime: 7 });
    expect(await heldJobSource(f.sha256)).toBe("/w/synced.meno");
    expect(await jobFileBack(JOB, f.entry)).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
  });

  it("is written back out as the page holds it, where no copy was made and the file opened is gone", async () => {
    copies = false;
    const f = saved("/w/held.meno");
    await holdJobFilesOf(readMenoFile(f.bytes), f.was);
    disk.clear();
    expect(await jobFileBack(JOB, f.entry, "/w/held.meno")).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
    expect(calls[calls.length - 1]).toEqual({ cmd: "job_write_back", sent: f.data.length });
  });

  it("is written back out from the copy a save kept beside the file, where that file holds it no more", async () => {
    const f = saved("/w/over.meno");
    disk.set("/w/over.meno.bak", { size: 1, mtime: 1, holds: [f.sha256] });
    disk.set("/w/over.meno", { size: 2, mtime: 8, holds: [] });
    expect(await jobFileBack(JOB, f.entry, "/w/over.meno")).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
    expect(calls[calls.length - 1]).toEqual({ cmd: "job_write_back", from: "/w/over.meno.bak", via: "/w/over.meno" });
  });

  it("is had where it was written back out before, the file it came from gone - and not where it was changed there, or is nowhere", async () => {
    const f = saved("/w/gone.meno");
    disk.clear();
    expect(await jobFileBack(JOB, f.entry, "/w/gone.meno")).toBeNull();
    back.set("work/job.out", f.sha256);
    expect(await jobFileBack(JOB, f.entry, "/w/gone.meno")).toEqual({ work: "/data/jobs-kept/j/work", differs: false });
    back.set("work/job.out", "0".repeat(64));
    expect(await jobFileBack(JOB, f.entry, "/w/gone.meno")).toEqual({ work: "/data/jobs-kept/j/work", differs: true });
  });

  it("gives its log from there too", async () => {
    const f = saved("/w/log.meno");
    const log = { ...f.entry, name: "log.txt", role: "log" as const };
    disk.clear();
    expect(await keptLogOf(JOB, { job: JOB, files: [log] }, "/w/log.meno")).toBeNull();
    back.set("log.txt", f.sha256);
    expect(await keptLogOf(JOB, { job: JOB, files: [log] }, "/w/log.meno")).toBe("read from /data/jobs-kept/j/log.txt");
    // (changed there since: said, never shown as what the program said)
    back.set("log.txt", "0".repeat(64));
    expect(await keptLogOf(JOB, { job: JOB, files: [log] }, "/w/log.meno")).toMatch(/^\(The log was changed/);
  });
});
