/** Steroids with an atom that is not carbon in a ring, with a lactone on 17, and steroid drugs by their long names, against what each is, compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { IN_THE_RING, LACTONES_ON_17, LONG_NAMES } from "./steroidRings.fixtures";
import { readName } from "./read";

const one = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  return r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
const answer = (said: string) => (said.startsWith("SMILES ") ? identity(smilesInput(said.slice(7))).text : one(said));
const check = (name: string, said: string) => {
  if (said === "-") return expect(one(name)).not.toMatch(/\|/);
  const known = answer(said);
  expect(known).toMatch(/\|/);
  expect(one(name)).toBe(known);
};
describe("an atom that is not carbon in a ring", () => {
  it.each(IN_THE_RING)("%s", check);
});
describe("a lactone on 17", () => {
  it.each(LACTONES_ON_17)("%s", check);
});
describe("steroid drugs by their long names", () => {
  it.each(LONG_NAMES)("%s", check);
});
