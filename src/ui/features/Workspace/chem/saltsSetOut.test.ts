/** A salt put down from a SMILES: its cations first and then its anions, its ions nearer one another than two compounds are (lib/chem/saltRow; docs/LAYOUT-2D.md, section 5). Through the one door, each piece laid out again where it stands. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { labelHulls, labelSetOf, layoutMolecule } from "../../../../lib/chem/layout2d";
import { BETWEEN_IONS, BETWEEN_STRUCTURES } from "../../../../lib/chem/saltRow";
import { ACS_1996, MENO, type DrawingStyle } from "../../../../lib/chem/style";
import { editorLayoutOptions, layoutBonds } from "../layoutOptions";
import { piecesOf } from "./pieces";
import { smilesLaidOut } from "./smilesLaidOut";

/** The pieces a SMILES is put down as, left to right: each one's elements and charge, and how far its ink - its bonds' ends, its letters and its charge, as `layoutMolecule` draws them - is from that of the one before it, in bonds. */
async function putDown(smiles: string, style: DrawingStyle = MENO) {
  const m = await smilesLaidOut(smiles, style);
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
    expect(put.row.map((r) => Number(/-?\d+$/.exec(r)![0]))).toEqual(charges);
    for (const g of put.gaps) expect(g).toBeGreaterThan(BETWEEN_STRUCTURES - near(S));
  });

  it("leaves a zwitterion, one piece, alone", async () => {
    expect((await putDown("[NH3+]CC(=O)[O-]")).row).toEqual(["CCNOO0"]);
  });
});
