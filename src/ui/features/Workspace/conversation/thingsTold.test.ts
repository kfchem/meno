import { describe, expect, it } from "vitest";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { thingsTold } from "./thingsTold";

/** Methanol in the frame (atoms 1 and 2, bond 3), water's O far outside it (atom 9), an arrow in it. */
const page = (): WorkspaceDocument => ({
  ...createWorkspaceDocument().getState(),
  model: {
    atoms: [
      { id: 1, el: "C", x: 0, y: 0, r: 0.3 },
      { id: 2, el: "O", x: 1.5, y: 0, r: 0.3 },
      { id: 9, el: "O", x: 400, y: 0, r: 0.3 },
    ],
    bonds: [{ id: 3, a: 1, b: 2, order: 1 }],
  },
  arrows: [{ id: 4, x: 5, y: 5, angle: 0, length: 5 }],
});
const FRAME = { frame: { x0: -5, y0: -5, x1: 60, y1: 40 } };

describe("the things an answer tells of", () => {
  it.each([
    ["a structure and an arrow, by their names, each once", { id: "arrow:4", left: [{ id: "structure:1" }, { id: "arrow:4" }] }, ["arrow:4", "structure:1"]],
    ["the structure of an atom or a bond named, as a value or as a key", { labels: { "atom:2": "OH" }, order: { id: "bond:3" } }, ["structure:1"]],
    ["one named in a refusal's words", "The O (atom:2/h) already has two bonds", ["structure:1"]],
    ["none outside the frame, nor one that is not there", { deleted: ["atom:7", "arrow:8"], near: "atom:9 of structure:9" }, []],
    ["none in a SMILES with its atoms numbered", { mappedSmiles: "[c:1]1[cH:2][n:3]1" }, []],
    ["none in an answer with no name", { wired: true }, []],
  ] as const)("%s", (_n, answer, told) => {
    expect(thingsTold(page(), FRAME, answer)).toEqual(told);
  });

  it("of the whole page, each on it", () => {
    expect(thingsTold(page(), { page: true }, "atom:9 is not bonded to atom:1")).toEqual(["structure:9", "structure:1"]);
  });
});
