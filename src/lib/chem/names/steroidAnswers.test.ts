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
  // (worked by hand: of the two ends of the peroxide's small cage the one hand leaves the other only one)
  it("reads both ends of a bridge in a small cage", () => {
    const by = "C[C@H](CCCC(C)C)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@@]62C=C[C@]4(OO6)[C@@]3(CC[C@@H](C4)O)C)C";
    expect(one("5alpha,8alpha-epidioxycholest-6-en-3beta-ol")).toBe(identity(smilesInput(by)).text);
  });
  // (the final e of the ring's kept name dropped before a vowel)
  it.each([
    ["(3S,8S,9S,10R,13R,14S,17R)-10,13-dimethyl-17-[(2R)-6-methylheptan-2-yl]-2,3,4,7,8,9,10,11,12,13,14,15,16,17-tetradecahydro-1H-cyclopenta[a]phenanthren-3-ol", "cholest-5-en-3beta-ol"],
    ["(8R,9S,10R,13S,14S,17S)-17-hydroxy-10,13-dimethyl-1,2,6,7,8,9,10,11,12,13,14,15,16,17-tetradecahydrocyclopenta[a]phenanthren-3-one", "17beta-hydroxyandrost-4-en-3-one"],
  ])("reads the systematic name %s as %s", (systematic, name) => expect(one(systematic)).toBe(one(name)));
  it.each(["5,6-epoxycholestan-3beta-ol", "3alpha,5-cyclo-5alpha-cholestane", "9,10-secocholestane"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
  it("tells one hand from the other", () => expect(one("17alpha-hydroxyandrost-4-en-3-one")).not.toBe(one("17beta-hydroxyandrost-4-en-3-one")));
});
