import { beforeEach, describe, expect, it } from "vitest";
import { useNetwork, type NetConnection, type NetTask } from "../../lib/net/network";
import { useAskedOnPage, type Asked, type AskedOnPage } from "./askedOnPage";
import { askedKey, cornerCards, LINGER_MS, MOST_CARDS, type CornerIs } from "./cornerCards";

const P = "lookup:names@names.example.org";
const Q = "lookup:more@more.example.org";
const task = (id: string, started: number, t: Partial<NetTask> = {}): NetTask => ({ id, purpose: P, label: "names: looking names up", started, ...t });
const conn = (id: number, taskId: string, c: Partial<NetConnection> = {}): NetConnection => ({ id, taskId, host: "names.example.org", port: 443, started: 1, sent: 5, received: 100 * id, outcome: "open", ...c });
const asked = (key: string, since: number, a: Partial<AskedOnPage> = {}): AskedOnPage => ({ key, since, purposes: [P], said: { before: "Looking up “", name: key, after: "” at Names…" }, stop: () => {}, ...a });
const by = (...ts: NetTask[]) => Object.fromEntries(ts.map((t) => [t.id, t]));
/** The cards there are, each by its key, what it is of, and its connections. */
const cards = (is: Partial<CornerIs>) => cornerCards({ tasks: {}, connections: [], now: 1000, ...is }).map((c) => [c.key, c.asked ? `asked ${c.asked.said.name}` : (c.task?.id ?? "refused"), c.conns.map((x) => x.id)]);

describe("the network's cards in the corner", () => {
  it("are one for each task under way, finished ones for a while, and one for a refusal of no task", () => {
    const is = { tasks: by(task("t1", 10), task("t2", 20, { ended: 500, outcome: "done" })), connections: [conn(1, "t1"), conn(2, "t2", { ended: 500, outcome: "done" }), conn(3, "", { taskId: null, outcome: "blocked", started: 30, ended: 30 })] };
    expect(cards(is)).toEqual([["t1", "t1", [1]], ["t2", "t2", [2]], ["blocked-3", "refused", [3]]]);
    expect(cards({ ...is, now: 500 + LINGER_MS }).map((c) => c[0])).toEqual(["t1", "t2"]);
    expect(cards({ ...is, now: 501 + LINGER_MS }).map((c) => c[0])).toEqual(["t1"]);
  });

  it("are one for what was asked for and its task, in the task's place, and no second", () => {
    const is = { tasks: by(task("t1", 110)), connections: [conn(1, "t1")] };
    expect(cards(is)).toEqual([["t1", "t1", [1]]]);
    expect(cards({ ...is, asked: [asked("t1", 100)] })).toEqual([["t1", "asked t1", [1]]]);
    // (ended: the network's own again, in the same place - done or failed as ever, for its while from then)
    for (const outcome of ["done", "failed"] as const) {
      const over = { tasks: by(task("t1", 110, { ended: 900, outcome })), connections: [conn(1, "t1", { ended: 900, outcome: "done" })], asked: [asked("t1", 100, { ended: 950 })] };
      expect(cards(over)).toEqual([["t1", "t1", [1]]]);
      expect(cornerCards({ ...over, now: 1000 })[0].task!.outcome).toBe(outcome);
      expect(cards({ ...over, now: 950 + LINGER_MS })).toHaveLength(1);
      expect(cards({ ...over, now: 951 + LINGER_MS })).toEqual([]);
    }
  });

  it("are one for what is asked of two databases, both tasks on it - and said before either began, in one place throughout", () => {
    const a = asked("asked-1", 100, { purposes: [P, Q] });
    expect(cards({ asked: [a] })).toEqual([["asked-1", "asked asked-1", []]]);
    const [t1, t2] = [task("t1", 110), task("t2", 111, { purpose: Q })];
    const connections = [conn(1, "t1"), conn(2, "t2")];
    expect(cards({ asked: [a], tasks: by(t1, t2), connections })).toEqual([["asked-1", "asked asked-1", [1, 2]]]);
    // (one of them failed while the other goes on: still one card; over, each its own, the first in its place)
    const failed = { ...t1, ended: 200, outcome: "failed" as const };
    expect(cards({ asked: [a], tasks: by(failed, t2), now: 200 + 2 * LINGER_MS })).toHaveLength(1);
    const over = { asked: [{ ...a, ended: 9000 }], tasks: by(failed, { ...t2, ended: 9000, outcome: "done" }), now: 9100 };
    expect(cards(over).map((c) => c.slice(0, 2))).toEqual([["asked-1", "t1"], ["t2", "t2"]]);
  });

  it("give each task to the one that asked for it: the second asked waits, and takes the next", () => {
    const [a, b] = [asked("a", 100), asked("b", 105)];
    const first = cornerCards({ tasks: by(task("t1", 110)), connections: [conn(1, "t1")], asked: [a, b], now: 1000 });
    expect(first.map((c) => [c.key, c.conns.length, !!c.waits])).toEqual([["a", 1, false], ["b", 0, true]]);
    // (the first answered, its end said a little after the second's task began)
    const then = { tasks: by(task("t1", 110, { ended: 300, outcome: "done" }), task("t2", 301)), connections: [conn(1, "t1", { ended: 300, outcome: "done" }), conn(2, "t2")], asked: [{ ...a, ended: 310 }, b] };
    expect(cards(then)).toEqual([["a", "t1", [1]], ["b", "asked b", [2]]]);
    // (one that ended with no task of its own takes none begun after)
    expect(cards({ tasks: by(task("t3", 400)), connections: [conn(3, "t3")], asked: [{ ...a, ended: 200 }, b] })).toEqual([["b", "asked b", [3]]]);
    // (a task of a name asked before either, and one of another purpose, are on cards of their own)
    expect(cards({ tasks: by(task("t0", 20), task("x", 120, { purpose: "ccd" })), asked: [a] }).map((c) => c[0])).toEqual(["t0", "a", "x"]);
  });

  it("have none of what the person took back - Stop on the card, or in the field - and one of a failure", () => {
    // (Stop: gone at once, its task still being ended, and nothing of it after - of an earlier finished one of it either)
    const back = asked("t1", 100, { purposes: [P, Q], takenBack: true });
    const tasks = by(task("t1", 110, { ended: 200, outcome: "done" }), task("t2", 111, { purpose: Q }));
    expect(cards({ tasks, asked: [back] })).toEqual([]);
    expect(cards({ tasks: by(task("t1", 110, { ended: 990, outcome: "done", stopped: "person" })), asked: [{ ...back, ended: 995 }] })).toEqual([]);
    // (let go of here before the app has told of its task's end: that task is on no card meanwhile)
    expect(cards({ tasks: by(task("t1", 110)), asked: [{ ...back, ended: 205 }] })).toEqual([]);
    // (in the field: no card says what the person just did; what they did not do is said)
    const ended = (t: Partial<NetTask>) => cards({ tasks: by(task("t1", 110, { ended: 990, ...t })) }).length;
    expect(ended({ outcome: "done", stopped: "person" })).toBe(0);
    expect(ended({ outcome: "done", stopped: "offline" })).toBe(1);
    expect(ended({ outcome: "failed" })).toBe(1);
  });

  it("are few, what was asked for always among them; one dismissed is gone, asked for since it is there again", () => {
    const many = by(...[1, 2, 3, 4, 5].map((n) => task(`m${n}`, 200 + n, { purpose: "ccd" })));
    expect(cards({ tasks: many }).map((c) => c[0])).toEqual(["m2", "m3", "m4", "m5"]);
    expect(MOST_CARDS).toBe(4);
    expect(cards({ tasks: many, asked: [asked("a", 100)] }).map((c) => c[0])).toEqual(["a", "m3", "m4", "m5"]);
    const is = { tasks: by(task("t1", 110)), dismissed: new Set(["t1"]) };
    expect(cards(is)).toEqual([]);
    expect(cards({ ...is, asked: [asked("t1", 100)] })).toHaveLength(1);
    expect(cards({ ...is, asked: [asked("t1", 100)], dismissed: new Set(["t1", askedKey("t1")]) })).toEqual([]);
  });

  it("say what ran over a talk once it has ended, for its while from then", () => {
    const is = { tasks: by(task("t1", 110, { ended: 500, outcome: "done" })), talk: { since: 100, ended: 20_000 } };
    expect(cards({ ...is, now: 20_000 + LINGER_MS })).toHaveLength(1);
    expect(cards({ ...is, now: 20_001 + LINGER_MS })).toEqual([]);
  });
});

describe("what is asked for, put on the page", () => {
  const ask = (since: number): Asked => ({ said: { before: "", name: "aspirin", after: "" }, purposes: [P], since, stop: () => {} });
  beforeEach(() => {
    useAskedOnPage.setState({ all: [] });
    useNetwork.setState({ tasks: {} });
  });

  it("takes the card its task has already - never the one of a look-up before it - or one of its own", () => {
    const now = Date.now();
    useNetwork.setState({ tasks: by(task("old", now - 5000, { ended: now - 4000 }), task("t1", now - 290)) });
    const { put, end, takeBack } = useAskedOnPage.getState();
    expect(put(ask(now - 300))).toBe("t1");
    const second = put(ask(now - 200));
    expect(second).toMatch(/^asked-/);
    end("t1");
    takeBack(second);
    const all = useAskedOnPage.getState().all;
    expect(all.map((a) => [a.key, a.ended != null, !!a.takenBack])).toEqual([["t1", true, false], [second, false, true]]);
  });
});
