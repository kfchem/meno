import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity, type IdentityInput } from "../identity";
import { moleculeLocants } from "../perception/classLocants";
import { writeName, writeNames } from "./write";

/** The double bonds are written one by one here: a SMILES with small letters would have them put in by the reader, one way only. */
const of = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const name = (smiles: string) => { const w = writeName(of(smiles)); return "none" in w ? `none: ${w.none}` : w.name; };
const page = (smiles: string) => moleculeLocants({ atoms: of(smiles).atoms, bonds: of(smiles).bonds }).locant.map((l) => (l ? l.base + (l.sup ?? "") : "."));

/** One compound a line, its aromatic rings drawn in two ways or more with the atoms in one order; the name worked out by hand from P-31.1.4.2, before the program was asked. */
const DRAWN: [why: string, name: string, ...drawings: string[]][] = [
  ["(1), the rule's own example", "bicyclo[4.1.0]hepta-1,3,5-triene", "C1C2=C1C=CC=C2", "C1C=2C1=CC=CC2"],
  ["(1), the rule's own example", "bicyclo[12.2.2]octadeca-1(16),14,17-triene", "C1CCCCCCCCCCCC=2C=CC1=CC2", "C1CCCCCCCCCCCC2=CC=C1C=C2"],
  ["(1), an atom of nitrogen in the ring", "15-azabicyclo[9.3.1]pentadeca-1(15),11,13-triene", "C1CCCCCCCCC2=CC=CC1=N2", "C1CCCCCCCCC=2C=CC=C1N2"],
  ["(2), two rings, each of two arrangements", "tricyclo[9.3.1.1^4,8]hexadeca-1(15),4(16),5,7,11,13-hexaene", "C1CC=2C=CC=C(C2)CCC=2C=CC=C1C2", "C1CC2=CC=CC(=C2)CCC2=CC=CC1=C2", "C1CC=2C=CC=C(C2)CCC2=CC=CC1=C2", "C1CC2=CC=CC(=C2)CCC=2C=CC=C1C2"],
  ["(2), one ring of the two", "tricyclo[9.3.1.1^4,8]hexadeca-1(15),11,13-triene", "C1CC2CCCC(C2)CCC=2C=CC=C1C2", "C1CC2CCCC(C2)CCC2=CC=CC1=C2"],
];

describe("a name does not hang on which double bonds of an aromatic ring are drawn", () => {
  it.each(DRAWN)("P-31.1.4.2 %s: %s", (_, said, ...drawings) => {
    expect(new Set(drawings.map((s) => identity(of(s)).text)).size).toBe(1);
    expect(new Set(drawings.map((s) => of(s).bonds.map((b) => b.order).join(""))).size).toBe(drawings.length);
    expect(drawings.map(name)).toEqual(drawings.map(() => said));
  });
  it.each(DRAWN)("nor do the numbers on the page: %s, %s", (_, _said, ...drawings) => {
    expect(new Set(drawings.map((s) => page(s).join())).size).toBe(1);
  });
  it("P-31.1.4.2 (1): nor does a class's name, its parent with two aromatic rings fused to one another", () => {
    const drawings = ["CC1=CC2=C(C(C)C)C=CC(C)=C2C=C1", "CC=1C=C2C(C(C)C)=CC=C(C)C2=CC1", "CC1=CC=2C(C(C)C)=CC=C(C)C2C=C1"];
    const ofClass = drawings.map((s) => { const w = writeNames(of(s)); return "none" in w ? [] : w.names.filter((n) => n.kind === "class").map((n) => n.name); });
    expect(ofClass).toEqual(drawings.map(() => ["cadina-1,3,5,7,9-pentaene"]));
  });
  // (P-44.2.1: the ring with nitrogen is the parent; what hangs on it is an amide, no peptide, P-103.3)
  it.each(["O=C(C1=CC=CC=N1)N(CC)C1(C(=O)NC)CCCCC1", "O=C(C=1C=CC=CN1)N(CC)C1(C(=O)NC)CCCCC1"])("nor whether it is said to be preferred: %s", (drawn) => {
    expect(writeName(of(drawn))).toEqual({ name: "N-ethyl-N-[1-(methylcarbamoyl)cyclohexyl]pyridine-2-carboxamide", preferred: true });
  });
  it("P-31.1.4.2 (3): of two numberings as low without the places in parentheses, the lower with them", () => {
    expect(name("C12CC3=CCCC(C3)CC(C1)CC1=CC(C2)CCC1")).toBe("tetracyclo[7.7.1.1^3,7.1^11,15]nonadeca-3,11(18)-diene");
  });
  it("but the two compounds that a cyclooctatetraene's ring is, its double bonds one way or the other, have each its name", () => {
    expect(["C1CC2=C1C=CC=CC=C2", "C1CC2=CC=CC=CC=C12"].map(name)).toEqual(["bicyclo[6.2.0]deca-1(8),2,4,6-tetraene", "bicyclo[6.2.0]deca-1,3,5,7-tetraene"]);
  });
  // (a phenoxazin-5-ium with an amine at 3 and one at 7: which ring is numbered first is settled by what is on it, not by a ketone that is none)
  it("nor do the numbers of a ring with O+, whose double bond is at either side of it", () => {
    const drawings = ["CN(C)C1=CC=C2N=C3C=C(C)C(N)=CC3=[O+]C2=C1", "CN(C)C1=CC2=[O+]C3=CC(N)=C(C)C=C3N=C2C=C1", "CN(C)C=1C=CC2=NC=3C=C(C)C(N)=CC3[O+]=C2C1"];
    const at = drawings.map((s) => { const p = page(s), { atoms, bonds } = of(s); return p.map((l, i) => `${l}${atoms[i].el}${bonds.filter((b) => b.a === i || b.b === i).length}`).sort().join(); });
    expect(new Set(at).size).toBe(1);
  });
});
