/** Groups on a nucleoside's base and sugar, and nucleotides in rows and with a group on their phosphates (P-105.2, P-106.2, P-106.3). */
import { expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const one = (name: string): string => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
/** Beta-D-ribofuranosyl from its anomeric carbon, by what is on carbon 5, 3 and 2. */
const ribosyl = (five = "O", three = "O", two = "O") => (two ? `[C@H]9[C@@H]([C@@H]([C@H](O9)C${five})${three})${two}` : `[C@H]9C[C@@H]([C@H](O9)C${five})${three}`);
const adenosine = (sugar = ribosyl()) => `NC1=NC=NC2=C1N=CN2${sugar}`;
const uridine = (sugar = ribosyl()) => `O=C1NC(=O)C=CN1${sugar}`;
const thymidine = (sugar: string) => `O=C1NC(=O)C(C)=CN1${sugar}`;
const P = "OP(=O)(O)O";

it.each([
  // (a nitrogen atom that has no hydrogen in the usual form: the amino group beside it is an imino group)
  ["1-methyladenosine", `N=C1N(C)C=NC2=C1N=CN2${ribosyl()}`],
  ["N1-methyladenosine", `N=C1N(C)C=NC2=C1N=CN2${ribosyl()}`],
  ["3-ethylcytidine", `N=C1N(CC)C(=O)N(C=C1)${ribosyl()}`],
  ["O6-ethylguanosine", `CCOC1=NC(N)=NC2=C1N=CN2${ribosyl()}`],
  ["2'-deoxy-O(4)-methylthymidine", `COC1=NC(=O)N(C=C1C)${ribosyl("O", "O", "")}`],
  ["adenosine 1-oxide", `NC1=[N+]([O-])C=NC2=C1N=CN2${ribosyl()}`],
  // (hydrogens on the ring, and an oxo group there)
  ["5,6-dihydrouridine", `O=C1NC(=O)CCN1${ribosyl()}`],
  ["5,6-dihydrothymidine", `O=C1NC(=O)C(C)CN1${ribosyl("O", "O", "")}`],
  ["8-oxo-7,8-dihydroadenosine", `NC1=NC=NC2=C1NC(=O)N2${ribosyl()}`],
  ["7,8-dihydro-8-oxoguanosine", `O=C1NC(N)=NC2=C1NC(=O)N2${ribosyl()}`],
  ["8-oxoguanosine", `O=C1NC(N)=NC2=C1NC(=O)N2${ribosyl()}`],
  // (another atom in the ring, and sulfur for oxygen)
  ["5-azauridine", `O=C1NC(=O)N=CN1${ribosyl()}`],
  ["6-azacytidine", `O=C1N=C(N)C=NN1${ribosyl()}`],
  ["7-deazaguanosine", `O=C1NC(N)=NC2=C1C=CN2${ribosyl()}`],
  ["7-deaza-7-fluoroadenosine", `NC1=NC=NC2=C1C(F)=CN2${ribosyl()}`],
  ["6-thioinosine", `S=C1NC=NC2=C1N=CN2${ribosyl()}`],
  // (a group beside the ring's oxygen takes the place of the hydrogen there)
  ["4'-fluorouridine", uridine("[C@H]9[C@@H]([C@@H]([C@](F)(O9)CO)O)O")],
  // (the same said in other ways)
  ["O2'-methyladenosine", adenosine(ribosyl("O", "O", "OC"))],
  ["N(6),2'-O-dimethyladenosine", `CNC1=NC=NC2=C1N=CN2${ribosyl("O", "O", "OC")}`],
  ["S-ethyl-5'-thioadenosine", adenosine(ribosyl("SCC"))],
  ["5'-phosphouridine", uridine(ribosyl(P))],
  ["URIDINE-3'-MONOPHOSPHATE", uridine(ribosyl("O", P))],
])("a group on a nucleoside: %s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));

it.each([
  ["uridine-5'-diphosphate", uridine(ribosyl("OP(=O)(O)OP(=O)(O)O"))],
  ["adenosine 5'-(pentahydrogen tetraphosphate)", adenosine(ribosyl("OP(=O)(O)OP(=O)(O)OP(=O)(O)OP(=O)(O)O"))],
  ["uridine 5'-[3-(2-aminoethyl) dihydrogen diphosphate]", uridine(ribosyl("OP(=O)(O)OP(=O)(O)OCCN"))],
  ["uridine 5'-(propyl hydrogen phosphate)", uridine(ribosyl("OP(=O)(O)OCCC"))],
  ["5'-O-(hydroxy{[hydroxy(propoxy)phosphoryl]oxy}phosphoryl)adenosine", adenosine(ribosyl("OP(=O)(O)OP(=O)(O)OCCC"))],
  ["5'-O-[{[{[ethoxy(hydroxy)phosphoryl]oxy}(hydroxy)phosphoryl]oxy}(hydroxy)phosphoryl]adenosine", adenosine(ribosyl("OP(=O)(O)OP(=O)(O)OP(=O)(O)OCC"))],
  // (an anion's name alone)
  ["uridine 5'-(hydrogen phosphate)", uridine(ribosyl("OP(=O)([O-])O"))],
  ["5'-O-(methoxyphosphinato)uridine", uridine(ribosyl("OP(=O)([O-])OC"))],
  ["uridylyl-(3'->5')-adenosine", `${uridine(ribosyl("O", "O%11"))}.${adenosine(ribosyl("OP%11(=O)O"))}`.replace("O=C1NC(=O)C=CN1", "O=C3NC(=O)C=CN3")],
  ["5'-O-phosphonothymidylyl-(3'->5')-uridylyl-(3'->5')-thymidine", `${thymidine(ribosyl(P, "O%11", ""))}.${uridine(ribosyl("OP%11(=O)O", "O%12"))}.${thymidine(ribosyl("OP%12(=O)O", "O", ""))}`],
])("a nucleotide: %s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));

// (an amino acid's group on the sugar or on the phosphate, P-103.2: L-serine is S, N[C@@H](CO)C(=O)O)
it.each([
  ["3'-O-L-seryladenosine", adenosine(ribosyl("O", "OC(=O)[C@H](CO)N"))],
  ["3'-O-(N-formyl-L-seryl)adenosine", adenosine(ribosyl("O", "OC(=O)[C@H](CO)NC=O"))],
  ["2'-O-glycyluridine", uridine(ribosyl("O", "O", "OC(=O)CN"))],
  ["5'-O-[(L-seryloxy)(hydroxy)phosphoryl]adenosine", adenosine(ribosyl("OP(=O)(O)OC(=O)[C@H](CO)N"))],
  ["3'-deoxy-3'-(glycylamino)adenosine", adenosine(ribosyl("O", "NC(=O)CN"))],
])("an amino acid on a nucleoside: %s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));

it.each(["7-methylguanosine", "N(7)-methylguanosine", "1,3-dimethyladenosine", "9-deazaadenosine", "5,7-dihydroadenosine", "6-hydroxy-5-oxouridine", "uridine 5'-[2-(2-aminoethyl) dihydrogen diphosphate]", "deoxyuridine"])("is not read: %s", (name) => expect(readName(name)).toHaveProperty("stopped"));
