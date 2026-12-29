// Files that give their atoms places in 3D are read with nothing of the drawing's readers, the SMILES reader or the layout engine
// reached (./structures3d; docs/ARCHITECTURE.md): a page that only shows molecules in 3D carries none of them.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { reached, shellOrStore } from "../../testing/importsReached";
import { measured } from "../../testing/timeouts";
import { readStructures } from "./structures";
import { readCtRecords, readPdbStructures, readXyzStructures } from "./structures3d";

const sample = (file: string) => readFileSync(`src/samples/${file}`, "utf8");

/** The layout engine; what reads or writes SMILES; what reads a file into a drawing; a store and the shell. */
const APART = (module: string) =>
  shellOrStore(module) || /^lib\/layout\/|smiles|^utils\/importers\.ts$|^lib\/chem\/layout2d\.ts$|^lib\/io\/(structures|ctfiles|unplaced)\.ts$/i.test(module);

it("reading a file with places in 3D reaches no layout engine, no SMILES reader and none of the drawing's readers", () => {
  const { apart, modules, lost } = reached("lib/io/structures3d.ts", APART);
  expect(apart).toEqual([]);
  expect(lost).toEqual([]);
  expect(modules).toEqual(expect.arrayContaining(["lib/io/ctRecords.ts", "lib/chem/pdb.ts", "utils/structureParsers.ts"]));
}, measured(1_500));

it("is told from the reader of every kind, which reaches the layout engine and the drawing's readers", () => {
  const { apart } = reached("lib/io/structures.ts", APART);
  expect(apart.map((way) => way.split(" > ").pop())).toEqual(expect.arrayContaining(["lib/layout/engine.ts", "utils/importers.ts"]));
}, measured(1_500));

it("reads a PDB, an XYZ and an SD file's molecules as the reader of every kind does", () => {
  const pdb = sample("cholesterol.pdb");
  expect(readPdbStructures("c.pdb", pdb)).toEqual(readStructures("pdb", "c.pdb", pdb));
  const xyz = sample("cholesterol.xyz");
  const none = { energies: [], steps: [] };
  expect(readXyzStructures("c.xyz", xyz, none)).toEqual(readStructures("xyz", "c.xyz", xyz, none));
  const sdf = sample("cholesterol.sdf");
  const records = readCtRecords("sdf", "c.sdf", sdf);
  expect(records.molecules3d).toEqual(readStructures("sdf", "c.sdf", sdf).molecules3d ?? []);
  // (cholesterol, C27H46O: 28 atoms without its H, 74 with)
  expect(readXyzStructures("c.xyz", xyz, none).molecules3d![0].atoms).toHaveLength(74);
});

it("says which records of an SD file are drawn flat: they are no molecules in 3D", () => {
  const block = (z: string) => ["", "", "", "  2  1  0  0  0  0  0  0  0  0999 V2000", "    0.0000    0.0000    0.0000 C   0  0", `    1.5000    0.0000    ${z} O   0  0`, "  1  2  1  0", "M  END", "$$$$", ""].join("\n");
  const records = readCtRecords("sdf", "two.sdf", block("0.0000") + block("0.9000"));
  expect(records.flatAt).toEqual([0]);
  expect(records.molecules3d.map((m) => m.atoms.map((a) => a.z))).toEqual([[0, 0.9]]);
});
