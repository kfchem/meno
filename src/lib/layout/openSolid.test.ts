/**
 * A ring system of a structure typed with no configuration at all is drawn flat, never as a solid: not projected whole, not a cage in
 * perspective, not chairs, not by forms (openSolid.ts; docs/LAYOUT-2D.md, *Cages*). A solid is told by depth: an atom drawn with one
 * stands in front of the page or behind it. Known answers, measured on the drawings `layout2D` makes.
 */
import { describe, expect, it } from "vitest";
import { forgetLaidOut, layout2D } from "./engine";
import { solidStatesOpen } from "./openSolid";
import { perceive } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";

const ACONITINE = "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H]([C@H]31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";
const GELSEMINE = "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C6=CC=CC=C6NC5=O)C=C";
const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";
const CAMPHOR = "CC1(C2CCC1(C(=O)C2)C)C";
const NORBORNANE = "C1CC2CCC1C2";
const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC";
const GLUCOSE = "OCC1OC(O)C(O)C(O)C1O";
/** `smiles` with every centre's configuration taken out. */
const open = (smiles: string) => smiles.replace(/@+/g, "");

/** The atoms `smiles` is drawn with a depth, the first `count` of them (all where not given). */
function deep(smiles: string, count?: number): number {
  forgetLaidOut();
  const out = layout2D(fromSmiles(smiles));
  return out.depth.slice(0, count ?? out.depth.length).filter((d) => d != null).length;
}

describe("a structure typed with no configuration: its systems drawn flat", () => {
  it("aconitine, gelsemine and tetrodotoxin typed without their centres: no atom with a depth, no wedge", () => {
    for (const smiles of [ACONITINE, GELSEMINE, TETRODOTOXIN]) {
      forgetLaidOut();
      const out = layout2D(fromSmiles(open(smiles)));
      expect([out.depth.filter((d) => d != null).length, out.wedges.length], smiles).toEqual([0, 0]);
    }
  }, 60000);

  it("with their centres given, each keeps its solid: aconitine 40 atoms with a depth, gelsemine 23, tetrodotoxin 21", () => {
    expect([deep(ACONITINE), deep(GELSEMINE), deep(TETRODOTOXIN)]).toEqual([40, 23, 21]);
  }, 60000);

  it("aconitine with one centre left unmarked, or with only one marked, keeps its solid: some configuration is given", () => {
    expect(deep(ACONITINE.replace("[C@@]2", "[C]2"))).toBe(40);
    expect(deep(open(ACONITINE).replace("[C]2", "[C@@]2"))).toBe(29);
  }, 60000);

  it("aconitine with its centres open and an axis given - its N-ethyl a buta-1,2-dienyl - keeps its solid", () => {
    expect(deep(open(ACONITINE).replace(/^CCN1/, "CC=[C@]=CN1"))).toBe(29);
  }, 60000);

  it("aconitine typed without its centres beside an amino acid given as L: the aconitine is still drawn flat", () => {
    expect(deep(`${open(ACONITINE)}.C[C@H](N)C(=O)O`, 46)).toBe(0);
  }, 60000);

  it("a lone cage is drawn as its solid whatever is given: camphor 11 atoms with a depth, norbornane 7, cocaine typed without its centres 11", () => {
    expect([deep(CAMPHOR), deep(NORBORNANE), deep(open(COCAINE))]).toEqual([11, 7, 11]);
  });

  it("glucose typed without its centres stays flat, no chair", () => {
    expect(deep(GLUCOSE)).toBe(0);
  });

  it("a system with no centre at all is not asked: bicyclo[2.2.2]octane and adamantane", () => {
    for (const smiles of ["C1CC2CCC1CC2", "C1C2CC3CC1CC(C2)C3"]) {
      const mol = perceive(fromSmiles(smiles));
      expect(solidStatesOpen(mol, mol.systems[0]), smiles).toBe(false);
    }
  });
});
