/** Kept names of steroids against what each is (steroidNames.fixtures.ts), compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { KEPT_STEROIDS, PUBLISHED_RINGS } from "./steroidNames.fixtures";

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
describe("a printed name that leaves out the ring's full carbons", () => {
  it.each(PUBLISHED_RINGS)("%s", check);
});
describe("a steroid's kept name is the structure it is known to be", () => {
  it.each(KEPT_STEROIDS)("%s", check);
  it("says that an ester's place is left open", () => expect(one("estradiol acetate")).toMatch(/does not say one compound/));
});
