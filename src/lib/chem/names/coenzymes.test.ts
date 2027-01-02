/** Coenzymes and the thioesters of coenzyme A, and what a nucleotide's short words mean without a place (P-105, P-106). */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const one = (name: string): string => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
const is = (smiles: string) => identity(smilesInput(smiles)).text;

const ADENINE = "n7cnc8c(N)ncnc78";
/** Adenosine from its 5'-carbon, by what is on the oxygen of 2' and 3'. */
const adenosyl = (two = "O", three = "O", base = ADENINE) => `C[C@H]9O[C@@H](${base})[C@H](${two})[C@@H]9${three}`;
const PP = "OP(=O)(O)OP(=O)(O)O";
/** Pantetheine from its 4-oxygen: (R) at the carbon with OH, as D-pantothenic acid has it. */
const pantetheine = (sulfur: string) => `CC(C)(C)[C@@H](O)C(=O)NCCC(=O)NCC${sulfur}`;
const coa = (sulfur: string, three = "OP(=O)(O)O", acid = "O") => `O(${adenosyl("O", three)})P(=O)(${acid})OP(=O)(${acid})O${pantetheine(sulfur)}`;
const nicotinamide = (ring: string) => `C[C@H]6O[C@@H](${ring})[C@H](O)[C@@H]6O`;
const OXIDIZED = "[n+]5cccc(C(N)=O)c5";
const REDUCED = "N5C=CCC(C(N)=O)=C5";
const dinucleotide = (ring: string, two = "O") => `${PP}${nicotinamide(ring)}`.replace(/^O/, `O(${adenosyl(two)})`);
const FLAVIN = "C[C@@H](O)[C@@H](O)[C@@H](O)CN1c2cc(C)c(C)cc2N=C3C1=NC(=O)NC3=O";

describe("coenzymes", () => {
  it.each([
    ["coenzyme A", coa("S")], ["CoA", coa("S")], ["3'-dephospho-CoA", coa("S", "O")],
    ["pantetheine", `O${pantetheine("S")}`], ["pantetheine 4'-phosphate", `OP(=O)(O)O${pantetheine("S")}`],
    ["(R)-pantothenic acid", "OCC(C)(C)[C@@H](O)C(=O)NCCC(=O)O"],
    ["NAD+", dinucleotide(OXIDIZED)], ["NADH", dinucleotide(REDUCED)], ["NADP+", dinucleotide(OXIDIZED, "OP(=O)(O)O")], ["NADPH", dinucleotide(REDUCED, "OP(=O)(O)O")],
    ["FAD", `${PP}${FLAVIN}`.replace(/^O/, `O(${adenosyl()})`)], ["FMN", `OP(=O)(O)O${FLAVIN}`],
    ["S-adenosyl-L-methionine", `C[S+](CC[C@H](N)C(=O)O)${adenosyl()}`], ["S-adenosyl-L-homocysteine", `S(CC[C@H](N)C(=O)O)${adenosyl()}`],
  ])("%s", (name, smiles) => expect(one(name)).toBe(is(smiles)));
});

describe("an acyl group before coenzyme A is on its sulfur", () => {
  it.each([
    ["acetyl-CoA", "C(C)=O"], ["S-acetylcoenzyme A", "C(C)=O"], ["acetyl coenzyme A", "C(C)=O"],
    ["(3R)-3-hydroxyheptanoyl-CoA", "C(=O)C[C@H](O)CCCC"], ["3-ketoheptanoyl-CoA", "C(=O)CC(=O)CCCC"], ["trans-hept-2-enoyl-coenzyme A", "C(=O)/C=C/CCCC"],
    ["oleoyl-CoA", "C(=O)CCCCCCC/C=C\\CCCCCCCC"], ["succinyl-CoA", "C(=O)CCC(=O)O"], ["2-methylmalonyl-CoA", "C(=O)C(C)C(=O)O"],
    ["S-(carboxymethyl)coenzyme A", "CC(=O)O"],
    ["7-[(alpha-L-rhamnopyranosyl)oxy]heptanoyl-CoA", "C(=O)CCCCCCO[C@@H]1O[C@@H](C)[C@H](O)[C@@H](O)[C@H]1O"],
  ])("%s", (name, group) => expect(one(name)).toBe(is(coa(`S${group}`))));
  it("each acid's hydrogen is gone where the charge says so", () => {
    expect(one("propanoyl-CoA(4-)")).toBe(is(coa("SC(=O)CC", "OP(=O)([O-])[O-]", "[O-]")));
    expect(one("succinyl-CoA(5-)")).toBe(is(coa("SC(=O)CCC(=O)[O-]", "OP(=O)([O-])[O-]", "[O-]")));
  });
  it.each(["ethyl-CoA", "qwertyl-CoA"])("is not read: %s", (name) => expect(readName(name)).toHaveProperty("stopped"));
});

describe("a nucleoside's words without a place, as in general use", () => {
  it.each([
    ["deoxyadenosine", "2'-deoxyadenosine"], ["5-fluorodeoxyuridine", "2'-deoxy-5-fluorouridine"], ["deoxythymidine", "thymidine"], ["dideoxycytidine", "2',3'-dideoxycytidine"],
    ["adenosine triphosphate", "adenosine 5'-triphosphate"], ["uridine diphosphate", "uridine 5'-diphosphate"], ["deoxyguanosine triphosphate", "2'-deoxyguanosine 5'-triphosphate"],
    ["adenosine phosphate", "5'-adenylic acid"], ["adenosine monophosphate", "5'-adenylic acid"], ["adenosine triphosphate(4-)", "adenosine 5'-triphosphate(4-)"],
  ])("%s is %s", (name, placed) => {
    expect(readName(placed)).toHaveProperty("readings");
    expect(one(name)).toBe(one(placed));
  });
  it("7-methylguanosine is the cation, the hydrogen on 1 still there", () => {
    expect(one("7-methylguanosine")).toBe(is(`O${adenosyl("O", "O", "n7c[n+](C)c8C(=O)NC(N)=Nc78")}`));
    expect(one("N(7)-methylguanosine")).toBe(one("7-methylguanosine"));
  });
  it("7-methyl-7,8-dihydroguanosine has a hydrogen there to give, and is no cation", () => expect(one("7-methyl-7,8-dihydroguanosine")).toBe(is(`O${adenosyl("O", "O", "N7CN(C)C8=C7N=C(N)NC8=O")}`)));
  it.each(["5'-deoxyadenosine phosphate", "trideoxyadenosine"])("is not read: %s", (name) => expect(readName(name)).toHaveProperty("stopped"));
});
