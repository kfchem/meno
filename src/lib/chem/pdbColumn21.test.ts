import { describe, expect, it } from "vitest";
import { column21, nameAndChain } from "./pdbColumn21";

/** The residues of a file as a chemist would say them, "DC BA" or "HISD A" - from their columns as the file has them, 18 to 27, TER where one is between. */
function read(...rows: string[]) {
  const residues = rows.flatMap((columns, k) => (columns === "TER" ? [] : [{ columns: columns.padEnd(10), begins: !k || rows[k - 1] === "TER" }]));
  const { whose, ...rest } = column21(residues);
  const said = residues.map(({ columns }, k) => Object.values(nameAndChain(columns, whose[k])).join(" "));
  const elsewhere = (columns: string) => Object.values(nameAndChain(columns, rest.elsewhere(columns))).join(" ");
  return { said, whose, elsewhere, inFull: rest.inFull };
}
/** A stretch of a chain: its residues' names as they stand in columns 18 to 20, all with the same two letters after them, numbered from `from`. */
const chain = (two: string, names: string, from = 1) => names.split(",").map((name, k) => name.padStart(3) + two.padStart(2) + String(from + k).padStart(4));

describe("whose a letter in column 21 of a PDB file is", () => {
  it("is a chain's that every residue of a stretch has it before its chain, whatever each residue is", () => {
    expect(read(...chain("BA", "SER,LYS,GLY,HIS")).said).toEqual(["SER BA", "LYS BA", "GLY BA", "HIS BA"]);
    expect(read(...chain("BA", "DC,DG,DA,DT"), "TER", ...chain("BB", "A,C,G,U")).said).toEqual(["DC BA", "DG BA", "DA BA", "DT BA", "A BB", "C BB", "G BB", "U BB"]);
    // (a letter that names a histidine's and a lysine's form too, as serine's it is none; a figure)
    expect(read(...chain("HA", "SER,LYS,HIS")).said).toEqual(["SER HA", "LYS HA", "HIS HA"]);
    expect(read(...chain("1A", "SER,GLY,HIS")).said).toEqual(["SER 1A", "GLY 1A", "HIS 1A"]);
    // (a chain of one nucleotide)
    expect(read(...chain("BA", "G")).said).toEqual(["G BA"]);
    // (water, of three letters in the dictionary, whatever stands around it)
    expect(read("HOHBA   1", "HOH A   2", "DODCA   3").said).toEqual(["HOH BA", "HOH A", "DOD CA"]);
  });

  it("is a name's where others of its chain have none, or another", () => {
    expect(read("GLY A   1", "HISDA   2", "LYSHA   3", "ALA A   4", "ASPHA   5", "SERPA   6", "CYSHA   7", "GLY A   8").said).toEqual(["GLY A", "HISD A", "LYSH A", "ALA A", "ASPH A", "SERP A", "CYSH A", "GLY A"]);
    // (up to three of them one after another, at a chain's end as well; none in the chain's column)
    expect(read(...chain("A", "GLY,ALA"), ...chain("PA", "SER,THR,TYR", 3)).said).toEqual(["GLY A", "ALA A", "SERP A", "THRP A", "TYRP A"]);
    expect(read("GLY     1", "HISD    2").said).toEqual(["GLY ", "HISD "]);
    // (a chain of nothing but such residues, all with one letter; one by itself)
    expect(read(...chain("HA", "LYS,LYS,LYS,LYS,ASP")).said).toEqual([..."1234"].map(() => "LYSH A").concat("ASPH A"));
    for (const name of ["ALAD", "ARGN", "ASN1", "ASP1", "ASPH", "ASPP", "CYS1", "CYS2", "CYSH", "GLUH", "GLUP", "HIS1", "HISA", "HISB", "HISD", "HISE", "HISH", "HISP", "LYSH", "LYSN", "PHEH", "PHEU", "TRPH", "TRPU", "TYRH", "TYRU"]) expect(read(`${name}A   1`).said).toEqual([`${name} A`]);
    // (aspartic and glutamic acids with their protons, more of them in a row than bear one letter by chance; and with a residue between that has the letter too)
    expect(read("ALA A   1", ...chain("PA", "GLU,GLU,GLU,GLU,GLU", 2), "GLY A   7").said).toEqual(["ALA A", ...[..."23456"].map(() => "GLUP A"), "GLY A"]);
    expect(read("ALA A   1", ...chain("PA", "GLU,ASP,ASP,GLU", 2), "GLY A   6").said.slice(1, 5)).toEqual(["GLUP A", "ASPP A", "ASPP A", "GLUP A"]);
    // (an alanine by itself with a letter that makes no form of it)
    expect(read("ALABA   1").said).toEqual(["ALA BA"]);
    // (a sign that is no letter is neither's)
    expect(read("GLY-A   1").said).toEqual(["GLY A"]);
  });

  it("is a name's where the chain's own column has nothing: such a chain has no second letter", () => {
    for (const name of ["ALAD", "METH", "GLYC", "PROP"]) expect(read(`${name}    1`).said).toEqual([`${name} `]);
    // (residues of several names with one letter, by themselves and beside a chain)
    const four = ["SERC    1", "THRC    2", "GLYC    3", "ALAC    4"], theirs = ["SERC ", "THRC ", "GLYC ", "ALAC "];
    expect(read(...four).said).toEqual(theirs);
    expect(read("GLY A   1", "ALA A   2", "TER", ...four).said.slice(2)).toEqual(theirs);
  });

  it("is a name's of many molecules of one kind, a chain's of them where the file has that chain", () => {
    const many = (columns: string, from = 1) => [..."12345"].map((_, k) => columns + String(from + k).padStart(4));
    for (const name of ["METH", "GLYC", "PROP"]) {
      expect(read("GLY A   1", "ALA A   2", ...many(`${name}A`, 3)).said.slice(2)).toEqual([..."12345"].map(() => `${name} A`));
      expect(read("GLY A   1", "ALA A   2", "TER", ...many(`${name}A`)).said.slice(2)).toEqual([..."12345"].map(() => `${name} A`));
    }
    // (glycines after a chain's other residues, or listed with its ligands)
    expect(read(...chain("BA", "SER,LYS"), "TER", "GOL A   1", ...many("GLYBA", 2)).said.slice(3)).toEqual([..."12345"].map(() => "GLY BA"));
    // (a chain of one nucleotide, many times, leaves column 18 blank)
    expect(read(...many("  ABA")).said).toEqual([..."12345"].map(() => "A BA"));
    expect(read(...many(" DTBA")).said).toEqual([..."12345"].map(() => "DT BA"));
    // (the price: a chain of two letters of nothing but alanine, alone in its file)
    expect(read(...many("ALABA")).said).toEqual([..."12345"].map(() => "ALAB A"));
  });

  it("parts chains by their ends, or by numbers that begin again, or by more residues than bear one letter by chance", () => {
    const five = ["A", "BA", "CA", "AA", "AB"];
    const names = "SER,LYS,GLY";
    const whole = five.flatMap((two) => names.split(",").map((n) => `${n} ${two}`));
    expect(read(...five.flatMap((two) => [...chain(two, names), "TER"])).said).toEqual(whole);
    expect(read(...five.flatMap((two) => chain(two, names))).said).toEqual(whole);
    // (their numbers going on, one end between them; and none)
    expect(read(...chain("A", names), "TER", ...chain("BA", names, 4)).said.slice(3)).toEqual(["SER BA", "LYS BA", "GLY BA"]);
    expect(read(...chain("A", names), ...chain("BA", "SER,LYS,GLY,ALA", 4)).said.slice(3)).toEqual(["SER BA", "LYS BA", "GLY BA", "ALA BA"]);
    expect(read(...chain("BA", "SER,GLY"), ...chain("CB", "SER,GLY", 3)).said).toEqual(["SER BA", "GLY BA", "SER CB", "GLY CB"]);
    // (lysines of one form at a chain's end are that, however many)
    expect(read(...chain("A", names), ...chain("HA", "LYS,LYS,LYS,LYS,LYS", 4)).said.slice(3)).toEqual([..."12345"].map(() => "LYSH A"));
  });

  it("is the name's of what has four letters by itself: a water model's, a lipid's", () => {
    expect(read("GLY A   1", "TER", "POPCA   2", "DPPCA   3", "TIP3A   4", "TIP3A   5").said).toEqual(["GLY A", "POPC A", "DPPC A", "TIP3 A", "TIP3 A"]);
    expect(read("POPC    1", "CHL1    2").said).toEqual(["POPC ", "CHL1 "]);
    // (beside chains of two letters too: a water model's; and one with nothing in the chain's column, which has no second letter)
    const beside = [...chain("BA", "SER,GLY"), "TER"];
    for (const [columns, name] of [["TIP3W   1", "TIP3 W"], ["TIP4W   1", "TIP4 W"], ["TIP5W   1", "TIP5 W"], ["POPC    1", "POPC "]]) expect(read(...beside, columns).said[2]).toBe(name);
    expect(read(...beside, "TIPCA   1").said[2]).toBe("TIP CA");
  });

  it("is the name's in a file that has its names set to the right in four columns", () => {
    const rows = [" HISA   1", " GLYA   2", " SERA   3", " ALAA   4", "TER", "  DCB   1", "  DGB   2", "   AB   3", "TER", " HOHA 101", " HEMA 102", "TER", " DALA   1"];
    expect(read(...rows).said).toEqual(["HIS A", "GLY A", "SER A", "ALA A", "DC B", "DG B", "A B", "HOH A", "HEM A", "DAL A"]);
    // (an aluminium ion of chain AA is no alanine so set)
    expect(read(...chain("AA", "SER,GLY"), "TER", " ALAA   9").said[2]).toBe("AL AA");
  });

  it("is the chain's of a ligand with a chain's two letters, and of others as the file has its chains", () => {
    expect(read(...chain("BA", "SER,GLY"), "TER", "HEMBA 101", "SO4BA 102", "GOL A 103").said.slice(2)).toEqual(["HEM BA", "SO4 BA", "GOL A"]);
    // (a selenomethionine, a phosphorylated residue of the chain; a sugar in a chain of its own)
    expect(read("SERBA   1", "SEPBA   2", "GLYBA   3", "TER", "NAGCA   1").said).toEqual(["SER BA", "SEP BA", "GLY BA", "NAG CA"]);
    // (a chain of such a file whose residues have one letter by chance: a lysine alone)
    expect(read(...chain("BA", "SER,GLY"), "TER", "LYSHA   1").said[2]).toBe("LYS HA");
    // (amino acids by themselves, listed after the chains with other ligands)
    expect(read(...chain("BA", "SER,GLY"), "TER", ...chain("CA", "SER,GLY"), "TER", "GLYBA 301", "HEMBA 302", "GLYCA 303", "GLY A 304").said.slice(4)).toEqual(["GLY BA", "HEM BA", "GLY CA", "GLY A"]);
    // (the chain's by its waters alone)
    expect(read("HEMBA 101", "HOHBA 201").said).toEqual(["HEM BA", "HOH BA"]);
  });

  it("is neither's where the file has both, and nothing says which: the name's three letters and the chain's one are read", () => {
    const both = [...chain("BA", "SER,GLY"), "TER", "GLY A   1", "HISDA   2", "GLY A   3", "TER"];
    const file = read(...both, "NAGCA   1", "HEMBA   1", "HEMDA   1");
    expect(file.said).toEqual(["SER BA", "GLY BA", "GLY A", "HISD A", "GLY A", "NAG A", "HEM BA", "HEM A"]);
    expect(file.whose).toEqual(["chain", "chain", null, "name", null, null, "chain", null]);
    // (but water's, heavy or not, is told by its own name)
    expect(read(...both, "HOHCA   1", "DODDA   1").said.slice(5)).toEqual(["HOH CA", "DOD DA"]);
    // (a histidine of chain A stays one of a chain DA of the file)
    expect(read(...both, ...chain("DA", "SER,HIS")).said).toEqual(["SER BA", "GLY BA", "GLY A", "HISD A", "GLY A", "SER DA", "HIS DA"]);
  });

  it("says it of a residue as another record names it: as its atoms have it, or by its chain", () => {
    const { elsewhere, inFull } = read(...chain("BA", "SER,GLY"), "TER", ...chain("DA", "SER,HIS"), "TER", "GLY A   3", "HISDA   4", "GLY A   5");
    expect(["SERBA   1", "HISDA   4", "HISDA   2", "ALABA   9", "LYSHA   9", "ALA A   9"].map((c) => elsewhere(c.padEnd(10)))).toEqual(["SER BA", "HISD A", "HIS DA", "ALA BA", "LYS A", "ALA A"]);
    expect(["A", "BA", "C"].map(inFull)).toEqual(["A", "BA", "C"]);
  });

  it("takes a chain by its last letter for the one of two letters that ends with it, where there is one, and no chain of that letter", () => {
    expect(["A", "B", "BA", ""].map(read(...chain("BA", "SER,GLY"), "TER", ...chain("CB", "SER"), "TER", ...chain("DB", "SER")).inFull)).toEqual(["BA", "B", "BA", ""]);
    expect(read(...chain("BA", "SER,GLY"), "TER", ...chain("A", "SER")).inFull("A")).toBe("A");
    expect(read(...chain("BA", "SER,GLY")).inFull("B")).toBe("B");
  });
});
