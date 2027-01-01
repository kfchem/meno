import { benzoWord, placesOf } from "../rings";
import type { Row, Status } from "../table";
import { NUMBERS } from "./numbers";

const fused = (word: string, more: Partial<Row>): Row => ({ word, kind: "parent", mancude: true, fused: true, rule: "P-25.2.1", status: "preferred", source: "read", ...more });
const HYDROCARBON = { rule: "P-25.1.1" } as const;
/** A parent with an entry in perception/locantParents, by its name there. */
const entered = (word: string, skeleton: string, more: Partial<Row> = {}): Row => fused(word, { skeleton, ...more });
const general = { status: "general" as Status };

/** The sides of a ring fused to benzene: its atoms between the two it shares, one to three of them not carbon, numbered from the lower end. */
function sides(): string[][] {
  const out: string[][] = [];
  const grow = (side: string[], size: number) => {
    if (side.length === size) {
      const at = (s: string[]) => s.flatMap((el, i) => (el === "C" ? [] : [i])).join();
      const back = side.slice().reverse();
      const count = side.filter((el) => el !== "C").length;
      // (of two ends with the same places the one that gives the senior atom the lower: table 2.4)
      const order = (s: string[]) => ["O", "S", "Se", "N"].map((e) => s.flatMap((el, i) => (el === e ? [i] : [])).join()).join("|");
      if (count && count < 4 && (at(side) < at(back) || (at(side) === at(back) && order(side) <= order(back)))) out.push(side);
      return;
    }
    for (const el of ["C", "N", "O", "S", "Se"]) grow([...side, el], size);
  };
  for (const size of [3, 4, 5]) grow([], size);
  // (a ring with nitrogen only that has a name of its own in table 2.8, with benzene: indole, quinoline and their kin)
  return out.filter((s) => s.some((el) => el !== "C" && el !== "N") || s.length === 5 || (s.length === 3 && s[0] === "N" && s[2] === "N") || s.filter((el) => el === "N").length > 2);
}

/** A ring of five to seven atoms fused to benzene (P-25.2.2.4), by its word, the places of its atoms before it: 1,3-benzothiazole. */
function benzo(): Row[] {
  const many = (n: number) => NUMBERS.find((r) => r.kind === "numeral" && r.value === n)!.word;
  // (the one meant where the name does not say, in general use)
  const usual = new Set(["1-benzofuran", "1-benzothiophen(e)", "1,3-benzoxazol(e)", "1,3-benzothiazol(e)", "1,3-benzodioxol(e)"]);
  const words = new Map<string, Row>();
  for (const side of sides()) {
    const word = benzoWord(side, many);
    if (!word) continue;
    const structure = `${side.map((el, i) => (el.length > 1 ? `[${el}]` : el) + (i ? "" : "1")).join("")}C2C1CCCC2`;
    const places = placesOf(side, side.map((_, i) => String(i + 1)));
    const row = words.get(word) ?? fused(word, { isomers: {}, rule: "P-25.2.2.4", source: "calculated" });
    words.set(word, { ...row, isomers: { ...row.isomers, [places]: structure }, ...(usual.has(`${places}-${word}`) ? { structure } : {}) });
  }
  return [...words.values()];
}

/** Rings fused together with a name of their own (tables 2.7 and 2.8, P-25.1.2, P-25.2.2.4), and the older names beside them. */
export const FUSED: Row[] = [
  ...["anthracen(e)", "phenanthren(e)", "pyren(e)", "chrysen(e)", "perylen(e)"].map((w) => entered(w, w.replace(/[()]/g, ""), HYDROCARBON)),
  entered("phenalen(e)", "1H-phenalene", { ...HYDROCARBON, hydrogen: "1" }),
  entered("fluoren(e)", "9H-fluorene", { ...HYDROCARBON, hydrogen: "9" }),
  entered("tetracen(e)", "tetracene", { rule: "P-25.1.2.1" }),
  entered("triphenylen(e)", "triphenylene", { rule: "P-25.1.2.4" }),
  entered("acenaphthylen(e)", "acenaphthylene", { rule: "P-25.1.2.7" }),
  fused("azulen(e)", { ...HYDROCARBON, structure: "C1CCC2CCCC2CC1" }),
  fused("naphthalen(e)", { ...HYDROCARBON, structure: "C1CCC2CCCCC2C1" }),
  fused("inden(e)", { ...HYDROCARBON, structure: "C1CCC2CCCCC12", hydrogen: "1" }),
  entered("phenazin(e)", "phenazine"),
  fused("phenanthrolin(e)", { isomers: { "1,7": "1,7-phenanthroline", "1,10": "1,10-phenanthroline" } }),
  entered("acridin(e)", "acridine"),
  entered("phenanthridin(e)", "phenanthridine"),
  entered("carbazol(e)", "9H-carbazole", { hydrogen: "9" }),
  entered("phenoxazin(e)", "10H-phenoxazine", { hydrogen: "10", rule: "P-25.2.2.3" }),
  entered("phenothiazin(e)", "10H-phenothiazine", { hydrogen: "10", rule: "P-25.2.2.3" }),
  fused("pteridin(e)", { structure: "N1CNCC2C1NCCN2" }),
  fused("cinnolin(e)", { structure: "N1NCCC2C1CCCC2" }),
  fused("quinazolin(e)", { structure: "N1CNCC2C1CCCC2" }),
  fused("quinoxalin(e)", { structure: "N1CCNC2C1CCCC2" }),
  fused("naphthyridin(e)", { isomers: { "1,5": "N1CCCC2C1CCCN2", "1,6": "N1CCCC2C1CCNC2", "1,7": "N1CCCC2C1CNCC2", "1,8": "N1CCCC2C1NCCC2", "2,6": "C1NCCC2C1CCNC2", "2,7": "C1NCCC2C1CNCC2" } }),
  fused("phthalazin(e)", { structure: "C1NNCC2C1CCCC2" }),
  fused("quinolin(e)", { structure: "N1CCCC2C1CCCC2" }),
  fused("isoquinolin(e)", { structure: "C1NCCC2C1CCCC2" }),
  fused("quinolizin(e)", { structure: "C1CCCC2N1CCCC2", hydrogen: "4" }),
  entered("purin(e)", "7H-purine"),
  fused("indazol(e)", { structure: "N1NCC2C1CCCC2", hydrogen: "1" }),
  fused("indol(e)", { structure: "N1CCC2C1CCCC2", hydrogen: "1" }),
  fused("isoindol(e)", { structure: "C1NCC2C1CCCC2", hydrogen: "2" }),
  fused("indolizin(e)", { structure: "C1CCN2C1CCCC2" }),
  fused("pyrrolizin(e)", { structure: "C1CCN2C1CCC2", hydrogen: "1" }),
  ...["xanthen(e)", "thioxanthen(e)", "selenoxanthen(e)", "telluroxanthen(e)"].map((w) => entered(w, `9H-${w.replace(/[()]/g, "")}`, { hydrogen: "9" })),
  ...([["chromen(e)", "O"], ["thiochromen(e)", "S"], ["selenochromen(e)", "[Se]"]] as const).flatMap(([w, el]) => [fused(w, { structure: `${el}1CCCC2C1CCCC2`, ...general }), fused(`iso${w}`, { structure: `C1${el}CCC2C1CCCC2`, ...general })]),
  fused("isobenzofuran", { structure: "C1OCC2C1CCCC2", rule: "P-25.2.2.4", ...general }),
  ...benzo(),
  // (the one way two benzene rings can be on the ring, so that it is said without letters)
  entered("dibenzofuran", "dibenzo[b,d]furan", { rule: "P-25.3.6", status: "read" }),
  entered("dibenzothiophen(e)", "dibenzo[b,d]thiophene", { rule: "P-25.3.6", status: "read" }),
  // (attached by the place that stands before them)
  ...([["naphthyl", "C1CCC2CCCCC2C1"], ["quinolyl", "N1CCCC2C1CCCC2"], ["isoquinolyl", "C1NCCC2C1CCCC2"]] as const).map(([w, structure]) => fused(w, { structure, attached: true, rule: "P-29.6.2.3", ...general })),
];
