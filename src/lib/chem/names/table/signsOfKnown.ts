/**
 * The sign of rotation of compounds whose known name is one hand's by itself (./alkaloids, ./knownNames, ./steroidNames, the nucleosides and sugars
 * that have such names): "(-)-morphine" is morphine and "(+)-morphine" its mirror image. A sign is a measured fact of the compound, at the sodium D
 * line, and follows from nothing in its name. Here stand only those with one sign in the solvents they are measured in, and whose sign is used so;
 * ethinylestradiol, riboflavin, rutin and thyroxine have two, and are left out like every word whose sign is not sure.
 */
const words = (sign: "+" | "-", list: string) => list.split(";").map((w) => [w.trim(), sign] as const);
/** The esters that have the sign of their alcohol: an ester's sign is its own, so only those known to. */
const esters = (sign: "+" | "-", alcohol: string, acids: string) => acids.split(" ").map((acid) => [`${alcohol} ${acid}`, sign] as const);

export const SIGN_OF_KNOWN: ReadonlyMap<string, "+" | "-"> = new Map([
  // bases
  ...words("-", "morphine; codeine; thebaine; heroin; normorphine; oxycodone; oxymorphone; hydromorphone; hydrocodone; dihydrocodeine; naloxone; naltrexone"),
  ...words("-", "quinine; cinchonidine; cocaine; norcocaine; ecgonine; benzoylecgonine; strychnine; brucine; reserpine; colchicine; hyoscyamine; scopolamine; hyoscine; cotinine; nornicotine; anabasine"),
  ...words("+", "quinidine; cinchonine; yohimbine; camptothecin; lysergic acid; lysergic acid diethylamide"),
  // terpenes and what is made of them
  ...words("-", "caryophyllene; beta-caryophyllene; caryophyllene oxide; abietic acid; forskolin; baccatin iii; paclitaxel; taxol; docetaxel; taxotere"),
  ...words("+", "artemisinin; lupeol; betulin; betulinic acid; alpha-amyrin; beta-amyrin; oleanolic acid; ursolic acid; glycyrrhetinic acid; 18beta-glycyrrhetinic acid; enoxolone"),
  // (the tocopherols turn light very little, and are called (+) after the 2R,4'R,8'R compound)
  ...words("+", "alpha-tocopherol; gamma-tocopherol; delta-tocopherol; alpha-tocopherol acetate; alpha-tocopherol succinate"),
  // steroids
  ...words("+", "testosterone; methyltestosterone; nandrolone; androstenedione; androsterone; dihydrotestosterone; 5alpha-dihydrotestosterone; androstanolone; stanolone; dehydroepiandrosterone; prasterone; dhea; exemestane"),
  ...words("+", "estradiol; estradiol-17beta; estradiol-17alpha; estrone; estriol; progesterone; medroxyprogesterone; pregnenolone; desogestrel; mifepristone; ru-486"),
  ...words("+", "cortisol; hydrocortisone; cortisone; corticosterone; aldosterone; deoxycorticosterone; 11-deoxycortisol; cortodoxone; prednisolone; prednisone; methylprednisolone; 6alpha-methylprednisolone; dexamethasone; betamethasone; triamcinolone; fludrocortisone"),
  ...words("+", "cholestanol; lanosterol; ecdysone; digitoxigenin; cholic acid; deoxycholic acid; lithocholic acid; ursodeoxycholic acid; ursodiol; chenodeoxycholic acid"),
  ...words("+", "cholecalciferol; vitamin d3; ergocalciferol; vitamin d2; calcitriol"),
  ...words("-", "cholesterol; 7-dehydrocholesterol; ergosterol; stigmasterol; campesterol; beta-sitosterol; sitosterol; diosgenin; tigogenin; smilagenin; sarsasapogenin; levonorgestrel; norethisterone; norethindrone; spironolactone; drospirenone; finasteride"),
  ...esters("+", "testosterone", "acetate propionate enanthate"),
  ...["cortisol", "hydrocortisone", "cortisone", "prednisolone", "prednisone", "methylprednisolone", "dexamethasone", "betamethasone", "fludrocortisone", "medroxyprogesterone"].flatMap((w) => esters("+", w, "acetate")),
  ...esters("-", "cholesteryl", "acetate benzoate"),
  // drugs, vitamins and what the cell makes
  ...words("-", "epicatechin gallate; epicatechin 3-gallate; epicatechin 3-o-gallate; epigallocatechin gallate; epigallocatechin 3-gallate; epigallocatechin 3-o-gallate; egcg"),
  ...words("-", "prostaglandin e1; pge1; alprostadil; prostaglandin e2; pge2; dinoprostone; lamivudine; 3tc; stavudine; didanosine; captopril; penicillamine"),
  ...words("+", "prostaglandin f2alpha; pgf2alpha; dinoprost; zidovudine; azidothymidine; azt; 6-aminopenicillanic acid; 6-apa; penicillin g; benzylpenicillin; penicillin v; phenoxymethylpenicillin; biotin; vitamin b7; pantothenic acid; vitamin b5"),
  ...words("-", "adenosine; guanosine; inosine"),
  ...words("+", "cytidine; uridine; thymidine"),
  ...words("+", "sucrose; lactose; maltose; cellobiose; trehalose; alpha,alpha-trehalose"),
  ...words("-", "salicin; arbutin"),
]);
/** Of these D and L before the name are the sugar's hand, the word's own D; before the others a capital beside the sign says no more than the sign. */
export const OF_D_SUGARS: ReadonlySet<string> = new Set(["sucrose", "lactose", "maltose", "cellobiose", "trehalose", "alpha,alpha-trehalose", "salicin", "arbutin", "adenosine", "guanosine", "inosine", "cytidine", "uridine", "thymidine"]);
