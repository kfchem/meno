import { afterEach, describe, expect, it } from "vitest";
import { useNotices } from "./notices";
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
