import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { identity, type IdentityInput } from "../identity";
import { smilesInput } from "../../layout/smilesInput";
import { readName } from "./read";
import { formsOf, rowFault, type Row } from "./table";
import { TABLE } from "./table/index";

const key = (smiles: string) => identity(smilesInput(smiles) as IdentityInput).text;
const whole = (row: Row) => formsOf(row)[0].text;
/** A name with the row's word in it, and the SMILES it is by the row: on a ring of five, whose every place is alike. */
function shown(row: Row): [string, string] | null {
  const on = (left: string, right: string) => row.structure!.replace("*", left) + right;
  if (row.kind === "prefix") return row.needs ? [`[(1-chloroethyl)${row.word}]cyclopentane`, `${row.structure!.replace("*", "C1(CCCC1)")}`.replace(/(C|O|S)(=O)?$/, "$1$2").concat(row.structure!.endsWith("=O") ? "" : "").replace(/C=O$/, "C(=O)C(Cl)C").replace(/\)(O|S)$/, ")$1C(Cl)C")] : [`${row.word}cyclopentane`, /^\*=/.test(row.structure!) ? row.structure!.replace("*", "C1(CCCC1)") : on("C1(CCCC1)", "")];
  if (row.kind === "suffix") return row.at === "end" ? [`pentane${row.word}`, `CCCC${row.structure!.slice(1).replace(/^/, "C")}`] : [`cyclopentane${row.word}`, row.structure!.replace("*", "C1(CCCC1)")];
  if (row.kind === "ester") return row.at === "end" ? [`methyl pentane${row.word}`.replace("aneo", "ano"), "CCCCC(=O)OC"] : [`methyl cyclopentane${row.word}`, "C1(CCCC1)C(=O)OC"];
  if (row.kind === "stem") return [`${row.word}ane`, "C".repeat(row.value!)];
  if (row.kind === "parent") return [whole(row), row.structure!];
  return null;
}

describe("the one table of nomenclature", () => {
  it("has a rule and what its kind needs for every row", () => {
    expect(TABLE.map((r) => [r.word, rowFault(r)]).filter(([, f]) => f)).toEqual([]);
  });

  it("has no word twice for one kind", () => {
    const seen = TABLE.map((r) => `${r.kind} ${r.word}`);
    expect(seen.filter((w, i) => seen.indexOf(w) !== i)).toEqual([]);
  });

  it.each(TABLE.flatMap((r) => (shown(r) ? [[r.word, ...shown(r)!]] : [])))("%s reads to its structure: %s", (_word, name, smiles) => {
    const r = readName(name);
    expect("readings" in r ? r.readings.map((x) => x.identity) : r.stopped.said).toEqual([key(smiles)]);
  });

  it("reads each numerical term as its number (P-14.2.1)", () => {
    for (const r of TABLE.filter((x) => x.kind === "numeral" && x.value! >= 5 && x.value! <= 400 && !x.word.startsWith("cos"))) {
      const read = readName(`${whole(r).replace(/a$/, "")}ane`);
      expect("readings" in read ? read.readings.map((x) => x.input.atoms.length) : read.stopped.said, r.word).toEqual([r.value]);
    }
  });

  it("is the only place a word of nomenclature is written", () => {
    const words = new Set(TABLE.filter((r) => whole(r).length > 2).map(whole));
    for (const f of readdirSync(__dirname).filter((x) => x.endsWith(".ts") && !x.endsWith(".test.ts"))) {
      const code = readFileSync(join(__dirname, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      const literals = [...code.matchAll(/"([^"\n]*)"/g)].map((m) => m[1]);
      expect(literals.filter((l) => words.has(l)), f).toEqual([]);
    }
  });
});
