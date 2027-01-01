/** A salt put down from a SMILES: its cations first and then its anions, its ions nearer one another than two compounds are (lib/chem/saltRow; docs/LAYOUT-2D.md, section 5). Through the one door, each piece laid out again where it stands. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { labelHulls, labelSetOf, layoutMolecule } from "../../../../lib/chem/layout2d";
import { BETWEEN_IONS, BETWEEN_STRUCTURES } from "../../../../lib/chem/saltRow";
import { ACS_1996, MENO, type DrawingStyle } from "../../../../lib/chem/style";
import { isMetal } from "../../../../lib/layout/perceive";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import type { Model } from "../store/types";
import { complexesKept, unpacked } from "./complexesKept";
import { namedArriving } from "./namedArriving";
import { liesOnItself } from "./namedWhereCrossed";
import { piecesOf } from "./pieces";
import { smilesLaidOut } from "./smilesLaidOut";

/** The pieces of a drawing, left to right: each one's elements and charge, and how far its ink - its bonds' ends, its letters and its charge, as `layoutMolecule` draws them - is from that of the one before it, in bonds. */
function rowIn(m: Model, style: DrawingStyle = MENO) {
  const opts = editorLayoutOptions(style);
  const set = piecesOf(m).map((p) => {
    const index = new Map([...p].map((id, i) => [id, i]));
    const atoms = [...p].map((id) => m.atoms.find((a) => a.id === id)!);
    const { texts } = layoutMolecule(atoms, layoutBonds(m.bonds.filter((b) => index.has(b.a) && index.has(b.b)), index), opts, 1);
    const xs = [...atoms.map((a) => a.x), ...texts.flatMap((t) => labelHulls(t, opts.fontPx, labelSetOf(opts)).flatMap((h) => h.map((q) => t.x + q.x)))];
    return { is: atoms.map((a) => a.el).sort().join("") + atoms.reduce((t, a) => t + (a.charge ?? 0), 0), from: Math.min(...xs) / L, to: Math.max(...xs) / L };
  });
  set.sort((p, q) => p.from - q.from);
  return { row: set.map((s) => s.is), gaps: set.slice(1).map((s, i) => s.from - set[i].to) };
}
/** Those a SMILES is put down as. */
const putDown = async (smiles: string, style: DrawingStyle = MENO) => rowIn(await smilesLaidOut(smiles, style), style);
/** The charge of a piece as `rowIn` says it. */
const chargeOf = (is: string) => Number(/-?\d+$/.exec(is)![0]);

/** How far the gap drawn may be from the one named: between ions, whose glyphs the layout measures, and between structures, where it counts a label's width roughly (lib/layout/engine `inkReach`). */
const near = (wanted: number) => (wanted === BETWEEN_IONS ? 0.05 : 0.35);
const close = (gaps: readonly number[], wanted: readonly number[]) => {
  expect(gaps.length).toBe(wanted.length);
  gaps.forEach((g, i) => expect(Math.abs(g - wanted[i]), `${g.toFixed(2)} for ${wanted[i]}`).toBeLessThan(near(wanted[i])));
};
const [I, S] = [BETWEEN_IONS, BETWEEN_STRUCTURES];

describe("a salt put down from a SMILES", () => {
  it.each([
    ["sodium azide, its anion first", "[N-]=[N+]=[N-].[Na+]", ["Na1", "NNN-1"], [I]],
    ["sodium azide, its cation first", "[Na+].[N-]=[N+]=[N-]", ["Na1", "NNN-1"], [I]],
    ["ethylammonium propionate", "CC[NH3+].CCC(=O)[O-]", ["CCN1", "CCCOO-1"], [I]],
    ["ethylammonium propionate, its anion first", "CCC(=O)[O-].CC[NH3+]", ["CCN1", "CCCOO-1"], [I]],
    ["sodium sulfate", "[Na+].[O-]S(=O)(=O)[O-].[Na+]", ["Na1", "Na1", "OOOOS-2"], [I, I]],
    ["calcium chloride", "[Cl-].[Ca+2].[Cl-]", ["Ca2", "Cl-1", "Cl-1"], [I, I]],
    ["a salt beside a neutral molecule", "CC[NH3+].[Cl-].CCO", ["CCN1", "Cl-1", "CCO0"], [I, S]],
    ["ions that do not cancel", "[Na+].[O-]S(=O)(=O)[O-]", ["OOOOS-2", "Na1"], [S]],
    ["a complex and its counter-ions", "[NH3][Ag+][NH3].[Cl-]", ["AgNN1", "Cl-1"], [S]],
  ] as const)("%s", async (_what, smiles, row, gaps) => {
    const put = await putDown(smiles);
    expect(put.row).toEqual(row);
    close(put.gaps, gaps);
  });

  it.each([
    ["Meno's style", MENO],
    ["the ACS style", ACS_1996],
  ])("draws the gaps between ions alike, whatever letters stand at them: %s", async (_name, style) => {
    const gaps: number[] = [];
    for (const smiles of ["[Ca+2].[Cl-].[Cl-]", "[Na+].[Cl-]", "[NH4+].[Cl-]", "[Na+].[N-]=[N+]=[N-]"]) gaps.push(...(await putDown(smiles, style)).gaps);
    expect(gaps.length).toBe(5);
    expect(Math.max(...gaps) - Math.min(...gaps), gaps.map((g) => g.toFixed(2)).join(" ")).toBeLessThan(0.1);
  });

  it.each([
    ["potassium permanganate", "[O-][Mn](=O)(=O)=O.[K+]", [1, -1]],
    ["potassium dichromate", "[O-][Cr](=O)(=O)O[Cr](=O)(=O)[O-].[K+].[K+]", [1, 1, -2]],
    ["sodium tungstate", "[O-][W](=O)(=O)[O-].[Na+].[Na+]", [1, 1, -2]],
    ["potassium ferricyanide", "N#C[Fe-3](C#N)(C#N)(C#N)(C#N)C#N.[K+].[K+].[K+]", [1, 1, 1, -3]],
    ["hexaamminecobalt(III) chloride", "[Cl-].[Cl-].[Cl-].[NH3][Co+3]([NH3])([NH3])([NH3])([NH3])[NH3]", [3, -1, -1, -1]],
    ["a salt of two complexes", "N#C[Cr-3](C#N)(C#N)(C#N)(C#N)C#N.[NH3][Co+3]([NH3])([NH3])([NH3])([NH3])[NH3]", [3, -3]],
  ] as const)("sets a salt with a metal bonded in an ion cation first, its gaps those of structures: %s", async (_what, smiles, charges) => {
    const put = await putDown(smiles);
    expect(put.row.map(chargeOf)).toEqual(charges);
    for (const g of put.gaps) expect(g).toBeGreaterThan(BETWEEN_STRUCTURES - near(S));
  });

  // (the row is set again once its groups are drawn out and each ion laid out once more: saltRowSet)
  it.each([
    ["TBAT", "CCCC[N+](CCCC)(CCCC)CCCC.F[Si-](F)(c1ccccc1)(c1ccccc1)c1ccccc1"],
    ["BOP", "CN(C)[P+](N(C)C)(N(C)C)ON1N=NC2=CC=CC=C21.F[P-](F)(F)(F)(F)F"],
    ["Umemoto reagent IV", "FC(F)(F)Oc1ccc2c(c1)-c1cc(OC(F)(F)F)ccc1[S+]2C(F)(F)F.[O-]S(=O)(=O)C(F)(F)F"],
    ["HATU in its O form", "CN(C)C(=[N+](C)C)On1nnc2cccnc12.F[P-](F)(F)(F)(F)F"],
  ])("keeps the gap, and no ion on the other, where its groups drawn out make the cation wider: %s", async (_what, smiles) => {
    const m = await smilesLaidOut(smiles, MENO);
    const { row, gaps } = rowIn(m);
    expect(row.map((r) => Math.sign(chargeOf(r)))).toEqual([1, -1]);
    expect(Math.abs(gaps[0] - I), gaps[0].toFixed(2)).toBeLessThan(0.1);
    expect(liesOnItself(m)).toEqual([]);
  });

  it("leaves a zwitterion, one piece, alone", async () => {
    expect((await putDown("[NH3+]CC(=O)[O-]")).row).toEqual(["CCNOO0"]);
  });
});

describe("a salt whose finished drawing is kept", () => {
  it("stands cations first, each of those kept, its ions as near as the rule has them; with a complex among them, in that order alone", async () => {
    const wrong: string[] = [];
    let [salts, ofComplexes] = [0, 0];
    for (const k of (await complexesKept()).values()) {
      const m = unpacked(k);
      const { row, gaps } = rowIn(m);
      const charges = row.map(chargeOf);
      if (row.length < 2 || charges.every((q) => !q)) continue;
      const metals = new Set(m.atoms.flatMap((a) => (isMetal(a.el) ? [a.id] : [])));
      const complex = m.bonds.some((b) => metals.has(b.a) || metals.has(b.b));
      if (complex) ofComplexes++;
      else salts++;
      // (several salts in one row - Oxone's - told apart by the wider gap between them)
      const parted = gaps.flatMap((g, i) => (!complex && g > (I + S) / 2 ? [i + 1] : []));
      const each = [0, ...parted].map((from, i) => charges.slice(from, parted[i] ?? charges.length));
      const inOrder = each.every((of) => of.reduce((t, q) => t + q, 0) === 0 && of.every((q, i) => !i || q < 0 || of[i - 1] > 0));
      const asFar = gaps.every((g, i) => {
        const wanted = complex || parted.includes(i + 1) ? S : I;
        return Math.abs(g - wanted) < near(wanted);
      });
      if (!inOrder || !asFar) wrong.push(`${k.name}: ${charges.join(" ")}, ${gaps.map((g) => g.toFixed(2)).join(" ")}`);
    }
    expect(wrong).toEqual([]);
    expect([salts, ofComplexes]).toEqual([20, 5]);
  });

  it.each([
    ["HATU", "CN(C)C(=[N+](C)C)n1n[n+]([O-])c2ncccc12.F[P-](F)(F)(F)(F)F"],
    ["Oxone", "OOS(=O)(=O)[O-].OOS(=O)(=O)[O-].OS(=O)(=O)[O-].[O-]S(=O)(=O)[O-].[K+].[K+].[K+].[K+].[K+]"],
    ["CAN", "[NH4+].[NH4+].[Ce+4].O=[N+]([O-])[O-].O=[N+]([O-])[O-].O=[N+]([O-])[O-].O=[N+]([O-])[O-].O=[N+]([O-])[O-].O=[N+]([O-])[O-]"],
  ])("is set out by its name as its SMILES is: %s", async (name, smiles) => {
    const [named, pasted] = [rowIn(await namedArriving(name, MENO)), await putDown(smiles)];
    expect(named.row).toEqual(pasted.row);
    // (pasted, ceric ammonium nitrate has its nitrates turned a little, its gaps 0.1 of a bond wider)
    named.gaps.forEach((g, i) => expect(Math.abs(g - pasted.gaps[i])).toBeLessThan(0.15));
  });
});
