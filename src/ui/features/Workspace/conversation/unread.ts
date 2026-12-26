/**
 * What a change's answer says where the conversation may not read (docs/CONVERSATIONS.md, *Rights*): what was done, and nothing of the
 * page that the model did not write itself - never a SMILES the page has now, what went or was left, what reads otherwise, nor how a
 * thing stands that it asked to change. Here for every change of the table, one place: a turn's request asks it (conversation/turn),
 * and a session outside Meno's answer (conversation/outside). The person's card keeps the whole answer.
 *
 * What is said is given for each command by its name (`SAYS`): the names of what it put there itself, so that it can go on with them,
 * and what the call asked for, in the call's own words. One that is not there says the name of the thing it put, or only that it was done.
 */
import { CHANGED_SINCE, NO_ROOM } from "./change";
import { OUTSIDE_TOO, PAST_THE_FRAME } from "./reach";
import { argsRefusal, entryNameOf, entryOf, type Args } from "./table";
import { NO_SUCH } from "./tools";
import type { ToolCall } from "./types";
import { refusalOver } from "./wholePage";

/** What is said of a change not made, where why may tell of the page. */
export const NOT_SAID = "Not done as asked. Why is not said, as it may tell of the page, which this conversation may not read: ask the person";

/** Names among `xs` - each a name, or a thing by its `id` - and nothing else of them. */
const names = (xs: unknown): string[] =>
  (Array.isArray(xs) ? xs : []).flatMap((x: unknown) => {
    const name = typeof x === "string" ? x : (x as { id?: unknown } | null)?.id;
    return typeof name === "string" && /^[a-z]+:\d+$/.test(name) ? [name] : [];
  });

type Value = Readonly<Record<string, unknown>>;
type Says = (args: Args, value: Value) => Record<string, unknown>;

/** The one thing put there, by its name: what a command says that is not among `SAYS`. */
const itsName: Says = (_a, v) => (names([v.id]).length ? { id: names([v.id])[0] } : { done: true });
/** The atoms it added, by name, where it added any. */
const added = (v: Value) => (names(v.added).length ? { added: names(v.added) } : {});

/** What each change says of itself that does more than put one thing there, by its entry's name: of its answer (`value`) only names of what it put there, the rest of its call (`args`). */
export const SAYS: Readonly<Record<string, Says>> = {
  // (what its own SMILES marks that the drawing does not show, too: of the SMILES the model wrote)
  "put structure": (_a, v) => ({ id: names([v.id])[0], atoms: names(v.atoms), ...(v.notShown ? { notShown: v.notShown } : {}) }),
  "put wire": () => ({ wired: true }),
  "put procedure": (a, v) => ({ put: a.name, steps: names(v.steps), sets: names(v.sets) }),
  "put 3D structure": (a, v) => ({ of: a.of, molecules: names(v.molecules) }),
  "put structure from a figure": (a, v) => ({ from: a.from, structures: names(v.structures) }),
  "put compounds as a set": (a, v) => ({ of: a.of, structures: names((Array.isArray(v.compounds) ? v.compounds : []).map((c: { structure?: unknown } | null) => c?.structure)) }),
  // (a value set on a result is set on a copy, put beside it: the copy by its name)
  "change set": ({ command: _command, ...set }, v) => ({ ...set, ...(v.copyOf ? { copy: names([v.id])[0] } : {}) }),
  "change delete": (a) => ({ deleted: a.ids }),
  "change move": (a) => ({ moved: a.ids ?? Object.keys((a.places ?? {}) as object), ...(a.by ? { by: a.by } : {}) }),
  "change turn": (a) => ({ turned: a.id, ...(a.over !== undefined ? { over: a.over } : { angle: a.angle }) }),
  "change layer": (a) => ({ [a.to === "front" ? "front" : "back"]: a.ids }),
  "change rewrite": (a, v) => ({ rewritten: a.id, ...added(v) }),
  // (never said to have cleaned up what it left as drawn)
  "change clean_up": (a, v) => ({ cleaned: a.ids, ...(v.left ? { left: "Some of it is left as drawn" } : {}) }),
  "change number": (a) => ({ numbered: a.id }),
  // (never how many wait unanswered: that is the page's)
  "change answer": (a, v) => ({ id: a.id, proposed: v.proposed, leftOpen: v.leftOpen }),
  "change grow": (a, v) => ({ grown: a.id, group: a.group, ...added(v) }),
};

/** The changes whose refusals rest on the call alone - a SMILES not read, a kind of step there is not - and on whether there is room. */
const OF_THE_CALL: ReadonlySet<string> = new Set(["put structure", "put arrow", "put plus", "put text", "put step"]);

/** Refusals that name nothing of the page, in the words every change has them - and as one of the whole page is told them. */
const NAMES_NOTHING: readonly string[] = [NO_ROOM, refusalOver({ page: true }, NO_ROOM), CHANGED_SINCE, OUTSIDE_TOO, PAST_THE_FRAME];

/**
 * What of the answer `got` to `call`, a change, is said to one who may not read the page. Of a refusal, why, where the call alone says
 * it - its form, a name that names nothing in the frame - or the words name nothing (`also`: the caller's own such words); else that
 * it was not done, and that why is not said.
 */
export function withoutReading(call: ToolCall, got: { ok: boolean; answer: unknown }, also: (why: string) => boolean): unknown {
  const found = entryOf(call);
  const args = call.args ?? {};
  if (!got.ok) {
    const why = String(got.answer);
    if ("why" in found) return found.why === why ? why : NOT_SAID;
    if (also(why) || NAMES_NOTHING.includes(why) || OF_THE_CALL.has(entryNameOf(found.entry)) || argsRefusal(found.entry, args) === why) return why;
    return why.startsWith(NO_SUCH) ? NO_SUCH : NOT_SAID;
  }
  const name = "why" in found ? "" : entryNameOf(found.entry);
  return (Object.prototype.hasOwnProperty.call(SAYS, name) ? SAYS[name] : itsName)(args, (got.answer && typeof got.answer === "object" ? got.answer : {}) as Value);
}
