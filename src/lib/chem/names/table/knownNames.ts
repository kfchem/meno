/**
 * Natural products and their drugs by the names on their bottles (P-101.1), each as the semisystematic name on its parent, or the systematic one where
 * no parent takes it: what is read is that name, never a structure entered here. Steroids with their groups and esters stand in ./steroidNames.
 */
import { GROUPS, MANY, STEROID_ACIDS } from "./steroidNames";

const LUPENE = "lup-20(29)-en";
const acylated = (acyl: string) => `(2S,5R,6R)-3,3-dimethyl-7-oxo-6-[${acyl}]-4-thia-1-azabicyclo[3.2.0]heptane-2-carboxylic acid`;
const side13 = (amine: string) => `(2R,3S)-3-${amine}-2-hydroxy-3-phenylpropanoate`;
const taxene = (at: string, ester: string, ten = "4,10beta-bis(acetyloxy)-", free = "1,7beta-di") => `2alpha-(benzoyloxy)-${ten}5beta,20-epoxy-${free}hydroxy-9-oxotax-11-en-${at}-yl ${ester}`;

/** A bile acid's amide with glycine or taurine, by the acid's own OH groups. */
const conjugates = Object.fromEntries(
  Object.entries(STEROID_ACIDS).flatMap(([acid, { hydroxy }]) => {
    const acyl = `${hydroxy.join(",")}-${MANY[hydroxy.length]}${GROUPS.oh}-24-oxo-5beta-cholan-24-yl`;
    return [[`glyco${acid}ic acid`, `N-(${acyl})glycine`], [`tauro${acid}ic acid`, `2-[(${acyl})amino]ethane-1-sulfonic acid`]];
  }),
);
const tocopherol = (methyls: string, many: string) => `(2R)-2,${methyls}-${many}methyl-2-[(4R,8R)-4,8,12-trimethyltridecyl]-3,4-dihydro-2H-1-benzopyran-6-ol`;
const rhamnosyl = (at: string) => `[${at}-O-(alpha-L-rhamnopyranosyl)-beta-D-glucopyranosyl]oxy`;
const THIAMINE = "3-[(4-amino-2-methylpyrimidin-5-yl)methyl]-5-(2-hydroxyethyl)-4-methyl-1,3-thiazol-3-ium";
const thyronine = (iodine: string) => `O-(4-hydroxy-${iodine}phenyl)-3,5-diiodo-L-tyrosine`;

export const KNOWN_NAMES: Readonly<Record<string, string>> = {
  ethinylestradiol: "19-nor-17alpha-pregna-1,3,5(10)-trien-20-yne-3,17-diol",
  methyltestosterone: "17beta-hydroxy-17alpha-methylandrost-4-en-3-one",
  norethisterone: "17-hydroxy-19-nor-17alpha-pregn-4-en-20-yn-3-one",
  levonorgestrel: "13-ethyl-17-hydroxy-18,19-dinor-17alpha-pregn-4-en-20-yn-3-one",
  digitoxigenin: "3beta,14-dihydroxy-5beta-card-20(22)-enolide",
  digoxigenin: "3beta,12beta,14-trihydroxy-5beta-card-20(22)-enolide",
  bufalin: "3beta,14-dihydroxy-5beta-bufa-20,22-dienolide",
  diosgenin: "(25R)-spirost-5-en-3beta-ol",
  lupeol: `${LUPENE}-3beta-ol`,
  humulene: "(1E,4E,8E)-humula-1(11),4,8-triene", caryophyllene: "(3E,8S,9R)-caryophylla-3,7(15)-diene",
  "caryophyllene oxide": "(1R,4R,6R,10S)-4,12,12-trimethyl-9-methylidene-5-oxatricyclo[8.2.0.0^{4,6}]dodecane",
  dithianon: "5,10-dioxo-5,10-dihydronaphtho[2,3-b][1,4]dithiine-2,3-dicarbonitrile",
  propylthiouracil: "6-propyl-2-thiouracil", methylthiouracil: "6-methyl-2-thiouracil",
  selenocysteine: "2-amino-3-selanylpropanoic acid", "l-selenocysteine": "(2R)-2-amino-3-selanylpropanoic acid",
  methylselenocysteine: "2-amino-3-(methylselanyl)propanoic acid", "l-methylselenocysteine": "(2R)-2-amino-3-(methylselanyl)propanoic acid",
  selenomethionine: "2-amino-4-(methylselanyl)butanoic acid", "l-selenomethionine": "(2S)-2-amino-4-(methylselanyl)butanoic acid",
  borazine: "1,3,5,2,4,6-triazatriborinane", boroxine: "1,3,5,2,4,6-trioxatriborinane",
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
  ...conjugates,
  megestrol: "17-hydroxy-6-methylpregna-4,6-diene-3,20-dione",
  mestranol: "3-methoxy-19-nor-17alpha-pregna-1,3,5(10)-trien-20-yn-17-ol",
  spironolactone: "7alpha-(acetylsulfanyl)-3-oxo-17alpha-pregn-4-ene-21,17-carbolactone",
  drospirenone: "6beta,7beta:15beta,16beta-dimethylene-3-oxo-17alpha-pregn-4-ene-21,17-carbolactone",
  finasteride: "N-tert-butyl-3-oxo-4-aza-5alpha-androst-1-ene-17beta-carboxamide",
  mifepristone: "11beta-[4-(dimethylamino)phenyl]-17beta-hydroxy-17alpha-(prop-1-yn-1-yl)estra-4,9-dien-3-one",
  cyproterone: "6-chloro-17-hydroxy-1alpha,2alpha-methylenepregna-4,6-diene-3,20-dione",
  etonogestrel: "13-ethyl-17-hydroxy-11-methylidene-18,19-dinor-17alpha-pregn-4-en-20-yn-3-one",
  desogestrel: "13-ethyl-11-methylidene-18,19-dinor-17alpha-pregn-4-en-20-yn-17-ol",
  exemestane: "6-methylideneandrosta-1,4-diene-3,17-dione",
  abiraterone: "17-(pyridin-3-yl)androsta-5,16-dien-3beta-ol",
  "abiraterone acetate": "17-(pyridin-3-yl)androsta-5,16-dien-3beta-yl acetate",
  // (both hands of hyoscyamine, as the label means; homatropine's mandelic acid has its hand left open)
  atropine: "rac-tropan-3alpha-yl (2S)-3-hydroxy-2-phenylpropanoate",
  homatropine: "tropan-3alpha-yl hydroxy(phenyl)acetate",
  tropinone: "tropan-3-one",
  "tropic acid": "3-hydroxy-2-phenylpropanoic acid",
  cotinine: "(5S)-1-methyl-5-(pyridin-3-yl)pyrrolidin-2-one",
  nornicotine: "3-[(2S)-pyrrolidin-2-yl]pyridine",
  anabasine: "3-[(2S)-piperidin-2-yl]pyridine",
  harmine: "7-methoxy-1-methyl-9H-pyrido[3,4-b]indole",
  harmaline: "7-methoxy-1-methyl-4,9-dihydro-3H-pyrido[3,4-b]indole",
  harman: "1-methyl-9H-pyrido[3,4-b]indole",
  artemisinin: "(1R,4S,5R,8S,9R,12S,13R)-1,5,9-trimethyl-11,14,15,16-tetraoxatetracyclo[10.3.1.0^4,13.0^8,13]hexadecan-10-one",
  dihydroartemisinin: "(1R,4S,5R,8S,9R,12R,13R)-1,5,9-trimethyl-11,14,15,16-tetraoxatetracyclo[10.3.1.0^4,13.0^8,13]hexadecan-10-ol",
  forskolin: "(13R)-8alpha,13-epoxy-1alpha,6beta,9alpha-trihydroxy-11-oxolabd-14-en-7beta-yl acetate",
  zidovudine: "3'-azido-3'-deoxythymidine",
  lamivudine: "4-amino-1-[(2R,5S)-2-(hydroxymethyl)-1,3-oxathiolan-5-yl]pyrimidin-2(1H)-one",
  stavudine: "1-[(2R,5S)-5-(hydroxymethyl)-2,5-dihydrofuran-2-yl]-5-methylpyrimidine-2,4(1H,3H)-dione",
  didanosine: "9-[(2R,5S)-5-(hydroxymethyl)oxolan-2-yl]-1,9-dihydro-6H-purin-6-one",
  ganciclovir: "2-amino-9-[[(1,3-dihydroxypropan-2-yl)oxy]methyl]-1,9-dihydro-6H-purin-6-one",
  rutin: `3-[${rhamnosyl("6")}]-3',4',5,7-tetrahydroxyflavone`,
  quercitrin: "3-(alpha-L-rhamnopyranosyloxy)-3',4',5,7-tetrahydroxyflavone",
  isoquercitrin: "3-(beta-D-glucopyranosyloxy)-3',4',5,7-tetrahydroxyflavone",
  naringin: `(2S)-7-[${rhamnosyl("2")}]-4',5-dihydroxyflavanone`,
  hesperidin: `(2S)-7-[${rhamnosyl("6")}]-3',5-dihydroxy-4'-methoxyflavanone`,
  arbutin: "4-hydroxyphenyl beta-D-glucopyranoside",
  salicin: "2-(hydroxymethyl)phenyl beta-D-glucopyranoside",
  "alpha,alpha-trehalose": "alpha-D-glucopyranosyl alpha-D-glucopyranoside",
  // (no anomer said: none is chosen)
  "glucose 1-phosphate": "1-O-phosphono-D-glucopyranose",
  "alpha-d-glucose 1-phosphate": "1-O-phosphono-alpha-D-glucopyranose",
  "beta-d-glucose 1-phosphate": "1-O-phosphono-beta-D-glucopyranose",
  "glucose 6-phosphate": "6-O-phosphono-D-glucopyranose",
  tretinoin: "all-trans-retinoic acid",
  isotretinoin: "13-cis-retinoic acid",
  "alpha-tocopherol": tocopherol("5,7,8", "tetra"),
  "alpha-tocopherol succinate": tocopherol("5,7,8", "tetra").replace(/ol$/, "yl hydrogen butanedioate"),
  "beta-tocopherol": tocopherol("5,8", "tri"),
  "gamma-tocopherol": tocopherol("7,8", "tri"),
  "delta-tocopherol": tocopherol("8", "di"),
  biotin: "5-[(3aS,4S,6aR)-2-oxohexahydro-1H-thieno[3,4-d]imidazol-4-yl]pentanoic acid",
  "thiamine chloride": `${THIAMINE} chloride`,
  pyridoxal: "3-hydroxy-5-(hydroxymethyl)-2-methylpyridine-4-carbaldehyde",
  pyridoxine: "4,5-bis(hydroxymethyl)-2-methylpyridin-3-ol",
  pyridoxamine: "4-(aminomethyl)-5-(hydroxymethyl)-2-methylpyridin-3-ol",
  "pyridoxine phosphate": "(5-hydroxy-4-(hydroxymethyl)-6-methylpyridin-3-yl)methyl dihydrogen phosphate",
  "pyridoxamine phosphate": "(4-(aminomethyl)-5-hydroxy-6-methylpyridin-3-yl)methyl dihydrogen phosphate",
  "pyridoxal phosphate": "(4-formyl-5-hydroxy-6-methylpyridin-3-yl)methyl dihydrogen phosphate",
  riboflavin: "7,8-dimethyl-10-[(2S,3S,4R)-2,3,4,5-tetrahydroxypentyl]benzo[g]pteridine-2,4(3H,10H)-dione",
  "folic acid": "N-[4-[[(2-amino-4-oxo-3,4-dihydropteridin-6-yl)methyl]amino]benzoyl]-L-glutamic acid",
  "pantothenic acid": "3-[[(2R)-2,4-dihydroxy-3,3-dimethylbutanoyl]amino]propanoic acid",
  "ascorbyl palmitate": "(2S)-2-[(2R)-3,4-dihydroxy-5-oxo-2,5-dihydrofuran-2-yl]-2-hydroxyethyl hexadecanoate",
  "l-cystine": "(2R)-2-amino-3-[[(2R)-2-amino-2-carboxyethyl]disulfanyl]propanoic acid",
  "l-thyroxine": thyronine("3,5-diiodo"),
  liothyronine: thyronine("3-iodo"),
  "d-penicillamine": "3-sulfanyl-D-valine",
  "l-pyroglutamic acid": "5-oxo-L-proline",
  aspartame: "methyl L-alpha-aspartyl-L-phenylalaninate",
  captopril: "(2S)-1-[(2S)-2-methyl-3-sulfanylpropanoyl]pyrrolidine-2-carboxylic acid",
};
/** The phosphate is on the CH2OH at C5, whose place is said with a prime or without. */
const PHOSPHATES_OF_B6 = Object.fromEntries(["pyridoxal", "pyridoxine", "pyridoxamine"].flatMap((w) => ["5'-", "5-"].map((at) => [`${w} ${at}phosphate`, `${w} phosphate`])));
/** Other names of one and the same compound. */
export const KNOWN_TOO: Readonly<Record<string, string>> = {
  ethynylestradiol: "ethinylestradiol", norethindrone: "norethisterone", taxol: "paclitaxel", "beta-caryophyllene": "caryophyllene", boroxin: "boroxine", taxotere: "docetaxel", aciclovir: "acyclovir", cefalexin: "cephalexin", amoxycillin: "amoxicillin", benzylpenicillin: "penicillin g", phenoxymethylpenicillin: "penicillin v", "6-apa": "6-aminopenicillanic acid",
  pge1: "prostaglandin e1", alprostadil: "prostaglandin e1", pge2: "prostaglandin e2", dinoprostone: "prostaglandin e2", pgf2alpha: "prostaglandin f2alpha", dinoprost: "prostaglandin f2alpha", "18beta-glycyrrhetinic acid": "glycyrrhetinic acid", enoxolone: "glycyrrhetinic acid",
  "ru-486": "mifepristone", artenimol: "dihydroartemisinin", hyoscine: "scopolamine", harmane: "harman", azidothymidine: "zidovudine", azt: "zidovudine", "3tc": "lamivudine", rutoside: "rutin", ursodiol: "ursodeoxycholic acid",
  "d-alpha-tocopherol": "alpha-tocopherol", "vitamin b7": "biotin", "vitamin b6": "pyridoxine", "vitamin b2": "riboflavin", "vitamin b5": "pantothenic acid", "vitamin b9": "folic acid", "d-biotin": "biotin", ...PHOSPHATES_OF_B6, "alpha-tocopherol hydrogen succinate": "alpha-tocopherol succinate", "d-alpha-tocopherol succinate": "alpha-tocopherol succinate",
  "6-propylthiouracil": "propylthiouracil", "6-methylthiouracil": "methylthiouracil", "se-methylselenocysteine": "methylselenocysteine", "se-methyl-l-selenocysteine": "l-methylselenocysteine", "l-se-methylselenocysteine": "l-methylselenocysteine",
  "d-glucose 1-phosphate": "glucose 1-phosphate", "d-glucose 6-phosphate": "glucose 6-phosphate", thyroxine: "l-thyroxine", levothyroxine: "l-thyroxine", penicillamine: "d-penicillamine",
};
