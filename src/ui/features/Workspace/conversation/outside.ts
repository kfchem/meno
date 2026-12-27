/**
 * A session outside Meno joined to a conversation on the page (docs/CONVERSATIONS.md, *A session outside Meno, on the page*): the
 * person presses *Join a session* on a conversation, Meno's backend gives a code, the person gives it to the session they choose, and
 * that session's calls are answered here as a model's are - through the one `answer` a turn's calls go through, under the
 * conversation's rights and scope as they are at each call, each change tried first on a copy of the page (turn `Trial`) - into a
 * change set that waits for *Keep* or *Discard*. Which conversation a call is for is the backend's word, from the pair the session's
 * key names; this module holds no key, keeps no rectangle and no list of things, and calls nothing that moves, sizes or rights a
 * conversation's frame (a test reads its imports).
 *
 * What it holds is the view's, never the document's: nothing of a pair is saved, and a file opened has none.
 */
import { useSyncExternalStore } from "react";
import { createStore } from "zustand/vanilla";
import type { DocumentStore } from "../../../../lib/doc";
import type { WorkspaceDocument } from "../document";
import type { EditorState } from "../store/types";
import type { PythonPlugin } from "../../../../lib/calc/catalog";
import { ensurePyEnv } from "../../../../lib/pyEnv";
import { rolePlugin } from "../../../../lib/roles/worker";
import { styleOf } from "../../../../lib/chem/style";
import { pageBoxes } from "../utils/freePlace";
import { newSetOver, shownOf } from "./waiting";
import { addSaid } from "./ops";
import { rightOf, toolsFor as tableTools, type Context } from "./table";
import { answer, changeSetOf, notLet, sameAs, scopeOf, TOLD_REST, toldOf, type Answer, type Trial } from "./turn";
import type { Scope } from "./scope";
import type { Form } from "./takes";
import type { Sent as SentLine } from "./types";
import { pictureBytes, type Conversation, type Said, type Sent, type ToolCall } from "./types";

/** What a conversation reaches, as the backend names it: inside its frame, or the whole page. */
export type OutsideScope = "frame" | "page";

/** Why the row came back by itself, said there till it is next pressed: the session left, its program closed, the code ran out. */
export type Last = "left" | "closed" | "timed out";

/**
 * A conversation's state, as far as a session outside Meno goes: none (and why it came back, where it did by itself); a code waiting,
 * till when, and what it gives; a session joined, by the backend's number for the pair, with the labels its program said, the code it
 * joined with and when; or why no code could be had.
 */
export type Outside =
  | { kind: "none"; last?: Last }
  | { kind: "waiting"; code: string; until: number; scope: OutsideScope }
  | { kind: "joined"; pair: number; scope: OutsideScope; client: string; folder: string; code: string; at: number }
  | { kind: "failed"; why: string };

const NONE: Outside = { kind: "none" };
/** None waiting, none joined, nothing to say: the state of a conversation this module holds nothing of. */
export const NO_OUTSIDE = NONE;

/** Who a session's change set is made by, in the history. */
export const OUTSIDE_BY = "a session outside Meno";

/** Where a session's answers go, in the send log. */
export const OUTSIDE_TO = "a session outside Meno, on this computer";

/** The role a plugin fills to bring what a program outside Meno starts (lib/plugins/roles). */
const ROLE = "outside-entrance";

/** What Meno's backend is asked and tells: Tauri's, on this window alone; a scripted one in a test. `now`, the wall's clock. */
export type Backend = {
  invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
  listen: (event: string, heard: (payload: unknown) => void) => Promise<() => void>;
  now?: () => number;
  /** The plugin that fills the role, by its id: the app's choice (lib/roles/worker `rolePlugin`), unless a test gives one. */
  plugin?: () => string | undefined;
};

type Held = { tabs: Record<string, Record<number, Outside>> };
const held = createStore<Held>(() => ({ tabs: {} }));

/**
 * Each conversation's state, by the tab its workspace is in, then by the conversation's number: what the column, the card, the tab
 * and Settings show - read as it is, by the server's renderer too (a test's), never as it first was. `pick` gives what it held.
 */
export const useOutside = Object.assign(
  <T>(pick: (s: Held) => T): T => {
    const read = () => pick(held.getState());
    return useSyncExternalStore(held.subscribe, read, read);
  },
  { getState: held.getState, setState: held.setState },
);

/** A pair this page holds live: the backend's number for it, what its session was last told the conversation reaches, its calls one after another, and its end. */
type Live = { pair: number; conversation: number; told: OutsideScope; queue: Promise<void>; end: AbortController };

/** A conversation's change set from sessions outside Meno: its key, its making, and how deep the history was after its last change. */
type Open = { key: string; set: ReturnType<typeof changeSetOf>; depth: number };

/** A workspace this window shows, by its tab's id: its store and document, its label, and what of sessions outside Meno it holds. */
type Ws = {
  tab: string;
  store: { getState: () => EditorState; setState: (patch: Partial<EditorState> | ((s: EditorState) => Partial<EditorState>)) => void };
  doc: DocumentStore<WorkspaceDocument>;
  pairs: Map<number, Live>;
  /** The press of each conversation waiting for its code: a later press, or *Cancel*, makes an earlier one's code unwanted. */
  asking: Map<number, number>;
  sets: Map<number, Open>;
  /** The last change set's number of each conversation. */
  counted: Map<number, number>;
  stop: () => void;
};

const workspaces = new Map<string, Ws>();
const byStore = new Map<unknown, Ws>();
/** The trial of each document, handed in where its store's conversations are made (store/slices/conversationsSlice): the one a turn uses. */
const trials = new WeakMap<DocumentStore<WorkspaceDocument>, () => Trial>();
let presses = 0;

let backend: Backend | null = null;
let started: Promise<Backend | null> | null = null;
let unlisten: (() => void)[] = [];

const now = () => (backend?.now ?? Date.now)();

/** The trial a document's turns use, handed to this module where the slice is made: a session's changes are tried on the very same. */
export function setTrial(doc: DocumentStore<WorkspaceDocument>, tryOn: () => Trial): void {
  trials.set(doc, tryOn);
}

async function tauriBackend(): Promise<Backend | null> {
  const core = await import("@tauri-apps/api/core");
  if (!core.isTauri()) return null;
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  return { invoke: (cmd, args) => core.invoke(cmd, args), listen: (event, heard) => w.listen(event, (e) => heard(e.payload)) };
}

/** Meno's backend, once: this window's codes and pairs of an earlier page ended (`entrance_reset`), then its four events heard on this window alone. */
function start(given?: Backend): Promise<Backend | null> {
  started ??= (async () => {
    const b = given ?? (await tauriBackend().catch(() => null));
    if (!b) return null;
    backend = b;
    await b.invoke("entrance_reset").catch(() => {});
    unlisten = await Promise.all([
      b.listen("entrance:joined", heardJoined),
      b.listen("entrance:call", heardCall),
      b.listen("entrance:ended", heardEnded),
      b.listen("entrance:code_ended", heardCodeEnded),
    ]);
    return b;
  })();
  return started;
}

/** For a test: Meno's backend scripted, everything this module held let go of first. */
export async function setOutsideBackend(b: Backend | null): Promise<void> {
  for (const u of unlisten) u();
  unlisten = [];
  for (const ws of workspaces.values()) ws.stop();
  workspaces.clear();
  byStore.clear();
  useOutside.setState({ tabs: {} });
  backend = null;
  started = null;
  if (b) await start(b);
}

const ask = (cmd: string, args?: Record<string, unknown>) => (backend ? backend.invoke(cmd, args) : Promise.reject(new Error("Meno's backend is not there")));
/** Asked, its answer not waited on: taking away and ending need nothing back. */
const tell = (cmd: string, args?: Record<string, unknown>) => void ask(cmd, args).catch(() => {});

/** The plugin that fills the role, by its id; none, and *Join a session* is not offered. */
export const outsidePlugin = (): string | undefined => (backend?.plugin ? backend.plugin() : rolePlugin(ROLE)?.id);

const kindOf = (c: Pick<Conversation, "wholePage">): OutsideScope => (c.wholePage ? "page" : "frame");

const conversationOf = (ws: Ws, id: number) => ws.doc.getState().conversations?.find((c) => c.id === id);

export const stateOf = (tab: string | undefined, id: number): Outside => (tab == null ? NONE : (useOutside.getState().tabs[tab]?.[id] ?? NONE));

function put(ws: Ws, id: number, s: Outside) {
  useOutside.setState((prev) => {
    const mine = { ...(prev.tabs[ws.tab] ?? {}) };
    if (s.kind === "none" && !s.last) delete mine[id];
    else mine[id] = s;
    return { tabs: { ...prev.tabs, [ws.tab]: mine } };
  });
}

/** Whether a session is joined to conversation `id` of the workspace whose document is `doc`: a model's turn is not started there meanwhile. */
export function joinedThere(doc: DocumentStore<WorkspaceDocument>, id: number): boolean {
  for (const ws of workspaces.values()) if (ws.doc === doc) return ws.pairs.has(id);
  return false;
}

/** The tab a workspace's store is in, where it is one this module knows. */
export const tabOf = (store: unknown): string | undefined => byStore.get(store)?.tab;

/**
 * A workspace's canvas, as it is shown in its tab (Workspace): its conversations may be joined while it is there. The function
 * given back is called as it goes - its tab closed: each of its pairs ended and each of its codes taken away.
 */
export function registerOutside(tab: string, store: Ws["store"], doc: DocumentStore<WorkspaceDocument>): () => void {
  void start();
  const ws: Ws = { tab, store, doc, pairs: new Map(), asking: new Map(), sets: new Map(), counted: new Map(), stop: () => {} };
  // (its tab known to what shows it, though nothing of it waits or is joined)
  useOutside.setState((prev) => ({ tabs: { ...prev.tabs, [tab]: prev.tabs[tab] ?? {} } }));
  const off = doc.subscribe(() => watched(ws));
  ws.stop = off;
  workspaces.set(tab, ws);
  byStore.set(store, ws);
  return () => {
    if (workspaces.get(tab) !== ws) return;
    off();
    for (const [id, s] of Object.entries(useOutside.getState().tabs[tab] ?? {})) {
      // (its session told that the page was closed, not that the person ended the join)
      if (s.kind === "joined") tell("entrance_end", { workspace: tab, conversation: Number(id), closed: true });
      else if (s.kind === "waiting") tell("entrance_cancel", { workspace: tab, conversation: Number(id) });
    }
    for (const id of [...ws.pairs.keys()]) endHere(ws, id);
    workspaces.delete(tab);
    byStore.delete(store);
    useOutside.setState((prev) => {
      const { [tab]: _gone, ...rest } = prev.tabs;
      return { tabs: rest };
    });
  };
}

/**
 * The page changed: a conversation waiting or joined that is gone - deleted, its making undone - takes its code or its pair with it;
 * one whose scope the person changed (its *Sees the whole page*, after the caution, or an undo of it) keeps its code or its pair, the
 * backend told what it reaches now, and its session told at its next call (`served`).
 */
function watched(ws: Ws) {
  for (const [key, s] of Object.entries(useOutside.getState().tabs[ws.tab] ?? {})) {
    const id = Number(key);
    if (s.kind !== "joined" && s.kind !== "waiting") continue;
    const c = conversationOf(ws, id);
    if (!c) {
      if (s.kind === "joined") endPair(ws, id);
      else {
        put(ws, id, NONE);
        tell("entrance_cancel", { workspace: ws.tab, conversation: id });
      }
      continue;
    }
    const scope = kindOf(c);
    if (scope !== s.scope) {
      put(ws, id, { ...s, scope });
      tell("entrance_scope", { workspace: ws.tab, conversation: id, scope });
    }
  }
}

/**
 * *Join a session*, pressed on conversation `id`: the bridge and the tools written where a program starts them from, then a code for
 * the conversation, giving what it reaches now. A refusal on the way is shown as it came. Not while a model's turn runs there.
 */
export async function joinSession(store: unknown, id: number): Promise<void> {
  const ws = byStore.get(store);
  const c = ws && conversationOf(ws, id);
  if (!ws || !c || ws.store.getState().talking[id]?.running) return;
  const s = stateOf(ws.tab, id);
  if (s.kind === "joined") return;
  const plugin = outsidePlugin();
  if (!plugin) return;
  const press = ++presses;
  ws.asking.set(id, press);
  const scope = kindOf(c);
  try {
    await ask("entrance_command", { plugin, tools: outsideTools() });
    const got = (await ask("entrance_code", { workspace: ws.tab, conversation: id, scope })) as { code: string; until: number };
    if (ws.asking.get(id) !== press || workspaces.get(ws.tab) !== ws) return;
    ws.asking.delete(id);
    // (the scope it gives, as it is now: changed while the code was asked for, the backend is told so)
    const nowScope = conversationOf(ws, id) ? kindOf(conversationOf(ws, id)!) : scope;
    if (nowScope !== scope) tell("entrance_scope", { workspace: ws.tab, conversation: id, scope: nowScope });
    put(ws, id, { kind: "waiting", code: String(got.code), until: Number(got.until), scope: nowScope });
  } catch (e) {
    if (ws.asking.get(id) !== press) return;
    ws.asking.delete(id);
    put(ws, id, { kind: "failed", why: e instanceof Error ? e.message : String(e) });
  }
}

/** *Cancel*: the code taken away - the row back at the press; no event follows. */
export function cancelSession(store: unknown, id: number): void {
  const ws = byStore.get(store);
  if (!ws) return;
  ws.asking.delete(id);
  const s = stateOf(ws.tab, id);
  if (s.kind === "joined") return;
  put(ws, id, NONE);
  tell("entrance_cancel", { workspace: ws.tab, conversation: id });
}

/** *End*: this conversation's pair alone ended, from the press - a call of it on its way after is dropped. */
export function endSession(store: unknown, id: number): void {
  const ws = byStore.get(store);
  if (ws && stateOf(ws.tab, id).kind === "joined") endPair(ws, id);
}

/** The pair of conversation `id` ended here, then in the backend. */
function endPair(ws: Ws, id: number) {
  endHere(ws, id);
  tell("entrance_end", { workspace: ws.tab, conversation: id });
}

/**
 * A pair ended on the page: the row back (with why, where it came back by itself), a call under way let go, a question it put to the
 * person answered none. Its waiting change set is not touched: it is the conversation's. Nothing of any other pair is read or written.
 */
function endHere(ws: Ws, id: number, last?: Last) {
  const live = ws.pairs.get(id);
  ws.pairs.delete(id);
  put(ws, id, last ? { kind: "none", last } : NONE);
  if (!live) return;
  live.end.abort();
  const st = ws.store.getState();
  if (st.asked?.conversation === id) st.answerAsk(null);
}

function heardJoined(payload: unknown) {
  const p = payload as { pair: number; workspace: string; conversation: number; scope: string; client: unknown; folder: unknown; code: string; at: number };
  const ws = workspaces.get(String(p?.workspace));
  const s = ws ? stateOf(ws.tab, p.conversation) : NONE;
  // (only a code this page asked for, as it waits here, for what it gives: else the pair is ended at once)
  if (!ws || s.kind !== "waiting" || s.scope !== p.scope || s.code !== p.code || ws.pairs.has(p.conversation)) {
    tell("entrance_end", { workspace: p?.workspace, conversation: p?.conversation });
    return;
  }
  const label = (v: unknown) => (typeof v === "string" ? v : "");
  ws.pairs.set(p.conversation, { pair: p.pair, conversation: p.conversation, told: s.scope, queue: Promise.resolve(), end: new AbortController() });
  put(ws, p.conversation, { kind: "joined", pair: p.pair, scope: s.scope, client: label(p.client), folder: label(p.folder), code: p.code, at: Number(p.at) });
}

/** What the page holds live for this pair, where it holds it: the pair's number, for this workspace and conversation. */
function liveOf(p: { pair: number; workspace: string; conversation: number }): { ws: Ws; live: Live } | null {
  const ws = workspaces.get(String(p?.workspace));
  const live = ws?.pairs.get(p.conversation);
  return ws && live && live.pair === p.pair ? { ws, live } : null;
}

function heardCall(payload: unknown) {
  const p = payload as { pair: number; workspace: string; conversation: number; n: number; tool: string; args?: Record<string, unknown> };
  const held = liveOf(p);
  // (a call for a pair this page does not hold live - ended here at the press, or never its own: dropped, nothing said)
  if (!held) return;
  const { ws, live } = held;
  const next = live.queue.then(() => served(ws, live, p.n, p.tool, p.args ?? {})).catch(() => {});
  live.queue = next;
  serving.add(next);
  void next.then(() => serving.delete(next));
}

/** The calls being served now, of every pair: what `outsideIdle` waits on. */
const serving = new Set<Promise<void>>();

/** Once every call handed in so far has been served - or let go of: for a test, and for what waits on the page being still. */
export async function outsideIdle(): Promise<void> {
  for (let k = 0; serving.size && k < 1000; k++) await Promise.all([...serving]);
}

function heardEnded(payload: unknown) {
  const p = payload as { pair: number; workspace: string; conversation: number; why: string };
  const held = liveOf(p);
  if (held) endHere(held.ws, p.conversation, p.why === "left" || p.why === "closed" ? p.why : undefined);
}

function heardCodeEnded(payload: unknown) {
  const p = payload as { workspace: string; conversation: number; why: string };
  const ws = workspaces.get(String(p?.workspace));
  if (!ws || p.why !== "timed out") return;
  const s = stateOf(ws.tab, p.conversation);
  // (it names no code: an older code's end, come late, is told from this one's by its time)
  if (s.kind === "waiting" && now() >= s.until) put(ws, p.conversation, { kind: "none", last: "timed out" });
}

/**
 * What a call reaches, asked at any moment while it runs: the whole page where it began over the whole page; else the conversation's
 * frame as it is now - moved, sized - though its switch was turned since: a change of scope takes effect from the next call.
 */
export function callScope(kind: OutsideScope, now: Conversation): Scope {
  return kind === "page" ? { page: true } : scopeOf({ ...now, wholePage: undefined });
}

/** Hours and minutes of `at`, on this computer's clock: 21:03. */
export const clockOf = (at: number) => {
  const d = new Date(at);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

/** What a conversation reaches, said to its session. */
export const WORKS = { frame: "This conversation works inside its frame.", page: "This conversation works over the whole page." } as const;

/** What a session is told, in the first answer after the person changed what its conversation reaches: from that call on. */
export const SWITCHED = {
  page: "The person changed what this conversation reaches: from this call on it works over the whole page, and this session may reach all that lies on it.",
  frame: "The person changed what this conversation reaches: from this call on it works inside its frame, and this session reaches only what lies inside it.",
} as const;

/** What a session may do there, by the conversation's rights as they are now. */
export function rightsSaid(r: Conversation["rights"]): string {
  if (r.read && r.propose) return "This session may read and propose changes here. The person keeps or discards each change in Meno.";
  if (r.read) return "This session may read here.";
  if (r.propose) return "This session may propose changes here, but not read. The person keeps or discards each change in Meno.";
  return "This session may do nothing here until the person lets it.";
}

/** The answer to `joined`: the code it joined with and since when, where its program was started, what the conversation reaches, and what it may do. */
export function joinedSaid(s: { code: string; at: number; folder: string }, scope: OutsideScope, rights: Conversation["rights"]): string {
  return [`Joined with the code ${s.code} since ${clockOf(s.at)}${s.folder ? `, started in ${s.folder}` : ""}.`, joinedKept(scope, rights)].join(" ");
}

/** What of that answer is kept with what was said, and so in the file: never the code, nor the folder the program was started in - a path on this computer, the person's name in it more often than not. The row shows both while the session is joined. */
const joinedKept = (scope: OutsideScope, rights: Conversation["rights"]): string => [WORKS[scope], rightsSaid(rights)].join(" ");

/** A call's arguments as they are kept, likewise: without a key or a code given where it is none's to give. */
const argsKept = (args: Record<string, unknown>) => Object.fromEntries(Object.entries(args).filter(([name]) => name !== "key" && name !== "code"));

/** What a session is told after a change of its that waits, so that it tells the person: they may be reading the session alone. */
export const WAITS = "This waits for the person's Keep or Discard on the conversation in Meno: tell them so.";

/** The text an answer is given to a session as: its words, or - where it is no plain words - JSON. */
const textOf = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v ?? null));

/** What of the page is selected, as `list` is given it. */
const selectedOf = (st: EditorState) => ({
  atoms: st.sel.atoms,
  bonds: st.sel.bonds,
  arrows: st.selArrows,
  pluses: st.selPluses,
  captions: st.selCaptions,
  texts: st.selTexts,
  pictures: st.selPictures,
  pdfs: st.selPdfs,
  molecules: st.sel3d,
  sets: st.selFlow.sets,
  steps: st.selFlow.steps,
  relations: st.selPushes,
});

/**
 * Call `n` of a pair, answered: the conversation as it is in the document now (gone, and the pair is ended); what it reaches read
 * now, held for this call alone - a change of it by the person takes effect from the next - and said to the session where it is
 * other than it was last told; then, as a turn answers a model's call, the call kept, answered by `answer` with the page's own trial
 * of each change, its answer kept, and the answer given to the backend. A pair ended meanwhile is not answered: what it changed stays.
 */
async function served(ws: Ws, live: Live, n: number, tool: string, args: Record<string, unknown>): Promise<void> {
  const id = live.conversation;
  if (ws.pairs.get(id) !== live) return;
  const c = conversationOf(ws, id);
  if (!c) {
    endPair(ws, id);
    return;
  }
  const scope = kindOf(c);
  const switched = scope !== live.told ? SWITCHED[scope] : null;
  live.told = scope;
  const call: ToolCall = { tool: String(tool).slice(0, 40), ...(args && typeof args === "object" && Object.keys(args).length ? { args } : {}) };
  const keep = (said: Said[], sent: Sent[] = []) => ws.doc.amend((d) => addSaid(d, id, said, sent), { unsaved: rightOf(call.tool) === "propose" });
  const kept = argsKept(call.args ?? {});
  keep([{ by: "model", text: "", calls: [{ tool: call.tool, ...(Object.keys(kept).length ? { args: kept } : {}) }], at: now(), outside: true }]);
  let got: Answer;
  if (call.tool === "joined") {
    const s = stateOf(ws.tab, id);
    got = { ok: true, answer: joinedSaid(s.kind === "joined" ? s : { code: "", at: now(), folder: "" }, scope, c.rights), gave: [] };
  } else {
    const st = () => ws.store.getState();
    const ctx: Context = {
      page: () => ws.doc.getState(),
      // (the conversation's frame as it is at each moment it is asked for - moved, sized - but what it reaches, frame or whole page, as it was when this call came)
      scope: () => callScope(scope, conversationOf(ws, id) ?? c),
      conversation: id,
      calls: st(),
      look: async (sc, asked) => (await import("./look")).lookAt(st(), sc, asked),
      write: async (sc, thing, as) => (await import("./written")).writtenAs(st(), sc, thing, as),
      selected: () => selectedOf(st()),
      stopped: () => live.end.signal.aborted,
      signal: live.end.signal,
      boxes: () => pageBoxes(st(), styleOf(st().docStyle)),
      view: () => st(),
      passes: () => st().repeatPasses,
    };
    const tryOn = trials.get(ws.doc);
    // (no trial known for this page: nothing is changed in a frame untried - a change is refused, as nothing could be tried)
    if (!tryOn && scope === "frame" && rightOf(call.tool) === "propose") {
      got = { ok: false, answer: "Nothing was changed: this page cannot try a change first. Ask the person to do it.", gave: [] };
    } else {
      try {
        got = await answer(ctx, c, call, true, (make) => actIn(ws, id, make), (what) => working(ws, id, what), tryOn ?? null);
      } catch (e) {
        // (what a reading failed over may name what it read: not said once the conversation may not read)
        const not = rightOf(call.tool) === "read" ? notLet("read", (conversationOf(ws, id) ?? c).rights) : null;
        got = { ok: false, answer: not ?? `The call stopped: ${e instanceof Error ? e.message : String(e)}`, gave: [] };
      }
    }
  }
  const things = got.things ?? [...new Set(got.gave.map((g) => g.id))];
  // (of a change, where it may not read now, what was done alone: conversation/unread. The card keeps the whole answer)
  const done = toldOf(call, got, (conversationOf(ws, id) ?? c).rights);
  // (a change that waits is said to wait; nothing where none does: refused, or answered by the person meanwhile)
  const waits = got.ok && rightOf(call.tool) === "propose" && !!ws.store.getState().talking[id]?.changed;
  const told = `${textOf(done)}${waits ? `\n\n${WAITS}` : ""}`;
  const text = switched ? `${switched}\n\n${told}` : told;
  const answered = ws.pairs.get(id) === live;
  keep(
    [{ by: "tool", tool: call.tool, answer: call.tool === "joined" ? joinedKept(scope, c.rights) : got.answer, ok: got.ok, ...(things.length ? { things } : {}), ...(got.picture ? { picture: got.picture } : {}), at: now(), outside: true }],
    answered
      ? [
          {
            at: now(),
            to: OUTSIDE_TO,
            // (told only what was done: nothing of the page is in it)
            things: sameAs(done, got.answer) ? got.gave : [],
            ...(got.picture ? { pictures: [{ width: got.picture.width, height: got.picture.height, bytes: pictureBytes(got.picture), of: got.things ?? [] }] } : {}),
            chars: text.length,
          },
        ]
      : [],
  );
  if (!answered) return;
  await ask("entrance_answer", { pair: live.pair, n, ok: got.ok, text, ...(got.picture ? { picture: { mime: "image/png", base64: got.picture.data } } : {}) }).catch(() => {});
}

function working(ws: Ws, id: number, what: string | null) {
  talk(ws, id, { working: what ?? undefined });
}

function talk(ws: Ws, id: number, patch: Partial<EditorState["talking"][number]>) {
  ws.store.setState((prev) => ({ talking: { ...prev.talking, [id]: { ...(prev.talking[id] ?? { running: false }), ...patch } } }));
}

/**
 * A change a session makes in conversation `id`: gone on with in the conversation's open set - open while its key is still the one
 * the card shows and the step on top of the history is its own - else in a new one, `conversation:<id>:outside:<m + 1>`. So *Keep*,
 * *Discard*, the person's own edit and the person's undo each close it. A set closed and still shown is taken as kept as the new one
 * shows - but one whose *Discard* was refused, which waits along with it (conversation/waiting). The set is the conversation's, never the pair's.
 */
function actIn(ws: Ws, id: number, make: () => import("./change").Changed): import("./change").Changed {
  let open = ws.sets.get(id);
  const h = ws.doc.history();
  const isOpen = !!open && ws.store.getState().talking[id]?.changed === open.key && h.undoBy === OUTSIDE_BY && h.undoDepth === open.depth;
  if (!open || !isOpen) {
    const m = (ws.counted.get(id) ?? 0) + 1;
    ws.counted.set(id, m);
    const key = `conversation:${id}:outside:${m}`;
    // (one before it whose Discard was refused waits along with it: told as the new one first shows)
    let begun = false;
    const over = () => (begun ? {} : ((begun = true), newSetOver(ws.store.getState().talking[id])));
    open = { key, set: changeSetOf(ws.doc, key, OUTSIDE_BY, (soFar) => talk(ws, id, { ...over(), changed: key, ...shownOf(soFar), runsAgain: undefined })), depth: -1 };
    ws.sets.set(id, open);
  }
  const out = open.set.act(make);
  if (out.ok) open.depth = ws.doc.history().undoDepth;
  return out;
}

/** The form of the key every tool but `join` takes. */
const KEY_FORM: Form = { type: "string", description: "The key join gave this chat." };

/** What a program outside Meno is told of its tools, first: what they work in, how to join, and what a tool gives. */
export const GREETING = [
  "These tools work in one conversation on a page in Meno, the chemistry drawing program: the one the person joined this chat to.",
  "A conversation works inside its frame on the page or, where the person made it so, over the whole page; join's answer says which.",
  'To join, the person presses "Join a session" on a conversation in Meno and gives you its code; call join with it.',
  'join answers with a key: give it as "key" in every later call. It is for this chat\'s own calls and is not to be told to the person; a helper working for this chat may use it.',
  "Never guess a code or a key. You cannot choose or change the conversation yourself.",
  ...TOLD_REST,
].join(" ");

/** A tool as a program outside Meno is given it. */
export type OutsideTool = { name: string; description: string; inputSchema: Form };

/**
 * The tools a program outside Meno is given (`tools.json`, beside the bridge it starts): `join`, `joined` and `leave`, then the
 * table's seven in the table's order - all seven, whatever any conversation's rights, which are held to at each call - each with the
 * table's words and form, and `key` besides. Nothing in them names a conversation, a card, a workspace or a pair.
 */
export function outsideTools(): { greeting: string; tools: OutsideTool[] } {
  const withKey = (f: Form): Form => ({ ...f, type: "object", properties: { ...(f.properties ?? {}), key: KEY_FORM }, required: [...(f.required ?? []), "key"], additionalProperties: false });
  const keyOnly: Form = withKey({ type: "object", properties: {}, required: [] });
  return {
    greeting: GREETING,
    tools: [
      {
        name: "join",
        description:
          "Joins this chat to one conversation in Meno, with the code the person gives you from that conversation. Its answer says whether the conversation works inside its frame or over the whole page, and gives this chat's key. Each chat joins with a code of its own.",
        inputSchema: { type: "object", properties: { code: { type: "string", description: "The code the person gave you, as Meno shows it: K7Q2-M9XD." } }, required: ["code"], additionalProperties: false },
      },
      {
        name: "joined",
        description:
          "Says which conversation this chat is joined to (by the code it joined with), since when, whether it works inside its frame or over the whole page, and what this chat may do there.",
        inputSchema: keyOnly,
      },
      { name: "leave", description: "Ends this chat's join. Call it only when the person asks.", inputSchema: keyOnly },
      ...tableTools({ rights: { read: true, propose: true } }, true).map((t) => ({
        name: t.name,
        description: `Works inside the conversation this chat is joined to. ${t.does}`,
        inputSchema: withKey(t.takes),
      })),
    ],
  };
}

/** The line *Copy* puts on the clipboard, to be pasted once into the session the person chooses: what the code gives, and the code. */
export function copiedLine(scope: OutsideScope, code: string): string {
  return `Join this chat to a conversation in Meno that ${scope === "page" ? "works over the whole page" : "works inside its frame"}: call Meno's join tool with the code ${code}`;
}

/** A path in double quotes, as a shell reads it: `\`, `"`, `$` and a backtick each with a backslash before it. */
const quoted = (path: string) => `"${path.replace(/[\\"$`]/g, (ch) => `\\${ch}`)}"`;

/** The command a program outside Meno is given once, in its own settings, as the command for its tools: no secret, no conversation, no chat, no code. */
export const commandLine = (python: string, bridge: string, root: string) => `${quoted(python)} -I ${quoted(bridge)} ${quoted(root)}`;

/** The bridge and where Meno listens, as `entrance_command` gives them for the plugin that fills the role, its tools written beside it. */
export async function entranceCommand(): Promise<{ bridge: string; root: string }> {
  await start();
  const plugin = outsidePlugin();
  if (!plugin) throw new Error("No plugin for a program outside Meno is added");
  const got = (await ask("entrance_command", { plugin, tools: outsideTools() })) as { bridge: string; root: string };
  return { bridge: String(got.bridge), root: String(got.root) };
}

/** The command as *Copy the command* gives it, its Python set up first: nothing asked where uv and Python are here already, from another plugin's environment - nothing is downloaded then - and asked as ever where they are not. */
export async function commandToCopy(plugin: PythonPlugin): Promise<string> {
  const python = await ensurePyEnv(plugin.profile, { fromHere: true });
  const { bridge, root } = await entranceCommand();
  return commandLine(python, bridge, root);
}

/** The last part of a folder's path. */
const lastPart = (folder: string) => folder.replace(/[\\/]+$/, "").split(/[\\/]/).pop() ?? "";

/** A label a program said, cut to 40 characters, as the row shows it. */
const cut = (s: string) => (s.length > 40 ? `${s.slice(0, 39)}…` : s);

/** The joined line: the program's name (*A session* where it said none), its folder's last part, since when, and the code - what tells two sessions of one program in one folder apart. */
export function joinedLine(s: Extract<Outside, { kind: "joined" }>): string {
  const folder = cut(lastPart(s.folder));
  return [cut(s.client) || "A session", ...(folder ? [folder] : []), `since ${clockOf(s.at)}`, s.code].join(" · ");
}

/** How present a conversation's ask field is, the card's and the column's: away while a session outside Meno is joined there - nothing typed in it is asked then, and its tab says it is joined - there otherwise, a code waiting too. */
export const askFieldShown = (s: Outside | undefined): 0 | 1 => (s?.kind === "joined" ? 0 : 1);

/** What the column says of a conversation no model plugin is there for, where a session can be joined: the two ways to begin. */
export const TO_BEGIN = "To begin, join a session below, or add a model plugin in Settings, Plugins.";

/** What the scope gives a session, as the row and Settings say it under the joined line. */
export const SCOPE_LINE = { frame: "Works inside this frame.", page: "Works over the whole page." } as const;

/** Every pair this window holds, for Settings: where - the tab's id - which conversation, and its state. */
export function pairsNow(tabs: Record<string, Record<number, Outside>>): { tab: string; conversation: number; s: Extract<Outside, { kind: "joined" }> }[] {
  return Object.entries(tabs).flatMap(([tab, byId]) =>
    Object.entries(byId).flatMap(([id, s]) => (s.kind === "joined" ? [{ tab, conversation: Number(id), s }] : [])),
  );
}

/**
 * The rows a list shows as its items come and go, each by its key, in the order first seen: an item gone stays, shut (`open` false),
 * so that it eases away rather than vanishing, and opens again where it comes back. `held` is the list's own, kept between renders.
 */
export function heldAlong<T>(held: Map<string, T>, items: readonly T[], key: (t: T) => string): { key: string; item: T; open: boolean }[] {
  const now = new Set<string>();
  for (const t of items) {
    const k = key(t);
    now.add(k);
    held.set(k, t);
  }
  return [...held].map(([k, item]) => ({ key: k, item, open: now.has(k) }));
}

/** *End* from Settings: the pair of conversation `conversation` in tab `tab`. */
export function endPairIn(tab: string, conversation: number): void {
  const ws = workspaces.get(tab);
  if (ws && stateOf(tab, conversation).kind === "joined") endPair(ws, conversation);
}

/** What the row says, quiet, after it came back by itself: till it is next pressed. */
export const LAST_SAID: Record<Last, string> = {
  left: "The session left.",
  closed: "The session's program closed.",
  "timed out": "The code was not used in 5 minutes.",
};

/** What a waiting code gives the session that joins with it: in the attention colour where that is the whole page. */
export const GIVES = {
  frame: "It lets that session work inside this conversation's frame.",
  page: "It lets that session work over the whole page.",
} as const;

/**
 * What *Sees the whole page* turned would give a session waited for or joined, said before it is: from its next call, and that it is told.
 * None where neither waits nor is joined: the switch then turns at once, as ever.
 */
export function cautionOf(s: Outside, on: boolean): string | null {
  if (s.kind === "joined")
    return on
      ? "The session joined here will reach all that lies on the page, from its next call on. It is told so in the next answer it gets."
      : "The session joined here will reach only what lies inside the frame, from its next call on. It is told so in the next answer it gets.";
  if (s.kind === "waiting")
    return on ? "The session that joins with this code will reach all that lies on the page." : "The session that joins with this code will reach only what lies inside the frame.";
  return null;
}

/** The log's head: what was sent, counted by where it went - to the model, and to a session outside Meno where any was - one as one. */
export function sentHead(sent: readonly SentLine[]): string {
  const out = sent.filter((s) => s.to === OUTSIDE_TO).length;
  const model = sent.length - out;
  const toModel = model === 1 ? "One request to the model" : `${model} requests to the model`;
  const fromOut = out === 1 ? "One call from a session outside Meno" : `${out} calls from a session outside Meno`;
  return out === 0 ? toModel : model === 0 ? fromOut : `${toModel} · ${fromOut}`;
}


/** A conversation's state as far as a session outside Meno goes, in the tab the workspace of `store` is in: none where it is not one this window holds. */
export function useOutsideOf(store: unknown, id: number): Outside {
  return useOutside((st) => st.tabs[tabOf(store) ?? ""]?.[id] ?? NONE);
}
