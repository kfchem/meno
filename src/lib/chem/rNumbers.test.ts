// An R atom's number in a label that holds the R atom and more (docs/CTFILE.md): raised, as the lone R atom's is, wherever what is behind the
// label says so, and never told from the letters alone. The answers are worked out by hand: R(2)N is an N with the one substituent R(2), R2N
// one with two R's. "_" is before what is set low, "^" before what is raised.
import { describe, expect, it } from "vitest";
import { labelRuns } from "./abbreviations";
import { acsWorldOptions, NOMINAL_BOND_LENGTH } from "./acs";
import { buildTextLabels, labelSetOf, placeLabel, runsWidth, type Atom, type Bond, type TextRun } from "./layout2d";
import type { AbbreviationStructure } from "./molecule";
import { writeMolfile } from "./molWriter";
import { labelRunsOver, rNumbersIn } from "./rNumbers";
import { countedDrawn } from "./writtenOut";
import { moleculesToEditorModel, readMoleculesFromText } from "../../utils/importers";

const OPTIONS = acsWorldOptions([], [], { units: "world" });
const written = (runs: readonly TextRun[]) => runs.map((r) => (r.sub ? "_" : r.sup || r.mark ? "^" : "") + r.text).join("");

/** A group: its atoms in a row from the one it is bonded by - an element's symbol, or an R atom's numbers (none, []) -, each on the first. */
const group = (...atoms: (string | number[])[]): AbbreviationStructure => ({
  atoms: atoms.map((a, i) => ({ x: i, y: 0, ...(typeof a === "string" ? { el: a } : { el: "R#", ...(a.length ? { rgroups: a } : {}) }) })),
  bonds: atoms.slice(1).map((_, i) => ({ a1: 0, a2: i + 1, order: 1 as const })),
  attach: [0],
});
/** A label over `behind` at the end of one bond: at the bond's right end, or at its left end (its bond from the right and down). */
const drawn = (el: string, behind: AbbreviationStructure | undefined, end: "right" | "left" = "right") => {
  const atoms = [{ id: 1, x: 0, y: 0, el, ...(behind ? { abbrev: behind } : {}) }, { id: 2, x: end === "right" ? -1.5 : 1.5, y: end === "right" ? 0 : -0.8, el: "C" }] as Atom[];
  const bonds: Bond[] = [{ a1: 0, a2: 1, order: 1 }];
  const t = buildTextLabels(atoms, OPTIONS, bonds).find((l) => l.atom === 0)!;
  return { set: written(t.runs!), atom: t.runs![t.anchorRun ?? 0].text, item: t };
};

describe("the number of an R atom behind a label", () => {
  // (as typed; what is behind it, from the atom bonded; at a bond's right end; at its left end)
  const CASES: readonly [string, AbbreviationStructure, string, string][] = [
    ["R2N", group("N", [2]), "R^2N", "R^2N"],
    ["NR2", group("N", [2]), "NR^2", "R^2N"],
    ["NHR2", group("N", [2]), "NHR^2", "R^2HN"],
    // several, each its own
    ["R1R2N", group("N", [1], [2]), "R^1R^2N", "R^1R^2N"],
    ["NR1R2", group("N", [1], [2]), "NR^1R^2", "R^2R^1N"],
    // (beside a count of another atom: CO2R(1), read R(1)O2C from the right)
    ["R1O2C", group("C", "O", "O", [1]), "R^1O_2C", "R^1O_2C"],
    ["CO2R1", group("C", "O", "O", [1]), "CO_2R^1", "R^1O_2C"],
    // a number of two digits, and an R atom of several
    ["NR12", group("N", [12]), "NR^12", "R^12N"],
    ["NR1,2", group("N", [1, 2]), "NR^1,2", "R^1,2N"],
    ["NR1,2", group("N", [2, 1]), "NR^1,2", "R^1,2N"],
    // a count and a number side by side: R(1)O twice, R(1) twice, R(12) twice, R(1) or R(2) three times
    ["(R1O)2CH", group("C", "O", "O", [1], [1]), "(R^1O)_2CH", "(R^1O)_2CH"],
    ["CH(OR1)2", group("C", "O", "O", [1], [1]), "CH(OR^1)_2", "(R^1O)_2HC"],
    ["NR12", group("N", [1], [1]), "NR^1_2", "R^1_2N"],
    ["NR122", group("N", [12], [12]), "NR^12_2", "R^12_2N"],
    ["SiR1,23", group("Si", [1, 2], [1, 2], [1, 2]), "SiR^1,2_3", "R^1,2_3Si"],
    ["Si(R1)2R3", group("Si", [1], [1], [3]), "Si(R^1)_2R^3", "R^3(R^1)_2Si"],
    // (R's of no number, counted, beside one with a number)
    ["R2NCHR1", group("N", [], [], "C", [1]), "R_2NCHR^1", "R_2NCHR^1"],
    // a charge behind it: the N's, never the number's
    ["NR22-", group("N", [22]), "NR^22^\u2212", "R^22N^\u2212"],
  ];
  it.each(CASES)("%s over %o", (el, behind, right, left) => {
    expect(drawn(el, behind).set).toBe(right);
    expect(drawn(el, behind, "left").set).toBe(left);
  });

  it("is never the charge's figure: the minus of an N with R(22) is one, in its circle", () => {
    expect(drawn("NR22-", group("N", [22])).item.runs!.slice(-1)[0]).toMatchObject({ text: "\u2212", mark: "charge" });
  });

  it("is lowered, as any count, with no such R atom behind the label", () => {
    for (const el of ["R2N", "NR2", "NR1R2", "(R1O)2CH", "NR1,2"]) {
      expect(drawn(el, undefined).set, el).toBe(written(labelRuns(el)));
      expect(rNumbersIn(el, undefined), el).toBeNull();
    }
    expect(drawn("R2N", undefined).set).toBe("R_2N");
    // (two R's of no number, or two R's by their letter: counted)
    for (const two of [group("N", [], []), group("N", "R", "R")]) expect(drawn("R2N", two).set).toBe("R_2N");
    // (R(1) and R(2), written as two R's; two R(2), of which R2N names one; another number; an R atom that is 1 or 2, written as 1)
    for (const other of [group("N", [1], [2]), group("N", [2], [2]), group("N", [3]), group("N", [2, 3])]) expect(drawn("R2N", other).set).toBe("R_2N");
    // (some of them named, not all: none raised)
    expect(drawn("R1N", group("N", [1], [2])).set).toBe("R_1N");
  });

  it("is the label's own, a small raised figure where the lone R atom has its", () => {
    const t = drawn("NR2", group("N", [2])).item;
    const alone = buildTextLabels([{ id: 1, x: 0, y: 0, el: "R#", rgroups: [2] }] as Atom[], OPTIONS, []).find((l) => l.atom === 0)!;
    expect(t.runs!.slice(-1)[0]).toEqual(alone.runs!.slice(-1)[0]);
    const set = labelSetOf(OPTIONS);
    const [two, own] = [t, alone].map((l) => placeLabel(l, OPTIONS.fontPx, set).slice(-1)[0]!);
    expect(two.y).toBeCloseTo(own.y, 12);
    expect(two.size).toBe(own.size);
    // (as wide as with the figure low)
    expect(runsWidth(t.runs!, OPTIONS.fontPx, set)).toBeCloseTo(runsWidth(labelRuns("NR2"), OPTIONS.fontPx, set), 12);
  });

  it("keeps the letter on the atom: the N of NR2 at either end, the R of R2N at a right end", () => {
    expect(drawn("NR2", group("N", [2])).atom[0]).toBe("N");
    expect(drawn("NR2", group("N", [2]), "left").atom).toBe("N");
    expect(drawn("R2N", group("N", [2]), "left").atom).toBe("N");
    // (a label that ends as it begins is not turned: its letter at either end is that atom's)
    expect(drawn("OCHR1O", group("O", "C", [1], "O"), "left").set).toBe("OCHR^1O");
  });

  it("goes with its R on the line over the N, set there by hand between two bonds", () => {
    const [x, y] = [1.5 * Math.cos(Math.PI / 5), -1.5 * Math.sin(Math.PI / 5)];
    const atoms = [{ id: 1, x: 0, y: 0, el: "NR2", abbrev: group("N", [2]), labelSide: "above" }, { id: 2, x: -x, y, el: "C" }, { id: 3, x, y, el: "C" }] as Atom[];
    const t = buildTextLabels(atoms, OPTIONS, [{ a1: 0, a2: 1, order: 1 }, { a1: 0, a2: 2, order: 1 }]).find((l) => l.atom === 0)!;
    expect([t.stack, written(t.runs!)]).toEqual(["above", "NR^2"]);
    const [n, r, two] = placeLabel(t, OPTIONS.fontPx, labelSetOf(OPTIONS));
    expect([n.text, r.text, two.text]).toEqual(["N", "R", "2"]);
    expect(r.y).toBeGreaterThan(n.y + OPTIONS.fontPx * 0.5);
    expect(two.y).toBeGreaterThan(r.y);
    expect(two.x).toBeGreaterThan(r.x);
  });

  it("is that atom's still in what is counted and written: a C, an N and one R atom, where R2N alone is words", () => {
    const [a, b] = [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: NOMINAL_BOND_LENGTH, y: 0, el: "R2N" }];
    const bonds = [{ a: 1, b: 2, order: 1 as const }];
    const counted = (abbrev?: AbbreviationStructure) => {
      const c = countedDrawn({ atoms: [a, { ...b, ...(abbrev ? { abbrev } : {}) }], bonds });
      return [c.atoms.map((x) => x.el), [...c.unnamed.values()]];
    };
    expect(counted(group("N", [2]))).toEqual([["C", "N", "R#"], ["R2"]]);
    expect(counted()[1]).toEqual(["R2N"]);
    // (and in a MOL file: the R atom with its number, the label over the two, and read back the raised number)
    const text = writeMolfile({ atoms: [a, { ...b, abbrev: group("N", [2]) }], bonds });
    expect(text).toMatch(/^M {2}RGP {2}1 +3 +2$/m);
    const again = moleculesToEditorModel(readMoleculesFromText(text, "mol")).model.atoms.find((x) => x.el === "R2N")!;
    expect(again.abbrev!.atoms.map((x) => [x.el, x.rgroups])).toEqual([["N", undefined], ["R#", [2]]]);
    expect(drawn("R2N", again.abbrev).set).toBe("R^2N");
  });

  it("in the order typed, as the letters are written over the atom", () => {
    expect(written(labelRunsOver("R2N", group("N", [2])))).toBe("R^2N");
    expect(written(labelRunsOver("(R1O)2CH", group("C", "O", "O", [1], [1])))).toBe("(R^1O)_2CH");
    expect(written(labelRunsOver("R2N", undefined))).toBe("R_2N");
  });
});
