/** Names that are right and not said to be the preferred ones, where the preferred name multiplies like parents about one group that is not symmetrical (P-15.3.3.1, P-51.3.1). Structures made for this file. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import type { IdentityInput } from "../identity";
import { writeNames } from "./write";

const written = (smiles: string) => {
  const w = writeNames(smilesInput(smiles) as IdentityInput);
  return "names" in w ? w.names.map((n) => [n.name, n.preferred]) : [w.none];
};

it.each([
  // the two phenyl groups on one chain, though the ring with fluorine has more on it
  ["Fc1ccc(cc1)C(C)(c1ccccc1)Cc1ccccc1", "1,1'-[2-(4-fluorophenyl)propane-1,2-diyl]dibenzene"],
  // each held by a like arm on one ring, a chain or a chain and an oxygen (P-51.3.1)
  ["Clc1ccc(CCc2cc(F)ccc2CCc2ccc(Cl)cc2)cc1", "1,1'-[(4-fluoro-1,2-phenylene)di(ethane-2,1-diyl)]bis(4-chlorobenzene)"],
  ["Clc1ccc(COc2ccc(C)c(OCc3ccc(Cl)cc3)c2)cc1", "1,1'-[(4-methyl-1,3-phenylene)bis(oxymethylene)]bis(4-chlorobenzene)"],
  // about one carbon with four arms, which no name of the text multiplies (P-51.3.2.1)
  ["Clc1ccc(CC(Cc2ccc(Cl)cc2)(Cc2ccc(Cl)cc2)Cc2ccc(Cl)cc2)cc1", "1,1',1'',1'''-[methanetetrayltetrakis(methylene)]tetrakis(4-chlorobenzene)"],
])("%s is not said to be preferred", (smiles, name) => expect(written(smiles)).toEqual([[name, false]]));

// (P-45.6.2: a multiplicative name says like configurations in like units, a substitutive one says unlike ones)
it.each([
  ["O=C(O)[C@@H](C)O[C@@H](C)C(=O)O", "(2R)-2-[(1S)-1-carboxyethoxy]propanoic acid", true],
  ["O=C(O)[C@@H](C)S[C@@H](C)C(=O)O", "(2R)-2-{[(1S)-1-carboxyethyl]sulfanyl}propanoic acid", true],
  ["O=C(O)[C@@H](C)c1cccc([C@@H](C)C(=O)O)c1", "(2R)-2-{3-[(1S)-1-carboxyethyl]phenyl}propanoic acid", true],
  // the hand of one is not drawn, and a third part beside two with like hands: neither is settled there
  ["O=C(O)[C@@H](C)OC(C)C(=O)O", "(2R)-2-(1-carboxyethoxy)propanoic acid", false],
  ["O=C(O)[C@@H](C)N([C@@H](C)C(=O)O)[C@H](C)C(=O)O", "(2R,2'R)-2,2'-{[(1S)-1-carboxyethyl]azanediyl}dipropanoic acid", false],
])("%s: like parents whose hands are not alike", (smiles, name, preferred) => expect(written(smiles)).toEqual([[name, preferred]]));

describe("what keeps its claim", () => {
  it.each([
    // like parents with like hands about one atom
    ["O=C(O)[C@@H](C)O[C@H](C)C(=O)O", "(2R,2'R)-2,2'-oxydipropanoic acid"],
    // like parents about one group whose two places differ (P-15.3.3.1)
    ["CC(Cc1ccc(F)cc1)c1ccc(F)cc1", "1,1'-(propane-1,2-diyl)bis(4-fluorobenzene)"],
    ["OC(=O)CCCCc1cccnc1CCCCC(=O)O", "5,5'-(pyridine-2,3-diyl)di(pentanoic acid)"],
    // parts that are not alike
    ["Fc1ccc(cc1)CCCc1ccccc1", "1-fluoro-4-(3-phenylpropyl)benzene"],
    // like rings on a senior ring, which is the parent (P-44.2.1)
    ["Clc1ccc(CCc2cccnc2CCc2ccc(Cl)cc2)cc1", "2,3-bis[2-(4-chlorophenyl)ethyl]pyridine"],
    // like rings whose arms are not alike
    ["Clc1ccc(COc2ccc(C)c(CCc3ccc(Cl)cc3)c2)cc1", "2-[2-(4-chlorophenyl)ethyl]-4-[(4-chlorophenyl)methoxy]-1-methylbenzene"],
    // the chain between them has the ending, so the rings are groups on it
    ["OC(CC(C)c1ccccc1)c1ccccc1", "1,3-diphenylbutan-1-ol"],
  ])("%s", (smiles, name) => expect(written(smiles)).toEqual([[name, true]]));
});
