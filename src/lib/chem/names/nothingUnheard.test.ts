import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

// What a name says and the structure cannot hold is not passed over: the name is refused, and the one beside it that says it rightly is read.
const id = (s: string) => identity(smilesInput(s)).text;
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? [] : r.readings.map((x) => id(x.smiles));
};
const is = (rows: readonly (readonly [string, string])[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual([id(smiles)]));
const refused = (names: readonly string[]) => it.each(names)("%s is not read", (name) => expect(read(name)).toEqual([]));

describe("more hydrogens than the ring has places for (P-31.1.4.2.4)", () => {
  refused(["trihydrofuran-2(3H)-one", "pentahydrofuran-2(3H)-one", "hydro-2-aminopurine"]);
  is([
    ["dihydrofuran-2(3H)-one", "O=C1CCCO1"],
    // (those said with the ketone counted too, as it is often written)
    ["tetrahydrofuran-2(3H)-one", "O=C1CCCO1"],
  ]);
});

describe("the ratio after a salt's name", () => {
  refused(["disodium oxalate (1:3)", "disodium sulfate (3:1)", "butan-2-yl acetate (1:3)"]);
  is([
    ["disodium oxalate (2:1)", "[Na+].[Na+].[O-]C(=O)C([O-])=O"],
    ["aluminium sulfate (2:3)", "[Al+3].[Al+3].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-].[O-]S(=O)(=O)[O-]"],
  ]);
});

describe("the acid's hydrogens after an alcohol's name (P-67.1.3.2)", () => {
  // ("dihydrogen" is two hydrogens of one phosphate, no two phosphates; an acetate has none to keep)
  refused(["butane-1,4-diol dihydrogen phosphate", "butane-1,4-diol dihydrogen sulfate", "butan-2-ol hydrogen acetate", "estradiol 17-(hydrogen acetate)"]);
  refused(["D-ribose 5-(trihydrogen phosphate)", "myo-inositol 2-(trihydrogen phosphate)", "quercetin 3-(dihydrogen sulfate)", "sphinganine 1-(dihydrogen phosphocholine)"]);
  is([
    ["cyclohexanol dihydrogen phosphate", "OP(=O)(O)OC1CCCCC1"],
    ["butane-1,4-diol bis(dihydrogen phosphate)", "OP(=O)(O)OCCCCOP(=O)(O)O"],
    ["estradiol 17-(hydrogen sulfate)", "OC1=CC2=C(C=C1)[C@H]1CC[C@]3(C)[C@@H](OS(O)(=O)=O)CC[C@H]3[C@@H]1CC2"],
    ["butane-1,4-diol diacetate", "CC(=O)OCCCCOC(C)=O"],
  ]);
});

describe("the letter of an oxime's double bond has the ketone's place (P-68.3.1.1.2, P-31.1.4.3.4)", () => {
  refused(["(3E)-butan-2-one oxime", "(7Z)-acetophenone oxime", "(3E)-butanal oxime"]);
  is([
    ["(2E)-butan-2-one oxime", "CC/C(C)=N/O"],
    ["(1E)-butanal oxime", "CCC/C=N/O"],
    ["(1E)-2-methylcyclohexanone oxime", "CC1CCCC/C1=N\\O"],
  ]);
});

describe("the double bonds of a sphingoid (P-107.4.3)", () => {
  refused(["sphing-4,4-enine", "(E)-sphinganine", "(E)-phytosphingosine", "(E)-sphinga-4,14-dienine"]);
  is([["(E,Z)-sphinga-4,14-dienine", "OC[C@H](N)[C@H](O)/C=C/CCCCCCCC/C=C\\CCC"]]);
});

it("the capital before a group at the front is the group's hand first, though the whole's sign may be meant", () => {
  const [d, l] = ["N[C@H]1C[C@@H](C)CC[C@@H]1C(C)C", "N[C@@H]1C[C@H](C)CC[C@H]1C(C)C"].map(id);
  expect(read("D-menthylamine")).toEqual([d, l]);
  expect(read("L-menthylamine")).toEqual([l, d]);
});

it("a name whose words are put together and apart by turns comes to an end", () => expect(read("N-ethyl mercaptan")).toEqual([]));
