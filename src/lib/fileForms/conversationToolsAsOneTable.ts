import type { SavedData } from "./index";

/** A call's arguments as saved: an object, or none. */
type Args = Readonly<Record<string, unknown>>;

/** A model's call of each tool the third form had, as the fourth form's seven say it: its tool, and its arguments. */
const AS_ONE_TABLE: Readonly<Record<string, (args: Args) => { tool: string; args: Args }>> = {
  put_structure: (a) => put("structure", a),
  put_arrow: (a) => put("arrow", a),
  put_plus: (a) => put("plus", a),
  put_text: (a) => put("text", a),
  add_step: (a) => put("step", a),
  wire: (a) => put("wire", a),
  // (a step named by "step" then; by "id" now, as every thing `set` sets is)
  set_options: ({ step, ...a }) => set({ ...(step !== undefined ? { id: step } : {}), ...a }),
  change: (a) => set(a),
};

/** The tool each of those is now, for the row of its answer. */
const TOOL_NOW: Readonly<Record<string, string>> = { put_structure: "put", put_arrow: "put", put_plus: "put", put_text: "put", add_step: "put", wire: "put", set_options: "change", change: "change" };

// (what it puts, or how it changes, said first - and only once: whatever the arguments held of that name)
const put = (what: string, a: Args) => ({ tool: "put", args: Object.assign({ what }, a, { what }) });
const set = (a: Args) => ({ tool: "change", args: Object.assign({ command: "set" }, a, { command: "set" }) });

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o: Readonly<Record<string, unknown>>, k: unknown): k is string => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);

/** One call as the fourth form says it; one of no tool the third had, as it was. */
function callNow(c: unknown): unknown {
  if (!isObject(c) || !own(AS_ONE_TABLE, c.tool)) return c;
  const args = c.args == null ? {} : c.args;
  // (arguments that are no object: left as they were, for the reader to leave out as before)
  if (!isObject(args)) return c;
  const { tool: _tool, args: _args, ...rest } = c;
  return { ...rest, ...AS_ONE_TABLE[c.tool](args) };
}

/** One thing said as the fourth form says it: a model's calls, and the row of a tool's answer, by the tools now. */
function saidNow(s: unknown): unknown {
  if (!isObject(s)) return s;
  if (s.by === "model" && Array.isArray(s.calls)) return { ...s, calls: s.calls.map(callNow) };
  if (s.by === "tool" && own(TOOL_NOW, s.tool)) return { ...s, tool: TOOL_NOW[s.tool] };
  return s;
}

/**
 * A workspace's third form to its fourth: a conversation's tools as one table of seven. What a model asked for in a saved
 * conversation - each call - and the row of each answer, said by the tools now: a piece put down (`put_structure`, `put_arrow`,
 * `put_plus`, `put_text`), a step added (`add_step`) and a wire (`wire`) as `put` of that kind; a step's options set (`set_options`)
 * and a drawing changed where it is (`change`) as `change`'s `set`. Nothing else is touched: what each said and answered is moved as
 * it is, and what does not read is left out as the page opens, as it was before.
 */
export function conversationToolsAsOneTable(data: SavedData): SavedData {
  const { conversations } = data;
  if (!Array.isArray(conversations)) return data;
  return { ...data, conversations: conversations.map((c: unknown) => (isObject(c) && Array.isArray(c.said) ? { ...c, said: c.said.map(saidNow) } : c)) };
}
