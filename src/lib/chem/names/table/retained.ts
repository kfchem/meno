import type { Row, Status } from "../table";
import { byLetter, namedAfter } from "./acidWords";

const RING = "C1=CC=CC=C1";
const SIX = ["1", "2", "3", "4", "5", "6"];
const PRIMED = SIX.map((l) => `${l}'`);
const row = (word: string, kind: Row["kind"], structure: string, rule: string, status: Status, locants?: readonly string[], more: Partial<Row> = {}): Row => ({ word, kind, structure, rule, status, source: "read", ...(locants ? { locants } : {}), ...more });
const none = { substitution: "none" } as const;
const listed = { substitution: "listed" } as const;

/** Parents that keep a name of their own (P-22.1.3, P-31.1.2.1, P-34.1, P-63.1.1, P-64.2.1.2). Locants are those of the name by the rules. */
export const KEPT: Row[] = [
  row("toluen(e)", "parent", `C${RING}`, "P-22.1.3", "preferred", ["", ...SIX], listed),
  { word: "xylen(e)", kind: "parent", isomers: { "1,2": "CC1=C(C)C=CC=C1", "1,3": "CC1=CC(C)=CC=C1", "1,4": "CC1=CC=C(C)C=C1", o: "CC1=C(C)C=CC=C1", m: "CC1=CC(C)=CC=C1", p: "CC1=CC=C(C)C=C1" }, ...none, rule: "P-22.1.3", status: "preferred", source: "read" },
  row("mesitylen(e)", "parent", "CC1=CC(C)=CC(C)=C1", "P-22.1.3", "general", undefined, none),
  row("styren(e)", "parent", `C=C${RING}`, "P-31.1.3.4", "general", ["\u03b2", "\u03b1", ...SIX]),
  row("acetylen(e)", "functional", "C#C", "P-31.1.2.1", "preferred", ["1", "2"], none),
  row("allen(e)", "functional", "C=C=C", "P-31.1.2.1", "general", ["1", "2", "3"]),
  row("isopren(e)", "functional", "C=C(C)C=C", "P-31.1.2.1", "general", undefined, none),
  row("phenol", "functional", `O${RING}`, "P-63.1.1.1", "preferred", ["", ...SIX]),
  row("anilin(e)", "functional", `N${RING}`, "P-62.2.1.1.1", "preferred", ["N", ...SIX]),
  row("anisol(e)", "functional", `CO${RING}`, "P-34.1.1.4", "preferred", ["", "", ...SIX], listed),
  // (the sulfide, with the places of anisole: "4-methylthioanisole")
  row("thioanisol(e)", "functional", `CS${RING}`, "P-63.2.5", "general", ["", "", ...SIX]),
  { word: "cresol", kind: "functional", isomers: { o: "OC1=C(C)C=CC=C1", m: "OC1=CC(C)=CC=C1", p: "OC1=CC=C(C)C=C1" }, ...none, rule: "P-63.1.1.2", status: "general", source: "read" },
  row("ethylene glycol", "functional", "OCCO", "P-63.1.1.2", "general", undefined, none),
  row("glycerol", "functional", "OCC(O)CO", "P-63.1.1.2", "general", undefined, none),
  row("pentaerythritol", "functional", "OCC(CO)(CO)CO", "P-63.1.1.2", "general", undefined, none),
  row("pinacol", "functional", "CC(C)(O)C(C)(C)O", "P-63.1.1.2", "general", undefined, none),
  row("thymol", "functional", "OC1=CC(C)=CC=C1C(C)C", "P-63.1.1.2", "general", undefined, none),
  row("pyrocatechol", "functional", "OC1=C(O)C=CC=C1", "P-63.1.1.2", "general", undefined, none),
  row("resorcinol", "functional", "OC1=CC(O)=CC=C1", "P-63.1.1.2", "general", ["", "1", "2", "3", "", "4", "5", "6"]),
  row("hydroquinon(e)", "functional", "OC1=CC=C(O)C=C1", "P-63.1.1.2", "general", ["", "1", "2", "3", "4", "", "5", "6"]),
  row("picric acid", "functional", "OC1=C([N+](=O)[O-])C=C([N+](=O)[O-])C=C1[N+](=O)[O-]", "P-63.1.1.2", "general", undefined, none),
  row("aceton(e)", "functional", "CC(=O)C", "P-64.2.1.2", "general", ["1", "2", "", "3"]),
  row("keten(e)", "functional", "C=C=O", "P-64.2.1.2", "general", undefined, none),
  row("benzophenon(e)", "functional", `O=C(${RING})C2=CC=CC=C2`, "P-64.2.1.2", "general", ["", "", ...SIX, ...PRIMED], none),
  { word: "benzoquinon(e)", kind: "functional", isomers: { "1,4": "O=C1C=CC(=O)C=C1" }, locants: ["", "1", "2", "3", "4", "", "5", "6"], rule: "P-64.2.1.2", status: "general", source: "read" },
  row("formamide", "functional", "NC=O", "P-66.1.1.1.2.2", "preferred", ["N", "", ""]),
  row("acetamide", "functional", "NC(=O)C", "P-66.1.1.1.2.1", "preferred", ["N", "", "", "2"]),
  row("benzamide", "functional", `NC(=O)${RING}`, "P-66.1.1.1.2.1", "preferred", ["N", "", "", ...SIX]),
  // (four of the hydrazides that keep a name, and those of acids with one in general use)
  row("formohydrazide", "functional", "NNC=O", "P-66.3.1.2.1", "preferred", ["N'", "N", "", ""]),
  row("acetohydrazide", "functional", "NNC(=O)C", "P-66.3.1.2.1", "preferred", ["N'", "N", "", "", "2"]),
  row("benzohydrazide", "functional", `NNC(=O)${RING}`, "P-66.3.1.2.1", "preferred", ["N'", "N", "", "", ...SIX]),
  row("oxalohydrazide", "functional", "NNC(=O)C(=O)NN", "P-66.3.1.2.1", "preferred", ["N'1", "N1", "", "", "", "", "N2", "N'2"]),
  row("nicotinohydrazide", "functional", "NNC(=O)C1=CN=CC=C1", "P-66.3.1.2.3", "read", ["N'", "N", "", "", "3", "2", "1", "6", "5", "4"]),
  row("isonicotinohydrazide", "functional", "NNC(=O)C1=CC=NC=C1", "P-66.3.1.2.3", "read", ["N'", "N", "", "", "4", "3", "2", "1", "6", "5"]),
  row("salicylohydrazide", "functional", "NNC(=O)C1=C(O)C=CC=C1", "P-66.3.1.2.3", "read", ["N'", "N", "", "", "1", "2", "", "3", "4", "5", "6"]),
  row("oxamide", "functional", "NC(=O)C(=O)N", "P-66.1.1.1.2.1", "preferred", ["N1", "", "", "", "", "N2"]),
  row("acetonitrile", "functional", "N#CC", "P-66.5.1.2.1", "preferred", ["", "", "2"]),
  row("benzonitrile", "functional", `N#C${RING}`, "P-66.5.1.2.1", "preferred", ["", "", ...SIX]),
  row("formonitrile", "functional", "N#C", "P-66.5.1.2.1", "preferred", undefined, none),
  row("oxalonitrile", "functional", "N#CC#N", "P-66.5.1.2.1", "preferred", undefined, none),
  row("formaldehyde", "functional", "O=C", "P-66.6.1.2.1", "preferred", undefined, none),
  row("acetaldehyde", "functional", "O=CC", "P-66.6.1.2.1", "preferred", ["", "", "2"]),
  row("benzaldehyde", "functional", `O=C${RING}`, "P-66.6.1.2.1", "preferred", ["", "", ...SIX]),
  row("methanediimin(e)", "functional", "N=C=N", "P-62.3.1.4", "preferred", ["N", "", "N'"]),
  // (names of their own for the compounds of sulfur with =N-; the preferred ones are on "sulfanone" and "sulfanimine")
  ...["sulfoximide", "sulfoximine"].map((w) => row(w, "functional", "[SH2](=O)=N", "P-68.4.3.6", "general", ["S", "", "N"])),
  ...["sulfimide", "sulfilimine"].map((w) => row(w, "functional", "[SH2]=N", "P-68.4.3.3", "general", ["S", "N"])),
  row("urea", "functional", "NC(=O)N", "P-66.1.6.1.1.1", "preferred", ["N", "", "", "N'"], { also: { "1": "N", "3": "N'" } }),
  row("thiourea", "functional", "NC(=S)N", "P-66.1.6.1.3.1", "preferred", ["N", "", "", "N'"], { also: { "1": "N", "3": "N'" } }),
  // (guanidine's places, P-66.4.1.2.1.1; by numbers in 1979)
  row("guanidin(e)", "functional", "NC(=N)N", "P-34.1.1.5", "preferred", ["N", "", "N''", "N'"], { also: { "1": "N", "2": "N''", "3": "N'" } }),
  row("formazan", "functional", "N=NC=NN", "P-34.1.1.5", "preferred"),
  row("hydroxylamin(e)", "functional", "NO", "P-34.1.1.5", "preferred", ["N", "O"]),
];

const GENERAL = "P-65.1.1.2.2";
type Acid = [stem: string, rest: string, locants: readonly string[], rule: string, status: Status, acyl: string | null, more?: Partial<Row>];
/** Acids by what is on their first hydroxy group: the acid, its ester and, where one hydroxy group only is there, its acyl group are made from it. */
/** A straight chain's acid with every double bond at `at` of one geometry. */
const unsaturated = (stem: string, n: number, at: readonly number[], mark: "E" | "Z"): Acid => [stem, `C(=O)${Array.from({ length: n - 1 }, (_, i) => `${at.includes(i + 1) ? "=" : ""}C`).join("")}`, ["", "", ...Array.from({ length: n - 1 }, (_, i) => String(i + 2))], "P-65.1.2.1", "read", stem.endsWith("eno") ? null : `${stem}oyl`, { ...none, marks: at.map((a) => `${a}${mark}`).join(",") }];
const ACIDS: Acid[] = [
  ["acet", "C(=O)C", ["", "", "2"], "P-65.1.1.1", "preferred", "acetyl"],
  ["benzo", `C(=O)${RING}`, ["", "", ...SIX], "P-65.1.1.1", "preferred", "benzoyl"],
  ["carbonocyanid", "C(=O)C#N", ["", "", "", ""], "P-65.2.1.4", "preferred", null],
  ["form", "C=O", ["", ""], "P-65.1.1.1", "preferred", null, listed],
  ["oxal", "C(=O)C(=O)O", ["", "", "", "", ""], "P-65.1.1.1", "preferred", null],
  ["oxam", "C(=O)C(=O)N", ["", "", "", "", "N"], "P-65.1.1.1", "preferred", "oxamoyl"],
  ["carbam", "C(=O)N", ["", "", "N"], "P-65.2.1.1", "preferred", null],
  ["carbon", "C(=O)O", ["", "", ""], "P-65.2.1", "preferred", null],
  ["phthal", "C(=O)C1=C(C(=O)O)C=CC=C1", ["", "", "1", "2", "", "", "", "3", "4", "5", "6"], "P-65.1.1.2.1", "general", null],
  ["isophthal", "C(=O)C1=CC(C(=O)O)=CC=C1", ["", "", "1", "2", "3", "", "", "", "4", "5", "6"], "P-65.1.1.2.1", "general", null],
  ["terephthal", "C(=O)C1=CC=C(C(=O)O)C=C1", ["", "", "1", "2", "3", "4", "", "", "", "5", "6"], "P-65.1.1.2.1", "general", null],
  ["propion", "C(=O)CC", ["", "", "2", "3"], GENERAL, "general", "propionyl", none],
  ["butyr", "C(=O)CCC", ["", "", "2", "3", "4"], GENERAL, "general", "butyryl", none],
  ["palmit", `C(=O)${"C".repeat(15)}`, ["", "", ...Array.from({ length: 15 }, (_, i) => String(i + 2))], GENERAL, "general", "palmitoyl", none],
  ["stear", `C(=O)${"C".repeat(17)}`, ["", "", ...Array.from({ length: 17 }, (_, i) => String(i + 2))], GENERAL, "general", "stearoyl", none],
  ["acryl", "C(=O)C=C", ["", "", "2", "3"], GENERAL, "general", "acryloyl", none],
  ["methacryl", "C(=O)C(C)=C", ["", "", "2", "", "3"], GENERAL, "general", "methacryloyl", none],
  ["ole", `C(=O)${"C".repeat(7)}C=C${"C".repeat(8)}`, ["", "", ...Array.from({ length: 17 }, (_, i) => String(i + 2))], GENERAL, "general", "oleoyl", { ...none, marks: "9Z" }],
  ["malon", "C(=O)CC(=O)O", ["", "", "2", "", "", ""], GENERAL, "general", null, none],
  ["succin", "C(=O)CCC(=O)O", ["", "", "2", "3", "", "", ""], GENERAL, "general", null, none],
  ["glutar", "C(=O)CCCC(=O)O", ["", "", "2", "3", "4", "", "", ""], GENERAL, "general", null, none],
  ["adip", "C(=O)CCCCC(=O)O", ["", "", "2", "3", "4", "5", "", "", ""], GENERAL, "general", null, none],
  ["fumar", "C(=O)C=CC(=O)O", ["", "", "2", "3", "", "", ""], GENERAL, "general", null, { ...none, marks: "2E" }],
  ["male", "C(=O)C=CC(=O)O", ["", "", "2", "3", "", "", ""], GENERAL, "general", null, { ...none, marks: "2Z" }],
  ["nicotin", "C(=O)C1=CN=CC=C1", ["", "", "3", "2", "1", "6", "5", "4"], GENERAL, "general", null, none],
  ["isonicotin", "C(=O)C1=CC=NC=C1", ["", "", "4", "3", "2", "1", "6", "5"], GENERAL, "general", null, none],
  ["lact", "C(=O)C(O)C", ["", "", "2", "", "3"], "P-65.1.1.2.3", "general", null, none],
  ["mal", "C(=O)C(O)CC(=O)O", ["", "", "2", "", "3", "", "", ""], GENERAL, "read", null, none],
  ["glycer", "C(=O)C(O)CO", ["", "", "2", "", "3", ""], "P-65.1.1.2.3", "general", null, none],
  ["pyruv", "C(=O)C(=O)C", ["", "", "2", "", "3"], "P-65.1.1.2.3", "general", null, none],
  ["tartar", "C(=O)C(O)C(O)C(=O)O", ["", "", "2", "", "3", "", "", "", ""], "P-65.1.1.2.3", "general", null, none],
  ["citr", "C(=O)CC(O)(C(=O)O)CC(=O)O", ["", "", "", "", "", "", "", "", "", "", "", ""], "P-65.1.1.2.3", "general", null, none],
  // (kept by use alone: read, never written)
  ...([["linole", 18, [9, 12]], ["alpha-linolen", 18, [9, 12, 15]], ["gamma-linolen", 18, [6, 9, 12]], ["arachidon", 20, [5, 8, 11, 14]], ["eicosapentaeno", 20, [5, 8, 11, 14, 17]], ["docosahexaeno", 22, [4, 7, 10, 13, 16, 19]],
    ["myristole", 14, [9]], ["palmitole", 16, [9]], ["eruc", 22, [13]], ["nervon", 24, [15]], ["clupanodon", 22, [7, 10, 13, 16, 19]], ["stearidon", 18, [6, 9, 12, 15]], ["adren", 22, [7, 10, 13, 16]]] as const).map(([stem, n, at]) => unsaturated(stem, n, at, "Z")),
  ...([["laur", 12], ["myrist", 14], ["arachid", 20], ["behen", 22], ["lignocer", 24]] as const).map(([stem, n]): Acid => [stem, `C(=O)${"C".repeat(n - 1)}`, ["", "", ...Array.from({ length: n - 1 }, (_, i) => String(i + 2))], GENERAL, "read", `${stem}oyl`, none]),
  unsaturated("elaid", 18, [9], "E"), unsaturated("vaccen", 18, [11], "E"),
];

/** What is not named after an acid: nothing (an empty list), or the words of these endings, which are another compound's, two compounds', or have a row of their own. */
const NO_MORE: Readonly<Record<string, readonly string[]>> = { mal: [], tartar: [], citr: [], glycer: [], eicosapentaeno: [], docosahexaeno: [], propion: ["onitril", "aldehyd"], butyr: ["aldehyd"], acryl: ["amid", "onitril"], malon: ["onitril"], succin: ["onitril"] };
/** Acids that keep their names, their esters (P-65.6.3.2.1) and acyl groups (P-65.1.7.2, P-65.1.7.3.1). */
export const KEPT_ACIDS: Row[] = ACIDS.flatMap(([stem, rest, locants, rule, status, acyl, own]) => {
  const more = status === "preferred" ? own : { ...byLetter(locants), ...own };
  return [
    row(`${stem}ic acid`, "functional", `O${rest}`, rule, status, ["", ...locants], more),
    // (tartrate is the one that is not its acid's stem)
    row(`${stem === "tartar" ? "tartr" : stem}at(e)`, "functional", `O${rest}`, "P-65.6.3.2.1", status, ["", ...locants], { ...more, ester: true }),
    ...(acyl ? [row(acyl, "prefix", `*${rest}`, status === "preferred" ? "P-65.1.7.2" : "P-65.1.7.3.1", status, locants, { ...more, acyl: true })] : []),
  ...(status === "preferred" || NO_MORE[stem]?.length === 0 ? [] : namedAfter(stem, rest, locants, own, NO_MORE[stem])),
  ];
});

/** The esters of nitric and nitrous acid (P-67.1.3.2). */
export const NITRIC_ESTERS: Row[] = [
  row("nitrat(e)", "functional", "O[N+](=O)[O-]", "P-67.1.3.2", "preferred", ["", "", "", ""], { ester: true }),
  row("nitrit(e)", "functional", "ON=O", "P-67.1.3.2", "preferred", ["", "", ""], { ester: true }),
];

/** Groups that keep a name of their own (P-29.6, P-62.2.1.1.1, P-65.6.3.2.3). */
export const KEPT_PREFIXES: Row[] = [
  row("benzyl", "prefix", `*C${RING}`, "P-29.6.1", "preferred", ["\u03b1", ...SIX], listed),
  row("benzylidene", "prefix", `*=C${RING}`, "P-29.6.1", "preferred", ["", ...SIX], listed),
  row("benzylidyne", "prefix", `*#C${RING}`, "P-29.6.1", "preferred", ["", ...SIX], listed),
  row("trityl", "prefix", `*C(${RING})(C2=CC=CC=C2)C3=CC=CC=C3`, "P-29.6.2.2", "general", undefined, none),
  { word: "tolyl", kind: "prefix", isomers: { o: "*C1=C(C)C=CC=C1", m: "*C1=CC(C)=CC=C1", p: "*C1=CC=C(C)C=C1" }, ...none, rule: "P-29.6.2.3", status: "general", source: "read" },
  row("phenethyl", "prefix", `*CC${RING}`, "P-29.6.3", "read"),
  // (the 2 is the chain's, as in "2-phenylethyl")
  row("2-phenethyl", "prefix", `*CC${RING}`, "P-29.6.3", "read"),
  row("benzhydryl", "prefix", `*C(${RING})C2=CC=CC=C2`, "P-29.6.3", "read"),
  row("anilino", "prefix", `*N${RING}`, "P-62.2.1.1.1", "preferred", ["N", ...SIX]),
  row("formamido", "prefix", "*NC=O", "P-66.1.1.4.3", "preferred", ["N", "C", ""]),
  row("oxalo", "prefix", "*C(=O)C(=O)O", "P-65.1.2.2.3", "preferred"),
  row("acetamido", "prefix", "*NC(=O)C", "P-66.1.1.4.3", "preferred", ["N", "", "", "2"]),
  row("glycolamido", "prefix", "*NC(=O)CO", "P-66.1.1.4.3", "general", ["N", "", "", "2", ""]),
  row("benzamido", "prefix", `*NC(=O)${RING}`, "P-66.1.1.4.3", "preferred", ["N", "", "", ...SIX]),
  row("piperidino", "prefix", "*N1CCCCC1", "P-63.2.2.1.1", "general", SIX),
  // (the other rings held by their nitrogen in the same older way: morpholin-4-yl, pyrrolidin-1-yl, piperazin-1-yl)
  row("morpholino", "prefix", "*N1CCOCC1", "P-29.3.3", "read", ["4", "3", "2", "1", "6", "5"]),
  row("thiomorpholino", "prefix", "*N1CCSCC1", "P-29.3.3", "read", ["4", "3", "2", "1", "6", "5"]),
  row("pyrrolidino", "prefix", "*N1CCCC1", "P-29.3.3", "read", ["1", "2", "3", "4", "5"]),
  row("piperazino", "prefix", "*N1CCNCC1", "P-29.3.3", "read", SIX),
  row("acetoxy", "prefix", "*OC(=O)C", "P-65.6.3.2.3", "general", ["", "", "", "2"]),
  row("seleno", "prefix", "*[SeH]", "P-63.2.2.1.2", "general", ["*"], { needs: "a group" }),
  row("selanyl", "prefix", "*[SeH]", "P-63.2.2.1.2", "preferred", ["Se"]),
  row("disulfanyl", "prefix", "*SS", "P-63.1.5", "preferred", ["1", "2"]),
  row("sulfonyl", "prefix", "*S(=O)=O", "P-65.3.2.2.2", "general", ["*", "", ""], { needs: "a group" }),
  row("sulfinyl", "prefix", "*S=O", "P-65.3.2.2.2", "general", ["*", ""], { needs: "a group" }),
  row("sulfonimidoyl", "prefix", "*S(=O)=N", "P-65.3.2.2.2", "general", ["*", "", ""], { needs: "a group", also: { S: "*" } }),
  // (the older "organylazo", a diazenyl with the group on its other nitrogen)
  row("azo", "prefix", "*N=N", "P-68.3.1.3.2.2", "read", ["", "*"], { needs: "a group" }),
];

const word = (w: string, structure: string, rule: string): Row => ({ word: w, kind: "class", structure, rule, status: "general", source: "read" });
/** The names of a class that stand last, the groups on it named before, each a word of its own (P-15.2). `*`: where a group goes. */
export const CLASSES: Row[] = [
  word("ether", "*O*", "P-63.2.4.1"),
  word("sulfide", "*S*", "P-63.2.5"),
  word("selenide", "*[Se]*", "P-63.2.5"),
  word("peroxide", "*OO*", "P-63.3.1"),
  word("disulfide", "*SS*", "P-63.3.1"),
  word("trisulfide", "*SSS*", "P-63.3.1"),
  word("tetrasulfide", "*SSSS*", "P-63.3.1"),
  word("diselenide", "*[Se][Se]*", "P-63.3.1"),
  word("sulfoxide", "*S(*)=O", "P-63.6"),
  word("sulfone", "*S(*)(=O)=O", "P-63.6"),
  word("ketone", "*C(*)=O", "P-64.2.2.1"),
  word("diketone", "*C(=O)C(*)=O", "P-64.2.2.1"),
  word("alcohol", "*O", "P-63.1.2"),
  ...[["fluoride", "F"], ["chloride", "Cl"], ["bromide", "Br"], ["iodide", "I"]].map(([w, el]) => word(w, `*${el}`, "P-15.2")),
  word("azide", "*N=[N+]=[N-]", "P-15.2"),
  word("isocyanate", "*N=C=O", "P-15.2"),
  word("isothiocyanate", "*N=C=S", "P-15.2"),
  word("cyanate", "*OC#N", "P-15.2"),
  word("thiocyanate", "*SC#N", "P-15.2"),
  word("sulfite", "*OS(=O)O*", "P-67.1.3.1"),
  { word: "hydrogen", kind: "acid hydrogen", rule: "P-65.6.3.3.5", status: "preferred", source: "read" },
];
