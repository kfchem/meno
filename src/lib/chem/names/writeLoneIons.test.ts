/**
 * Ions by themselves, and a metal as an atom or an ion: the words of the nomenclature of inorganic compounds (table IX; IR-3.1, IR-5.3.2.2,
 * IR-5.3.3), and silanes and germanes with halogens and no carbon (P-61.3.1, P-67.1.2.5.2). None is said to be the preferred name, for the rules leave that open where there is no carbon (P-12.2).
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeNames } from "./write";

const written = (smiles: string) => {
  const w = writeNames(smilesInput(smiles));
  return "names" in w ? w.names.map((n) => [n.name, n.preferred]) : w.none;
};
const reads = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};
const SEVERAL = "Meno does not name salts and structures of several parts yet.";

describe("an ion by itself", () => {
  it.each([
    ["[H+]", "hydron"], ["[H-]", "hydride"], ["[OH-]", "hydroxide"], ["[O-2]", "oxide"], ["[S-2]", "sulfide"], ["[SH-]", "sulfanide"], ["[NH2-]", "azanide"], ["[N-3]", "nitride"],
    ["[F-]", "fluoride"], ["[Cl-]", "chloride"], ["[Br-]", "bromide"], ["[I-]", "iodide"], ["I[I-]I", "triiodide"], ["[O][O-]", "superoxide"], ["[O-][O-]", "dioxide(2-)"],
    ["[N-]=[N+]=[N-]", "azide"], ["[C-]#N", "cyanide"], ["[BH4-]", "boranuide"], ["F[B-](F)(F)F", "tetrafluoroborate"], ["F[P-](F)(F)(F)(F)F", "hexafluorophosphate"],
    ["[O-]Cl(=O)(=O)=O", "perchlorate"], ["[O-]Cl(=O)=O", "chlorate"], ["[O-]Cl=O", "chlorite"], ["[O-]Cl", "hypochlorite"], ["[O-][N+](=O)[O-]", "nitrate"], ["[O-]N=O", "nitrite"],
    ["[O-]S(=O)(=O)[O-]", "sulfate"], ["OS(=O)(=O)[O-]", "hydrogen sulfate"], ["OP(=O)([O-])[O-]", "hydrogen phosphate"], ["[O-]P(=O)([O-])[O-]", "phosphate"],
  ])("%s is %s, and the name is read as it", (smiles, name) => {
    expect(written(smiles)).toEqual([[name, false]]);
    expect(reads(name)).toEqual([identity(smilesInput(smiles)).text]);
  });

  it.each([["peroxide", "[O-][O-]"], ["hydrogen(1+)", "[H+]"], ["tetrahydridoborate(1-)", "[BH4-]"], ["nitrite(1-)", "[O-]N=O"], ["bisulfite", "OS(=O)[O-]"]])("%s is read", (name, smiles) => {
    expect(reads(name)).toEqual([identity(smilesInput(smiles)).text]);
  });

  it("the older word of an anion is read and not written", () => expect(written("OS(=O)[O-]")).toEqual([["hydrogen sulfite", false]]));
  it("one with an isotope is not named as the plain one (P-81.3)", () => {
    const w = writeNames({ atoms: [{ el: "H", hs: 0, charge: 1, isotope: 2 }], bonds: [] });
    expect("names" in w && w.names.map((x) => x.name)).toEqual(["deuteron"]);
  });
  it("as an ion of a salt each has the word it had", () => {
    expect(written("[Na+].[Cl-]")).toEqual([["sodium chloride", false]]);
    expect(written("C[NH3+].[Br-]")).toEqual([["methanaminium bromide", true]]);
  });
});

describe("a metal alone", () => {
  it.each([["[Fe]", "iron"], ["[Na]", "sodium"], ["[Pd]", "palladium"], ["[Ti]", "titanium"], ["[Rn]", "radon"], ["[Fe+3]", "iron(3+)"], ["[Fe+2]", "iron(2+)"], ["[Na+]", "sodium(1+)"], ["[Al+3]", "aluminium(3+)"], ["[Ce+4]", "cerium(4+)"]])(
    "%s is %s, and the name is read as it", (smiles, name) => {
      expect(written(smiles)).toEqual([[name, false]]);
      expect(reads(name)).toEqual([identity(smilesInput(smiles)).text]);
    });
  it("an atom of carbon or sulfur has no name of an element, which is of several forms", () => {
    for (const s of ["[S]", "[P]"]) expect(written(s)).toMatch(/does not name/);
  });
  it("a metal beside other compounds is the middle of a complex and has no name", () => {
    for (const s of ["[Pd].CP(C)C", "[Fe].O", "[Fe+3].O", "[Cl-].O"]) expect(written(s), s).toBe(SEVERAL);
  });
});

describe("a silane or a germane with halogens and no carbon", () => {
  it.each([
    ["Cl[SiH](Cl)Cl", "trichlorosilane"], ["Cl[SiH2]Cl", "dichlorosilane"], ["I[SiH3]", "iodosilane"], ["Br[SiH](Cl)F", "bromo(chloro)(fluoro)silane"], ["Cl[GeH](Cl)Cl", "trichlorogermane"],
    ["Cl[SiH2][SiH3]", "chlorodisilane"], ["Cl[SiH](Cl)[SiH3]", "1,1-dichlorodisilane"], ["Cl[SiH2][SiH2]Cl", "1,2-dichlorodisilane"], ["[SiH3][SiH](Cl)[SiH3]", "2-chlorotrisilane"],
    ["Cl[Si](Cl)(Cl)[Si](Cl)(Cl)Cl", "hexachlorodisilane"],
    // (P-14.3.4.3 has the first, P-21.2.3.1 the word)
    ["[SiH3]O[SiH2]Cl", "chlorodisiloxane"], ["Cl[Si](Cl)(Cl)O[Si](Cl)(Cl)Cl", "hexachlorodisiloxane"], ["Br[SiH2]O[SiH2]Cl", "1-bromo-3-chlorodisiloxane"], ["Cl[SiH](Cl)O[SiH2]Br", "3-bromo-1,1-dichlorodisiloxane"],
    ["[SiH3]O[SiH3]", "disiloxane"],
  ])("%s is %s, not said to be preferred", (smiles, name) => {
    expect(written(smiles)).toEqual([[name, false]]);
    expect(reads(name)).toEqual([identity(smilesInput(smiles)).text]);
  });
  it("one with carbon is said to be preferred as before", () => expect(written("C[SiH](Cl)Cl")).toEqual([["dichloro(methyl)silane", true]]));
  it("two kinds of atoms in the row, or another atom on it, have no name", () => {
    for (const s of ["Cl[SiH2][GeH3]", "FB(F)[SiH3]", "Cl[SiH2]O", "Cl[SiH2]O[SiH2]O", "Cl[SiH2]O[GeH3]"]) expect(written(s), s).toMatch(/does not name/);
  });
  it("the refusal says the atom the compound is built on, not a halogen or an O that the structure begins with", () => {
    for (const [s, el] of [["ClO[SiH3]", "Si"], ["ClP(Cl)P(Cl)Cl", "P"], ["O[Si](Cl)(Cl)Cl", "Si"], ["ClOOCl", "oxygen"]]) expect(written(s), s).toMatch(new RegExp(`built on ${el} yet`));
  });
});
