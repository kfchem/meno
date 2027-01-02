/** Names of bases, nucleosides and nucleotides against what each is, by hand, compared as structures. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

/** The step of the reader, the name, the structure; the hands are those of adenosine (2R,3R,4S,5R) and thymidine (2R,4S,5R). */
const NUCLEOSIDE_ANSWERS: readonly (readonly [1 | 2 | 3, string, string])[] = [
  [1, "adenine", "C1=NC(=C2C(=N1)N(C=N2))N"],
  [1, "guanine", "C1=NC2=C(N1)N=C(NC2=O)N"],
  [1, "hypoxanthine", "C1=NC2=C(N1)N=CNC2=O"],
  [1, "xanthine", "C1=NC2=C(N1)C(=O)NC(=O)N2"],
  [1, "cytosine", "C1=CC(=NC(=O)N1)N"],
  [1, "uracil", "C1=CC(=O)NC(=O)N1"],
  [1, "thymine", "C1=C(C)C(=O)NC(=O)N1"],
  [1, "5-fluorouracil", "C1=C(F)C(=O)NC(=O)N1"],
  [1, "N6-methyladenine", "C1=NC(=C2C(=N1)N(C=N2))NC"],
  [1, "8-bromoadenine", "BrC1=NC2=C(N)N=CN=C2N1"],
  [1, "9-ethyladenine", "C1=NC(=C2C(=N1)N(C=N2)CC)N"],
  [1, "N6-benzoyladenine", "C1=NC(=C2C(=N1)N(C=N2))NC(=O)C4=CC=CC=C4"],
  [1, "N-benzoylcytosine", "C1=CC(=NC(=O)N1)NC(=O)C4=CC=CC=C4"],
  [1, "1-methylthymine", "C1=C(C)C(=O)NC(=O)N1C"],
  [1, "5-methylcytosine", "C1=C(C)C(=NC(=O)N1)N"],
  [1, "2-thiouracil", "O=C1C=CNC(=S)N1"],
  [1, "4-thiouracil", "C1=CC(=S)NC(=O)N1"],
  [1, "6-methyluracil", "CC1=CC(=O)NC(=O)N1"],
  [1, "1,3-dimethyluracil", "CN1C=CC(=O)N(C)C1=O"],
  [1, "N2-acetylguanine", "C1=NC2=C(N1)N=C(NC2=O)NC(=O)C"],
  [2, "adenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [2, "guanosine", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N"],
  [2, "inosine", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=CNC2=O"],
  [2, "xanthosine", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)NC(=O)NC2=O"],
  [2, "cytidine", "C1=CC(=NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [2, "uridine", "C1=CC(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  [2, "thymidine", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)O"],
  [2, "2'-deoxyadenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3C[C@@H]([C@H](O3)CO)O)N"],
  [2, "2',3'-dideoxyinosine", "C1=NC2=C(N1[C@H]3CC[C@H](O3)CO)N=CNC2=O"],
  [2, "3'-azido-3'-deoxythymidine", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)N=[N+]=[N-]"],
  [2, "5-bromouridine", "C1=C(Br)C(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  [2, "N-benzoyl-2'-deoxycytidine", "C1=CC(=NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)O)NC(=O)C4=CC=CC=C4"],
  [2, "5'-O-(4,4'-dimethoxytrityl)thymidine", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)COC(C4=CC=CC=C4)(C5=CC=C(OC)C=C5)C6=CC=C(OC)C=C6)O"],
  [2, "2',3'-O-isopropylideneadenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@H]4[C@@H]([C@H](O3)CO)OC(C)(C)O4)N"],
  [2, "2',3',5'-tri-O-acetyluridine", "C1=CC(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)COC(=O)C)OC(=O)C)OC(=O)C"],
  [2, "adenosine 2',3',5'-triacetate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COC(=O)C)OC(=O)C)OC(=O)C)N"],
  [2, "pseudouridine", "C1=C(C(=O)NC(=O)N1)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  [2, "1-methylpseudouridine", "C1=C(C(=O)NC(=O)N1C)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  [2, "1-beta-D-arabinofuranosylcytosine", "C1=CC(=NC(=O)N1[C@H]3[C@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [2, "9-beta-D-arabinofuranosyladenine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [2, "9-(beta-D-ribofuranosyl)-9H-purin-6-amine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [2, "1-(2-deoxy-beta-D-erythro-pentofuranosyl)-5-methylpyrimidine-2,4(1H,3H)-dione", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)O"],
  [2, "2'-deoxy-1-methylguanosine", "C1=NC2=C(N1[C@H]3C[C@@H]([C@H](O3)CO)O)N=C(N(C)C2=O)N"],
  [2, "2'-deoxy-2'-fluoro-5-iodo-5'-O-methylcytidine", "C1=C(I)C(=NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)COC)O)F)N"],
  [2, "5-ethyl-4-thiouridine", "C1=C(CC)C(=S)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  [2, "N2-(2-hydroxyethyl)-5'-S-methyl-5'-thioguanosine", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CSC)O)O)N=C(NC2=O)NCCO"],
  [2, "N6,N6-dimethyladenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N(C)C"],
  [2, "5-fluoro-2'-deoxyuridine", "C1=C(F)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)O"],
  [2, "5'-chloro-5'-deoxyadenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)CCl)O)O)N"],
  [2, "8-bromoguanosine", "BrC1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N"],
  [2, "N6-benzoyl-5'-O-(4,4'-dimethoxytrityl)-2'-deoxyadenosine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3C[C@@H]([C@H](O3)COC(C4=CC=CC=C4)(C5=CC=C(OC)C=C5)C6=CC=C(OC)C=C6)O)NC(=O)C7=CC=CC=C7"],
  [2, "2'-O-methyluridine", "C1=CC(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)OC"],
  [2, "2'-deoxythymidine", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)CO)O"],
  [2, "cytidine hydrochloride", "Cl.C1=CC(=NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N"],
  [3, "adenosine 5'-(dihydrogen phosphate)", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N"],
  [3, "5'-adenylic acid", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N"],
  [3, "adenosine 5'-monophosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N"],
  [3, "adenosine 5'-diphosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)OP(=O)(O)O)O)O)N"],
  [3, "adenosine 5'-triphosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)OP(=O)(O)OP(=O)(O)O)O)O)N"],
  [3, "uridine 5'-(tetrahydrogen triphosphate)", "C1=CC(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)OP(=O)(O)OP(=O)(O)O)O)O"],
  [3, "xanthosine 3'-(trihydrogen diphosphate)", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)OP(=O)(O)OP(=O)(O)O)O)NC(=O)NC2=O"],
  [3, "3'-xanthylic acid", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)OP(=O)(O)O)O)NC(=O)NC2=O"],
  [3, "5'-thymidylic acid", "C1=C(C)C(=O)NC(=O)N1[C@H]3C[C@@H]([C@H](O3)COP(=O)(O)O)O"],
  [3, "5'-inosinic acid", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N=CNC2=O"],
  [3, "5'-cytidylic acid", "C1=CC(=NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N"],
  [3, "5'-uridylic acid", "C1=CC(=O)NC(=O)N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O"],
  [3, "5'-guanylic acid", "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)N=C(NC2=O)N"],
  [3, "2'-deoxy-5'-adenylic acid", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3C[C@@H]([C@H](O3)COP(=O)(O)O)O)N"],
  [3, "N6-(propylcarbamoyl)-5'-adenylic acid", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)O)O)NC(=O)NCCC"],
  [3, "adenosine 3',5'-cyclic phosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]4[C@H](O3)COP(=O)(O)O4)O)N"],
  [3, "adenosine cyclic 3',5'-(hydrogen phosphate)", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]4[C@H](O3)COP(=O)(O)O4)O)N"],
  [3, "guanosine 3',5'-cyclic monophosphate", "C1=NC2=C(N1[C@H]3[C@@H]([C@H]4[C@H](O3)COP(=O)(O)O4)O)N=C(NC2=O)N"],
  [3, "guanosine cyclic-2',3'-carbonate", "C1=NC2=C(N1[C@H]3[C@H]4[C@@H]([C@H](O3)CO)OC(=O)O4)N=C(NC2=O)N"],
  [3, "5'-O-acetyl-2'-deoxyguanosine 3'-(trihydrogen diphosphate)", "C1=NC2=C(N1[C@H]3C[C@@H]([C@H](O3)COC(=O)C)OP(=O)(O)OP(=O)(O)O)N=C(NC2=O)N"],
  [3, "2'-deoxyguanosine 5'-acetate 3'-(trihydrogen diphosphate)", "C1=NC2=C(N1[C@H]3C[C@@H]([C@H](O3)COC(=O)C)OP(=O)(O)OP(=O)(O)O)N=C(NC2=O)N"],
  [3, "2'-deoxyadenosine 5'-triphosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3C[C@@H]([C@H](O3)COP(=O)(O)OP(=O)(O)OP(=O)(O)O)O)N"],
  [3, "adenosine 3',5'-bisphosphate", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)(O)O)OP(=O)(O)O)O)N"],
  [3, "disodium adenosine 5'-phosphate", "[Na+].[Na+].C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)([O-])[O-])O)O)N"],
  [3, "disodium 5'-inosinate", "[Na+].[Na+].C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)([O-])[O-])O)O)N=CNC2=O"],
  [3, "disodium 5'-guanylate", "[Na+].[Na+].C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)([O-])[O-])O)O)N=C(NC2=O)N"],
  [3, "sodium adenosine 3',5'-cyclic phosphate", "[Na+].C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]4[C@H](O3)COP(=O)([O-])O4)O)N"],
  [3, "tetrasodium adenosine 5'-triphosphate", "[Na+].[Na+].[Na+].[Na+].C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@@H]([C@H](O3)COP(=O)([O-])OP(=O)([O-])OP(=O)([O-])[O-])O)O)N"],
];

const one = (name: string) => {
  const r = readName(name);
  if ("stopped" in r) return r.stopped.said;
  return r.readings.length === 1 ? r.readings[0].identity : `${r.readings.length} readings`;
};
const answers = (step: number) => NUCLEOSIDE_ANSWERS.filter((a) => a[0] === step).map(([, name, smiles]) => [name, smiles]);

describe("a base by its kept name", () => {
  it.each(answers(1))("%s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));
  // (a group on 7 moves the hydrogen of the ring: the form is not in the name)
  it.each(["7-methylguanine", "N9-ethyladenine", "2-methyluracil"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
});

describe("a nucleoside by its kept name", () => {
  it.each(answers(2))("%s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));
  it.each(["trideoxyadenosine", "2'-deoxy-5-fluoro-3'-S-methyluridine", "3-methyladenosine", "2'-chloroadenosine", "2'-adenosine"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
});

describe("a nucleotide by its name", () => {
  it.each(answers(3))("%s", (name, smiles) => expect(one(name)).toBe(identity(smilesInput(smiles)).text));
  it.each(["adenylic acid", "adenosine cyclic phosphate", "adenosine 5'-(dihydrogen triphosphate)", "disodium adenosine 5'-triphosphate", "adenosine 5'-cyclic phosphate", "adenosine 2',3',5'-diacetate", "ATP", "trisodium adenosine 5'-phosphate"])("is not read: %s", (name) => expect(one(name)).not.toMatch(/\|/));
});

// (the hands said by R and S: the two nucleosides everyone knows, and the example of P-105.2.1)
it.each([
  ["adenosine", "(2R,3R,4S,5R)-2-(6-amino-9H-purin-9-yl)-5-(hydroxymethyl)oxolane-3,4-diol"],
  ["thymidine", "1-[(2R,4S,5R)-4-hydroxy-5-(hydroxymethyl)oxolan-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione"],
  // (thymidine has no oxygen at 2': a group there makes a centre whose hand no word says. With "deoxy" said the group is in the oxygen's place)
  ["2'-fluorothymidine", "1-[(2R,4R,5R)-3-fluoro-4-hydroxy-5-(hydroxymethyl)oxolan-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione"],
  ["2'-azidothymidine", "1-[(2R,4S,5R)-3-azido-4-hydroxy-5-(hydroxymethyl)oxolan-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione"],
  ["2'-deoxy-2'-fluorothymidine", "1-[(2R,3R,4R,5R)-3-fluoro-4-hydroxy-5-(hydroxymethyl)oxolan-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione"],
  ["2'-deoxy-2'-fluoro-5-iodo-5'-O-methylcytidine", "4-amino-1-[(2R,3R,4R,5R)-3-fluoro-4-hydroxy-5-(methoxymethyl)oxolan-2-yl]-5-iodopyrimidin-2(1H)-one"],
])("%s is %s", (kept, systematic) => {
  expect(one(kept)).toMatch(/\|/);
  expect(one(systematic)).toBe(one(kept));
});
