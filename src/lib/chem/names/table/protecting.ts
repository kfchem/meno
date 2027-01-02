/**
 * The protecting groups a name may say by their letters ("N-Boc", "S-trt"). What each stands for is the labels' own table, ../../abbreviations, and
 * is said nowhere else: here is only which of them a name may say, and the rule its whole name follows.
 */
import { ABBREVIATIONS } from "../../abbreviations";
import type { Row } from "../table";
import { none, old } from "./everyday";

const CARBAMATE = "P-65.6.3.2.3";
const SULFONYL = "P-65.3.2.2.2";
const ACYL = "P-65.1.7.2.1";
const TRITYL = "P-29.6.2.2";
const COMPOUND = "P-35.2.1";

/** Read in any name: no other word is written so. */
const ANYWHERE = [["Boc", CARBAMATE], ["Cbz", CARBAMATE], ["Fmoc", CARBAMATE], ["Alloc", CARBAMATE], ["Troc", CARBAMATE], ["Teoc", CARBAMATE]] as const;
/** ... and, where no place is said, on nitrogen or oxygen only: each is the short name of a group that protects one. */
export const ONLY_ON_HETERO = new RegExp(`^\\(?(?:${ANYWHERE.map(([label]) => label).join("|")})\\)?$`, "i");
/** Read on an amino acid only, where such letters are in use. */
const ON_AMINO = [
  ...([["Ac", ACYL], ["Bz", ACYL], ["Ms", SULFONYL], ["Ts", SULFONYL], ["Tos", SULFONYL], ["Pbf", SULFONYL], ["Pmc", SULFONYL], ["Mtr", SULFONYL]] as const),
  ...([["Trt", TRITYL], ["Mmt", TRITYL], ["Clt", TRITYL], ["Bn", COMPOUND], ["PMB", COMPOUND], ["Mob", COMPOUND], ["Tmob", COMPOUND], ["tBu", COMPOUND], ["t-Bu", COMPOUND]] as const),
  ...([["Acm", COMPOUND], ["Bom", COMPOUND], ["Dnp", COMPOUND], ["Xan", COMPOUND], ["Dde", COMPOUND], ["ivDde", COMPOUND]] as const),
] as const;

const row = ([label, rule]: readonly [string, string], more: Partial<Row> = {}): Row =>
  old(label.toLowerCase(), "prefix", ABBREVIATIONS.find((a) => a.label === label || a.also?.includes(label))!.smiles, rule, undefined, { ...none, ...more });

export const PROTECTING: Row[] = [...ANYWHERE.map((w) => row(w)), ...ON_AMINO.map((w) => row(w, { onAmino: true }))];
