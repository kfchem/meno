import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const ids = (all: readonly string[]) => all.map((s) => identity(smilesInput(s)).text).sort();
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity).sort();
};
const groups = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.input.groups?.map((g) => `${g.kind} ${g.atoms.length}`).join());
};

// Worked by hand: L-tartaric acid is (2R,3R), D- (2S,3S), the meso acid (2R,3S); L-lactic and L-malic acid are S, L-mandelic acid too
const L_TARTARIC = "OC(=O)[C@H](O)[C@@H](O)C(=O)O";
const D_TARTARIC = "OC(=O)[C@@H](O)[C@H](O)C(=O)O";
const MESO_TARTARIC = "OC(=O)[C@H](O)[C@H](O)C(=O)O";
// (menthol's ring: oxygen on C1, the isopropyl group on C2, the methyl group on C5)
const MENTHYL = (group: string) => [`CC(C)[C@@H]1CC[C@@H](C)C[C@H]1${group}`, `CC(C)[C@H]1CC[C@H](C)C[C@@H]1${group}`];

describe("a sign that says the hand", () => {
  it.each<[string, string]>([
    ["(+)-tartaric acid", L_TARTARIC],
    ["(-)-tartaric acid", D_TARTARIC],
    ["(\u2212)-tartaric acid", D_TARTARIC],
    ["(+)-lactic acid", "C[C@H](O)C(=O)O"],
    ["(-)-malic acid", "OC(=O)C[C@H](O)C(=O)O"],
    ["(+)-malic acid", "OC(=O)C[C@@H](O)C(=O)O"],
    ["L-malic acid", "OC(=O)C[C@H](O)C(=O)O"],
    ["(-)-mandelic acid", "OC(=O)[C@H](O)c1ccccc1"],
    ["(+)-alanine", "C[C@H](N)C(=O)O"],
    ["(-)-alanine", "C[C@@H](N)C(=O)O"],
    ["(-)-proline", "OC(=O)[C@@H]1CCCN1"],
    ["(+)-glutamic acid", "OC(=O)CC[C@H](N)C(=O)O"],
    ["(-)-phenylalanine", "OC(=O)[C@@H](N)Cc1ccccc1"],
    // the esters by their own signs: (+) of tartaric acid's, (-) of lactic acid's L form
    ["(+)-diethyl tartrate", "CCOC(=O)[C@H](O)[C@@H](O)C(=O)OCC"],
    ["diethyl (+)-tartrate", "CCOC(=O)[C@H](O)[C@@H](O)C(=O)OCC"],
    ["diethyl L-(+)-tartrate", "CCOC(=O)[C@H](O)[C@@H](O)C(=O)OCC"],
    ["(-)-ethyl lactate", "CCOC(=O)[C@H](C)O"],
    ["ethyl L-(-)-lactate", "CCOC(=O)[C@H](C)O"],
    ["(S)-(+)-lactic acid", "C[C@H](O)C(=O)O"],
    ["(+)-(2R,3R)-tartaric acid", L_TARTARIC],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(ids([smiles])));

  it("gives L-sorbose, the one that is met, before its mirror image, and by its sign", () => {
    const first = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings[0].identity; };
    // (L-sorbose, its open chain: (3S,4R,5S), by hand)
    expect(first("sorbose")).toBe(first("L-sorbose"));
    expect(read("(-)-sorbose")).toEqual(read("L-sorbose"));
    expect(read("L-sorbose")).toContain(ids(["OCC(=O)[C@@H](O)[C@H](O)[C@@H](O)CO"])[0]);
  });

  it("decides nothing where the compound's own sign is not known, or is another in acid", () => {
    expect(read("(-)-leucine")).toEqual(ids(["CC(C)CC(N)C(=O)O"]));
    expect(read("(+)-butan-2-ol")).toEqual(ids(["CCC(C)O"]));
    expect(read("L-(-)-leucine")).toEqual(ids(["CC(C)C[C@H](N)C(=O)O"]));
  });

  it.each([
    ["(R)-(+)-lactic acid", 'Letters and sign do not go together: "(R)-lactic acid" is the (-) one.'],
    ["(-)-(2R,3R)-tartaric acid", 'Letters and sign do not go together: "(2R,3R)-tartaric acid" is the (+) one.'],
    ["diethyl D-(+)-tartrate", 'Hand and sign do not go together: "diethyl D-tartrate" is the (-) one.'],
    ["(S)-(-)-linalool", "R and S at one centre do not go together: the one says the other arrangement than the other does."],
  ])("says what contradicts in %s", (name, said) => expect(read(name)).toBe(said));
});

describe("the sign of an ester is its own, not its alcohol's", () => {
  it("is read where that ester's is known", () => {
    expect(read("(-)-menthyl acetate")).toEqual(ids([MENTHYL("OC(C)=O")[0]]));
    expect(read("(-)-menthyl chloride")).toEqual(ids([MENTHYL("Cl")[0]]));
    expect(read("(-)-bornyl acetate")).toEqual(read("(1S,2R,4S)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-yl acetate"));
    expect(read("(+)-bornyl acetate")).toEqual(read("(1R,2S,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-yl acetate"));
    expect(read("(-)-linalyl acetate")).toEqual(read("(3R)-3,7-dimethylocta-1,6-dien-3-yl acetate"));
  });

  it("leaves both hands elsewhere", () => {
    for (const sign of ["(-)-", "l-", ""]) expect(read(`${sign}menthyl acetoacetate`)).toEqual(ids(MENTHYL("OC(=O)CC(C)=O")));
    expect(read("(-)-isobornyl acetate")).toEqual(read("isobornyl acetate"));
    expect(read("(-)-bornyl chloride")).toHaveLength(2);
    expect(read("(-)-linalyl butyrate")).toEqual(read("linalyl butyrate"));
  });

  it("is the group's inside a name", () => expect(read("methyl (-)-menthyl carbonate")).toEqual(ids([MENTHYL("OC(=O)OC")[0]])));
});

describe("both hands, and the form that is its own mirror image", () => {
  it.each(["DL-", "D,L-", "dl-", "d,l-", "rac-", "(\u00b1)-", "(+-)-", "(+/-)-"])("reads %s alike before acids", (word) => {
    expect(groups(`${word}tartaric acid`)).toEqual(["and 2"]);
    expect(groups(`${word}lactic acid`)).toEqual(["and 1"]);
    expect(read(`${word}alanine`)).toEqual(read("DL-alanine"));
    expect(read(`${word}malic acid`)).toEqual(read("rac-(2R)-2-hydroxybutanedioic acid"));
    expect(read(`diethyl ${word}tartrate`)).toEqual(read("diethyl rac-(2R,3R)-2,3-dihydroxybutanedioate"));
    expect(read(`${word}menthol`)).toEqual(read("rac-(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"));
  });

  it.each<[string, string]>([
    ["meso-tartaric acid", MESO_TARTARIC],
    ["diethyl meso-tartrate", "CCOC(=O)[C@H](O)[C@H](O)C(=O)OCC"],
    ["meso-(2R,3S)-tartaric acid", MESO_TARTARIC],
    ["meso-2,3-dibromobutane", "C[C@H](Br)[C@H](Br)C"],
    ["meso-1,2-dimethylcyclohexane", "C[C@H]1CCCC[C@H]1C"],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(ids([smiles])));

  it("gives (1R,2S) of two centres alike by their systematic names", () => {
    expect(read("meso-1,2-diphenylethane-1,2-diol")).toEqual(read("(1R,2S)-1,2-diphenylethane-1,2-diol"));
    expect(read("meso-butane-2,3-diol")).toEqual(read("(2R,3S)-butane-2,3-diol"));
    expect(read("meso-2,4-dibromopentane")).toEqual(read("(2R,4S)-2,4-dibromopentane"));
  });

  it.each([
    ["meso-butan-2-ol", '"butan-2-ol" has no arrangement with R and S centres that is its own mirror image, so "meso" is not read here.'],
    ["meso-2-bromo-3-chlorobutane", '"2-bromo-3-chlorobutane" has no arrangement with R and S centres that is its own mirror image, so "meso" is not read here.'],
    ["meso-(2R,3R)-tartaric acid", '"(2R,3R)-tartaric acid" has no arrangement with R and S centres that is its own mirror image, so "meso" is not read here.'],
    ["meso-2,3,4-trihydroxypentanedioic acid", '"2,3,4-trihydroxypentanedioic acid" can be meso in 2 ways, and "meso" does not say which: R and S at the places do.'],
  ])("refuses %s", (name, said) => expect(read(name)).toBe(said));
});

/** (+)-Pseudoephedrine is (1S,2S) and (-)-ephedrine (1R,2S), whichever capital is written beside the sign. */
describe("a capital beside a sign that settles the compound", () => {
  it.each([
    ["L-(+)-pseudoephedrine", "C[C@H](NC)[C@@H](O)c1ccccc1"],
    ["L-(+)-pseudoephedrine hydrochloride", "C[C@H](NC)[C@@H](O)c1ccccc1.Cl"],
    ["D-(-)-pseudoephedrine", "C[C@@H](NC)[C@H](O)c1ccccc1"],
    ["D-(-)-ephedrine", "C[C@H](NC)[C@H](O)c1ccccc1"],
    ["L-(-)-ephedrine", "C[C@H](NC)[C@H](O)c1ccccc1"],
    ["L-(+)-tartaric acid", L_TARTARIC],
  ])("reads %s", (name, smiles) => expect(read(name)).toEqual(ids([smiles])));
});

describe("a sign before a word that has hands of its own", () => {
  const order = (name: string) => {
    const r = readName(name);
    return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
  };
  const mirror = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));
  // (testosterone by hand: 8R,9S,10R,13S,14S,17S, as its class's figure has it)
  const TESTOSTERONE = "C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O";
  it("gives the word's own first and its mirror image, where the sign is not known to be that compound's", () => {
    for (const name of ["(+)-testosterone butanoate", "(-)-testosterone butanoate"]) expect(order(name), name).toEqual([TESTOSTERONE, mirror(TESTOSTERONE)].map((s) => identity(smilesInput(`${s}C(=O)CCC`)).text));
    for (const name of ["(+)-3-ethoxymorphinan", "(-)-10-methoxyaporphine"]) {
      const plain = order(name.slice(4));
      expect([plain.length, order(name).length, order(name)[0] === plain[0]], name).toEqual([1, 2, true]);
    }
  });
  it("leaves alone what says its hands, what has none, and what the sign settles", () => {
    for (const name of ["(+)-(2R)-butan-2-ol", "(-)-17beta-hydroxyestr-4-en-3-one", "(+)-butan-2-ol", "(-)-camphor", "(+)-limonene"]) expect(order(name), name).toHaveLength(1);
  });
});

// (P-103.1.3.1 has D and L as capitals; the small letters were the sense of rotation)
describe("small d- and l-", () => {
  const all = (name: string) => { const r = readName(name); return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity); };
  it.each([["l-tyrosine", "L-tyrosine"], ["l-proline", "L-proline"], ["d-glucose", "D-glucose"], ["l-malic acid", "L-malic acid"]])("%s: the sign and the hand are of one compound", (small, capital) => expect(all(small)).toEqual(all(capital)));
  it.each(["l-alanine", "d-fructose", "d-lactic acid"])("%s is refused: they are of two", (name) => expect(all(name)).toContain("old sign of rotation"));
  // (two signs, by the solvent: not known)
  it("l-leucine is refused", () => expect(readName("l-leucine")).toHaveProperty("stopped"));
});
