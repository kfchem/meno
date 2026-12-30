/**
 * A name looked up through the plugins filling a names role that take
 * it, as the chemist chose to look it up (./nameLookup; docs/EDITOR-2D.md,
 * *Quick Add*): a dictionary on this computer first, and the services
 * outside Meno where it has nothing by that name (`ASKED_IN_TURN`), those
 * of a turn each asked at once, every answer waited for. A dictionary is
 * asked with no network and no question: nothing of it goes out. For a
 * service, the person
 * asked first, the first time, whether names may go to each one's hosts -
 * a no sends nothing there - and a worker started before that yes started
 * again so that it may go out. What a plugin answered is kept while Meno
 * runs, so that the same name is there at once and goes out once
 * (`KeptAnswers`); nothing is kept on disk. A look-up let go of (`signal`)
 * is let go of at the plugin too: the next name never waits behind it.
 */
import { pluginsFilling, type PythonPlugin } from "../../../../lib/calc/catalog";
import { askToConnect, useNetwork, type ConsentRequest } from "../../../../lib/net/network";
import { stopWorker, workerOf, workerRunning, type PluginWorker } from "../../../../lib/plugins/process";
import { pyEnvReady } from "../../../../lib/pyEnv";
import { ChemStopped } from "../../../../lib/roles/client";
import { failureSaid, offlineWords, startFailure } from "../../../../lib/plugins/failureSaid";
import { ASKED_IN_TURN, foundOf, inTurn, isHere, isWhole, listSaid, lookupConsentOf, lookupHosts, lookupPurpose, MOST_NAMED, NAME_MOST, onlyFound, whereAsked, type Answer, type NameFound, type NamedStructure } from "./nameLookup";
import { workedOut, type WorkOutSteps } from "./foundWorkedOut";
import { smilesBlock } from "./cleaningAsked";
import { STEREO_ASK_MS } from "./openSaid";

/**
 * How long a lookup may take, whole. Each plugin has its own limits, and
 * gives up within them in its own words: the longest now is 80 s for a
 * whole lookup, another's 25 s. This is past them all, for a plugin that
 * does not answer at all.
 */
export const LOOKUP_MS = 90_000;

/**
 * How long a look-up in a dictionary on this computer may take: it reads a
 * file, in far under a second. Past this it is given up, as the services
 * wait behind it.
 */
export const LOOKUP_HERE_MS = 20_000;

/** Every plugin here that finds a structure by its name, in a dictionary on this computer or at a service: in the order they are asked in, each role's in Meno's order. */
export const nameFinders = (): PythonPlugin[] => ASKED_IN_TURN.flat().flatMap((role) => pluginsFilling(role));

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
  /** What was answered before, kept (`KeptAnswers`); none, and every look-up goes out. */
  kept?: KeptAnswers;
  /** How what is said of a compound whose service gave its structure alone is worked out (./foundWorkedOut); none, and it stays as it came. */
  workOut?: WorkOutSteps;
};

/** How many names' answers are kept: far more than one sitting looks up, each a few structures' text. */
export const KEPT_MOST = 500;

/**
 * What plugins answered, kept while Meno runs: the compounds found by a
 * name, or that there is none - by plugin, its version and the name, so
 * that a plugin updated is asked again - the oldest let go of past
 * `most`. Only an answer known to be whole is kept (./nameLookup
 * `isWhole`): an error, or what was found while some could not be looked
 * up, is asked again; so is what was found by a plugin that does not say
 * whether any was left out.
 */
export class KeptAnswers {
  private readonly held = new Map<string, NameFound>();
  constructor(private readonly most = KEPT_MOST) {}
  private static key = (p: PythonPlugin, name: string) => JSON.stringify([p.id, p.version, name]);
  get(p: PythonPlugin, name: string): NameFound | undefined {
    return this.held.get(KeptAnswers.key(p, name));
  }
  put(p: PythonPlugin, name: string, found: NameFound): void {
    if (!isWhole(found)) return;
    this.held.set(KeptAnswers.key(p, name), found);
    if (this.held.size > this.most) this.held.delete(this.held.keys().next().value!);
  }
}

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
 * The look-up row under the field, for `text` that the plugins of `fit` take: those that would be asked (`asking`: each but one not
 * added - taken away, or its set-up not done: `away`), those of them that can answer now (`now`: offline, a dictionary on this computer
 * alone), and what the row says - where the text would be asked, or, with none that can answer now, why not.
 */
export function lookUpRow(text: string, fit: readonly PythonPlugin[], away: (plugin: string) => boolean, offline: boolean): { asking: PythonPlugin[]; now: PythonPlugin[]; says: string } {
  const asking = fit.filter((p) => !away(p.id));
  const now = offline ? asking.filter(isHere) : asking;
  if (now.length) return { asking, now, says: `Look up “${text}” ${whereAsked(now)}` };
  const cutOff = offline ? (asking.length ? asking : fit).filter((p) => !isHere(p)) : [];
  return { asking, now, says: cutOff.length ? offlineSaid(cutOff) : notAddedSaid(fit) };
}

/** A look-up let go of: nothing more is done for it. */
const goOn = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new ChemStopped("The look-up was let go of");
};

/**
 * `name` asked of `p`: what it found, none, or why not, in words - never
 * sent where the person has not allowed it, nor where Meno is offline, nor
 * where the name is longer than any is sent, nor where the plugin answered
 * it before (`KeptAnswers`). A dictionary on this computer sends nothing:
 * asked offline too, and with no question. Let go of (`signal`), it fails,
 * and the plugin's worker is not kept on it.
 */
export async function lookUpName(p: PythonPlugin, name: string, steps: LookupSteps = MENO_STEPS, signal?: AbortSignal): Promise<NameFound> {
  const asked = name.trim();
  if (!asked || asked.length > NAME_MOST) return { error: `A name of 1 to ${NAME_MOST} characters is looked up` };
  const before = steps.kept?.get(p, asked);
  if (before) return before;
  const here = isHere(p);
  if (!here && steps.offline()) return { error: offlineSaid(p) };
  // (a plugin that cannot run is not asked about: the chemist is never asked to allow what then does not happen)
  if (!(await steps.ready(p))) return { error: `${notAddedSaid(p)}.` };
  const hosts = lookupHosts(p);
  goOn(signal);
  if (!here) {
    const allowed = steps.allowed(lookupPurpose(p.id, hosts));
    if (!(await steps.ask(lookupConsentOf(p)))) return { error: `Nothing was sent: looking names up at ${hosts.join(", ")} was not allowed.` };
    // (its worker started before it was allowed goes out nowhere: started again, now it may - the backend begins its task as it starts)
    if (!allowed && steps.running(p.id)) await steps.stop(p.id, `${p.name} was started again: it may now look names up`);
    goOn(signal);
  }
  // (one that cannot be started said so in Meno's words: lib/plugins/failureSaid)
  const worker = await steps.worker(p).catch((e: unknown) => {
    throw startFailure(p.name, e);
  });
  const found = foundOf(await worker.chem.request("find_name", { name: asked, most: MOST_NAMED, unasked: true }, { ms: here ? LOOKUP_HERE_MS : LOOKUP_MS, signal }), MOST_NAMED, hosts);
  steps.kept?.put(p, asked, found);
  return found;
}

/** What is said of each structure given alone worked out by Meno, each at once (./foundWorkedOut): what a row that offers it among others says. */
async function told(found: NameFound, workOut?: WorkOutSteps): Promise<NameFound> {
  if (!("found" in found) || !workOut) return found;
  return { ...found, found: await Promise.all(found.found.map((f: NamedStructure) => workedOut(f, workOut).catch(() => f))) };
}

/**
 * `name` looked up through `plugins` in turn (./nameLookup `inTurn`), those
 * of a turn at once (`lookUpName`): every
 * answer waited for, each with who gave it, in the plugins' order - one
 * that fails, its failure in words as that plugin's answer, never the
 * others' end. The next turn's are asked only where none of a turn found
 * it; that a turn before had none by the name is then no news, and is left
 * out - its failures are not. Where what was found is offered in rows, what
 * they say of each is worked out; the only one found is drawn with no row,
 * so nothing is worked out before it is (./nameLookup `onlyFound`).
 */
export async function lookUpNames(plugins: readonly PythonPlugin[], name: string, steps: LookupSteps = MENO_STEPS, signal?: AbortSignal): Promise<Answer[]> {
  let answers: Answer[] = [];
  for (const turn of inTurn(plugins)) {
    const came = await Promise.all(
      turn.map(async (p) => ({
        by: { id: p.id, name: p.name },
        found: await lookUpName(p, name, steps, signal).catch((e: unknown): NameFound => ({ error: failureSaid(e, "look-up", p.name) })),
      })),
    );
    const found = came.some((a) => "found" in a.found);
    answers = [...(found ? answers.filter((a) => !("none" in a.found)) : answers), ...came];
    if (found || signal?.aborted) break;
  }
  if (onlyFound(answers)) return answers;
  return Promise.all(answers.map(async (a) => ({ by: a.by, found: await told(a.found, steps.workOut) })));
}

/**
 * The workers of `plugins` started while a name is typed, before it is
 * sent, so that sending it waits for the service alone: only a plugin the
 * person has allowed already to go out - one started before the yes goes
 * out nowhere (`lookUpName`) - and that can run, Meno not offline; and a
 * dictionary on this computer, which needs neither. Nothing is
 * asked of the person, and nothing goes out: a names plugin's worker is on
 * the network only for a name it is asked. One that cannot start says so
 * when a name is sent, not here.
 */
export function readyToLookUp(plugins: readonly PythonPlugin[], steps: LookupSteps = MENO_STEPS): void {
  const mayGoOut = (p: PythonPlugin) => !steps.offline() && steps.allowed(lookupPurpose(p.id, lookupHosts(p)));
  for (const p of plugins) {
    if (steps.running(p.id) || !(isHere(p) || mayGoOut(p))) continue;
    void steps
      .ready(p)
      .then((can) => (can ? steps.worker(p) : undefined))
      .catch(() => undefined);
  }
}

/** A wait for the page's next frame - or a moment, where frames are not drawn. */
const nextFrame = () =>
  new Promise<void>((go) => {
    const timer = setTimeout(go, 50);
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => (clearTimeout(timer), go()));
  });

/** Meno's way of working out a structure given alone: its SMILES read by Meno's own reader and drawn by its engine - no plugin asked. */
export const MENO_WORK_OUT: WorkOutSteps = {
  molblock: async (smiles) => smilesBlock(smiles),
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
  kept: new KeptAnswers(),
  workOut: MENO_WORK_OUT,
};
