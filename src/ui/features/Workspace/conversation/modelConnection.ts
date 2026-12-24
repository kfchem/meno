/**
 * A conversation's connection through a plugin that talks with a model
 * (docs/CONVERSATIONS.md, *Connections*): the plugin filling the
 * language-model role. What leaves the computer goes to the hosts its
 * manifest names, and those alone, once the person has allowed it - asked
 * the first time, by those hosts and by what goes there. The person's key
 * is never the page's: the backend adds it to the request on the way to the
 * plugin's worker (src-tauri/src/model.rs).
 */
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { askToConnect, useNetwork, type ConsentRequest, type NetConnection } from "../../../../lib/net/network";
import { stopWorker, workerOf, workerRunning, type PluginWorker } from "../../../../lib/plugins/process";
import { roleOptionsRole } from "../../../../lib/plugins/roles";
import { ChemNotAsked, ChemTimeout } from "../../../../lib/roles/client";
import { valuesOf, type OptionValues } from "../../../../lib/options";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { NeverLeft, type Connection, type ModelReply, type ModelRequest } from "./turn";
import type { ToolCall } from "./types";

/** Names in words: "a", "a and b", "a, b and c". */
const listSaid = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The role a model's plugin fills (lib/plugins/roles). */
export const MODEL_ROLE = "language-model" as const;

/**
 * How long a model may take to answer - whole, or, where its plugin sends
 * its words as they come, from the last of them: 10 minutes, as long as a
 * model service's own SDK waits for one request by default. A plugin gives
 * up within it, in words. Not shorter from one part of its words to the
 * next: a model may think as long between two of them, and a plugin need
 * not say meanwhile that the reply is still coming.
 */
export const REPLY_MS = 600_000;

/** Said once a model has said nothing for `REPLY_MS`, after what became of the reply (./turn). */
export const silentSaid = (plugin: string) => `${plugin} said nothing for ${REPLY_MS / 60_000} minutes, so Meno stopped waiting. What was done before that is kept: send a message to go on.`;

/** The most a model's words may be: as much as a conversation keeps of one (./saved). */
const MOST_TEXT = 1_000_000;

/** The most tools it may call in one reply. */
const MOST_CALLS = 64;

/** The most what a plugin keeps of a reply may be, as JSON. */
const MOST_KEEP = 2_000_000;

/**
 * The purpose a model's plugin uses the network under, its hosts in it, in
 * order (src-tauri/src/model.rs `Hosted::purpose`, the same): a yes is for those
 * hosts - a plugin updated to name others is asked of again.
 */
export const modelPurpose = (plugin: string, hosts: readonly string[]) => `model:${plugin}@${[...hosts].sort().join(",")}`;

/** The question asked before a conversation first goes to a plugin's hosts: where it goes, and what goes there. */
export function consentOf(p: PythonPlugin): ConsentRequest {
  const hosts = p.roleHosts?.[MODEL_ROLE] ?? [];
  return {
    purpose: modelPurpose(p.id, hosts),
    title: `Send this conversation to ${listSaid(hosts)}, for ${p.name}?`,
    detail: "What is said in it, and what it is given, goes there.",
    sources: [`${p.name}: ${hosts.join(", ")}`],
    hosts,
  };
}

/** What Meno does not read of a plugin's answer. */
export const NOT_READ = "The model's plugin gave what Meno does not read";

/**
 * A plugin's answer, read strictly: its words - plain text, at most
 * MOST_TEXT - and the tools it calls, each by name with its arguments as an
 * object; or its error, in its words. Anything else is refused, never
 * guessed at.
 */
export function replyOf(raw: unknown): ModelReply {
  const r = raw as Record<string, unknown> | null;
  if (typeof r !== "object" || r === null || Array.isArray(r)) throw new Error(NOT_READ);
  if (typeof r.text !== "string" || r.text.length > MOST_TEXT) throw new Error(NOT_READ);
  // (what it keeps of the reply: its own, opaque - taken as it is, within its bound)
  const kept = r.keep === undefined ? {} : (JSON.stringify(r.keep)?.length ?? Infinity) <= MOST_KEEP ? { keep: r.keep } : null;
  if (!kept) throw new Error(NOT_READ);
  if (r.calls === undefined) return { text: r.text, ...kept };
  if (!Array.isArray(r.calls) || r.calls.length > MOST_CALLS) throw new Error(NOT_READ);
  const calls: ToolCall[] = r.calls.map((c) => {
    const call = c as Record<string, unknown> | null;
    if (typeof call !== "object" || call === null || typeof call.tool !== "string" || !call.tool) throw new Error(NOT_READ);
    const args = call.args;
    if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) throw new Error(NOT_READ);
    return args === undefined ? { tool: call.tool } : { tool: call.tool, args: args as Record<string, unknown> };
  });
  return calls.length ? { text: r.text, calls, ...kept } : { text: r.text, ...kept };
}

/** What a connection is made of, Meno's own unless a test gives its own. */
export type ModelSteps = {
  /** Whether it may, asked of the person where it is not allowed yet; `signal`: the message stopped, the question goes. */
  ask: (request: ConsentRequest, signal: AbortSignal) => Promise<boolean>;
  allowed: (purpose: string) => boolean;
  worker: (p: PythonPlugin) => Promise<PluginWorker>;
  running: (plugin: string) => boolean;
  stop: (plugin: string, why: string) => Promise<void>;
  options: (p: PythonPlugin) => OptionValues;
  /** The connections a purpose has made or been refused, as the network's record has them (lib/net/network). */
  connections: (purpose: string) => readonly NetConnection[];
};

/**
 * Whether what went out under a purpose since `before` - its connections then - surely took nothing with it, by the network's record as it
 * is `now`: it tried to connect, none of its connections was made or let through, and no byte went on any. One still open, then or now,
 * or none tried, and it is not known.
 */
export function nothingWent(before: readonly NetConnection[], now: readonly NetConnection[]): boolean {
  const was = new Set(before.map((c) => c.id));
  const since = now.filter((c) => !was.has(c.id));
  return ![...before, ...now].some((c) => c.outcome === "open") && since.some((c) => c.outcome === "failed" || c.outcome === "blocked") && since.every((c) => c.sent === 0);
}

/** The plugin's options for the role, as the person set them in Settings, Conversations. */
const rememberedOptions = (p: PythonPlugin): OptionValues => valuesOf(p.roleOptions[MODEL_ROLE] ?? [], useAppSettings.getState().options[roleOptionsRole(MODEL_ROLE)]);

/** What `wait` comes to - or, stopped before it has, a failure at once, saying `why`. */
function unlessStopped<T>(wait: Promise<T>, signal: AbortSignal, why: () => string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(new Error(why())), { once: true });
    wait.then((got) => (signal.aborted ? undefined : resolve(got)), reject);
  });
}

/**
 * A conversation's connection through `p`: each request asked of its
 * worker as `converse` - the person asked first, the first time, whether it
 * may go to its hosts; a no sends nothing. Nor does a request stopped
 * before it went out: while the person is asked, or the worker starts.
 */
export function modelConnection(p: PythonPlugin, steps: ModelSteps = MENO_STEPS): Connection {
  const hosts = p.roleHosts?.[MODEL_ROLE] ?? [];
  // (how the request of this connection's under way is stopped: given up, before it goes out; after, its request let go of - none, nothing to stop)
  let stopIt: ((why: string) => void) | null = null;
  const ready = async (signal: AbortSignal): Promise<PluginWorker | null> => {
    const purpose = modelPurpose(p.id, hosts);
    const before = steps.allowed(purpose);
    if (!(await steps.ask(consentOf(p), signal))) throw new Error(`Nothing was sent: sending to ${listSaid(hosts)} was not allowed.`);
    // (its worker started before it was allowed went out nowhere: started again, now it may - the backend begins its task as it starts)
    if (!before && steps.running(p.id)) await steps.stop(p.id, `${p.name} was started again: it may now talk to ${listSaid(hosts)}`);
    return signal.aborted ? null : steps.worker(p);
  };
  return {
    id: p.id,
    to: hosts.join(", "),
    // (its model given a picture as a picture, where its plugin says so: then it is offered look)
    ...(p.rolePictures?.includes(MODEL_ROLE) ? { pictures: true } : {}),
    async send(request: () => ModelRequest, heard?: (text: string) => void): Promise<ModelReply> {
      const end = new AbortController();
      let stopped = "";
      const purpose = modelPurpose(p.id, hosts);
      // (its plugin's connections as the request is handed over: what comes after them is this request's)
      let before: readonly NetConnection[] | null = null;
      stopIt = (why) => {
        stopped = why;
        end.abort();
      };
      try {
        const worker = await unlessStopped(ready(end.signal), end.signal, () => stopped);
        if (!worker || end.signal.aborted) throw new Error(stopped);
        // (the request made as it is handed over to the worker, after those of other conversations it waits behind: what may go then.
        //  `stream`: its words may be sent as they come, each part a line of its own - docs/PLUGINS.md, *converse*)
        const converse = () => {
          const { told, said, tools } = request();
          before = steps.connections(purpose);
          return { told, said, tools, options: steps.options(p), stream: true as const };
        };
        const raw = await worker.chem.request("converse", converse, { ms: REPLY_MS, signal: end.signal }, heard);
        return replyOf(raw);
      } catch (e) {
        if (end.signal.aborted) throw new Error(stopped);
        // (surely never gone: not handed over after all, as where no key is kept - or no connection of it made, as where its host is not found)
        if (e instanceof ChemNotAsked || (before && nothingWent(before, steps.connections(purpose)))) throw new NeverLeft(e instanceof Error ? e.message : String(e));
        throw e instanceof ChemTimeout ? new Error(silentSaid(p.name)) : e;
      } finally {
        stopIt = null;
      }
    },
    // (a request not gone out yet is given up at once: its question goes, a worker starting is left to start, for the next; waiting its
    //  turn behind another conversation's, it is taken out of the queue. A reply is ended where it is, by letting go of its request: it
    //  fails at once, the worker on it is stopped as taken back - its network task then ends as stopped by the person, no failure - and
    //  started afresh for what waits: another conversation's request, waiting behind it, is still answered)
    stop(why: string) {
      stopIt?.(why);
    },
  };
}

const MENO_STEPS: ModelSteps = {
  ask: askToConnect,
  allowed: (purpose) => useNetwork.getState().granted.includes(purpose),
  worker: workerOf,
  running: workerRunning,
  stop: stopWorker,
  options: rememberedOptions,
  connections: (purpose) => useNetwork.getState().connections.filter((c) => c.purpose === purpose),
};
