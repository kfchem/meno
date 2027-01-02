import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

// The names are worked out by hand, by the rule at each.
describe("of two parents alike but for their groups", () => {
  it.each([
    ["P-45.2.1, two groups on N against one more on the ring", "4-[(4-amino-3-methylphenyl)methyl]-N,N-dimethylaniline", "CN(C)c1ccc(Cc2ccc(N)c(C)c2)cc1"],
    ["P-45.2.2, N lower than a number", "4-[(4-amino-3-methylphenyl)methyl]-N-methylaniline", "CNc1ccc(Cc2ccc(N)c(C)c2)cc1"],
    ["P-45.2.2, of an amide too", "4-(4-carbamoyl-2-methylphenoxy)-N-methylbenzamide", "CNC(=O)c1ccc(Oc2ccc(C(N)=O)cc2C)cc1"],
    ["P-44.4.1.10.1, the double bonds before the number of groups", "2-methyl-4-(2-methylprop-2-en-1-yl)hepta-1,5-diene", "CC(=C)CC(CC(C)=C)C=CC"],
    ["P-44.4.1.8, the ending's place before the number of groups", "4-(3-hydroxy-2,2-dimethylbutoxy)butan-1-ol", "CC(O)C(C)(C)COCCCCO"],
    ["P-62.2.4.1.2, the chain's numbers before those raised on N", "N5,2-dimethylpentane-1,5-diamine", "CC(CCCNC)CN"],
  ])("%s: %s", (_, name, smiles) => expect(writeName(smilesInput(smiles))).toEqual({ name, preferred: true }));
});
