import { create } from "zustand";
import { setUpFailed } from "../plugins/failureSaid";
import { ensurePyEnv, pyEnvReady, removePyEnv, setUpQuestions, SetUpStopped, stopSetUp } from "../pyEnv";
import { ALL_PLUGINS, anyPluginById, DEPENDS_REFUSED, manifestOf, pluginName, pluginsUsedBy, pluginsUsing, READERS, runs, type Plugin, type PythonPlugin, type ReaderPlugin } from "./catalog";
import { askToConnectAll, type ConsentRequest } from "../net/network";
import { registerKinds } from "../io/kinds";
import type { Manifest } from "../plugins/manifest";
import type { ReaderClient, Reader } from "./client";
import { menoReader } from "./builtin";
import { stopWorker, workerOf } from "../plugins/process";
import { useAppSettings } from "../settings/appSettings";
import { forThisSystem, systemHere } from "../plugins/here";
import { inRange, rangeSaid } from "../plugins/depends";
import { offersOf } from "../plugins/catalogue";
import { getPlugin, onlineEntry, useOnline } from "../plugins/online";
import { onPluginsChanged } from "../plugins/known";
import { stopJobsAndWait } from "../jobs";

/**
 * The plugins on this computer, and the readers' workers: a plugin is added
 * - its environment set up, asking first for the network - in Settings,
 * *Plugins*, and taken away there; a plugin that fills a role is set up as
 * well the first time the role is needed, unless it was taken away
 * (lib/roles/worker). Its worker is started the first time it is asked to
 * read, write or do a step - or fill a role - then kept while it is used,
 * one for all of these (lib/plugins/process). Meno's own reading is always
 * there, and runs in the app (./builtin). The kinds a plugin brings are
 * registered while it is added, and only then (lib/io/kinds).
 */
export type ReaderState = "absent" | "waiting" | "adding" | "added" | "removing";

export const useReaders = create<{
  /** Each reader's, by id; unknown until looked at. */
  state: Record<string, ReaderState>;
  /** What went wrong last, for a reader, in words. */
  problem: Record<string, string>;
}>(() => ({ state: {}, problem: {} }));

const setState = (id: string, state: ReaderState, problem?: string) => {
  useReaders.setState((s) => ({
    state: { ...s.state, [id]: state },
    problem: problem ? { ...s.problem, [id]: problem } : Object.fromEntries(Object.entries(s.problem).filter(([k]) => k !== id)),
  }));
  registerAll();
};

/**
 * The kinds of the plugins added - until one is taken away - registered with
 * Meno's own; and those only plugins not added read, to name them for a file
 * nothing added reads: those here, and those on offer online, none of them
 * here, made for this system and this Meno.
 */
function registerAll(): void {
  const now = useReaders.getState().state;
  const catalogue = useOnline.getState().catalogue;
  const here = new Map(ALL_PLUGINS.map((p) => [p.id, p.version]));
  registerKinds(
    Object.keys(now)
      .filter((p) => now[p] === "added" || now[p] === "removing")
      .map(manifestOf)
      .filter((m): m is Manifest => m != null),
    ALL_PLUGINS.map((p) => manifestOf(p.id)).filter((m): m is Manifest => m != null),
    catalogue ? offersOf(catalogue, here, systemHere()).flatMap((o) => (o.offer === "add" ? [o.entry] : [])) : [],
  );
}

// (and again as the plugins online are listed, or the list is let go of - and as one is put in place or taken away: lib/plugins/known)
useOnline.subscribe((s, was) => s.catalogue !== was.catalogue && registerAll());
onPluginsChanged(registerAll);

let meno: Reader | null = null;

/** The readers - and plugins - added on this computer, looked at afresh: Meno's own always; one that runs nothing unless taken away. */
export async function addedReaders(plugins: readonly (ReaderPlugin | Plugin)[] = READERS): Promise<Set<string>> {
  const added = new Set<string>();
  for (const p of plugins) {
    if (p.builtin) {
      setState(p.id, "added");
      added.add(p.id);
      continue;
    }
    const here = useReaders.getState().state[p.id];
    if (here === "waiting" || here === "adding" || here === "removing") continue;
    const ready = runs(p) ? await pyEnvReady(p.profile) : !useAppSettings.getState().plugins.removed.includes(p.id);
    // (one not added keeps what went wrong as it was last added: said until it is added again, never taken away by looking)
    setState(p.id, ready ? "added" : "absent", ready ? undefined : useReaders.getState().problem[p.id]);
    if (ready) added.add(p.id);
  }
  return added;
}

/** Whether the chemist took a plugin away, or brought it back: what sets it up again of itself (lib/roles/worker). */
function markTakenAway(p: Plugin, away: boolean) {
  const settings = useAppSettings.getState();
  const removed = settings.plugins.removed.filter((id) => id !== p.id);
  settings.setPlugins({ ...settings.plugins, removed: away ? [...removed, p.id] : removed });
}

/**
 * The set-ups asked for, one after another in the order asked: each waits
 * (`waiting`) until the one before it has ended, done or not - as several
 * set up at once share uv's Python and its cache, and on Windows a file
 * one holds is a failure of another's.
 */
let setUps: Promise<unknown> = Promise.resolve();
/** Each plugin's set-up asked for last, by its number: one whose turn comes and is no longer it - skipped (`skipSetUp`), or asked for again since - is passed over. */
const asked = new Map<string, number>();
let lastAsked = 0;

/** The plugins added now, by id. */
export function addedNow(): Set<string> {
  const now = useReaders.getState().state;
  return new Set(Object.keys(now).filter((id) => now[id] === "added"));
}

/** A list in words: "a", "a and b", "a, b and c". */
const listSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/**
 * Adds a plugin, and first the plugins it uses that are not added, each
 * before any that uses it (docs/PLUGINS.md, *Depends*) - all asked of the
 * network in one question; no, and none is set up. Where one of those it
 * uses is not set up, neither is it, saying why.
 */
export async function addPlugin(p: Plugin): Promise<void> {
  if (!forThisSystem(p)) throw new Error(`${p.name} is not made for this system.`);
  // (a plugin it needs that is not got yet - one the list of plugins online offers: got first, as Settings gets one, of a
  //  version it works with; the plugins in place then read again, so that it is set up with it below - and so on, for
  //  those that one needs in turn)
  const needed = (id: string) => (manifestOf(id)?.depends ?? []).filter((d) => !d.optional && !anyPluginById(d.plugin));
  const toGet = needed(p.id);
  // (each got once in this add, whatever the chain: plugins that need each other in a circle are refused once got, and
  //  would otherwise be asked for again, and got again, for ever)
  const got = new Set<string>();
  for (let d = toGet.shift(); d; d = toGet.shift()) {
    if (anyPluginById(d.plugin) || got.has(d.plugin)) continue;
    got.add(d.plugin);
    const entry = onlineEntry(d.plugin);
    const why = !entry
      ? `${p.name} was not added: it needs ${pluginName(d.plugin)}, which is neither here nor among the plugins online.`
      : !inRange(entry.version, d.range)
        ? `${p.name} was not added: it needs ${entry.name} ${rangeSaid(d.range)}, and the plugins online offer ${entry.version}.`
        : null;
    if (why) {
      setState(p.id, "absent", why);
      throw new Error(why);
    }
    try {
      await getPlugin(entry!);
    } catch (e) {
      const said = setUpFailed(p.name, e);
      setState(p.id, "absent", said);
      throw e;
    }
    toGet.push(...needed(d.plugin));
  }
  // (one it needs still not one Meno takes, got though it is - refused, as plugins in a circle are: not added, saying why)
  const unread = got.size ? (manifestOf(p.id)?.depends ?? []).find((d) => !d.optional && !anyPluginById(d.plugin)) : undefined;
  if (unread) {
    const why = `${p.name} was not added: it needs ${pluginName(unread.plugin)}, which Meno does not take: ${DEPENDS_REFUSED.get(unread.plugin) ?? "it could not be read"}.`;
    setState(p.id, "absent", why);
    throw new Error(why);
  }
  // (one that runs nothing uses others too: a preset plugin, the plugin that runs its files)
  const first = pluginsUsedBy(p.id).filter((q) => useReaders.getState().state[q.id] !== "added");
  if (!first.length) return addOne(p);
  const missing = first.find((q) => !forThisSystem(q));
  if (missing) {
    const why = `${p.name} was not added: it uses ${missing.name}, which is not made for this system.`;
    setState(p.id, "absent", why);
    throw new Error(why);
  }
  // (one question for all of them: each one's own words under its name)
  // (only those that run something are set up, and asked of: one that runs nothing is added at once)
  const all = [...first, p].filter(runs);
  let asks: { name: string; request: Awaited<ReturnType<typeof setUpQuestions>>[number] }[];
  try {
    asks = (await Promise.all(all.map(async (q) => (await setUpQuestions(q.profile)).map((request) => ({ name: q.name, request }))))).flat();
  } catch (e) {
    const why = setUpFailed(p.name, e);
    setState(p.id, "absent", why);
    throw e;
  }
  // (an interface to a program installed separately is set up, never that program downloaded: "the ORCA interface", as its own question says it)
  const named = (q: Plugin) => (runs(q) && q.installed.length ? `the ${q.name}` : q.name);
  const them = listSaid(first.map(named));
  // (none to ask of where none of them fetches anything)
  const allowed = !asks.length || (await askToConnectAll(
    `${!runs(p) ? "Add" : p.installed.length ? "Set up" : "Download"} ${named(p)}, with ${them}?`,
    `It uses ${them}, which ${first.length === 1 ? "is" : "are"} set up first.`,
    asks,
  ));
  if (!allowed) {
    const why = `${p.name} was not added: it needs the network, and was not allowed it (Meno is offline, or the download was declined).`;
    setState(p.id, "absent", why);
    throw new Error(why);
  }
  const askedOf = (q: Plugin) => asks.filter((a) => a.name === q.name).map((a) => a.request);
  for (const q of first) {
    try {
      await addOne(q, askedOf(q));
    } catch (e) {
      const why = `${p.name} was not added: ${q.name}, which it uses, could not be set up.`;
      setState(p.id, "absent", why);
      throw e;
    }
  }
  return addOne(p, askedOf(p));
}

/**
 * Adds one plugin: sets its environment up, asking first whether it may
 * download - unless that was asked already, with others - after
 * any set-up asked for before it (`setUps`); one that runs nothing, at once.
 * Asked again while it waits or is being set up, nothing more. Where it is
 * not added, why is said on it (`problem`) until it is asked for again.
 */
async function addOne(p: Plugin, askedWithOthers?: readonly ConsentRequest[]): Promise<void> {
  if (!runs(p)) {
    markTakenAway(p, false);
    setState(p.id, "added");
    return;
  }
  const here = useReaders.getState().state[p.id];
  if (here === "waiting" || here === "adding") return;
  const mine = ++lastAsked;
  asked.set(p.id, mine);
  setState(p.id, "waiting");
  // (skipped while it waits: ended at once - not when its turn comes, after the set-up that holds the line)
  const skip = new Promise<never>((_, reject) => skips.set(p.id, () => reject(new Error(`${p.name}'s set-up was skipped.`))));
  const turn = setUps.then(async () => {
    if (asked.get(p.id) !== mine) throw new Error(`${p.name}'s set-up was skipped.`);
    skips.delete(p.id);
    setState(p.id, "adding");
    try {
      await ensurePyEnv(p.profile, askedWithOthers ? { asked: askedWithOthers } : undefined);
      markTakenAway(p, false);
      setState(p.id, "added");
    } catch (e) {
      const why = setUpFailed(p.name, e);
      setState(p.id, "absent", why);
      // (said where it is known to have failed: never left to what the state seems to have done)
      // (one the person stopped is no failure to tell them of)
      if (!(e instanceof SetUpStopped)) for (const tell of failed) tell(p, why);
      throw e;
    }
  });
  setUps = turn.catch(() => undefined);
  return Promise.race([turn, skip]);
}

/** How to end each set-up that waits at once, as it is skipped (`skipSetUp`). */
const skips = new Map<string, () => void>();
/** Those told of each set-up that fails (`onSetUpFailed`). */
const failed = new Set<(p: Plugin, why: string) => void>();

/** Tells `tell` of each set-up that fails from now on - the plugin, and why, in words; the returned function stops it. */
export function onSetUpFailed(tell: (p: Plugin, why: string) => void): () => void {
  failed.add(tell);
  return () => void failed.delete(tell);
}

/**
 * A set-up that waits, taken out of the line: not set up, and saying so -
 * where the one before it holds the line, a download that goes on and on, a
 * question not answered. One not waiting, nothing.
 */
export function skipSetUp(p: Plugin): void {
  if (useReaders.getState().state[p.id] !== "waiting") return;
  asked.delete(p.id);
  skips.get(p.id)?.();
  skips.delete(p.id);
  const before = settingUp();
  const name = before ? (anyPluginById(before)?.name ?? before) : null;
  setState(p.id, "absent", `${p.name} was not added: skipped${name ? ` while it waited for ${name}'s set-up` : ""}.`);
}

/** A plugin's set-up stopped, wherever it is: one that waits taken out of the line (`skipSetUp`), one under way ended (lib/pyEnv `stopSetUp`). Done once it has ended. */
export async function stopAdding(p: Plugin): Promise<void> {
  skipSetUp(p);
  if (runs(p)) await stopSetUp(p.profile);
}

/** The plugin whose set-up runs now, where one does: what one waiting waits for. */
export function settingUp(now: Record<string, ReaderState> = useReaders.getState().state): string | undefined {
  return Object.keys(now).find((id) => now[id] === "adding");
}

/** What a plugin waiting to be set up says: whose set-up it waits for - "Waiting for <its name>'s set-up…". */
export function waitingSaid(now: Record<string, ReaderState>): string {
  const running = settingUp(now);
  const name = running ? (anyPluginById(running)?.name ?? running) : null;
  return name ? `Waiting for ${name}'s set-up…` : "Waiting…";
}

/** The plugins added that use a plugin, and those that use them in turn, in the order they are taken away: what taking it away takes away too. */
export function addedUsing(id: string): Plugin[] {
  const added = addedNow();
  return pluginsUsing(id).filter((q) => added.has(q.id));
}

/**
 * Takes a plugin away, and first the plugins added that use it, each before
 * the one it uses (docs/PLUGINS.md, *Depends*) - those only where the
 * chemist said they may go too (`withUsing`: Settings, *Plugins*, asks),
 * else nothing is taken away, saying why: never one alone that another
 * added uses, nor one taken away unasked. The jobs named (`stopping`) are stopped and ended first - the
 * chemist having said they may be.
 */
export async function removePlugin(p: Plugin, stopping: readonly string[] = [], withUsing = false): Promise<void> {
  const using = addedUsing(p.id);
  if (using.length && !withUsing) throw new Error(`${p.name} was not removed: ${listSaid(using.map((q) => q.name))} ${using.length === 1 ? "uses" : "use"} it.`);
  for (const q of using) await removeOne(q, stopping);
  return removeOne(p, stopping);
}

/**
 * Takes one plugin away: the jobs named (`stopping`) stopped and ended
 * first, its worker stopped, its environment removed - and, where it fills
 * a role, not set up again of itself; one that runs nothing, at once.
 */
async function removeOne(p: Plugin, stopping: readonly string[] = []): Promise<void> {
  if (!runs(p)) {
    markTakenAway(p, true);
    setState(p.id, "absent");
    return;
  }
  setState(p.id, "removing");
  try {
    if (stopping.length) await stopJobsAndWait(stopping);
    await stopWorker(p.id);
    await removePyEnv(p.profile);
    markTakenAway(p, true);
    setState(p.id, "absent");
  } catch (e) {
    setState(p.id, "added", e instanceof Error ? e.message : String(e));
    throw e;
  }
}

/** A reader's worker, started the first time it is asked for; the reader must be added. */
export function readerClient(p: ReaderPlugin): Promise<Reader> {
  if (p.builtin) return Promise.resolve((meno ??= menoReader()));
  return workerOf(p).then((w) => w.reader);
}

/** A plugin's worker, as its client: what a step it fills is asked of (`prepare`, `collect`); the plugin must be added. */
export function pluginClient(p: PythonPlugin): Promise<ReaderClient> {
  return workerOf(p).then((w) => w.reader);
}
