import { describe, expect, it } from "vitest";
import { abbreviationOf, abbreviationStructure, bondedAbbreviationOf, labelRuns, readsAsResidue } from "./abbreviations";
import { cipOf } from "./cip/testdata/cipFrom";
import { acsWorldOptions, NOMINAL_BOND_LENGTH } from "./acs";
import { twoWays } from "./labelTurned";
import { layoutMolecule, type Atom } from "./layout2d";
import { structureFormula } from "./ligands";
import { RESIDUE_TABLE, residueRead } from "./residueTable";

/** A label on a carbon, its bond on its left (1) or its right (-1), as it is drawn: its text, and whether any of it is a count or a charge. */
const drawn = (el: string, side: 1 | -1) => {
  const atoms: Atom[] = [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: side * NOMINAL_BOND_LENGTH, y: 0, el }];
  const { texts } = layoutMolecule(atoms, [{ a1: 0, a2: 1, order: 1 }], acsWorldOptions([], [], { units: "world" }), 40);
  return texts.map((t) => t.text).join("");
};

/** Each symbol's compound: its formula, and R or S at each centre, in the order its SMILES has them. */
const KNOWN = `
Ala C3H7NO2 S|Arg C6H14N4O2 S|Asn C4H8N2O3 S|Asp C4H7NO4 S|Cys C3H7NO2S R|Gln C5H10N2O3 S|Glu C5H9NO4 S|Gly C2H5NO2 -
His C6H9N3O2 S|Ile C6H13NO2 SS|Leu C6H13NO2 S|Lys C6H14N2O2 S|Met C5H11NO2S S|Phe C9H11NO2 S|Pro C5H9NO2 S|Ser C3H7NO3 S
Thr C4H9NO3 SR|Trp C11H12N2O2 S|Tyr C9H11NO3 S|Val C5H11NO2 S|Sec C3H7NO2Se R|Pyl C12H21N3O3 SRR
Aib C4H9NO2 -|Abu C4H9NO2 S|Nva C5H11NO2 S|Nle C6H13NO2 S|Tle C6H13NO2 S|Orn C5H12N2O2 S|Dab C4H10N2O2 S|Dap C3H8N2O2 S
Cit C6H13N3O3 S|Hcy C4H9NO2S S|Hse C4H9NO3 S|Pen C5H11NO2S R|Hyp C5H9NO3 SR|Sar C3H7NO2 -|bAla C3H7NO2 -|pGlu C5H7NO3 S
Phg C8H9NO2 S|Cha C9H17NO2 S|1-Nal C13H13NO2 S|2-Nal C13H13NO2 S|Pip C6H11NO2 S|Sta C8H17NO3 SS|aIle C6H13NO2 SR|aThr C4H9NO3 SS
Ado C10H13N5O4 RRRS|Cyd C9H13N3O5 RRRS|Guo C10H13N5O5 RRRS|Urd C9H12N2O6 RRRS
dA C10H13N5O3 RRS|dC C9H13N3O4 RRS|dG C10H13N5O4 RRS|dT C10H14N2O5 RRS
AMP C10H14N5O7P RRRS|ADP C10H15N5O10P2 RRRS|ATP C10H16N5O13P3 RRRS|CMP C9H14N3O8P RRRS|CDP C9H15N3O11P2 RRRS|CTP C9H16N3O14P3 RRRS
GMP C10H14N5O8P RRRS|GDP C10H15N5O11P2 RRRS|GTP C10H16N5O14P3 RRRS|UMP C9H13N2O9P RRRS|UDP C9H14N2O12P2 RRRS|UTP C9H15N2O15P3 RRRS
dAMP C10H14N5O6P RRS|dADP C10H15N5O9P2 RRS|dATP C10H16N5O12P3 RRS|dCMP C9H14N3O7P RRS|dCDP C9H15N3O10P2 RRS|dCTP C9H16N3O13P3 RRS
dGMP C10H14N5O7P RRS|dGDP C10H15N5O10P2 RRS|dGTP C10H16N5O13P3 RRS|dTMP C10H15N2O8P RRS|dTDP C10H16N2O11P2 RRS|dTTP C10H17N2O14P3 RRS
Glc C6H12O6 RSSR|Gal C6H12O6 RRSR|Man C6H12O6 RSSS|Fuc C6H12O5 SSRS|Rha C6H12O5 SRRR|Xyl C5H10O5 RSR|Ara C5H10O5 SSR|Rib C5H10O5 RRR
Fru C6H12O6 RRS|GlcN C6H13NO5 RSRR|GalN C6H13NO5 RRRR|GlcNAc C8H15NO6 RSRR|GalNAc C8H15NO6 RRRR|GlcA C6H10O7 SSSR|IdoA C6H10O7 RSSR
Neu5Ac C11H19NO9 SRRRR`
  .trim()
  .split(/[|\n]/)
  .map((line) => line.split(" "));

const hands = (smiles: string) => cipOf(smiles).map((c) => c.split(":")[1]).join("");
const sorted = (s: string) => [...s].sort().join("");
const other = (s: string) => s.replace(/[RS]/g, (c) => (c === "R" ? "S" : "R"));
const formula = (label: string) => structureFormula({ ...abbreviationStructure(label)!, attach: [] });

describe("the compound a residue's symbol names", () => {
  it("has a known answer for every symbol of the table, and no other", () => {
    expect(KNOWN.map(([s]) => s).sort()).toEqual(RESIDUE_TABLE.map((r) => r.symbol).sort());
  });
  it.each(KNOWN)("%s is %s, its centres %s, with no charge", (symbol, is, centres) => {
    const r = RESIDUE_TABLE.find((x) => x.symbol === symbol)!;
    expect(formula(symbol)).toBe(is);
    expect(hands(r.smiles) || "-").toBe(centres);
    // (as it is written out for the reader: the same centres)
    expect(sorted(hands(residueRead(symbol)!.smiles)) || "-").toBe(sorted(centres));
    expect(abbreviationStructure(symbol)!.atoms.reduce((sum, a) => sum + (a.charge ?? 0), 0)).toBe(0);
    for (const also of r.also ?? []) expect(residueRead(also)!.smiles).toBe(residueRead(symbol)!.smiles);
  });
  it.each(KNOWN)("%s bonded on either side is that compound, less the H or the OH that goes", (symbol, _is, centres) => {
    const r = RESIDUE_TABLE.find((x) => x.symbol === symbol)!;
    const [before, after] = [residueRead(`-${symbol}`), residueRead(`${symbol}-`)];
    expect(!!before).toBe(r.kind === "amino acid" || r.kind === "nucleoside");
    expect(!!after).toBe(r.kind !== "nucleotide" && !["Ara", "Rib", "Fru"].includes(symbol));
    for (const [g, put] of [[before, "[H]"], [after, r.kind === "nucleoside" ? "[H]" : "O"]] as const) {
      if (!g) continue;
      expect(g.smiles.startsWith("*")).toBe(true);
      const whole = put + g.smiles.slice(1);
      expect(sorted(hands(whole)) || "-", whole).toBe(sorted(centres));
      expect(hands(residueRead(symbol)!.smiles).length).toBe(hands(whole).length);
    }
  });
  it("is bonded by its N, its C=O, its 5'-O, its 3'-O or its C-1", () => {
    const at = (label: string) => residueRead(label)?.smiles.slice(0, 4);
    expect(["-Ala", "Ala-", "-Pro", "Pro-", "-dA", "dA-", "Glc-"].map(at)).toEqual(["*N[C", "*C([", "*N1[", "*C([", "*OC[", "*O[C", "*C1O"]);
    expect(["-Glc", "-AMP", "AMP-", "-Ala-", "Rib-"].map((l) => residueRead(l))).toEqual([null, null, null, null, null]);
  });
});

describe("the hand and the methyl said with a symbol", () => {
  it("is the mirror image for the other hand, the same for its own", () => {
    for (const [symbol, , centres] of KNOWN) {
      const r = RESIDUE_TABLE.find((x) => x.symbol === symbol)!;
      const [own, not] = r.hand === "D" ? ["D", "L"] : ["L", "D"];
      if (!r.hand) expect([residueRead(`D-${symbol}`), residueRead(`L-${symbol}`)], symbol).toEqual([null, null]);
      else {
        expect(residueRead(`${own}-${symbol}`)!.smiles).toBe(residueRead(symbol)!.smiles);
        if (symbol !== "Pyl") expect(sorted(hands(residueRead(`${not}-${symbol}`)!.smiles)), symbol).toBe(sorted(other(centres)));
      }
    }
    expect(residueRead("D-Pyl")).toBeNull();
  });
  it("is a methyl on the alpha N", () => {
    expect([formula("MeAla"), hands(residueRead("MeAla")!.smiles)]).toEqual(["C4H9NO2", "S"]);
    expect([formula("Met"), formula("MeMet"), formula("MeGly"), formula("Sar")]).toEqual(["C5H11NO2S", "C6H13NO2S", "C3H7NO2", "C3H7NO2"]);
    expect([residueRead("MeAla")!.name, residueRead("MeLys")!.name]).toEqual(["N-methyl-L-alanine", "alpha-N-methyl-L-lysine"]);
    expect([residueRead("MeGlc"), residueRead("MedA"), residueRead("-MePro")]).toEqual([null, null, null]);
  });
});

describe("a residue bonded by its N, its other end written", () => {
  const AMINO = RESIDUE_TABLE.filter((r) => r.kind === "amino acid").map((r) => r.symbol);
  /** A formula by its elements' counts. */
  const counts = (f: string) => new Map([...f.matchAll(/([A-Z][a-z]?)(\d*)/g)].map(([, el, n]) => [el, Number(n || 1)]));
  it.each(AMINO)("-%s-OMe is its methyl ester: CH2 more, the same centres", (symbol) => {
    const [plain, ester] = [counts(formula(`-${symbol}`)), counts(formula(`-${symbol}-OMe`))];
    expect(ester).toEqual(new Map([...plain].map(([el, n]) => [el, n + (el === "C" ? 1 : el === "H" ? 2 : 0)])));
    expect(sorted(hands(abbreviationOf(`-${symbol}-OMe`)!.smiles))).toBe(sorted(hands(residueRead(`-${symbol}`)!.smiles)));
  });
  it("has the group written at its C=O, whatever its ring numbers, its other hand and its methyl as said", () => {
    // (the free compound's formula, an H at its N, by hand from the amino acid's: phenylalanine C9H11NO2 and CH2, C10H13NO2)
    const known: [string, string, string][] = [
      ["-Phe-OMe", "C10H13NO2", "S"],
      ["-D-Phe-OMe", "C10H13NO2", "R"],
      ["-Phe-OtBu", "C13H19NO2", "S"],
      ["-Phe-Ot-Bu", "C13H19NO2", "S"],
      ["-Pro-OBn", "C12H15NO2", "S"],
      ["-Trp-OBn", "C18H18N2O2", "S"],
      ["-Ala-NH2", "C3H8N2O", "S"],
      ["-Gly-NMe2", "C4H10N2O", ""],
      ["-MeAla-OMe", "C5H11NO2", "S"],
      ["-Cys-OMe", "C4H9NO2S", "R"],
    ];
    for (const [label, is, centres] of known) {
      expect(formula(label), label).toBe(is);
      expect(hands(abbreviationOf(label)!.smiles), label).toBe(centres);
      // (bonded by its N, and with one C=O that has no OH)
      const g = abbreviationStructure(label)!;
      expect(g.atoms[g.attach[0]].el, label).toBe("N");
    }
    // (two benzene rings and the C=O: seven double bonds)
    expect(abbreviationStructure("-Phe-OBn")!.bonds.filter((b) => b.order === 2)).toHaveLength(7);
    // (an acid's OH written is the residue as it is)
    expect(formula("-Phe-OH")).toBe(formula("-Phe"));
  });
  it("is nothing where that end is a residue, a carbon's group or no group, and where the residue is no amino acid", () => {
    for (const label of ["-Phe-Ala", "-Phe-Me", "-Phe-NO2", "-Phe-Xyz", "-Phe-OMe-OMe", "-Xaa-OMe", "-dA-OMe", "Phe-OMe", "Phe-Ala-OMe"]) {
      expect(abbreviationOf(label), label).toBeUndefined();
      expect(readsAsResidue(label), label).toBe(false);
    }
  });
  it("is drawn in the order it is written, its symbol one word, its end's figures counts", () => {
    for (const side of [1, -1] as const) expect(["-Phe-OMe", "-Ala-NH2"].map((l) => drawn(l, side))).toEqual(["-Phe-OMe", "-Ala-NH2"]);
    expect(labelRuns("-Ala-NH2")).toEqual([{ text: "-Ala-" }, { text: "NH" }, { text: "2", sub: true }]);
    expect(labelRuns("-Phe-OtBu").map((r) => r.text).join("")).toBe("-Phe-OtBu");
  });
});

describe("a symbol as a label", () => {
  it("comes before what its letters put together would be, in its very letters only", () => {
    expect(["Cys", "Pro", "Trp", "Ado", "Hse", "His", "Fru"].map((l) => abbreviationOf(l)!.name)).toEqual(["L-cysteine", "L-proline", "L-tryptophan", "adenosine", "L-homoserine", "L-histidine", "D-fructopyranose"]);
    expect([abbreviationOf("SCy")!.name, abbreviationOf("OPr")!.name, abbreviationOf("ONp")!.name]).toEqual(["cyclohexylsulfanyl", "propoxy", "4-nitrophenoxy"]);
  });
  it("says neither side it is bonded on, and both are offered; bonded one way only, it is that", () => {
    expect(["Cys", "dA", "D-Ala", "Asx", "Glx", "Nal"].map((l) => twoWays(l))).toEqual([["-Cys", "Cys-"], ["-dA", "dA-"], ["-D-Ala", "D-Ala-"], ["Asp", "Asn"], ["Glu", "Gln"], ["1-Nal", "2-Nal"]]);
    expect(["-Cys", "Glc", "MePro", "ATP", "CyS", "Xaa"].map((l) => twoWays(l))).toEqual([null, null, null, null, null, null]);
    expect([bondedAbbreviationOf("Glc")?.label, bondedAbbreviationOf("MePro")?.label]).toEqual(["Glc-", "MePro-"]);
    // (xylyl's too)
    expect([bondedAbbreviationOf("Xyl"), bondedAbbreviationOf("Cys"), abbreviationOf("Xyl-")?.name]).toEqual([undefined, undefined, "D-xylopyranose, by its C-1"]);
  });
  it("is drawn as one word, whichever side its bond is on", () => {
    expect(["Neu5Ac", "Cys-", "2-Nal"].map((l) => labelRuns(l))).toEqual([[{ text: "Neu5Ac" }], [{ text: "Cys-" }], [{ text: "2-Nal" }]]);
    for (const l of ["GlcNAc-", "Cys-", "-Cys", "Neu5Ac-"]) for (const side of [-1, 1] as const) expect(drawn(l, side), `${l} ${side}`).toBe(l);
  });
});
