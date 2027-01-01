/**
 * The network's cards in the page's corner (./NetworkToasts): which there
 * are now, and what each is of. One for each task while it runs and for a
 * while after, one for each connection refused outside a task - and one for
 * what the person asked for that is said on the page (./askedOnPage), its
 * tasks on that card and on no other.
 */
import type { NetConnection, NetTask } from "../../lib/net/network";
import { tasksOf, type AskedOnPage } from "./askedOnPage";

/** How long a finished task, or a refusal, stays in view. */
export const LINGER_MS = 6000;

/** The most cards shown at once; what the person asked for that goes on is always among them. */
export const MOST_CARDS = 4;

/** One card: of a task (`task`), of a refusal (neither), or of what was asked for (`asked`, `waits` where one asked before it goes first). */
export type CornerCard = { key: string; at: number; conns: NetConnection[]; task?: NetTask; asked?: AskedOnPage; waits?: boolean };

export type CornerIs = {
  tasks: Readonly<Record<string, NetTask>>;
  connections: readonly NetConnection[];
  asked?: readonly AskedOnPage[];
  now: number;
  /** The cards the person dismissed, by key. */
  dismissed?: ReadonlySet<string>;
  /** A talk given in the window: when it began and ended (../presenting). */
  talk?: { since?: number | null; ended?: number | null };
  /** Whether a task's notice shows at all (lib/update `noticeShown`). */
  shown?: (task: NetTask) => boolean;
};

export function cornerCards({ tasks, connections, asked = [], now, dismissed, talk, shown = () => true }: CornerIs): CornerCard[] {
  const byTask = new Map<string, NetConnection[]>();
  for (const c of connections) if (c.taskId) byTask.set(c.taskId, [...(byTask.get(c.taskId) ?? []), c]);
  const connsOf = (t: NetTask) => byTask.get(t.id) ?? [];
  // (what ran while a talk was given: shown for its while from when the talk ended)
  const from = (at: number) => (talk?.since != null && talk.ended != null && at >= talk.since && at <= talk.ended ? talk.ended : at);
  const all = Object.values(tasks);
  const its = tasksOf(asked, all);
  const whose = new Map(asked.flatMap((a) => its.get(a.key)!.map((t) => [t.id, a] as const)));
  const out: CornerCard[] = [];
  for (const a of asked) {
    if (a.ended != null || a.takenBack) continue;
    const mine = its.get(a.key)!;
    const waits = !mine.length && asked.some((b) => b.since < a.since && b.ended == null && !b.takenBack && b.purposes.some((p) => a.purposes.includes(p)));
    out.push({ key: a.key, asked: a, conns: mine.flatMap(connsOf), at: a.since, ...(waits ? { waits } : {}) });
  }
  for (const task of all) {
    const a = whose.get(task.id);
    // (on its asker's card while that goes on; taken back by the person, on none)
    if (a && (a.ended == null || a.takenBack)) continue;
    if (task.stopped === "person") continue;
    const conns = connsOf(task);
    // the user's own code shows only once it reaches out
    if (task.purpose === "python-code" && conns.length === 0) continue;
    if (!shown(task)) continue;
    // (one said on its asker's card till now: for its while from then)
    const lastActive = Math.max(task.ended ?? now, a?.ended ?? 0, ...conns.map((c) => c.ended ?? now));
    if (task.ended && now - from(lastActive) > LINGER_MS) continue;
    out.push({ key: a && its.get(a.key)![0] === task ? a.key : task.id, task, conns, at: a?.since ?? task.started });
  }
  // a refusal of a task's own shows in the task's card
  for (const c of connections) {
    if (c.outcome !== "blocked" || c.taskId) continue;
    if (now - from(c.ended ?? c.started) > LINGER_MS) continue;
    out.push({ key: `blocked-${c.id}`, conns: [c], at: c.started });
  }
  const seen = out.filter((c) => !dismissed?.has(c.asked ? askedKey(c.key) : c.key)).sort((x, y) => x.at - y.at);
  const room = MOST_CARDS - seen.filter((c) => c.asked).length;
  return seen.filter((c, i) => c.asked || seen.slice(i).filter((d) => !d.asked).length <= room);
}

/** How the card of what was asked for is dismissed by itself: its task's card dismissed before, the field still open, does not take it away too. */
export const askedKey = (key: string) => `asked ${key}`;
