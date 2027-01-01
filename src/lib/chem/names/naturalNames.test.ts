import { describe, expect, it } from "vitest";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Each known name beside the systematic name of its compound, written down before the reader was asked. */
const SAME: [known: string, systematic: string][] = [
  ["geraniol", "(2E)-3,7-dimethylocta-2,6-dien-1-ol"],
  ["nerol", "(2Z)-3,7-dimethylocta-2,6-dien-1-ol"],
  ["(E)-geraniol", "(2E)-3,7-dimethylocta-2,6-dien-1-ol"],
  ["geranial", "(2E)-3,7-dimethylocta-2,6-dienal"],
  ["neral", "(2Z)-3,7-dimethylocta-2,6-dienal"],
  ["citral", "3,7-dimethylocta-2,6-dienal"],
  ["geranyl acetate", "(2E)-3,7-dimethylocta-2,6-dien-1-yl acetate"],
  ["neryl acetate", "(2Z)-3,7-dimethylocta-2,6-dien-1-yl acetate"],
  ["geranyl bromide", "(2E)-1-bromo-3,7-dimethylocta-2,6-diene"],
  ["8-hydroxygeraniol", "(6E)-2,6-dimethylocta-2,6-diene-1,8-diol"],
  ["(R)-citronellol", "(3R)-3,7-dimethyloct-6-en-1-ol"],
  ["(+)-citronellal", "(3R)-3,7-dimethyloct-6-enal"],
  ["citronellyl acetate", "3,7-dimethyloct-6-en-1-yl acetate"],
  ["(S)-citronellyl bromide", "(3S)-1-bromo-3,7-dimethyloct-6-ene"],
  ["linalool", "3,7-dimethylocta-1,6-dien-3-ol"],
  ["(R)-linalool", "(3R)-3,7-dimethylocta-1,6-dien-3-ol"],
  ["(-)-linalool", "(3R)-3,7-dimethylocta-1,6-dien-3-ol"],
  ["(R)-(-)-linalool", "(3R)-3,7-dimethylocta-1,6-dien-3-ol"],
  ["linalyl acetate", "3,7-dimethylocta-1,6-dien-3-yl acetate"],
  ["farnesol", "3,7,11-trimethyldodeca-2,6,10-trien-1-ol"],
  ["(2E,6E)-farnesol", "(2E,6E)-3,7,11-trimethyldodeca-2,6,10-trien-1-ol"],
  ["(E,E)-farnesol", "(2E,6E)-3,7,11-trimethyldodeca-2,6,10-trien-1-ol"],
  ["(2Z,6E)-farnesol", "(2Z,6E)-3,7,11-trimethyldodeca-2,6,10-trien-1-ol"],
  ["trans-nerolidol", "(6E)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["(+)-nerolidol", "(3S)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["(-)-nerolidol", "(3R)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["(+)-trans-nerolidol", "(3S,6E)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["trans-(-)-nerolidol", "(3R,6E)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["(-)-cis-nerolidol", "(3R,6Z)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["(3S,6E)-nerolidol", "(3S,6E)-3,7,11-trimethyldodeca-1,6,10-trien-3-ol"],
  ["geranylgeraniol", "(2E,6E,10E)-3,7,11,15-tetramethylhexadeca-2,6,10,14-tetraen-1-ol"],
  ["geranylgeranyl bromide", "(2E,6E,10E)-1-bromo-3,7,11,15-tetramethylhexadeca-2,6,10,14-tetraene"],
  ["phytol", "(2E,7R,11R)-3,7,11,15-tetramethylhexadec-2-en-1-ol"],
  ["squalene", "(6E,10E,14E,18E)-2,6,10,15,19,23-hexamethyltetracosa-2,6,10,14,18,22-hexaene"],
  ["lycopene", "(6E,8E,10E,12E,14E,16E,18E,20E,22E,24E,26E)-2,6,10,14,19,23,27,31-octamethyldotriaconta-2,6,8,10,12,14,16,18,20,22,24,26,30-tridecaene"],
  ["myrcene", "7-methyl-3-methylideneocta-1,6-diene"],
  ["retinol", "(2E,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraen-1-ol"],
  ["retinal", "(2E,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenal"],
  ["11-cis-retinal", "(2E,4Z,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenal"],
  ["all-trans-retinoic acid", "(2E,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenoic acid"],
  ["9-cis-retinoic acid", "(2E,4E,6Z,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenoic acid"],
  ["13-cis-retinoic acid", "(2Z,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenoic acid"],
  ["methyl retinoate", "methyl (2E,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraenoate"],
  ["retinyl acetate", "(2E,4E,6E,8E)-3,7-dimethyl-9-(2,6,6-trimethylcyclohex-1-en-1-yl)nona-2,4,6,8-tetraen-1-yl acetate"],
  ["beta-carotene", "1,3,3-trimethyl-2-[(1E,3E,5E,7E,9E,11E,13E,15E,17E)-3,7,12,16-tetramethyl-18-(2,6,6-trimethylcyclohex-1-en-1-yl)octadeca-1,3,5,7,9,11,13,15,17-nonaen-1-yl]cyclohex-1-ene"],
  ["limonene", "1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["(R)-limonene", "(4R)-1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["d-limonene", "(4R)-1-methyl-4-(prop-1-en-2-yl)cyclohex-1-ene"],
  ["(-)-carvone", "(5R)-2-methyl-5-(prop-1-en-2-yl)cyclohex-2-en-1-one"],
  ["(S)-(+)-carvone", "(5S)-2-methyl-5-(prop-1-en-2-yl)cyclohex-2-en-1-one"],
  ["(-)-menthol", "(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["L-menthol", "(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["(1R,2S,5R)-(-)-menthol", "(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["(\u2212)-menthyl chloroformate", "(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexyl chloroformate"],
  ["(E,E)-farnesyl bromide", "(2E,6E)-1-bromo-3,7,11-trimethyldodeca-2,6,10-triene"],
  ["(+)-neomenthol", "(1S,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["(-)-menthone", "(2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-one"],
  ["(+)-isomenthone", "(2R,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-one"],
  ["(R)-(+)-pulegone", "(5R)-5-methyl-2-(propan-2-ylidene)cyclohexan-1-one"],
  ["(S)-\u03b1-terpineol", "2-[(1S)-4-methylcyclohex-3-en-1-yl]propan-2-ol"],
  ["(-)-terpinen-4-ol", "(1R)-4-methyl-1-(propan-2-yl)cyclohex-3-en-1-ol"],
  ["gamma-terpinene", "1-methyl-4-(propan-2-yl)cyclohexa-1,4-diene"],
  ["terpinolene", "1-methyl-4-(propan-2-ylidene)cyclohex-1-ene"],
  ["carvacrol", "2-methyl-5-(propan-2-yl)phenol"],
  ["1,8-cineole", "1,3,3-trimethyl-2-oxabicyclo[2.2.2]octane"],
  ["eucalyptol", "1,3,3-trimethyl-2-oxabicyclo[2.2.2]octane"],
  ["alpha-pinene", "2,6,6-trimethylbicyclo[3.1.1]hept-2-ene"],
  ["(+)-alpha-pinene", "(1R,5R)-2,6,6-trimethylbicyclo[3.1.1]hept-2-ene"],
  ["(-)-\u03b2-pinene", "(1S,5S)-6,6-dimethyl-2-methylidenebicyclo[3.1.1]heptane"],
  ["(+)-camphene", "(1R,4S)-2,2-dimethyl-3-methylidenebicyclo[2.2.1]heptane"],
  ["(+)-camphor", "(1R,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"],
  ["camphor", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-one"],
  ["(-)-fenchone", "(1R,4S)-1,3,3-trimethylbicyclo[2.2.1]heptan-2-one"],
  ["(-)-borneol", "(1S,2R,4S)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-ol"],
  ["(-)-isoborneol", "(1R,2R,4R)-1,7,7-trimethylbicyclo[2.2.1]heptan-2-ol"],
  ["(R)-muscone", "(3R)-3-methylcyclopentadecan-1-one"],
  ["cis-jasmone", "3-methyl-2-[(2Z)-pent-2-en-1-yl]cyclopent-2-en-1-one"],
  ["(S)-nicotine", "3-[(2S)-1-methylpyrrolidin-2-yl]pyridine"],
  ["(-)-nicotine", "3-[(2S)-1-methylpyrrolidin-2-yl]pyridine"],
  ["papaverine", "1-[(3,4-dimethoxyphenyl)methyl]-6,7-dimethoxyisoquinoline"],
  ["caffeine", "1,3,7-trimethyl-3,7-dihydro-1H-purine-2,6-dione"],
  ["theophylline", "1,3-dimethyl-3,7-dihydro-1H-purine-2,6-dione"],
  ["theobromine", "3,7-dimethyl-3,7-dihydro-1H-purine-2,6-dione"],
  ["8-chlorotheophylline", "8-chloro-1,3-dimethyl-3,7-dihydro-1H-purine-2,6-dione"],
  ["(-)-ephedrine", "(1R,2S)-2-(methylamino)-1-phenylpropan-1-ol"],
  ["(+)-pseudoephedrine", "(1S,2S)-2-(methylamino)-1-phenylpropan-1-ol"],
  ["L-adrenaline", "4-[(1R)-1-hydroxy-2-(methylamino)ethyl]benzene-1,2-diol"],
  ["(R)-norepinephrine", "4-[(1R)-2-amino-1-hydroxyethyl]benzene-1,2-diol"],
  ["dopamine", "4-(2-aminoethyl)benzene-1,2-diol"],
  ["serotonin", "3-(2-aminoethyl)-1H-indol-5-ol"],
  ["N,N-dimethyltryptamine", "2-(1H-indol-3-yl)-N,N-dimethylethan-1-amine"],
  ["5-methoxytryptamine", "2-(5-methoxy-1H-indol-3-yl)ethan-1-amine"],
  ["melatonin", "N-[2-(5-methoxy-1H-indol-3-yl)ethyl]acetamide"],
  ["histamine", "2-(1H-imidazol-4-yl)ethan-1-amine"],
  ["cinnamaldehyde", "(2E)-3-phenylprop-2-enal"],
  ["eugenol", "2-methoxy-4-(prop-2-en-1-yl)phenol"],
  ["trans-anethole", "1-methoxy-4-[(1E)-prop-1-en-1-yl]benzene"],
  ["safrole", "5-(prop-2-en-1-yl)-2H-1,3-benzodioxole"],
  ["piperonal", "2H-1,3-benzodioxole-5-carbaldehyde"],
];

describe("terpenes, bases and scents by the names they are known by (P-101.1)", () => {
  it.each(SAME)("%s is %s", (known, systematic) => {
    const answer = read(systematic);
    expect(answer).toHaveLength(1);
    expect(Array.isArray(answer)).toBe(true);
    expect(read(known)).toEqual(answer);
  });

  it("says that a name is several compounds where a letter is left out", () => {
    for (const name of ["pinene", "terpineol", "terpinene"]) expect(read(name)).toMatch(/does not say one compound/);
  });

  it("gives no hand by a sign where the name's own is not settled, and refuses two that are not one", () => {
    expect(read("(-)-citronellyl bromide")).toEqual(read("1-bromo-3,7-dimethyloct-6-ene"));
    expect(read("(+)-2-methylbutan-1-ol")).toEqual(read("2-methylbutan-1-ol"));
    expect(read("(+)-butan-2-ol")).toEqual(read("butan-2-ol"));
    expect(read("(\u00b1)-menthol")).toEqual(read("rac-(1R,2S,5R)-5-methyl-2-(propan-2-yl)cyclohexan-1-ol"));
    for (const name of ["(S)-(-)-linalool", "(1S,2R,5S)-(-)-menthol", "(2Z)-geraniol"]) expect(typeof read(name), name).toBe("string");
  });
});

/**
 * A word whose centres stand to each other in one way, and the systematic name of the one met in nature without its descriptors, which are beside it.
 * The four menthols are the four arrangements of one formula.
 */
const TWO_HANDS: [word: string, met: string, systematic: string][] = [
  ["menthol", "1R,2S,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["neomenthol", "1S,2S,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["isomenthol", "1S,2R,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["neoisomenthol", "1R,2R,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-ol"],
  ["8-phenylmenthol", "1R,2S,5R", "5-methyl-2-(2-phenylpropan-2-yl)cyclohexan-1-ol"],
  ["menthyl acetate", "1R,2S,5R", "5-methyl-2-(propan-2-yl)cyclohexyl acetate"],
  ["menthone", "2S,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-one"],
  ["isomenthone", "2R,5R", "5-methyl-2-(propan-2-yl)cyclohexan-1-one"],
  ["isopulegol", "1R,2S,5R", "5-methyl-2-(prop-1-en-2-yl)cyclohexan-1-ol"],
  ["borneol", "1R,2S,4R", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-ol"],
  ["isoborneol", "1R,2R,4R", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-ol"],
  ["bornyl acetate", "1R,2S,4R", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-yl acetate"],
  ["isobornyl acetate", "1R,2R,4R", "1,7,7-trimethylbicyclo[2.2.1]heptan-2-yl acetate"],
  ["ephedrine", "1R,2S", "2-(methylamino)-1-phenylpropan-1-ol"],
  ["pseudoephedrine", "1S,2S", "2-(methylamino)-1-phenylpropan-1-ol"],
  ["N-methylephedrine", "1R,2S", "2-(dimethylamino)-1-phenylpropan-1-ol"],
  ["catechin", "2R,3S", "2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["epicatechin", "2R,3R", "2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["gallocatechin", "2R,3S", "2-(3,4,5-trihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["epigallocatechin", "2R,3R", "2-(3,4,5-trihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["taxifolin", "2R,3R", "2-(3,4-dihydroxyphenyl)-3,5,7-trihydroxy-2,3-dihydro-4H-chromen-4-one"],
];

describe("a word whose centres stand to each other in one way", () => {
  const mirror = (hand: string) => hand.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"));

  it.each(TWO_HANDS)("%s is the one met in nature, %s, and then its mirror image", (word, met, systematic) => {
    const hands = [met, mirror(met)].map((hand) => read(`(${hand})-${systematic}`));
    expect(hands.map((h) => Array.isArray(h) && h.length)).toEqual([1, 1]);
    expect(read(word)).toEqual(hands.flat());
  });

  it("is the one that a sign, R and S or one centre alone says, and racemic where that is said", () => {
    const [met, other] = read("ephedrine");
    for (const name of ["(-)-ephedrine", "(1R,2S)-ephedrine", "(2S)-ephedrine"]) expect(read(name), name).toEqual([met]);
    for (const name of ["(+)-ephedrine", "(1S,2R)-ephedrine", "(1S)-ephedrine"]) expect(read(name), name).toEqual([other]);
    expect(read("(\u00b1)-ephedrine")).toEqual(read("rac-(1R,2S)-2-(methylamino)-1-phenylpropan-1-ol"));
  });

  it("is not read with the configuration of another word", () => {
    for (const name of ["(1S,2S)-ephedrine", "(1S,2S,5R)-menthol", "(2R,3R)-catechin", "(2R,3S)-epicatechin"]) expect(typeof read(name), name).toBe("string");
  });
});
