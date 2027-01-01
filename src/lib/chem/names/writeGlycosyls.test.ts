/** The names of compounds that a sugar is a group on (P-102.6.1), against the rules' own examples and names made by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import * as say from "./refusals";
import { writeClassName } from "./write";

/** The two with an ethanone and with a sugar on carbon are examples of P-102.6.1.2 and P-102.6.1.4. */
const WRITTEN: readonly (readonly [string, string])[] = [
  ["C1=CC(=NC(=O)N1[C@H]3[C@H]([C@@H]([C@H](O3)CO)O)O)N", "4-amino-1-(β-D-arabinofuranosyl)pyrimidin-2(1H)-one"],
  ["C1=NC(=NN1[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O)C(=O)N", "1-(β-D-ribofuranosyl)-1H-1,2,4-triazole-3-carboxamide"],
  ["C1=NC(=C2C(=N1)N(C=N2)[C@H]3[C@@H]([C@H]([C@H](O3)CO)O)O)N", "9-(β-D-xylofuranosyl)-9H-purin-6-amine"],
  ["C1=NC(=C2C(=N1)N(C=N2)[C@@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N", "9-(α-D-ribofuranosyl)-9H-purin-6-amine"],
  ["C1=NC(=C2C(=N1)N(C=N2)[C@@H]3[C@H]([C@H]([C@@H](O3)CO)O)O)N", "9-(β-L-ribofuranosyl)-9H-purin-6-amine"],
  ["C1=CC(=CC=C1O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O", "4-hydroxyphenyl β-D-glucopyranoside"],
  ["CC(=O)C1=CC=C(C=C1)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O", "1-[4-(β-D-glucopyranosyloxy)phenyl]ethan-1-one"],
  ["O=C1C=C(OC2=CC(O)=C([C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)C(O)=C12)C3=CC=C(O)C=C3", "6-(β-D-glucopyranosyl)-5,7-dihydroxy-2-(4-hydroxyphenyl)-4H-1-benzopyran-4-one"],
  ["CC(=O)N[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O", "N-(β-D-glucopyranosyl)acetamide"],
  ["N#C[C@H](O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)C7=CC=CC=C7", "(R)-(β-D-glucopyranosyloxy)(phenyl)acetonitrile"],
  ["N#C/C=C/C1=CC=C(C=C1)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O", "(2E)-3-[4-(β-D-glucopyranosyloxy)phenyl]prop-2-enenitrile"],
  ["C1=CC(=CC=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)O)O[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)O", "3,7-bis(β-D-glucopyranosyloxy)-5-hydroxy-2-(4-hydroxyphenyl)-4H-1-benzopyran-4-one"],
  ["C1=CC(=C(C=C1C2=C(C(=O)C3=C(C=C(C=C3O2)O)O)O[C@H]4[C@@H]([C@H]([C@@H]([C@H](O4)CO[C@H]8[C@@H]([C@@H]([C@H]([C@@H](O8)C)O)O)O)O)O)O)O)O", "2-(3,4-dihydroxyphenyl)-5,7-dihydroxy-3-[α-L-rhamnopyranosyl-(1→6)-β-D-glucopyranosyloxy]-4H-1-benzopyran-4-one"],
  ["O([C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O)C1=CC=C(C=C1)/C=C/C#N", "(2E)-3-[4-(β-D-glucopyranosyloxy)phenyl]prop-2-enenitrile"],
  ["COC1=NC(=NC2=C1N=CN2[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N", "6-methoxy-9-(β-D-ribofuranosyl)-9H-purin-2-amine"],
];

describe("a sugar as a group on something else, written", () => {
  it.each(WRITTEN)("%s", (smiles, name) => {
    expect(writeClassName(smilesInput(smiles)!)).toEqual({ name });
  });
  it.each(["C1=CC=CC=C1N", "CCN", "OCCN"])("is no group on an amine's nitrogen, that is a glycosylamine (P-102.6.1.3): %s", (amine) => {
    expect(writeClassName(smilesInput(`${amine}[C@H]9[C@@H]([C@H]([C@@H]([C@H](O9)CO)O)O)O`)!)).toEqual({ none: say.nitrogenOnSugar });
  });
});
