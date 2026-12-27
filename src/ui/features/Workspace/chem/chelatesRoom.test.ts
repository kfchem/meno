import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { identityText } from "../../../../lib/chem/identity";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn } from "./identityOf";

// The chelates of a metal on three lines, given their room (./chelatesRoom): the rings regular, no ligand on the next, with a hand and without.

const three = (mark: string, metal: string, charge: string, l: (n: number, m: number) => string) => `[${metal}${mark}${charge}]123456.${l(1, 2)}.${l(3, 4)}.${l(5, 6)}`;
const bpy = (n: number, m: number) => `[n]${n}7ccccc7c7cccc[n]7${m}`;
const ppy = (n: number, m: number) => `[n]${n}7ccccc7c7ccccc7${m}`;
const phen = (n: number, m: number) => `[n]${n}7cccc%10ccc8ccc[n]${m}c8c%107`;
const acac = (n: number, m: number) => `O${n}C(C)=CC(C)=[O]${m}`;
const gly = (n: number, m: number) => `[NH2]${n}CC(=O)O${m}`;
const ox = (n: number, m: number) => `O${n}C(=O)C(=O)O${m}`;

/** What is seen of `m`: bonds in bond lengths, the metal's apart and none to an end atom, which its label may lengthen, the nearest two atoms not bonded to each other, and the corners at its atoms but the metal and its donors. */
function seen(m: Model) {
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const metal = m.atoms.find((a) => m.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 6)!.id;
  const far = (p: number, q: number) => Math.hypot(at.get(p)!.x - at.get(q)!.x, at.get(p)!.y - at.get(q)!.y) / NOMINAL_BOND_LENGTH;
  const round = (i: number) => m.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []));
  const apart = m.atoms.flatMap((a, i) => m.atoms.slice(i + 1).flatMap((b) => (round(a.id).includes(b.id) ? [] : [far(a.id, b.id)])));
  const corner = (o: number, p: number, q: number) => {
    const [i, j, c] = [at.get(p)!, at.get(q)!, at.get(o)!];
    const t = (Math.abs(Math.atan2(i.y - c.y, i.x - c.x) - Math.atan2(j.y - c.y, j.x - c.x)) * 180) / Math.PI;
    return t > 180 ? 360 - t : t;
  };
  const corners = m.atoms.filter((a) => a.id !== metal && !round(a.id).includes(metal)).flatMap((a) => round(a.id).flatMap((p, i) => round(a.id).slice(i + 1).map((q) => corner(a.id, p, q))));
  return { spokes: round(metal).map((d) => far(metal, d)), own: m.bonds.filter((b) => ![b.a, b.b].some((i) => i === metal || round(i).length < 2)).map((b) => far(b.a, b.b)), nearest: Math.min(...apart), corners };
}

describe("a chelate at a metal drawn as three lines", () => {
  it.each([
    ["tris(2,2'-bipyridine)", (k: string) => three(k, "Ru", "+2", bpy), 2, 0.5],
    ["tris(2-phenylpyridine)", (k: string) => three(k, "Ir", "", ppy), 2, 0.5],
    ["tris(1,10-phenanthroline)", (k: string) => three(k, "Ru", "+2", phen), 2, 0.5],
    ["tris(acetylacetonate)", (k: string) => three(k, "Co", "", acac), 1.8, 8],
    ["tris(glycinate)", (k: string) => three(k, "Co", "", gly), 1.8, 20],
    ["tris(oxalate)", (k: string) => three(k, "Cr", "-3", ox), 1.8, 20],
  ] as const)("%s: each donor out on its spoke, the ligand's rings near regular, no two atoms on each other, in either hand and in none", async (_name, smiles, reach, bent) => {
    for (const mark of ["@OH1", "@OH2", ""]) {
      const m = await smilesDrawing(smiles(mark), MENO);
      expect(identityOfDrawn(m).text).toBe(identityText(smilesUnplaced(smiles(mark)).input));
      const { spokes, own, nearest, corners } = seen(m);
      for (const r of spokes) expect(r).toBeCloseTo(reach, 2);
      for (const l of own) expect(l).toBeCloseTo(1, 2);
      expect(nearest).toBeGreaterThan(0.95);
      expect(Math.max(...corners.map((t) => Math.abs(t - 120)))).toBeLessThan(bent);
    }
  });

  // (R at 5 and 5' of a bipyridine, or at 5 alone, points at the next ligand)
  const at5 = (R: string, other = R) => (n: number, m: number) => `[n]${n}7cc(${R})ccc7c7ccc(${other})c[n]7${m}`;
  it.each([
    ["methyl, clear with the bonds of bipyridine itself", at5("C"), 2],
    ["tert-butyl", at5("C(C)(C)C"), 2.5],
    ["a carboxylic acid", at5("C(=O)O"), 2.5],
    ["phenyl", at5("c8ccccc8"), 2.5],
    ["an ethyl ester at one ring alone, clear only further out", at5("C(=O)OCC", "[H]"), 2.75],
  ] as const)("tris(bipyridine) with groups at position 5 - %s: no two atoms on each other, the bonds to the metal no longer than that needs", async (_name, l, reach) => {
    for (const mark of ["@OH1", ""]) {
      const s = three(mark, "Ru", "+2", l);
      const m = await smilesDrawing(s, MENO);
      expect(identityOfDrawn(m).text).toBe(identityText(smilesUnplaced(s).input));
      const { spokes, own, nearest } = seen(m);
      for (const r of spokes) expect(r).toBeCloseTo(reach, 2);
      for (const b of own) expect(b).toBeCloseTo(1, 2);
      expect(nearest).toBeGreaterThan(0.9);
      const again = seen(await laidOut(m, MENO));
      expect(again.spokes[0]).toBeCloseTo(reach, 2);
      expect(again.nearest).toBeGreaterThan(0.9);
    }
  }, 60_000);

  // (a CF3 at position 5 of each ppy's pyridine, laid out written by its name and drawn out after)
  const fppy = (n: number, m: number) => `[n]${n}7cc(C(F)(F)F)ccc7c7c(F)cc(F)cc7${m}`;
  const dtbbpy = (n: number, m: number) => `[n]${n}7ccc(C(C)(C)C)cc7c7cc(C(C)(C)C)cc[n]7${m}`;
  it("counts a group written by name for its atoms: the two CF3 of [Ir(dF(CF3)ppy)2(dtbbpy)]+ stand clear of each other, and [Ir(ppy)2(dtbbpy)]+ stays as it was", async () => {
    const ir = (l: (n: number, m: number) => string) => smilesDrawing(three("", "Ir", "+", (n, k) => (n === 5 ? dtbbpy : l)(n, k)), MENO);
    const m = await ir(fppy);
    const cf3 = m.atoms.filter((a) => a.el === "C" && m.bonds.filter((b) => (b.a === a.id || b.b === a.id) && m.atoms.some((x) => x.el === "F" && (x.id === b.a || x.id === b.b))).length === 3);
    expect(cf3).toHaveLength(2);
    expect(Math.hypot(cf3[0].x - cf3[1].x, cf3[0].y - cf3[1].y) / NOMINAL_BOND_LENGTH).toBeGreaterThan(3);
    const { spokes, own, nearest } = seen(m);
    for (const r of spokes) expect(r).toBeCloseTo(2.5, 2);
    for (const b of own) expect(b).toBeCloseTo(1, 2);
    expect(nearest).toBeGreaterThan(0.9);
    for (const r of seen(await ir(ppy)).spokes) expect(r).toBeCloseTo(2, 2);
  }, 60_000);

  it("lengthens only the bonds of the ligands whose rings hold their donors: an acetylacetonate beside two of them stays as it was", async () => {
    const m = await smilesDrawing(`[Ru+]123456.${at5("C(C)(C)C")(1, 2)}.${at5("C(C)(C)C")(3, 4)}.${acac(5, 6)}`, MENO);
    const { spokes, nearest } = seen(m);
    expect(spokes.map((r) => Math.round(r * 100) / 100).sort()).toEqual([1.8, 1.8, 2.5, 2.5, 2.5, 2.5]);
    expect(nearest).toBeGreaterThan(0.9);
  }, 60_000);

  it("keeps the configuration of what it moves: tris(propane-1,2-diamine) and a chiral bipyridine", async () => {
    const pn = (n: number, m: number) => `[NH2]${n}C[C@@H](C)[NH2]${m}`;
    const chiral = (n: number, m: number) => `[n]${n}7ccc([C@H](F)Cl)cc7c7cccc[n]7${m}`;
    for (const s of [three("@OH1", "Co", "+3", pn), three("@OH2", "Co", "+3", pn), three("@OH1", "Ru", "+2", chiral)])
      expect(identityOfDrawn(await smilesDrawing(s, MENO)).text, s).toBe(identityText(smilesUnplaced(s).input));
  });
});

describe("an octahedron's hand the drawing does not show", () => {
  it("is said of a ligand holding all six donors, and of donors that could not be laid out as given: never dropped unsaid", async () => {
    const edta = await smilesDrawing("[Co@OH1-]123456.[N]17(CC[N]28CC(=O)O3)CC(=O)O4.C7C(=O)O5.C8C(=O)O6", MENO);
    expect(edta.unshown).toEqual(["The drawing shows which groups at its 1st atom, [Co@OH1-], are across, but not which of two mirror images it is."]);
    const dien = await smilesDrawing("[Co@OH1+3]123456.[NH2]1CC[NH]2CC[NH2]3.[NH2]4CC[NH]5CC[NH2]6", MENO);
    expect(dien.unshown).toEqual(["Its 1st atom, [Co@OH1+3], is marked with the arrangement of an octahedron, which the drawing does not show."]);
  });
});
