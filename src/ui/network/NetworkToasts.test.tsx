import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { cornerRight } from "../pageCorner";
import { CornerStack } from "../CornerStack";
import NetworkToasts, { NetworkCard } from "./NetworkToasts";
import type { CornerCard } from "./cornerCards";
import { endedSaid, taskLook } from "./taskLook";
import type { NetConnection, NetTask } from "../../lib/net/network";

// Vitest runs in Node: the notices' container is drawn to a string, and
// where it is placed read from its style. (Drawn so, a store is read as it
// was made: the container with a panel beside it is drawn from its own part.)

const right = (html: string) => /bottom-3[^"]*"[^>]*style="right:([\d.]+)px"/.exec(html)?.[1];

describe("the notices in the corner", () => {
  it("sit in the window's corner, as ever, with no panel at its right side", () => {
    expect(right(renderToString(<NetworkToasts onOpen={() => {}} />))).toBe("12");
    expect(right(renderToString(<CornerStack right={cornerRight(0)} />))).toBe("12");
  });

  it("sit left of a panel standing at the window's right side, by the same distance", () => {
    expect(right(renderToString(<CornerStack right={cornerRight(360)} />))).toBe("372");
    expect(right(renderToString(<CornerStack right={cornerRight(512.5, 1280)} />))).toBe("524.5");
  });
});

describe("a task's card", () => {
  const task = (t: Partial<NetTask>): NetTask => ({ id: "t", purpose: "lookup:p@h", label: "Looking names up", started: 1, ...t });
  const conn = (c: Partial<NetConnection>): NetConnection => ({ id: 1, taskId: "t", host: "names.example.org", port: 443, started: 1, sent: 5, received: 5, outcome: "done", ...c });

  it("ends a task the chemist stopped as a finished one does, saying what stopped it, its cut connection no refusal", () => {
    const cut = conn({ outcome: "blocked", reason: "Meno is offline", stopped: "offline" });
    const offline = taskLook(task({ ended: 2, outcome: "done", reason: "stopped: Meno is offline", stopped: "offline" }), [cut]);
    expect([offline.failed, offline.stopped, offline.refused.length, offline.hosts]).toEqual([false, "stopped: Meno is offline", 0, ["names.example.org"]]);
    const withdrawn = taskLook(task({ ended: 2, outcome: "done", stopped: "withdrawn" }), [conn({ outcome: "blocked", reason: "not allowed to use the network", stopped: "withdrawn" })]);
    expect([withdrawn.failed, withdrawn.stopped, withdrawn.refused.length]).toEqual([false, "stopped: no longer allowed", 0]);
  });

  it("keeps a refusal the chemist did not make, and a failure, as they are", () => {
    const host = taskLook(task({ ended: 2, outcome: "failed", reason: "not a host its consent named" }), [conn({ outcome: "blocked", reason: "not a host its consent named" })]);
    expect([host.failed, host.stopped, host.refused.length]).toEqual([true, null, 1]);
    const done = taskLook(task({ ended: 2, outcome: "done" }), [conn({})]);
    expect([done.failed, done.stopped, done.running]).toEqual([false, null, false]);
    expect(taskLook(task({}), []).running).toBe(true);
  });

  it("counts no refusal for a connection still being opened as its task ended well, and does not name its host: it was never there", () => {
    const over = conn({ host: "files.example.org", started: 1000, ended: 1300, sent: 0, received: 0, reason: "its task had ended" });
    const look = taskLook(task({ ended: 2, outcome: "done" }), [conn({}), over]);
    expect([look.failed, look.stopped, look.refused.length, look.hosts]).toEqual([false, null, 0, ["names.example.org"]]);
    expect(endedSaid(over)).toBe("done in 0.3 s");
    const card = (conns: NetConnection[]) => words({ key: "t", at: 1, task: task({ ended: 2, outcome: "done" }), conns });
    expect(card([conn({}), over])).toBe("|Looking names up5 B from names.example.org · done|");
    // (one it had reached before is named for that)
    expect(card([conn({ host: "files.example.org" }), over])).toBe("|Looking names up5 B from files.example.org · done|");
    expect(card([over])).toBe("|Looking names upNo connections · done|");
    // (known by the record's own words)
    expect(readFileSync("src-tauri/src/net.rs", "utf8")).toContain(`const TASK_ENDED: &str = "${over.reason}";`);
  });

  it("has a request the person took back on the record as stopped by them, one that failed as failed", () => {
    const ended = (c: Partial<NetConnection>) => endedSaid(conn({ started: 1000, ended: 4100, ...c }));
    expect(ended({ outcome: "done", stopped: "person", reason: "stopped by you" })).toBe("stopped by you after 3.1 s");
    expect(ended({ outcome: "done", reason: "the server closed it" })).toBe("done in 3.1 s");
    expect(ended({ outcome: "failed", reason: "timed out" })).toBe("failed: timed out");
    expect(ended({ outcome: "blocked", reason: "Meno is offline", stopped: "offline" })).toBe("blocked: Meno is offline");
    const back = taskLook(task({ ended: 2, outcome: "done", stopped: "person" }), [conn({ stopped: "person" })]);
    expect([back.failed, back.stopped, back.refused.length, back.hosts]).toEqual([false, "stopped by you", 0, ["names.example.org"]]);
  });

  const html = (card: CornerCard) => renderToString(<NetworkCard card={card} onOpen={() => {}} onDismiss={() => {}} />).replace(/<!-- -->/g, "");
  const words = (card: CornerCard) => html(card).replace(/<svg.*?<\/svg>/g, "").replace(/<\/?(button|div)[^>]*>/g, "|").replace(/<[^>]+>/g, "").replace(/\|+/g, "|");
  const asked = (since: number) => ({ key: "t", said: { before: "Looking up “", name: "aspirin", after: "” at Names…" }, purposes: ["lookup:p@h"], since, stop: () => {} });

  it("says of what was asked for its name, of whom, where to, how much, how long - and has Stop, no part of what opens the record", () => {
    // (the clock standing still: a runner that stalls adds no second to those said)
    const clock = vi.spyOn(Date, "now").mockReturnValue(1_000_000);
    onTestFinished(() => clock.mockRestore());
    const card: CornerCard = { key: "t", at: 1, asked: asked(1_000_000 - 7100), conns: [conn({ received: 5222, outcome: "open" })] };
    expect(words(card)).toBe("|Looking up “aspirin” at Names…5.1 KB from names.example.org · 7 s|Stop|");
    // (a long name shortened, the words about it whole)
    expect(html(card)).toContain('<span class="truncate">aspirin</span>');
    expect(html(card).match(/<button/g)).toHaveLength(2);
    expect(html(card)).toMatch(/<\/button><button[^>]*>Stop<\/button>/);
    expect(words({ ...card, asked: asked(1_000_000), conns: [] })).toBe("|Looking up “aspirin” at Names…Starting…|Stop|");
    expect(words({ ...card, asked: asked(1_000_000), conns: [], waits: true })).toBe("|Looking up “aspirin” at Names…Waiting…|Stop|");
  });

  it("says of any other task what it always has, with no Stop", () => {
    const of = (t: Partial<NetTask>, c: Partial<NetConnection> = {}) => words({ key: "t", at: 1, task: task(t), conns: [conn(c)] });
    expect(of({})).toBe("|Looking names up5 B from names.example.org|");
    expect(of({ ended: 2, outcome: "done" })).toBe("|Looking names up5 B from names.example.org · done|");
    expect(of({ ended: 2, outcome: "failed" })).toBe("|Looking names up5 B from names.example.org · failed|");
    expect(words({ key: "b", at: 1, conns: [conn({ taskId: null, outcome: "blocked", reason: "Meno is offline" })] })).toBe("|Kept from the network: names.example.orgMeno is offline|");
  });
});
