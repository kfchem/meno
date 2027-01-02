/** Names written and read of sugars with sulfate and phosphate, of esters, amides and ions of uronic acids in a row, and of sugars on amino acids (2-Carb-22, 2-Carb-24, 2-Carb-33, 2-Carb-37.2): structures put together by hand, each name worked out by the rule before. */
import { describe, expect, it } from "vitest";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { writeClassName, writeNames } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;
const plain = (name: string) => name.replace(/\u03b1/g, "alpha").replace(/\u03b2/g, "beta").replace(/\u2192/g, "->");
const written = (smiles: string) => {
  const w = writeClassName(input(smiles));
  return "name" in w ? plain(w.name) : `none: ${w.none}`;
};
const first = (smiles: string) => {
  const w = writeNames(input(smiles));
  return "names" in w ? { name: plain(w.names[0].name), preferred: w.names[0].preferred } : w.none;
};
const reads = (name: string, smiles: string) => {
  const r = readName(name);
  expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity), name).toEqual([identity(input(smiles)).text]);
};
/** D-Glucopyranose from its C1, `x` the ring's digit: what is on C2, on O3 and O4, and C6 with what it holds. */
type On = { two?: string; o3?: string; o4?: string; six?: string };
const glc = (anomer: "a" | "b", x: number, { two = "O", o3 = "", o4 = "", six = "CO" }: On = {}) => `[C${anomer === "a" ? "@@" : "@"}H]${x}[C@H](${two})[C@@H](O${o3})[C@H](O${o4})[C@@H](${six})O${x}`;
const SULFO = "S(=O)(=O)O", SULFONATO = "S(=O)(=O)[O-]", PHOSPHONO = "P(=O)(O)O", PHOSPHONATO = "P(=O)([O-])[O-]";
const ACID = "C(=O)O", ANION = "C(=O)[O-]", ESTER = "C(=O)OC", AMIDE = "C(=O)N";
const SER = (on: string) => `N[C@@H](CO${on})C(=O)O`;

describe("sulfate and phosphate on a sugar", () => {
  it("are groups on its oxygens and its nitrogen, by the alphabet (2-Carb-24.2, 2-Carb-24.3)", () => {
    expect(written(`O${glc("a", 1, { two: `N${SULFO}`, six: `CO${SULFO}` })}`)).toBe("2-deoxy-6-O-sulfo-2-(sulfoamino)-alpha-D-glucopyranose");
    expect(written(`O${glc("b", 1, { o4: glc("a", 2, { six: `CO${PHOSPHONO}` }) })}`)).toBe("6-O-phosphono-alpha-D-glucopyranosyl-(1->4)-beta-D-glucopyranose");
  });
  it("are sulfonato and phosphonato in the ions, and the salts are named from these", () => {
    expect(written(`O${glc("b", 1, { six: `CO${PHOSPHONATO}` })}`)).toBe("6-O-phosphonato-beta-D-glucopyranose");
    expect(written(`O${glc("a", 1, { two: `N${SULFONATO}`, six: `CO${SULFONATO}` })}`)).toBe("2-deoxy-6-O-sulfonato-2-(sulfonatoamino)-alpha-D-glucopyranose");
    expect(written(`O${glc("b", 1, { two: `O${SULFONATO}` })}.[Na+]`)).toBe("sodium 2-O-sulfonato-beta-D-glucopyranose");
  });
  it("with one acid of two as its anion the name says which", () => {
    expect(written(`O${glc("b", 1, { two: `O${SULFONATO}`, six: ACID })}`)).toBe("2-O-sulfonato-beta-D-glucopyranuronic acid");
    expect(written(`O${glc("b", 1, { two: `O${SULFONATO}`, six: ANION })}`)).toBe("2-O-sulfonato-beta-D-glucopyranuronate");
  });
  it("in a compound that is no sugar the anion is no prefix on a parent with its acid whole (P-41: anions before acids)", () => {
    expect(JSON.stringify(first("OC(=O)c1cccc(OS(=O)(=O)[O-])c1"))).not.toContain("sulfonatooxy");
  });
});

describe("uronic acids in a row", () => {
  const row = (six: string, middle?: string) => `O${glc("b", 1, { o4: glc("b", 2, { six: middle ?? six, ...(middle ? { o4: glc("b", 3, { six }) } : {}) }) })}`;
  it("esters, amides and anions are written in brackets and read (2-Carb-22.2, 2-Carb-37.2)", () => {
    for (const [six, group] of [[ESTER, "methyl beta-D-glucopyranosyluronate"], [AMIDE, "beta-D-glucopyranosyluronamide"], [ANION, "beta-D-glucopyranosyluronate"]]) {
      const name = `(${group})-(1->4)-beta-D-glucopyranose`;
      expect(written(row(six))).toBe(name);
      reads(name, row(six));
    }
  });
  it("one after the other are read, each with its own ester", () => {
    reads("(beta-D-glucopyranosyluronic acid)-(1->4)-(beta-D-glucopyranosyluronic acid)-(1->4)-beta-D-glucopyranose", row(ACID, ACID));
    reads("(methyl beta-D-glucopyranosyluronate)-(1->4)-(ethyl beta-D-glucopyranosyluronate)-(1->4)-beta-D-glucopyranose", row(ESTER, `${ESTER}C`));
    expect(written(row(ESTER, ACID))).toBe("(methyl beta-D-glucopyranosyluronate)-(1->4)-(beta-D-glucopyranosyluronic acid)-(1->4)-beta-D-glucopyranose");
  });
  it("a word that is no group, or an ester's before an acid, is refused", () => {
    for (const name of ["(nonsense beta-D-glucopyranosyluronate)-(1->4)-D-glucopyranose", "(methyl beta-D-glucopyranosyluronic acid)-(1->4)-D-glucopyranose"]) expect("stopped" in readName(name), name).toBe(true);
  });
  it("the ion of N-acetylneuraminic acid in a row has the rule's name (2-Carb-37.2)", () => {
    expect(written(`CO${glc("b", 1, { six: "CO[C@]2(C(=O)[O-])C[C@H](O)[C@@H](NC(C)=O)[C@@H](O2)[C@H](O)[C@H](O)CO" })}`)).toBe("methyl (5-acetamido-3,5-dideoxy-D-glycero-alpha-D-galacto-non-2-ulopyranosylonate)-(2->6)-beta-D-glucopyranoside");
  });
});

describe("glycosides of uronic acids", () => {
  it("the acid is the parent of a glycoside with a ketone or a larger group, not of one with another acid (2-Carb-22.1, P-41)", () => {
    expect(written(`CC(=O)c1ccc(cc1)O${glc("b", 2, { six: ACID })}`)).toBe("4-acetylphenyl beta-D-glucopyranosiduronic acid");
    expect(written(`OC(=O)c1ccc(cc1)O${glc("b", 2, { six: ACID })}`)).not.toContain("osiduronic");
  });
  it("the anion has the glycoside in brackets, with a row in it too (2-Carb-22.2, P-16.5.4)", () => {
    expect(written(`CO${glc("b", 1, { six: ANION })}`)).toBe("(methyl beta-D-glucopyranosid)uronate");
    const two = `CO${glc("b", 1, { six: ANION, o4: glc("b", 2, { six: ANION }) })}`;
    expect(written(two)).toBe("[methyl (beta-D-glucopyranosyluronate)-(1->4)-beta-D-glucopyranosid]uronate");
  });
});

describe("a sugar on an amino acid", () => {
  it("is a group on the oxygen or the nitrogen of its side chain (2-Carb-33)", () => {
    expect(first(SER(glc("b", 1)))).toEqual({ name: "O-(beta-D-glucopyranosyl)-L-serine", preferred: false });
    expect(written(SER(glc("b", 1, { six: `CO${SULFO}` })))).toBe("O-(6-O-sulfo-beta-D-glucopyranosyl)-L-serine");
    expect(written(`N[C@@H](CC(=O)N${glc("b", 1, { two: "NC(C)=O" })})C(=O)O`)).toBe("N4-(2-acetamido-2-deoxy-beta-D-glucopyranosyl)-L-asparagine");
  });
  it("a row of sugars is one group, and in a peptide it is on its residue", () => {
    expect(written(SER(glc("b", 1, { o4: glc("a", 2) })))).toBe("O-[alpha-D-glucopyranosyl-(1->4)-beta-D-glucopyranosyl]-L-serine");
    expect(written(`NCC(=O)${SER(glc("b", 1))}`)).toBe("glycyl-O-(beta-D-glucopyranosyl)-L-serine");
  });
});
