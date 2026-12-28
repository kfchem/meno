import type { NetConnection, NetTask } from "../../lib/net/network";

/** What a stop the chemist made says on its card. */
const STOPPED: Record<NonNullable<NetTask["stopped"]>, string> = {
  offline: "stopped: Meno is offline",
  withdrawn: "stopped: no longer allowed",
  person: "stopped by you",
};

/**
 * How a task's card tells how it goes: under way, failed, or stopped by
 * the chemist - Meno set offline, or its yes withdrawn, while it ran: that
 * one ends as a finished one does, saying so, with no fault shown and the
 * connection cut no refusal on it (it is one on the record) - and the
 * refusals it shows.
 */
export function taskLook(task: NetTask, conns: NetConnection[]) {
  const running = !task.ended;
  const stopped = !running && task.stopped ? STOPPED[task.stopped] : null;
  return {
    running,
    stopped,
    failed: !running && !stopped && task.outcome === "failed",
    ...wentTo(conns),
  };
}

/** What the record says of a connection still being opened as its task ended (net.rs `TASK_ENDED`): it was never there, and nobody refused it. */
const TASK_ENDED = "its task had ended";

/** Where connections went, each host once - those refused aside, and those still being opened as their task ended; those cut as it was stopped kept - and those refused. */
export function wentTo(conns: readonly NetConnection[]) {
  return {
    refused: conns.filter((c) => c.outcome === "blocked" && !c.stopped),
    hosts: [...new Set(conns.filter((c) => (c.outcome !== "blocked" || c.stopped) && c.reason !== TASK_ENDED).map((c) => c.host))],
  };
}

/** How a connection ended, or that it is open, as its row in the record says it. */
export function endedSaid(c: NetConnection): string {
  const took = `${(((c.ended ?? c.started) - c.started) / 1000).toFixed(1)} s`;
  if (c.outcome === "open") return "open";
  if (c.outcome === "done") return c.stopped === "person" ? `stopped by you after ${took}` : `done in ${took}`;
  return `${c.outcome}${c.reason ? `: ${c.reason}` : ""}`;
}
