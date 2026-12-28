/**
 * The open places the page tells of (./isomers `openDeciding`): known answers on large molecules, where writing the stereoisomers
 * (`decidingOf`) gives up or takes minutes, and the same places as writing them finds wherever that counts.
 */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../layout/smilesInput";
import { decidesAny, decidingOf, openDeciding } from "./isomers";
import { placesOpen, type IdentityInput } from "./identity";

const input = (smiles: string) => smilesInput(smiles) as unknown as IdentityInput;
const SIDE: Record<string, string> = { A: "C", V: "C(C)C", L: "CC(C)C", F: "Cc1ccccc1", Y: "Cc1ccc(O)cc1", D: "CC(=O)O", E: "CCC(=O)O", R: "CCCNC(=N)N", S: "CO" };
/** A chain of `n` residues, `ALFYDERGSV` over and over; the residues of `open`, by their place, with no configuration given. */
const peptide = (n: number, open: (i: number) => boolean = () => false) =>
  `${Array.from({ length: n }, (_, i) => {
    const r = "ALFYDERGSV"[i % 10];
    return r === "G" ? "NCC(=O)" : `N${open(i) ? "C" : "[C@@H]"}(${SIDE[r]})C(=O)`;
  }).join("")}O`;
/** A branched ester of three arms, `g` generations. */
const branch = (g: number): string => (g ? `OC(=O)C(C)(C${branch(g - 1)})C${branch(g - 1)}` : "O");

describe("openDeciding: the open places of a structure of any size", () => {
  it.each([10, 30, 60, 200])("a peptide of %i residues with every centre given leaves none open", (n) => {
    expect(openDeciding(input(peptide(n)))).toEqual({ atoms: [], bonds: [], runs: [] });
    expect(decidesAny(input(peptide(n)))).toBe(false);
  });

  it("works the symmetry out in full where forty rings hang alike from a chain, each turned over by itself", () => {
    const g = input(`${"N[C@@H](CC1CCCCC1)C(=O)".repeat(40)}O`);
    const places = placesOpen(g);
    // (each ring looked at alone: the whole never asked)
    expect([places.open.length, places.complete, places.asks]).toEqual([0, true, 0]);
  });

  it("tells two long chains of one configuration on a carbinol carbon alike, the phenyl groups on them each turned over by itself", () => {
    const arm = `CC(=O)${"N[C@@H](Cc1ccccc1)C(=O)".repeat(12)}O`;
    const places = placesOpen(input(`OC(${arm})${arm}`));
    expect([places.open.length, places.complete]).toEqual([0, true]);
    // (one of them the other's mirror image: the carbon between is open)
    expect(openDeciding(input(`OC(${arm})${arm.replace(/@@/g, "@")}`))!.atoms).toEqual([1]);
  });

  it("counts the centres not given and no isopropyl's CH: one residue, and all fifty-four of sixty that have one", () => {
    expect(openDeciding(input(peptide(60, (i) => i === 11)))!.atoms).toHaveLength(1);
    const none = openDeciding(input(peptide(60, () => true)))!;
    expect([none.atoms.length, none.cut]).toEqual([54, undefined]);
    // (writing the ways gives up there: seventy-two candidates or more by shape)
    expect(decidingOf(input(peptide(60)))).toBeNull();
  });

  it("finds no centre in a branched ester of five generations, a polyether chain or a crown ether, and all 35 of a bare beta-cyclodextrin", () => {
    for (const smiles of [`CCC(C${branch(5)})(C${branch(5)})C${branch(5)}`, `O${"CCO".repeat(100)}`, "C1COCCOCCOCCOCCOCCO1"]) expect(openDeciding(input(smiles))).toEqual({ atoms: [], bonds: [], runs: [] });
    const sugar = (i: number): string => (i === 7 ? "%11" : `${i ? "O" : "O%11"}C1C(O)C(O)C(${sugar(i + 1)})C(CO)O1`).replace("(%11)", "%11");
    expect(openDeciding(input(sugar(0)))!.atoms).toHaveLength(35);
  });

  it("finds what writing the stereoisomers finds: rings, meso forms, alike arms, double bonds, axes, cages", () => {
    for (const smiles of [
      "CC(O)CC", "CC1CCCCC1", "CC1CCC(C)CC1", "CC(O)C(O)C(O)C", "C[C@H](O)C(O)[C@H](O)C", "C[C@H](O)C(O)[C@@H](O)C", "CC(C)C(O)C(C)C", "CCC(C)C(C(C)CC)C(C)CC",
      "CC(O)C(CC)(CC)C(O)C", "CC=CC", "CC(C)=CC", "CC=CC(O)C=CC", "CC=C=CC", "CC=C=C=CC", "CC1(C)C2CCC1(C)C(=O)C2", "C1C2CC3CC1CC(C2)C3", "C1CC2CCC1C2", "OP(=O)(OC)OCC", "CC1CC1C", "CCCC(CCC)C(O)C",
    ])
      expect([smiles, openDeciding(input(smiles))]).toEqual([smiles, decidingOf(input(smiles))]);
  });
});
