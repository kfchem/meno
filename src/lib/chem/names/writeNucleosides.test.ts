/** Names written for nucleosides and nucleotides: each by hand from P-105 and P-106 before it was asked, against a structure drawn by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeClassName } from "./write";

/** A sugar with `a` on 5', `b` on 3', `c` on 2' (each with its own bond to the carbon, "" for H2), the base's atom after it. */
const sugar = (a = "O", b = "O", c = "O") => `[C@H]3${c ? `[C@H](${c})` : "C"}${b ? `[C@H](${b})` : "C"}[C@@H](C${a})O3`;
const A = (s = sugar(), n = "N") => `C1=NC(=C2C(=N1)N(C=N2)${s})${n}`;
const G = (s = sugar(), n = "N") => `C1=NC2=C(N1${s})N=C(NC2=O)${n}`;
const U = (s = sugar(), five = "") => `C1=C${five}C(=O)NC(=O)N1${s}`;
const C = (s = sugar(), n = "N") => `C1=CC(=NC(=O)N1${s})${n}`;
const P = "OP(=O)(O)O";
const PP = "OP(=O)(O)OP(=O)(O)O";
const PPP = `OP(=O)(O)${PP}`;

/** Alpha-D-glucopyranosyl, the anomeric carbon first: 1R,2R,3S,4S,5R with the phosphate on it. */
const GLC = "[C@@H]6[C@H](O)[C@@H](O)[C@H](O)[C@@H](CO)O6";

const WRITTEN: readonly (readonly [string, string])[] = [
  ["adenosine", A()],
  ["guanosine", G()],
  ["cytidine", C()],
  ["uridine", U()],
  ["inosine", `C1=NC2=C(N1${sugar()})N=CNC2=O`],
  ["xanthosine", `C1=NC2=C(N1${sugar()})NC(=O)NC2=O`],
  ["pseudouridine", `C1=C(C(=O)NC(=O)N1)${sugar()}`],
  ["thymidine", U(sugar("O", "O", ""), "(C)")],
  ["5-methyluridine", U(sugar(), "(C)")],
  ["2'-deoxyadenosine", A(sugar("O", "O", ""))],
  ["3'-deoxyadenosine", A(sugar("O", "", "O"))],
  ["2',3'-dideoxyinosine", `C1=NC2=C(N1${sugar("O", "", "")})N=CNC2=O`],
  ["5-fluorouridine", U(sugar(), "(F)")],
  ["N6-benzoyladenosine", A(sugar(), "NC(=O)C4=CC=CC=C4")],
  ["N6,N6-dimethyladenosine", A(sugar(), "N(C)C")],
  ["2'-O-methyluridine", U(sugar("O", "O", "OC"))],
  ["3'-azido-3'-deoxythymidine", U(sugar("O", "N=[N+]=[N-]", ""), "(C)")],
  ["2'-deoxy-2'-fluorocytidine", C(sugar("O", "O", "F"))],
  // (gemcitabine; the carbon with two fluorine atoms is no centre)
  ["2'-deoxy-2',2'-difluorocytidine", "C1=CC(N)=NC(=O)N1[C@@H]2O[C@H](CO)[C@@H](O)C2(F)F"],
  ["2'-deoxy-2',5-difluorouridine", U(sugar("O", "O", "F"), "(F)")],
  ["2',3',5'-tri-O-acetyladenosine", A(sugar("OC(C)=O", "OC(C)=O", "OC(C)=O"))],
  ["5-ethyl-4-thiouridine", `C1=C(CC)C(=S)NC(=O)N1${sugar()}`],
  ["5'-O-[bis(4-methoxyphenyl)(phenyl)methyl]thymidine", U(sugar("OC(C4=CC=CC=C4)(C5=CC=C(OC)C=C5)C6=CC=C(OC)C=C6", "O", ""), "(C)")],
  ["5'-adenylic acid", A(sugar(P))],
  ["3'-adenylic acid", A(sugar("O", P))],
  ["2'-adenylic acid", A(sugar("O", "O", P))],
  ["5'-thymidylic acid", U(sugar(P, "O", ""), "(C)")],
  ["2'-deoxy-5'-guanylic acid", G(sugar(P, "O", ""))],
  ["N6-(propylcarbamoyl)-5'-adenylic acid", A(sugar(P), "NC(=O)NCCC")],
  ["adenosine 5'-(trihydrogen diphosphate)", A(sugar(PP))],
  ["uridine 5'-(tetrahydrogen triphosphate)", U(sugar(PPP))],
  ["adenosine 3',5'-bis(dihydrogen phosphate)", A(sugar(P, P))],
  ["adenosine 5'-(trihydrogen diphosphate) 3'-(dihydrogen phosphate)", A(sugar(PP, P))],
  ["adenosine cyclic-3',5'-(hydrogen phosphate)", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]4[C@H](O3)COP(=O)(O)O4)O)N"],
  ["uridine 5'-(α-D-glucopyranosyl dihydrogen diphosphate)", U(sugar(`OP(=O)(O)OP(=O)(O)O${GLC}`))],
  ["adenosine 5'-(α-D-glucopyranosyl dihydrogen diphosphate)", A(sugar(`OP(=O)(O)OP(=O)(O)O${GLC}`))],
  ["guanosine 5'-(α-D-mannopyranosyl dihydrogen diphosphate)", G(sugar(`OP(=O)(O)OP(=O)(O)O${GLC.replace("[C@H](O)", "[C@@H](O)")}`))],
  ["uridine 5'-(2-acetamido-2-deoxy-α-D-glucopyranosyl dihydrogen diphosphate)", U(sugar(`OP(=O)(O)OP(=O)(O)O${GLC.replace("[C@H](O)", "[C@H](NC(C)=O)")}`))],
  ["disodium uridine 5'-(α-D-glucopyranosyl diphosphate)", `[Na+].[Na+].${U(sugar(`OP(=O)([O-])OP(=O)([O-])O${GLC}`))}`],
  ["sodium adenosine 5'-(hydrogen phosphate)", `[Na+].${A(sugar("OP(=O)(O)[O-]"))}`],
  ["disodium 5'-inosinate", `[Na+].[Na+].C1=NC2=C(N1${sugar("OP(=O)([O-])[O-]")})N=CNC2=O`],
  ["tetrasodium adenosine 5'-triphosphate", `[Na+].[Na+].[Na+].[Na+].${A(sugar("OP(=O)([O-])OP(=O)([O-])OP(=O)([O-])[O-]"))}`],
  // (an oxo group takes two hydrogens from a carbon that has one in the name, P-31.2.2; "hydro" stands straight before the name, P-31.2.1)
  ["8-oxo-7,8-dihydroguanosine", `O=C1NC2=C(N1${sugar()})N=C(NC2=O)N`],
  ["8-oxo-7,8-dihydroadenosine 5'-(trihydrogen diphosphate)", `O=C1NC2=C(N1${sugar(PP)})N=CN=C2N`],
  ["5,6-dihydro-5'-uridylic acid", `C1CC(=O)NC(=O)N1${sugar(P)}`],
  ["6-hydroxy-5,6-dihydrouridine", `OC1CC(=O)NC(=O)N1${sugar()}`],
];

describe("a nucleoside or nucleotide is written", () => {
  it.each(WRITTEN)("%s", (name, smiles) => {
    expect(writeClassName(smilesInput(smiles))).toEqual({ name });
    const r = readName(name);
    expect("readings" in r && r.readings.map((x) => x.identity)).toEqual([identity(smilesInput(smiles)).text]);
  });
});

// (the other hands, and what is joined to no sugar)
it.each([
  ["the methyl ester of a phosphate", A(sugar("OP(=O)(O)OC")), /not named in a nucleotide/],
])("no such name: %s", (_, smiles, said) => {
  const made = writeClassName(smilesInput(smiles));
  expect("none" in made && made.none).toMatch(said);
});
