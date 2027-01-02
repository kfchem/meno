/** Names of terpenes and alkaloids written: of each known compound a name on its parent that reads back to it. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { MORE_NATURAL_ANSWERS, NATURAL_ANSWERS, WITHOUT_A_METHYL } from "./naturalAnswers.fixtures";
import { identity } from "../identity";
import { readName } from "./read";
import { writeClassName } from "./write";

const wrote = (smiles: string) => { const w = writeClassName(smilesInput(smiles)); return "name" in w ? w.name : "none"; };
const identityOfName = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings[0].identity; };
const signs = (name: string) => name.replace(/alpha/g, "\u03b1").replace(/beta/g, "\u03b2");
/** The same compound said another way: 8 by R and S, "didehydro" next to the parent, ent- before the whole name (P-101.8.1), a hand the parent has left unsaid. */
const WRITTEN_SO: Readonly<Record<string, string>> = {
  "(8alpha,9R)-6'-methoxycinchonan-9-ol": "(8S,9R)-6'-methoxycinchonan-9-ol",
  "(6aR)-aporphine-10,11-diol": "6abeta-aporphine-10,11-diol",
  "2,3,9,10-tetramethoxyberbine": "(13aS)-2,3,9,10-tetramethoxyberbine",
  "(8alpha,9R)-cinchonan-9-ol": "(8S,9R)-cinchonan-9-ol",
  "9,10-didehydro-6-methylergoline-8beta-carboxylic acid": "6-methyl-9,10-didehydroergoline-8beta-carboxylic acid",
  "7,8-didehydro-4,5alpha-epoxy-17-methylmorphinan-3,6alpha-diol": "4,5alpha-epoxy-17-methyl-7,8-didehydromorphinan-3,6alpha-diol",
  "7,8-didehydro-4,5alpha-epoxy-3-methoxy-17-methylmorphinan-6alpha-ol": "4,5alpha-epoxy-3-methoxy-17-methyl-7,8-didehydromorphinan-6alpha-ol",
  "4,10beta-diacetoxy-2alpha-(benzoyloxy)-5beta,20-epoxy-1,7beta,13alpha-trihydroxytax-11-en-9-one": "4,10beta-bis(acetyloxy)-5beta,20-epoxy-1,7beta,13alpha-trihydroxy-9-oxotax-11-en-2alpha-yl benzoate",
  "13-hydroxy-ent-kaur-16-en-19-oic acid": "ent-13-hydroxykaur-16-en-19-oic acid",
  "(20S)-dammar-24-ene-3beta,12beta,20-triol": "dammar-24-ene-3beta,12beta,20-triol",
};
describe("a terpene's or an alkaloid's name on its parent", () => {
  it.each([...NATURAL_ANSWERS, ...MORE_NATURAL_ANSWERS, ...WITHOUT_A_METHYL])("%s", (name, smiles) => expect(wrote(smiles)).toBe(signs(WRITTEN_SO[name] ?? name)));
});

const TAXANE = (ten: string, side: string) => `CC1=C2[C@H](C(=O)[C@@]3([C@H](C[C@@H]4[C@]([C@H]3[C@@H]([C@@](C2(C)C)(C[C@@H]1O${side})O)OC(=O)C5=CC=CC=C5)(CO4)OC(=O)C)O)C)O${ten}`;
const ESTRADIOL = (three: string) => `C[C@]12CC[C@H]3[C@H]([C@@H]1CC[C@@H]2OC(=O)C)CCC4=C3C=CC(=C4)O${three}`;
describe("esters of several acids: the senior acid is the last word, the others are acyloxy groups (P-65.6.3.3.3.2 (2))", () => {
  it.each([
    ["taxol", TAXANE("C(=O)C", "C(=O)[C@@H]([C@H](C6=CC=CC=C6)NC(=O)C7=CC=CC=C7)O"), "4,10beta-bis(acetyloxy)-13alpha-{[(2R,3S)-3-benzamido-2-hydroxy-3-phenylpropanoyl]oxy}-5beta,20-epoxy-1,7beta-dihydroxy-9-oxotax-11-en-2alpha-yl benzoate"],
    ["docetaxel", TAXANE("", "C(=O)[C@@H]([C@H](C6=CC=CC=C6)NC(=O)OC(C)(C)C)O"), "4-(acetyloxy)-13alpha-({(2R,3S)-3-[(tert-butoxycarbonyl)amino]-2-hydroxy-3-phenylpropanoyl}oxy)-5beta,20-epoxy-1,7beta,10beta-trihydroxy-9-oxotax-11-en-2alpha-yl benzoate"],
    ["10-deacetylbaccatin III", TAXANE("", ""), "4-(acetyloxy)-5beta,20-epoxy-1,7beta,10beta,13alpha-tetrahydroxy-9-oxotax-11-en-2alpha-yl benzoate"],
    ["a ring before a chain", ESTRADIOL("C(=O)C5=CC=CC=C5"), "17beta-(acetyloxy)estra-1,3,5(10)-trien-3-yl benzoate"],
    ["the longer chain", ESTRADIOL("C(=O)CC"), "17beta-(acetyloxy)estra-1,3,5(10)-trien-3-yl propanoate"],
    ["two chains as long: not decided", ESTRADIOL("C(=O)C(F)(F)F"), "none"],
  ])("%s", (_, smiles, name) => expect(wrote(smiles)).toBe(signs(name)));
});

// (S at 13a of canadine and R of its mirror image by the sequence rules by hand: N, then the aromatic carbon, then C13; canadine has the 13aS of its parent and bulbocapnine the 6aS, which are not said)
const BERBERINE = "COC1=C(OC)C2=C(C=C3C4=CC5=C(OCO5)C=C4CC[N+]3=C2)C=C1";
describe("methylenedioxy on two neighbours of an alkaloid's aromatic ring, and a nitrogen of the parent with four bonds", () => {
  it.each([
    ["canadine", "COC1=C(C2=C(C[C@H]3C4=CC5=C(C=C4CCN3C2)OCO5)C=C1)OC", "(13aS)-9,10-dimethoxy-2,3-(methylenedioxy)berbine"],
    ["its mirror image", "COC1=C(C2=C(C[C@@H]3C4=CC5=C(C=C4CCN3C2)OCO5)C=C1)OC", "(13aR)-9,10-dimethoxy-2,3-(methylenedioxy)berbine"],
    ["dihydroberberine", "COC1=C(OC)C2=C(C=C3N(CCC4=CC5=C(OCO5)C=C34)C2)C=C1", "9,10-dimethoxy-2,3-(methylenedioxy)-13,13a-didehydroberbine"],
    ["bulbocapnine", "CN1CCC2=CC3=C(C4=C2[C@@H]1CC5=C4C(=C(C=C5)OC)O)OCO3", "10-methoxy-1,2-(methylenedioxy)-6aα-aporphin-11-ol"],
    ["berberine chloride", `${BERBERINE}.[Cl-]`, "9,10-dimethoxy-2,3-(methylenedioxy)-7,8,13,13a-tetradehydroberbin-7-ium chloride"],
    ["the cation alone", BERBERINE, "9,10-dimethoxy-2,3-(methylenedioxy)-7,8,13,13a-tetradehydroberbin-7-ium"],
    ["one drawn from its other end: 13 before 13a", "c1ccc2c[n+]3CCc4cc5OCOc5cc4-c3cc2c1", "2,3-(methylenedioxy)-7,8,13,13a-tetradehydroberbin-7-ium"],
  ])("%s", (_, smiles, name) => expect(wrote(smiles)).toBe(signs(name)));
  it("canadine's hand is read where it is said, too", () => expect(identityOfName("(13aS)-9,10-dimethoxy-2,3-(methylenedioxy)berbine")).toBe(identity(smilesInput("COC1=C(C2=C(C[C@H]3C4=CC5=C(C=C4CCN3C2)OCO5)C=C1)OC")).text));
  it("berberine's older name is read", () => expect(identityOfName("7,8,13,13a-tetradehydro-9,10-dimethoxy-2,3-(methylenedioxy)berbinium chloride")).toBe(identity(smilesInput(`${BERBERINE}.[Cl-]`)).text));
});

/** The hands of these six are their figures' (P-101.2.7, Appendix 3); the names are made by P-101.7 and P-101.6 on the figures' numbers. */
describe("a name on a parent known by its figure", () => {
  const ON_FIGURES: readonly [string, string][] = [
    ["aconitan-1-one", "C1(CC[C@@]2([C@H]3C[C@@H]4[C@@H]5[C@@H]6[C@H]([C@]13C4NC2)C[C@@H](C6)CC5)C)=O"],
    ["1-methylaspidospermidine", "N1([C@@H]2CC[C@]3(CCCN4CC[C@]2(C=2C1=CC=CC2)[C@@H]34)CC)C"],
    ["crinan-6-one", "C1CCC[C@H]2N3C(C4=CC=5OCOC5C=C4[C@]12CC3)=O"],
    ["formosanan-2-one", "N1C([C@@]2([C@H]3N(CC2)C[C@H]2[C@H](C3)C=COC2)C=2C=CC=CC12)=O"],
    ["galanthan-7-one", "C1CC[C@H]2CCN3C(C4=CC=CC=C4[C@H]1[C@H]32)=O"],
    ["trichothec-9-en-8-one", "CC=1C(C[C@@]2([C@]3(CC[C@@H](O[C@@H]2C1)[C@H]3C)C)C)=O"],
  ];
  it.each(ON_FIGURES)("%s", (name, smiles) => expect(wrote(smiles)).toBe(name));
  it.each(ON_FIGURES)("%s is not the mirror image's name", (name, smiles) => {
    const mirrored = smiles.replace(/@@?/g, (at) => (at === "@" ? "@@" : "@"));
    expect(wrote(mirrored)).not.toBe(name);
  });
});
