import { describe, expect, it } from "vitest";
import { covalentLength, keptMade, madeChecks, metalHolds, metalHoldsOf, type HoldsAtom, type HoldsBond } from "./metalHolds";

// A 3D structure made from a drawing is the compound drawn at a metal too: the donors across from each other at a square-planar or
// an octahedral metal, as the drawing gives them, travel with the holds, and a conformer that came out with other donors across -
// another compound - is set aside and said (docs/WORKSPACE.md, *Donors across at a metal*). Counted from the geometry first: a
// square-planar MA2B2 has two arrangements (cis, trans), an octahedral MA4B2 two (cis, trans), an MA3B3 two (fac, mer).

const deg = Math.PI / 180;
/** A unit direction at `theta` round the z axis, `tilt` out of the xy plane (degrees). */
const dir = (theta: number, tilt = 0): [number, number, number] => [Math.cos(theta * deg) * Math.cos(tilt * deg), Math.sin(theta * deg) * Math.cos(tilt * deg), Math.sin(tilt * deg)];
const AXES: Record<string, [number, number, number]> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0], "+z": [0, 0, 1], "-z": [0, 0, -1] };

/** A metal (atom 0) with donors `els`, bonded to it alone. */
function complex(metal: string, els: string[]): { atoms: HoldsAtom[]; bonds: HoldsBond[] } {
  return { atoms: [{ el: metal, charge: 0 }, ...els.map((el) => ({ el, charge: 0 }))], bonds: els.map((_, k) => ({ a: 0, b: k + 1, order: 1 })) };
}
/** A frame of the metal at the origin and each donor along its direction, at its covalent length times `stretch`. */
function frameOf(g: { atoms: HoldsAtom[] }, dirs: (readonly number[])[], stretch: number[] = []): number[] {
  return [0, 0, 0, ...dirs.flatMap((d, k) => d.map((x) => x * covalentLength(g.atoms[0].el, g.atoms[k + 1].el, 1)! * (stretch[k] ?? 1)))];
}
/** What the checks keep of `frames`, `across` given as the drawing's pairs. */
function kept(g: { atoms: HoldsAtom[]; bonds: HoldsBond[] }, across: { metal: number; pairs: [number, number][] }[], frames: number[][]) {
  const holds = metalHolds(g.atoms, g.bonds, across);
  const made: { atoms: HoldsAtom[]; frames: number[][]; energies: number[]; how?: { label: string; text: string }[] } = { atoms: g.atoms, frames, energies: frames.map((_, k) => -1 + k * 1e-3) };
  return keptMade(made, madeChecks(g.atoms, g.bonds, holds));
}

// [PtCl2(NH3)2], its ammines drawn as N: Pt 0, Cl 1 and 2, N 3 and 4
const pt = complex("Pt", ["Cl", "Cl", "N", "N"]);
const TRANS_PT = [{ metal: 0, pairs: [[1, 2], [3, 4]] as [number, number][] }];
const CIS_PT = [{ metal: 0, pairs: [[1, 3], [2, 4]] as [number, number][] }];
const transFrame = frameOf(pt, [AXES["+x"], AXES["-x"], AXES["+y"], AXES["-y"]]);
const cisFrame = frameOf(pt, [AXES["+x"], AXES["+y"], AXES["-x"], AXES["-y"]]);
// (cis still, each Cl across from the other N: the same compound, its alike donors the other way round)
const cisOtherWay = frameOf(pt, [AXES["+x"], AXES["+y"], AXES["-y"], AXES["-x"]]);

describe("the donors across at a metal, as the drawing gives them, sent with the holds", () => {
  it("are in the holds, by atom from 0 as the MOL block numbers them; none where none is given", () => {
    expect(metalHolds(pt.atoms, pt.bonds, TRANS_PT)?.across).toEqual([{ metal: 0, pairs: [[1, 2], [3, 4]] }]);
    expect(metalHolds(co.atoms, co.bonds, TRANS_CO)?.across).toEqual(TRANS_CO);
    expect(metalHolds(pt.atoms, pt.bonds)?.across).toEqual([]);
  });

  it("are left out where they name a metal or a donor the structure does not have bonded so", () => {
    expect(metalHolds(pt.atoms, pt.bonds, [{ metal: 1, pairs: [[0, 2], [3, 4]] }])?.across).toEqual([]);
    expect(metalHolds(pt.atoms, pt.bonds, [{ metal: 0, pairs: [[1, 2], [3, 9]] }])?.across).toEqual([]);
  });

  it("are read from a MOL block's holds with the pairs given", () => {
    const mol = ["", "  made up", "", "  5  4  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 Pt  0  0  0  0  0  0  0  0  0  0  0  0", "   -1.0000    1.0000    0.0000 Cl  0  0  0  0  0  0  0  0  0  0  0  0", "    1.0000   -1.0000    0.0000 Cl  0  0  0  0  0  0  0  0  0  0  0  0", "    1.0000    1.0000    0.0000 N   0  0  0  0  0  0  0  0  0  0  0  0", "   -1.0000   -1.0000    0.0000 N   0  0  0  0  0  0  0  0  0  0  0  0", "  1  2  1  0", "  1  3  1  0", "  1  4  1  0", "  1  5  1  0", "M  END", ""].join("\n");
    expect(metalHoldsOf(mol, TRANS_PT)?.across).toEqual(TRANS_PT);
    expect(metalHoldsOf(mol)?.across).toEqual([]);
  });
});

describe("a square-planar MA2B2 made in 3D: two arrangements", () => {
  it("drawn trans: a cis conformer is set aside and said; the trans one kept", () => {
    const c = kept(pt, TRANS_PT, [transFrame, cisFrame]);
    expect(c.frames).toEqual([transFrame]);
    expect(c.energies).toHaveLength(1);
    expect(c.how).toEqual([{ label: "Set aside", text: "1 of 2: other donors across at Pt1" }]);
  });

  it("drawn trans, and every one came out cis: refused, saying where", () => {
    expect(() => kept(pt, TRANS_PT, [cisFrame, cisOtherWay])).toThrow("every structure made of it came out with other donors across at Pt1");
  });

  it("drawn cis: a trans conformer set aside; cis ones kept, whichever Cl lies across from whichever N", () => {
    const c = kept(pt, CIS_PT, [cisFrame, cisOtherWay, transFrame]);
    expect(c.frames).toEqual([cisFrame, cisOtherWay]);
    expect(c.how).toEqual([{ label: "Set aside", text: "1 of 3: other donors across at Pt1" }]);
  });

  it("keeps the compound drawn however its square came out bent: a trans pair well off 180, a puckered square", () => {
    // (Cl-Pt-Cl at 155)
    const bent = frameOf(pt, [dir(0), dir(155), dir(77), dir(-103)]);
    // (each donor 10 degrees out of the plane, in turn up and down: trans pairs at 160)
    const puckered = frameOf(pt, [dir(0, 10), dir(180, 10), dir(90, -10), dir(270, -10)]);
    const c = kept(pt, TRANS_PT, [transFrame, bent, puckered]);
    expect(c.frames).toHaveLength(3);
    expect(c.how ?? []).toEqual([]);
  });

  it("keeps a conformer whose shape says no pairing: a square folded far towards a tetrahedron, never guessed", () => {
    // (each donor 30 degrees out of the plane: no two of them at 150 or more)
    const folded = frameOf(pt, [dir(0, 30), dir(90, -30), dir(180, 30), dir(270, -30)]);
    const c = kept(pt, TRANS_PT, [folded]);
    expect(c.frames).toEqual([folded]);
  });

  it("sets nothing aside at a metal whose arrangement is not given, nor at a tetrahedral four-donor metal", () => {
    expect(kept(pt, [], [cisFrame, transFrame]).frames).toHaveLength(2);
    const ni = complex("Ni", ["Cl", "Cl", "P", "P"]);
    const tetra = frameOf(ni, [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]].map((v) => v.map((x) => x / Math.sqrt(3))));
    expect(kept(ni, [{ metal: 0, pairs: [[1, 2], [3, 4]] }], [tetra]).frames).toEqual([tetra]);
  });
});

// [CoCl2(NH3)4]+ as its donors: Co 0, Cl 1 and 2, N 3 to 6
const co = complex("Co", ["Cl", "Cl", "N", "N", "N", "N"]);
const TRANS_CO = [{ metal: 0, pairs: [[1, 2], [3, 4], [5, 6]] as [number, number][] }];
const transCo = frameOf(co, ["+x", "-x", "+y", "-y", "+z", "-z"].map((a) => AXES[a]));
const cisCo = frameOf(co, ["+x", "+y", "-x", "-y", "+z", "-z"].map((a) => AXES[a]));

describe("an octahedral MA4B2 made in 3D: two arrangements", () => {
  it("drawn trans: a cis conformer set aside and said", () => {
    const c = kept(co, TRANS_CO, [cisCo, transCo]);
    expect(c.frames).toEqual([transCo]);
    expect(c.how).toEqual([{ label: "Set aside", text: "1 of 2: other donors across at Co1" }]);
  });

  it("drawn cis: the trans one set aside, a cis one kept whichever N lies across from each Cl", () => {
    const cis = [{ metal: 0, pairs: [[1, 5], [2, 6], [3, 4]] as [number, number][] }];
    expect(kept(co, cis, [cisCo, transCo]).frames).toEqual([cisCo]);
  });

  it("keeps the trans compound with one long axis, and with a chelate's small bite", () => {
    const long = frameOf(co, ["+x", "-x", "+y", "-y", "+z", "-z"].map((a) => AXES[a]), [1.12, 1.12]);
    // (two N 80 degrees apart, as a five-ring chelate holds them; each still near across from another)
    const bite = frameOf(co, [AXES["+z"], AXES["-z"], dir(-5), dir(170), dir(75), dir(255)]);
    expect(kept(co, TRANS_CO, [transCo, long, bite]).frames).toHaveLength(3);
  });
});

// [CoCl3(NH3)3]: Co 0, Cl 1 to 3, N 4 to 6
const co3 = complex("Co", ["Cl", "Cl", "Cl", "N", "N", "N"]);
const merCo = frameOf(co3, ["+x", "-x", "+y", "-y", "+z", "-z"].map((a) => AXES[a]));
// (mer still: Cl 1 across from Cl 3, Cl 2 from an N)
const merOtherWay = frameOf(co3, ["+x", "+y", "-x", "-y", "+z", "-z"].map((a) => AXES[a]));
const facCo = frameOf(co3, ["+x", "+y", "+z", "-x", "-y", "-z"].map((a) => AXES[a]));

describe("an octahedral MA3B3 made in 3D: two arrangements", () => {
  it("drawn mer: a fac conformer set aside; mer ones kept, whichever Cl are the two across", () => {
    const mer = [{ metal: 0, pairs: [[1, 2], [3, 4], [5, 6]] as [number, number][] }];
    const c = kept(co3, mer, [merCo, facCo, merOtherWay]);
    expect(c.frames).toEqual([merCo, merOtherWay]);
    expect(c.how).toEqual([{ label: "Set aside", text: "1 of 3: other donors across at Co1" }]);
  });

  it("drawn fac: a mer conformer set aside, and none left refused", () => {
    const fac = [{ metal: 0, pairs: [[1, 4], [2, 5], [3, 6]] as [number, number][] }];
    expect(kept(co3, fac, [facCo, merCo]).frames).toEqual([facCo]);
    expect(() => kept(co3, fac, [merCo, merOtherWay])).toThrow("every structure made of it came out with other donors across at Co1");
  });
});
