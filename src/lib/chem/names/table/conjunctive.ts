/**
 * A chain with its principal group, named whole after the ring its other end is on (P-15.6.1): "pyridine-3-methanol", "3-pyridinemethanol".
 * Read, and never written: the substitutive name is the preferred one (P-51.1.2).
 */
import type { Row } from "../table";

const on = (word: string, structure: string, kind: Row["kind"] = "suffix"): Row => ({ word, kind, structure: `*${structure}`, onRing: true, rule: "P-15.6.1.1", status: "read", source: "calculated" });

/** Groups on the last carbon of a saturated chain. */
const CHAINS = [["methan", "meth", "C"], ["ethan", "eth", "CC"], ["propan", "prop", "CCC"], ["butan", "but", "CCCC"]] as const;
/** Acids, whose carbon is one of the chain: the stem of the acid, those of its amide and its nitrile. */
const ACIDS = [["acet", "acet", "acet", "C"], ["propion", "propion", "propion", "CC"], ["propano", "propan", "propane", "CC"], ["butyr", "butyr", "butyr", "CCC"], ["butano", "butan", "butane", "CCC"]] as const;

export const CONJUNCTIVE: Row[] = [
  ...CHAINS.flatMap(([stem, group, chain]) => [
    on(`${stem}ol`, `${chain}O`),
    on(`${stem}amin(e)`, `${chain}N`),
    on(`${group}ylamin(e)`, `${chain}N`),
    on(`${stem}ethiol`, `${chain}S`),
    on(`${stem}esulfonic acid`, `${chain}S(=O)(=O)O`),
  ]),
  ...ACIDS.flatMap(([acid, amide, nitrile, chain]) => [
    on(`${acid}ic acid`, `${chain}C(=O)O`),
    on(`${acid}at(e)`, `${chain}C(=O)O`, "ester"),
    on(`${amide}amid(e)`, `${chain}C(=O)N`),
    on(nitrile.endsWith("e") ? `${nitrile}nitril(e)` : `${nitrile}onitril(e)`, `${chain}C#N`),
  ]),
];
