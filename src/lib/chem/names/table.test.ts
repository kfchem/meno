import { describe, expect, it } from "vitest";
import { AROMATIC_NAMES } from "./table/aromaticNames";
import { NATURAL_NAMES } from "./table/naturalNames";
import { UNCLEAR } from "./table/everyday";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { inputOf } from "./letters";
import { readName } from "./read";
import { formsOf, rowFault, type Row } from "./table";
import { TABLE } from "./table/index";

// (smilesInput leaves mass numbers out)
const key = (smiles: string) => identity(/\[\d/.test(smiles) ? inputOf(smiles) : (smilesInput(smiles) as IdentityInput)).text;
const whole = (row: Row) => formsOf(row)[0].text;
/** A name with the row's word in it, and the SMILES it is by the row: on a ring of five, whose every place is alike. */
function shown(row: Row): [string, string] | null {
  // (a skeleton is no compound: ./fused.test.ts has these, each by a structure of its own)
  if (row.fused || UNCLEAR.has(row.word)) return null;
  // (those with a configuration of their own: ./naturalNames.test.ts and ./aromaticNames.test.ts, each by its systematic name)
  if ([...NATURAL_NAMES, ...AROMATIC_NAMES].some((r) => r.marks && (r === row || r.word.replace(/sulf/g, "sulph") === row.word))) return null;
  // (a word of two hands: ./naturalNames.test.ts, each of them by its systematic name)
  if (row.related) return null;
  const on = (left: string, right: string) => row.structure!.replace("*", left) + right;
  if (row.kind === "prefix" && row.isomers) return null;
  // (an acid's hydrogen on S or O, which its word leaves open: ./replacedAcids.test.ts)
  if (row.kind === "prefix" && row.swapped) return null;
  if (row.kind === "prefix" && row.needs) {
    const [, atom, rest] = /^\*(\[\w+\]|[A-Z])(.*)$/.exec(row.structure!)!;
    // (the group is on the second of two oxygens in a row)
    if (row.locants![1] === "*") return [`[(1-chloroethyl)${row.word}]cyclopentane`, `C1(CCCC1)${atom}${rest}C(C)Cl`];
    return [`[(1-chloroethyl)${row.word}]cyclopentane`, `C1(CCCC1)${atom.replace("H]", "]")}(C(C)Cl)${rest}`];
  }
  if (row.kind === "prefix" && row.structure?.startsWith("*#")) return [`${row.word}methane`, row.structure.replace("*", "C")];
  if (row.kind === "prefix") return [`${row.amino && row.structure!.includes("@") ? "L-" : ""}${row.word}cyclopentane`, (row.marks ? withMark(row) : row.structure!).replace("*", "C1(CCCC1)").replace(/^C1\(CCCC1\)([=#])/, "C1(CCCC1)$1")];
  // (S or O by the letter in the name: ./thioEsters.test.ts)
  if (row.swapped || (row.kind === "ester" && row.rule === "P-65.6.3.3.7.1")) return null;
  if (row.only) return [`cyclopentane-1,2-di${row.word}`, row.structure!.replace(/^\*(.*)$/, "C1(CCCC1$1)$1")];
  if (row.kind === "suffix") return row.at === "end" ? [`pentane${row.word}`, `CCCC${row.structure!.slice(1).replace(/^/, "C")}`] : [`cyclopentane${row.word}`, row.structure!.replace("*", "C1(CCCC1)")];
  if (row.kind === "ester") return row.at === "end" ? [`methyl pentane${row.word}`.replace(/ane(?=[oi])/, "an"), on("CCCCC", "C")] : [`methyl cyclopentane${row.word}`, `${on("C1(CCCC1)", "C")}`];
  if (row.kind === "stem") return [`${row.word}ane`, "C".repeat(row.value!)];
  if (row.kind === "functional" && row.ester) return null;
  if (row.attached) return [`(2-${row.word})cyclopentane`, row.structure!.replace(/^(.)(\d+)(=?)C/, "$1$2$3C(C9CCCC9)")];
  if (row.kind === "functional" && row.needs) return [`methyl${whole(row)}`, row.structure!.replace(/^\[(\w+)H\]/, "C[$1]")];
  // (two compounds have this name, or its word says how two hydrogens stand: reagents.test.ts, moreBottles.test.ts)
  if (/^(diphenylphosphoryl |(2|o)-iodoxybenzoic )/.test(row.word) || row.marks?.includes(",")) return null;
  // (a word in use for one hand of the row's compound says more than the row: meantPlaces.test.ts)
  if ((row.kind === "parent" || row.kind === "functional") && row.structure) return /^((nor)?(adrenalin|epinephrin)|methamphetamin)\(/.test(row.word) ? null : [`${row.amino && row.structure.includes("@") ? "L-" : ""}${whole(row)}`, row.marks ? withMark(row) : row.alone?.structure ?? row.structure];
  return null;
}
/** The structure of a word that says a configuration itself: both groups of its double bond on one side (Z) or not, and of each where it has several. */
const withMark = (row: Row) => row.structure!.replace(row.marks!.includes(",") ? /C(\([A-Z]\))?=C(?=.)/g : /C(\([A-Z]\))?=C(?=.)/, (_, branch = "") => `/C${branch}=C${row.marks!.endsWith("E") ? "/" : "\\"}`).replace("//", "/");

const read = (name: string) => {
  const r = readName(name);
  return "readings" in r ? r.readings.map((x) => x.identity) : [`${name}: ${r.stopped.said}`];
};

describe("the one table of nomenclature", () => {
  it("has a rule and what its kind needs for every row", () => {
    expect(TABLE.map((r) => [r.word, rowFault(r)]).filter(([, f]) => f)).toEqual([]);
  });

  it("has no word twice for one kind", () => {
    const seen = TABLE.map((r) => `${r.kind} ${r.word}`);
    expect(seen.filter((w, i) => seen.indexOf(w) !== i)).toEqual([]);
  });

  // (an ion is read in a salt only: salts.test.ts; the letters of a group before an amino acid only: bottles.test.ts; a word of two compounds, and indigo with its E: dyes.test.ts; phenylethylamine, which is three compounds without a place: acidWords.test.ts, and phenylisopropylamine, which is two: phenylChains.test.ts; one that asks for groups of its own, with them: others.test.ts)
  it.each(TABLE.flatMap((r) => (!r.ion && !r.filled && !r.onAmino && !r.other && r.word !== "indigo" && r.word !== "phenylethylamin(e)" && r.word !== "phenylisopropylamin(e)" && shown(r) ? [[r.word, ...shown(r)!]] : [])))("%s reads to its structure: %s", (_word, name, smiles) => {
    const r = readName(name);
    // (a pyran without its hydrogen said is 2H or 4H; an ethanolamine ester of a phosphate may be meant as its inner salt)
    const other = /pyran$/.test(name) ? [key(smiles.replace("CC=CC=C1", "C=CCC=C1"))] : /phosphoethanolamine$/.test(name) ? [key(smiles.replace("P(=O)(O)OCCN", "P(=O)([O-])OCC[NH3+]"))] : [];
    expect("readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said).toEqual([key(smiles), ...other]);
  });

  it("reads each numerical term as its number (P-14.2.1)", () => {
    for (const r of TABLE.filter((x) => x.kind === "numeral" && x.value! >= 5 && x.value! <= 400 && !x.word.startsWith("cos"))) {
      const read = readName(`${whole(r).replace(/a$/, "")}ane`);
      expect("readings" in read ? read.readings.map((x) => x.input.atoms.length) : read.stopped.said, r.word).toEqual([r.value]);
    }
  });

  it("gives each isomer by what stands before the word, and all of them without it", () => {
    for (const r of TABLE.filter((x) => !x.fused && x.isomers && x.kind !== "prefix" && x.kind !== "centre")) {
      for (const [which, structure] of Object.entries(r.isomers!)) expect(read(`${which}-${whole(r)}`), r.word).toEqual([key(structure)]);
      expect(read(whole(r)).sort(), r.word).toEqual([...new Set(Object.values(r.isomers!).map(key))].sort());
    }
  });

  it("gives the ester of each kept acid of carbon its groups (P-65.6.3.2.1)", () => {
    for (const r of TABLE.filter((x) => x.ester && !x.amino && x.rule !== "P-67.1.3.2" && x.rule !== "P-65.6.3.3.7.2.1" && !NATURAL_NAMES.includes(x))) {
      // (the first acid group is written from its oxygen, every other ends in one)
      const acids = 1 + (r.structure!.match(/C\(=O\)O(?!C)/g) ?? []).length;
      const methylated = `C${(r.marks ? withMark(r) : r.structure!).replace(/C\(=O\)O(?=\)|$)/g, "C(=O)OC")}`;
      expect(read(`${["", "", "di", "tri"][acids]}methyl ${whole(r)}`), r.word).toEqual([key(methylated)]);
    }
  });

  it("is the only place a word of nomenclature is written", () => {
    // (a word that is also the name of a kind of row, "ester", is written as that)
    const words = new Set(TABLE.filter((r) => whole(r).length > 2 && !TABLE.some((k) => k.kind === r.word)).map(whole));
    for (const f of readdirSync(__dirname).filter((x) => x.endsWith(".ts") && !x.endsWith(".test.ts"))) {
      const code = readFileSync(join(__dirname, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      const literals = [...code.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]);
      expect(literals.filter((l) => words.has(l)), f).toEqual([]);
    }
  });
});
