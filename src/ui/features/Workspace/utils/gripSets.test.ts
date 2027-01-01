import { describe, expect, it } from "vitest";
import { gripSets, type GripSet } from "./gripSets";

const keys = () => {
  let k = 0;
  return () => ++k;
};
const said = (sets: readonly GripSet[]) => sets.map((g) => `${g.key}${g.on ? "+" : "-"}${g.names.join("")}${g.from != null ? `<${g.from}` : ""}`);

describe("the handles of what is selected, in sets that come and go as one", () => {
  it("one more selected: what stood stays, and only the new one comes; one fewer: only that goes, from as strong as it was", () => {
    const next = keys();
    const one = gripSets([], ["a", "b"], next);
    expect(said(one)).toEqual(["1+ab"]);
    const more = gripSets(one, ["a", "b", "c"], next);
    expect(said(more)).toEqual(["1+ab", "2+c"]);
    expect(said(gripSets(more, ["b", "c"], next))).toEqual(["1+b", "3-a<1", "2+c"]);
  });

  it("nothing changed, the sets themselves: nothing is drawn again for it", () => {
    const next = keys();
    const was = gripSets([], ["a"], next);
    expect(gripSets(was, ["a"], next)).toBe(was);
    const gone = gripSets(was, [], next);
    expect(said(gone)).toEqual(["1-a"]);
    expect(gripSets(gone, [], next)).toBe(gone);
    // (selected again on its way out: the same set turned round, from as it is drawn)
    expect(said(gripSets(gone, ["a"], next))).toEqual(["1+a"]);
  });
});
