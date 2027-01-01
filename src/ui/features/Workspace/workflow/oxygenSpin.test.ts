/** O2 in a step whose program is told a multiplicity (workflow/entriesMade `spinUnsaidWhy`). Known answers: its ground state is a triplet, singlet oxygen lies above it, and water, peroxide and superoxide with its charge given are none of this. */
import { describe, expect, it } from "vitest";
import type { SetEntry } from "./entries";
import { spinUnsaidWhy } from "./entriesMade";

const entry = (els: string[], bonds: [number, number, number][], more: Partial<SetEntry> = {}) => ({ atoms: els.map((el) => ({ el })), bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })), ...more }) as SetEntry;
const oxygen = entry(["O", "O"], [[0, 1, 2]]);

describe("O2 in a calculation", () => {
  it("is not run with no multiplicity given, alone or beside another molecule, its bond's order known or not", () => {
    for (const kind of ["optimise", "energy", "frequencies", "nci"] as const) expect(spinUnsaidWhy(kind, oxygen), kind).toMatch(/^O2 has two unpaired electrons/);
    expect(spinUnsaidWhy("energy", entry(["O", "O"], [[0, 1, 1]]))).toMatch(/Species step/);
    const beside = entry(["O", "H", "H", "O", "O"], [[0, 1, 1], [0, 2, 1], [3, 4, 2]]);
    for (const kind of ["energy", "conformers"] as const) expect(spinUnsaidWhy(kind, beside), kind).toMatch(/^O2/);
  });

  it("is run with one given, triplet or singlet; its conformers, one shape, and steps that need no spin, as it comes", () => {
    for (const multiplicity of [1, 3]) expect(spinUnsaidWhy("optimise", { ...oxygen, multiplicity })).toBeNull();
    for (const kind of ["conformers", "render", "energy-window"] as const) expect(spinUnsaidWhy(kind, oxygen), kind).toBeNull();
    const marked = entry(["O", "O"], [[0, 1, 1]]);
    marked.atoms[0].radical = "triplet";
    expect(spinUnsaidWhy("energy", marked)).toBeNull();
    for (const other of [entry(["O", "H", "H"], [[0, 1, 1], [0, 2, 1]]), entry(["O", "O", "H", "H"], [[0, 1, 1], [0, 2, 1], [1, 3, 1]]), entry(["C", "O", "O"], [[0, 1, 2], [0, 2, 2]])]) expect(spinUnsaidWhy("energy", other)).toBeNull();
    const superoxide = entry(["O", "O"], [[0, 1, 1]]);
    superoxide.atoms[0].charge = -1;
    expect(spinUnsaidWhy("energy", superoxide)).toBeNull();
  });

  it("superoxide by a charge given to the whole, its atoms unmarked, is a doublet by its count, and runs", () => {
    expect(spinUnsaidWhy("energy", { ...oxygen, charge: -1 })).toBeNull();
  });
});
