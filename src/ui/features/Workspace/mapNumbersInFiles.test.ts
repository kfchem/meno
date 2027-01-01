/**
 * Atom numbers in files (docs/FILE-IO.md, *Atom numbers in files*): a
 * molecule is written in its own order, always - a map never reorders its
 * rows - and each mapped atom's map number goes in the format's own field
 * for it: a molfile's and an SD file's atom-atom mapping column (V2000's
 * mmm, V3000's aamap), in 3D as in 2D, an RXN file's, a SMILES's atom
 * class; an XYZ file has none, and gets none. *Export reaction in 3D*
 * writes in map order, on purpose, as before. Meno's own readers read the
 * numbers back. The molecules, their places and their numbers are made up.
 */
import { describe, expect, it } from "vitest";
import { readStructures } from "../../../lib/io/structures";
import { readMolfile, readSDfile } from "../../../lib/chem/ctfile";
import { readSmiles } from "../../../lib/chem/smiles";
import { writeMolfile3d } from "../../../lib/chem/molWriter";
import { xyzFileText } from "./fileActions";
import { structureFileText } from "./exportMade";
import { clipItems } from "./utils/copyPaste";
import { mappedPairSdf } from "./chem/atomMap";
import { drawnSmiles } from "./chem/drawnSmiles";
import type { ArrowAtomMap, Drawn, Model, Molecule3D } from "./store/types";

/** Iodoethane in 3D in its own order - C, C, I, then its five hydrogens - as a file or its making gives it. */
const IODOETHANE = [
  { el: "C", x: -1.5, y: 0.1, z: 0 },
  { el: "C", x: 0, y: 0.1, z: 0 },
  { el: "I", x: 0.78, y: 2.1, z: 0 },
  { el: "H", x: -1.88, y: -0.92, z: 0 },
  { el: "H", x: -1.88, y: 0.61, z: 0.88 },
  { el: "H", x: -1.88, y: 0.61, z: -0.88 },
  { el: "H", x: 0.36, y: -0.41, z: 0.89 },
  { el: "H", x: 0.36, y: -0.41, z: -0.89 },
];
const BONDS = [
  { a1: 0, a2: 1, order: 1 },
  { a1: 1, a2: 2, order: 1 },
  { a1: 0, a2: 3, order: 1 },
  { a1: 0, a2: 4, order: 1 },
  { a1: 0, a2: 5, order: 1 },
  { a1: 1, a2: 6, order: 1 },
  { a1: 1, a2: 7, order: 1 },
];
/** Its map numbers in a reaction's map, by its own order: 8, 9 and 10 on C, C and I, as the design's known answer has them; its hydrogens', made up. */
const MAP = [8, 9, 10, 21, 22, 23, 24, 25];
/** A conformer of it whose methyl turned a third of a turn: its first two methyl hydrogens each in the other's place, their numbers with them. */
const MAP_TURNED = [8, 9, 10, 22, 21, 23, 24, 25];
const TURNED = IODOETHANE.flatMap((a, i) => (i === 3 ? [IODOETHANE[4].x, IODOETHANE[4].y, IODOETHANE[4].z] : i === 4 ? [IODOETHANE[3].x, IODOETHANE[3].y, IODOETHANE[3].z] : [a.x, a.y, a.z + 0.01]));

/** Iodoethane as the page holds it, its map numbers on its atoms where `map` is given, and `extra`. */
const iodoethane = (map: readonly number[] | null, extra: Partial<Molecule3D> = {}): Omit<Molecule3D, "id"> => ({
  at: { x: 0, y: 0 },
  name: "iodoethane.sdf",
  atoms: IODOETHANE.map((a, i) => (map ? { ...a, map: map[i] } : { ...a })),
  bonds: BONDS,
  ...extra,
});
const page = (...ms: Omit<Molecule3D, "id">[]) => ({ atoms: [], bonds: [], arrows: [], pluses: [], molecules3d: ms }) as unknown as Drawn;

/** A V2000 atom block's lines of a molfile's text: each atom's symbol and its mapping number, mmm (columns 61 to 63). */
const v2000Atoms = (text: string) =>
  text
    .split("\n")
    .filter((l) => /^\s*-?\d+\.\d{4}\s*-?\d+\.\d{4}\s*-?\d+\.\d{4} [A-Z]/.test(l))
    .map((l) => ({ el: l.slice(31, 34).trim(), map: Number(l.slice(60, 63)) }));
/** A V3000 atom block's entries: each atom's symbol and its mapping number, aamap (the field after z). */
const v3000Atoms = (text: string) =>
  text
    .split("\n")
    .filter((l) => /^M {2}V30 \d+ [A-Z][a-z]? /.test(l))
    .map((l) => l.split(/\s+/))
    .map((f) => ({ el: f[3], map: Number(f[7]) }));
const symbols = IODOETHANE.map((a) => a.el);

describe("a molecule in 3D's map numbers in an SD file", () => {
  it("writes iodoethane in its own order - C, C, I, then its hydrogens - with 8, 9 and 10 in the mapping column; unmapped, the same lines with zeros there", () => {
    const mapped = structureFileText(page(iodoethane(MAP)), "/x/w.sdf");
    const plain = structureFileText(page(iodoethane(null)), "/x/w.sdf");
    expect(v2000Atoms(mapped)).toEqual(symbols.map((el, i) => ({ el, map: MAP[i] })));
    expect(v2000Atoms(plain)).toEqual(symbols.map((el) => ({ el, map: 0 })));
    // (nothing else of the file differs: the mapping column alone)
    const zeroed = mapped
      .split("\n")
      .map((l) => (/^\s*-?\d+\.\d{4}\s*-?\d+\.\d{4}\s*-?\d+\.\d{4} [A-Z]/.test(l) ? l.slice(0, 60) + "  0" + l.slice(63) : l))
      .join("\n");
    expect(zeroed).toBe(plain);
  });

  it("never reorders a molecule whose map numbers run the other way: ethanol made from OCC, mapped onto CCO, is O, C, C with 3, 2 and 1", () => {
    // (its own order O, C, C, then its six hydrogens; the map numbers the carbons first, as CCO's drawing has them)
    const ethanol = {
      at: { x: 0, y: 0 },
      atoms: [
        { el: "O", x: 1.2, y: 0.4, z: 0, map: 3 },
        { el: "C", x: 0, y: 0.6, z: 0, map: 2 },
        { el: "C", x: -1.2, y: -0.3, z: 0, map: 1 },
        ...[4, 5, 6, 7, 8, 9].map((n, k) => ({ el: "H", x: k, y: -1, z: 0.5, map: n })),
      ],
      bonds: [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
        ...[3, 4, 5, 6, 7, 8].map((h, k) => ({ a1: k === 0 ? 0 : k < 3 ? 1 : 2, a2: h, order: 1 })),
      ],
    } as Omit<Molecule3D, "id">;
    const text = structureFileText(page(ethanol), "/x/w.sdf");
    expect(v2000Atoms(text).slice(0, 3)).toEqual([
      { el: "O", map: 3 },
      { el: "C", map: 2 },
      { el: "C", map: 1 },
    ]);
    // (its bonds as they were: O-C first, by its own atoms 1 and 2)
    expect(readSDfile(text)[0].bonds.slice(0, 2).map((b) => [b.a1, b.a2])).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it("is read back by Meno: the same atoms in the same order, each with its map number, in V2000 and in V3000", () => {
    for (const version of ["V2000", "V3000"] as const) {
      const text = structureFileText(page(iodoethane(MAP)), "/x/w.sdf", { version });
      if (version === "V3000") expect(v3000Atoms(text)).toEqual(symbols.map((el, i) => ({ el, map: MAP[i] })));
      const back = readStructures("sdf", "w.sdf", text).molecules3d!;
      expect(back.length, version).toBe(1);
      expect(back[0].atoms.map((a) => a.el), version).toEqual(symbols);
      expect(back[0].atoms.map((a) => a.map), version).toEqual(MAP);
      expect(back[0].atoms.map((a) => [a.x, a.y, a.z]), version).toEqual(IODOETHANE.map((a) => [a.x, a.y, a.z]));
    }
  });

  it("writes each conformer with its own numbers - two alike hydrogens swapped with their places - and reads each back", () => {
    const m = iodoethane(MAP, { frames: [TURNED], mapFrames: [MAP_TURNED] });
    const all = structureFileText(page(m), "/x/w.sdf", { frames: "all" });
    const records = readSDfile(all);
    expect(records.length).toBe(2);
    expect(records.map((r) => r.atoms.map((a) => a.map))).toEqual([MAP, MAP_TURNED]);
    expect(readStructures("sdf", "w.sdf", all).molecules3d!.map((r) => r.atoms.map((a) => a.map))).toEqual([MAP, MAP_TURNED]);
    // (the frame shown, alone: its own numbers)
    expect(v2000Atoms(structureFileText(page({ ...m, frame: 1 } as Omit<Molecule3D, "id">), "/x/w.sdf")).map((a) => a.map)).toEqual(MAP_TURNED);
    // (a conformer whose numbering was not resolved: none in its record, never the first frame's)
    const unresolved = readSDfile(structureFileText(page(iodoethane(MAP, { frames: [TURNED], mapFrames: [null] })), "/x/w.sdf", { frames: "all" }));
    expect(unresolved.map((r) => r.atoms.map((a) => a.map ?? 0))).toEqual([MAP, MAP.map(() => 0)]);
  });

  it("writes a map number past 999, which V2000's three columns cannot hold, in V3000, and reads it back", () => {
    const big = MAP.map((n) => n + 1000);
    const text = structureFileText(page(iodoethane(big)), "/x/w.sdf");
    expect(text).toContain("M  V30 BEGIN CTAB");
    expect(readStructures("sdf", "w.sdf", text).molecules3d![0].atoms.map((a) => a.map)).toEqual(big);
    // (999 still fits V2000: the hydrogen numbered 25 above, 999 here)
    expect(structureFileText(page(iodoethane(MAP.map((n) => n + 974))), "/x/w.sdf")).not.toContain("M  V30");
  });

  it("writes a skeleton's map numbers too, its valences stated as before", () => {
    // (its hydrogens not there: C, C, I alone)
    const skeleton = { at: { x: 0, y: 0 }, atoms: IODOETHANE.slice(0, 3).map((a, i) => ({ ...a, map: MAP[i] })), bonds: BONDS.slice(0, 2) } as Omit<Molecule3D, "id">;
    const back = readSDfile(structureFileText(page(skeleton), "/x/w.sdf"))[0];
    expect(back.atoms.map((a) => a.map)).toEqual([8, 9, 10]);
    expect(back.atoms.map((a) => a.valence)).toEqual([1, 2, 1]);
  });
});

describe("the mapping field as the writer fills it", () => {
  it("holds a whole number from 1, and 0 for anything else an atom carries there", () => {
    const atoms = [3, 0, -2, 2.5, Number.NaN].map((map, i) => ({ el: "C", x: i, y: 0, z: 0, map }));
    const bonds = [0, 1, 2, 3].map((i) => ({ a1: i, a2: i + 1, order: 1 }));
    expect(v2000Atoms(writeMolfile3d(atoms, bonds)).map((a) => a.map)).toEqual([3, 0, 0, 0, 0]);
    expect(v3000Atoms(writeMolfile3d(atoms, bonds, { version: "V3000" })).map((a) => a.map)).toEqual([3, 0, 0, 0, 0]);
  });
});

describe("a molecule in 3D copied as a molfile", () => {
  it("carries each atom's map number in the frame it shows, in its own order, and is read back with them", () => {
    const items = clipItems({ atoms: [], bonds: [], molecules3d: [iodoethane(MAP, { frames: [TURNED], mapFrames: [MAP_TURNED], frame: 1 } as Partial<Molecule3D>)] } as unknown as Drawn);
    const mol = items.find((x) => x.flavor === "mol")!.text!;
    const back = readMolfile(mol)!;
    expect(back.atoms.map((a) => a.symbol)).toEqual(symbols);
    expect(back.atoms.map((a) => a.map)).toEqual(MAP_TURNED);
  });
});

describe("an XYZ file has no field for map numbers", () => {
  it("writes a mapped molecule exactly as the same molecule unmapped", () => {
    expect(xyzFileText([iodoethane(MAP)], "w")).toBe(xyzFileText([iodoethane(null)], "w"));
  });
});

describe("a drawing's map numbers, in a MOL file and a SMILES", () => {
  // ethanol drawn, its atoms numbered 1, 2 and 3 by a map
  const drawn: Model = {
    atoms: [
      { id: 1, x: 0, y: 0, el: "C", map: 1 },
      { id: 2, x: 1.3, y: 0.75, el: "C", map: 2 },
      { id: 3, x: 2.6, y: 0, el: "O", map: 3 },
    ],
    bonds: [
      { id: 1, a: 1, b: 2, order: 1, stereo: "none" },
      { id: 2, a: 2, b: 3, order: 1, stereo: "none" },
    ],
  } as unknown as Model;

  it("writes them in the MOL file's mapping column, and Meno reads them back onto the drawing", () => {
    const text = structureFileText({ ...drawn, arrows: [], pluses: [] } as unknown as Drawn, "/x/e.mol");
    expect(v2000Atoms(text)).toEqual([
      { el: "C", map: 1 },
      { el: "C", map: 2 },
      { el: "O", map: 3 },
    ]);
    expect(readStructures("mol", "e.mol", text).model.atoms.map((a) => [a.el, a.map])).toEqual([
      ["C", 1],
      ["C", 2],
      ["O", 3],
    ]);
  });

  it("writes them as the SMILES's atom classes, which Meno's SMILES reader reads back", () => {
    const smiles = drawnSmiles(drawn);
    expect(smiles).toBe("[CH3:1][CH2:2][OH:3]");
    expect(readSmiles(smiles).atoms.map((a) => [a.el, a.cls])).toEqual([
      ["C", 1],
      ["C", 2],
      ["O", 3],
    ]);
  });
});

describe("Export reaction in 3D", () => {
  it("still writes in map order - line k the atom numbered k, on both sides - as a calculation between the two needs", () => {
    // a made-up map: Before H, O, C (its O and C drawn), After C, H, O; numbered heavy atoms first - O 1, C 2 - then H 3
    const side = (els: string[], drawnFrom: (number | null)[]) => ({ atoms: els.map((el, i) => ({ el, x: i, y: 0, z: 0 })), bonds: [], drawnFrom });
    const map: ArrowAtomMap = {
      drawnAs: "",
      reactant: side(["H", "O", "C"], [null, 1, 2]),
      product: side(["C", "H", "O"], [3, null, 4]),
      maps: [[2, 0, 1]],
      complete: true,
      chosen: 0,
      shown: true,
    };
    const records = readSDfile(mappedPairSdf(map, "r"));
    expect(records.map((r) => r.atoms.map((a) => a.symbol))).toEqual([
      ["O", "C", "H"],
      ["O", "C", "H"],
    ]);
  });
});
