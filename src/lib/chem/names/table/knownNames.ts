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
/** The cardenolides with three digitoxoses in a row on O-3, by their other hydroxy groups. */
const DIGITOXOSYL = "2,6-dideoxy-beta-D-ribo-hexopyranosyl";
const digitoxoside = (hydroxy: string) => `3beta-{[${DIGITOXOSYL}-(1->4)-${DIGITOXOSYL}-(1->4)-${DIGITOXOSYL}]oxy}-${hydroxy}-5beta-card-20(22)-enolide`;
const tocopherol = (methyls: string, many: string) => `(2R)-2,${methyls}-${many}methyl-2-[(4R,8R)-4,8,12-trimethyltridecyl]-3,4-dihydro-2H-1-benzopyran-6-ol`;
const GALLATE = "3,4,5-trihydroxybenzoate";
const rhamnosyl = (at: string) => `[${at}-O-(alpha-L-rhamnopyranosyl)-beta-D-glucopyranosyl]oxy`;
const THIAMINE = "3-[(4-amino-2-methylpyrimidin-5-yl)methyl]-5-(2-hydroxyethyl)-4-methyl-1,3-thiazol-3-ium";
const thyronine = (iodine: string) => `O-(4-hydroxy-${iodine}phenyl)-3,5-diiodo-L-tyrosine`;

/** The lettered prostaglandins and thromboxanes, on the parents of ./lactamsAndProstanes: the letter says the ring, the number the double bonds of the chains. */
const FIRST = { 1: "13E,15S", 2: "5Z,13E,15S", 3: "5Z,13E,15S,17Z" };
const ENES = { 1: "prost-13-en", 2: "prosta-5,13-dien", 3: "prosta-5,13,17-trien" };
const PROSTANOIDS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(([1, 2, 3] as const).flatMap((n) => [
    [`prostaglandin e${n}`, `(${FIRST[n]})-11alpha,15-dihydroxy-9-oxo${ENES[n]}-1-oic acid`],
    [`prostaglandin f${n}alpha`, `(${FIRST[n]})-9alpha,11alpha,15-trihydroxy${ENES[n]}-1-oic acid`],
  ])),
  "prostaglandin a1": "(13E,15S)-15-hydroxy-9-oxoprosta-10,13-dien-1-oic acid",
  "prostaglandin a2": "(5Z,13E,15S)-15-hydroxy-9-oxoprosta-5,10,13-trien-1-oic acid",
  "prostaglandin b2": "(5Z,13E,15S)-15-hydroxy-9-oxoprosta-5,8(12),13-trien-1-oic acid",
  "prostaglandin d2": "(5Z,13E,15S)-9alpha,15-dihydroxy-11-oxoprosta-5,13-dien-1-oic acid",
  "prostaglandin g2": "(5Z,13E,15S)-9alpha,11alpha-epidioxy-15-hydroperoxyprosta-5,13-dien-1-oic acid",
  "prostaglandin h2": "(5Z,13E,15S)-9alpha,11alpha-epidioxy-15-hydroxyprosta-5,13-dien-1-oic acid",
  "prostaglandin i2": "(5Z,13E,15S)-6,9alpha-epoxy-11alpha,15-dihydroxyprosta-5,13-dien-1-oic acid",
  "prostaglandin j2": "(5Z,13E,15S)-15-hydroxy-11-oxoprosta-5,9,13-trien-1-oic acid",
  "thromboxane a2": "(5Z,13E,15S)-9alpha,11alpha-epoxy-15-hydroxythromboxa-5,13-dien-1-oic acid",
  "thromboxane b2": "(5Z,13E,15S)-9alpha,11,15-trihydroxythromboxa-5,13-dien-1-oic acid",
};

/** Carotenoids by their semisystematic names (carotenoid nomenclature, rules approved 1974: Car-10 to Car-12 give bixin, capsorubin and phytoene themselves), the chain all trans unless a row says cis. */
const IONONE_OXIDE = (rest: string, more: string) => `(3S,5R,6S,${rest})-${more}-beta,beta-carotene-3,3'-diol`;
const TRANS_CAROTENOIDS: Readonly<Record<string, string>> = {
  neurosporene: "7,8-dihydro-psi,psi-carotene", torulene: "(3'E)-3',4'-didehydro-beta,psi-carotene", isorenieratene: "phi,phi-carotene",
  "beta-cryptoxanthin": "(3R)-beta,beta-caroten-3-ol", zeaxanthin: "(3R,3'R)-beta,beta-carotene-3,3'-diol", lutein: "(3R,3'R,6'R)-beta,epsilon-carotene-3,3'-diol", rubixanthin: "(3R)-beta,psi-caroten-3-ol",
  echinenone: "beta,beta-caroten-4-one", canthaxanthin: "beta,beta-carotene-4,4'-dione", astaxanthin: "(3S,3'S)-3,3'-dihydroxy-beta,beta-carotene-4,4'-dione",
  antheraxanthin: IONONE_OXIDE("3'R", "5,6-epoxy-5,6-dihydro"), violaxanthin: IONONE_OXIDE("3'S,5'R,6'S", "5,6:5',6'-diepoxy-5,6,5',6'-tetrahydro"),
  capsanthin: "(3R,3'S,5'R)-3,3'-dihydroxy-beta,kappa-caroten-6'-one", capsorubin: "(3S,5R,3'S,5'R)-3,3'-dihydroxy-kappa,kappa-carotene-6,6'-dione",
  crocetin: "(9E,9'E)-8,8'-diapocarotene-8,8'-dioic acid", "beta-apo-8'-carotenal": "(9'E)-8'-apo-beta-caroten-8'-al",
};
const HYDRO_15 = "7,8,11,12,7',8',11',12'-octahydro-psi,psi-carotene", HYDRO_12 = "7,8,11,12,7',8'-hexahydro-psi,psi-carotene";
const CIS_CAROTENOIDS: Readonly<Record<string, string>> = {
  phytoene: `(15Z)-${HYDRO_15}`, "all-trans-phytoene": HYDRO_15,
  // (phytofluene and norbixin alone are not here: each name is in use for the cis compound of nature and for the trans one; Car-12.3 settles phytoene and bixin)
  "15-cis-phytofluene": `(15Z)-${HYDRO_12}`, "all-trans-phytofluene": HYDRO_12,
  "cis-norbixin": "(9Z)-6,6'-diapocarotene-6,6'-dioic acid", "trans-norbixin": "6,6'-diapocarotene-6,6'-dioic acid",
  // (the cis bond is the one by the ester)
  bixin: "(2E,4E,6E,8E,10E,12E,14E,16Z,18E)-20-methoxy-4,8,13,17-tetramethyl-20-oxoicosa-2,4,6,8,10,12,14,16,18-nonaenoic acid",
  "trans-bixin": "(2E,4E,6E,8E,10E,12E,14E,16E,18E)-20-methoxy-4,8,13,17-tetramethyl-20-oxoicosa-2,4,6,8,10,12,14,16,18-nonaenoic acid",
};
/** Lignans by their semisystematic names (lignan nomenclature 2000, LG-5 for podophyllotoxin, guaiaretic acid and enterolactone). A name without a sign is the hand sold by it. */
const furofuran = (hands: string, groups: string, ending = "") => `(${hands})-${groups}-7,9':7',9-diepoxylignane${ending}`;
const [PLUS, MINUS] = ["7S,7'S,8R,8'R", "7R,7'R,8S,8'S"];
const GUAIACYLS = "4,4'-dihydroxy-3,3'-dimethoxy", PIPERONYLS = "3,4:3',4'-bis(methylenedioxy)";
const LIGNANS: Readonly<Record<string, string>> = {
  podophyllotoxin: "(7R,7'R,8R,8'R)-7-hydroxy-3',4',5'-trimethoxy-4,5-methylenedioxy-2,7'-cyclolignano-9',9-lactone",
  pinoresinol: furofuran(PLUS, "3,3'-dimethoxy", "-4,4'-diol"), "(-)-pinoresinol": furofuran(MINUS, "3,3'-dimethoxy", "-4,4'-diol"),
  sesamin: furofuran(PLUS, PIPERONYLS), "(-)-sesamin": furofuran(MINUS, PIPERONYLS),
  "(+)-syringaresinol": furofuran(PLUS, "3,3',5,5'-tetramethoxy", "-4,4'-diol"), "(-)-syringaresinol": furofuran(MINUS, "3,3',5,5'-tetramethoxy", "-4,4'-diol"),
  matairesinol: `(8R,8'R)-${GUAIACYLS}lignano-9,9'-lactone`, "(+)-matairesinol": `(8S,8'S)-${GUAIACYLS}lignano-9,9'-lactone`,
  arctigenin: "(8R,8'R)-4-hydroxy-3,3',4'-trimethoxylignano-9,9'-lactone", "(+)-arctigenin": "(8S,8'S)-4-hydroxy-3,3',4'-trimethoxylignano-9,9'-lactone",
  secoisolariciresinol: `(8R,8'R)-${GUAIACYLS}lignane-9,9'-diol`, "(+)-secoisolariciresinol": `(8S,8'S)-${GUAIACYLS}lignane-9,9'-diol`,
  "(-)-guaiaretic acid": "(7E,8'R)-3,3'-dimethoxylign-7-ene-4,4'-diol", "nordihydroguaiaretic acid": "lignane-3,3',4,4'-tetrol", masoprocol: "(8R,8'S)-lignane-3,3',4,4'-tetrol", enterolactone: "rac-(8R,8'R)-3,3'-dihydroxylignano-9,9'-lactone",
  magnolol: "3,3'-neoligna-8,8'-diene-4,4'-diol", honokiol: "3',5-di(prop-2-en-1-yl)[1,1'-biphenyl]-2,4'-diol",
};

export const KNOWN_NAMES: Readonly<Record<string, string>> = {
  ...TRANS_CAROTENOIDS, ...CIS_CAROTENOIDS, ...LIGNANS,
  ethinylestradiol: "19-nor-17alpha-pregna-1,3,5(10)-trien-20-yne-3,17-diol",
  methyltestosterone: "17beta-hydroxy-17alpha-methylandrost-4-en-3-one",
  norethisterone: "17-hydroxy-19-nor-17alpha-pregn-4-en-20-yn-3-one",
  levonorgestrel: "13-ethyl-17-hydroxy-18,19-dinor-17alpha-pregn-4-en-20-yn-3-one",
  digitoxigenin: "3beta,14-dihydroxy-5beta-card-20(22)-enolide",
  digoxigenin: "3beta,12beta,14-trihydroxy-5beta-card-20(22)-enolide",
  gitoxigenin: "3beta,14,16beta-trihydroxy-5beta-card-20(22)-enolide",
  strophanthidin: "3beta,5,14-trihydroxy-19-oxo-5beta-card-20(22)-enolide",
  ouabagenin: "1beta,3beta,5,11alpha,14,19-hexahydroxy-5beta-card-20(22)-enolide",
  ouabain: "3beta-[(6-deoxy-alpha-L-mannopyranosyl)oxy]-1beta,5,11alpha,14,19-pentahydroxy-5beta-card-20(22)-enolide",
  digitoxin: digitoxoside("14-hydroxy"), digoxin: digitoxoside("12beta,14-dihydroxy"), gitoxin: digitoxoside("14,16beta-dihydroxy"),
  vicine: "2,6-diamino-5-(beta-D-glucopyranosyloxy)pyrimidin-4(1H)-one", convicine: "6-amino-5-(beta-D-glucopyranosyloxy)pyrimidine-2,4(1H,3H)-dione",
  bufalin: "3beta,14-dihydroxy-5beta-bufa-20,22-dienolide",
  diosgenin: "(25R)-spirost-5-en-3beta-ol",
  lupeol: `${LUPENE}-3beta-ol`,
  humulene: "(1E,4E,8E)-humula-1(11),4,8-triene", caryophyllene: "(3E,8S,9R)-caryophylla-3,7(15)-diene",
  "caryophyllene oxide": "(1R,4R,6R,10S)-4,12,12-trimethyl-9-methylidene-5-oxatricyclo[8.2.0.0^{4,6}]dodecane",
  pentazocine: "rac-(1R,9R,13R)-1,13-dimethyl-10-(3-methylbut-2-en-1-yl)-10-azatricyclo[7.3.1.0^2,7]trideca-2,4,6-trien-4-ol",
  bromazine: "2-[(4-bromophenyl)(phenyl)methoxy]-N,N-dimethylethan-1-amine",
  trimetozine: "(morpholin-4-yl)(3,4,5-trimethoxyphenyl)methanone",
  tioxolone: "6-hydroxy-1,3-benzoxathiol-2-one",
  hydroxyamphetamine: "4-(2-aminopropyl)phenol",
  butylhydroxytoluene: "2,6-di-tert-butyl-4-methylphenol",
  lomustine: "1-(2-chloroethyl)-3-cyclohexyl-1-nitrosourea",
  mercaptopurine: "7H-purine-6-thiol",
  chlorazine: "6-chloro-N2,N2,N4,N4-tetraethyl-1,3,5-triazine-2,4-diamine",
  hexazinone: "3-cyclohexyl-6-(dimethylamino)-1-methyl-1,3,5-triazine-2,4(1H,3H)-dione",
  diazoxon: "diethyl 6-methyl-2-(propan-2-yl)pyrimidin-4-yl phosphate",
  aminopterin: "N-(4-{[(2,4-diaminopteridin-6-yl)methyl]amino}benzoyl)-L-glutamic acid",
  oxolamine: "N,N-diethyl-2-(3-phenyl-1,2,4-oxadiazol-5-yl)ethan-1-amine",
  "chloroquinoxaline sulfonamide": "4-amino-N-(5-chloroquinoxalin-2-yl)benzene-1-sulfonamide",
  diazinon: "O,O-diethyl O-[6-methyl-2-(propan-2-yl)pyrimidin-4-yl] phosphorothioate",
  oxadiazon: "5-tert-butyl-3-[2,4-dichloro-5-(propan-2-yloxy)phenyl]-1,3,4-oxadiazol-2(3H)-one",
  pentoxazone: "3-[4-chloro-5-(cyclopentyloxy)-2-fluorophenyl]-5-(propan-2-ylidene)-1,3-oxazolidine-2,4-dione",
  dithianon: "5,10-dioxo-5,10-dihydronaphtho[2,3-b][1,4]dithiine-2,3-dicarbonitrile",
  propylthiouracil: "6-propyl-2-thiouracil", methylthiouracil: "6-methyl-2-thiouracil",
  methylselenocysteine: "2-amino-3-(methylselanyl)propanoic acid", "l-methylselenocysteine": "(2R)-2-amino-3-(methylselanyl)propanoic acid",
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
  // (the kaurenes of plants are of the ent series)
  kaurene: "ent-kaur-16-ene", "(-)-kaurene": "ent-kaur-16-ene", "kaurenoic acid": "ent-kaur-16-en-19-oic acid", "kauren-19-oic acid": "ent-kaur-16-en-19-oic acid", kaurenol: "ent-kaur-16-en-19-ol",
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
  ...PROSTANOIDS,
  acyclovir: "2-amino-9-[(2-hydroxyethoxy)methyl]-1,9-dihydro-6H-purin-6-one",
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
  // (water added to the double bond, not a hydroxy group put anywhere on it)
  hydroxycitronellal: "7-hydroxy-3,7-dimethyloctanal", hydroxycitronellol: "3,7-dimethyloctane-1,7-diol",
  isoprenaline: "4-[1-hydroxy-2-(propan-2-ylamino)ethyl]benzene-1,2-diol",
  // (the ethyl and methyl groups of these are on the chain, not on nitrogen)
  ethylnorepinephrine: "4-(2-amino-1-hydroxybutyl)benzene-1,2-diol", ethylnoradrenaline: "4-(2-amino-1-hydroxybutyl)benzene-1,2-diol",
  "uric acid": "7,9-dihydro-1H-purine-2,6,8(3H)-trione",
  methylsynephrine: "4-[1-hydroxy-2-(methylamino)propyl]phenol", oxilofrine: "4-[1-hydroxy-2-(methylamino)propyl]phenol",
  ...Object.fromEntries([["phenindione", "phenyl"], ["clorindione", "4-chlorophenyl"], ["chlorindione", "4-chlorophenyl"], ["fluindione", "4-fluorophenyl"], ["bromindione", "4-bromophenyl"]].map(([w, r]) => [w, `2-(${r})-1H-indene-1,3(2H)-dione`])),
  "abiraterone acetate": "17-(pyridin-3-yl)androsta-5,16-dien-3beta-yl acetate",
  // (both hands of hyoscyamine, as the label means; homatropine's mandelic acid has its hand left open)
  atropine: "rac-tropan-3alpha-yl (2S)-3-hydroxy-2-phenylpropanoate",
  homatropine: "tropan-3alpha-yl hydroxy(phenyl)acetate",
  tropinone: "tropan-3-one",
  cotinine: "(5S)-1-methyl-5-(pyridin-3-yl)pyrrolidin-2-one",
  nornicotine: "3-[(2S)-pyrrolidin-2-yl]pyridine",
  anabasine: "3-[(2S)-piperidin-2-yl]pyridine",
  // (the preservative of this name has its second bromine on the methyl)
  methyldibromoglutaronitrile: "2-bromo-2-(bromomethyl)pentanedinitrile",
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
  hyperoside: "3-(beta-D-galactopyranosyloxy)-3',4',5,7-tetrahydroxyflavone",
  astragalin: "3-(beta-D-glucopyranosyloxy)-4',5,7-trihydroxyflavone",
  vitexin: "8-(beta-D-glucopyranosyl)-4',5,7-trihydroxyflavone",
  isovitexin: "6-(beta-D-glucopyranosyl)-4',5,7-trihydroxyflavone",
  orientin: "8-(beta-D-glucopyranosyl)-3',4',5,7-tetrahydroxyflavone",
  isoorientin: "6-(beta-D-glucopyranosyl)-3',4',5,7-tetrahydroxyflavone",
  genistin: "7-(beta-D-glucopyranosyloxy)-4',5-dihydroxyisoflavone",
  daidzin: "7-(beta-D-glucopyranosyloxy)-4'-hydroxyisoflavone",
  puerarin: "8-(beta-D-glucopyranosyl)-4',7-dihydroxyisoflavone",
  phlorizin: "2'-(beta-D-glucopyranosyloxy)-4,4',6'-trihydroxydihydrochalcone",
  "epicatechin gallate": `(2R,3R)-3',4',5,7-tetrahydroxyflavan-3-yl ${GALLATE}`,
  "epigallocatechin gallate": `(2R,3R)-3',4',5,5',7-pentahydroxyflavan-3-yl ${GALLATE}`,
  naringin: `(2S)-7-[${rhamnosyl("2")}]-4',5-dihydroxyflavanone`,
  hesperidin: `(2S)-7-[${rhamnosyl("6")}]-3',5-dihydroxy-4'-methoxyflavanone`,
  arbutin: "4-hydroxyphenyl beta-D-glucopyranoside",
  salicin: "2-(hydroxymethyl)phenyl beta-D-glucopyranoside",
  "alpha,alpha-trehalose": "alpha-D-glucopyranosyl alpha-D-glucopyranoside",
  raffinose: "alpha-D-galactopyranosyl-(1->6)-alpha-D-glucopyranosyl beta-D-fructofuranoside",
  sucralose: "1,6-dichloro-1,6-dideoxy-beta-D-fructofuranosyl 4-chloro-4-deoxy-alpha-D-galactopyranoside",
  isosorbide: "1,4:3,6-dianhydro-D-glucitol",
  isomannide: "1,4:3,6-dianhydro-D-mannitol",
  // (the word is that of a mixture in trade; its main compound, and the one drawn for it, is the 1,4 one)
  sorbitan: "1,4-anhydro-D-glucitol",
  amygdalin: "(2R)-2-[beta-D-glucopyranosyl-(1->6)-beta-D-glucopyranosyloxy]-2-phenylacetonitrile",
  prunasin: "(2R)-2-(beta-D-glucopyranosyloxy)-2-phenylacetonitrile",
  linamarin: "2-(beta-D-glucopyranosyloxy)-2-methylpropanenitrile",
  aesculetin: "6,7-dihydroxycoumarin",
  aesculin: "6-(beta-D-glucopyranosyloxy)-7-hydroxycoumarin",
  skimmin: "7-(beta-D-glucopyranosyloxy)coumarin",
  coniferin: "4-[(1E)-3-hydroxyprop-1-en-1-yl]-2-methoxyphenyl beta-D-glucopyranoside",
  syringin: "4-[(1E)-3-hydroxyprop-1-en-1-yl]-2,6-dimethoxyphenyl beta-D-glucopyranoside",
  salidroside: "2-(4-hydroxyphenyl)ethyl beta-D-glucopyranoside",
  triacetin: "propane-1,2,3-triyl triacetate",
  trilaurin: "propane-1,2,3-triyl tridodecanoate",
  tripalmitin: "propane-1,2,3-triyl trihexadecanoate",
  tristearin: "propane-1,2,3-triyl trioctadecanoate",
  triolein: "propane-1,2,3-triyl tri[(9Z)-octadec-9-enoate]",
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
  phenylephrine: "3-[(1R)-1-hydroxy-2-(methylamino)ethyl]phenol",
  levodopa: "3-hydroxy-L-tyrosine",
  aspartame: "methyl L-alpha-aspartyl-L-phenylalaninate",
  captopril: "(2S)-1-[(2S)-2-methyl-3-sulfanylpropanoyl]pyrrolidine-2-carboxylic acid",
};
/** The phosphate is on the CH2OH at C5, whose place is said with a prime or without. */
const PHOSPHATES_OF_B6 = Object.fromEntries(["pyridoxal", "pyridoxine", "pyridoxamine"].flatMap((w) => ["5'-", "5-"].map((at) => [`${w} ${at}phosphate`, `${w} phosphate`])));
/** The sign of a lignan whose name alone is that hand. */
const SIGNED = Object.fromEntries(Object.entries({ podophyllotoxin: "-", pinoresinol: "+", sesamin: "+", matairesinol: "-", arctigenin: "-", secoisolariciresinol: "-" }).map(([word, sign]) => [`(${sign})-${word}`, word]));
const ALL_TRANS = Object.fromEntries(["lycopene", ...Object.keys(TRANS_CAROTENOIDS)].flatMap((word) => ["all-trans-", "trans-"].map((lead) => [lead + word, word])));
/** Other names of one and the same compound. */
export const KNOWN_TOO: Readonly<Record<string, string>> = {
  ...SIGNED, ...ALL_TRANS, cryptoxanthin: "beta-cryptoxanthin", "(+)-kaurene": "kaur-16-ene", "all-trans-cryptoxanthin": "beta-cryptoxanthin", "15-cis-phytoene": "phytoene", "trans-phytoene": "all-trans-phytoene", "trans-phytofluene": "all-trans-phytofluene",
  oxodiazinon: "diazoxon", "cis-bixin": "bixin", "all-trans-bixin": "trans-bixin", "all-trans-norbixin": "trans-norbixin",
  "7-hydroxycitronellal": "hydroxycitronellal", esculetin: "aesculetin", esculin: "aesculin", "1,4-sorbitan": "sorbitan", "d-raffinose": "raffinose", "d-isosorbide": "isosorbide", "(r)-amygdalin": "amygdalin", "(r)-prunasin": "prunasin",
  "epicatechin 3-gallate": "epicatechin gallate",
  "epicatechin 3-o-gallate": "epicatechin gallate",
  "epigallocatechin 3-gallate": "epigallocatechin gallate",
  "epigallocatechin 3-o-gallate": "epigallocatechin gallate",
  egcg: "epigallocatechin gallate",
  // (each word alone is the one hand of the hormone by its definition; "isoprenaline" is in use for the racemate and says none)
  ...Object.fromEntries(["epinephrine", "adrenaline", "norepinephrine", "noradrenaline"].map((w) => [w, `(R)-${w}`])),
  isoproterenol: "isoprenaline", ethynylestradiol: "ethinylestradiol", norethindrone: "norethisterone", taxol: "paclitaxel", "beta-caryophyllene": "caryophyllene", boroxin: "boroxine", taxotere: "docetaxel", aciclovir: "acyclovir", cefalexin: "cephalexin", amoxycillin: "amoxicillin", benzylpenicillin: "penicillin g", phenoxymethylpenicillin: "penicillin v", "6-apa": "6-aminopenicillanic acid",
  ...Object.fromEntries(Object.keys(PROSTANOIDS).map((w) => [w.replace("prostaglandin ", "pg").replace("thromboxane ", "tx"), w])), prostacyclin: "prostaglandin i2", epoprostenol: "prostaglandin i2",
  alprostadil: "prostaglandin e1", dinoprostone: "prostaglandin e2", dinoprost: "prostaglandin f2alpha", "18beta-glycyrrhetinic acid": "glycyrrhetinic acid", enoxolone: "glycyrrhetinic acid",
  "ru-486": "mifepristone", artenimol: "dihydroartemisinin", hyoscine: "scopolamine", harmane: "harman", azidothymidine: "zidovudine", azt: "zidovudine", "3tc": "lamivudine", rutoside: "rutin", ursodiol: "ursodeoxycholic acid",
  "d-alpha-tocopherol": "alpha-tocopherol", "vitamin b7": "biotin", "vitamin b6": "pyridoxine", "vitamin b2": "riboflavin", "vitamin b5": "pantothenic acid", "vitamin b9": "folic acid", "d-biotin": "biotin", ...PHOSPHATES_OF_B6, "alpha-tocopherol hydrogen succinate": "alpha-tocopherol succinate", "d-alpha-tocopherol succinate": "alpha-tocopherol succinate",
  "6-propylthiouracil": "propylthiouracil", "6-methylthiouracil": "methylthiouracil", "se-methylselenocysteine": "methylselenocysteine", "se-methyl-l-selenocysteine": "l-methylselenocysteine", "l-se-methylselenocysteine": "l-methylselenocysteine",
  "d-glucose 1-phosphate": "glucose 1-phosphate", "d-glucose 6-phosphate": "glucose 6-phosphate", thyroxine: "l-thyroxine", levothyroxine: "l-thyroxine", penicillamine: "d-penicillamine", borazole: "borazine", "rac-pentazocine": "pentazocine", "butylated hydroxytoluene": "butylhydroxytoluene",
};
