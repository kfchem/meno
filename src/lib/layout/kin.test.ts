import { describe, expect, it } from "vitest";
import { cipOf } from "../chem/cip/testdata/cipFrom";
import { layout2D } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";
import { KIN, kin } from "./testdata/kin";

// The kin list (./testdata/kin): each SMILES, written by hand, read by Meno as the compound its name says - its formula and the centres it
// states, counted by hand; and, where the name gives them, its centres' R and S.

/** The formula of a structure as Meno reads its SMILES, in Hill order: C, H, then the rest alphabetically. */
function formulaOf(smiles: string): string {
  const count = new Map<string, number>();
  for (const a of fromSmiles(smiles).atoms) {
    count.set(a.el, (count.get(a.el) ?? 0) + 1);
    count.set("H", (count.get("H") ?? 0) + (a.hs ?? 0));
  }
  const order = ["C", "H", ...[...count.keys()].filter((e) => e !== "C" && e !== "H").sort()];
  return order.filter((e) => count.get(e)).map((e) => `${e}${count.get(e)! > 1 ? count.get(e) : ""}`).join("");
}

describe("the kin list, as Meno reads each SMILES", () => {
  it.each(KIN.map((k) => [k.name, k] as const))("reads %s with its formula and the centres it states", (_name, k) => {
    expect(formulaOf(k.smiles)).toBe(k.formula);
    expect(fromSmiles(k.smiles).atoms.filter((a) => a.tetra)).toHaveLength(k.centres);
  });

  it("reads each centre the name gives as the name gives it", () => {
    // (atom k of the SMILES as the CIP names it, Ck; each locant of the name beside it)
    // (tropinone: C2 its C-1, C5 its C-5)
    expect(cipOf(kin("tropinone").smiles)).toEqual(["C2:R", "C5:S"]);
    // (atropine: C2 C-1, C5 C-5, C7 C-3)
    expect(cipOf(kin("atropine").smiles)).toEqual(["C2:R", "C5:S", "C7:r"]);
    // (levoglucosan: C2 C-1 of the bicycle (the glucose's C-5), C4 C-5 (C-1), C5 C-4 (C-2), C7 C-3 (C-3), C9 C-2 (C-4))
    expect(cipOf(kin("levoglucosan").smiles)).toEqual(["C2:R", "C4:R", "C5:R", "C7:S", "C9:S"]);
    // (borneol: C1 C-1, C4 C-4, C9 C-2)
    expect(cipOf(kin("borneol").smiles)).toEqual(["C1:R", "C4:R", "C9:S"]);
    // (methyl beta-D-glucopyranoside, as beta-D-glucopyranose: C2 C-5, C4 C-1, C7 C-2, C9 C-3, C11 C-4 - 1R, 2R, 3S, 4S, 5R)
    expect(cipOf(kin("methyl beta-D-glucopyranoside").smiles)).toEqual(["C2:R", "C4:R", "C7:R", "C9:S", "C11:S"]);
    // (D-glucal: C2 its C-2 (the glucose's C-5), C6 C-4 (C-3), C8 C-3 (C-4))
    expect(cipOf(kin("D-glucal").smiles)).toEqual(["C2:R", "C6:R", "C8:S"]);
    // (vitexin's glucose, the oxan-2-yl: C2 its C-6, C4 C-2, C25 C-3, C27 C-4, C29 C-5 - 2S, 3R, 4R, 5S, 6R)
    expect(cipOf(kin("vitexin").smiles)).toEqual(["C2:R", "C4:S", "C25:R", "C27:R", "C29:S"]);
    // (digitoxin's aglycone: C1 C-10, C4 C-3, C34 C-5, C37 C-8, C38 C-9, C41 C-13, C43 C-14, C47 C-17 - 3S, 5R, 8R, 9S, 10S, 13R, 14S, 17R)
    const said = cipOf(kin("digitoxin").smiles);
    for (const c of ["C1:S", "C4:S", "C34:R", "C37:R", "C38:S", "C41:R", "C43:S", "C47:R"]) expect(said).toContain(c);
  });
});

describe("the kin list, as Clean-up draws it today", () => {
  it("draws the [2]staffane diacid as two cages end to end: each on its own side of the bond joining them, no atom on another", () => {
    // (before, the second cage was hung over the first, two atoms within a quarter of a bond of each other: joinedCages.ts)
    const g = fromSmiles(kin("[2]staffane diacid").smiles);
    const out = layout2D(g);
    expect(out.x).toHaveLength(g.atoms.length);
    // (the cages: atoms 3 to 7 and 8 to 12, joined by 5-8, each in depth)
    const [one, two] = [[3, 4, 5, 6, 7], [8, 9, 10, 11, 12]];
    expect([...one, ...two].every((i) => out.depth[i] != null)).toBe(true);
    let nearest = Infinity;
    for (let i = 0; i < out.x.length; i++) {
      for (let j = i + 1; j < out.x.length; j++) nearest = Math.min(nearest, Math.hypot(out.x[i] - out.x[j], out.y[i] - out.y[j]));
    }
    expect(nearest).toBeGreaterThanOrEqual(0.45);
    // (every atom of each cage on its own side of the line square to the bond joining them, through its middle)
    const along = { x: out.x[8] - out.x[5], y: out.y[8] - out.y[5] };
    const past = (i: number) => (out.x[i] - (out.x[5] + out.x[8]) / 2) * along.x + (out.y[i] - (out.y[5] + out.y[8]) / 2) * along.y;
    expect(one.every((i) => past(i) < 0) && two.every((i) => past(i) > 0)).toBe(true);
  });
});
