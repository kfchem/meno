import { describe, expect, it } from "vitest";
import { measured } from "../../../testing/timeouts";
import { fromSmiles } from "../../layout/testdata/fromSmiles";
import { identity, type IdentityInput } from "../identity";
import { readName } from "./read";
import { structureOf } from "./salts";
import type { Row } from "./table";
import { WRITTEN } from "./table/simple";
import { writeName, writeNames } from "./write";

const input = (smiles: string) => fromSmiles(smiles) as unknown as IdentityInput;

/** Worked by hand from the rule named. None is said to be the preferred name: the rules leave that open for a compound without carbon (P-12.2, P-21.1.1.2). */
const SAID: [name: string, smiles: string][] = [
  ["water", "O"], ["ammonia", "N"], ["hydrogen sulfide", "S"], ["hydrogen chloride", "Cl"], // P-21.1.1.2
  ["hydrazine", "NN"], ["hydroxylamine", "NO"], ["phosphane", "P"], ["hydrogen peroxide", "OO"],
  ["sulfuric acid", "OS(=O)(=O)O"], ["nitric acid", "O[N+](=O)[O-]"], ["phosphoric acid", "OP(=O)(O)O"], ["phosphorous acid", "OP(O)O"], ["phosphonic acid", "O[PH](=O)O"], ["boric acid", "OB(O)O"], ["hypochlorous acid", "OCl"], // P-67.1.1.1
  ["sulfamic acid", "NS(=O)(=O)O"], ["sulfurochloridic acid", "OS(=O)(=O)Cl"], // P-67.1.2.4.1.1
  ["phosphoryl trichloride", "ClP(Cl)(Cl)=O"], ["sulfuryl dichloride", "ClS(Cl)(=O)=O"], ["phosphorothioic trichloride", "ClP(Cl)(Cl)=S"], // P-67.1.2.5.1
  ["thionyl dichloride", "ClS(Cl)=O"], // IR-8.6
  ["trifluoroborane", "FB(F)F"], ["tetrachlorosilane", "Cl[Si](Cl)(Cl)Cl"], // P-67.1.2.5.2
  ["phosphorus trichloride", "ClP(Cl)Cl"], ["titanium tetrachloride", "Cl[Ti](Cl)(Cl)Cl"], ["sulfur dioxide", "O=S=O"], ["dinitrogen tetraoxide", "[O-][N+](=O)[N+](=O)[O-]"], ["osmium tetraoxide", "O=[Os](=O)(=O)=O"], // IR-5.2
  ["dihydrogen", "[H][H]"], ["dichlorine", "ClCl"], // IR-3.4.3
  // (salts: the cations, then the anion, P-77.1, its hydrogen said, P-67.1.3.1)
  ["sodium nitrite", "[Na+].[O-]N=O"], ["trisodium phosphate", "[Na+].[Na+].[Na+].[O-]P(=O)([O-])[O-]"], ["disodium hydrogen phosphate", "[Na+].[Na+].OP(=O)([O-])[O-]"], ["sodium hydrogen sulfite", "[Na+].OS(=O)[O-]"],
  ["sodium azide", "[Na+].[N-]=[N+]=[N-]"], ["sodium cyanide", "[Na+].[C-]#N"], ["potassium thiocyanate", "[K+].[S-]C#N"], ["calcium bis(thiocyanate)", "[Ca+2].[S-]C#N.[S-]C#N"], ["potassium permanganate", "[K+].[O-][Mn](=O)(=O)=O"],
  ["sodium hydride", "[Na+].[H-]"], ["sodium boranuide", "[Na+].[BH4-]"], ["lithium alumanuide", "[Li+].[AlH4-]"], // P-72.3
  ["sodium azanide", "[Na+].[NH2-]"], ["sodium sulfanide", "[Na+].[SH-]"], ["disodium sulfide", "[Na+].[Na+].[S-2]"], // P-72.2.2.1
  // (beside another compound, P-14.8, P-68.1.6.2, and as its hydrohalide, P-77.1.3)
  ["ethoxyethane\u2014trifluoroborane (1/1)", "CCOCC.FB(F)F"], ["oxolane\u2014borane (1/1)", "C1CCOC1.B"], ["hydrazine monohydrate", "NN.O"], ["hydroxylamine hydrochloride", "NO.Cl"],
  ["ammonia\u2014hydrogen chloride (1/1)", "N.Cl"],
];
/** The rules give these as the preferred names: P-13.3.5, P-65.2.1, P-65.2.2, P-65.5.3.1, P-66.1.6.2. */
const PREFERRED: [name: string, smiles: string][] = [["carbon monoxide", "[C-]#[O+]"], ["carbonic acid", "OC(=O)O"], ["cyanic acid", "OC#N"], ["thiocyanic acid", "SC#N"], ["carbonyl dichloride", "ClC(Cl)=O"], ["cyanamide", "NC#N"]];

describe("names of small compounds as they are written", () => {
  it.each(SAID)("%s, not said to be preferred", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: false }));
  it.each(PREFERRED)("%s", (name, smiles) => expect(writeName(input(smiles))).toEqual({ name, preferred: true }));
  it.each([...SAID, ...PREFERRED])("%s is read back", (name, smiles) => {
    const r = readName(name);
    expect("stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity)).toEqual([identity(input(smiles)).text]);
  });
  it("every name of the table is written of its compound", () => {
    const not = WRITTEN.filter((w) => { const r = writeNames(structureOf({ structure: w.structure } as Row)); return !("names" in r) || !r.names.some((n) => n.name === w.name); });
    expect(not).toEqual([]);
  }, measured(1000));
  it("carbon dioxide comes before the name by rule", () => expect(writeNames(input("O=C=O"))).toEqual({ names: [{ name: "carbon dioxide", preferred: false, kind: "class" }, { name: "dioxomethane", preferred: false, kind: "systematic" }] }));
  it("the preferred name comes before one in use (P-66.5.1.2.1, P-65.5.3.3)", () => {
    expect(writeNames(input("C#N"))).toEqual({ names: [{ name: "formonitrile", preferred: true, kind: "systematic" }, { name: "hydrogen cyanide", preferred: false, kind: "class" }] });
    expect(writeNames(input("BrC#N"))).toEqual({ names: [{ name: "carbononitridic bromide", preferred: true, kind: "systematic" }, { name: "cyanogen bromide", preferred: false, kind: "class" }] });
  });
  it("heavy water is not water", () => {
    const heavy = { atoms: [{ el: "O", hs: 0 }, { el: "H", hs: 0, isotope: 2 }, { el: "H", hs: 0, isotope: 2 }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] } as IdentityInput;
    expect(writeName(heavy)).not.toMatchObject({ name: "water" });
  });
  it("the older words are read still", () => {
    for (const [name, smiles] of [["sodium tetrahydridoborate", "[Na+].[BH4-]"], ["sodium borohydride", "[Na+].[BH4-]"], ["sulfurous dichloride", "ClS(Cl)=O"], ["nitrous oxide", "[N-]=[N+]=O"], ["chlorosulfonic acid", "OS(=O)(=O)Cl"]]) expect(readName(name)).toMatchObject({ readings: [{ identity: identity(input(smiles)).text }] });
  });
});
