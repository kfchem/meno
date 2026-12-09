import { describe, expect, it } from "vitest";
import type { Atom, Bond, Model } from "../store/types";
import { drawnSmiles, drawnStereo, drawnWritten } from "./drawnSmiles";

// Drawings in a structure's own coordinates, y up, bonds about 1.5 long.
const at = (id: number, el: string, x: number, y: number, extra: Partial<Atom> = {}): Atom => ({ id, el, x, y, r: 0.9, ...extra }) as Atom;
const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1, extra: Partial<Bond> = {}): Bond => ({ id, a, b, order, ...extra });

/** CH3-CH2- with `label` typed on the atom after them. */
const ethylWith = (label: string): Model => ({
  atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, label, 2.6, 0)],
  bonds: [bond(4, 1, 2), bond(5, 2, 3)],
});

describe("a structure drawn, as Meno writes it as SMILES (drawnWritten)", () => {
  it("writes a label that stands for a group as the group's atoms, as the drawing's identity reads it", () => {
    // (ethanol, ethylbenzene, nitroethane - its nitro charge-separated, N+ and O- - tert-butyl propanoate and propanenitrile:
    //  the group a label names, bonded by the atom its bond comes into; Kekulé form, as every ring is written here)
    expect(drawnSmiles(ethylWith("OH"))).toBe("CCO");
    expect(drawnSmiles(ethylWith("Ph"))).toBe("CCC1=CC=CC=C1");
    expect(drawnSmiles(ethylWith("NO2"))).toBe("CC[N+](=O)[O-]");
    expect(drawnSmiles(ethylWith("Boc"))).toBe("CCC(=O)OC(C)(C)C");
    expect(drawnSmiles(ethylWith("CN"))).toBe("CCC#N");
  });

  it("writes a label that names no group - an R group, any other text - as *", () => {
    expect(drawnSmiles(ethylWith("R"))).toBe("CC*");
    expect(drawnSmiles(ethylWith("Xyz"))).toBe("CC*");
  });

  it("writes an atom mapped to a reaction's atom with its map number in its bracket, with its hydrogens", () => {
    // (ethanol, its CH3 mapped 1 and its OH 2: [CH3:1] and [OH:2], the CH2 between plain)
    const ethanol: Model = { atoms: [at(1, "C", 0, 0, { map: 1 }), at(2, "C", 1.3, 0.75), at(3, "O", 2.6, 0, { map: 2 })], bonds: [bond(4, 1, 2), bond(5, 2, 3)] };
    expect(drawnSmiles(ethanol)).toBe("[CH3:1]C[OH:2]");
  });

  it("leaves a hydrogen bond out: two waters drawn with one between them are two molecules", () => {
    // (H2O, its H drawn, bonded to that H by a hydrogen bond, then H2O: the hydrogen bond is no bond of either molecule - the
    //  first O keeps its two H, one drawn and one not, and the H drawn has one bond, to its own O)
    const dimer: Model = {
      atoms: [at(1, "O", 0, 0), at(2, "H", 1, 0), at(3, "O", 2.5, 0)],
      bonds: [bond(4, 1, 2), bond(5, 2, 3, 1, { hydrogen: true })],
    };
    expect(drawnSmiles(dimer)).toBe("O[H].O");
  });

  it("writes no configuration where the drawing's wedge states none, and says it is drawn", () => {
    // (a protonated amine, its N carrying an H and three groups, one wedged: the proton comes off and the N turns over - no
    //  configuration; nor at a plain amine's N with a wedge)
    const nitrogen = (charge: number): Model => ({
      atoms: [at(1, "N", 0, 0, charge ? { charge } : {}), at(2, "C", 0, 1.5), at(3, "C", 1.3, -0.75), at(4, "C", -1.3, -0.75), at(5, "C", 2.6, 0), at(6, "C", -2.6, 0), at(7, "C", -3.9, -0.75)],
      bonds: [bond(10, 1, 2, 1, { stereo: "up" }), bond(11, 1, 3), bond(12, 1, 4), bond(13, 3, 5), bond(14, 4, 6), bond(15, 6, 7)],
    });
    expect(drawnWritten(nitrogen(1))).toEqual({ smiles: "[NH+](C)(CC)CCC", left: true });
    expect(drawnWritten(nitrogen(0))).toEqual({ smiles: "N(C)(CC)CCC", left: true });
  });

  it("keeps a lone pair's centre that holds its configuration: a sulfoxide's S, an oxaziridine's N", () => {
    // (ethyl methyl sulfoxide, O up, CH3 lower right wedged toward the viewer, ethyl lower left: the lone pair behind. Seen from
    //  the O, written first, the lone pair, CH3 and ethyl go clockwise - @@; the CH3 hashed, its mirror image, @)
    const sulfoxide = (stereo: "up" | "down"): Model => ({
      atoms: [at(1, "S", 0, 0), at(2, "O", 0, 1.5), at(3, "C", 1.3, -0.75), at(4, "C", -1.3, -0.75), at(5, "C", -2.6, 0)],
      bonds: [bond(10, 1, 2, 2), bond(11, 1, 3, 1, { stereo }), bond(12, 1, 4), bond(13, 4, 5)],
    });
    expect(drawnWritten(sulfoxide("up"))).toEqual({ smiles: "O=[S@@](C)CC", left: false });
    expect(drawnSmiles(sulfoxide("down"))).toBe("O=[S@](C)CC");
    // (2,3,3-trimethyloxaziridine, the N's methyl wedged: the ring holds the N from turning over - kept; its mirror image the other mark)
    const oxaziridine = (stereo: "up" | "down"): Model => ({
      atoms: [at(1, "N", 0, 0), at(2, "O", 0.75, 1.3), at(3, "C", 1.5, 0), at(4, "C", -1.4, -0.5), at(5, "C", 2.9, 0.5), at(6, "C", 1.5, -1.5)],
      bonds: [bond(10, 1, 2), bond(11, 2, 3), bond(12, 3, 1), bond(13, 1, 4, 1, { stereo }), bond(14, 3, 5), bond(15, 3, 6)],
    });
    expect(drawnWritten(oxaziridine("up"))).toEqual({ smiles: "O1[N@@](C1(C)C)C", left: false });
    expect(drawnSmiles(oxaziridine("down"))).toBe("O1[N@](C1(C)C)C");
  });

  it("reads a hashed wedge between two centres at its narrow end, and a hashed plain line as stating nothing", () => {
    // (2-chloro-3-fluorobutane, the C2-C3 bond hashed, narrow at C2: it says C2's configuration - C3 is behind it - and nothing
    //  of C3, which has no mark of its own; drawn as a hashed line with no narrow end, it states neither)
    const butane = (extra: Partial<Bond>): Model => ({
      atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "C", 2.6, 0), at(4, "C", 3.9, 0.75), at(5, "Cl", 1.3, 2.25), at(6, "F", 2.6, -1.5)],
      bonds: [bond(7, 1, 2), bond(8, 2, 3, 1, extra), bond(9, 3, 4), bond(10, 2, 5), bond(11, 3, 6)],
    });
    expect(drawnSmiles(butane({ stereo: "down", narrow: 2 }))).toBe("C[C@@H](C(C)F)Cl");
    expect(drawnSmiles(butane({ stereo: "up", narrow: 2 }))).toBe("C[C@H](C(C)F)Cl");
    expect(drawnSmiles(butane({ display: "hashed" }))).toBe("CC(C(C)F)Cl");
    expect(drawnStereo(butane({ display: "hashed" }))).toBe(false);
  });
});
