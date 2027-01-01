/** Steroid drugs by the long names of their labels, and a side in front of a name that a chain and a group on one place can both have, against what each is, compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { CHAIN_OR_GROUP } from "./steroidLabels.fixtures";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};
const check = (name: string, said: string) => {
  if (said === "-") return expect(readName(name)).toHaveProperty("stopped");
  const known = said.split(" | ").map((s) => identity(smilesInput(s.replace("SMILES ", ""))).text);
  expect(new Set(known).size).toBe(known.length);
  expect(read(name)).toEqual(known);
};
describe("a side in front of the name, of a place with a chain and a group", () => {
  it.each(CHAIN_OR_GROUP)("%s", check);
});
