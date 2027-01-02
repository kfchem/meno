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
  refused(["trihydrofuran-2(3H)-one", "pentahydrofuran-2(3H)-one", "pentahydro-2H-pyran", "nonahydro-2H-quinolizine", "hydro-2-aminopurine"]);
  is([
    ["dihydrofuran-2(3H)-one", "O=C1CCCO1"],
    // (those said with the ketone counted too, as it is often written)
    ["tetrahydrofuran-2(3H)-one", "O=C1CCCO1"],
    // (the nitrogen two rings share counted with the carbons, where the name gives no hydrogen of the ring)
    ["decahydroquinolizine", "C1CCN2CCCCC2C1"],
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

describe("two acids on one group of two places (P-16.3.5)", () => {
  refused(["ethylene dichloroacetate", "ethane-1,2-diyl dichloroacetate"]);
  is([["ethylene bis(chloroacetate)", "ClCC(=O)OCCOC(=O)CCl"], ["ethylene diacetate", "CC(=O)OCCOC(C)=O"]]);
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

describe("a name whose letters can be parted in two ways gives both compounds (P-16.5.1)", () => {
  const both = (rows: readonly (readonly [string, readonly string[]])[]) => it.each(rows)("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(id)));
  both([
    ["4-nitrooxyresveratrol", ["Oc1ccc(/C=C/c2cc(O)c(O[N+](=O)[O-])c(O)c2)cc1", "Oc1ccc(/C=C/c2cc(O)c([N+](=O)[O-])c(O)c2)c(O)c1"]],
    ["4-methylthiobenzoic acid", ["CSc1ccc(C(=O)O)cc1", "Cc1ccc(C(=O)S)cc1", "Cc1ccc(C(=S)O)cc1"]],
    ["1,4-diphenylacetylbenzene", ["O=C(Cc1ccccc1)c1ccc(C(=O)Cc2ccccc2)cc1", "CC(=O)c1cc(-c2ccccc2)ccc1-c1ccccc1"]],
    ["dihydrosinapoylphosphane", ["PC(=O)CCc1cc(OC)c(O)c(OC)c1", "P(C(=O)CCc1cc(OC)c(O)c(OC)c1)C(=O)CCc1cc(OC)c(O)c(OC)c1"]],
  ]);
  it("2-chloroacetylsalicylamide", () => expect(read("2-chloroacetylsalicylamide").slice(0, 2)).toEqual(["NC(=O)c1ccccc1OC(=O)CCl", "Oc1ccccc1C(=O)NC(=O)CCl"].map(id)));
  is([["phosphorazidic acid ethyl ester", "CCOP(=O)(O)N=[N+]=[N-]"]]);
});

describe("the place in front of an oxime is the one its ketone has in the name (P-68.3.1.1.2, P-93.4.2.1)", () => {
  const camphor = (o: string) => `CC1(C)C2CCC1(C)/C(=N${o}O)C2`;
  is([
    ["(2E)-camphor oxime", camphor("/")],
    ["(1E)-camphor oxime", camphor("/")],
    ["(2Z)-camphor oxime", camphor("\\")],
    ["(2E)-camphor semicarbazone", "CC1(C)C2CCC1(C)/C(=N/NC(N)=O)C2"],
    ["(2E)-carvone oxime", "CC1=CCC(C(C)=C)C/C1=N\\O"],
    ["(4Z)-flavanone oxime", "O/N=C1/CC(c2ccccc2)Oc2ccccc21"],
    ["(2E)-butanone oxime", "CC/C(C)=N/O"],
    ["(2E)-3-methylbutanone oxime", "CC(C)/C(C)=N/O"],
    ["(1E)-3-methylbutanone oxime", "CC(C)/C(C)=N/O"],
    ["(2E)-2-butanone oxime", "CC/C(C)=N/O"],
    // (the place chooses between the two ketones the name may mean)
    ["(2E)-4-methylpentanone oxime", "CC(C)C/C(C)=N/O"],
    ["(6E)-6-oxoheptanoic acid oxime", "C/C(CCCCC(=O)O)=N\\O"],
  ]);
  it("menthone's ketone is 3 of p-menthane, 1 of its systematic name", () => {
    expect(read("(3E)-menthone oxime")).toHaveLength(2);
    expect(read("(3E)-menthone oxime")).toEqual(read("(1E)-menthone oxime"));
  });
  refused([
    "(3E)-camphor oxime", "(2E)-menthone oxime", "(3E)-carvone oxime", "(3Z)-flavanone oxime", "(1E)-2-butanone oxime", "(3E)-butanone oxime",
    "(3E)-3-methylbutanone oxime", "(4E)-4-methylpentanone oxime", "(3E)-3-bromocamphor oxime", "(1E)-cholestan-3-one oxime", "(2E)-2-chlorocyclohexanone oxime", "(2E)-acetone oxime",
  ]);
});

describe("primes that only keep a group's numbers apart are no more than the name has parts for (P-16.5.1.1)", () => {
  is([
    ["2-(indol-3'-yl)ethanol", "OCCc1c[nH]c2ccccc12"],
    ["2-(indol-3''-yl)ethanol", "OCCc1c[nH]c2ccccc12"],
    ["1',2'-dihexadecanoylglycerol", "CCCCCCCCCCCCCCCC(=O)OCC(CO)OC(=O)CCCCCCCCCCCCCCC"],
  ]);
  refused([
    "2-(indol-3''''-yl)ethanol", "1''''-hexadecanoylglycerol", "1',2-dihexadecanoylglycerol", "1-hexadecanoyl-2'-octadecanoyl-sn-glycero-3-phosphocholine",
    "1-acetyl-2-[(4Z,7''Z)-deca-4,7-dienoyl]-sn-glycerol", "1,2-dihexadecanoyl-sn-glycero-3-phospho-(1''''-sn-glycerol)",
  ]);
});

describe("a ratio has the cations first and the anions after them, as many as the words say (P-65.6.2)", () => {
  is([
    ["tripotassium phosphate (3:1)", "[K+].[K+].[K+].[O-]P(=O)([O-])[O-]"],
    ["calcium diacetate (1:2)", "[Ca+2].CC(=O)[O-].CC(=O)[O-]"],
    // (after an acid and its metal the acid is first)
    ["phosphoric acid tripotassium salt (1:3)", "[K+].[K+].[K+].[O-]P(=O)([O-])[O-]"],
  ]);
  refused(["tripotassium phosphate (1:3)", "disodium oxalate (1:2)", "calcium diacetate (2:1)", "bis(trimethylammonium) sulfate (1:2)"]);
});

describe("thio and seleno before an acid's word are the acid's (P-65.1.5)", () => {
  const acids = (group: string, x: string) => [`${group}c1ccc(C(=O)[${x}H])cc1`, `${group}c1ccc(C(=[${x}])O)cc1`];
  it.each([
    ["4-chlorothiobenzoic acid", acids("Cl", "S")],
    ["4-nitrothiobenzoic acid", acids("[O-][N+](=O)", "S")],
    ["4-chloroselenobenzoic acid", acids("Cl", "Se")],
    ["4-methylselenobenzoic acid", ["C[Se]c1ccc(C(=O)O)cc1", ...acids("C", "Se")]],
    ["4-methylbenzene-1-carboselenoic acid", acids("C", "Se")],
    ["hexaneselenoic acid", ["CCCCCC(=O)[SeH]", "CCCCCC(=[Se])O"]],
  ] as const)("%s", (name, smiles) => expect(read(name)).toEqual(smiles.map(id)));
  is([
    ["hexaneselenoic Se-acid", "CCCCCC(=O)[SeH]"],
    ["thiobenzoic S-acid", "O=C(S)c1ccccc1"],
    ["4-(chlorothio)benzoic acid", "OC(=O)c1ccc(SCl)cc1"],
  ]);
  refused(["4-chlorothiobenzaldehyde", "chlorothioacetic acid", "aminothioacetic acid", "methyl 4-chlorothiobenzoate", "4-cyanothiobenzaldehyde"]);
});

describe("the sign of a rotation stands before a compound that can have one (P-91.2.1)", () => {
  refused(["(+)-benzene", "(-)-acetic acid", "(+)-glycine", "(+)-cis-1,2-dimethylcyclopropane", "(+-)-4-methylphenol"]);
  it("says why", () => {
    const r = readName("(+)-butane");
    expect("stopped" in r && r.stopped.said).toBe("(+) says which of two mirror images is meant, and this compound is its own.");
  });
  it.each(["(+)-butan-2-ol", "(+)-1,3-dimethylallene", "(+)-hexahelicene", "(+)-methyl phenyl sulfoxide", "(+)-1,1'-binaphthalene-2,2'-diol", "(+)-3-methylcyclohexanone"])("%s", (name) => expect(read(name)).not.toEqual([]));
});

describe("every place in a name is heard: with a place no compound has it is another name or none", () => {
  it.each([
    "4-chloro-2-methylphenol", "(2E,4E)-hexa-2,4-dienoic acid", "(2R,3S)-3-aminobutan-2-ol", "2,3-dihydro-1H-indol-5-ol", "N-(4-chlorophenyl)acetamide",
    "bicyclo[2.2.1]hept-5-en-2-one", "spiro[4.5]decan-6-one", "17beta-hydroxyandrost-4-en-3-one", "4-O-beta-D-galactopyranosyl-D-glucose", "adenosine 5'-phosphate",
    "1D-myo-inositol 1,4,5-trisphosphate", "sphing-4-enine", "1-hexadecanoyl-sn-glycero-3-phosphocholine", "3',4'-dimethoxyflavone", "quercetin 3-sulfate",
    "pyridine-2,6-dicarboxylic acid", "4H-chromen-4-one", "1-methylpyridin-1-ium chloride", "ethane-1,2-diol 1-acetate", "(2E)-butan-2-one oxime",
    "N2-acetyl-L-lysine", "thieno[2,3-b]pyridine", "4,4'-bipyridine", "2-(pyridin-3-yl)ethanol", "9H-purin-6-amine",
  ])("%s", (name) => {
    const was = read(name);
    expect(was).not.toEqual([]);
    for (const m of name.matchAll(/(?<![\d.[])\d+(?![\d.\]])/g)) {
      const now = read(name.slice(0, m.index!) + "97" + name.slice(m.index! + m[0].length));
      expect(now.length ? now.some((x) => was.includes(x)) : false, `${m[0]} at ${m.index}`).toBe(false);
    }
  });
});
