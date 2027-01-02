import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { writeName } from "./write";

// The names are worked out by hand, by the rule at each.
const written = (smiles: string) => writeName(smilesInput(smiles));

describe("a name whose parent the rules choose otherwise", () => {
  it.each([
    ["a condensed urea is a diamide of 2-imidodicarbonic acid (P-66.1.6.1.4)", "N-carbamoyl-N'-methylurea", "CNC(=O)NC(N)=O"],
    ["a longer one (P-66.1.6.1.4)", "N,N'-dicarbamoylurea", "NC(=O)NC(=O)NC(N)=O"],
    ["an ester of a selenoic acid (P-65.6.3.3)", "1-(ethylselanyl)-1-oxopropane", "CC[Se]C(=O)CC"],
    ["the same with the ring as the parent", "(propanoylselanyl)benzene", "CCC(=O)[Se]c1ccccc1"],
    ["a carbon with O and N by double bonds, no suffix in its name (P-41)", "imino(oxo)methane", "N=C=O"],
    ["four units in the chain, the phosphorus one of them (P-51.4.1)", null, "OC(=O)CCC(=O)NCP(=O)(O)OCC(=O)NCC"],
    ["four oxygens in one chain (P-51.4.1.1)", "2-{2-[2-(2-propoxyethoxy)ethoxy]ethoxy}ethan-1-ol", "CCCOCCOCCOCCOCCO"],
    ["a sphinganine (P-107.4.3.1)", "2-aminododecane-1,3-diol", "CCCCCCCCCC(O)C(N)CO"],
    ["a sugar drawn with a hydrogen of its own (P-102.1.2)", "3,4,5-trihydroxypentanal", "[H]C(=O)CC(O)C(O)CO"],
    ["a sugar with a branch (P-102.5.6.3.1)", "2,3,4-trihydroxy-3-methylpentanal", "CC(O)C(C)(O)C(O)C=O"],
    ["a ketose with a branch (P-102.5.6.3.1)", "1,3,4,5-tetrahydroxy-3-methylpentan-2-one", "OCC(=O)C(C)(O)C(O)CO"],
    ["a deoxy sugar with a branch where the OH is gone (P-102.5.6.3.2)", "3,4,5-trihydroxy-2-methylpentanal", "CC(C=O)C(O)C(O)CO"],
    ["a deoxy sugar with two carbons bare (P-102.1.2.2)", "3,4,5-trihydroxyhexanal", "CC(O)C(O)C(O)CC=O"],
    ["a sugar's alcohol with a branch (P-102.5.6.5)", "2-methylbutane-1,2,3,4-tetrol", "OCC(C)(O)C(O)CO"],
    ["a sugar's acid with a branch (P-102.5.6.6)", "2,3,4,5-tetrahydroxy-2-methylpentanoic acid", "OC(=O)C(C)(O)C(O)C(O)CO"],
    ["an acid of a ketose (P-102.5.6.6.3)", "4,5-dihydroxy-2-oxopentanoic acid", "OCC(O)CC(=O)C(=O)O"],
    ["a sugar's alcohol with both ends bare (P-102.5.3)", "hexane-2,3,4,5-tetrol", "CC(O)C(O)C(O)C(C)O"],
    ["an ester of oxalic acid (P-65.1.1.1)", "dimethyl ethanedioate", "COC(=O)C(=O)OC"],
  ])("%s: not said to be preferred", (_, name, smiles) => expect(written(smiles)).toMatchObject(name ? { name, preferred: false } : { preferred: false }));

  it.each([
    ["P-66.1.1.3.1.1, an amide is senior to urea", "N-(carbamoylcarbamoyl)propanamide", "CCC(=O)NC(=O)NC(N)=O"],
    ["P-65.6.3.3, sulfur in the ester", "S-ethyl propanethioate", "CCSC(=O)CC"],
    ["P-61.8, an isocyanate", "1-isocyanatopropane", "CCCN=C=O"],
    ["P-51.4.1, three units", "3-{[ethoxy(hydroxy)phosphoryl]methoxy}propanoic acid", "CCOP(=O)(O)COCCC(=O)O"],
    ["P-51.4.1.1, three oxygens, the alcohol's own not one of them", "2-[2-(2-propoxyethoxy)ethoxy]ethan-1-ol", "CCCOCCOCCOCCO"],
    ["P-51.4.1.1, the ester's and the phosphate's own are no units", "ethyl (diethoxyphosphoryl)acetate", "CCOC(=O)CP(=O)(OCC)OCC"],
    ["P-51.4.1.1, -OO- is one unit, and here the acid's own", "di-tert-butyl pentanediperoxoate", "CC(C)(C)OOC(=O)CCCC(=O)OOC(C)(C)C"],
    ["P-102.1.2, a chain of three is no sugar's with a name of its own", "2,3-dihydroxy-2-(hydroxymethyl)propanal", "O=CC(O)(CO)CO"],
    ["P-65.1.2.2.1, two OH and no more", "2,3-dihydroxybutanedioic acid", "OC(=O)C(O)C(O)C(=O)O"],
    ["P-65.1.2.4, one oxo group", "3-oxobutanoic acid", "CC(=O)CC(=O)O"],
    ["P-102.1.2, an O on every other carbon only", "3,5,7-trihydroxyoctanal", "CC(O)CC(O)CC(O)CC=O"],
    ["P-31.1.4.3.1, a ring of carbon", "3,4,5-trihydroxycyclohexan-1-one", "OC1CC(=O)CC(O)C1O"],
    ["P-31.1.4.3.1, a ring of carbon between two CH2OH", "1,2-bis(hydroxymethyl)cyclohexane-1,2-diol", "OCC1(O)CCCCC1(O)CO"],
    ["P-41, an alcohol is senior to an amine", "2-aminododecan-1-ol", "CCCCCCCCCCC(N)CO"],
  ])("%s: %s", (_, name, smiles) => expect(written(smiles)).toEqual({ name, preferred: true }));
});
