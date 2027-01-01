/** Names of steroids against what each is (steroidAnswers.fixtures.ts), compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { STEROID_ANSWERS } from "./steroidAnswers.fixtures";

const one = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  return r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
const answer = (said: string) => (said.startsWith("SMILES ") ? identity(smilesInput(said.slice(7))).text : one(said));
describe("a steroid's name is the structure it is known to be", () => {
  it.each(STEROID_ANSWERS)("%s", (name, said) => {
    const known = answer(said);
    expect(known).toMatch(/\|/);
    expect(one(name)).toBe(known);
  });
  it.each(["5,6-epoxycholestan-3beta-ol", "5alpha,8alpha-epidioxycholest-6-en-3beta-ol", "3alpha,5-cyclo-5alpha-cholestane", "9,10-secocholestane"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
  it("tells one hand from the other", () => expect(one("17alpha-hydroxyandrost-4-en-3-one")).not.toBe(one("17beta-hydroxyandrost-4-en-3-one")));
});
