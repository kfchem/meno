import { afterEach, describe, expect, it } from "vitest";
import { noticesWith, useNotices } from "./notices";
import { usePresentingWindow } from "./presenting";
import { tried, triedNow } from "./tried";

afterEach(() => useNotices.setState({ notices: [] }));

describe("notices in the corner", () => {
  it("say one of the same id again in its place, among the others - a new one after them", () => {
    const { show } = useNotices.getState();
    show({ id: "a", title: "A", text: "First.", stays: true });
    show({ id: "b", title: "B", text: "Second.", stays: true });
    show({ id: "a", title: "A", text: "First, again.", stays: true });
    expect(useNotices.getState().notices.map((n) => [n.id, n.text])).toEqual([
      ["a", "First, again."],
      ["b", "Second."],
    ]);
    show({ id: "c", title: "C", text: "Third.", stays: true });
    expect(useNotices.getState().notices.map((n) => n.id)).toEqual(["a", "b", "c"]);
  });

  it("of one workspace are shown while it is in front, the window's always; and go as it is closed", () => {
    const { show, closed } = useNotices.getState();
    show({ id: "window", title: "Window", text: "Said.", stays: true });
    show({ id: "one", title: "One", text: "Said.", stays: true, of: "tab 1" });
    show({ id: "two", title: "Two", text: "Said.", stays: true, of: "tab 2" });
    const shown = (front: string | null) => noticesWith(useNotices.getState().notices, front).map((n) => n.id);
    expect([shown("tab 1"), shown("tab 2"), shown("settings"), shown(null)]).toEqual([["window", "one"], ["window", "two"], ["window"], ["window"]]);
    // (away and back: it is there still, until it is let go)
    expect(shown("tab 1")).toEqual(["window", "one"]);
    closed("tab 1");
    expect(useNotices.getState().notices.map((n) => n.id)).toEqual(["window", "two"]);
    // (one held back while a talk is given, its workspace closed before the talk ends: never said)
    usePresentingWindow.setState({ on: true });
    show({ id: "held", title: "Held", text: "Said.", stays: true, of: "tab 3" });
    show({ id: "held too", title: "Held", text: "Said.", stays: true, of: "tab 2" });
    closed("tab 3");
    usePresentingWindow.setState({ on: false });
    expect(useNotices.getState().notices.map((n) => n.id)).toEqual(["window", "two", "held too"]);
  });

  it("asked for while something is only tried are not shown, nor held to show after; asked for after, they are", () => {
    const { show } = useNotices.getState();
    expect(triedNow()).toBe(false);
    const got = tried(() => {
      show({ id: "tried", title: "Tried", text: "Only tried.", stays: true });
      return tried(() => triedNow());
    });
    expect(got).toBe(true);
    expect(triedNow()).toBe(false);
    expect(useNotices.getState().notices).toEqual([]);
    expect(() => tried(() => { throw new Error("failed"); })).toThrow("failed");
    expect(triedNow()).toBe(false);
    show({ id: "made", title: "Made", text: "Made.", stays: true });
    expect(useNotices.getState().notices.map((n) => n.id)).toEqual(["made"]);
  });
});
