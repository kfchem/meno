/** A salt put down from a SMILES: its cations first and then its anions, its ions nearer one another than two compounds are (lib/chem/saltRow; docs/LAYOUT-2D.md, section 5). Through the one door, each piece laid out again where it stands. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { BETWEEN_IONS, BETWEEN_STRUCTURES } from "../../../../lib/chem/saltRow";
import { ACS_1996 } from "../../../../lib/chem/style";
import { labelsDrawn } from "./engineLayout";
import { piecesOf } from "./pieces";
import { smilesLaidOut } from "./smilesLaidOut";

const style = ACS_1996;
/** How far a charge's circle reaches past its label's letters, in bonds: as the layout counts it (lib/layout/engine `inkReach`), `labelsDrawn` giving the letters alone. */
const CHARGE = 0.4;

/** The pieces a SMILES is put down as, left to right: each one's elements and charge, and how far its ink is from that of the one before it, in bonds. */
async function putDown(smiles: string) {
  const m = await smilesLaidOut(smiles, style);
  const set = piecesOf(m).map((p) => {
    const ids = new Set<number>(p);
    const atoms = m.atoms.filter((a) => ids.has(a.id));
    const of = { atoms, bonds: m.bonds.filter((b) => ids.has(b.a)) };
    const boxes = [...labelsDrawn(of, atoms.map((a) => a.id), style)(atoms.map((a) => a.x / L), atoms.map((a) => a.y / L))].map(([i, b]) => ({ x0: b.x0, x1: b.x1 + (atoms[i].charge ? CHARGE : 0) }));
    const xs = atoms.map((a) => a.x / L);
    return { is: atoms.map((a) => a.el).sort().join("") + atoms.reduce((t, a) => t + (a.charge ?? 0), 0), from: Math.min(...xs, ...boxes.map((b) => b.x0)), to: Math.max(...xs, ...boxes.map((b) => b.x1)) };
  });
  set.sort((p, q) => p.from - q.from);
  return { row: set.map((s) => s.is), gaps: set.slice(1).map((s, i) => s.from - set[i].to) };
}

/** How far the gap drawn may be from the one named: the layout counts a symbol's second letter 0.4 of a bond wide, and the l of Cl is a third of that. Less than half of what tells the two gaps apart. */
const NEAR = 0.35;
const close = (gaps: readonly number[], wanted: readonly number[]) => {
  expect(gaps.length).toBe(wanted.length);
  gaps.forEach((g, i) => expect(Math.abs(g - wanted[i]), `${g.toFixed(2)} for ${wanted[i]}`).toBeLessThan(NEAR));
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

  it("leaves a zwitterion, one piece, alone", async () => {
    expect((await putDown("[NH3+]CC(=O)[O-]")).row).toEqual(["CCNOO0"]);
  });
});
