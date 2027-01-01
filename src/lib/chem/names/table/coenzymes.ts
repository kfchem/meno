/**
 * Coenzymes by the names they are known by, each as its semisystematic name on adenosine or riboflavin's chain (P-105, P-106): what is read is that
 * name, never a structure entered here. They are read and never written. A name says which groups are there and none that is gone: NAD+ has the plus
 * of its nicotinamide and every hydrogen of its diphosphate, as the nucleotides beside it have, and S-adenosyl-L-methionine the one of its sulfur
 * and the whole acid. Which hand that sulfur has the name does not say, and it is left open.
 */
const diphosphate = (group: string) => `5'-[${group} dihydrogen diphosphate]`;
/** Pantetheine as a group by its 4-oxygen, the D-form that pantothenic acid has. */
const PANTETHEINYL = "(3R)-3-hydroxy-2,2-dimethyl-4-oxo-4-({3-oxo-3-[(2-sulfanylethyl)amino]propyl}amino)butyl";
const riboside = (ring: string) => `[(2R,3S,4R,5R)-5-(${ring})-3,4-dihydroxyoxolan-2-yl]methyl`;
const OXIDIZED = riboside("3-carbamoylpyridin-1-ium-1-yl");
const REDUCED = riboside("3-carbamoylpyridin-1(4H)-yl");
const RIBITYL = "(2R,3S,4S)-5-(7,8-dimethyl-2,4-dioxo-3,4-dihydrobenzo[g]pteridin-10(2H)-yl)-2,3,4-trihydroxypentyl";
const ADENOSYL = "[(2S,3S,4R,5R)-5-(6-amino-9H-purin-9-yl)-3,4-dihydroxyoxolan-2-yl]methyl";

const COENZYME_A = `3'-O-phosphonoadenosine ${diphosphate(PANTETHEINYL)}`;
const DEPHOSPHO = `adenosine ${diphosphate(PANTETHEINYL)}`;
const PANTETHEINE = "(2R)-2,4-dihydroxy-3,3-dimethyl-N-{3-oxo-3-[(2-sulfanylethyl)amino]propyl}butanamide";
const PHOSPHOPANTETHEINE = `${PANTETHEINYL} dihydrogen phosphate`;

/** Those with one thiol, which an acyl group said before the name is on. */
export const THIOLS: Readonly<Record<string, string>> = {
  "coenzyme a": COENZYME_A, coa: COENZYME_A, coash: COENZYME_A, "coa-sh": COENZYME_A,
  "dephospho-coenzyme a": DEPHOSPHO, "dephospho-coa": DEPHOSPHO, "3'-dephospho-coenzyme a": DEPHOSPHO, "3'-dephospho-coa": DEPHOSPHO,
  pantetheine: PANTETHEINE, "d-pantetheine": PANTETHEINE, "(r)-pantetheine": PANTETHEINE,
  "pantetheine 4'-phosphate": PHOSPHOPANTETHEINE, "d-pantetheine 4'-phosphate": PHOSPHOPANTETHEINE, "4'-phosphopantetheine": PHOSPHOPANTETHEINE,
};

const PANTOTHENIC = "3-[[(2R)-2,4-dihydroxy-3,3-dimethylbutanoyl]amino]propanoic acid";
/** An adenosyl amino acid by the ways it is written: with its L or without, "adenosyl" with its place or without. */
const on = (atom: string, acid: string, is: string) => Object.fromEntries(["adenosyl-l-", "adenosyl", "(5'-adenosyl)-l-"].map((w) => [`${atom}-${w}${acid}`, is]));
export const COENZYMES: Readonly<Record<string, string>> = {
  ...THIOLS,
  "(r)-pantothenic acid": PANTOTHENIC, "d-pantothenic acid": PANTOTHENIC,
  "nad+": `adenosine ${diphosphate(OXIDIZED)}`, nadh: `adenosine ${diphosphate(REDUCED)}`,
  "nadp+": `2'-O-phosphonoadenosine ${diphosphate(OXIDIZED)}`, nadph: `2'-O-phosphonoadenosine ${diphosphate(REDUCED)}`,
  fad: `adenosine ${diphosphate(RIBITYL)}`, fmn: `${RIBITYL} dihydrogen phosphate`,
  // (with no hand said they are those of the L-amino acids, as everywhere in use)
  ...on("s", "methionine", `[(3S)-3-amino-3-carboxypropyl]{${ADENOSYL}}(methyl)sulfanium`),
  ...on("s", "homocysteine", `(2S)-2-amino-4-({${ADENOSYL}}sulfanyl)butanoic acid`),
  ...on("s", "cysteine", `(2R)-2-amino-3-({${ADENOSYL}}sulfanyl)propanoic acid`),
  ...on("se", "selenomethionine", `[(3S)-3-amino-3-carboxypropyl]{${ADENOSYL}}(methyl)selanium`),
  ...on("se", "selenohomocysteine", `(2S)-2-amino-4-({${ADENOSYL}}selanyl)butanoic acid`),
  "s-adenosylmethioninamine": `(3-aminopropyl){${ADENOSYL}}(methyl)sulfanium`,
};
/** The one that is written, with a group on its sulfur or without: the word the class documents use ("acetyl coenzyme A"). */
export const THIOL_WRITTEN = "coenzyme A";
/** The sulfur a group is on, said before it: "S-acetylcoenzyme A"; and the ends of an acyl group's word and of its acid's ester. */
export const ON_SULFUR = "S-";
export const ACYL_ENDS = /(?:o?yl)$/;
export const ESTER_ENDS = { whole: "ate", between: " hydrogen " } as const;
/** "3-ketooctanoyl", as acyl groups on coenzyme A are said for oxo. */
export const OLDER_OXO = { said: /keto/gi, is: "oxo" } as const;
/** Two acyl groups' words one after another before the one thiol are one group, the first on the second: "benzoyl acetyl-CoA". */
export const ON_NEXT = /(?<=[a-z]yl)[- ](?=(?:acet|form)yl$)/i;
/**
 * Acyl groups whose word alone does not say by which carboxyl group or as what the group is on the thiol, by what they are there: the 4-carboxyl group of
 * citramalic acid and one of the two alike of citric acid.
 */
export const MEANT_ON_THIOL: Readonly<Record<string, string>> = {
  citryl: "3,4-dicarboxy-3-hydroxybutanoyl", citramalyl: "3-carboxy-3-hydroxybutanoyl",
  benzoylformyl: "oxo(phenyl)acetyl", "2-furylformyl": "furan-2-carbonyl", salicyloyl: "2-hydroxybenzoyl", salicoyl: "2-hydroxybenzoyl",
  biotinyl: "5-[(3aS,4S,6aR)-2-oxohexahydro-1H-thieno[3,4-d]imidazol-4-yl]pentanoyl",
};
/** What a group with a sugar in it is read on, as the compound of an element that the sugars' reader does not take for itself there. */
export const BESIDE_SUGAR = { word: "plumbane", el: "Pb" } as const;
