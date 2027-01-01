/** Steroids with a ring opened (3S-8.1), taken off (3S-7.2), closed by one more bond (3S-2.10) or bridged (3S-10.1), against what each is, compared as structures. */
import { describe, expect, it } from "vitest";
import { identity } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { CLOSED_STEROIDS, OPENED_STEROIDS } from "./openedSteroids.fixtures";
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
describe("a ring opened, and the D vitamins", () => {
  it.each(OPENED_STEROIDS)("%s", check);
  it("says that the opened ring has no alpha and beta (3S-8.2)", () => expect(one("9,10-secocholesta-5,7,10(19)-trien-3beta-ol")).toMatch(/a ring that is open/));
  it("reads the rule's own example", () => expect(one("2,3-secohopane")).toMatch(/\|/));
});
describe("one more bond, and a ring taken off", () => {
  it.each(CLOSED_STEROIDS)("%s", check);
  it("has no oxygen joined twice to one carbon", () => expect(one("3,3-epoxy-5alpha-androstane")).not.toMatch(/\|/));
});
