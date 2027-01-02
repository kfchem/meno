import { expect, it } from "vitest";
import { readName } from "./read";

const said = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : "read";
};

// (P-92.1.2.2.1: the axis of two naphthalenes that cannot turn past each other has a hand, which a name's R or S without a place says)
it.each(["(R)-1,1'-binaphthalene-2,2'-diol", "(S)-[1,1'-binaphthalene]-2,2'-diol"])("says of %s that the hand of an axis is not held", (name) => {
  expect(said(name)).toContain("the hand of the axis between two rings");
});
it("reads the same name without it", () => expect(said("1,1'-binaphthalene-2,2'-diol")).toBe("read"));
it.each(["(R)-naphthalen-2-ol", "(R)-1,1'-biphenyl", "(R)-9H-fluorene"])("does not speak of an axis for %s", (name) => expect(said(name)).toContain("nothing it can say"));
