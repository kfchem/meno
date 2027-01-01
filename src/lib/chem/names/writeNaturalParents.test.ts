/** Names of terpenes and alkaloids written: of each known compound a name on its parent that reads back to it. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { MORE_NATURAL_ANSWERS, NATURAL_ANSWERS, WITHOUT_A_METHYL } from "./naturalAnswers.fixtures";
import { writeClassName } from "./write";

const wrote = (smiles: string) => { const w = writeClassName(smilesInput(smiles)); return "name" in w ? w.name : "none"; };
const signs = (name: string) => name.replace(/alpha/g, "\u03b1").replace(/beta/g, "\u03b2");
/** The same compound said another way: 8 by R and S, "didehydro" next to the parent, ent- before the whole name (P-101.8.1), a hand the parent has left unsaid. */
const WRITTEN_SO: Readonly<Record<string, string>> = {
  "(8alpha,9R)-6'-methoxycinchonan-9-ol": "(8S,9R)-6'-methoxycinchonan-9-ol",
  "(6aR)-aporphine-10,11-diol": "6abeta-aporphine-10,11-diol",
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
