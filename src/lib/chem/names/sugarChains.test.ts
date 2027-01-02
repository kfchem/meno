/** Nine-carbon acids, acids' groups and long chains of sugars (P-102, 2-Carb-14.2, 2-Carb-38.4): names made by the rules, against names with R and S or hand-worked lines. */
import { expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const first = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) throw new Error(`${name}: ${r.stopped.said}`);
  return r.readings[0].identity;
};
const count = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? 0 : r.readings.length;
};
const SIA = (anomer: string, end: string) => `5-acetamido-3,5-dideoxy-D-glycero-${anomer}-D-galacto-non-2-ulopyranos${end}`;

// (worked out by hand: O on C2 right and the acid left, ring oxygen up, CH2 down and lowest is R; C4 S, C5 R, C6 R, C7 R, C8 R)
it.each([
  ["alpha", "(2R,4S,5R,6R)"],
  ["beta", "(2S,4S,5R,6R)"],
])("the %s form of the nine-carbon acid has the hands %s", (anomer, hands) => {
  const own = first(`${hands}-5-acetamido-2,4-dihydroxy-6-[(1R,2R)-1,2,3-trihydroxypropyl]oxane-2-carboxylic acid`);
  expect(first(SIA(anomer, "onic acid"))).toBe(own);
  expect(first(`N-acetyl-${anomer}-neuraminic acid`)).toBe(own);
});

it("a chain begins with an acid's group, by either of its names, in brackets or not", () => {
  const own = first(`${SIA("alpha", "ylonic acid")}-(2->3)-beta-D-galactopyranose`);
  expect(first(`(${SIA("alpha", "ylonic acid")})-(2->3)-beta-D-galactopyranose`)).toBe(own);
  expect(first(`${SIA("alpha", "onosyl")}-(2->3)-beta-D-galactopyranose`)).toBe(own);
  expect(first("N-acetyl-alpha-neuraminyl-(2->3)-beta-D-galactopyranose")).toBe(own);
  expect(first("N-acetyl-beta-neuraminyl-(2->3)-beta-D-galactopyranose")).not.toBe(own);
  // (glucuronic acid, beta: all but H equatorial; methyl beta-D-glucopyranoside holds it at O4)
  const line = "CO[C@@H]1O[C@H](CO)[C@@H](O[C@@H]2O[C@H](C(=O)O)[C@@H](O)[C@H](O)[C@H]2O)[C@H](O)[C@H]1O";
  for (const end of ["uronosyl", "osyluronic acid"]) expect(first(`methyl beta-D-glucopyran${end}-(1->4)-beta-D-glucopyranoside`)).toBe(identity(smilesInput(line)).text);
});

it("a chain of many sugars with branches is read, and not in every mixture of rings", () => {
  const unit = (end: string) => `beta-D-gluco${end}`;
  const chain = (link: string) => `${Array.from({ length: 11 }, () => `${link}-(1->4)-`).join("")}`;
  const name = `${chain(unit("pyranosyl"))}[alpha-D-mannopyranosyl-(1->3)]-beta-D-glucopyranose`;
  expect(count(name)).toBe(1);
  const plain = (ring: string) => `alpha-D-manno${ring}syl-(1->3)-[alpha-D-manno${ring}syl-(1->6)]-beta-D-manno${ring}syl-(1->4)-beta-D-gluco${ring}syl-(1->4)-beta-D-glucopyranose`;
  expect(count(plain(""))).toBe(1);
  expect(first(plain(""))).toBe(first(plain("pyrano")));
});

it("a group on a sugar's group does not close a ring of what the sugar stands on", () => {
  const line = "OC(=O)c1ccc(cc1)O[C@@H]2O[C@H](COCc3ccccc3)[C@@H](O)[C@H](O)[C@H]2O";
  expect(first("4-(6-O-benzyl-beta-D-glucopyranosyloxy)benzoic acid")).toBe(identity(smilesInput(line)).text);
});

it("a double bond beside the ketone of an anhydro sugar is where the name has it", () => {
  // C1=C2(OH)-C3(=O)-C4H2-C5(R side: D)-C6, O between C1 and C5
  expect(first("1,5-anhydro-4-deoxy-D-glycero-hex-1-en-3-ulose")).toBe(first("(2S)-5-hydroxy-2-(hydroxymethyl)-2,3-dihydro-4H-pyran-4-one"));
});

// (the D-glucose and D-fructose of P-102 with an acid's group on the oxygen at the place said)
it.each([
  ["D-glucopyranose 6-(dihydrogen phosphate)", "OC1O[C@H](COP(=O)(O)O)[C@@H](O)[C@H](O)[C@H]1O"],
  ["D-glucopyranose 6-phosphate", "OC1O[C@H](COP(=O)(O)O)[C@@H](O)[C@H](O)[C@H]1O"],
  ["beta-D-glucopyranose 1-(trihydrogen diphosphate)", "O=P(O)(O)OP(=O)(O)O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"],
  ["beta-D-glucopyranosyl dihydrogen phosphate", "O=P(O)(O)O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](O)[C@H]1O"],
  ["beta-D-glucopyranose 3-(hydrogen sulfate)", "O[C@@H]1O[C@H](CO)[C@@H](O)[C@H](OS(=O)(=O)O)[C@H]1O"],
  ["beta-D-fructofuranose 1,6-bis(dihydrogen phosphate)", "O=P(O)(O)OC[C@@]1(O)O[C@H](COP(=O)(O)O)[C@@H](O)[C@@H]1O"],
  ["D-glucitol 6-phosphate", "OC[C@H](O)[C@@H](O)[C@H](O)[C@H](O)COP(=O)(O)O"],
])("%s", (name, line) => expect(first(name)).toBe(identity(smilesInput(line)).text));

it("an ester's place is asked for", () => {
  expect("stopped" in readName("beta-D-glucopyranose phosphate")).toBe(true);
});

it("an ester after a chain's name is on the sugar named last", () => {
  const line = "O[C@@H]1O[C@H](COP(=O)(O)O)[C@@H](O[C@@H]2O[C@H](CO)[C@@H](O)[C@H](O)[C@H]2O)[C@H](O)[C@H]1O";
  expect(first("beta-D-glucopyranosyl-(1->4)-beta-D-glucopyranose 6-phosphate")).toBe(identity(smilesInput(line)).text);
});

// (a glycoside's ester said after the name, and the anion of a glycoside's acid alone: by hand from methyl beta-D-glucopyranoside)
it.each([
  ["methyl beta-D-glucopyranoside 6-phosphate", "CO[C@@H]1O[C@H](COP(=O)(O)O)[C@@H](O)[C@H](O)[C@H]1O"],
  ["methyl beta-D-glucopyranoside 6-acetate", "CO[C@@H]1O[C@H](COC(C)=O)[C@@H](O)[C@H](O)[C@H]1O"],
  ["methyl beta-D-glucopyranoside 2,6-bis(hydrogen sulfate)", "CO[C@@H]1O[C@H](COS(=O)(=O)O)[C@@H](O)[C@H](O)[C@H]1OS(=O)(=O)O"],
  ["ethyl beta-D-glucopyranosiduronate", "CCO[C@@H]1O[C@H](C(=O)[O-])[C@@H](O)[C@H](O)[C@H]1O"],
])("a glycoside: %s", (name, line) => expect(first(name)).toBe(identity(smilesInput(line)).text));
