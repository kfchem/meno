/** Names of terpenes and alkaloids against what each is (naturalAnswers.fixtures.ts), compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { JOINED_WITHOUT_SIDE, MORE_NATURAL_ANSWERS, NATURAL_ANSWERS, NATURAL_BY_SYSTEMATIC, WITHOUT_A_METHYL } from "./naturalAnswers.fixtures";

const one = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  return r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
describe("a terpene's or an alkaloid's name is the structure it is known to be", () => {
  it.each([...NATURAL_ANSWERS, ...MORE_NATURAL_ANSWERS, ...JOINED_WITHOUT_SIDE, ...WITHOUT_A_METHYL])("%s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));
  it.each(NATURAL_BY_SYSTEMATIC)("%s is %s", (name, systematic) => {
    expect(one(name)).toMatch(/\|/);
    expect(one(name)).toBe(one(systematic));
  });
  // (the sides the parents' own hydrogens and methyls are known by, said again, change nothing)
  it.each([
    ["3beta,20alpha-yohimban", "yohimban", false], ["3alpha,15alpha,20beta-yohimban", "yohimban", true], ["5beta,10alpha-ergoline", "ergoline", true],
    ["5alpha,9alpha,10beta-abietane", "abietane", true], ["18beta-oleanane", "oleanane", true], ["18alpha-oleanane", "oleanane", false],
  ] as const)("%s beside %s: %s", (said, plain, same) => {
    expect(one(plain)).toMatch(/\|/);
    expect(one(said)).toMatch(/\|/);
    expect(one(said) === one(plain)).toBe(same);
  });
  it.each(["camphene", "humulene", "ibogamine", "16alpha-hydroxy-ent-kauran-19-oic acid", "7,9-didehydromorphinan", "4,5-epoxymorphinan", "8,13-epoxyberbine", "3alpha-bornanol"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
});
