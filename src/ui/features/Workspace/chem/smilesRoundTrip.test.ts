/**
 * Meno's own SMILES, read back by Meno's own reader (the maintainer's ruling of 2026-12-03): every SMILES the writer writes for a drawing
 * the page holds reads back, strictly, to the same atoms, bonds, charges and H (./testdata/roundTrip). Each structure is drawn as the page
 * draws a SMILES put down, wedges and all, written as the page writes it, and read. The structures: the configuration corpus's, the
 * identity and enumeration cases', every dictionary entry's, and metal complexes drawn with lent bonds; the layout bench's in
 * ./smilesRoundTripBench.test.ts.
 */
import { describe, expect, it } from "vitest";
import { ABBREVIATIONS } from "../../../../lib/chem/abbreviations";
import { COUNTER_IONS, LIGANDS } from "../../../../lib/chem/ligands";
import { REAGENTS } from "../../../../lib/chem/reagents";
import { readSmiles } from "../../../../lib/chem/smiles";
import { measured } from "../../../../testing/timeouts";
import { CORPUS } from "../configuration/corpus";
import { ENUMERATION_CASES, SUBSTITUENT_CASES, SUBSTITUENT_DIFFERENTIAL } from "../workflow/testdata/enumerationCases";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { IDENTITY_CASES } from "./testdata/identityCases";
import { drawnWithArrows, notReadBack, roundTrip } from "./testdata/roundTrip";
import { drawnWritten } from "./drawnSmiles";

/** The structures, by where they come from, each with the time its test was measured to take: each a SMILES the page draws. */
// (the dictionary's ligands whose text marks a cyclometalating C by its atom class, a bond short for the metal it binds: read only as the
//  dictionary reads its own text, with attachmentClasses; a person's [c:1] a bond short is refused, so they are no text a person draws)
const BINDS_BY_CLASS = ["[c:1]1ccccc1-c1cccc[n:2]1", "FC(F)(F)c1ccc([n:2]c1)-c1c(F)cc(F)c[c:1]1"];
const SETS: [string, readonly string[], number][] = [
  // (all but the two whose SMILES is left empty, drawn from a file: an axis)
  ["configuration corpus", CORPUS.flatMap((c) => (c.smiles ? [c.smiles] : [])), 700],
  ["identity cases", IDENTITY_CASES.map((c) => c.smiles), 50],
  ["enumeration cases", [...[...ENUMERATION_CASES, ...SUBSTITUENT_CASES].flatMap((c) => [c.template, ...c.products]), ...SUBSTITUENT_DIFFERENTIAL.templates, ...SUBSTITUENT_DIFFERENTIAL.groups.map((g) => g.smiles)], 150],
  ["dictionary", [...ABBREVIATIONS.map((a) => a.smiles), ...LIGANDS.flatMap((l) => (BINDS_BY_CLASS.includes(l.smiles) ? [] : [l.smiles])), ...REAGENTS.flatMap((r) => (r.smiles ? [r.smiles] : [])), ...Object.values(COUNTER_IONS).map((c) => c.smiles)], 12_000],
];

/**
 * Metal complexes as the page holds them, each written as Meno writes it - a carbonyl, an amine, a phosphine lending its pair to the
 * metal, `<-` - and drawn with those bonds as arrows from the donor; and two with no lent bond: Vaska's complex with its CO charged,
 * [C-]#[O+], and a carbene's double bond.
 */
const PH3P = "[P](c1ccccc1)(c1ccccc1)c1ccccc1";
const CY3P = "[P](C1CCCCC1)(C1CCCCC1)C1CCCCC1";
const COMPLEXES: readonly string[] = [
  "[Ni](<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O",
  "[Fe](<-[C]#O)(<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O",
  "Cl[Pt](Cl)(<-[NH3])<-[NH3]",
  "[Co+3](<-[NH3])(<-[NH3])(<-[NH3])(<-[NH3])(<-[NH3])<-[NH3]",
  `Cl[Ir](<-[C]#O)(<-${PH3P})<-${PH3P}`,
  `Cl[Ir]([C-]#[O+])(<-${PH3P})<-${PH3P}`,
  `Cl[Rh](<-${PH3P})(<-${PH3P})<-${PH3P}`,
  `[Pd](<-${PH3P})(<-${PH3P})(<-${PH3P})<-${PH3P}`,
  `Cl[Ru](Cl)(=Cc1ccccc1)(<-${CY3P})<-${CY3P}`,
  "[Cr](<-[C]#O)(<-[C]#O)(<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O",
];

describe("Meno's own SMILES read back by its own reader", () => {
  it("leaves out of the dictionary only its ligands that bind by an atom class, which read as the dictionary reads them", () => {
    const refused = LIGANDS.filter((l) => {
      try {
        readSmiles(l.smiles);
        return false;
      } catch {
        return true;
      }
    }).map((l) => l.smiles);
    expect(refused).toEqual(BINDS_BY_CLASS);
    for (const smiles of BINDS_BY_CLASS) expect(readSmiles(smiles, { attachmentClasses: true }).atoms.some((a) => a.cls === 1), smiles).toBe(true);
  });
  for (const [set, list, ms] of SETS)
    it(`reads back every structure of the ${set} as drawn`, { timeout: measured(ms) }, () => {
      expect(notReadBack(list)).toEqual({ differ: [], unplaced: 0 });
    });

  it("reads back metal complexes drawn with arrows from their donors", { timeout: measured(3_500) }, () => {
    expect(COMPLEXES.flatMap((s) => roundTrip(drawnWithArrows(s)) ?? [])).toEqual([]);
    // (the carbonyls drawn as arrows are written as Meno writes them)
    expect(drawnWritten(drawnWithArrows(COMPLEXES[0])).smiles).toBe("[Ni](<-[C]#O)(<-[C]#O)(<-[C]#O)<-[C]#O");
  });

  it("reads a carbonyl drawn with a plain line back as the page's carbonyl ligand, its bond lent by its C (SO-Q6)", () => {
    // (a neutral C#O on a metal by a plain bond is written so, [Ni]C#O, and read as the carbonyl ligand it is: the one bond that does
    //  not come back as drawn - its atoms, charges and H do)
    const typed = drawnFromSmiles("O#C[Ni](C#O)(C#O)C#O");
    expect(typed.bonds.filter((b) => b.coordination)).toHaveLength(4);
    expect(roundTrip(typed)).toBeNull();
    const plain = { ...typed, bonds: typed.bonds.map(({ coordination: _lent, ...b }) => b) };
    const said = roundTrip(plain);
    expect(said).toMatch(/^O#C\[Ni\]\(C#O\)\(C#O\)C#O: bonds were .* 1; read .* lent by /);
    expect(said?.split("; read ")[1].split(", ")).toHaveLength(4);
  });
});
