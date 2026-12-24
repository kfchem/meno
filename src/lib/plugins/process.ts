/**
 * A plugin's worker (docs/PLUGINS.md, *When plugins run*): started the
 * first time anything asks it - a role it fills (lib/roles/worker), a file
 * it reads or writes, a step it fills (lib/calc/workers) - and asked by all
 * of them, each through a client of its own whose questions' ids it shares;
 * kept while it is used - stopped once unused for 15 minutes with no job of
 * its plugin waiting or running (./idle), as when the plugin is taken away
 * or Meno quits - and started again when next asked, as if it stops of
 * itself. The plugin must be set up: setting it up - asking first for the
 * network - is for whoever asks to do. A worker has no business on the
 * network; the app keeps it off it.
 *
 * Its questions wait on the host, in its queue (./queue), and are handed to
 * it one at a time, each one's time running from its hand-over: a question
 * past its time, or let go of, ends only the worker that is on it, and what
 * waits goes to the worker started in its place.
 *
 * Those that can take long (./long) - conformers searched, say - are asked
 * of a second worker, the same program, started the first time one is
 * asked and stopped once unused for 5 minutes: so that what is quick, a
 * SMILES put down, never waits behind them. A plugin whose questions are
 * all of one kind keeps one worker.
 *
 * It says it is ready, and its version - that of what it brings, as it
 * runs - in its first line: `{"event": "ready", "version": ...}`. A plugin
 * that downloads files besides its environment is given the folder they
 * are kept in as its one argument.
 *
 * A plugin that brings a bridge (./roles `bridge`: the outside entrance's)
 * runs no worker: whoever asks, none of it is started. A program outside
 * Meno starts its bridge, and Meno's backend listens for it itself.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { appLocalDataDir, join } from "@tauri-apps/api/path";
import { ensurePyEnv, pluginFilesFolder, pyEnvReady } from "../pyEnv";
import type { PythonPlugin } from "../calc/catalog";
import { counter, ReaderClient, type Queue, type Watch } from "../calc/client";
import { WorkerQueue, type QueueWorker } from "./queue";
import { searchFree } from "./searchFree";
import { idleWatch, watchAll, type IdleWatch } from "./idle";
import { longOf, twoKinds } from "./long";
import { awake, type AwakeWatch } from "./awake";
import { liveJobsOf } from "../jobs";
import { ChemClient } from "../roles/client";
import { ROLES } from "./roles";

/** A plugin's worker, running: its clients - for files and steps, and for the roles it fills - its process, and its version. */
export type PluginWorker = { reader: ReaderClient; chem: ChemClient; id: string; version: string };

/** A converse request, as the clients write one (roles/client `request`): its id, then its op. */
const CONVERSE = /^\{"id":\d+,"op":"converse"[,}]/;

/** How long a worker's first import may take: a cold start is slow. */
const READY_MS = 90_000;

/** A worker's process, running and ready: its id and version, and how it is handed a question or stopped. */
type Running = QueueWorker & { id: string; version: string };

/** How long the worker for what takes long is kept unused: shorter than the first's, as it holds more while it lives. */
export const LONG_IDLE_MS = 5 * 60_000;

/**
 * A plugin's worker as Meno keeps it: its queue, and the clock and hold of the process running now, which its questions are
 * told to; the first, or the one for what takes long (`long`).
 */
type Slot = { queue: WorkerQueue; watch: Watch | null; long: boolean };

/** A plugin's clients, shared by all that ask it, and its workers: the first, and the one for what takes long, once asked. */
type Pool = { p: PythonPlugin; reader: ReaderClient; chem: ChemClient; first: Slot; long?: Slot; lines: Set<(line: string) => void> };

const pools = new Map<string, Pool>();
const whenStopped = new Set<(plugin: string) => void>();

/** Whether a plugin brings a bridge, and so runs no worker (./roles `bridge`): the outside entrance's. */
const bringsBridge = (p: PythonPlugin) => p.roles.some((r) => "bridge" in ROLES[r]);

/** Hears each plugin whose worker stops - taken away, unused, or gone of itself; the function returned stops hearing. */
export function onWorkerStopped(f: (plugin: string) => void): () => void {
  whenStopped.add(f);
  return () => whenStopped.delete(f);
}

/** Whether a plugin's worker is running, or starting. */
export const workerRunning = (plugin: string): boolean => !!pools.get(plugin)?.first.queue.alive();

/** A plugin's worker, started the first time it is asked for; the plugin must be set up. */
export function workerOf(p: PythonPlugin): Promise<PluginWorker> {
  // (one that brings a bridge: nothing started, nothing kept for it - its environment gives a program outside Meno its Python alone)
  if (bringsBridge(p)) return Promise.reject(new Error(`${p.name} starts nothing in Meno: a program outside Meno starts what it brings.`));
  const pool = poolOf(p);
  return pool.first.queue.up().then((w) => ({ reader: pool.reader, chem: pool.chem, id: (w as Running).id, version: (w as Running).version }));
}

/** Stops a plugin's worker, where it runs: as the plugin is taken away, say (`reason` says why to what was waiting on it). */
export async function stopWorker(plugin: string, reason = `${plugin} was taken away`): Promise<void> {
  const pool = pools.get(plugin);
  if (!pool) return;
  pools.delete(plugin);
  // (said at once, before anything is waited for: what keeps it - roles/worker's - lets it go now, not after the kill)
  whenStopped.forEach((f) => f(plugin));
  pool.reader.close(reason);
  pool.chem.close(reason);
  await Promise.all([pool.first.queue.close(), pool.long?.queue.close()]);
}


/** A plugin's clients and its worker's queue, made the first time it is asked for: none started yet. */
function poolOf(p: PythonPlugin): Pool {
  const there = pools.get(p.id);
  if (there) return there;
  const lines = new Set<(line: string) => void>();
  // (the clients hand their questions to the queue, which sends each: nothing is sent past it)
  const transport = { send: () => undefined, listen: (f: (line: string) => void) => (lines.add(f), () => void lines.delete(f)) };
  const ids = counter();
  const where = new Map<number, Slot>();
  // (what takes long asked of the second worker, where the plugin asks for both kinds: ./long)
  const long = twoKinds(p) ? longOf(p) : null;
  const queue: Queue = {
    ask: (q) => {
      const slot = long?.has(q.op) ? (pool.long ??= slotOf(() => pool, true)) : pool.first;
      where.set(q.id, slot);
      slot.queue.ask({
        ...q,
        fail: (why) => {
          where.delete(q.id);
          q.fail(why);
        },
      });
    },
    settled: (id) => taken(id)?.queue.settled(id),
    overdue: (id) => taken(id)?.queue.overdue(id),
    cancel: (id) => taken(id)?.queue.cancel(id),
  };
  const taken = (id: number) => {
    const slot = where.get(id);
    where.delete(id);
    return slot;
  };
  const pool: Pool = { p, lines, reader: new ReaderClient(p.name, transport, undefined, ids, queue), chem: new ChemClient(transport, undefined, p.name, ids, queue, { conformers: searchFree(p) }), first: slotOf(() => pool, false) };
  pools.set(p.id, pool);
  return pool;
}

/** A worker of a plugin's, as its queue starts it - none running yet: the first, or the one for what takes long. */
function slotOf(pool: () => Pool, long: boolean): Slot {
  const slot: Slot = {
    watch: null,
    long,
    queue: new WorkerQueue(
      () => start(pool(), slot),
      {
        sent: (id) => slot.watch?.sent(id),
        settled: (id) => slot.watch?.settled(id),
        overdue: (id) => slot.watch?.overdue(id),
      },
      // (stopped, or gone of itself, with nothing waiting: said to be stopped - its plugin's still, not one started since)
      () => {
        const p = pool().p;
        if (pools.get(p.id) === pool() && slot === pool().first) whenStopped.forEach((f) => f(p.id));
      },
    ),
  };
  return slot;
}

type Line = { id: string; line: string };

/** How many of the last lines a worker wrote to its standard error are kept: the last says why one that stopped as it started did. */
const ERR_LINES = 5;

async function start(pool: Pool, slot: Slot): Promise<Running> {
  const p = pool.p;
  if (!(await pyEnvReady(p.profile))) throw new Error(`${p.name} is not added: add it in Settings, Plugins.`);
  const python = await ensurePyEnv(p.profile);
  // (its worker in the folder of its version in use, in Meno's local data folder: lib/plugins/known)
  const script = await join(await appLocalDataDir(), p.worker);
  const files = await pluginFilesFolder(p);
  // (heard from before the worker's id is known, so that nothing it says
  // first is missed; kept to its own lines once it is)
  let id: string | null = null;
  // (stopped by Meno - held past its time, let go of, unused, taken away: what it says from then on, and its exit, are no one's)
  let stopped = false;
  let saidReady: (version: string) => void = () => {};
  let notReady: (e: Error) => void = () => {};
  const ready = new Promise<string>((resolve, reject) => {
    saidReady = resolve;
    notReady = reject;
  });
  const early: Line[] = [];
  const hear = (m: Line) => {
    if (id === null) return void early.push(m);
    if (m.id !== id || stopped) return;
    idle.heard();
    if (m.line.includes('"ready"')) {
      try {
        const said = JSON.parse(m.line) as { event?: string; version?: string };
        if (said.event === "ready") saidReady(said.version ?? "");
      } catch {
        /* not its first line: what its library printed, say */
      }
    }
    pool.lines.forEach((f) => f(m.line));
  };
  // (unused long enough: stopped, and started afresh when next asked)
  const idle: IdleWatch = idleWatch(() => stopIfUnused(pool, slot, () => stopped || exited), slot.long ? LONG_IDLE_MS : undefined);
  // (the computer kept awake while it works on a question long: ./awake)
  const kept: AwakeWatch = awake.watch();
  const own = watchAll(idle, kept);
  slot.watch = own;
  // (what its queue holds already - the questions that waited for it - held by its clock from now)
  for (const q of slot.queue.held()) own.sent(q);
  const unwatch = () => {
    idle.end();
    kept.end();
    if (slot.watch === own) slot.watch = null;
  };
  const errs: Line[] = [];
  const stopErr = await listen<string>("ext:stderr", (e) => {
    const m: Line = JSON.parse(e.payload);
    if (id === null || m.id === id) errs.push(m);
    if (errs.length > ERR_LINES * 4) errs.splice(0, errs.length - ERR_LINES * 4);
  });
  const stopOut = await listen<string>("ext:stdout", (e) => hear(JSON.parse(e.payload)));
  const unhear = () => {
    stopOut();
    stopExit();
    stopErr();
  };
  let wasReady = false;
  let exited = false;
  let running: Running | null = null;
  const stopExit = await listen<string>("ext:exit", (e) => {
    if (JSON.parse(e.payload).id !== id) return;
    exited = true;
    unwatch();
    unhear();
    if (stopped) return;
    // (gone as it started: why, as it said - a module it could not import, say)
    const told = errs.filter((m) => m.id === id && m.line.trim());
    const why = told.length ? told[told.length - 1].line.trim() : null;
    if (!wasReady) return notReady(new Error(`${p.name} stopped as it started${why ? `: ${why}` : ""}`));
    // (gone of itself: what it was on, and what waits, fail, saying so; started again when next asked)
    if (running) slot.queue.gone(running, `${p.name} stopped`);
  });
  try {
    id = await invoke<string>("ext_spawn_sidecar", { payload: { entry: python, args: ["-u", script, ...(files ? [files] : [])] } });
  } catch (e) {
    // (not started: nothing left listening)
    unwatch();
    unhear();
    throw e;
  }
  const worker = id;
  for (const m of early.splice(0)) hear(m);
  // (what it was on taken back by whoever asked it: said to the backend, whose record of the network then says so - src-tauri/src/net.rs `take_back`)
  const kill = (takenBack = false) => {
    if (stopped || exited) return Promise.resolve();
    stopped = true;
    unwatch();
    return invoke("ext_kill", { id: worker, ...(takenBack ? { takenBack } : {}) }).then(
      () => undefined,
      () => undefined,
    );
  };
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const version = await Promise.race([
      ready,
      new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`${p.name} did not start in time`)), READY_MS))),
    ]).finally(() => clearTimeout(timer));
    wasReady = true;
    running = {
      id: worker,
      version,
      // (a converse request goes by the one way the backend takes it, which adds the person's key: src-tauri/src/model.rs)
      send: (line) => (CONVERSE.test(line) ? invoke("ext_converse", { id: worker, request: line }) : void invoke("ext_stdin", { id: worker, data: line + "\n" })),
      stop: kill,
    };
    return running;
  } catch (e) {
    void kill();
    throw e;
  }
}

/**
 * A worker gone unused (./idle) stopped - unless a job of its plugin waits
 * or runs, or it is asked something meanwhile: kept. Nothing waits on it,
 * so its stopping is no one's error; the next question starts it afresh,
 * saying so as a first start does. True where it is stopped, or gone.
 */
async function stopIfUnused(pool: Pool, slot: Slot, ended: () => boolean): Promise<boolean> {
  if (ended() || pools.get(pool.p.id) !== pool) return true;
  // (the one for what takes long: kept while it is on something, whatever the plugin's jobs - the first stays for them)
  if (slot.long) return slot.queue.idle();
  // (jobs not known: kept, to be looked at again)
  const live = await liveJobsOf(pool.p.id).catch(() => null);
  if (ended() || pools.get(pool.p.id) !== pool) return true;
  if (!live || live.length || slot.queue.busy()) return false;
  // (said before it is killed - what keeps it, roles/worker's, lets it go first: ./queue `down`)
  return slot.queue.idle();
}
