import { describe, expect, it } from "vitest";
import { readStructures } from "../../../../lib/io/structures";
import type { FrameRecords } from "../../../../lib/chem/entryRecords";
import { structureFileText } from "../fileActions";
import type { Molecule3D } from "../store/types";
import { asFrames } from "./asConformers";
import { readRecord, recordText } from "./copyPaste";
import { editedCopy, placesOf } from "./edit3d";
import { withoutAtoms } from "./withoutAtoms";

/** An atom's line of a file: a formaldehyde's, its place, occupancy and B factor as given. */
const line = (serial: number, name: string, el: string, x: number, occupancy: number, b: number) =>
  `HETATM${String(serial).padStart(5)}  ${name.padEnd(3)} FOR A   7    ${x.toFixed(3).padStart(8)}   0.000   0.000${occupancy.toFixed(2).padStart(6)}${b.toFixed(2).padStart(6)}          ${el.padStart(2)}`;
/** A file of a model for each of `bs`, the B factors its two atoms have in it. */
const text = (...bs: [number, number][]) =>
  bs.flatMap(([c, o], k) => [`MODEL     ${String(k + 1).padStart(4)}`, line(1, "C", "C", 0, 1, c), line(2, "O", "O", 1.2 + k / 100, k === 1 ? 0.5 : 1, o), "ENDMDL"]).join("\n") + "\nEND\n";
const opened = (name: string, of: string): Molecule3D => ({ id: 1, at: { x: 0, y: 0 }, ...readStructures("pdb", name, of).molecules3d![0] });

/** The occupancies and B factors a PDB file written of a molecule has, model by model. */
const written = (m: Molecule3D & { frame?: number }, frames: "all" | "shown") =>
  structureFileText({ atoms: [], bonds: [], molecules3d: [m] }, "/tmp/x.pdb", { frames })
    .split(/^ENDMDL.*$/m)
    .map((model) => model.split("\n").filter((l) => l.startsWith("HETATM")).map((l) => [Number(l.slice(54, 60)), Number(l.slice(60, 66))]))
    .filter((model) => model.length);
const saidOf = ({ altLocs, occupancies, tempFactors, models }: FrameRecords) => ({ altLocs, occupancies, tempFactors, models });

const THREE = text([10, 11], [20, 21], [30, 31]);
const EACH = [[[1, 10], [1, 11]], [[1, 20], [0.5, 21]], [[1, 30], [1, 31]]];

describe("what a PDB file says of its atoms in each of its models", () => {
  it("is written again of each model, or of the one shown", () => {
    const m = opened("three.pdb", THREE);
    expect(written(m, "all")).toEqual(EACH);
    expect([0, 1, 2].map((frame) => written({ ...m, frame }, "shown"))).toEqual(EACH.map((model) => [model]));
  });

  it("goes with an edited frame, which is a molecule of its own", () => {
    const m = opened("three.pdb", THREE);
    const copy = { id: 2, ...editedCopy(m, 1, placesOf(m, 1), undefined, { x: 0, y: 0 }) };
    expect(copy.fileResidues!.models).toBeUndefined();
    expect(written(copy, "all")).toEqual([EACH[1]]);
  });

  it("goes with each of several files taken as one molecule's frames - and is not known of one that gives none", () => {
    const [a, b] = [opened("a.pdb", text([10, 11], [20, 21])), opened("b.pdb", text([40, 41]))];
    const both = asFrames([{ name: "a.pdb", molecule: a }, { name: "b.pdb", molecule: b }]);
    expect(written(both, "all")).toEqual([EACH[0], EACH[1], [[1, 40], [1, 41]]]);
    expect(both.fileResidues!.entry!.blank).toBeUndefined();
    const { fileResidues: _, ...bare } = b;
    const some = asFrames([{ name: "a.pdb", molecule: a }, { name: "b.xyz", molecule: bare }]);
    expect(written(some, "all")).toEqual([EACH[0], EACH[1], [[1, 0], [1, 0]]]);
    expect(some.fileResidues!.entry!.blank).toBe(true);
  });

  it("is of the atoms that are left, in every model", () => {
    const m = withoutAtoms(opened("three.pdb", THREE), new Set([0]));
    expect(written(m, "all")).toEqual(EACH.map((model) => [model[1]]));
  });

  it("reads back from a copy and a saved workspace with its frames: of those that read, and as the first has it where it is not one for each", () => {
    const m = opened("three.pdb", THREE);
    const back = (of: Molecule3D) => readRecord(recordText({ atoms: [], bonds: [], molecules3d: [of] }))!;
    expect(saidOf(back(m).molecules3d![0].fileResidues!)).toEqual(saidOf(m.fileResidues!));
    // (its second frame damaged: the third's own with the third)
    const damaged = back({ ...m, frames: [[0, 0], m.frames![1]] });
    expect(written({ id: 1, ...damaged.molecules3d![0] }, "all")).toEqual([EACH[0], EACH[2]]);
    const short = back({ ...m, fileResidues: { ...m.fileResidues!, models: m.fileResidues!.models!.slice(1) } });
    expect(written({ id: 1, ...short.molecules3d![0] }, "all")).toEqual([EACH[0], EACH[0], EACH[0]]);
    expect(JSON.stringify(short.leftOut)).toContain("frameValues");
    expect(JSON.stringify(back(m).leftOut ?? null)).toBe("null");
  });
});
