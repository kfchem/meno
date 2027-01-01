/** Which letters of a name are set in italics, and where a line of one may begin, against answers written by hand: `*` stands at each end of letters in italics, `|` where a line may begin. */
import { describe, expect, it } from "vitest";
import { wordsSet } from "../captions";
import { nameItalics, nameLineStarts } from "./italics";

const KNOWN = [
  "selenopheno[2,3-*b*]selenophene",
  "*N*,*N*-diethylethanamine",
  "*O*-ethyl hexaneselenoate",
  "1*H*-azepine",
  "quinolin-2(1*H*)-one",
  "(2*R*)-2-aminopropanoic acid",
  "(2*R*,3*S*)-2,3-dihydroxybutanedioic acid",
  "(2*E*)-but-2-ene",
  "(*Z*)-1,2-dichloroethene",
  "(2*E*,4*Z*)-hexa-2,4-diene",
  "(3a*R*,7a*S*)-octahydro-1*H*-indene",
  "(1*r*,4*r*)-4-methylcyclohexan-1-ol",
  "*tert*-butyl acetate",
  "1-*tert*-butyl-4-methylbenzene",
  "*sec*-butanol",
  "*cis*-1,2-dimethylcyclohexane",
  "*trans*-1,2-dimethylcyclohexane",
  "*rac*-(2*R*)-butan-2-ol",
  "*rel*-(1*R*,2*R*)-2-chlorocyclohexan-1-ol",
  "*N*'-phenylacetohydrazide",
  "4-(*N*-methylacetamido)benzoic acid",
  "benzo[*de*]isoquinoline",
  "benzo[1,2-*b*:4,5-*b*']dithiophene",
  "9*H*-fluorene",
  "octahydronaphtho[4a,8a-*b*]oxirene",
  "bicyclo[2.2.1]heptane",
  "sodium acetate",
  "3-[(2*S*)-butan-2-yl]pyridine",
];
const shown = (name: string) => {
  const marks = nameItalics(name);
  return [...name].map((ch, i) => `${marks.some((m) => m.from === i) ? "*" : ""}${ch}${marks.some((m) => m.to === i + 1) ? "*" : ""}`).join("");
};

describe("the italics of a name (P-16.6)", () => {
  it.each(KNOWN)("%s", (known) => expect(shown(known.split("*").join(""))).toBe(known));
});

describe("where a line of a name may begin", () => {
  const cut = (name: string) => [...name].map((ch, i) => (nameLineStarts(name).includes(i) ? `|${ch}` : ch)).join("");
  it.each([
    ["2-methylpentane", "2-|methylpentane"],
    ["2,3-dimethylbutane", "2,|3-|dimethylbutane"],
    ["3-(chloromethyl)(ethyl)amine", "3-|(chloromethyl)|(ethyl)amine"],
    ["bis(trifluoromethyl)benzene", "bis(trifluoromethyl)benzene"],
    ["quinolin-2(1H)-one", "quinolin-|2(1H)-|one"],
  ])("%s", (name, known) => expect(cut(name)).toBe(known));

  it("is where its lines end, whole words running over where there is none", () => {
    const lines = (text: string, width: number, name?: { of: string }) => wordsSet({ text, x: 0, y: 0, width, name }, { fontPx: 1 }).items.map((t) => (t.runs ?? []).map((r) => r.text).join(""));
    expect(lines("bis(trifluoromethyl)benzene", 6, { of: "k" })).toEqual(["bis(trifluoromethyl)benzene"]);
    expect(lines("bis(trifluoromethyl)benzene", 6).length).toBeGreaterThan(1);
    expect(lines("2-chloro-3-methylpentane", 6, { of: "k" })).toEqual(["2-chloro-3-", "methylpentane"]);
  });
});
