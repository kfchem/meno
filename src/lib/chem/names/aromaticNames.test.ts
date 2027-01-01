import { describe, expect, it } from "vitest";
import { readName } from "./read";

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said;
};

/** Each known name beside the systematic name of its compound, written down before the reader was asked. */
const SAME: [known: string, systematic: string][] = [
  ["flavone", "2-phenyl-4H-chromen-4-one"],
  ["3',4'-dimethoxyflavone", "2-(3,4-dimethoxyphenyl)-4H-chromen-4-one"],
  ["2'-chloroflavone", "2-(2-chlorophenyl)-4H-chromen-4-one"],
  ["5,7-dihydroxyflavone", "5,7-dihydroxy-2-phenyl-4H-chromen-4-one"],
  ["3-hydroxyflavone", "3-hydroxy-2-phenyl-4H-chromen-4-one"],
  ["6-bromo-8-methylflavone", "6-bromo-8-methyl-2-phenyl-4H-chromen-4-one"],
  ["isoflavone", "3-phenyl-4H-chromen-4-one"],
  ["4',7-dimethoxyisoflavone", "7-methoxy-3-(4-methoxyphenyl)-4H-chromen-4-one"],
  ["2-methyl-5-hydroxyisoflavone", "5-hydroxy-2-methyl-3-phenyl-4H-chromen-4-one"],
  ["flavanone", "2-phenyl-2,3-dihydro-4H-chromen-4-one"],
  ["(S)-flavanone", "(2S)-2-phenyl-2,3-dihydro-4H-chromen-4-one"],
  ["(2R,3R)-3-hydroxyflavanone", "(2R,3R)-3-hydroxy-2-phenyl-2,3-dihydro-4H-chromen-4-one"],
  ["flavan", "2-phenyl-3,4-dihydro-2H-chromene"],
  ["4'-hydroxy-7-methoxyflavan", "4-(7-methoxy-3,4-dihydro-2H-chromen-2-yl)phenol"],
  ["(2R,3S)-flavan-3-ol", "(2R,3S)-2-phenyl-3,4-dihydro-2H-chromen-3-ol"],
  ["chalcone", "(2E)-1,3-diphenylprop-2-en-1-one"],
  ["2',4'-dihydroxy-3,3'-dimethoxychalcone", "(2E)-1-(2,4-dihydroxy-3-methoxyphenyl)-3-(3-methoxyphenyl)prop-2-en-1-one"],
  ["2'-hydroxychalcone", "(2E)-1-(2-hydroxyphenyl)-3-phenylprop-2-en-1-one"],
  ["4-chlorochalcone", "(2E)-3-(4-chlorophenyl)-1-phenylprop-2-en-1-one"],
  ["trans-chalcone", "(2E)-1,3-diphenylprop-2-en-1-one"],
  ["cis-chalcone", "(2Z)-1,3-diphenylprop-2-en-1-one"],
  ["(Z)-chalcone", "(2Z)-1,3-diphenylprop-2-en-1-one"],
  ["aurone", "2-benzylidene-1-benzofuran-3(2H)-one"],
  ["(Z)-aurone", "(2Z)-2-benzylidene-1-benzofuran-3(2H)-one"],
  ["(Z)-4'-chloro-6-hydroxyaurone", "(2Z)-2-[(4-chlorophenyl)methylidene]-6-hydroxy-1-benzofuran-3(2H)-one"],
  ["4-methoxyaurone", "2-benzylidene-4-methoxy-1-benzofuran-3(2H)-one"],
  ["coumarin", "2H-chromen-2-one"],
  ["7-amino-4-methylcoumarin", "7-amino-4-methyl-2H-chromen-2-one"],
  ["isocoumarin", "1H-isochromen-1-one"],
  ["3-phenylisocoumarin", "3-phenyl-1H-isochromen-1-one"],
  ["6,8-dihydroxy-3-methylisocoumarin", "6,8-dihydroxy-3-methyl-1H-isochromen-1-one"],
  ["chromone", "4H-chromen-4-one"],
  ["3-formylchromone", "4-oxo-4H-chromene-3-carbaldehyde"],
  ["2-methyl-7-hydroxychromone", "7-hydroxy-2-methyl-4H-chromen-4-one"],
  ["xanthone", "9H-xanthen-9-one"],
  ["1,3-dihydroxy-6-methoxyxanthone", "1,3-dihydroxy-6-methoxy-9H-xanthen-9-one"],
  ["4,5-dimethylxanthone", "4,5-dimethyl-9H-xanthen-9-one"],
  ["acridone", "acridin-9(10H)-one"],
  ["N-methylacridone", "10-methylacridin-9(10H)-one"],
  ["10-methylacridone", "10-methylacridin-9(10H)-one"],
  ["2-chloro-6-nitroacridone", "2-chloro-6-nitroacridin-9(10H)-one"],
  ["stilbene", "1,2-diphenylethene"],
  ["trans-stilbene", "[(E)-2-phenylethenyl]benzene"],
  ["cis-stilbene", "[(Z)-2-phenylethenyl]benzene"],
  ["(E)-4-methoxy-4'-nitrostilbene", "1-methoxy-4-[(E)-2-(4-nitrophenyl)ethenyl]benzene"],
  ["\u03b1-methylstilbene", "1,2-diphenylprop-1-ene"],
  ["quercetin", "2-(3,4-dihydroxyphenyl)-3,5,7-trihydroxy-4H-chromen-4-one"],
  ["kaempferol", "3,5,7-trihydroxy-2-(4-hydroxyphenyl)-4H-chromen-4-one"],
  ["luteolin", "2-(3,4-dihydroxyphenyl)-5,7-dihydroxy-4H-chromen-4-one"],
  ["apigenin", "5,7-dihydroxy-2-(4-hydroxyphenyl)-4H-chromen-4-one"],
  ["chrysin", "5,7-dihydroxy-2-phenyl-4H-chromen-4-one"],
  ["myricetin", "3,5,7-trihydroxy-2-(3,4,5-trihydroxyphenyl)-4H-chromen-4-one"],
  ["galangin", "3,5,7-trihydroxy-2-phenyl-4H-chromen-4-one"],
  ["naringenin", "5,7-dihydroxy-2-(4-hydroxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["(S)-naringenin", "(2S)-5,7-dihydroxy-2-(4-hydroxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["(-)-naringenin", "(2S)-5,7-dihydroxy-2-(4-hydroxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["hesperetin", "5,7-dihydroxy-2-(3-hydroxy-4-methoxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["(-)-hesperetin", "(2S)-5,7-dihydroxy-2-(3-hydroxy-4-methoxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["taxifolin", "2-(3,4-dihydroxyphenyl)-3,5,7-trihydroxy-2,3-dihydro-4H-chromen-4-one"],
  ["(+)-taxifolin", "(2R,3R)-2-(3,4-dihydroxyphenyl)-3,5,7-trihydroxy-2,3-dihydro-4H-chromen-4-one"],
  ["(+)-catechin", "(2R,3S)-2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["(-)-catechin", "(2S,3R)-2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["(-)-epicatechin", "(2R,3R)-2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["catechin", "2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,5,7-triol"],
  ["genistein", "5,7-dihydroxy-3-(4-hydroxyphenyl)-4H-chromen-4-one"],
  ["daidzein", "7-hydroxy-3-(4-hydroxyphenyl)-4H-chromen-4-one"],
  ["8-bromochrysin", "8-bromo-5,7-dihydroxy-2-phenyl-4H-chromen-4-one"],
  ["resveratrol", "5-[(E)-2-(4-hydroxyphenyl)ethenyl]benzene-1,3-diol"],
  ["trans-resveratrol", "5-[(E)-2-(4-hydroxyphenyl)ethenyl]benzene-1,3-diol"],
  ["cis-resveratrol", "5-[(Z)-2-(4-hydroxyphenyl)ethenyl]benzene-1,3-diol"],
  ["curcumin", "(1E,6E)-1,7-bis(4-hydroxy-3-methoxyphenyl)hepta-1,6-diene-3,5-dione"],
  ["capsaicin", "(6E)-N-[(4-hydroxy-3-methoxyphenyl)methyl]-8-methylnon-6-enamide"],
  ["piperine", "(2E,4E)-5-(2H-1,3-benzodioxol-5-yl)-1-(piperidin-1-yl)penta-2,4-dien-1-one"],
  ["umbelliferone", "7-hydroxy-2H-chromen-2-one"],
  ["4-methylumbelliferone", "7-hydroxy-4-methyl-2H-chromen-2-one"],
  ["scopoletin", "7-hydroxy-6-methoxy-2H-chromen-2-one"],
  ["psoralen", "7H-furo[3,2-g]chromen-7-one"],
  ["5-methoxypsoralen", "4-methoxy-7H-furo[3,2-g]chromen-7-one"],
  ["8-methoxypsoralen", "9-methoxy-7H-furo[3,2-g]chromen-7-one"],
  ["4,5',8-trimethylpsoralen", "2,5,9-trimethyl-7H-furo[3,2-g]chromen-7-one"],
  ["estragole", "1-methoxy-4-(prop-2-en-1-yl)benzene"],
  ["isopulegol", "5-methyl-2-(prop-1-en-2-yl)cyclohexan-1-ol"],
  ["(-)-isopulegol", "(1R,2S,5R)-5-methyl-2-(prop-1-en-2-yl)cyclohexan-1-ol"],
  ["perillyl alcohol", "[4-(prop-1-en-2-yl)cyclohex-1-en-1-yl]methanol"],
  ["(S)-perillyl alcohol", "[(4S)-4-(prop-1-en-2-yl)cyclohex-1-en-1-yl]methanol"],
  ["(-)-perillyl alcohol", "[(4S)-4-(prop-1-en-2-yl)cyclohex-1-en-1-yl]methanol"],
  ["perillyl acetate", "[4-(prop-1-en-2-yl)cyclohex-1-en-1-yl]methyl acetate"],
  ["perillaldehyde", "4-(prop-1-en-2-yl)cyclohex-1-ene-1-carbaldehyde"],
  ["(S)-(-)-perillaldehyde", "(4S)-4-(prop-1-en-2-yl)cyclohex-1-ene-1-carbaldehyde"],
  ["alpha-thujone", "(1S,4R,5R)-4-methyl-1-(propan-2-yl)bicyclo[3.1.0]hexan-3-one"],
  ["(-)-\u03b1-thujone", "(1S,4R,5R)-4-methyl-1-(propan-2-yl)bicyclo[3.1.0]hexan-3-one"],
  ["beta-thujone", "(1S,4S,5R)-4-methyl-1-(propan-2-yl)bicyclo[3.1.0]hexan-3-one"],
  ["(+)-\u03b2-thujone", "(1S,4S,5R)-4-methyl-1-(propan-2-yl)bicyclo[3.1.0]hexan-3-one"],
  ["3-O-methylquercetin", "2-(3,4-dihydroxyphenyl)-5,7-dihydroxy-3-methoxy-4H-chromen-4-one"],
  ["quercetin 3-O-\u03b2-D-glucopyranoside", "3-(\u03b2-D-glucopyranosyloxy)-2-(3,4-dihydroxyphenyl)-5,7-dihydroxy-4H-chromen-4-one"],
  ["apigenin 7-O-\u03b2-D-glucopyranoside", "7-(\u03b2-D-glucopyranosyloxy)-5-hydroxy-2-(4-hydroxyphenyl)-4H-chromen-4-one"],
  ["(S)-naringenin 7-O-\u03b2-D-glucopyranoside", "(2S)-7-(\u03b2-D-glucopyranosyloxy)-5-hydroxy-2-(4-hydroxyphenyl)-2,3-dihydro-4H-chromen-4-one"],
  ["luteolin 4'-O-\u03b2-D-glucopyranoside", "2-[4-(\u03b2-D-glucopyranosyloxy)-3-hydroxyphenyl]-5,7-dihydroxy-4H-chromen-4-one"],
  ["(+)-catechin 5-O-\u03b2-D-glucopyranoside", "(2R,3S)-5-(\u03b2-D-glucopyranosyloxy)-2-(3,4-dihydroxyphenyl)-3,4-dihydro-2H-chromene-3,7-diol"],
  ["amphetamine", "1-phenylpropan-2-amine"],
  ["(S)-amphetamine", "(2S)-1-phenylpropan-2-amine"],
  ["(+)-amphetamine", "(2S)-1-phenylpropan-2-amine"],
  ["4-fluoroamphetamine", "1-(4-fluorophenyl)propan-2-amine"],
  ["methamphetamine", "N-methyl-1-phenylpropan-2-amine"],
  ["(+)-methamphetamine", "(2S)-N-methyl-1-phenylpropan-2-amine"],
  ["mescaline", "2-(3,4,5-trimethoxyphenyl)ethan-1-amine"],
  ["tyramine", "4-(2-aminoethyl)phenol"],
  ["3-methoxytyramine", "4-(2-aminoethyl)-2-methoxyphenol"],
  ["N-methyltyramine", "4-[2-(methylamino)ethyl]phenol"],
  ["phenethylamine", "2-phenylethan-1-amine"],
  ["3,4-dimethoxyphenethylamine", "2-(3,4-dimethoxyphenyl)ethan-1-amine"],
  ["synephrine", "4-[1-hydroxy-2-(methylamino)ethyl]phenol"],
  ["(-)-synephrine", "4-[(1R)-1-hydroxy-2-(methylamino)ethyl]phenol"],
  ["psilocin", "3-[2-(dimethylamino)ethyl]-1H-indol-4-ol"],
  ["psilocybin", "3-[2-(dimethylamino)ethyl]-1H-indol-4-yl dihydrogen phosphate"],
];

describe("aromatic natural products by the names they are known by (P-64.2.1.1, P-101.1)", () => {
  it.each(SAME)("%s is %s", (known, systematic) => {
    const answer = read(systematic);
    expect(Array.isArray(answer), String(answer)).toBe(true);
    expect(answer).toHaveLength(1);
    expect(read(known)).toEqual(answer);
  });

  it("joins a sugar by the place after the phenol's name, with a hyphen for the space too", () => {
    expect(read("quercetin-3-O-\u03b2-D-glucopyranoside")).toEqual(read("quercetin 3-O-\u03b2-D-glucopyranoside"));
    expect(read("quercetin-3-O-glucoside")).toEqual([read("quercetin 3-O-D-glucoside"), read("quercetin 3-O-L-glucoside")].flat());
    for (const name of ["chrysin 3-O-\u03b2-D-glucopyranoside", "flavone 7-O-\u03b2-D-glucopyranoside"]) expect(typeof read(name), name).toBe("string");
  });

  it("puts nothing where there is no room, and never turns a hand that the name has", () => {
    for (const name of ["4-hydroxyflavone", "1-methylflavone", "7'-chloroflavone", "3-methylquercetin", "10-methylxanthone", "thujone", "(2S,3R)-(+)-catechin"]) expect(typeof read(name), name).toBe("string");
  });
});
