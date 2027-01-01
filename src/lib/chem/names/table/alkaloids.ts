/**
 * Alkaloids by their own names, each with the name it is read as: the semisystematic one on its parent (P-101.2.7), or the systematic one.
 * Left out, with no name given for them that is sure: atropine (a racemate), galantamine, lycorine, physostigmine, and buprenorphine, whose bridge of two carbons no parent takes.
 */
export const ALKALOIDS: Readonly<Record<string, string>> = {
  morphine: "7,8-didehydro-4,5alpha-epoxy-17-methylmorphinan-3,6alpha-diol",
  codeine: "7,8-didehydro-4,5alpha-epoxy-3-methoxy-17-methylmorphinan-6alpha-ol",
  thebaine: "6,7,8,14-tetradehydro-4,5alpha-epoxy-3,6-dimethoxy-17-methylmorphinan",
  heroin: "7,8-didehydro-4,5alpha-epoxy-17-methylmorphinan-3,6alpha-diyl diacetate",
  oxycodone: "4,5alpha-epoxy-14-hydroxy-3-methoxy-17-methylmorphinan-6-one",
  hydromorphone: "4,5alpha-epoxy-3-hydroxy-17-methylmorphinan-6-one",
  naloxone: "17-allyl-4,5alpha-epoxy-3,14-dihydroxymorphinan-6-one",
  naltrexone: "17-(cyclopropylmethyl)-4,5alpha-epoxy-3,14-dihydroxymorphinan-6-one",
  quinine: "(8alpha,9R)-6'-methoxycinchonan-9-ol",
  quinidine: "(9S)-6'-methoxycinchonan-9-ol",
  cinchonidine: "(8alpha,9R)-cinchonan-9-ol",
  cinchonine: "(9S)-cinchonan-9-ol",
  cocaine: "methyl (1R,2R,3S,5S)-3-(benzoyloxy)-8-methyl-8-azabicyclo[3.2.1]octane-2-carboxylate",
  strychnine: "strychnidin-10-one",
  brucine: "2,3-dimethoxystrychnidin-10-one",
  reserpine: "methyl 11,17alpha-dimethoxy-18beta-[(3,4,5-trimethoxybenzoyl)oxy]-3beta,20alpha-yohimban-16beta-carboxylate",
  yohimbine: "methyl 17alpha-hydroxyyohimban-16alpha-carboxylate",
  "lysergic acid": "9,10-didehydro-6-methylergoline-8beta-carboxylic acid",
  "lysergic acid diethylamide": "9,10-didehydro-N,N-diethyl-6-methylergoline-8beta-carboxamide",
  papaverine: "1-(3,4-dimethoxybenzyl)-6,7-dimethoxyisoquinoline",
  colchicine: "N-[(7S)-1,2,3,10-tetramethoxy-9-oxo-5,6,7,9-tetrahydrobenzo[a]heptalen-7-yl]acetamide",
  camptothecin: "(4S)-4-ethyl-4-hydroxy-1H-pyrano[3',4':6,7]indolizino[1,2-b]quinoline-3,14(4H,12H)-dione",
  tropine: "tropan-3alpha-ol",
  hyoscyamine: "tropan-3alpha-yl (2S)-3-hydroxy-2-phenylpropanoate",
  scopolamine: "6beta,7beta-epoxytropan-3alpha-yl (2S)-3-hydroxy-2-phenylpropanoate",
  "berberine chloride": "7,8,13,13a-tetradehydro-9,10-dimethoxy-2,3-(methylenedioxy)berbinium chloride",
};
/** Without the methyl on the nitrogen (P-101.3.1): "normorphine", "N-normorphine", "17-normorphine", with the nitrogen's number in the parent. */
export const WITHOUT_N_METHYL: Readonly<Record<string, readonly [at: string, name: string]>> = {
  morphine: ["17", "7,8-didehydro-4,5alpha-epoxymorphinan-3,6alpha-diol"],
  codeine: ["17", "7,8-didehydro-4,5alpha-epoxy-3-methoxymorphinan-6alpha-ol"],
  cocaine: ["8", "methyl (1R,2R,3S,5S)-3-(benzoyloxy)-8-azabicyclo[3.2.1]octane-2-carboxylate"],
};

/** How many molecules of a base are on one of an acid, by the acid's anion, the salt that is sold first; of any other acid one, or as many as it has hydrogens. */
export const BASES_ON_ACID: Readonly<Record<string, readonly number[]>> = { sulfate: [2], sulphate: [2], phosphate: [1], tartrate: [2, 1] };
