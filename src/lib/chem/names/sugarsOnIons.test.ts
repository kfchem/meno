import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const own = (smiles: string) => identity(smilesInput(smiles) as never).text;
const first = (name: string) => {
  const read = readName(name);
  return "stopped" in read ? read.stopped.said : read.readings[0].identity;
};

/** beta-D-Xylopyranosyl and beta-D-ribofuranosyl from the atom they are joined to, worked by hand (P-102.3.4). */
const XYL = (on: string) => `${on}[C@@H]9OC[C@@H](O)[C@H](O)[C@H]9O`;
const RIB = (on: string) => `${on}[C@@H]9O[C@H](CO)[C@@H](O)[C@H]9O`;

describe("a sugar's group on a cation of another compound (P-102.6.1 with P-73.1)", () => {
  it.each([
    ["4-methyl-1-(beta-D-xylopyranosyl)pyridin-1-ium", `Cc1cc[n+](${XYL("")})cc1`],
    ["1-beta-D-ribofuranosyl-3-methylpyridinium", `Cc1c[n+](${RIB("")})ccc1`],
    ["1-beta-D-ribofuranosyl-3-methylpyridinium chloride", `Cc1c[n+](${RIB("")})ccc1.[Cl-]`],
    ["4-(beta-D-xylopyranosyloxy)anilinium", `[NH3+]c1ccc(${XYL("O")})cc1`],
    ["2-(beta-D-xylopyranosyloxy)ethan-1-aminium", `[NH3+]CC${XYL("O")}`],
  ])("%s", (name, smiles) => {
    expect(first(name)).toBe(own(smiles));
  });
  it.each([
    ["1-(beta-D-erythro-pentofuranosyl-3-ulose)-1H-pyrrole", "1-(3-dehydro-beta-D-xylofuranosyl)-1H-pyrrole"],
    ["beta-D-xylopyranosyl(1->4)beta-D-xylopyranosyl-(1->4)-D-xylopyranose", "beta-D-xylopyranosyl-(1->4)-beta-D-xylopyranosyl-(1->4)-D-xylopyranose"],
  ])("%s is %s", (name, rule) => {
    expect("stopped" in readName(rule)).toBe(false);
    expect(first(name)).toBe(first(rule));
  });
  it("is not read where the rest is no name of an ion", () => {
    expect("stopped" in readName("7-(beta-D-xylopyranosyl)pyridin-1-ium")).toBe(true);
  });
});
