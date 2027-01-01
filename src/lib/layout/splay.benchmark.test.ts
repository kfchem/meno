import { expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldOut from "../../../scripts/layout/heldout.json";
import { SPLAYED, splaysAsKnown } from "./testdata/splay";

splaysAsKnown("the layout benchmark", benchmark.molecules, 7_300); // (alpha-amanitin)

it("lists atoms opened only of molecules on the benchmark and held-out lists", () => {
  const names = new Set([...benchmark.molecules, ...heldOut.molecules].map((m) => m.name));
  expect(Object.keys(SPLAYED).filter((name) => !names.has(name))).toEqual([]);
});
