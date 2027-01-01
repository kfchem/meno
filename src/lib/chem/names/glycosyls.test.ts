/** Names with a sugar as a group on something else (P-102.6.1), against what each is, by hand, compared as structures. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

/** The hands are those of arbutin's glucose, L-rhamnose, and the nucleosides' ribose, arabinose and xylose. */
const ANSWERS: readonly (readonly [string, string])[] = [
  ["4-(beta-D-glucopyranosyloxy)phenol", "C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["1-(beta-D-arabinofuranosyl)cytosine", "C1=CC(=NC(=O)N1[C@H]3[C@H]([C@@H]([C@H](O3)CO)O)O)N"],
  ["4-amino-1-(beta-D-arabinofuranosyl)pyrimidin-2(1H)-one", "C1=CC(=NC(=O)N1[C@H]3[C@H]([C@@H]([C@H](O3)CO)O)O)N"],
  ["1-beta-D-ribofuranosyl-1H-1,2,4-triazole-3-carboxamide", "C1=NC(=NN1[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O)C(=O)N"],
  ["9-(beta-D-xylofuranosyl)adenine", "C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]([C@H](O3)CO)O)O)N"],
  ["3-(beta-D-glucopyranosyloxy)-5,7-dihydroxy-2-(3,4-dihydroxyphenyl)-4H-1-benzopyran-4-one", "C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)O)O"],
  ["N-(beta-D-glucopyranosyl)acetamide", "CC(=O)N[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["1-(beta-D-glucopyranosyl)benzene", "C1=CC=CC=C1[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["(beta-D-glucopyranosyl)benzene", "C1=CC=CC=C1[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["beta-D-glucopyranosylbenzene", "C1=CC=CC=C1[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["1,4-bis(beta-D-glucopyranosyloxy)benzene", "C1=CC(=CC=C1O[C@H]8[C@@H]([C@H]([C@@H]([C@H](O8)CO)O)O)O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(beta-D-glucopyranosyloxy)-3-(alpha-L-rhamnopyranosyloxy)phenol", "C1=C(O[C@H]8[C@@H]([C@@H]([C@H]([C@@H](O8)C)O)O)O)C(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["3-[6-O-(alpha-L-rhamnopyranosyl)-beta-D-glucopyranosyloxy]phenol", "C1=CC(O)=CC(=C1)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO[C@H]8[C@@H]([C@@H]([C@H]([C@@H](O8)C)O)O)O)O)O)O"],
  ["5-(beta-D-ribofuranosyl)uracil", "C1=C(C(=O)NC(=O)N1)[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O"],
  ["4-(2,3,4,6-tetra-O-acetyl-beta-D-glucopyranosyloxy)phenol", "C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)COC(C)=O)OC(C)=O)OC(C)=O)OC(C)=O"],
  ["4-hydroxyphenyl beta-D-glucopyranoside", "C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(beta-D-glucopyranosylthio)phenol", "C1=CC(=CC=C1O)S[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(beta-D-glucopyranosylamino)benzoic acid", "C1=CC(=CC=C1C(=O)O)N[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["phenyl 4-(beta-D-glucopyranosyloxy)benzoate", "C1=CC(=CC=C1C(=O)OC7=CC=CC=C7)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(glucosyloxy)phenol", "C1=CC(=CC=C1O)OC9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(beta-glucopyranosyloxy)phenol", "C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(beta-D-galactopyranosyloxy)phenol", "C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@H]([C@H](O9)CO)O)O)O"],
  ["3,7-bis(beta-D-glucopyranosyloxy)-5-hydroxy-2-(4-hydroxyphenyl)-4H-1-benzopyran-4-one", "C1=CC(=CC=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)O"],
  ["3-(beta-D-glucopyranosyloxy)-7-(alpha-L-rhamnopyranosyloxy)-5-(beta-D-galactopyranosyloxy)-2-phenyl-4H-1-benzopyran-4-one", "C1=CC=CC=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O[C@H]8[C@@H]([C@@H]([C@H]([C@@H](O8)C)O)O)O)O[C@H]9[C@@H]([C@H]([C@H]([C@H](O9)CO)O)O)O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["4-(rhamnosyloxy)phenol", "C1=CC(=CC=C1O)OC8[C@@H]([C@@H]([C@H]([C@@H](O8)C)O)O)O"],
  ["4-(beta-D-glucosyloxy)-3-methoxybenzaldehyde", "COC1=C(C=CC(=C1)C=O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
  ["(2R)-2-(beta-D-glucopyranosyloxy)-2-phenylacetonitrile", "N#C[C@H](O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)C7=CC=CC=C7"],
  ["2-(hydroxymethyl)phenyl beta-D-glucopyranoside", "OCC1=CC=CC=C1O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O"],
];

const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [r.stopped.said] : r.readings.map((x) => x.identity);
};

describe("a sugar as a group on something else", () => {
  it.each(ANSWERS)("%s", (name, smiles) => {
    expect(read(name)).toContain(identity(smilesInput(smiles)!).text);
  });
  it("gives one structure where the name says all of it, and the D first where it says no hand", () => {
    expect(read("1,4-bis(beta-D-glucopyranosyloxy)benzene")).toHaveLength(1);
    expect(read("4-(beta-glucopyranosyloxy)phenol")[0]).toBe(read("4-(beta-D-glucopyranosyloxy)phenol")[0]);
    expect(read("4-(alpha-rhamnopyranosyloxy)phenol")[0]).toBe(read("4-(alpha-L-rhamnopyranosyloxy)phenol")[0]);
  });
});
