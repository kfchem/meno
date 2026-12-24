import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { create } from "zustand";
import { anyPluginById, PLUGINS } from "../calc/catalog";

/**
 * What Meno does on the network, as the window sees it. The app keeps the
 * record and lets connections through or not (src-tauri/src/net.rs); this
 * mirrors it, asks the user before a purpose first uses the network, and
 * switches offline mode.
 *
 * The window itself reaches nothing: its content security policy keeps it
 * to the app. Anything it is kept from reaching is recorded as blocked.
 */

/** Something the app does that may use the network. */
export type NetTask = {
  id: string;
  purpose: string;
  label: string;
  /** The hosts it may reach, as its consent named them; none, any (the user's own code). */
  hosts?: string[] | null;
  started: number;
  ended?: number | null;
  outcome?: "done" | "failed" | null;
  /** Why it failed, or what stopped it, where it said. */
  reason?: string | null;
  /** Where the chemist stopped it while it was under way: Meno set to work offline, its yes withdrawn, or what it was asked taken back - Stop, Escape, another name typed (net.rs `Task::stopped`). */
  stopped?: "offline" | "withdrawn" | "person" | null;
};

/** One connection, or one refused. */
export type NetConnection = {
  id: number;
  taskId?: string | null;
  purpose?: string | null;
  label?: string | null;
  host: string;
  port: number;
  /** The proxy of this computer's settings it goes by, `host:port`; none, straight there. */
  via?: string | null;
  started: number;
  ended?: number | null;
  sent: number;
  received: number;
  outcome: "open" | "done" | "failed" | "blocked";
  reason?: string | null;
  /** Cut as the chemist stopped its task (`NetTask.stopped`): on the record as refused, no refusal of theirs on its card - or, what it was asked taken back, as stopped by them. */
  stopped?: "offline" | "withdrawn" | "person" | null;
};

/** A purpose's first use of the network, waiting on the user's yes or no. */
export type ConsentRequest = {
  purpose: string;
  /** "Download Python for the console?" */
  title: string;
  /** What will be fetched and why. */
  detail: string;
  /** Where from: "Python itself: github.com". */
  sources: string[];
  /**
   * The hosts those name, as the task asked for is kept to them
   * (src-tauri/src/net.rs): each exact, or with a leading dot for any host
   * under one (`.hf.co`). Made with `sources`, from one list, and sent
   * with what begins the task.
   */
  hosts: readonly string[];
  /** Asked even where the purpose is allowed already: what it fetches is more than the user was told of when they allowed it. */
  again?: boolean;
  /** The purposes a yes allows, where it is more than its own: several asked in one question (`askToConnectAll`). */
  grants?: readonly string[];
  /** Each one's own words, where several are asked in one question: what it fetches, and from where, under its name. */
  parts?: readonly { name: string; detail: string; sources: readonly string[] }[];
};

type NetworkState = {
  /** Whether the app's side is there to ask (not outside the app). */
  available: boolean;
  offline: boolean;
  granted: string[];
  /** Tasks by id, ended ones included. */
  tasks: Record<string, NetTask>;
  /** Recent connections, oldest first. */
  connections: NetConnection[];
  asking: (ConsentRequest & { answer: (yes: boolean) => void }) | null;
};

export const useNetwork = create<NetworkState>(() => ({
  available: false,
  offline: false,
  granted: [],
  tasks: {},
  connections: [],
  asking: null,
}));

/** Purposes by what they are, for the settings and the record. */
export function purposeName(purpose: string): string {
  if (purpose === "python-code") return "Python run in the console";
  if (purpose === "web-view") return "The window";
  if (purpose === "app-update") return "Keeping Meno up to date";
  // (the list of plugins online - lib/plugins/catalogue `CATALOGUE_PURPOSE`)
  if (purpose === "plugin-catalogue") return "Looking up plugins online";
  if (purpose === "ccd") return "Chemical components from the wwPDB's dictionary";
  if (purpose === "python-env:console")
    return "Setting up Python for the console";
  if (purpose === "python-env:node") return "Setting up Python for workflows";
  const plugin = PLUGINS.find((p) => purpose === `python-env:${p.profile}`);
  if (plugin) return `Setting up ${plugin.name}`;
  if (purpose.startsWith("python-env:"))
    return `Setting up Python (${purpose.slice("python-env:".length)})`;
  // (a model's plugin, by the hosts it was allowed for: conversation/modelConnection `modelPurpose`)
  const model = /^model:([^@]+)@(.+)$/.exec(purpose);
  if (model) return `Conversations through ${model[1]}, to ${model[2].split(",").join(", ")}`;
  // (names looked up by a plugin, at the hosts it was allowed for: Workspace/chem/nameLookup `lookupPurpose` - said as its question asks it)
  const lookup = /^lookup:([^@]+)@(.+)$/.exec(purpose);
  if (lookup) return `Looking names up at ${lookup[2].split(",").join(", ")}, for ${anyPluginById(lookup[1])?.name ?? lookup[1]}`;
  return purpose;
}

/**
 * Whether a purpose only sends out what the chemist chose - a conversation
 * to a model, a name to be looked up (src-tauri/src/model.rs
 * `goes_out_for_a_role`) - rather than downloading anything.
 */
export const sendsOnly = (purpose: string): boolean => purpose.startsWith("model:") || purpose.startsWith("lookup:");

/** What a question's yes is called: what it does for the purposes it allows - "Allow" where they only send out, else "Allow and download". */
export function allowSaid(request: Pick<ConsentRequest, "purpose" | "grants">): string {
  return (request.grants ?? [request.purpose]).every(sendsOnly) ? "Allow" : "Allow and download";
}


const KEEP = 1000;

function upsertConnection(c: NetConnection) {
  useNetwork.setState((s) => {
    const i = s.connections.findIndex((x) => x.id === c.id);
    const next = i >= 0 ? s.connections.slice() : [...s.connections, c];
    if (i >= 0) next[i] = c;
    return { connections: next.slice(-KEEP) };
  });
}

let started = false;

/** Reads the app's record and keeps up with it. */
export async function startNetwork(): Promise<void> {
  if (started || !isTauri()) return;
  started = true;
  const state = await invoke<{
    offline: boolean;
    granted: string[];
    tasks: NetTask[];
    connections: NetConnection[];
  }>("net_state").catch(() => null);
  if (!state) return;
  useNetwork.setState({
    available: true,
    offline: state.offline,
    granted: state.granted,
    tasks: Object.fromEntries(state.tasks.map((t) => [t.id, t])),
    connections: state.connections,
  });
  await listen<NetTask>("net:task", (e) =>
    useNetwork.setState((s) => ({
      tasks: { ...s.tasks, [e.payload.id]: e.payload },
    })),
  );
  await listen<NetConnection>("net:connection", (e) =>
    upsertConnection(e.payload),
  );
  // Whatever the window is kept from reaching goes on the record.
  document.addEventListener("securitypolicyviolation", (e) => {
    const host = hostOf(e.blockedURI);
    if (host) void noteBlocked(host, "the window is kept from the network");
  });
}

function hostOf(uri: string): string | null {
  try {
    const url = new URL(uri);
    return url.protocol === "http:" ||
      url.protocol === "https:" ||
      url.protocol === "wss:"
      ? url.host
      : null;
  } catch {
    return null;
  }
}

/** Puts on the record a connection that was not made. */
export async function noteBlocked(host: string, reason: string): Promise<void> {
  if (!useNetwork.getState().available) return;
  await invoke("net_note_blocked", { host, reason }).catch(() => undefined);
}

/**
 * Brings the app's side into line with the settings: offline or not, and
 * the purposes the user has allowed.
 */
export async function applyNetworkSettings(settings: {
  offline: boolean;
  granted: readonly string[];
}): Promise<void> {
  useNetwork.setState({
    offline: settings.offline,
    granted: [...settings.granted],
  });
  if (!isTauri()) return;
  await invoke("net_set_offline", { offline: settings.offline }).catch(
    () => undefined,
  );
  for (const purpose of settings.granted) {
    await invoke("net_grant", { purpose }).catch(() => undefined);
  }
}

/** Offline mode on or off. */
export async function setOffline(offline: boolean): Promise<void> {
  useNetwork.setState({ offline });
  if (isTauri())
    await invoke("net_set_offline", { offline }).catch(() => undefined);
}

/** Withdraws a purpose's leave to use the network. */
export async function revoke(purpose: string): Promise<void> {
  useNetwork.setState((s) => ({
    granted: s.granted.filter((p) => p !== purpose),
  }));
  if (isTauri()) await invoke("net_revoke", { purpose }).catch(() => undefined);
}

async function grant(purpose: string): Promise<void> {
  // (the app first: whatever the page does on seeing the purpose allowed -
  // a look for a newer Meno - is then let through)
  if (isTauri()) await invoke("net_grant", { purpose }).catch(() => undefined);
  useNetwork.setState((s) =>
    s.granted.includes(purpose)
      ? s
      : { granted: [...s.granted, purpose].sort() },
  );
}

/**
 * Purposes allowed by a yes given on a card of Meno's own (lib/plugins/firstSetUp), where the card named, before the
 * click, all they fetch and every host: remembered as any yes is. Not offline: no leave is given while Meno is.
 */
export async function allowAnswered(purposes: readonly string[]): Promise<boolean> {
  if (useNetwork.getState().offline) return false;
  await Promise.allSettled(purposes.map(grant));
  return true;
}

/** The questions waiting their turn: the last's answer, the next asked after it - and each purpose's, while it is asked or waits. */
let questions: Promise<unknown> = Promise.resolve();
const waiting = new Map<string, Question>();

/** A question up, or waiting its turn: its answer, how many wait for it, and how it goes once the last of them has let go of it. */
type Question = { answer: Promise<boolean>; askers: number; gone: boolean; close: () => void };

/**
 * Whether `request.purpose` may use the network: yes when it has been
 * allowed before; otherwise the user is asked, and a yes is remembered. No
 * in offline mode, without asking. One question at a time: one asked while
 * another is up waits its turn - never taken as a no - and one for a
 * purpose already being asked shares that answer. `signal`: what it is
 * asked for was stopped - the question is taken back, up or waiting its
 * turn, unless another waits for its answer too.
 */
export function askToConnect(request: ConsentRequest, signal?: AbortSignal): Promise<boolean> {
  const s = useNetwork.getState();
  if (s.offline || signal?.aborted) return Promise.resolve(false);
  if (s.granted.includes(request.purpose) && !request.again) return Promise.resolve(true);
  // (one asked again - what it fetches having grown - does not share the answer of one that is not)
  const key = request.again ? `${request.purpose} again` : request.purpose;
  const q = waiting.get(key) ?? questionOf(key, request);
  q.askers++;
  signal?.addEventListener(
    "abort",
    () => {
      if (--q.askers > 0) return;
      q.gone = true;
      if (waiting.get(key) === q) waiting.delete(key);
      q.close();
    },
    { once: true },
  );
  return q.answer;
}

/** A question put in the row, its turn after those before it. */
function questionOf(key: string, request: ConsentRequest): Question {
  const q: Question = { answer: Promise.resolve(false), askers: 0, gone: false, close: () => {} };
  q.answer = questions.then(() => (q.gone ? false : askNow(request, q)));
  waiting.set(key, q);
  void q.answer.finally(() => {
    if (waiting.get(key) === q) waiting.delete(key);
  });
  questions = q.answer.catch(() => undefined);
  return q;
}

/** A question, its turn come: asked - unless meanwhile Meno went offline, or the purpose was allowed (and it is not to be asked again). */
function askNow(request: ConsentRequest, q: Question): Promise<boolean> {
  const s = useNetwork.getState();
  if (s.offline) return Promise.resolve(false);
  if (s.granted.includes(request.purpose) && !request.again) return Promise.resolve(true);
  return new Promise((resolve) => {
    // (answered once: a second click on the question as it goes is no second answer)
    let answered = false;
    const answer = (yes: boolean) => {
      if (answered) return;
      answered = true;
      useNetwork.setState({ asking: null });
      if (!yes) return resolve(false);
      // (a yes counts once its purposes are allowed - the app's side, then the page's: what was asked for, used at once, is not asked of again - "Look them up?" answered, then "List the plugins online?" too, as Meno was upgraded. A grant the app refused is said by what it then fetches, as one allowed before is)
      void Promise.allSettled((request.grants ?? [request.purpose]).map(grant)).then(() => resolve(true));
    };
    q.close = () => answer(false);
    useNetwork.setState({ asking: { ...request, answer } });
  });
}

/**
 * Whether several purposes may use the network, asked in one question:
 * a plugin and those it uses, set up together. Yes where each was allowed
 * before and is not to be asked again; no offline; else one question - its
 * own words (`title`, `detail`), then each one's, under its name - whose yes
 * allows them all. One alone is asked as itself.
 */
export function askToConnectAll(title: string, detail: string, asks: readonly { name: string; request: ConsentRequest }[]): Promise<boolean> {
  const s = useNetwork.getState();
  if (s.offline) return Promise.resolve(false);
  const open = asks.filter((a) => a.request.again || !s.granted.includes(a.request.purpose));
  if (!open.length) return Promise.resolve(true);
  if (open.length === 1) return askToConnect(open[0].request);
  return askToConnect({
    purpose: open[open.length - 1].request.purpose,
    title,
    detail,
    sources: [],
    hosts: [...new Set(open.flatMap((a) => a.request.hosts))],
    again: true,
    grants: [...new Set(open.map((a) => a.request.purpose))],
    parts: open.map((a) => ({ name: a.name, detail: a.request.detail, sources: a.request.sources })),
  });
}

/** A number of bytes, for people. */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
