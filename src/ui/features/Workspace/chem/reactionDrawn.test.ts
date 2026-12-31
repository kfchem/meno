// A reaction SMILES typed, pasted or in a list comes onto the page as an RXN file of the same reaction does (./reactionDrawn), and what
// Copy as SMILES wrote comes back the same.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { Drawn, Model } from "../store/types";
import { drawnOf, processFileContent } from "../utils/io";
import { reactionFileText, reactionForSmiles } from "./reactionFile";
import { smilesArriving, smilesDrawing } from "./fromSmiles";
import { smilesSaid, withoutStereoOpen, type Arrived } from "./openSaid";
import { reactionDrawing } from "./reactionDrawn";
import { drawnSmiles } from "./drawnSmiles";
import { measured } from "../../../../testing/timeouts";

const drawn = async (text: string): Promise<Drawn> => withoutStereoOpen(await smilesArriving(text));
const copied = (d: Drawn) => (reactionForSmiles(d) as { smiles: string }).smiles;
const middle = (atoms: Model["atoms"]) => ({ x: atoms.reduce((t, a) => t + a.x, 0) / atoms.length, y: atoms.reduce((t, a) => t + a.y, 0) / atoms.length });

describe("a reaction SMILES drawn", () => {
  it("has its reactants, a + between them, the arrow, its agents over it and its products, on one line", measured(20), async () => {
    const r = (await reactionDrawing("CC(=O)O.OCC>OS(=O)(=O)O>CC(=O)OCC.O", smilesDrawing))!;
    expect([r.arrows!.length, r.pluses!.length]).toEqual([1, 2]);
    const [arrow] = r.arrows!;
    expect([arrow.angle, arrow.y]).toEqual([0, 0]);
    const of = (ids: number[]) => r.atoms.filter((a) => ids.includes(a.id));
    const [tail, head] = [arrow.x - arrow.length / 2, arrow.x + arrow.length / 2];
    for (const c of r.compounds.reactants) expect(Math.max(...of(c).map((a) => a.x))).toBeLessThan(tail);
    for (const c of r.compounds.products) expect(Math.min(...of(c).map((a) => a.x))).toBeGreaterThan(head);
    for (const c of [...r.compounds.reactants, ...r.compounds.products]) expect(middle(of(c)).y).toBeCloseTo(0, 9);
    for (const a of of(r.compounds.agents[0])) {
      expect(a.y).toBeGreaterThan(0);
      expect(a.x > tail && a.x < head).toBe(true);
    }
    // (its atoms in the order the text writes them)
    expect(r.atoms.map((a) => a.el).join("")).toBe("CCOO" + "OCC" + "OSOOO" + "CCOOCC" + "O");
  });

  it("is laid out as an RXN file of it is: each atom, the arrow and the + signs where the file's are", measured(20), async () => {
    const ours = await drawn("[CH3:1][C:2](=[O:3])[OH:4].[OH:5][CH2:6][CH3:7]>Cl>[CH3:1][C:2](=[O:3])[O:5][CH2:6][CH3:7].[OH2:4]");
    const file = drawnOf(await processFileContent("reaction.rxn", reactionFileText(ours)));
    // (the file has its reagents last, and four decimals)
    expect(file.atoms).toHaveLength(ours.atoms.length);
    for (const a of ours.atoms) {
      const same = file.atoms.filter((b) => b.el === a.el && b.map === a.map && Math.hypot(b.x - a.x, b.y - a.y) < 0.01);
      expect(same).toHaveLength(1);
    }
    expect(file.atoms.filter((a) => a.map).length).toBe(14);
    for (const k of ["x", "y", "length", "angle"] as const) expect(file.arrows![0][k]).toBeCloseTo(ours.arrows![0][k], 2);
    expect(file.pluses).toHaveLength(2);
    file.pluses!.forEach((p, i) => expect(p.x).toBeCloseTo(ours.pluses![i].x, 2));
  });

  it("has an arrow with nothing on a side the text leaves empty", measured(20), async () => {
    const made = await drawn(">>CCO");
    expect(made.arrows).toHaveLength(1);
    expect(Math.min(...made.atoms.map((a) => a.x))).toBeGreaterThan(made.arrows![0].x + made.arrows![0].length / 2);
    expect(made.arrows![0].length).toBeCloseTo((8 / 3) * NOMINAL_BOND_LENGTH, 6);
  });

  // (as Copy as SMILES writes them: those of ./reactionFile.test, and textbook reactions by hand - maps, salts, agents, stereo, a metal)
  it.each([
    "CC(=O)O.OCC>>CC(=O)OCC.O",
    "CCO.CCO>OSO.Cl>CCOCC.O",
    "CC.[H][H]>>CC",
    "CC=[C@@]=C(C)CC>>CC",
    "C=CCBr.[Na+].[I-]>CC(=O)C>C=CCI.[Na+].[Br-]",
    "[CH2:1]=[CH:2][CH:3]=[CH2:4].[CH2:5]=[CH2:6]>>[CH2:1]1[CH:2]=[CH:3][CH2:4][CH2:5][CH2:6]1",
    "[OH-].C[C@H](Br)CC>>C[C@@H](O)CC.[Br-]",
    "C/C=C/C.BrBr>>C[C@H](Br)[C@@H](Br)C",
    "OC1=CC=CC=C1.CI>[K+].[K+].[O-]C(=O)[O-].CC(=O)C>COC1=CC=CC=C1",
  ])("comes back as Copy as SMILES writes it: %s", measured(30), async (text) => {
    const once = copied(await drawn(text));
    expect(copied(await drawn(once))).toBe(once);
    const compounds = (t: string) => t.split(">").map((side) => side.split(".").filter(Boolean).length);
    expect(compounds(once)).toEqual(compounds(text));
    if (!text.includes("[CH2:1]") && !text.includes("@") && !text.includes("[O-]C(")) expect(once).toBe(text);
  });

  it("says which compound what its marks state and it does not show is of", measured(20), async () => {
    const said = smilesSaid(await smilesArriving("C.[CH2]>>CC |(0,0,;1,1,)|"));
    expect(said).toMatch(/^Reactant 2: Its 1st atom, \[CH2\], is a carbene/);
    expect(said).toMatch(/Not drawn, of what the text says between its bars: the layout\.$/);
  });

  it("tells the stereo it leaves open by its atoms' places in all of it", measured(20), async () => {
    const r: Arrived = await smilesArriving("CC(F)Cl>>CC(O)Cl");
    expect(await r.opens!()).toMatchObject({ centres: 2, at: [1, 5] });
  });

  it("is refused whole where one compound does not read, with its place in the text", async () => {
    await expect(smilesArriving("CCO>>C1CC")).rejects.toMatchObject({ name: "SmilesNotRead", at: 6 });
    await expect(smilesArriving("C>>CC>>CCC")).rejects.toThrow("give its steps one at a time.");
  });

  it("leaves a structure's SMILES to come as before, with no arrow", async () => {
    const one = await smilesArriving("CC(=O)O.OCC");
    expect([one.arrows, one.pluses]).toEqual([undefined, undefined]);
    expect(drawnSmiles(withoutStereoOpen(one))).toBe("CC(=O)O.OCC");
    expect(await reactionDrawing("CC(=O)O.OCC", smilesDrawing)).toBeNull();
  });
});
