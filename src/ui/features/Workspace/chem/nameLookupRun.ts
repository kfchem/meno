/**
 * A name looked up through the plugins filling the names role that take
 * it, as the chemist chose to look it up (./nameLookup; docs/EDITOR-2D.md,
 * *Quick Add*): each asked at once, every answer waited for; the person
 * asked first, the first time, whether names may go to each one's hosts -
 * a no sends nothing there - and a worker started before that yes started
 * again so that it may go out. Nothing is kept on disk: the same name
 * looked up twice goes out twice.
 */
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { askToConnect, useNetwork, type ConsentRequest } from "../../../../lib/net/network";
import { stopWorker, workerOf, workerRunning, type PluginWorker } from "../../../../lib/plugins/process";
import { pyEnvReady } from "../../../../lib/pyEnv";
import { failureSaid, offlineWords, startFailure } from "../../../../lib/plugins/failureSaid";
import { chemAtHand, chemWorker } from "../../../../lib/roles/worker";
import { foundOf, listSaid, lookupConsentOf, lookupHosts, lookupPurpose, MOST_NAMED, NAME_MOST, type Answer, type NameFound, type NamedStructure } from "./nameLookup";
import { workedOut, type WorkOutSteps } from "./foundWorkedOut";
import { molblockOfSmiles, STEREO_ASK_MS } from "./fromSmiles";

/**
 * How long a lookup may take, whole: two requests to the service, each
 * given at most 30 s by its plugin and one more try where the service is
 * busy - so 90 s, and the plugin gives up within it, in words.
 */
export const LOOKUP_MS = 90_000;

/** What a lookup is made of, Meno's own unless a test gives its own. */
export type LookupSteps = {
  ask: (request: ConsentRequest) => Promise<boolean>;
  allowed: (purpose: string) => boolean;
  offline: () => boolean;
  /** Whether the plugin can run now - added, its environment set up - with nothing asked or downloaded. */
  ready: (p: PythonPlugin) => Promise<boolean>;
  worker: (p: PythonPlugin) => Promise<PluginWorker>;
  running: (plugin: string) => boolean;
  stop: (plugin: string, why: string) => Promise<void>;
  /** How what is said of a compound whose service gave its structure alone is worked out (./foundWorkedOut); none, and it stays as it came. */
  workOut?: WorkOutSteps;
};

/** Where Meno is offline: what the lookup row says, before anything is asked - of one plugin, or of several. */
export const offlineSaid = (p: PythonPlugin | readonly PythonPlugin[]) => {
  const ps: readonly PythonPlugin[] = Array.isArray(p) ? p : [p as PythonPlugin];
  return ps.length === 1 ? offlineWords(ps[0].name) : `${listSaid(ps.map((q) => q.name))} need the network; Meno is offline`;
};

/** Where the plugin is not added (taken away, or its set-up not done) - or none of several: what the lookup row says, before anything is asked. */
export const notAddedSaid = (p: PythonPlugin | readonly PythonPlugin[]) => {
  const ps: readonly PythonPlugin[] = Array.isArray(p) ? p : [p as PythonPlugin];
  return ps.length === 1 ? `${ps[0].name} is not added: add it in Settings, Plugins` : `${listSaid(ps.map((q) => q.name))} are not added: add them in Settings, Plugins`;
};

/**
 * `name` looked up through `p`: what it found, none, or why not, in words -
 * never sent where the person has not allowed it, nor where Meno is
 * offline, nor where the name is longer than any is sent.
 */
export async function lookUpName(p: PythonPlugin, name: string, steps: LookupSteps = MENO_STEPS): Promise<NameFound> {
  const asked = name.trim();
  if (!asked || asked.length > NAME_MOST) return { error: `A name of 1 to ${NAME_MOST} characters is looked up` };
  if (steps.offline()) return { error: offlineSaid(p) };
  // (a plugin that cannot run is not asked about: the chemist is never asked to allow what then does not happen)
  if (!(await steps.ready(p))) return { error: `${notAddedSaid(p)}.` };
  const hosts = lookupHosts(p);
  const before = steps.allowed(lookupPurpose(p.id, hosts));
  if (!(await steps.ask(lookupConsentOf(p)))) return { error: `Nothing was sent: looking names up at ${hosts.join(", ")} was not allowed.` };
  // (its worker started before it was allowed goes out nowhere: started again, now it may - the backend begins its task as it starts)
  if (!before && steps.running(p.id)) await steps.stop(p.id, `${p.name} was started again: it may now look names up`);
  // (one that cannot be started said so in Meno's words: lib/plugins/failureSaid)
  const worker = await steps.worker(p).catch((e: unknown) => {
    throw startFailure(p.name, e);
  });
  const found = foundOf(await worker.chem.request("find_name", { name: asked, most: MOST_NAMED }, LOOKUP_MS), MOST_NAMED, hosts);
  // (a structure given alone: what is said of it worked out by Meno, each at once)
  const workOut = steps.workOut;
  if (!("found" in found) || !workOut) return found;
  return { found: await Promise.all(found.found.map((f: NamedStructure) => workedOut(f, workOut))), more: found.more };
}

/**
 * `name` looked up through each of `plugins` at once (`lookUpName`): every
 * answer waited for, each with who gave it, in the plugins' order - one
 * that fails, its failure in words as that plugin's answer, never the
 * others' end.
 */
export async function lookUpNames(plugins: readonly PythonPlugin[], name: string, steps: LookupSteps = MENO_STEPS): Promise<Answer[]> {
  return Promise.all(
    plugins.map(async (p) => ({
      by: { id: p.id, name: p.name },
      found: await lookUpName(p, name, steps).catch((e: unknown): NameFound => ({ error: failureSaid(e, "look-up", p.name) })),
    })),
  );
}

/** A wait for the page's next frame - or a moment, where frames are not drawn. */
const nextFrame = () =>
  new Promise<void>((go) => {
    const timer = setTimeout(go, 50);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => (clearTimeout(timer), go()));
  });

/** Meno's way of working out a structure given alone: its SMILES read by the plugin that reads SMILES, only where that is at hand - nothing set up or asked for it. */
const MENO_WORK_OUT: WorkOutSteps = {
  molblock: async (smiles) => ((await chemAtHand("smiles").catch(() => false)) ? (await molblockOfSmiles(await chemWorker("smiles"), smiles)).molblock : null),
  pause: nextFrame,
  ms: STEREO_ASK_MS,
};

const MENO_STEPS: LookupSteps = {
  ask: askToConnect,
  allowed: (purpose) => useNetwork.getState().granted.includes(purpose),
  offline: () => useNetwork.getState().offline,
  ready: async (p) => workerRunning(p.id) || (await pyEnvReady(p.profile)),
  worker: workerOf,
  running: workerRunning,
  stop: stopWorker,
  workOut: MENO_WORK_OUT,
};
