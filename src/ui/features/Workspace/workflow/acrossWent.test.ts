import { describe, expect, it } from "vitest";
import type { Molecule3D } from "../store/types";
import { setEntries } from "./entries";
import { acrossWent, conformersWorked, isFailure, workedOf } from "./programs";

// A step hands on no conformer and no optimised geometry that is another compound at a metal than the one that went, unsaid
// (docs/WORKFLOWS.md, *Donors across at a metal*): the entry's own donors across, read from its places, and each geometry that
// comes back read against them by the same check the page's 3D structures are (lib/chem/metalHolds `keptMade`). A square-planar
// MA2B2 has two arrangements, cis and trans.

const AXIS: Record<string, number[]> = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+y": [0, 1, 0], "-y": [0, -1, 0] };
const frameOf = (axes: string[]) => [0, 0, 0, ...axes.flatMap((a, k) => AXIS[a].map((v) => v * (k < 2 ? 2.22 : 1.94)))];
const TRANS = frameOf(["+x", "-x", "+y", "-y"]);
const CIS = frameOf(["+x", "+y", "-x", "-y"]);
const ELS = ["Pt", "Cl", "Cl", "N", "N"];

/** [PtCl2(NH3)2]'s heavy atoms in 3D at `xyz`, as a conformer set of one. */
function platin(xyz: number[]): Molecule3D {
  return {
    id: 1,
    at: { x: 0, y: 0 },
    atoms: ELS.map((el, i) => ({ el, x: xyz[3 * i], y: xyz[3 * i + 1], z: xyz[3 * i + 2] })),
    bonds: [1, 2, 3, 4].map((k) => ({ a1: 0, a2: k, order: 1 })),
    energies: [-1],
    conformerSet: true,
  } as Molecule3D;
}
const entryOf = (xyz: number[]) => setEntries([platin(xyz)], "conformers")[0];
const out = (frames: number[][]) => ({ schema: 1, program: "search", atoms: ELS, frames, energies: frames.map((_, k) => -1 + k * 1e-3) });

describe("the donors across at a metal of what a step was given", () => {
  it("are read from its own places", () => {
    expect(acrossWent(entryOf(TRANS)).map((x) => x.metal)).toEqual([0]);
  });

  it("a conformer search's conformer with other donors across is set aside, said where", () => {
    const found = conformersWorked(entryOf(TRANS), out([TRANS, CIS]), ["search"]);
    expect(isFailure(found)).toBe(false);
    const worked = found as Exclude<typeof found, { kind: string; why: string }>;
    expect(worked).toHaveLength(1);
    expect(worked[0].keep?.made?.how).toContainEqual({ label: "Set aside", text: "1 of 2: other donors across at Pt1" });
  });

  it("a search whose every conformer is another compound hands on none, saying why", () => {
    expect(conformersWorked(entryOf(TRANS), out([CIS, CIS]), ["search"])).toEqual({ kind: "no-geometry", why: "every structure made of it came out with other donors across at Pt1" });
  });

  it("an optimisation that ended at another compound fails, said where; one that kept it is handed on", () => {
    expect(workedOf("optimise", entryOf(TRANS), { ...out([CIS]), optimised: true }, ["search"])).toEqual({ kind: "failed", why: "It came back as another compound: other donors across at Pt1" });
    expect(isFailure(workedOf("optimise", entryOf(TRANS), { ...out([TRANS]), optimised: true }, ["search"]))).toBe(false);
  });
});
