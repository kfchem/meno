/**
 * Saving a workspace again and again in one session (useFileActions): what
 * the page reads, packs and sends of the files a workspace's file keeps is
 * what the first save did, however many saves came before - a step's job
 * files kept from the file it was opened from are copied by Meno's backend
 * from the file as it is on the disk, the last save's, never read back into
 * the page (docs/FILE-IO.md, *A step's jobs*). The backend's writer
 * (src-tauri savefile.rs, keptjobs.rs `append_job_files`) stood in for by a
 * disk of its own here; every byte the page reads of a kept file, hands its
 * writer and sends counted.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { act } from "react";
import { createRoot, extend } from "@react-three/fiber";
import { unzipSync, zipSync, type Zippable } from "fflate";
import { EditorProvider, storeOf } from "./store";
import { createWorkspaceDocument } from "./document";
import { useFileActions, type FileActions } from "./fileActions";
import { holdJobFilesOf } from "./workflow/keptJobs";
import { allWritten, namesBeingWritten, saveUnderWay } from "../../../lib/doc/beingWritten";
import { setSaver } from "../../../lib/doc/savers";
import { leavingOf, type Leave } from "../../views/leaving";
import { JOB_FILE_MEDIA, menoFileBytes, readMenoFile, type KeptData, type MenoFile } from "../../../lib/doc/menoFile";
import { sha256Hex } from "../../../lib/binary/sha256";
import type { Appended } from "../../../lib/io/writeDocument";
import { SAVING_SAID_AFTER_MS, SAVING_SAID_FOR_MS, savingSaid } from "../../../lib/doc/saving";
import type { KeptJob, WorkflowStep } from "./store/types";
import { measured } from "../../../testing/timeouts";
import { appsJobs } from "../../../test/appsJobs";

// (saved in the app, which has jobs and their folders)
appsJobs();

await (await import("../../../test/appsFiles")).appsFiles();

// (the disk, as the backend has it: each file's bytes, and when it was written; and every byte counted)
const io = vi.hoisted(() => ({
  disk: new Map<string, { bytes: Uint8Array; mtime: number }>(),
  clock: 1_000,
  sent: [] as number[],
  packed: [] as number[],
  readWhole: 0,
  /** Something else writing over the file once a save has put it in place, before Meno looks at it: what it leaves there. */
  overWritten: null as Uint8Array | null,
  /** Whether noting where the job files are fails. */
  noteFails: false,
  picked: null as string | null,
  /** The job files the page sent, each alone: its length, as each was sent. */
  pieces: [] as number[],
  /** What the backend holds of what was sent for each save, by SHA-256 - the bytes themselves kept apart (`known`), so that the page's heap is what it holds. */
  staged: new Map<string, Set<string>>(),
  known: new Map<string, Uint8Array>(),
  /** The piece, counted from 1, whose sending fails; none where none does. */
  failPiece: 0,
  /** Called as each piece is set down, with its length: what the page holds then is looked at. */
  onPiece: null as ((n: number) => void) | null,
  /** How each ask of where the job files are was made: read whole, or by name and size. */
  asks: [] as boolean[],
  /** Whether the page's packing of its file fails. */
  packFails: false,
  /** Whether the next write finds a piece set down for it gone. */
  loseStaged: false,
  /** How the window's closing came out, each time. */
  left: [] as string[],
  /** Whether nothing can be written: no leave to. */
  noLeave: false,
  /** The files another program holds as a save looks in them, so that no one else can read them - let go before it writes. */
  shut: new Set<string>(),
  /** How many looks at what a file holds those are shut for: let go then. */
  shutFor: Infinity,
  /** The jobs' folders on this computer, by job id: each file's bytes by its name, and whether another program holds it so that it cannot be read. None, but where a test makes one. */
  folders: new Map<string, Map<string, { data: Uint8Array; held?: boolean; role?: "raw" }>>(),
  /** How many files of a job's folder Meno looks at: past it, those it is asked for by name alone besides. */
  looksAt: Infinity,
  /** How much a workspace's file may hold, where a test says less than it may; and how many bytes the backend refuses one past. */
  most: null as { files: number; bytes: number } | null,
  refusedPast: Infinity,
}));
vi.mock("../../../lib/update", async (real) => ({ ...(await real<object>()), windowLeft: async (how: string) => void io.left.push(how) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ save: async () => io.picked }));
vi.mock("@tauri-apps/plugin-fs", () => ({
  exists: async (p: string) => io.disk.has(p),
  readFile: async (p: string) => {
    const f = io.disk.get(p);
    if (!f) throw new Error("not there");
    io.readWhole += f.bytes.length;
    return f.bytes;
  },
}));
vi.mock("../../../lib/io/truePath", () => ({ truePath: async (p: string) => p }));
vi.mock("../../../lib/jobs", async (real) => ({
  ...(await real<object>()),
  fileNow: async (p: string) => {
    const f = io.disk.get(p);
    return f ? { size: f.bytes.length, mtime: f.mtime } : null;
  },
  // (as src-tauri keptjobs.rs `kept_files` lists a job's folder; no such folder where the workspace's file was made on another computer)
  jobKept: async (job: string, also: readonly string[] = []) => {
    const { sha256Hex: hash } = await import("../../../lib/binary/sha256");
    const every = [...(io.folders.get(job) ?? [])];
    if (!io.folders.has(job)) return null;
    const all = every.filter(([name], k) => k < io.looksAt || also.includes(name));
    return {
      files: all.filter(([, f]) => !f.held).map(([name, f]) => ({ name, size: f.data.length, sha256: hash(f.data), deflated: f.data.length, role: f.role ?? "read" })),
      unread: all.filter(([, f]) => f.held).map(([name, f]) => ({ name, size: f.data.length, role: f.role ?? "read" })),
      ...(every.length > io.looksAt ? { more: true as const } : {}),
    };
  },
  // (as src-tauri keptjobs.rs `found_where` looks: the files named, the target as it is now, a copy kept beside them)
  jobFilesWhere: async (target: string, asked: { sha256: string; size: number; from: string[] }[], whole: boolean) => {
    io.asks.push(whole);
    const { unzipSync: unzip } = await import("fflate");
    const { sha256Hex: hash } = await import("../../../lib/binary/sha256");
    return asked.map((a) => {
      const places = [...new Set([...a.from, target])];
      for (const p of [...places, ...places.map((q) => `${q}.bak`)]) {
        const f = io.disk.get(p);
        if (!f || io.shut.has(p)) continue;
        let data: Uint8Array | undefined;
        try {
          data = unzip(f.bytes, { filter: (e) => e.name === `files/${a.sha256}` })[`files/${a.sha256}`];
        } catch {
          continue;
        }
        if (data && data.length === a.size && (!whole || hash(data) === a.sha256)) return { from: p };
      }
      return null;
    });
  },
  stageJobFile: async (save: string, sha256: string, bytes: Uint8Array) => {
    io.pieces.push(bytes.length);
    if (io.failPiece === io.pieces.length) throw new Error("the disk is full");
    const { sha256Hex: hash } = await import("../../../lib/binary/sha256");
    if (hash(bytes) !== sha256) throw new Error("a job file sent is not what its SHA-256 says");
    io.onPiece?.(bytes.length);
    io.staged.set(save, (io.staged.get(save) ?? new Set()).add(sha256));
  },
  unstageJobFiles: async (save: string) => void io.staged.delete(save),
  clearSavedFolders: async () => ({ gone: [], left: [], at: null }),
  // (the big files kept beside the steps' jobs: none of these workspaces has one another file holds)
  keptFilesWhere: async (_target: string, _saved: string | null, _places: readonly string[], asked: readonly unknown[]) => ({ found: asked.map(() => null), holds: false }),
}));
vi.mock("../../../lib/doc/menoFileWriter", async () => {
  const { menoFileBytes: bytesOf } = await import("../../../lib/doc/menoFile");
  return {
    writeMenoFile: async (workspace: string, files: readonly KeptData[], listed: readonly unknown[] = []) => {
      if (io.packFails) throw new Error("the workspace could not be written");
      io.packed.push(files.reduce((n, f) => n + f.data.length, 0));
      return bytesOf(workspace, files, listed as never);
    },
  };
});
// (the backend's writer: the page's bytes, and each job file added - from its folder, or copied from the file named, checked)
vi.mock("./workflow/keptJobs", async (real) => {
  const kept = await real<typeof import("./workflow/keptJobs")>();
  return { ...kept, noteJobFilesSaved: (...a: Parameters<typeof kept.noteJobFilesSaved>) => (io.noteFails ? Promise.reject(new Error("not noted")) : kept.noteJobFilesSaved(...a)) };
});
// (with less room than a workspace's file has, where a test says so - and what the file saved over, a copy beside it, and the file last saved to hold looked at then, as src-tauri keptjobs.rs `kept_where` does)
vi.mock("./utils/workspace", async (real) => {
  const all = await real<typeof import("./utils/workspace")>();
  const { JOB_FILE_MEDIA: JOB_MEDIA } = await import("../../../lib/doc/menoFile");
  // (what it has, by name; none where it cannot be looked in - held, or no workspace at all)
  const inIt = (path: string | null) => {
    const f = path ? io.disk.get(path) : null;
    if (path && io.shut.has(path)) return null;
    try {
      return new Set(f ? Object.keys(unzipSync(f.bytes)) : []);
    } catch {
      return null;
    }
  };
  const where: NonNullable<Parameters<typeof all.workspaceFile>[2]>["where"] = async (target, saved, _p, asked, _w, lost = []) => {
    const [there, beside, last] = [target, `${target}.bak`, saved].map(inIt);
    if (--io.shutFor <= 0) io.shut.clear();
    const found = asked.map(({ sha256: sha }) => (there?.has(`files/${sha}`) ? { from: target, size: 1, packed: 1 } : beside?.has(`files/${sha}`) ? { from: `${target}.bak`, via: target, size: 1, packed: 1 } : null));
    const missing = [...asked.filter((a, k) => !found[k] && !a.of).map((a) => a.sha256), ...lost];
    // (what it has of the steps' jobs asked of, as its own records name it, and each job's file none of them names: `named_in`)
    const jobs = new Set(asked.flatMap((a) => a.of ?? []));
    const f = saved && last && jobs.size ? io.disk.get(saved) : null;
    const json = <T,>(name: string) => JSON.parse(new TextDecoder().decode(unzipSync(f!.bytes)[name])) as T;
    const theirs = f ? (json<{ steps?: WorkflowStep[] }>("workspace.json").steps ?? []).flatMap((x) => [x.ran, ...(x.runs ?? [])]).flatMap((r) => r?.kept ?? []) : [];
    const known = new Set(theirs.flatMap((k) => k.files.map((x) => x.sha256)));
    const bare = Object.entries(f ? json<Record<string, { name: string; media: string; size: number }>>("files.json") : {}).filter(([sha, x]) => x.media === JOB_MEDIA && !known.has(sha));
    const named = [
      ...theirs.flatMap((k) => (jobs.has(k.job) ? k.files.map(({ name, role, size, sha256 }) => ({ job: k.job, name, role, size, sha256 })) : [])),
      ...bare.map(([sha256, x]) => ({ job: "", name: x.name, role: "" as const, size: x.size, sha256 })),
    ].filter((x) => last!.has(`files/${x.sha256}`));
    return { found, holds: missing.some((sha) => !last || last.has(`files/${sha}`)) || (jobs.size > 0 && !last), shut: !last, named };
  };
  return { ...all, workspaceFile: (...[state, jobs, ways]: Parameters<typeof all.workspaceFile>) => all.workspaceFile(state, jobs, io.most ? { ...ways, most: io.most, where } : ways) };
});
vi.mock("../../../lib/io/writeDocument", () => {
  const writeDocumentNow = async (path: string, content: Uint8Array, keepOld: boolean, appended: readonly Appended[] = []) => {
    io.sent.push(content.length);
    if (io.noLeave) throw new Error("Access is denied. (os error 5)");
    // (what the page wrote, as it wrote it - the first entry, what it is, stored)
    const entries: Zippable = Object.fromEntries(Object.entries(unzipSync(content)).map(([name, data]) => [name, [data, { level: name.startsWith("files/") ? 6 : 0 }]]));
    for (const a of appended) {
      if (a.staged) {
        // (one gone from where it was set down: as src-tauri keptjobs.rs says it - the folder taken away, written or not)
        if (io.loseStaged) {
          io.loseStaged = false;
          for (const x of appended) if (x.staged) io.staged.delete(x.staged);
          throw new Error(`${a.name} could not be kept: No such file or directory (os error 2)`);
        }
        // (as Meno set it down - checked as it was sent - and taken away once written, or not)
        if (!io.staged.get(a.staged)?.has(a.sha256)) throw new Error(`${a.name} could not be kept: not found`);
        entries[`files/${a.sha256}`] = [io.known.get(a.sha256)!, { level: 6 }];
        continue;
      }
      if (!a.from) {
        const f = io.folders.get(a.job)?.get(a.name);
        if (!f || f.held || sha256Hex(f.data) !== a.sha256) throw new Error(`${a.name} could not be kept: not in the folder of ${a.job}`);
        entries[`files/${a.sha256}`] = [f.data, { level: 6 }];
        continue;
      }
      const from = io.disk.get(a.from);
      if (!from) throw new Error(`${a.from} is not there`);
      const data = unzipSync(from.bytes, { filter: (f) => f.name === `files/${a.sha256}` })[`files/${a.sha256}`];
      // (as src-tauri keptjobs.rs says it)
      if (!data || sha256Hex(data) !== a.sha256) {
        for (const x of appended) if (x.staged) io.staged.delete(x.staged);
        throw new Error(`${a.name} could not be kept: ${a.from.split("/").pop()} no longer holds a file it kept`);
      }
      entries[`files/${a.sha256}`] = [data, { level: 6 }];
    }
    for (const x of appended) if (x.staged) io.staged.delete(x.staged);
    const bytes = zipSync(entries);
    if (bytes.length > io.refusedPast) throw new Error("it would come to 2 MB, and a workspace file Meno can open again holds at most 1 MB. Nothing was written: the file there is as it was.");
    // (kept beside it under a name of its own, never over a copy kept before: src-tauri savefile.rs `kept_beside`)
    let kept: string | null = null;
    if (keepOld && io.disk.has(path)) {
      for (let n = 0; !kept || io.disk.has(kept); n++) kept = `${path}${n ? `.${n}` : ""}.bak`;
      io.disk.set(kept, io.disk.get(path)!);
    }
    io.disk.set(path, { bytes, mtime: ++io.clock });
    if (io.overWritten) io.disk.set(path, { bytes: io.overWritten, mtime: ++io.clock });
    io.overWritten = null;
    // (the file as Meno finds it in its place)
    const f = io.disk.get(path)!;
    return { kept, now: { size: f.bytes.length, mtime: f.mtime } };
  };
  return { writeDocumentNow, writeDocument: async (...a: Parameters<typeof writeDocumentNow>) => (await writeDocumentNow(...a)).kept };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
extend(THREE as never);

function nothingDrawn(): object {
  const none = () => undefined;
  const handler: ProxyHandler<object> = {
    get(target, key) {
      if (key === "then" || typeof key === "symbol") return undefined;
      if (key in target) return (target as Record<string, unknown>)[key];
      return new Proxy(none, handler);
    },
    apply: () => undefined,
  };
  const own = { render: none, getPixelRatio: () => 1, domElement: { style: {}, dataset: {}, addEventListener: none, removeEventListener: none, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) }, xr: { enabled: false, isPresenting: false, addEventListener: none, removeEventListener: none, setAnimationLoop: none } };
  return new Proxy(own, handler);
}

const mounted: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const unmount of mounted.splice(0)) await unmount();
  io.disk.clear();
  io.sent.length = 0;
  io.packed.length = 0;
  io.readWhole = 0;
  io.overWritten = null;
  io.noteFails = false;
  io.picked = null;
  io.pieces.length = 0;
  io.staged.clear();
  io.known.clear();
  io.failPiece = 0;
  io.onPiece = null;
  io.asks.length = 0;
  io.packFails = false;
  io.loseStaged = false;
  io.left.length = 0;
  io.noLeave = false;
  io.shut.clear();
  io.shutFor = Infinity;
  io.folders.clear();
  io.most = null;
  io.looksAt = Infinity;
  io.refusedPast = Infinity;
});

async function tabOf(doc: ReturnType<typeof createWorkspaceDocument>): Promise<() => FileActions> {
  const held: { files?: FileActions } = {};
  function Probe() {
    held.files = useFileActions(undefined, "t");
    return null;
  }
  const canvas = { style: {}, width: 800, height: 600, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as HTMLCanvasElement;
  const root = createRoot(canvas);
  await act(async () => {
    await root.configure({ gl: nothingDrawn() as never, size: { width: 800, height: 600, top: 0, left: 0 }, frameloop: "never" });
    root.render(
      <EditorProvider tabId="t" document={doc}>
        <Probe />
      </EditorProvider>,
    );
  });
  mounted.push(async () => act(async () => root.unmount()));
  return () => held.files!;
}

/** Made-up output of a made-up program, `n` bytes, the same nowhere else (`seed`): compressible as an output is. */
function madeUpOutput(seed: number, n: number): Uint8Array {
  const line = (i: number) => `  step ${seed}.${i}   energy ${(-(seed * 7919 + i * 104729) % 1000003) / 1000} ${"x".repeat(i % 37)}\n`;
  let text = "";
  for (let i = 0; text.length < n; i++) text += line(i);
  return new TextEncoder().encode(text.slice(0, n));
}

let JOBS = 6;
/** What each job file is to its job: a raw output, where a test leaves them out. */
let ROLE: "read" | "raw" = "read";
let EACH = 256 * 1024;
const SAVED = "/made/up/large.meno";
let made = 0;

/**
 * A workspace's file made on another computer: one step whose run kept the
 * files of `JOBS` jobs, none of whose folders are here - opened from
 * `SAVED`, its job files held from it as the page opens it (views/openFile),
 * and each byte the page reads of them counted.
 */
function openedWorkspace(): { store: ReturnType<typeof storeOf>; doc: ReturnType<typeof createWorkspaceDocument>; inflated: () => number; total: number; original: Uint8Array } {
  const jobs = Array.from({ length: JOBS }, (_, i) => `0b6f5c1e-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`);
  const files = jobs.map((job, i) => {
    // (each workspace's its own: what this session holds of another's never stands in)
    const data = madeUpOutput(++made * 1000 + i + 1, EACH);
    const sha256 = sha256Hex(data);
    io.known.set(sha256, data);
    return { job, data, sha256 };
  });
  const step: WorkflowStep = {
    id: 1,
    kind: "optimise",
    x: 0,
    y: 0,
    ran: { at: 1, ok: true, said: "done", input: "in", jobs, kept: files.map((f) => ({ job: f.job, files: [{ name: "work/job.out", sha256: f.sha256, size: f.data.length, role: ROLE }] })) },
  };
  const bytes = menoFileBytes(JSON.stringify({ steps: [step] }), files.map((f) => ({ sha256: f.sha256, name: "work/job.out", media: JOB_FILE_MEDIA, data: f.data })));
  io.disk.set(SAVED, { bytes, mtime: ++io.clock });
  const opened = readMenoFile(bytes);
  let inflated = 0;
  const counted: MenoFile = {
    ...opened,
    data: (sha) => {
      const d = opened.data(sha);
      inflated += d?.length ?? 0;
      return d;
    },
  };
  holdJobFilesOf(counted, { path: SAVED, size: bytes.length, mtime: io.disk.get(SAVED)!.mtime });
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  doc.edit("opened", (d) => ({ ...d, steps: [step] }));
  store.getState().markSavedAs(SAVED, store.getState().writing());
  return { store, doc, inflated: () => inflated, total: JOBS * EACH, original: bytes };
}

describe("a workspace saved again and again in one session", () => {
  it("costs the second save, and every one after, what the first cost: its job files copied by Meno from the file as the last save left it, none read into the page", async () => {
    const w = openedWorkspace();
    const files = await tabOf(w.doc);
    const counts: { inflated: number; packed: number; sent: number }[] = [];
    for (let save = 0; save < 3; save++) {
      const before = w.inflated();
      w.store.getState().addAtom(save * 1.5, 0, "C");
      await act(async () => void (await files().save()));
      counts.push({ inflated: w.inflated() - before, packed: io.packed[save], sent: io.sent[save] });
      // (and the file on the disk holds every job file, whole, each save)
      const now = readMenoFile(io.disk.get(SAVED)!.bytes);
      expect(now.files.filter((f) => f.media === JOB_FILE_MEDIA)).toHaveLength(JOBS);
    }
    expect(io.sent).toHaveLength(3);
    for (const c of counts) {
      expect(c.inflated).toBe(0);
      expect(c.packed).toBe(0);
      expect(c.sent).toBeLessThan(w.total / 10);
    }
  });

  /** The job files the file at `path` holds, whole. */
  const jobFilesIn = (path: string) => readMenoFile(io.disk.get(path)!.bytes).files.filter((f) => f.media === JOB_FILE_MEDIA && readMenoFile(io.disk.get(path)!.bytes).data(f.sha256));

  /** The workspace saved once, and the file then written over by something else before Meno looks at it: one that holds none of its job files. */
  async function noteOfAFileWrittenOver() {
    const w = openedWorkspace();
    const files = await tabOf(w.doc);
    io.overWritten = menoFileBytes("{}", []);
    w.store.getState().addAtom(0, 0, "C");
    await act(async () => void (await files().save()));
    expect(jobFilesIn(SAVED)).toHaveLength(0);
    w.store.getState().addAtom(1.5, 0, "C");
    return { w, files };
  }

  it("saves again where a file its job files were to be copied from was written over since: each kept from what the page holds of it, the save said to have worked", async () => {
    const { w, files } = await noteOfAFileWrittenOver();
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(jobFilesIn(SAVED)).toHaveLength(JOBS);
    expect(w.store.getState().savedPath).toBe(SAVED);
    // (and the next save copies them from that file again, none read into the page)
    const before = w.inflated();
    w.store.getState().addAtom(3, 0, "C");
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(w.inflated() - before).toBe(0);
    expect(jobFilesIn(SAVED)).toHaveLength(JOBS);
  });

  it("saves as another file there too", async () => {
    const { files } = await noteOfAFileWrittenOver();
    io.picked = "/made/up/copy.meno";
    await act(async () => void (await files().saveAs()));
    expect(files().error).toBeNull();
    expect(jobFilesIn("/made/up/copy.meno")).toHaveLength(JOBS);
  });

  it("never says a save that was written failed for want of a note of where its job files are", async () => {
    const w = openedWorkspace();
    const files = await tabOf(w.doc);
    io.noteFails = true;
    w.store.getState().addAtom(0, 0, "C");
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(jobFilesIn(SAVED)).toHaveLength(JOBS);
  });

  /** Every job file the file at `path` holds is whole: its name its SHA-256. */
  const verifies = (path: string) => {
    const f = readMenoFile(io.disk.get(path)!.bytes);
    const jobs = f.files.filter((x) => x.media === JOB_FILE_MEDIA);
    return jobs.length === JOBS && jobs.every((x) => f.data(x.sha256) !== null);
  };

  /** Opened and saved once; then the file at `SAVED` made `what` from outside Meno - another size and time - and something changed. */
  async function savedThen(as: (w: ReturnType<typeof openedWorkspace>) => Uint8Array | null) {
    const w = openedWorkspace();
    const what = as(w);
    const files = await tabOf(w.doc);
    w.store.getState().addAtom(0, 0, "C");
    await act(async () => void (await files().save()));
    if (what) io.disk.set(SAVED, { bytes: what, mtime: ++io.clock });
    else io.disk.delete(SAVED);
    w.store.getState().addAtom(1.5, 0, "C");
    io.pieces.length = 0;
    io.packed.length = 0;
    return { w, files, inflated: w.inflated() };
  }

  it("sends no job file through the page where the file was replaced from outside by an older copy holding the same job files", async () => {
    const { w, files, inflated } = await savedThen((w) => w.original);
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(io.pieces).toEqual([]);
    expect(io.packed).toEqual([0]);
    expect(w.inflated() - inflated).toBe(0);
    expect(verifies(SAVED)).toBe(true);
  });

  it("takes them from the copy kept beside a file replaced by an unrelated one: none through the page", async () => {
    const { w, files, inflated } = await savedThen((w) => (io.disk.set(`${SAVED}.bak`, { bytes: w.original, mtime: ++io.clock }), menoFileBytes("{}", [])));
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(io.pieces).toEqual([]);
    expect(io.packed).toEqual([0]);
    expect(w.inflated() - inflated).toBe(0);
    expect(verifies(SAVED)).toBe(true);
  });

  it("sends only those found nowhere - the file deleted - each alone, read as it is sent", async () => {
    const { w, files, inflated } = await savedThen(() => null);
    const readAtEach: number[] = [];
    io.onPiece = () => readAtEach.push(w.inflated() - inflated);
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(io.pieces).toEqual(Array.from({ length: JOBS }, () => EACH));
    // (each read once, alone, to know it is held, before the save may ask its size - then the k-th sent once k had been read again: never all held at once)
    expect(readAtEach).toEqual(Array.from({ length: JOBS }, (_, k) => JOBS * EACH + (k + 1) * EACH));
    expect(io.packed).toEqual([0]);
    expect(verifies(SAVED)).toBe(true);
    // (and set down only for that save: nothing left)
    expect(io.staged.size).toBe(0);
  });

  it("never takes a job file from a file whose bytes are not what its name says: read whole, taken from elsewhere, the save said to have worked", async () => {
    const { files } = await savedThen((w) => menoFileBytes("{}", readMenoFile(w.original).files.map((f) => ({ ...f, data: new Uint8Array(f.size).fill(120) }))));
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    // (asked by name and size first; the write's own check refused it; asked again, read whole)
    expect(io.asks.slice(-2)).toEqual([false, true]);
    expect(io.pieces).toHaveLength(JOBS);
    expect(verifies(SAVED)).toBe(true);
  });

  it("leaves the file as it was, and nothing set down, where a piece fails half way", async () => {
    const { files } = await savedThen(() => null);
    io.disk.set(SAVED, { bytes: menoFileBytes("{}", []), mtime: ++io.clock });
    const before = io.disk.get(SAVED)!.bytes;
    io.failPiece = 3;
    await act(async () => void (await files().save()));
    expect(files().error).toMatch(/^Save failed: .*the disk is full/);
    expect(io.disk.get(SAVED)!.bytes).toBe(before);
    expect(io.staged.size).toBe(0);
  });

  it("saves as another file, the one it was saved to replaced from outside, sending no job file through the page", async () => {
    const { w, files, inflated } = await savedThen((w) => w.original);
    io.picked = "/made/up/copy.meno";
    await act(async () => void (await files().saveAs()));
    expect(files().error).toBeNull();
    expect(io.pieces).toEqual([]);
    expect(io.packed).toEqual([0]);
    expect(w.inflated() - inflated).toBe(0);
    expect(verifies("/made/up/copy.meno")).toBe(true);
  });

  it("holds no more than the largest job file and a little besides, the heavy way, however many there are", async () => {
    const v8 = await import("node:v8");
    const vm = await import("node:vm");
    v8.setFlagsFromString("--expose_gc");
    const gc = vm.runInNewContext("gc") as (o?: object) => void;
    // (a full collection, its freeing done before it returns - else what was let go is still counted)
    const held = () => (gc({ type: "major", execution: "sync" }), gc({ type: "major", execution: "sync" }), process.memoryUsage().arrayBuffers);
    [JOBS, EACH] = [48, 1024 * 1024];
    try {
      const { files } = await savedThen(() => null);
      const base = held();
      let most = 0;
      io.onPiece = () => void (most = Math.max(most, held() - base));

      await act(async () => void (await files().save()));
      expect(files().error).toBeNull();
      expect(io.pieces).toHaveLength(JOBS);
      // (the bound: the largest job file, and a little besides)
      expect(most).toBeLessThan(EACH + 64 * 1024);
      expect(most).toBeLessThan((JOBS * EACH) / 10);
    } finally {
      [JOBS, EACH] = [6, 256 * 1024];
    }
  }, measured(16_000));

  it("takes the question for cancelled once its tab is closed - or is, as it comes to ask: nothing written, and nothing left asking for Meno's closing to stop at", async () => {
    const { useAppSettings } = await import("../../../lib/settings/appSettings");
    const was = useAppSettings.getState().calculations;
    ROLE = "raw";
    try {
      const { files } = await savedThen(() => null);
      useAppSettings.setState({ calculations: { ...was, largeWorkspaceMB: 0.01 } });
      const unmount = mounted.pop()!;
      let saving: Promise<unknown> = Promise.resolve();
      await act(async () => void (saving = files().save()));
      for (let i = 0; i < 100 && !files().sizeAsked; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
      expect(files().sizeAsked).not.toBeNull();
      expect(await allWritten()).toEqual({ how: "asks", tab: "t" });
      await unmount();
      expect(await saving).toBe(false);
      // (closed before it asks: the same)
      expect(await files().save()).toBe(false);
      expect(await allWritten()).toEqual({ how: "written" });
      expect([io.disk.has(SAVED), io.pieces, io.staged.size]).toEqual([false, [], 0]);
    } finally {
      useAppSettings.setState({ calculations: was });
      ROLE = "read";
    }
  });

  it("is not lost as Meno closes where it comes to that question once only what was changed since it began was let go of: Meno stays, and it is written as it is answered", async () => {
    const { useAppSettings } = await import("../../../lib/settings/appSettings");
    const was = useAppSettings.getState().calculations;
    ROLE = "raw";
    [JOBS, EACH] = [2, 64 * 1024];
    try {
      for (const answer of ["all", "no raw", "cancel"] as const) {
        const { w, files } = await savedThen(() => null);
        io.sent.length = io.left.length = 0;
        useAppSettings.setState({ calculations: { ...was, largeWorkspaceMB: 0.01 } });
        let shown: Leave | null = null;
        const front: string[] = [];
        const { closing, question } = leavingOf({
          tabs: () => ({ tabOrder: ["t"], tabsById: { t: { meta: { id: "t", label: "large.meno", dirty: true }, content: { kind: "workspace", data: {} } } } }) as never,
          documentOf: () => ({ kind: "workspace", doc: w.doc }),
          select: (id) => void front.push(id),
          close: () => undefined,
          unlink: () => undefined,
          closeWithDocument: () => undefined,
          show: (what) => void (shown = what),
          say: () => undefined,
        });
        const unset = setSaver("t", () => files().save());
        // (the save begun, and an atom drawn as it goes)
        let saving: Promise<boolean> = Promise.resolve(false);
        await act(async () => {
          saving = files().save();
          for (let i = 0; i < 100 && !saveUnderWay("t")?.writes; i++) await Promise.resolve();
          w.store.getState().addAtom(3, 0, "C");
          closing.asked();
          expect(question(shown!, namesBeingWritten()).message, answer).toMatch(/^What was changed in large\.meno since its save began has not been saved/);
          question(shown!, namesBeingWritten()).onDiscard();
        });
        for (let i = 0; i < 100 && !files().sizeAsked; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
        expect(files().sizeAsked, answer).not.toBeNull();
        expect([io.left, front, shown, io.sent], answer).toEqual([["unsaved"], ["t"], null, []]);
        await act(async () => void (files().sizeAsked!.answer(answer), await saving));
        expect([await saving, io.sent.length, io.disk.has(SAVED), w.doc.history().dirty], answer).toEqual(answer === "cancel" ? [false, 0, false, true] : [true, 1, true, answer === "all"]);
        unset();
        await mounted.pop()!();
        io.disk.clear();
        useAppSettings.setState({ calculations: was });
      }
    } finally {
      ROLE = "read";
      [JOBS, EACH] = [6, 256 * 1024];
      useAppSettings.setState({ calculations: was });
    }
  }, 20_000);

  it("asks how large a save may be before anything is looked for whole or sent: Cancel sets nothing down, and without raw outputs none of them is sent", async () => {
    const { useAppSettings } = await import("../../../lib/settings/appSettings");
    const was = useAppSettings.getState().calculations;
    ROLE = "raw";
    try {
      const { files } = await savedThen(() => null);
      // (past a size small enough that this save asks: the file gone, nothing beside it)
      useAppSettings.setState({ calculations: { ...was, largeWorkspaceMB: 0.01 } });
      const asked = async (answer: "all" | "no raw" | "cancel") => {
        let saving: Promise<unknown> = Promise.resolve();
        await act(async () => void (saving = files().save()));
        for (let i = 0; i < 100 && !files().sizeAsked; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
        expect(files().sizeAsked).not.toBeNull();
        // (the tab not said to be saving while the question waits, however long)
        await act(async () => void (await new Promise((r) => setTimeout(r, SAVING_SAID_AFTER_MS + SAVING_SAID_FOR_MS + 50))));
        expect(savingSaid("t")).toBe(false);
        // (asked before any piece is set down, or any file read whole to be found)
        expect(io.pieces).toEqual([]);
        expect(io.staged.size).toBe(0);
        expect(io.asks.every((whole) => !whole)).toBe(true);
        // (and nothing being written while it is asked: Meno's closing does not wait for it - lib/doc/closing)
        expect(namesBeingWritten()).toEqual([]);
        await act(async () => void (files().sizeAsked!.answer(answer), await saving));
      };
      await asked("cancel");
      expect(io.pieces).toEqual([]);
      expect(io.staged.size).toBe(0);
      expect(io.disk.has(SAVED)).toBe(false);
      await asked("no raw");
      // (none of the raw outputs sent or set down: what is sent is what the answer keeps)
      expect(io.pieces).toEqual([]);
      expect(io.staged.size).toBe(0);
      expect(files().error).toBeNull();
      expect(io.disk.has(SAVED)).toBe(true);
    } finally {
      ROLE = "read";
      useAppSettings.setState({ calculations: was });
    }
  }, measured(2_050));

  it("sends nothing and leaves nothing set down where the page's own packing fails", async () => {
    const { files } = await savedThen(() => null);
    io.packFails = true;
    await act(async () => void (await files().save()));
    expect(files().error).toMatch(/^Save failed: /);
    expect(io.pieces).toHaveLength(0);
    expect(io.staged.size).toBe(0);
  });

  it("makes the save again, each read whole, where a piece set down for it is gone as it is written", async () => {
    const { files } = await savedThen(() => null);
    io.loseStaged = true;
    await act(async () => void (await files().save()));
    expect(files().error).toBeNull();
    expect(io.asks.slice(-2)).toEqual([false, true]);
    expect(io.pieces).toHaveLength(2 * JOBS);
    expect(verifies(SAVED)).toBe(true);
    expect(io.staged.size).toBe(0);
  });

  it("says, counted, the job files it could have from nowhere - never a save said to have kept all", async () => {
    const w = openedWorkspace();
    const files = await tabOf(w.doc);
    const step = w.store.getState().steps![0];
    const gone = { name: "work/gone.out", sha256: "f".repeat(64), size: 10, role: "read" as const };
    w.doc.edit("kept", (d) => ({ ...d, steps: [{ ...step, ran: { ...step.ran!, kept: step.ran!.kept!.map((k, i) => (i === 0 ? { ...k, files: [...k.files, gone] } : k)) } }] }));
    w.store.getState().addAtom(0, 0, "C");
    await act(async () => void (await files().save()));
    expect(files().error).toBe("Saved, but 1 file of a step's job is not in the file: it could not be read.");
    expect(verifies(SAVED)).toBe(true);
  });

  describe("a job run here, saved, and its folder changed before the next save", () => {
    const JOB = "0b6f5c1e-0000-4000-8000-0000000002a1";
    const OUT = "work/job.out";
    /** A step whose job ran here: its folder holds its output and its log. Saved once - and, `opened`, opened again from that file, as another day. */
    async function savedOnce(opened: boolean) {
      const data = madeUpOutput(++made * 1000, 4096);
      const folder = new Map<string, { data: Uint8Array; held?: boolean }>([[OUT, { data }], ["log.txt", { data: new TextEncoder().encode(`made up ${made}`) }]]);
      io.folders.set(JOB, folder);
      const step: WorkflowStep = { id: 1, kind: "optimise", x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs: [JOB] } };
      const open = async (steps: WorkflowStep[]) => {
        const doc = createWorkspaceDocument();
        const store = storeOf(doc);
        doc.edit("opened", (d) => ({ ...d, steps }));
        store.getState().markSavedAs(SAVED, store.getState().writing());
        return { store, files: await tabOf(doc) };
      };
      let at = await open([step]);
      let atoms = 0;
      const save = async () => {
        at.store.getState().addAtom(1.5 * atoms++, 0, "C");
        await act(async () => void (await at.files().save()));
        return at.files().error;
      };
      expect(await save()).toBeNull();
      if (opened) {
        const file = readMenoFile(io.disk.get(SAVED)!.bytes);
        holdJobFilesOf(file, { path: SAVED, size: io.disk.get(SAVED)!.bytes.length, mtime: io.disk.get(SAVED)!.mtime });
        at = await open((JSON.parse(file.workspace) as { steps: WorkflowStep[] }).steps);
      }
      /** The job's output as the file saved holds it now, and what its record leaves out. */
      const inFile = () => {
        const file = readMenoFile(io.disk.get(SAVED)!.bytes);
        const kept = (JSON.parse(file.workspace) as { steps: WorkflowStep[] }).steps[0].ran!.kept!.find((k) => k.job === JOB)!;
        const out = kept.files.find((f) => f.name === OUT);
        return { out: out ? file.data(out.sha256) : undefined, left: kept.left, log: kept.files.some((f) => f.name === "log.txt") };
      };
      return { folder, data, save, inFile };
    }

    for (const opened of [false, true])
      describe(opened ? "opened again from its file" : "in the session it ran in", () => {
        it("keeps its output, save after save, thrown away in the folder - and with the whole folder thrown away - and says nothing amiss", async () => {
          const { folder, data, save, inFile } = await savedOnce(opened);
          folder.delete(OUT);
          for (let k = 0; k < 2; k++) {
            expect(await save()).toBeNull();
            expect(inFile()).toEqual({ out: data, left: undefined, log: true });
          }
          io.folders.delete(JOB);
          for (let k = 0; k < 2; k++) {
            expect(await save()).toBeNull();
            expect(inFile()).toEqual({ out: data, left: undefined, log: true });
          }
        });

        it("keeps its output while another program holds it, saying nothing amiss", async () => {
          const { folder, data, save, inFile } = await savedOnce(opened);
          folder.set(OUT, { data, held: true });
          for (let k = 0; k < 2; k++) {
            expect(await save()).toBeNull();
            expect(inFile()).toEqual({ out: data, left: undefined, log: true });
          }
        });

        it("keeps its output as it was, and says so, while another program holds one changed since - and takes that, nothing said, with the next save that can read it", async () => {
          const { folder, data, save, inFile } = await savedOnce(opened);
          const newer = madeUpOutput(++made * 1000, 5000);
          folder.set(OUT, { data: newer, held: true });
          expect(await save()).toBe("Saved, but 1 file of a step's job, changed since, could not be read: the workspace keeps the earlier one.");
          expect(inFile()).toEqual({ out: data, left: undefined, log: true });
          folder.set(OUT, { data: newer });
          expect(await save()).toBeNull();
          expect(inFile().out).toEqual(newer);
        });
      });

    it("says a job whose folder is gone and that no file has anything of, once, by its step's name - and no more in the workspace opened again", async () => {
      const LATE = "0b6f5c1e-0000-4000-8000-0000000002a2";
      const step: WorkflowStep = { id: 1, kind: "optimise", x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs: [LATE] } };
      io.folders.delete(LATE);
      io.disk.delete(SAVED);
      let atoms = 0;
      const open = async (steps: WorkflowStep[]) => {
        const doc = createWorkspaceDocument();
        const store = storeOf(doc);
        doc.edit("opened", (d) => ({ ...d, steps }));
        store.getState().markSavedAs(SAVED, store.getState().writing());
        const files = await tabOf(doc);
        return async () => {
          store.getState().addAtom(1.5 * atoms++, 0, "C");
          await act(async () => void (await files().save()));
          return files().error;
        };
      };
      const save = await open([step]);
      expect(await save()).toBe("Saved, but the files of 1 job of Optimise are not in the file: its folder was not found or could not be read.");
      expect(await save()).toBeNull();
      const steps = () => (JSON.parse(readMenoFile(io.disk.get(SAVED)!.bytes).workspace) as { steps: WorkflowStep[] }).steps;
      expect(steps()[0].ran!.kept).toEqual([{ job: LATE, files: [] }]);
      const again = await open(steps());
      expect(await again()).toBeNull();
    });

    it("says one it can have from nowhere", async () => {
      const { folder, save, inFile } = await savedOnce(false);
      folder.delete(OUT);
      // (the file saved to written over from outside, by one that holds none of it: its last copy gone too)
      io.disk.set(SAVED, { bytes: menoFileBytes("{}", []), mtime: ++io.clock });
      expect(await save()).toBe("Saved, but 1 file of a step's job is not in the file: it could not be read.");
      expect(inFile()).toEqual({ out: undefined, left: [{ name: OUT, size: 4096, why: "not had", gone: true, sha256: expect.stringMatching(/^[0-9a-f]{64}$/), role: "read" }], log: true });
    });

    it("says one held by another program that no file has yet, and keeps it with the next save it can be read for", async () => {
      const { folder, save, inFile } = await savedOnce(false);
      const late = madeUpOutput(++made * 1000, 300);
      folder.set("work/late.out", { data: late, held: true });
      expect(await save()).toBe("Saved, but 1 file of a step's job is not in the file: it could not be read.");
      expect(inFile().left).toEqual([{ name: "work/late.out", size: 300, why: "not had" }]);
      folder.set("work/late.out", { data: late });
      expect(await save()).toBeNull();
      expect(inFile().left).toBeUndefined();
    });
  });

  describe("with no room in the file for every file of its steps' jobs", () => {
    const A = "0b6f5c1e-0000-4000-8000-0000000003a1";
    const B = "0b6f5c1e-0000-4000-8000-0000000003b1";
    /** The room a file has where two outputs do not fit it: small, as every save hashes and compares them. */
    const ROOM = 64 * 1024;
    type Folder = Map<string, { data: Uint8Array; held?: boolean; role?: "raw" }>;
    /** A folder of `n` small files of a job, all raw outputs. */
    const small = (n: number): Folder => new Map(Array.from({ length: n }, (_, i) => [`work/${String(i).padStart(3, "0")}.tmp`, { data: new TextEncoder().encode(`made up ${++made}`), role: "raw" as const }]));
    /** A workspace of one step for each of `jobs`, never saved, or (`savedPath`) saved to there. */
    async function workspaceOf(jobs: string[], savedPath: string | null, kept: KeptJob[] = [], more: readonly WorkflowStep[] = []) {
      const doc = createWorkspaceDocument();
      const store = storeOf(doc);
      doc.edit("opened", (d) => ({ ...d, steps: jobs.map((job, i): WorkflowStep => ({ id: i + 1, kind: "optimise", x: 0, y: 0, ran: { at: 1, ok: true, said: "done", input: "in", jobs: [job], ...(kept.some((k) => k.job === job) ? { kept: kept.filter((k) => k.job === job) } : {}) } })).concat(more) }));
      if (savedPath) store.getState().markSavedAs(savedPath, store.getState().writing());
      const files = await tabOf(doc);
      let atoms = 0;
      /** Saved, each thing asked answered in turn: how often it asked, what the last asked said, and what the save said. */
      type Answer = "all" | "no raw" | "cancel";
      const save = async (answers: (Answer | (() => Answer))[] = [], how: "save" | "saveAs" = "save") => {
        store.getState().addAtom(1.5 * atoms++, 0, "C");
        let done = false;
        let asked: NonNullable<FileActions["sizeAsked"]> | null = null;
        let times = 0;
        await act(async () => void Promise.resolve(files()[how]()).then(() => (done = true)));
        for (let i = 0; i < 400 && !done; i++) {
          const now = files().sizeAsked;
          if (now && now !== asked) {
            asked = now;
            const answer = answers[times++];
            if (!answer) throw new Error("asked, and not to be");
            await act(async () => void now.answer(typeof answer === "string" ? answer : answer()));
          } else await act(async () => void (await new Promise((r) => setTimeout(r, 5))));
        }
        expect(done).toBe(true);
        expect(times).toBe(answers.length);
        return { asked: asked as NonNullable<FileActions["sizeAsked"]> | null, said: files().error };
      };
      return { doc, store, save };
    }
    /** The job files the file at `path` holds, by name; and what its record of `job` leaves out. */
    const inFile = (path: string, job = A) => {
      const file = readMenoFile(io.disk.get(path)!.bytes);
      const kept = (JSON.parse(file.workspace) as { steps: WorkflowStep[] }).steps.flatMap((s) => s.ran?.kept ?? []).find((k) => k.job === job);
      return { data: file.files.map((f) => file.data(f.sha256)!), names: kept?.files.map((f) => f.name) ?? [], left: kept?.left ?? [] };
    };

    it("saves an output thrown away in its folder, another as large there now, where the two do not fit: the file's kept, the folder's said - and saves again, to it and to another", async () => {
      io.most = { files: 10_000, bytes: ROOM };
      io.refusedPast = ROOM;
      const [a, b] = [madeUpOutput(++made * 1000, 0.75 * ROOM), madeUpOutput(++made * 1000, 0.75 * ROOM)];
      const folder: Folder = new Map([["work/a.out", { data: a }]]);
      io.folders.set(A, folder);
      const { save } = await workspaceOf([A], SAVED);
      expect((await save()).said).toBeNull();
      folder.delete("work/a.out");
      folder.set("work/b.out", { data: b });
      const why = "Saved, but 1 file of a step's job is not in the file: a workspace file Meno can open again holds at most 1.0 GB. It is in its job's folder. Don't keep raw outputs on a step makes room.";
      const first = await save(["all"]);
      expect(first.asked!.noRoom).toEqual({ files: 1, only: 0, going: 0, earlier: 0, most: "bytes" });
      expect(first.said).toBe(why);
      // (nothing asked again: it only says so)
      expect((await save()).said).toBe(why);
      io.picked = "/made/up/other.meno";
      expect((await save([], "saveAs")).said).toBe(why);
      for (const path of [SAVED, io.picked]) expect(inFile(path)).toEqual({ data: [a], names: ["work/a.out"], left: [{ name: "work/b.out", size: b.length, why: "no room" }] });
      expect([...io.disk.keys()].filter((p) => p.endsWith(".bak"))).toEqual([]);
    });

    it("keeps an output as it was last saved, where it changed since and finds no room as it is now, and says so", async () => {
      io.most = { files: 10_000, bytes: ROOM };
      const [a, b] = [madeUpOutput(++made * 1000, 0.5 * ROOM), madeUpOutput(++made * 1000, 1.5 * ROOM)];
      const folder: Folder = new Map([["work/run.out", { data: a }]]);
      io.folders.set(A, folder);
      const { save } = await workspaceOf([A], SAVED);
      await save();
      folder.set("work/run.out", { data: b });
      const { said } = await save(["all"]);
      expect(said).toContain("It is in its job's folder. It changed since it was last saved: the file keeps the earlier one.");
      expect(inFile(SAVED)).toEqual({ data: [a], names: ["work/run.out"], left: [{ name: "work/run.out", size: b.length, why: "no room" }] });
      expect((await save()).said).toBe(said);
      expect(inFile(SAVED).data).toEqual([a]);
    });

    it("asks before the first save that leaves any out - to a new file as to its own: nothing written if cancelled, no raw outputs kept if so answered", async () => {
      io.most = { files: 100, bytes: Infinity };
      io.folders.set(A, new Map([...small(103), ["work/run.out", { data: madeUpOutput(++made * 1000, 100) }]]));
      io.picked = "/made/up/new.meno";
      const { save } = await workspaceOf([A], null);
      const { asked } = await save(["cancel"], "saveAs");
      expect(asked).toMatchObject({ files: 104, noRoom: { files: 4, only: 0, going: 0, most: "files" }, steps: [{ ids: [1], files: 104 }] });
      expect(io.disk.has(io.picked)).toBe(false);
      expect((await save(["all"], "saveAs")).said).toBe("Saved, but 4 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are in their jobs' folders. Don't keep raw outputs on a step makes room.");
      expect([inFile(io.picked).data.length, inFile(io.picked).left.map((l) => l.name)]).toEqual([100, ["work/099.tmp", "work/100.tmp", "work/101.tmp", "work/102.tmp"]]);
      // (the same, once more: said the same, nothing asked)
      expect((await save()).said).toContain("Saved, but 4 files of");
      // (never saved, and answered so)
      io.folders.set(B, new Map([...small(103), ["work/run.out", { data: madeUpOutput(++made * 1000, 100) }]]));
      io.picked = "/made/up/newer.meno";
      const other = await workspaceOf([B], null);
      expect((await other.save(["no raw"], "saveAs")).said).toBeNull();
      expect(inFile(io.picked, B).names).toEqual(["work/run.out"]);
    });

    it("asks once of a job that several steps have, names them all, and leaves its raw outputs out of the file as it is answered", async () => {
      io.folders.set(A, new Map([...small(103), ["work/run.out", { data: madeUpOutput(++made * 1000, 100) }]]));
      // (two more that took its job up again: one of them in a run it keeps)
      const run = { at: 1, ok: true, said: "done", input: "in", kind: "optimise" as const, jobs: [A] };
      const more: WorkflowStep[] = [
        { id: 2, kind: "optimise", x: 0, y: 0, ran: run },
        { id: 3, kind: "optimise", x: 0, y: 0, runs: [run] },
      ];
      io.most = { files: 100, bytes: Infinity };
      const room = await workspaceOf([A], SAVED, [], more);
      const { asked, said } = await room.save(["no raw"]);
      expect(asked!.steps).toMatchObject([{ ids: [1, 2, 3], name: "Optimise 1, Optimise 2, Optimise 3", files: 104 }]);
      expect([said, inFile(SAVED).names, room.store.getState().steps!.map((s) => s.keepRaw)]).toEqual([null, ["work/run.out"], [false, false, false]]);
      // (as where it is only large)
      io.most = null;
      io.picked = "/made/up/large-shared.meno";
      const { useAppSettings } = await import("../../../lib/settings/appSettings");
      const was = useAppSettings.getState().calculations;
      try {
        useAppSettings.setState({ calculations: { ...was, largeWorkspaceMB: 0.0001 } });
        const second = await (await workspaceOf([A], null, [], more)).save(["no raw"], "saveAs");
        expect([second.asked!.noRoom, second.asked!.steps.map((s) => s.ids)]).toEqual([undefined, [[1, 2, 3]]]);
        expect([second.said, inFile(io.picked).names]).toEqual([null, ["work/run.out"]]);
      } finally {
        useAppSettings.setState({ calculations: was });
      }
    }, 20_000);

    it("puts the raw outputs left out as it asked back where nothing is written then - cancelled at the next question, or the write failing -, so that the next save keeps those that only the file has", async () => {
      io.folders.set(A, new Map([...small(12), ["work/run.out", { data: madeUpOutput(++made * 1000, 100) }]]));
      const { doc, store, save } = await workspaceOf([A, B], SAVED);
      await save();
      const raw = inFile(SAVED).names.filter((n) => n.endsWith(".tmp"));
      expect(raw).toHaveLength(12);
      io.folders.delete(A);
      // (a second job, with more of what it read back than there is room for: asked again once no raw outputs are kept)
      io.folders.set(B, new Map(Array.from({ length: 30 }, (_, i) => [`work/${i}.out`, { data: madeUpOutput(++made * 1000, 50) }])));
      io.most = { files: 20, bytes: Infinity };
      const [before, keptRaw] = [io.disk.get(SAVED), () => store.getState().steps!.map((s) => s.keepRaw)];
      const was = doc.history().undoDepth;
      expect((await save(["no raw", "cancel"])).said).toBeNull();
      expect([keptRaw(), io.disk.get(SAVED) === before]).toEqual([[undefined, undefined], true]);
      // (as if it had never been: the atom the save here is drawn before it, and nothing else)
      expect(doc.history().undoDepth).toBe(was + 1);
      // (nothing to be written, after both answers)
      io.noLeave = true;
      expect((await save(["no raw", "all"])).said).toBe("Save failed: Access is denied. (os error 5)");
      expect([keptRaw(), io.disk.get(SAVED) === before]).toEqual([[undefined, undefined], true]);
      io.noLeave = false;
      // (something drawn while it asks, and then undone and more: no step of the page's comes to raw outputs left out)
      const drawn = () => (store.getState().addAtom(0, 9, "O"), "cancel" as const);
      expect((await save(["no raw", drawn])).said).toBeNull();
      expect([keptRaw(), doc.history().undoLabel]).toEqual([[undefined, undefined], "add atom"]);
      for (let i = 0; i < 2; i++) {
        doc.undo();
        expect(keptRaw()).toEqual([undefined, undefined]);
      }
      io.most = null;
      expect((await save()).said).toBeNull();
      expect(inFile(SAVED).names.filter((n) => n.endsWith(".tmp"))).toEqual(raw);
      expect(inFile(SAVED, B).names).toHaveLength(30);
      // (and written: left out from then on, as answered)
      io.most = { files: 20, bytes: Infinity };
      await save(["no raw", "all"]);
      expect([keptRaw(), inFile(SAVED).names]).toEqual([[false, false], ["work/run.out"]]);
    });

    it("asks the first time one goes that only the file has, and keeps the file as it was beside the new one - each time after too, unasked and said, never over a copy kept before", async () => {
      io.folders.set(A, small(60));
      const { save } = await workspaceOf([A, B], SAVED);
      await save();
      const first = io.disk.get(SAVED)!.bytes;
      io.folders.delete(A);
      // (less room than what only the file has takes: as a full file of older jobs' has for those of a new one)
      io.most = { files: 50, bytes: Infinity };
      const gone = await save(["all"]);
      expect(gone.asked!.noRoom).toEqual({ files: 10, only: 10, going: 10, earlier: 0, most: "files" });
      expect(gone.said).toBe(
        "Saved, but 10 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are no longer to be had from their jobs' folders. Don't keep raw outputs on a step makes room. The file as it was is kept beside it as large.meno.bak.",
      );
      expect(io.disk.get(`${SAVED}.bak`)!.bytes).toBe(first);
      // (nothing more to go: said, as each save does that leaves any out; nothing kept beside)
      expect((await save()).said).toBe("Saved, but 10 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are no longer to be had from their jobs' folders. Don't keep raw outputs on a step makes room.");
      expect(io.disk.has(`${SAVED}.1.bak`)).toBe(false);
      const second = io.disk.get(SAVED)!.bytes;
      io.most = { files: 45, bytes: Infinity };
      expect((await save()).said).toContain("5 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are no longer to be had from their jobs' folders. Don't keep raw outputs on a step makes room. The file as it was is kept beside it as large.meno.1.bak.");
      expect([io.disk.get(`${SAVED}.bak`)!.bytes === first, io.disk.get(`${SAVED}.1.bak`)!.bytes === second]).toEqual([true, true]);
    });

    it("asks, and keeps another workspace's file beside the new one, where that is saved over and has any it leaves out that no folder has - and says neither where the file saved to has none", async () => {
      const other = "/made/up/other.meno";
      const more = "Saved, but 10 files of steps' jobs are not in the file: a workspace file keeps at most 10,000 files. They are no longer to be had from their jobs' folders. Don't keep raw outputs on a step makes room.";
      io.folders.set(A, small(60));
      const { save } = await workspaceOf([A], SAVED);
      await save();
      const full = io.disk.get(SAVED)!.bytes;
      io.folders.delete(A);
      io.most = { files: 50, bytes: Infinity };
      // (to a file of its own: the one saved to before stays, and has them)
      io.picked = other;
      const away = await save(["all"], "saveAs");
      expect([away.asked!.noRoom, away.said]).toEqual([{ files: 10, only: 10, going: 0, earlier: 0, most: "files" }, more]);
      expect((await save()).said).toBe(more);
      // (over the one that has them: asked again, though it was asked of the other - cancelled, that file is as it was)
      io.picked = SAVED;
      const back = await save(["cancel"], "saveAs");
      expect(back.asked!.noRoom).toEqual({ files: 10, only: 10, going: 10, earlier: 0, most: "files" });
      expect(io.disk.get(SAVED)!.bytes).toBe(full);
      expect((await save(["all"], "saveAs")).said).toBe(`${more} The file as it was is kept beside it as large.meno.bak.`);
      expect(io.disk.get(`${SAVED}.bak`)!.bytes).toBe(full);
      // (from then on they are in the copy alone: no second one - and, with room for them, all kept again from there)
      expect((await save()).said).toBe(more);
      expect([...io.disk.keys()].filter((p) => p.endsWith(".bak"))).toEqual([`${SAVED}.bak`]);
      io.most = { files: 60, bytes: Infinity };
      expect((await save()).said).toBeNull();
      const now = inFile(SAVED);
      expect([new Set(now.names).size, new Set(now.data.map(sha256Hex)).size, now.left]).toEqual([60, 60, []]);
    });

    it("keeps another workspace's file beside the new one where its step was pasted into this one, and this one is saved over it with room for a part", async () => {
      const other = "/made/up/other.meno";
      io.folders.set(A, small(30));
      io.folders.set(B, new Map([...small(30)].map(([name]) => [name, { data: madeUpOutput(++made * 1000, 100), role: "raw" as const }])));
      const saved = async (job: string, path: string) => {
        await (await workspaceOf([job], path)).save();
        return (JSON.parse(readMenoFile(io.disk.get(path)!.bytes).workspace) as { steps: WorkflowStep[] }).steps[0].ran!.kept!;
      };
      const kept = [...(await saved(A, SAVED)), ...(await saved(B, other))];
      const theirs = io.disk.get(other)!.bytes;
      io.folders.clear();
      const { save } = await workspaceOf([A, B], SAVED, kept);
      io.most = { files: 45, bytes: Infinity };
      io.picked = other;
      const { asked, said } = await save(["all"], "saveAs");
      expect(asked!.noRoom).toMatchObject({ files: 15, only: 15, going: 15 });
      expect(said).toContain("The file as it was is kept beside it as other.meno.bak.");
      expect(io.disk.get(`${other}.bak`)!.bytes).toBe(theirs);
    });

    it("keeps the file beside the new one where another program holds it as the save looks in it, though it is let go before it is written: what is found nowhere may be there", async () => {
      io.folders.set(A, small(12));
      io.most = { files: 50, bytes: Infinity };
      const { save } = await workspaceOf([A], SAVED);
      await save();
      const full = io.disk.get(SAVED)!.bytes;
      io.folders.delete(A);
      io.shut.add(SAVED);
      expect((await save()).said).toBe("Saved, but 12 files of steps' jobs are not in the file: they could not be read. The file as it was is kept beside it as large.meno.bak.");
      expect(io.disk.get(`${SAVED}.bak`)!.bytes).toBe(full);
      expect(inFile(SAVED).data).toEqual([]);
      // (looked in: nothing is missing, and nothing kept beside)
      io.shut.clear();
      io.disk.delete(`${SAVED}.bak`);
      expect((await save()).said).toBeNull();
      expect(io.disk.has(`${SAVED}.bak`)).toBe(false);
    });

    it("looks in a file that another program held once more as the new one is to be written: let go then, it keeps no copy where nothing is missing, and has what only that file had", async () => {
      io.folders.set(A, small(12));
      io.most = { files: 50, bytes: Infinity };
      const { save } = await workspaceOf([A], SAVED);
      await save();
      const names = inFile(SAVED).names;
      expect(names).toHaveLength(12);
      for (const [folder, looks] of [[true, 1], [false, 2]] as const) {
        if (!folder) io.folders.delete(A);
        io.shut.add(SAVED);
        io.shutFor = looks;
        expect([folder, (await save()).said, inFile(SAVED).names, io.shut.size, io.disk.has(`${SAVED}.bak`)]).toEqual([folder, null, names, 0, false]);
      }
      // (what is then found in it, and finds no room, asked about as ever)
      io.most = { files: 10, bytes: Infinity };
      const before = io.disk.get(SAVED)!.bytes;
      io.shut.add(SAVED);
      io.shutFor = 2;
      const { asked } = await save(["all"]);
      expect(asked!.noRoom).toMatchObject({ files: 2, only: 2, going: 2 });
      expect([inFile(SAVED).names.length, io.disk.get(`${SAVED}.bak`)!.bytes === before]).toEqual([10, true]);
    });

    it("keeps another workspace's file saved over beside the new one, where it cannot be looked in - held by another program, or no workspace at all - and any it leaves out is found nowhere", async () => {
      io.folders.set(A, small(60));
      const { save } = await workspaceOf([A], SAVED);
      await save();
      io.folders.delete(A);
      io.most = { files: 50, bytes: Infinity };
      for (const [name, bytes] of [
        ["held", io.disk.get(SAVED)!.bytes],
        ["none", new Uint8Array([1, 2, 3])],
      ] as const) {
        const over = `/made/up/${name}.meno`;
        io.disk.set(over, { bytes, mtime: ++io.clock });
        if (name === "held") io.shut.add(over);
        io.picked = over;
        const { asked, said } = await save(["all"], "saveAs");
        expect(asked!.noRoom).toEqual({ files: 10, only: 10, going: 10, earlier: 0, most: "files" });
        expect(said).toContain(`The file as it was is kept beside it as ${name}.meno.bak.`);
        expect(io.disk.get(`${over}.bak`)!.bytes).toBe(bytes);
      }
    });

    describe("a file of a step's job that this workspace left out before, opened anew and saved over another that may have its last copy", () => {
      const other = "/made/up/other.meno";
      /** What a workspace's file keeps of `A`'s 12 files, saved to `path`; its folder gone since. */
      const whole = async (path: string) => {
        io.most = { files: 50, bytes: Infinity };
        io.folders.set(A, small(12));
        await (await workspaceOf([A], path)).save();
        io.folders.delete(A);
        const file = readMenoFile(io.disk.get(path)!.bytes);
        return { bytes: io.disk.get(path)!.bytes, kept: (JSON.parse(file.workspace) as { steps: WorkflowStep[] }).steps[0].ran!.kept![0] };
      };
      const beside = "The file as it was is kept beside it as other.meno.bak: it may have files of steps' jobs that this one does not.";
      // (its job's folder gone, and this workspace with no record of the job)
      const NOTHING_OF_IT = "Saved, but the files of 1 job of Optimise are not in the file: its folder was not found or could not be read.";

      it("finds them there again where they could not be read as this one was made, their file held by another program then", async () => {
        const there = await whole(other);
        // (opened, and saved as another while it is held: not had, each still known by its SHA-256)
        const first = await workspaceOf([A], other, [there.kept]);
        io.shut.add(other);
        io.picked = SAVED;
        expect((await first.save([], "saveAs")).said).toBe("Saved, but 12 files of steps' jobs are not in the file: they could not be read.");
        const left = inFile(SAVED).left;
        expect(left.map(({ why, gone, sha256, role }) => [why, gone, sha256, role])).toEqual(there.kept.files.map((f) => ["not had", true, f.sha256, "raw"]));
        // (let go; the new one opened, and saved over it: they are in it)
        io.shut.clear();
        const { save } = await workspaceOf([A], SAVED, [{ job: A, files: [], left }]);
        io.picked = other;
        expect((await save([], "saveAs")).said).toBeNull();
        expect([inFile(other).names.length, inFile(other).left]).toEqual([12, []]);
      });

      it("keeps that file beside the new one where it is held as the save looks in it: one left out for want of room before, each still said to be so", async () => {
        const there = await whole(other);
        io.most = { files: 9, bytes: Infinity };
        const first = await workspaceOf([A], other, [there.kept]);
        io.picked = SAVED;
        await first.save(["all"], "saveAs");
        const { names, left } = inFile(SAVED);
        expect([names.length, new Set(left.map((l) => l.why))]).toEqual([9, new Set(["no room"])]);
        const { save } = await workspaceOf([A], SAVED, [{ job: A, files: there.kept.files.filter((f) => names.includes(f.name)), left: left.map((l, k) => (k ? l : { ...l, why: "not had" as const })) }]);
        io.shut.add(other);
        io.picked = other;
        expect((await save([], "saveAs")).said).toBe(`Saved. ${beside}`);
        expect(io.disk.get(`${other}.bak`)!.bytes).toBe(there.bytes);
        // (why each was left out, as it was said then)
        expect(inFile(other).left.map((l) => l.why)).toEqual(["not had", "no room", "no room"]);
      });

      // (what this workspace says of the last of the 12, which the other file alone has: every way it comes to be left out, and every
      //  way its record is poorer than what it was - an earlier Meno drops what it does not know as it saves)
      type One = KeptJob["files"][number];
      const left = (why: "raw" | "not had" | "no room", more: object = {}) => (there: KeptJob, last: One): KeptJob => ({ job: A, files: there.files.slice(0, 11), left: [{ name: last.name, size: last.size, why, ...more }] });
      const known = (why: "not had" | "no room") => (there: KeptJob, last: One) => left(why, { gone: true, sha256: last.sha256, role: last.role })(there, last);
      it.each<[string, (there: KeptJob, last: One) => KeptJob | null, boolean]>([
        ["not had", known("not had"), true],
        ["not had, its SHA-256 not said, as Meno 0.1.37 wrote it", left("not had"), true],
        ["not had, its size not known", left("not had", { size: 0 }), true],
        ["no room, no folder having it", known("no room"), true],
        ["no room, its folder having it then, and gone since", left("no room"), true],
        ["another version of it left out", left("no room", { size: 5, gone: true, sha256: "5".repeat(64), role: "raw" }), true],
        ["left out by choice, its step keeping raw outputs again", left("raw"), true],
        ["in a folder not looked through", left("not had", { name: "work" }), true],
        ["one of those left out no longer named", (there) => ({ job: A, files: there.files.slice(0, 10), left: [{ name: there.files[10].name, size: 9, why: "no room" }] }), true],
        ["none of those left out named", (there) => ({ job: A, files: there.files.slice(0, 11) }), true],
        ["nothing of the job named", () => ({ job: A, files: [] }), true],
        ["no record of the job at all", () => null, true],
        ["nothing left out: all the file has is in this one", (there) => there, false],
        ["one left out that the file has not", (there) => ({ ...there, left: [{ name: "work/other.tmp", size: 9, why: "not had" }] }), false],
      ])("asks that file what it has, whatever this one says of it: %s", async (_, of, keeps) => {
        const there = await whole(other);
        const last = there.kept.files[11];
        const kept = of(there.kept, last);
        const { save } = await workspaceOf([A], SAVED, kept ? [kept] : undefined);
        io.picked = other;
        // (found by its SHA-256, it would be in this one again: found nowhere, as where the file has it damaged)
        const shut = kept?.left?.[0]?.sha256 === last.sha256;
        if (shut) io.shut.add(other);
        const { said } = await save([], "saveAs");
        expect(io.disk.get(`${other}.bak`)?.bytes).toBe(keeps ? there.bytes : undefined);
        if (!shut) expect(said).toBe(keeps ? (kept ? `Saved. ${beside}` : `${NOTHING_OF_IT} ${beside}`) : null);
      });

      it.each<[string, (kept: KeptJob[] | undefined) => KeptJob[] | undefined]>([
        ["naming only some of them", (kept) => kept!.map((k) => ({ ...k, files: k.files.slice(0, 2) }))],
        ["having no record of the job", () => undefined],
      ])("keeps that file for the job files in it that no record of its own names: %s", async (_, change) => {
        const there = await whole(other);
        const all = unzipSync(there.bytes);
        const was = JSON.parse(new TextDecoder().decode(all["workspace.json"])) as { steps: WorkflowStep[] };
        const steps = was.steps.map((x) => ({ ...x, ran: { ...x.ran!, kept: change(x.ran!.kept) } }));
        const poor = zipSync({ ...all, "workspace.json": new TextEncoder().encode(JSON.stringify({ ...was, steps })) });
        io.disk.set(other, { bytes: poor, mtime: ++io.clock });
        const { save } = await workspaceOf([A], SAVED, [{ job: A, files: there.kept.files.slice(0, 2) }]);
        io.picked = other;
        expect((await save([], "saveAs")).said).toBe(`Saved. ${beside}`);
        expect(io.disk.get(`${other}.bak`)!.bytes).toBe(poor);
      });

      it("keeps nothing beside for one that is a file of this workspace's own too, on its page: the new one has it", async () => {
        const there = await whole(other);
        const last = there.kept.files[11];
        const { store, save } = await workspaceOf([A], SAVED, [{ job: A, files: there.kept.files.slice(0, 11) }]);
        store.getState().addTexts([{ name: "notes.txt", text: new TextDecoder().decode(readMenoFile(there.bytes).data(last.sha256)!) }]);
        io.picked = other;
        expect((await save([], "saveAs")).said).toBeNull();
        expect(inFile(other).names).toHaveLength(11);
        expect(readMenoFile(io.disk.get(other)!.bytes).files.map((f) => f.sha256)).toContain(last.sha256);
        expect(io.disk.has(`${other}.bak`)).toBe(false);
      });

      it("asks it of the jobs of a run under way as well: this workspace saved while they ran, the other once they had ended", async () => {
        const there = await whole(other);
        const running = { at: 1, input: "in", options: {}, jobs: [{ id: A, entries: [0], reads: [] }] };
        const { save, doc } = await workspaceOf([A], SAVED);
        doc.amend((d) => ({ ...d, steps: d.steps?.map(({ ran: _, ...x }) => ({ ...x, running })) }));
        io.picked = other;
        expect((await save([], "saveAs")).said).toBe(`Saved. ${beside}`);
        expect(io.disk.get(`${other}.bak`)!.bytes).toBe(there.bytes);
        // (its folder here still, all of it in it: nothing goes)
        io.disk.delete(`${other}.bak`);
        const folder: Folder = new Map(there.kept.files.map((f) => [f.name, { data: readMenoFile(there.bytes).data(f.sha256)!, role: "raw" }]));
        io.folders.set(A, folder);
        io.disk.set(other, { bytes: there.bytes, mtime: ++io.clock });
        expect((await save([], "saveAs")).said).toBeNull();
        expect(io.disk.has(`${other}.bak`)).toBe(false);
      });

      it("keeps nothing beside for what a step leaves out by choice, nor for a job this workspace's steps do not have", async () => {
        const there = await whole(other);
        const { save, doc } = await workspaceOf([A], SAVED);
        doc.amend((d) => ({ ...d, steps: d.steps?.map((x) => ({ ...x, keepRaw: false })) }));
        io.picked = other;
        expect((await save([], "saveAs")).said).toBe(NOTHING_OF_IT);
        expect(io.disk.has(`${other}.bak`)).toBe(false);
        // (another's workspace: replaced, as the system's own question asked)
        io.disk.set(other, { bytes: there.bytes, mtime: ++io.clock });
        expect((await (await workspaceOf([B], SAVED)).save([], "saveAs")).said).toBe(NOTHING_OF_IT);
        expect(io.disk.has(`${other}.bak`)).toBe(false);
      });
    });

    it("keeps nothing beside as a workspace is saved over its own file again and again, whatever is gone from its jobs' folders", async () => {
      io.most = { files: 1000, bytes: Infinity };
      io.folders.set(A, small(200));
      io.folders.set(B, small(100));
      const { save, doc } = await workspaceOf([A, B], SAVED);
      const before = new Uint8Array([1, 2, 3]);
      io.disk.set(`${SAVED}.bak`, { bytes: before, mtime: ++io.clock });
      const again = async () => {
        expect((await save()).said).toBeNull();
        // (nor is one kept beside before written over)
        expect([...io.disk.keys()].filter((k) => k.endsWith(".bak"))).toEqual([`${SAVED}.bak`]);
        expect(io.disk.get(`${SAVED}.bak`)!.bytes).toBe(before);
        return [inFile(SAVED, A).names.length, inFile(SAVED, B).names.length];
      };
      expect(await again()).toEqual([200, 100]);
      expect(await again()).toEqual([200, 100]);
      // (a folder gone; a file thrown away in the other)
      io.folders.delete(A);
      expect(await again()).toEqual([200, 100]);
      io.folders.get(B)!.delete("work/005.tmp");
      expect(await again()).toEqual([200, 100]);
      // (its raw outputs left out by choice)
      doc.amend((d) => ({ ...d, steps: d.steps?.map((x) => ({ ...x, keepRaw: false })) }));
      expect(await again()).toEqual([0, 0]);
      expect(await again()).toEqual([0, 0]);
    });

    it("keeps the file beside the new one, once, where a folder's file is shorter now than the one it has: emptied, or cut short", async () => {
      io.most = { files: 1000, bytes: Infinity };
      const [out, orbitals] = [madeUpOutput(++made * 1000, 5000), madeUpOutput(++made * 1000, 5000)];
      const folder: Folder = new Map([["work/run.out", { data: out }], ["work/job.gbw", { data: orbitals, role: "raw" }], ["work/run.inp", { data: madeUpOutput(++made * 1000, 100) }]]);
      io.folders.set(A, folder);
      const { save } = await workspaceOf([A], SAVED);
      await save();
      const was = io.disk.get(SAVED)!.bytes;
      folder.set("work/run.out", { data: new Uint8Array() });
      folder.set("work/job.gbw", { data: orbitals.slice(0, 40), role: "raw" });
      expect((await save()).said).toBe(`Saved. The file as it was is kept beside it as ${SAVED.split("/").pop()}.bak: it may have files of steps' jobs that this one does not.`);
      expect(io.disk.get(`${SAVED}.bak`)!.bytes).toBe(was);
      expect((await save()).said).toBeNull();
      expect([...io.disk.keys()].filter((k) => k.endsWith(".bak"))).toEqual([`${SAVED}.bak`]);
    });

    it.each([
      ["all of whose folder Meno looks at", Infinity, null],
      ["whose folder holds more than Meno looks at", 5, "Saved, but not every file of a step's job is in the file: its folder holds more than Meno looks through."],
    ])("keeps nothing beside at save after save as an output grows, of a job %s - but once where it goes over another's file that has it as it was", async (_, looksAt, says) => {
      io.most = { files: 1000, bytes: Infinity };
      io.looksAt = looksAt;
      const out = madeUpOutput(++made * 1000, 20_000);
      const folder: Folder = new Map([...small(20), ["work/run.out", { data: out.slice(0, 1000) }]]);
      const other = "/made/up/other.meno";
      io.folders.set(A, folder);
      const { save } = await workspaceOf([A], SAVED);
      for (let k = 1; k <= 10; k++) {
        folder.set("work/run.out", { data: out.slice(0, 1000 * k) });
        const { said } = await save();
        expect(said).toBe(says);
        // (another made anew each time, as long)
        folder.set("work/001.tmp", { data: new TextEncoder().encode(`made anew ${String(k).padStart(8, "0")}`), role: "raw" });
        if (k === 2) io.disk.set(other, io.disk.get(SAVED)!);
      }
      expect([...io.disk.keys()].filter((p) => p.endsWith(".bak"))).toEqual([]);
      const older = io.disk.get(other)!.bytes;
      io.picked = other;
      const { said } = await save([], "saveAs");
      expect(said).toContain("other.meno.bak");
      expect(io.disk.get(`${other}.bak`)!.bytes).toBe(older);
      expect([...io.disk.keys()].filter((p) => p.endsWith(".bak"))).toEqual([`${other}.bak`]);
    });

    it("saves with fewer where the file came to more than was counted - asked first, as any it leaves out are", async () => {
      const [a, b] = [madeUpOutput(++made * 1000, 40_000), madeUpOutput(++made * 1000, 40_000)];
      io.folders.set(A, new Map([["work/a.out", { data: a }]]));
      const { save } = await workspaceOf([A, B], SAVED);
      await save();
      // (what the file has of the first counted at what it was packed to, its folder gone; the second new)
      io.folders.delete(A);
      io.folders.set(B, new Map([["work/b.out", { data: b }]]));
      io.most = { files: 100, bytes: 90_000 };
      io.refusedPast = io.disk.get(SAVED)!.bytes.length + 1000;
      const sent = io.sent.length;
      const { said, asked } = await save(["all"]);
      expect(asked!.noRoom).toMatchObject({ files: 1, most: "bytes" });
      expect(said).toContain("Saved, but 1 file of a step's job is not in the file");
      expect([io.sent.length - sent, inFile(SAVED).data]).toEqual([2, [a]]);
      // (still past it with none of them: said why, and the file there as it was)
      io.refusedPast = 10;
      const was = io.disk.get(SAVED)!.bytes;
      const { said: failed } = await save();
      expect(failed).toContain("a workspace file Meno can open again holds at most");
      expect(io.disk.get(SAVED)!.bytes).toBe(was);
    });
  });
});
