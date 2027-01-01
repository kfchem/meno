/** The vitamins D as they are generally named, ketals and bridges of steroids by their words, and steroid drugs by their long names, against what each is, compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { STEROID_KETALS, VITAMINS_D } from "./steroidDrugs.fixtures";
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
describe("the vitamins D, ring A with the sides it had in the steroid", () => {
  it.each(VITAMINS_D)("%s", check);
});
describe("ketals said by words, and one carbon between two places", () => {
  it.each(STEROID_KETALS)("%s", check);
});
