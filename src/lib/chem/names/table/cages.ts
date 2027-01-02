import type { Row } from "../table";

const TIMES = ["", "di", "tri", "tetra", "penta", "hexa"];
/** What says rings joined through single atoms (P-24.2), `value` again how many rings. */
const SPIROS = TIMES.map((many, i): Row => ({ word: `${many}spiro`, kind: "cage", value: i + 2, spiro: true, rule: i === 0 ? "P-24.2.1" : "P-24.2.2", status: "preferred", source: "read" }));

const MANY = ["bi", "tri", "tetra", "penta", "hexa", "hepta", "octa", "nona", "deca"];

/** What says a bridged skeleton, its descriptor in brackets after it: `value` is how many rings it has. */
const CYCLOS = MANY.map((many, i): Row => ({ word: `${many}cyclo`, kind: "cage", value: i + 2, rule: i === 0 ? "P-23.2.2" : i === 1 ? "P-23.2.5.1" : "P-23.2.6.1.1", status: "preferred", source: "read" }));

/** The bridged parents that keep a name (P-23.7, table 2.6), numbered as their systematic names are. */
const ADAMANTANE = { structure: "C12CC3CC(CC(C1)C3)C2", locants: ["1", "2", "3", "4", "5", "6", "7", "8", "10", "9"] };
export const CAGES: Row[] = [
  ...CYCLOS,
  ...SPIROS,
  { word: "adamantan(e)", kind: "parent", ...ADAMANTANE, rule: "P-23.7", status: "preferred", source: "read" },
  // (the group's older word: "1-adamantyl")
  { word: "adamantyl", kind: "parent", attached: true, ...ADAMANTANE, rule: "P-23.7", status: "read", source: "calculated" },
  { word: "cuban(e)", kind: "parent", structure: "C12C3C4C5C3C2C5C14", locants: ["1", "2", "3", "4", "5", "6", "7", "8"], rule: "P-23.7", status: "preferred", source: "read" },
  { word: "quinuclidin(e)", kind: "parent", structure: "N12CCC(CC1)CC2", locants: ["1", "2", "3", "4", "5", "6", "8", "7"], rule: "P-23.7", status: "general", source: "read" },
  // (everyday words, only read; those that stand alone take no groups, their places not being the same everywhere)
  { word: "norbornan(e)", kind: "parent", structure: "C1CC2CCC1C2", locants: ["2", "3", "4", "5", "6", "1", "7"], rule: "P-23.2.2", status: "read", source: "calculated" },
  // (its stem, whose double bonds have places: "norborn-5-en-2-ol", "5-norbornen-2-ol", "2,5-norbornadiene")
  { word: "norborn", kind: "skeleton", structure: "C1CC2CCC1C2", locants: ["2", "3", "4", "5", "6", "1", "7"], last: ["6"], rule: "P-23.2.2", status: "read", source: "calculated" },
  ...([["norbornen(e)", "C1=CC2CCC1C2"], ["norbornadien(e)", "C1=CC2C=CC1C2"], ["dabco", "N12CCN(CC1)CC2"], ["dbu", "C1CCC2=NCCCN2CC1"], ["dbn", "C1CC2=NCCCN2C1"]] as const).map(([word, structure]): Row => ({ word, kind: "functional", structure, rule: "P-23.3.1", status: "read", source: "calculated", substitution: "none" })),
];
