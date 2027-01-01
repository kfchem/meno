/**
 * The sign of rotation of compounds whose known name is one hand's by itself (./alkaloids, ./knownNames, ./steroidNames, the nucleosides and sugars
 * that have such names): "(-)-morphine" is morphine and "(+)-morphine" its mirror image. A sign is a measured fact of the compound and follows from
 * nothing in its name, so here stand only those held against names that state the sign together with the structure. A known name that is not here
 * is read by both hands, its own first (`ofUnknownSign` in ../signs).
 */
const words = (sign: "+" | "-", list: string) => list.split(";").map((w) => [w.trim(), sign] as const);

export const SIGN_OF_KNOWN: ReadonlyMap<string, "+" | "-"> = new Map([
  // bases
  ...words("-", "morphine; codeine; oxycodone; oxymorphone; hydromorphone; hydrocodone; naloxone"),
  ...words("-", "quinine; cinchonidine; cocaine; norcocaine; ecgonine; benzoylecgonine; reserpine; colchicine; hyoscyamine; scopolamine; hyoscine; cotinine; nornicotine; anabasine; epinephrine; adrenaline; norepinephrine; noradrenaline"),
  ...words("+", "quinidine; cinchonine; yohimbine; camptothecin"),
  // terpenes and what is made of them
  ...words("-", "caryophyllene; beta-caryophyllene; caryophyllene oxide"),
  ...words("+", "alpha-tocopherol; gamma-tocopherol; delta-tocopherol; alpha-tocopherol acetate"),
  // steroids
  ...words("+", "cholecalciferol; vitamin d3; ergocalciferol; vitamin d2"),
  ...words("-", "beta-sitosterol; sitosterol; levonorgestrel; cholesteryl acetate"),
  // drugs, vitamins and what the cell makes
  ...words("-", "epicatechin gallate; epicatechin 3-gallate; epicatechin 3-o-gallate; epigallocatechin gallate; epigallocatechin 3-gallate; epigallocatechin 3-o-gallate; egcg"),
  ...words("-", "phenylephrine; levodopa; lamivudine; 3tc; didanosine; penicillamine"),
  ...words("+", "prostaglandin f2alpha; pgf2alpha; dinoprost; 6-aminopenicillanic acid; 6-apa; biotin; vitamin b7; pantothenic acid; vitamin b5"),
  ...words("+", "lactose; maltose; cellobiose; trehalose; alpha,alpha-trehalose"),
  ...words("-", "salicin"),
]);
/** Of these D and L before the name are the sugar's hand, the word's own D; before the others a capital beside the sign says no more than the sign. */
export const OF_D_SUGARS: ReadonlySet<string> = new Set(["lactose", "maltose", "cellobiose", "trehalose", "alpha,alpha-trehalose", "salicin"]);
