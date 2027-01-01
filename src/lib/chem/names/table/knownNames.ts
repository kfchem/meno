/**
 * Natural products and their drugs by the names on their bottles (P-101.1), each as the semisystematic name on its parent, or the systematic one where
 * no parent takes it: what is read is that name, never a structure entered here. Steroids with their groups and esters stand in ./steroidNames.
 */
const LUPENE = "lup-20(29)-en";
const acylated = (acyl: string) => `(2S,5R,6R)-3,3-dimethyl-7-oxo-6-[${acyl}]-4-thia-1-azabicyclo[3.2.0]heptane-2-carboxylic acid`;
const side13 = (amine: string) => `(2R,3S)-3-${amine}-2-hydroxy-3-phenylpropanoate`;
const taxene = (at: string, ester: string, ten = "4,10beta-bis(acetyloxy)-", free = "1,7beta-di") => `2alpha-(benzoyloxy)-${ten}5beta,20-epoxy-${free}hydroxy-9-oxotax-11-en-${at}-yl ${ester}`;

export const KNOWN_NAMES: Readonly<Record<string, string>> = {
  ethinylestradiol: "19-nor-17alpha-pregna-1,3,5(10)-trien-20-yne-3,17-diol",
  methyltestosterone: "17beta-hydroxy-17alpha-methylandrost-4-en-3-one",
  norethisterone: "17-hydroxy-19-nor-17alpha-pregn-4-en-20-yn-3-one",
  levonorgestrel: "13-ethyl-17-hydroxy-18,19-dinor-17alpha-pregn-4-en-20-yn-3-one",
  digitoxigenin: "3beta,14-dihydroxy-5beta-card-20(22)-enolide",
  digoxigenin: "3beta,12beta,14-trihydroxy-5beta-card-20(22)-enolide",
  bufalin: "3beta,14beta-dihydroxy-5beta-bufa-20,22-dienolide",
  diosgenin: "(25R)-spirost-5-en-3beta-ol",
  lupeol: `${LUPENE}-3beta-ol`,
  betulin: `${LUPENE}e-3beta,28-diol`,
  "betulinic acid": `3beta-hydroxy${LUPENE}-28-oic acid`,
  "beta-amyrin": "olean-12-en-3beta-ol",
  erythrodiol: "olean-12-ene-3beta,28-diol",
  "oleanolic acid": "3beta-hydroxyolean-12-en-28-oic acid",
  "alpha-amyrin": "urs-12-en-3beta-ol",
  uvaol: "urs-12-ene-3beta,28-diol",
  "ursolic acid": "3beta-hydroxyurs-12-en-28-oic acid",
  "glycyrrhetinic acid": "3beta-hydroxy-11-oxoolean-12-en-30-oic acid",
  "abietic acid": "abieta-7,13-dien-18-oic acid",
  "dehydroabietic acid": "abieta-8,11,13-trien-18-oic acid",
  "baccatin iii": "4,10beta-bis(acetyloxy)-5beta,20-epoxy-1,7beta,13alpha-trihydroxy-9-oxotax-11-en-2alpha-yl benzoate",
  paclitaxel: taxene("13alpha", side13("benzamido")),
  docetaxel: taxene("13alpha", side13("[(tert-butoxycarbonyl)amino]"), "4-(acetyloxy)-", "1,7beta,10beta-tri"),
  oxymorphone: "4,5alpha-epoxy-3,14-dihydroxy-17-methylmorphinan-6-one",
  hydrocodone: "4,5alpha-epoxy-3-methoxy-17-methylmorphinan-6-one",
  dihydrocodeine: "4,5alpha-epoxy-3-methoxy-17-methylmorphinan-6alpha-ol",
  ecgonine: "(1R,2R,3S,5S)-3-hydroxy-8-methyl-8-azabicyclo[3.2.1]octane-2-carboxylic acid",
  benzoylecgonine: "(1R,2R,3S,5S)-3-(benzoyloxy)-8-methyl-8-azabicyclo[3.2.1]octane-2-carboxylic acid",
  "6-aminopenicillanic acid": "(2S,5R,6R)-6-amino-3,3-dimethyl-7-oxo-4-thia-1-azabicyclo[3.2.0]heptane-2-carboxylic acid",
  "penicillin g": acylated("(phenylacetyl)amino"),
  "penicillin v": acylated("(phenoxyacetyl)amino"),
  ampicillin: acylated("[(2R)-2-amino-2-phenylacetyl]amino"),
  amoxicillin: acylated("[(2R)-2-amino-2-(4-hydroxyphenyl)acetyl]amino"),
  cephalexin: "(6R,7R)-7-[[(2R)-2-amino-2-phenylacetyl]amino]-3-methyl-8-oxo-5-thia-1-azabicyclo[4.2.0]oct-2-ene-2-carboxylic acid",
  "prostaglandin e1": "7-[(1R,2R,3R)-3-hydroxy-2-[(1E,3S)-3-hydroxyoct-1-en-1-yl]-5-oxocyclopentyl]heptanoic acid",
  "prostaglandin e2": "(5Z)-7-[(1R,2R,3R)-3-hydroxy-2-[(1E,3S)-3-hydroxyoct-1-en-1-yl]-5-oxocyclopentyl]hept-5-enoic acid",
  "prostaglandin f2alpha": "(5Z)-7-[(1R,2R,3R,5S)-3,5-dihydroxy-2-[(1E,3S)-3-hydroxyoct-1-en-1-yl]cyclopentyl]hept-5-enoic acid",
  acyclovir: "2-amino-9-[(2-hydroxyethoxy)methyl]-1,9-dihydro-6H-purin-6-one",
  fisetin: "3,3',4',7-tetrahydroxyflavone",
  baicalein: "5,6,7-trihydroxyflavone",
  formononetin: "7-hydroxy-4'-methoxyisoflavone",
  "biochanin a": "5,7-dihydroxy-4'-methoxyisoflavone",
  isorhamnetin: "3,4',5,7-tetrahydroxy-3'-methoxyflavone",
};
/** Other names of one and the same compound. */
export const KNOWN_TOO: Readonly<Record<string, string>> = {
  ethynylestradiol: "ethinylestradiol", norethindrone: "norethisterone", taxol: "paclitaxel", taxotere: "docetaxel", aciclovir: "acyclovir", cefalexin: "cephalexin", amoxycillin: "amoxicillin", benzylpenicillin: "penicillin g", phenoxymethylpenicillin: "penicillin v", "6-apa": "6-aminopenicillanic acid",
  pge1: "prostaglandin e1", alprostadil: "prostaglandin e1", pge2: "prostaglandin e2", dinoprostone: "prostaglandin e2", pgf2alpha: "prostaglandin f2alpha", dinoprost: "prostaglandin f2alpha", "18beta-glycyrrhetinic acid": "glycyrrhetinic acid", enoxolone: "glycyrrhetinic acid",
};
