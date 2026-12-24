import { beforeEach, describe, expect, it, vi } from "vitest";

let answer: () => Promise<unknown>;
let app = true;
const asked: string[] = [];
vi.mock("@tauri-apps/api/core", () => ({
  isTauri: () => app,
  invoke: (cmd: string) => {
    asked.push(cmd);
    return answer();
  },
}));

const { sayKeptApart } = await import("./keptApart");
const { useNotices } = await import("./notices");
const said = () => useNotices.getState().notices;

describe("a Meno started from inside another app", () => {
  beforeEach(() => {
    app = true;
    asked.length = 0;
    useNotices.setState({ notices: [] });
  });

  it("says that its settings and plugins are kept apart, and what to do, until dismissed", async () => {
    vi.useFakeTimers();
    answer = async () => true;
    await sayKeptApart();
    expect(asked).toEqual(["kept_apart"]);
    expect(said().map((n) => [n.title, n.stays, n.action?.label])).toEqual([["Meno was started from inside another app", true, "OK"]]);
    expect(said()[0].text).toContain("open it from the Start menu");
    vi.advanceTimersByTime(60_000);
    expect(said()).toHaveLength(1);
    vi.useRealTimers();
    // (the page started again: said once)
    await sayKeptApart();
    expect(said()).toHaveLength(1);
  });

  it("says nothing where it is not so, where it cannot be known, and on the page alone", async () => {
    answer = async () => false;
    await sayKeptApart();
    answer = async () => Promise.reject(new Error("no such command"));
    await sayKeptApart();
    app = false;
    answer = async () => true;
    await sayKeptApart();
    expect(said()).toHaveLength(0);
    expect(asked).toHaveLength(2);
  });
});
