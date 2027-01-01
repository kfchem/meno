import { describe, expect, it } from "vitest";
import { centresStatingNothingDropped, drawnFromSmiles } from "./smilesDrawn";
import { readSmiles } from "../../../../lib/chem/smiles";
import { overBondedDrawn } from "../../../../lib/chem/molWriter";
import type { IdentityInput } from "../../../../lib/chem/identity";
import { partsOf } from "../../../../lib/chem/perception/parts";
import { severalParts } from "../../../../lib/chem/testdata/severalParts";
import { measured } from "../../../../testing/timeouts";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { undrawnHydrogens } from "../../../../lib/layout/drawingOf";

// A SMILES drawn as Meno's engine draws it keeps the H's it writes on an atom where they are not those the page counts there: as a file's valence, the
// H's its bonds leave of it (`drawnFromSmiles`).

/** Each atom's valence as drawn, by element and the order written: none where the page counts the written H's itself. */
const valences = (smiles: string) => drawnFromSmiles(smiles).atoms.map((a) => `${a.el}${(a as { valence?: number }).valence ?? "-"}`);

describe("a SMILES drawn by the engine", () => {
  it("writes an NH3 on a metal with valence 4, a BH3 on an N with 4, an OH2 on a copper with 3 - the H's written, and the bond", () => {
    expect(valences("[NH3][Pt](Cl)(Cl)[NH3]")).toEqual(["N4", "Pt-", "Cl-", "Cl-", "N4"]);
    // (the N's two H's are the page's own count, its pair the boron's: perception/plainPair)
    expect(valences("C[NH2][BH3]")).toEqual(["C-", "N-", "B4"]);
    expect(valences("[OH2][Cu]Cl")).toEqual(["O3", "Cu-", "Cl-"]);
  });

  it("sets none where the H's written are the atom's usual for its charge: an ammonium, a hydronium, a methane", () => {
    expect(valences("[NH4+]")).toEqual(["N-"]);
    expect(valences("[OH3+]")).toEqual(["O-"]);
    expect(valences("[CH4]")).toEqual(["C-"]);
  });
});

describe("a SMILES of an atom with a bond too many that Meno reads", () => {
  it("is drawn as it is written, that atom marked: a phosphine oxide with its =O and its charges both", () => {
    const m = drawnFromSmiles("C[P+](=O)(C)(C)[O-]");
    expect(m.atoms.map((a) => `${a.el}${a.charge ?? ""}`)).toEqual(["C", "P1", "O", "C", "C", "O-1"]);
    expect(m.bonds.map((b) => b.order).sort()).toEqual([1, 1, 1, 1, 2]);
    expect(overBondedDrawn(m)).toEqual(new Map([[m.atoms[1].id, { valence: 6, most: 4 }]]));
  });
});

describe("a SMILES's written H's, checked against the page's own count", () => {
  it("sets none on a P, an S or an Se whose written H is the one its higher valence leaves: an H-phosphonate, a sulfinic and a seleninic H", () => {
    // (P(V) of four bonds to non-metals - phosphorous acid's P=O and two OH - carries one H; S(IV) and Se(IV) of three, one: the page
    //  counts that H itself, so the drawing keeps no valence of its own for it)
    expect(valences("[PH](=O)(O)O")).toEqual(["P-", "O-", "O-", "O-"]);
    expect(valences("C[SH](=O)")).toEqual(["C-", "S-", "O-"]);
    expect(valences("C[SeH](=O)")).toEqual(["C-", "Se-", "O-"]);
  });

  it("still sets one where the written H's are past the page's count, on a metal or not", () => {
    // (a phosphine on a metal stays P(III) by its bonds to non-metals, the bond to the metal counted among its three: on platinum with
    //  two carbons the page counts no H, on nickel with one carbon one - the written H's past it are the file's valence, 5 and 4; a
    //  thiol S on iron counts one H, a second written is past it; PH2 with four carbons is past P(V), the most a P takes, and refused as
    //  an atom of more bonds than it can take)
    expect(valences("C[PH2](C)[Pt]")).toEqual(["C-", "P5", "C-", "Pt-"]);
    expect(valences("C[PH2][Ni]")).toEqual(["C-", "P4", "Ni-"]);
    expect(valences("[SH2][Fe]")).toEqual(["S3", "Fe-"]);
    expect(() => valences("[PH2](C)(C)(C)C")).toThrow("its 1st atom, P, has 6 bonds, more than it can take");
  });

  it("sets none where a thiol's or a thiolate's written H's are the page's count on a metal", () => {
    // (a thiol's S on iron: its one bond to the metal leaves S(II) one H; a thiolate's S, bonded to carbon and iron, none)
    expect(valences("[SH][Fe]")).toEqual(["S-", "Fe-"]);
    expect(valences("C[S][Fe]")).toEqual(["C-", "S-", "Fe-"]);
  });

  it("draws every atom with the H's its SMILES writes, as the page counts them", () => {
    // (whether a valence is kept or not, the page shows each bracket atom's written H's: the drawing says what the SMILES says)
    for (const smiles of ["[PH](=O)(O)O", "C[SH](=O)", "C[PH2](C)[Pt]", "C[PH2][Ni]", "[SH2][Fe]", "[NH3][Pt](Cl)(Cl)[NH3]", "C[NH2][BH3]", "[NH4+]"]) {
      const drawn = drawnFromSmiles(smiles);
      const hs = undrawnHydrogens(drawn);
      readSmiles(smiles).atoms.forEach((a, i) => {
        if (a.hs != null) expect([smiles, i, hs.get(drawn.atoms[i].id)]).toEqual([smiles, i, a.hs]);
      });
    }
  });
});

describe("what a centre states, in a SMILES of several molecules", () => {
  const stated = (input: IdentityInput) => {
    const told = input.atoms.map((a) => ({ isotope: a.isotope, radical: a.radical }));
    return centresStatingNothingDropped(input, told).atoms.map((a) => !!a.tetra);
  };

  it("is what it states in its own molecule, whatever stands beside it", { timeout: measured(2000) }, () => {
    let marked = 0;
    for (const { input } of severalParts(40)) {
      const whole = stated(input);
      for (const { atoms, own } of partsOf(input)) {
        marked += own.atoms.filter((a) => a.tetra).length;
        expect(atoms.map((i) => whole[i])).toEqual(stated(own));
      }
    }
    expect(marked).toBeGreaterThan(1000);
  });

  it("leaves each of four like rings its own three configurations", () => {
    // (the three methyls of 1,3,5-trimethylcyclohexane on one face: each centre states its hand, in every copy of it)
    const ring = "C[C@H]1C[C@@H](C)C[C@H](C)C1";
    const one = stated(smilesInput(ring));
    expect(one.filter(Boolean)).toHaveLength(3);
    expect(stated(smilesInput([ring, ring, ring, ring].join(".")))).toEqual([one, one, one, one].flat());
  });
});
