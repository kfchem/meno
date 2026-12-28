/**
 * Meno's backend as a test scripts it (conversation/outside `Backend`): what the page asks it, kept in order; a code for each press,
 * `K7Q2-M9X1`, `K7Q2-M9X2`, ... valid for 5 minutes on its own clock; and its four events handed in as the test says, as the
 * backend would send them to this window. No real plugin, no network, no program outside Meno.
 */
import { entrance } from "../../../../lib/platform/app/entrance";
import type { Plain, Transport } from "../../../../lib/platform/app/transport";
import type { Backend } from "./outside";

export type Asked = { cmd: string; args?: Record<string, unknown> };

export function scriptedBackend(o: { plugin?: string | null; refuse?: string; start?: number } = {}) {
  const heard = new Map<string, (payload: unknown) => void>();
  const asked: Asked[] = [];
  let clock = o.start ?? 1_765_000_000_000;
  let codes = 0;
  let pairs = 0;
  // (the code last given for each conversation, and the scope it was asked with - which the backend keeps, told of a change by `entrance_scope`)
  const given = new Map<string, { code: string; scope: string }>();
  const answered = async (cmd: string, args?: Record<string, unknown>): Promise<unknown> => {
    asked.push({ cmd, ...(args ? { args } : {}) });
    if (cmd === "entrance_scope") {
      const k = `${String(args?.workspace)}:${String(args?.conversation)}`;
      const g = given.get(k);
      if (g) given.set(k, { ...g, scope: String(args?.scope) });
    }
    if (cmd === "entrance_command") return { bridge: "/b/entrance/x/bridge.py", root: "/t/meno-entrance-501" };
    if (cmd === "entrance_code") {
      if (o.refuse) throw new Error(o.refuse);
      const code = `K7Q2-M9X${++codes}`;
      given.set(`${String(args?.workspace)}:${String(args?.conversation)}`, { code, scope: String(args?.scope) });
      return { code, until: clock + 5 * 60_000 };
    }
    return null;
  };
  const listen = async (event: string, h: (payload: never) => void) => {
    heard.set(event, h as (payload: unknown) => void);
    return () => {
      if (heard.get(event) === h) heard.delete(event);
    };
  };
  // (the app's own part of the platform, over a shell that is the test's)
  const shell: Transport = {
    call: <T extends Plain | void>(cmd: string, args?: unknown) => answered(cmd, args as Record<string, unknown> | undefined) as Promise<T>,
    listen,
    listenHere: listen,
    tell: async () => {},
  };
  const backend: Backend = {
    ...entrance(shell),
    now: () => clock,
    plugin: () => (o.plugin === null ? undefined : (o.plugin ?? "example-entrance")),
  };
  const emit = (event: string, payload: unknown) => heard.get(event)?.(payload);
  /** What was asked of `cmd`, in order. */
  const of = (cmd: string) => asked.flatMap((a) => (a.cmd === cmd ? [a.args ?? {}] : []));
  return {
    backend,
    asked,
    of,
    emit,
    /** The backend's clock moved on by `ms`. */
    later: (ms: number) => void (clock += ms),
    now: () => clock,
    /** A session joining with the code asked last for conversation `conversation` of tab `workspace`: a new pair's number, as the backend gives it. */
    join: (workspace: string, conversation: number, more: { client?: string; folder?: string; code?: string; scope?: string } = {}) => {
      const g = given.get(`${workspace}:${conversation}`);
      const code = more.code ?? g?.code ?? "";
      const scope = more.scope ?? g?.scope ?? "frame";
      const pair = ++pairs;
      emit("entrance:joined", { pair, workspace, conversation, scope, client: more.client ?? "", folder: more.folder ?? "", code, at: clock });
      return pair;
    },
    /** Call `n` of pair `pair` - for conversation `conversation` of tab `workspace`, as the backend names it - handed in. */
    call: (pair: number, workspace: string, conversation: number, n: number, tool: string, args: Record<string, unknown> = {}) =>
      emit("entrance:call", { pair, workspace, conversation, n, tool, args }),
    ended: (pair: number, workspace: string, conversation: number, why: string) => emit("entrance:ended", { pair, workspace, conversation, why }),
    codeEnded: (workspace: string, conversation: number, why: string) => emit("entrance:code_ended", { workspace, conversation, why }),
    /** The answers given, in order. */
    answers: () => of("entrance_answer") as { pair: number; n: number; ok: boolean; text: string; picture?: { mime: string; base64: string } }[],
  };
}
