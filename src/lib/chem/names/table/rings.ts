import type { Row, Status } from "../table";

const atom = (word: string, el: string, value: number): Row => ({ word, kind: "atom", value, structure: el.length > 1 || el === "H" ? `[${el}]` : el, rule: "P-22.2.2.1.1", status: "preferred", source: "read" });

/** The sign of a bonding number that is not the usual one (P-14.1.3): the first is written, all are read. */
export const LAMBDAS = ["\u03bb", "\u03bb^", "lambda", "lambda^"] as const;
export const LAMBDA = LAMBDAS[0];

/** The atoms that stand in a ring or chain for carbon, the senior first, each with its bonding number (table 2.4). */
export const ATOMS: Row[] = [
  atom("fluor(a)", "F", 1),
  atom("chlor(a)", "Cl", 1),
  atom("brom(a)", "Br", 1),
  atom("iod(a)", "I", 1),
  atom("ox(a)", "O", 2),
  atom("thi(a)", "S", 2),
  atom("selen(a)", "Se", 2),
  atom("tellur(a)", "Te", 2),
  atom("az(a)", "N", 3),
  atom("phosph(a)", "P", 3),
  atom("ars(a)", "As", 3),
  atom("stib(a)", "Sb", 3),
  atom("bism(a)", "Bi", 3),
  atom("sil(a)", "Si", 4),
  atom("germ(a)", "Ge", 4),
  atom("stann(a)", "Sn", 4),
  atom("plumb(a)", "Pb", 4),
  atom("bor(a)", "B", 3),
  atom("alum(a)", "Al", 3),
  atom("gall(a)", "Ga", 3),
  atom("indig(a)", "In", 3),
  atom("thall(a)", "Tl", 3),
];

const A = ["O", "S", "Se", "Te", "Bi"];
const B = ["N", "Si", "Ge", "Sn", "Pb"];
const C = ["F", "Cl", "Br", "I", "P", "As", "Sb", "B", "Al", "Ga", "In", "Tl"];
const stem = (word: string, value: number, more: Partial<Row> = {}, rule = "P-22.2.2.1.1"): Row => ({ word, kind: "heteroring", value, rule, status: "preferred", source: "read", ...more });
const full = { full: true } as const;

/** The endings of a ring with heteroatoms by its size (table 2.5); in a ring of six the atom named last decides (P-22.2.2.1.6). */
export const STEMS: Row[] = [
  stem("iren(e)", 3, { nitrogen: "not alone" }, "P-22.2.2.1.5.1"),
  stem("irin(e)", 3, { nitrogen: "alone" }, "P-22.2.2.1.5.1"),
  stem("iran(e)", 3, { ...full, nitrogen: "none" }, "P-22.2.2.1.5.2"),
  stem("iridin(e)", 3, { ...full, nitrogen: "some" }, "P-22.2.2.1.5.2"),
  stem("et(e)", 4),
  stem("etan(e)", 4, { ...full, nitrogen: "none" }, "P-22.2.2.1.5.2"),
  stem("etidin(e)", 4, { ...full, nitrogen: "some" }, "P-22.2.2.1.5.2"),
  stem("ol(e)", 5),
  stem("olan(e)", 5, { ...full, nitrogen: "none" }, "P-22.2.2.1.5.2"),
  stem("olidin(e)", 5, { ...full, nitrogen: "some" }, "P-22.2.2.1.5.2"),
  stem("in(e)", 6, { last: [...A, ...B] }, "P-22.2.2.1.6"),
  stem("inin(e)", 6, { last: C }, "P-22.2.2.1.6"),
  stem("an(e)", 6, { ...full, last: A }, "P-22.2.2.1.6"),
  stem("inan(e)", 6, { ...full, last: [...B, ...C] }, "P-22.2.2.1.6"),
  ...["epin", "ocin", "onin", "ecin"].map((w, i) => stem(`${w}(e)`, i + 7)),
  ...["epan", "ocan", "onan", "ecan"].map((w, i) => stem(`${w}(e)`, i + 7, full)),
];

const inOrder = (structure: string) => Array.from({ length: (structure.match(/\[[A-Z][a-z]?\]|[CNOS]/g) ?? []).length }, (_, i) => String(i + 1));
const ring = (word: string, structure: string, more: Partial<Row> = {}): Row => ({ word, kind: "parent", structure, locants: inOrder(structure), rule: "P-22.2.1", status: "preferred", source: "read", ...more });
const mancude = (word: string, structure: string, more: Partial<Row> = {}): Row => ring(word, structure, { mancude: true, ...more });
const general = { status: "general" as Status };
// (one o of the two is left out: isoxazole)
const iso = (w: string) => (w.startsWith("o") ? "is" : "iso") + w;
const CHALCOGENS: [string, string][] = [["ox", "O"], ["thi", "S"], ["selen", "[Se]"], ["tellur", "[Te]"]];

/** Rings with heteroatoms that keep their names (tables 2.2 and 2.3), every atom written in the order of its locant. */
export const RINGS: Row[] = [
  mancude("furan", "O1C=CC=C1"),
  mancude("thiophen(e)", "S1C=CC=C1"),
  mancude("selenophen(e)", "[Se]1C=CC=C1"),
  mancude("tellurophen(e)", "[Te]1C=CC=C1"),
  mancude("pyrrol(e)", "N1C=CC=C1", { hydrogen: "1", heldBy: "2" }),
  mancude("imidazol(e)", "N1C=NC=C1", { hydrogen: "1", heldBy: "1" }),
  mancude("pyrazol(e)", "N1N=CC=C1", { hydrogen: "1", heldBy: "1" }),
  ...CHALCOGENS.flatMap(([w, el]) => [mancude(`${w}azol(e)`, `${el}1C=NC=C1`, general), mancude(`${iso(w)}azol(e)`, `${el}1N=CC=C1`, general)]),
  ...CHALCOGENS.flatMap(([w, el]) => [ring(`${w}azolidin(e)`, `${el}1CNCC1`, general), ring(`${iso(w)}azolidin(e)`, `${el}1NCCC1`, general)]),
  ...CHALCOGENS.map(([w, el], i) => mancude(i ? `${w}opyran` : "pyran", `${el}1CC=CC=C1`)),
  mancude("pyridin(e)", "N1=CC=CC=C1"),
  mancude("pyridazin(e)", "N1=NC=CC=C1"),
  mancude("pyrimidin(e)", "N1=CN=CC=C1"),
  mancude("pyrazin(e)", "N1=CC=NC=C1"),
  ring("pyrrolidin(e)", "N1CCCC1"),
  ring("pyrazolidin(e)", "N1NCCC1"),
  ring("imidazolidin(e)", "N1CNCC1"),
  ring("piperidin(e)", "N1CCCCC1"),
  ring("piperazin(e)", "N1CCNCC1"),
  ...CHALCOGENS.map(([w, el], i) => ring(i ? `${w}omorpholin(e)` : "morpholin(e)", `${el}1CCNCC1`, { heldBy: "4" })),
  // (attached by the place that stands before them)
  ...([["furyl", "O1C=CC=C1"], ["thienyl", "S1C=CC=C1"], ["pyridyl", "N1=CC=CC=C1"]] as const).map(([w, s]) => mancude(w, s, { attached: true, rule: "P-29.6.2.3", ...general })),
  mancude("pyrimidyl", "N1=CN=CC=C1", { attached: true, rule: "P-29.6.2.3", status: "read" }),
  ring("piperidyl", "N1CCCCC1", { attached: true, rule: "P-29.6.2.3", ...general }),
  { word: "hydro", kind: "hydrogenation", rule: "P-31.2.2", status: "preferred", source: "read" },
];

/** Rings with many atoms other than carbon that are in general use for one of the ways those can stand, though the name does not say it (P-22.2.2.1.7). */
export const RINGS_MEANT: readonly { size: number; atoms: string; places: readonly number[] }[] = [
  // ("tetrazine", as the reagents for click reactions and the dyes have it)
  { size: 6, atoms: "NNNN", places: [1, 2, 4, 5] },
];
