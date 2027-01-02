/**
 * A chain with its principal group, named whole after the ring its other end is on (P-15.6.1): "pyridine-3-methanol", "3-pyridinemethanol".
 * Read, and never written: the substitutive name is the preferred one (P-51.1.2).
 */
import type { Row } from "../table";

/** The letters of a side chain's carbons from its principal group to the ring, a carbon of that group itself without one (P-15.6.1.2), and as they are typed. */
export const GREEK: Record<string, string> = { alpha: "\u03b1", beta: "\u03b2", gamma: "\u03b3", delta: "\u03b4" };
/** The places of a name that may be spelled: the letters of a chain, and the three of a benzene ring (P-14.3.1). */
export const SPELLED_PLACES: Readonly<Record<string, string>> = { ...GREEK, ortho: "o", meta: "m", para: "p" };
const lettered = (structure: string): string[] => {
  const chain = Object.values(GREEK).slice(0, /^C*(?![(#])/.exec(structure)![0].length).reverse();
  return structure.match(/Cl|Br|[CNOS]/g)!.map((_, i) => chain[i] ?? "");
};

const on = (word: string, structure: string, kind: Row["kind"] = "suffix"): Row => ({ word, kind, structure: `*${structure}`, locants: lettered(structure), onRing: true, rule: "P-15.6.1.1", status: "read", source: "calculated" });

/** Groups on the last carbon of a saturated chain. */
const CHAINS = [["methan", "meth", "C"], ["ethan", "eth", "CC"], ["propan", "prop", "CCC"], ["butan", "but", "CCCC"]] as const;
/** Acids, whose carbon is one of the chain: the stem of the acid, those of its amide and its nitrile. */
const ACIDS = [["acet", "acet", "aceto", "C"], ["propion", "propion", "propio", "CC"], ["propano", "propan", "propane", "CC"], ["butyr", "butyr", "butyro", "CCC"], ["butano", "butan", "butane", "CCC"]] as const;

export const CONJUNCTIVE: Row[] = [
  ...CHAINS.flatMap(([stem, group, chain]) => [
    on(`${stem}ol`, `${chain}O`),
    on(`${stem}amine`, `${chain}N`),
    on(`${group}ylamine`, `${chain}N`),
    on(`${stem}ethiol`, `${chain}S`),
    on(`${stem}esulfonic acid`, `${chain}S(=O)(=O)O`),
  ]),
  ...ACIDS.flatMap(([acid, amide, nitrile, chain]) => [
    on(`${acid}ic acid`, `${chain}C(=O)O`),
    on(`${acid}ate`, `${chain}C(=O)O`, "ester"),
    on(`${amide}amide`, `${chain}C(=O)N`),
    ...(["Cl", "Br"] as const).map((x) => on(`${acid}yl ${x === "Cl" ? "chloride" : "bromide"}`, `${chain}C(=O)${x}`)),
    on(`${nitrile}nitrile`, `${chain}C#N`),
  ]),
];
