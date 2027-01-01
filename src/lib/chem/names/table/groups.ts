import type { Row, Status } from "../table";

const prefix = (word: string, structure: string, rule: string, status: Status = "preferred", more: Partial<Row> = {}): Row => ({ word, kind: "prefix", structure, rule, status, source: "read", ...more });
const SIX = ["1", "2", "3", "4", "5", "6"];

/** Substituents with a name of their own. One without `locants` takes no group (P-29.6.1, P-29.6.2.2). */
export const PREFIXES: Row[] = [
  prefix("fluoro", "*F", "P-35.2.1"),
  prefix("chloro", "*Cl", "P-35.2.1"),
  prefix("bromo", "*Br", "P-35.2.1"),
  prefix("iodo", "*I", "P-35.2.1"),
  prefix("nitro", "*[N+](=O)[O-]", "P-61.5.1"),
  prefix("azido", "*N=[N+]=[N-]", "P-35.2.1"),
  prefix("hydroxy", "*O", "P-35.2.1"),
  prefix("oxo", "*=O", "P-35.2.1"),
  prefix("amino", "*N", "P-35.2.1", "preferred", { locants: ["N"] }),
  prefix("imino", "*=N", "P-35.2.1", "preferred", { locants: ["N"] }),
  prefix("cyano", "*C#N", "P-35.2.1"),
  prefix("isocyano", "*[N+]#[C-]", "P-35.2.1"),
  prefix("isocyanato", "*N=C=O", "P-35.2.1"),
  prefix("isothiocyanato", "*N=C=S", "P-35.2.1"),
  prefix("carboxy", "*C(=O)O", "P-35.2.1"),
  prefix("sulfo", "*S(=O)(=O)O", "P-35.2.1"),
  prefix("sulfanyl", "*S", "P-35.2.2", "preferred", { locants: ["S"], apart: true }),
  prefix("mercapto", "*S", "P-63.1.5", "read"),
  prefix("sulfanylidene", "*=S", "P-35.2.2", "preferred", { apart: true }),
  prefix("thioxo", "*=S", "P-35.2.2", "general"),
  prefix("formyl", "*C=O", "P-65.1.1.1"),
  prefix("carbamoyl", "*C(=O)N", "P-65.2.1.5", "preferred", { locants: ["", "", "N"] }),
  prefix("sulfamoyl", "*S(=O)(=O)N", "P-65.3.2.3", "preferred", { locants: ["", "", "", "N"] }),
  prefix("oxy", "*O", "P-63.2.2.1.1", "preferred", { needs: "a group", locants: ["*"] }),
  prefix("thio", "*S", "P-63.2.2.1.2", "general", { needs: "a group", locants: ["*"] }),
  prefix("carbonyl", "*C=O", "P-65.6.3.2.3", "preferred", { needs: "a group", locants: ["*", ""] }),
  prefix("phenyl", "*C1=CC=CC=C1", "P-29.6.1", "preferred", { locants: SIX }),
  prefix("phenoxy", "*OC1=CC=CC=C1", "P-63.2.2.2", "preferred", { locants: ["", ...SIX] }),
  prefix("methylene", "*=C", "P-29.6.1", "general", { locants: ["1"] }),
  prefix("tert-butyl", "*C(C)(C)C", "P-29.6.1"),
  prefix("tert-butoxy", "*OC(C)(C)C", "P-63.2.2.2"),
  prefix("isopropyl", "*C(C)C", "P-29.6.2.2", "general"),
  prefix("isopropylidene", "*=C(C)C", "P-29.6.2.2", "general"),
  prefix("isopropoxy", "*OC(C)C", "P-63.2.2.2", "general"),
  prefix("isopropenyl", "*C(C)=C", "P-32.3", "general"),
  prefix("isobutyl", "*CC(C)C", "P-29.6.3", "read"),
  prefix("sec-butyl", "*C(C)CC", "P-29.6.3", "read"),
  prefix("isopentyl", "*CCC(C)C", "P-29.6.3", "read"),
  prefix("tert-pentyl", "*C(C)(C)CC", "P-29.6.3", "read"),
  prefix("neopentyl", "*CC(C)(C)C", "P-29.6.3", "read"),
  prefix("isobutoxy", "*OCC(C)C", "P-63.2.2.2", "read"),
  prefix("sec-butoxy", "*OC(C)CC", "P-63.2.2.2", "read"),
];

const suffix = (word: string, structure: string, more: Partial<Row> = {}): Row => ({ word, kind: "suffix", structure, rule: "P-33.2.1", status: "preferred", source: "read", ...more });

/** The principal characteristic groups (P-33.2.1, table 3.3). A suffix that holds the chain's own carbon stands at its end. */
export const SUFFIXES: Row[] = [
  suffix("carboxylic acid", "*C(=O)O"),
  suffix("oic acid", "*(=O)O", { at: "end" }),
  suffix("carboxamide", "*C(=O)N"),
  suffix("amide", "*(=O)N", { at: "end" }),
  suffix("carbonitrile", "*C#N"),
  suffix("nitrile", "*#N", { at: "end" }),
  suffix("carbaldehyde", "*C=O"),
  suffix("al", "*=O", { at: "end" }),
  suffix("one", "*=O", { at: "within" }),
  suffix("ol", "*O"),
  suffix("thiol", "*S", { rule: "P-63.1.5" }),
  suffix("amine", "*N"),
  suffix("imine", "*=N"),
  suffix("sulfonic acid", "*S(=O)(=O)O"),
  suffix("sulfinic acid", "*S(=O)O"),
  suffix("sulfonamide", "*S(=O)(=O)N", { rule: "P-66.1.1.2" }),
  suffix("sulfinamide", "*S(=O)N", { rule: "P-66.1.1.2" }),
  suffix("sulfonate", "*S(=O)(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
  suffix("sulfinate", "*S(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
  // (the acyl groups: what is put on the parent's atom, and the atom it is attached by is the carbon or sulfur of the acid)
  suffix("oyl", "*=O", { kind: "acyl", at: "end", rule: "P-65.1.7.4.1" }),
  suffix("carbonyl", "*C=O", { kind: "acyl", rule: "P-65.1.7.4.1" }),
  suffix("sulfonyl", "*S(=O)=O", { kind: "acyl", rule: "P-65.3.2.2.2" }),
  suffix("sulfinyl", "*S=O", { kind: "acyl", rule: "P-65.3.2.2.2" }),
  // (an amide's group held by its N: the last "e" of the amide's name turned into "o")
  ...([["amido", "*(=O)N", { at: "end" }], ["carboxamido", "*C(=O)N", {}], ["sulfonamido", "*S(=O)(=O)N", {}], ["sulfinamido", "*S(=O)N", {}]] as const).map(([w, s, more]) => suffix(w, s, { kind: "acyl", rule: "P-66.1.1.4.3", ...more })),
  suffix("oate", "*(=O)O", { kind: "ester", at: "end", rule: "P-65.6.3.2.1" }),
  suffix("carboxylate", "*C(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
];
