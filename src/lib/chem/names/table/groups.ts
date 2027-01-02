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
  // (isotopes of hydrogen as groups, as they are in print beside the nuclide symbols of P-82.2.1)
  prefix("deuterio", "*[2H]", "P-82.2.1", "read"),
  prefix("deutero", "*[2H]", "P-82.2.1", "read"),
  prefix("tritio", "*[3H]", "P-82.2.1", "read"),
  prefix("nitroso", "*N=O", "P-61.5.1"),
  prefix("azido", "*N=[N+]=[N-]", "P-35.2.1"),
  prefix("hydroxy", "*O", "P-35.2.1"),
  prefix("hydroperoxy", "*OO", "P-63.4.2.2"),
  prefix("oxo", "*=O", "P-35.2.1"),
  prefix("amino", "*N", "P-35.2.1", "preferred", { locants: ["N"] }),
  prefix("hydrazinyl", "*NN", "P-68.3.1.2.1", "preferred", { locants: ["1", "2"] }),
  prefix("hydrazin-1-yl", "*NN", "P-14.3.4.4", "general", { locants: ["1", "2"] }),
  prefix("hydrazinylidene", "*=NN", "P-68.3.1.2.1", "preferred", { locants: ["", "2"] }),
  prefix("imino", "*=N", "P-35.2.1", "preferred", { locants: ["N"] }),
  prefix("cyano", "*C#N", "P-35.2.1"),
  prefix("isocyano", "*[N+]#[C-]", "P-35.2.1"),
  prefix("isocyanato", "*N=C=O", "P-35.2.1"),
  prefix("isothiocyanato", "*N=C=S", "P-35.2.1"),
  prefix("carboxy", "*C(=O)O", "P-35.2.1"),
  prefix("carbonoperoxoyl", "*C(=O)OO", "P-65.1.4.2"),
  prefix("sulfo", "*S(=O)(=O)O", "P-35.2.1"),
  prefix("sulfanyl", "*S", "P-35.2.2", "preferred", { locants: ["S"], apart: true }),
  prefix("mercapto", "*S", "P-63.1.5", "read", { locants: ["S"] }),
  prefix("sulfanylidene", "*=S", "P-35.2.2", "preferred", { apart: true }),
  prefix("thioxo", "*=S", "P-35.2.2", "general"),
  prefix("formyl", "*C=O", "P-65.1.1.1"),
  prefix("thiocarbamoyl", "*C(=S)N", "P-65.2.1.5", "read", { locants: ["", "", "N"], united: true }),
  prefix("carbamoyl", "*C(=O)N", "P-65.2.1.5", "preferred", { locants: ["", "", "N"] }),
  prefix("carbamothioyl", "*C(=S)N", "P-66.1.4.4", "preferred", { locants: ["", "", "N"] }),
  prefix("sulfamoyl", "*S(=O)(=O)N", "P-65.3.2.3", "preferred", { locants: ["", "", "", "N"] }),
  // (the acyl groups of the acids of hydrazine, with the places of its N where more is on them: P-66.3.2.1, P-14.3.4.4)
  ...([["carbonyl", "*C(=O)NN"], ["sulfonyl", "*S(=O)(=O)NN"], ["sulfinyl", "*S(=O)NN"]] as const).flatMap(([w, s]) => {
    const locants = [...(w === "sulfonyl" ? ["", "", ""] : ["", ""]), "1", "2"];
    return [prefix(`hydrazine${w}`, s, "P-66.3.2.1", "preferred", { locants, enclosed: true }), prefix(`hydrazine-1-${w}`, s, "P-66.3.2.1", "general", { locants })];
  }),
  // (kept for two oxygens in a row)
  prefix("peroxy", "*OO", "P-63.3.1", "preferred", { needs: "a group", locants: ["", "*"] }),
  // (without places: what is on their nitrogens has to say on which, and the double bond moves between them)
  prefix("carbamimidoyl", "*C(=N)N", "P-66.4.1.3.1", "preferred", { locants: ["", "N'", "N"] }),
  prefix("carbamimidamido", "*NC(=N)N", "P-66.4.1.2.1.3"),
  prefix("diazenyl", "*N=N", "P-68.3.1.3.2.2", "preferred", { locants: ["1", "2"] }),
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
  suffix("carbothioamide", "*C(=S)N", { rule: "P-66.1.4.1.1" }),
  suffix("thioamide", "*(=S)N", { at: "end", rule: "P-66.1.4.1.1" }),
  suffix("carboximidamide", "*C(N)=N", { rule: "P-66.4.1.1" }),
  suffix("imidamide", "*(N)=N", { at: "end", rule: "P-66.4.1.1" }),
  suffix("carbohydrazide", "*C(=O)NN", { rule: "P-66.3.1.1" }),
  ...["hydrazide", "ohydrazide"].map((w) => suffix(w, "*(=O)NN", { at: "end", rule: "P-66.3.1.1", ...(w === "hydrazide" ? {} : { status: "read" as const }) })),
  suffix("carboperoxoic acid", "*C(=O)OO", { rule: "P-65.1.4.1" }),
  suffix("peroxoic acid", "*(=O)OO", { at: "end", rule: "P-65.1.4.1" }),
  suffix("carboperoxoate", "*C(=O)OO", { kind: "ester", rule: "P-65.6.3.3.7.1" }),
  suffix("peroxoate", "*(=O)OO", { kind: "ester", at: "end", rule: "P-65.6.3.3.7.1" }),
  // (S for one O: on which the hydrogen is, or an ester's group, a letter says; an acid without it is given both ways)
  ...([["thioic ", "*(=O)S", "*(=S)O", "end"], ["carbothioic ", "*C(=O)S", "*C(=S)O", undefined]] as const).flatMap(([w, s, o, at]) =>
    ([["acid", s, { swapped: [{ structure: o }] }], ["s-acid", s, {}], ["o-acid", o, {}], ...(at ? [] : ([["s,s-acid", s, { only: 2, status: "read" }], ["o,o-acid", o, { only: 2, status: "read" }]] as const))] as const).map(([end, x, more]) => suffix(w + end, x, { at, rule: "P-65.1.5.1", ...(at ? { apart: true as const } : {}), ...more }))),
  // (selenium for one O, in the same way)
  ...([["selenoic ", "*(=O)[SeH]", "*(=[Se])O", "end"], ["carboselenoic ", "*C(=O)[SeH]", "*C(=[Se])O", undefined]] as const).flatMap(([w, se, o, at]) =>
    ([["acid", se, { swapped: [{ structure: o }] }], ["se-acid", se, {}], ["o-acid", o, {}]] as const).map(([end, x, more]) => suffix(w + end, x, { at, rule: "P-65.1.5.1", status: "read", ...(at ? { apart: true as const } : {}), ...more }))),
  suffix("dithioic acid", "*(=S)S", { at: "end", apart: true, enclosed: true, rule: "P-65.1.5.1" }),
  suffix("carbodithioic acid", "*C(=S)S", { rule: "P-65.1.5.1" }),
  ...([["thioate", "*(=O)S", "*(=S)O", "end"], ["dithioate", "*(=S)S", undefined, "end"], ["carbothioate", "*C(=O)S", "*C(=S)O", undefined], ["carbodithioate", "*C(=S)S", undefined, undefined],
    ["sulfonothioate", "*S(=O)(=O)S", "*S(=O)(=S)O", undefined], ["sulfinothioate", "*S(=O)S", "*S(=S)O", undefined]] as const).map(([w, s, o, at]) => suffix(w, s, { kind: "ester", at, rule: "P-65.6.3.3.7.1", ...(o ? { swapped: [{ structure: o }] } : {}), ...(at ? { apart: true as const } : {}), ...(w === "dithioate" ? { enclosed: true as const } : {}) })),
  // (=NH for the =O of an acid, and S for its O beside that; an ester of one has its group on the O or the S, and no letter says so: P-65.6.3.3.7.1)
  ...([["imidic", "imidate", "*(=N)O", "end"], ["carboximidic", "carboximidate", "*C(=N)O", undefined], ["imidothioic", "imidothioate", "*(=N)S", "end"], ["carboximidothioic", "carboximidothioate", "*C(=N)S", undefined]] as const)
    .flatMap(([acid, ester, s, at]) => [suffix(`${acid} acid`, s, { at, rule: "P-65.1.3.1" }), suffix(ester, s, { kind: "ester", at, rule: "P-65.1.3.1" })]),
  suffix("carbonitrile", "*C#N"),
  suffix("nitrile", "*#N", { at: "end" }),
  suffix("carbaldehyde", "*C=O"),
  suffix("carboxaldehyde", "*C=O", { status: "read" }),
  suffix("al", "*=O", { at: "end" }),
  suffix("one", "*=O", { at: "within" }),
  suffix("thial", "*=S", { at: "end", rule: "P-66.6.3" }),
  suffix("thione", "*=S", { at: "within", rule: "P-64.6.1" }),
  suffix("ol", "*O"),
  suffix("thiol", "*S", { rule: "P-63.1.5" }),
  suffix("peroxol", "*OO", { rule: "P-63.4.1" }),
  suffix("amine", "*N"),
  suffix("imine", "*=N"),
  suffix("sulfonic acid", "*S(=O)(=O)O"),
  suffix("sulfinic acid", "*S(=O)O"),
  suffix("sulfonamide", "*S(=O)(=O)N", { rule: "P-66.1.1.2" }),
  suffix("sulfinamide", "*S(=O)N", { rule: "P-66.1.1.2" }),
  suffix("sulfonohydrazide", "*S(=O)(=O)NN", { rule: "P-66.3.1.1" }),
  suffix("sulfinohydrazide", "*S(=O)NN", { rule: "P-66.3.1.1" }),
  suffix("sulfonate", "*S(=O)(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
  suffix("sulfinate", "*S(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
  // (the acyl groups: what is put on the parent's atom, and the atom it is attached by is the carbon or sulfur of the acid)
  suffix("oyl", "*=O", { kind: "acyl", at: "end", rule: "P-65.1.7.4.1" }),
  suffix("imidoyl", "*=N", { kind: "acyl", at: "end", rule: "P-65.1.7.2.2" }),
  suffix("carboximidoyl", "*C=N", { kind: "acyl", rule: "P-65.1.7.2.2", status: "read" }),
  suffix("carbonyl", "*C=O", { kind: "acyl", rule: "P-65.1.7.4.1" }),
  suffix("sulfonyl", "*S(=O)=O", { kind: "acyl", rule: "P-65.3.2.2.2" }),
  suffix("sulfinyl", "*S=O", { kind: "acyl", rule: "P-65.3.2.2.2" }),
  suffix("sulfonimidoyl", "*S(=O)=N", { kind: "acyl", rule: "P-65.3.2.2.2" }),
  // (an amide's group held by its N: the last "e" of the amide's name turned into "o")
  ...([["amido", "*(=O)N", { at: "end" }], ["carboxamido", "*C(=O)N", {}], ["sulfonamido", "*S(=O)(=O)N", {}], ["sulfinamido", "*S(=O)N", {}]] as const).map(([w, s, more]) => suffix(w, s, { kind: "acyl", rule: "P-66.1.1.4.3", ...more })),
  ...([["thioamido", "*(=S)N", { at: "end" }], ["carbothioamido", "*C(=S)N", {}], ["selenoamido", "*(=[Se])N", { at: "end" }], ["carboselenoamido", "*C(=[Se])N", {}]] as const).map(([w, s, more]) => suffix(w, s, { kind: "acyl", rule: "P-66.1.4.4", ...more })),
  suffix("oate", "*(=O)O", { kind: "ester", at: "end", rule: "P-65.6.3.2.1" }),
  suffix("carboxylate", "*C(=O)O", { kind: "ester", rule: "P-65.6.3.2.1" }),
];
