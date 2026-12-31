import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { drawingFrom3d, type Run, type SolidAtom, type SolidBond } from "../../../../lib/chem/drawingFrom3d";
import { identity } from "../../../../lib/chem/identity";
import { work } from "../../../../lib/chem/ordersFromGeometry";
import { layoutMolecule, type Atom, type LayoutOptions } from "../../../../lib/chem/layout2d";
import { MENO } from "../../../../lib/chem/style";
import { readStereo } from "../../../../lib/layout/drawn";
import type { Molecule3D } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { structureFromSmiles } from "./fromSmiles";
import { unplacedOf } from "./formulaRead";
import { formulaOf, unreadWords, unsaidWords } from "./make3d";
import { chargeWords, doubtfulWords } from "./formulaSaid";
import { drawingOf as drawingOfModel } from "./drawing";
import { noPlugin, seedIn3d } from "./testdata/flatSeed";

// A molecule in 3D read by Meno itself (lib/chem/drawingFrom3d) against known answers: the compound its SMILES says, whatever its hydrogens.

const read = (m: { atoms: readonly (SolidAtom & { x: number; y: number; z: number })[]; bonds: readonly SolidBond[] }, whole = false) => drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z]), whole);
const compound = (m: Parameters<typeof read>[0]) => identity(unplacedOf(read(m)).input).text;
const said = (smiles: string) => identity(smilesUnplaced(smiles).input).text;
const bench = (JSON.parse(readFileSync("scripts/layout/molecules.json", "utf8")).molecules as { name: string; smiles?: string }[]).filter((m) => m.smiles);
const labelled = { showImplicitHydrogens: true, circleCharges: true, bondLineWidth: 1, atomFontSize: 10, labelFont: "ibm" } as unknown as LayoutOptions;
const benchSmiles = (name: string) => bench.find((m) => m.name === name)!.smiles!;

/** `m` with the hydrogens on its carbons left out, as a crystal structure's ligand has them. */
function polarOnly(m: Molecule3D) {
  const on = (i: number) => m.bonds.find((b) => b.a2 === i)!.a1;
  const keep = m.atoms.flatMap((a, i) => (a.el === "H" && m.atoms[on(i)].el === "C" ? [] : [i]));
  const at = new Map(keep.map((i, k) => [i, k]));
  return { atoms: keep.map((i) => m.atoms[i]), bonds: m.bonds.filter((b) => at.has(b.a1) && at.has(b.a2)).map((b) => ({ ...b, a1: at.get(b.a1)!, a2: at.get(b.a2)! })) };
}

/** Atoms by hand, `el x y z` each, and the pairs bonded, every bond single, as coordinates alone give them. */
const placed = (atoms: string[], pairs: [number, number][]) => ({
  atoms: atoms.map((l) => {
    const [el, x, y, z] = l.split(" ");
    return { el, x: +x, y: +y, z: +z };
  }),
  bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })),
});

/** A methyl's three hydrogens on atom `c` at (x, y, z), its other bond along `way` (1 or -1) of x. */
const methyl = (x: number, y: number, z: number, way: 1 | -1) => [0, 1, 2].map((k) => `H ${x - 0.36 * way} ${y + 1.03 * Math.cos((2 * Math.PI * k) / 3 + 0.3)} ${z + 1.03 * Math.sin((2 * Math.PI * k) / 3 + 0.3)}`);

describe("a molecule in 3D, read as the compound it is", () => {
  const KNOWN: Record<string, string> = {
    "(S)-ibuprofen": "CC(C)Cc1ccc(cc1)[C@H](C)C(=O)O",
    "(R)-ibuprofen": "CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O",
    "L-tartaric acid": "O[C@H]([C@@H](O)C(=O)O)C(=O)O",
    "D-tartaric acid": "O[C@@H]([C@H](O)C(=O)O)C(=O)O",
    "meso-tartaric acid": "O[C@H]([C@H](O)C(=O)O)C(=O)O",
    "(E)-stilbene": "c1ccccc1/C=C/c1ccccc1",
    "(Z)-stilbene": "c1ccccc1/C=C\\c1ccccc1",
    "alpha-D-glucose": "OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
    "beta-D-glucose": "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O",
    glycine: "[NH3+]CC(=O)[O-]",
    nitrobenzene: "O=[N+]([O-])c1ccccc1",
    "dimethyl sulfone": "CS(=O)(=O)C",
    "(R)-methyl phenyl sulfoxide": "C[S@@](=O)c1ccccc1",
    "(Z)-benzamidoxime": "N/C(=N\\O)c1ccccc1",
    "(E)-benzamidoxime": "N/C(=N/O)c1ccccc1",
  };
  for (const name of ["Cholesterol", "Morphine", "Benzylpenicillin", "Paclitaxel", "Tetrodotoxin"]) KNOWN[name] = benchSmiles(name);

  it.each(Object.entries(KNOWN))("%s, with all its hydrogens and with its polar ones alone", (_name, smiles) => {
    const m = seedIn3d(smiles);
    expect(compound(m)).toBe(said(smiles));
    if (m.atoms.some((a, i) => a.el === "H" && m.atoms[m.bonds.find((b) => b.a2 === i)!.a1].el !== "C")) expect(compound(polarOnly(m))).toBe(said(smiles));
  }, 60000);

  it("tells mirror images and geometric isomers apart", () => {
    const pairs = [["(S)-ibuprofen", "(R)-ibuprofen"], ["L-tartaric acid", "D-tartaric acid"], ["L-tartaric acid", "meso-tartaric acid"], ["(E)-stilbene", "(Z)-stilbene"], ["alpha-D-glucose", "beta-D-glucose"], ["(Z)-benzamidoxime", "(E)-benzamidoxime"]];
    for (const [p, q] of pairs) expect(compound(seedIn3d(KNOWN[p])), `${p}, ${q}`).not.toBe(compound(seedIn3d(KNOWN[q])));
  });

  it("states nothing at an isopropyl's or a tert-butyl's carbon, which its places give a sense as any other", () => {
    for (const smiles of ["CC(C)[C@H](N)C(=O)O", "CC(C)(C)[C@H](N)C(=O)O"]) {
      const r = read(seedIn3d(smiles));
      expect([r.input.atoms.filter((a) => a.tetra).length, compound(seedIn3d(smiles))], smiles).toEqual([1, said(smiles)]);
    }
  });

  it("states nothing on a cage's corners that could be no other way: cubane's, quinuclidine's; nor on the N of one whose carbon states it", () => {
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1]);
    const cubane = placed(
      [...corners.map((c) => `C ${c.map((x) => 0.78 * x).join(" ")}`), ...corners.map((c) => `H ${c.map((x) => 1.41 * x).join(" ")}`)],
      corners.flatMap((_, i) => [...[1, 2, 4].flatMap((d): [number, number][] => (i & d ? [] : [[i, i | d]])), [i, i + 8] as [number, number]]),
    );
    expect(unplacedOf(read(cubane)).input.atoms.filter((a) => a.tetra)).toEqual([]);
    // (quinuclidine along z, its N up, its CH down; `on`: what the carbons beside the CH bear in place of a hydrogen, bridge by bridge)
    const quinuclidine = (on: (string | null)[]) => {
      const atoms = ["N 0 0 1.27", "C 0 0 -1.27", "H 0 0 -2.36"];
      const pairs: [number, number][] = [[1, 2]];
      on.forEach((x, k) => {
        const t = (2 * Math.PI * k) / 3;
        const at = (r: number, side: number, z: number) => `${r * Math.cos(t) - side * Math.sin(t)} ${r * Math.sin(t) + side * Math.cos(t)} ${z}`;
        const c = atoms.length;
        atoms.push(`C ${at(1.4, 0, 0.77)}`, `C ${at(1.4, 0, -0.77)}`);
        pairs.push([0, c], [1, c + 1], [c, c + 1]);
        [c, c + 1].forEach((i, down) => [-1, 1].forEach((side) => {
          pairs.push([i, atoms.length]);
          atoms.push(`${down && side > 0 && x ? x : "H"} ${at(2, 0.88 * side, down ? -1.15 : 1.15)}`);
        }));
      });
      return placed(atoms, pairs);
    };
    const stated = (on: (string | null)[]) => unplacedOf(read(quinuclidine(on))).input.atoms.flatMap((a) => (a.tetra ? [a.el] : []));
    expect(stated([null, null, null])).toEqual([]);
    expect(stated(["F", null, null])).toEqual(["C"]);
    expect(stated(["F", "Cl", null])).toEqual(["C", "C", "C"]);
  });
});

describe("a molecule in 3D whose file gives no bond orders", () => {
  it("has a nitro group's, a sulfone's and a carboxylate's told from its shape, each charge as it is written", () => {
    const nitromethane = placed(["C 0 0 0", "N 1.49 0 0", "O 2.06 1.08 0", "O 2.06 -1.08 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6]]);
    expect(compound(nitromethane)).toBe(said("C[N+](=O)[O-]"));
    const acetate = placed(["C 0 0 0", "C 1.54 0 0", "O 2.17 1.09 0", "O 2.17 -1.09 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6]]);
    expect(compound(acetate)).toBe(said("CC(=O)[O-]"));
  });

  it("has the same charges told where its polar hydrogens alone are there", () => {
    // (glycine's zwitterion, no hydrogen on its CH2)
    const glycine = placed(["N -1.49 0 0", "C 0 0 0", "C 0.51 1.44 0", "O -0.31 2.38 0", "O 1.75 1.6 0", "H -1.85 -0.48 0.83", "H -1.85 -0.48 -0.83", "H -1.85 0.96 0"], [[0, 1], [1, 2], [2, 3], [2, 4], [0, 5], [0, 6], [0, 7]]);
    expect(compound(glycine)).toBe(said("[NH3+]CC(=O)[O-]"));
  });

  /** Atoms in one plane, each by the atom it is bonded to, its bond's length and which way it goes, in degrees. */
  const laid = (atoms: [el: string, on: number, length: number, way: number][]) => {
    const at: [number, number][] = [];
    atoms.forEach(([, on, length, way], i) => at.push(i ? [at[on][0] + length * Math.cos((way * Math.PI) / 180), at[on][1] + length * Math.sin((way * Math.PI) / 180)] : [0, 0]));
    return placed(atoms.map(([el], i) => `${el} ${at[i][0]} ${at[i][1]} 0`), atoms.slice(1).map(([, on], i) => [on, i + 1]));
  };
  /** Two carboxylic acids' carbons joined through two more, trans: their bond's length, the angle at each, and the bond's to an acid. */
  const fourAcid = (middle: number, angle: number, beside: number) =>
    laid([["C", 0, 0, 0], ["O", 0, 1.21, 150], ["O", 0, 1.32, 270], ["H", 2, 0.97, 210], ["C", 0, beside, 30], ["C", 4, middle, 210 + angle], ["C", 5, beside, 30], ["O", 6, 1.21, 330], ["O", 6, 1.32, 90], ["H", 8, 0.97, 30]]);
  /** Three carbons in a row, an O on the middle one, an OH on the last: the first bond's length, the middle C-O's, and whether that O has a hydrogen. */
  const threeOl = (first: number, co: number, h: boolean) => laid([["C", 0, 0, 0], ["C", 0, first, 0], ["O", 1, co, 60], ["C", 1, 1.51, 300], ["O", 3, 1.42, 10], ["H", 4, 0.97, 80], ...(h ? [["H", 2, 0.97, 120] as [string, number, number, number]] : [])]);
  /** A nicotinamide with a methyl on its ring's N: the ring by half, from its N round to the carbon across. */
  const nicotinamide = (n: number, c2: [number, number], c3: [number, number], c4: number) =>
    placed(
      [`N 0 ${n} 0`, `C ${c2.join(" ")} 0`, `C ${c3.join(" ")} 0`, `C 0 ${c4} 0`, `C ${-c3[0]} ${c3[1]} 0`, `C ${-c2[0]} ${c2[1]} 0`, `C 0 ${n - 1.47} 0`, "C 2.51 1.42 0", "O 2.51 2.66 0", "N 3.67 0.75 0", "H 4.54 1.25 0", "H 3.67 -0.25 0"],
      [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [2, 7], [7, 8], [7, 9], [9, 10], [9, 11]],
    );
  const lactate = placed(
    ["C 0 0 0", "C 0.88 0.88 0.88", "O -0.82 -0.82 0.82", "H -1.37 -0.27 1.37", "C 0.88 -0.88 -0.88", "O 2.01 -0.48 -1.24", "O 0.48 -2.01 -1.24"],
    [[0, 1], [0, 2], [2, 3], [0, 4], [4, 5], [4, 6]],
  );
  // (compounds of the same heavy atoms, or nearly, that hydrogens on carbon tell apart: here their lengths and angles do)
  const NEAR = {
    "succinic acid": [fourAcid(1.52, 112, 1.51), "OC(=O)CCC(=O)O"],
    "fumaric acid": [fourAcid(1.33, 122, 1.48), "OC(=O)/C=C/C(=O)O"],
    hydroxyacetone: [threeOl(1.5, 1.21, false), "CC(=O)CO"],
    "its enol": [threeOl(1.33, 1.36, true), "C=C(O)CO"],
    "NAD+'s ring": [nicotinamide(-1.39, [1.2, -0.69], [1.2, 0.69], 1.39), "C[n+]1cccc(C(N)=O)c1"],
    "NADH's ring": [nicotinamide(-1.38, [1.19, -0.69], [1.24, 0.65], 1.5), "CN1C=CCC(C(N)=O)=C1"],
    lactate: [lactate, "C[C@H](O)C(=O)[O-]"],
    "pyruvic acid": [laid([["C", 0, 0, 0], ["C", 0, 1.49, 0], ["O", 1, 1.21, 60], ["C", 1, 1.54, 300], ["O", 3, 1.21, 240], ["O", 3, 1.31, 0], ["H", 5, 0.97, 60]]), "CC(=O)C(=O)O"],
  } as const;

  it.each(Object.entries(NEAR))("%s, its hydrogens on N and O alone, is read as itself", (_name, [m, smiles]) => {
    expect([read(m).ordersUnknown, read(m).doubtful]).toEqual([false, []]);
    expect(compound(m)).toBe(said(smiles));
  });

  it.each(Object.entries(NEAR))("%s, none of its hydrogens there, is not drawn: it is said", async (_name, [m]) => {
    const heavy = m.atoms.flatMap((a, i) => (a.el === "H" ? [] : [i]));
    const bare = { atoms: heavy.map((i, id) => ({ ...m.atoms[i], id })), bonds: m.bonds.flatMap((b) => (heavy.includes(b.a1) && heavy.includes(b.a2) ? [{ ...b, a1: heavy.indexOf(b.a1), a2: heavy.indexOf(b.a2) }] : [])) };
    await expect(formulaOf(noPlugin, bare as unknown as Molecule3D, 0)).rejects.toThrow("This molecule has no hydrogens");
  });

  it("a bond too short for its order, where no other compound has it: its atoms told", () => {
    const ethanol = (cc: number) => laid([["C", 0, 0, 0], ["F", 0, 1.35, 90], ["F", 0, 1.35, 180], ["F", 0, 1.35, 270], ["C", 0, cc, 0], ["O", 4, 1.42, 60], ["H", 5, 0.97, 0]]);
    const told = (cc: number) => { const r = read(ethanol(cc)); return [r.ordersUnknown, r.bonds.every((b) => b.order === 1), r.doubtful]; };
    expect(told(1.51)).toEqual([false, true, []]);
    expect(told(1.38)).toEqual([false, true, [0, 4]]);
  });

  it("is read as it fits best, the atoms told where a carbon may as well have a hydrogen as a double bond", () => {
    // (a bond midway between succinic acid's and fumaric acid's, its angles too: the two carbons it joins - and the rest of fumaric acid's
    //  heavy atoms, whose bonds with one electron more would have such a middle one)
    const r = read(fourAcid(1.43, 117, 1.5));
    expect([r.ordersUnknown, r.doubtful.map((i) => r.atoms[i].from).sort((p, q) => p - q)]).toEqual([false, [0, 1, 2, 4, 5, 6, 7, 8]]);
    // (nearer to succinic acid's than that, or to fumaric acid's: the one or the other, and nothing told)
    for (const [middle, angle] of [[1.52, 112], [1.34, 122]]) expect(read(fourAcid(middle, angle, 1.5)).doubtful).toEqual([]);
  });

  /** The corners of a ring whose sides are `sides` long, in order round it, on a circle about the origin, the first on its right. */
  const round = (sides: number[]) => {
    let [least, most] = [Math.max(...sides) / 2, sides.length * Math.max(...sides)];
    const turn = (l: number, r: number) => 2 * Math.asin(l / 2 / r);
    for (let k = 0; k < 60; k++) {
      const r = (least + most) / 2;
      if (sides.reduce((sum, l) => sum + turn(l, r), 0) > 2 * Math.PI) least = r;
      else most = r;
    }
    let way = 0;
    return sides.map((_, k) => ({ r: most, way: (way += k ? turn(sides[k - 1], most) : 0) }));
  };
  /** A ring by hand: its atoms and the sides after each, and what is on each - an O or an H and how far, straight out - or nothing. */
  const ringed = (ring: [el: string, side: number, on?: [el: string, far: number]][]) => {
    const at = round(ring.map(([, side]) => side));
    const place = (k: number, more = 0) => `${(at[k].r + more) * Math.cos(at[k].way)} ${(at[k].r + more) * Math.sin(at[k].way)} 0`;
    const on = ring.flatMap(([, , x], k) => (x ? [{ k, el: x[0], far: x[1] }] : []));
    return placed([...ring.map(([el], k) => `${el} ${place(k)}`), ...on.map((x) => `${x.el} ${place(x.k, x.far)}`)], [...ring.map((_, k): [number, number] => [k, (k + 1) % ring.length]), ...on.map((x, j): [number, number] => [x.k, ring.length + j])]);
  };
  /** Indane's ring of five by hand - C1, C2, C3 and the two it shares - with a benzene's other four on it, each with its H; and on C1, C2 and C3 a C=O, or the two hydrogens of a CH2. */
  const indane = (sides: [number, number, number, number, number], on: ("O" | "HH")[]) => {
    const at = round(sides).map(({ r, way }) => [r * Math.cos(way), r * Math.sin(way)]);
    const out = (k: number, far: number) => at[k].map((x) => x * (1 + far / Math.hypot(...at[k])));
    // (the benzene's ring outward from the side it shares: each atom on from the last, a sixth of a turn)
    const benzene = [at[3], at[4]];
    for (let k = 0; k < 4; k++) {
      const [p, q] = benzene.slice(-2);
      const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
      benzene.push([q[0] + dx / 2 + (Math.sqrt(3) / 2) * dy, q[1] + dy / 2 - (Math.sqrt(3) / 2) * dx]);
    }
    const middle = [0, 1].map((d) => benzene.reduce((sum, x) => sum + x[d], 0) / 6);
    const atoms = [...at, ...benzene.slice(2)].map(([x, y]) => `C ${x} ${y} 0`);
    const pairs: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [4, 5], [5, 6], [6, 7], [7, 8], [8, 3]];
    const add = (to: number, line: string) => { pairs.push([to, atoms.length]); atoms.push(line); };
    benzene.slice(2).forEach(([x, y], k) => add(5 + k, `H ${x + 0.77 * (x - middle[0])} ${y + 0.77 * (y - middle[1])} 0`));
    on.forEach((x, k) => {
      if (x === "O") add(k, `O ${out(k, 1.21).join(" ")} 0`);
      else for (const up of [0.9, -0.9]) add(k, `H ${out(k, 0.62).join(" ")} ${up}`);
    });
    return placed(atoms, pairs);
  };
  const oxocarbon = (n: number, cc: number, co: number) => ringed(Array.from({ length: n }, () => ["C", cc, ["O", co]]));

  it("squarate, croconate and rhodizonate, whose lengths are not a ketone's, are left unknown, and so is what lies between", () => {
    for (const m of [4, 5, 6].flatMap((n) => [oxocarbon(n, 1.46, 1.255), oxocarbon(n, 1.5, 1.23)])) {
      const r = read(m, true);
      expect([r.ordersUnknown, r.bonds.every((b) => b.order === 1), r.atoms.some((a) => a.charge)], m.atoms.map((a) => a.el).join("")).toEqual([true, true, false]);
    }
  });

  /** What a molecule is read as: unknown, or its compound's own text, with the charge said and how many atoms are told. */
  const outcome = (m: Parameters<typeof read>[0], whole = false, run?: Run) => {
    const r = drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z]), whole, run);
    return r.ordersUnknown ? "unknown" : [identity(unplacedOf(r).input).text, r.unsaid.charge?.read ?? 0, r.doubtful.length];
  };
  const imidazolate = ringed([["N", 1.35], ["C", 1.38, ["H", 1.08]], ["C", 1.35, ["H", 1.08]], ["N", 1.35], ["C", 1.35, ["H", 1.08]]]);

  it("a net charge its reading needs is said, a common ion's too: the file gives none, and with none its electrons are odd", () => {
    const acetate = placed(["C 0 0 0", "C 1.54 0 0", "O 2.17 1.09 0", "O 2.17 -1.09 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6]]);
    const oxalate = placed(["C 0.78 0 0", "C -0.78 0 0", "O 1.36 1.11 0", "O 1.36 -1.11 0", "O -1.36 1.11 0", "O -1.36 -1.11 0"], [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]]);
    expect([read(acetate).unsaid.charge, read(oxalate, true).unsaid.charge]).toEqual([{ read: -1, given: 0, radical: true }, { read: -2, given: 0, radical: false }]);
    expect(outcome(imidazolate)).toEqual([said("c1c[n-]cn1"), -1, 0]);
    // (its calculation's own charge: used, nothing to say; another, said as it was)
    expect(outcome(acetate, false, { charge: -1 })).toEqual([said("CC(=O)[O-]"), 0, 0]);
    expect(unsaidWords(drawingFrom3d(acetate.atoms, acetate.bonds, acetate.atoms.flatMap((a) => [a.x, a.y, a.z]), false, { charge: 0, multiplicity: 2 }).unsaid)).toEqual(["The formula does not have the charge 0 and multiplicity 2 the molecule was calculated with."]);
    // (a charge each way in one molecule: none)
    expect(outcome(placed(["C 0 0 0", "N 1.49 0 0", "O 2.06 1.08 0", "O 2.06 -1.08 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [1, 3], [0, 4], [0, 5], [0, 6]]))).toEqual([said("C[N+](=O)[O-]"), 0, 0]);
  });

  it("an atom of two double bonds has its neighbours across from each other: a bent one is no allene, but not known", () => {
    const middle = (way: number) => laid([["C", 0, 0, 0], ["C", 0, 1.31, 0], ["C", 1, 1.31, 180 - way], ["Cl", 0, 1.72, 120], ["Cl", 0, 1.72, 240], ["Cl", 2, 1.72, 240 - way], ["Cl", 2, 1.72, 120 - way]]);
    expect(outcome(middle(180), true)).toEqual([said("ClC(Cl)=C=C(Cl)Cl"), 0, 0]);
    expect([outcome(middle(160), true), outcome(middle(140), true), outcome(middle(110), true)]).toEqual([[said("ClC(Cl)=C=C(Cl)Cl"), 0, 0], "unknown", "unknown"]);
    // (an imidazolium with no hydrogen between its N's is a carbene)
    expect(outcome(ringed([["N", 1.39, ["H", 1.01]], ["C", 1.35, ["H", 1.08]], ["C", 1.39, ["H", 1.08]], ["N", 1.37, ["H", 1.01]], ["C", 1.37]]))).toBe("unknown");
  });

  it("oxygen is O=O, its two unpaired electrons said - alone and beside water - unless its calculation says its multiplicity; not a peroxide's, a superoxide's or a carbonyl's oxygens", () => {
    const says = "O2 has two unpaired electrons, which O=O does not say.";
    const words = (atoms: string[], pairs: [number, number][], run?: Run) => {
      const m = placed(atoms, pairs);
      const r = drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z]), false, run);
      return [identity(unplacedOf(r).input).text, unsaidWords(r.unsaid)] as const;
    };
    const water = ["O 0 0 9", "H 0.76 0 9.59", "H -0.76 0 9.59"];
    expect(words(["O 0 0 0", "O 1.21 0 0"], [[0, 1]])).toEqual([said("O=O"), [says]]);
    expect(words(["O 0 0 0", "O 1.21 0 0", ...water], [[0, 1], [2, 3], [2, 4]])).toEqual([said("O=O.O"), [says]]);
    expect(words(["O 0 0 0", "O 1.21 0 0"], [[0, 1]], { multiplicity: 1 })[1]).toEqual([]);
    expect(words(["O 0 0 0", "O 1.21 0 0"], [[0, 1]], { charge: 0, multiplicity: 3 })[1]).toEqual(["The formula does not have the charge 0 and multiplicity 3 the molecule was calculated with."]);
    // (nor of one that a metal holds, whose electrons are the two's)
    const onIron = placed(["Fe -1.8 0 0", "O 0 0 0", "O 0.7 1.0 0"], [[0, 1], [1, 2]]);
    onIron.bonds[1] = { ...onIron.bonds[1], order: 2 };
    expect(read(onIron, true).unsaid.oxygen).toBe(false);
    // (hydrogen peroxide, carbon dioxide, ozone)
    for (const [atoms, pairs] of [[["O 0 0 0", "O 1.45 0 0", "H -0.25 0.93 0", "H 1.7 -0.3 0.88"], [[0, 1], [0, 2], [1, 3]]], [["O -1.16 0 0", "C 0 0 0", "O 1.16 0 0"], [[0, 1], [1, 2]]], [["O -1.09 0.67 0", "O 0 0 0", "O 1.09 0.67 0"], [[0, 1], [1, 2]]]] as [string[], [number, number][]][])
      expect(words(atoms, pairs)[1].filter((w) => w === says)).toEqual([]);
  });

  it("a molecule of no hydrogen beside one that has some is read by itself: carbon monoxide, and no dichloromethane of a dichlorocarbene", () => {
    const water = ["O 0 0 9", "H 0.76 0 9.59", "H -0.76 0 9.59"];
    const beside = (atoms: string[], pairs: [number, number][]) => placed([...atoms, ...water], [...pairs, [atoms.length, atoms.length + 1], [atoms.length, atoms.length + 2]]);
    expect(outcome(beside(["C 0 0 0", "O 1.13 0 0"], [[0, 1]]))).toEqual([said("[C-]#[O+].O"), 0, 0]);
    expect(outcome(beside(["C 0 0 0", "Cl 1.41 0.96 0", "Cl -1.41 0.96 0"], [[0, 1], [0, 2]]))).toBe("unknown");
  });

  it("an electron or two more or fewer: told where its lengths fit those better, not where its rings are only evened out", () => {
    const eight = (long: number, short: number) => ringed(Array.from({ length: 8 }, (_, k) => ["C", k % 2 ? long : short, ["H", 1.09]]));
    const cyclooctatetraene = said("C1=CC=CC=CC=C1");
    expect([outcome(eight(1.47, 1.34)), outcome(eight(1.41, 1.41))]).toEqual([[cyclooctatetraene, 0, 0], [cyclooctatetraene, 0, 8]]);
    // (naphthalene by the bond its rings share, those beside it, the next and the last: as measured; every one alike, as a force field has
    //  them; and as its radical anion's)
    const naphthalene = (shared: number, beside: number, next: number, last: number) => {
      const h = shared / 2;
      const up = Math.sqrt(beside ** 2 - (beside / 2) ** 2);
      const [x1, y1] = [up, h + beside / 2];
      const x2 = x1 + Math.sqrt(next ** 2 - (y1 - last / 2) ** 2);
      const right = [[x1, y1], [x2, last / 2], [x2, -last / 2], [x1, -y1]];
      const out = ([x, y]: number[], [cx, cy]: number[]) => { const l = Math.hypot(x - cx, y - cy); return `H ${x + (1.09 * (x - cx)) / l} ${y + (1.09 * (y - cy)) / l} 0`; };
      const left = right.map(([x, y]) => [-x, y]);
      return placed(
        [`C 0 ${h} 0`, `C 0 ${-h} 0`, ...[...right, ...left].map(([x, y]) => `C ${x} ${y} 0`), ...right.map((p) => out(p, [x2 / 2, 0])), ...left.map((p) => out(p, [-x2 / 2, 0]))],
        [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 1], [0, 6], [6, 7], [7, 8], [8, 9], [9, 1], ...[2, 3, 4, 5, 6, 7, 8, 9].map((c, k): [number, number] => [c, 10 + k])],
      );
    };
    const told = [naphthalene(1.42, 1.42, 1.37, 1.41), naphthalene(1.4, 1.4, 1.4, 1.4), naphthalene(1.44, 1.41, 1.4, 1.37)].map((m) => outcome(m));
    expect(told).toEqual([0, 0, 10].map((n) => [said("c1ccc2ccccc2c1"), 0, n]));
  });

  it("of two ions two electrons apart, each with a charge its file does not give, the one whose lengths those are", () => {
    // (4-(dimethylamino)phenyl-NH: C-N of the two, C-C from the one's side to the other's, and half the height of the ring)
    const read = (n1: number, c12: number, c23: number, c34: number, n2: number, h: number) => {
      const [x1, x4] = [-c23 / 2 - Math.sqrt(c12 ** 2 - h ** 2), c23 / 2 + Math.sqrt(c34 ** 2 - h ** 2)];
      const ring = [[x1, 0], [-c23 / 2, h], [c23 / 2, h], [x4, 0], [c23 / 2, -h], [-c23 / 2, -h]];
      const [a, b] = [x1 - n1, x4 + n2];
      return outcome(placed(
        [...ring.map(([x, y]) => `C ${x} ${y} 0`), `N ${a} 0 0`, `N ${b} 0 0`, `C ${a - 0.73} 1.26 0`, `C ${a - 0.73} -1.26 0`, `H ${b + 0.45} 0.91 0`, ...[1, 2, 4, 5].map((k) => `H ${ring[k][0] * 1.8} ${ring[k][1] * 1.76} 0`), ...methyl(a - 0.73, 1.26, 0, 1), ...methyl(a - 0.73, -1.26, 0, 1)],
        [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [3, 7], [6, 8], [6, 9], [7, 10], [1, 11], [2, 12], [4, 13], [5, 14], [8, 15], [8, 16], [8, 17], [9, 18], [9, 19], [9, 20]],
      ));
    };
    expect(read(1.33, 1.45, 1.35, 1.45, 1.3, 1.236)).toEqual([said("C[N+](C)=C1C=CC(=N)C=C1"), 1, 0]);
    expect(read(1.42, 1.4, 1.385, 1.425, 1.335, 1.2)).toEqual([said("CN(C)c1ccc([NH-])cc1"), -1, 0]);
    // (two dimethylaminovinyl groups on one nitrogen, a chain with its angles at 120 degrees: C-N of the ends, C-C, C-N of the middle)
    const chain = (end: number, middle: number, inner: number) => {
      const up = Math.sqrt(3) / 2;
      const at = [[0, 0]];
      [end, middle, inner, inner, middle, end].forEach((d, k) => at.push([at[k][0] + d * up, at[k][1] + (k % 2 ? -d : d) / 2]));
      const last = at[6];
      const far = (i: number) => (i % 2 ? 1 : -1);
      const rest = [[-1.46 * up, 0.73], [0, -1.46], [last[0] + 1.46 * up, last[1] + 0.73], [last[0], last[1] - 1.46]];
      const methyls = rest.flatMap(([x, y]) => [0, 1, 2].map((k) => `H ${x + (x < 1 ? -0.5 : 0.5)} ${y + 0.95 * Math.cos((2 * Math.PI * k) / 3)} ${0.95 * Math.sin((2 * Math.PI * k) / 3)}`));
      return outcome(placed(
        [...at.map(([x, y], i) => `${[0, 3, 6].includes(i) ? "N" : "C"} ${x} ${y} 0`), ...rest.map(([x, y]) => `C ${x} ${y} 0`), ...[1, 2, 4, 5].map((i) => `H ${at[i][0]} ${at[i][1] + 1.09 * far(i)} 0`), ...methyls],
        [...[0, 1, 2, 3, 4, 5].map((i): [number, number] => [i, i + 1]), [0, 7], [0, 8], [6, 9], [6, 10], ...[1, 2, 4, 5].map((i, k): [number, number] => [i, 11 + k]), ...methyls.map((_, k): [number, number] => [7 + Math.floor(k / 3), 15 + k])],
      ));
    };
    expect(chain(1.33, 1.38, 1.335)).toEqual([said("C[N+](C)=C/C=N/C=C/N(C)C"), 1, 0]);
    expect(chain(1.41, 1.35, 1.36)).toEqual([said("CN(C)/C=C/[N-]/C=C/N(C)C"), -1, 0]);
  });

  it("a hydrogen that is not there leaves no bond nor charge standing unsaid: not known, or a charge told", () => {
    const ethane = placed(["C 0 0 0", "C 1.53 0 0", ...methyl(0, 0, 0, 1), ...methyl(1.53, 0, 0, -1)], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]]);
    const without = (m: typeof ethane, gone: number[]) => {
      const keep = m.atoms.flatMap((_, i) => (gone.includes(i) ? [] : [i]));
      return { atoms: keep.map((i) => m.atoms[i]), bonds: m.bonds.filter((b) => !gone.includes(b.a1) && !gone.includes(b.a2)).map((b) => ({ ...b, a1: keep.indexOf(b.a1), a2: keep.indexOf(b.a2) })) };
    };
    // (an ethyl; an ethene at an ethane's length)
    expect([outcome(ethane), outcome(without(ethane, [2])), outcome(without(ethane, [2, 5]))]).toEqual([[said("CC"), 0, 0], "unknown", [said("C=C"), 0, 2]]);
    const methanol = placed(["C 0 0 0", "O 1.42 0 0", "H 1.74 0.92 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5]]);
    expect([outcome(methanol), outcome(without(methanol, [2]))]).toEqual([[said("CO"), 0, 0], [said("C[O-]"), -1, 0]]);
  });

  it("a hydrogen on no atom, or one two atoms may have, is told at them", () => {
    const water = (h: string, on: [number, number][]) => placed(["O 0 0 0", "H 0.96 0 0", h], [[0, 1], ...on]);
    expect([outcome(water("H -0.24 0.93 0", [[0, 2]])), outcome(water("H -0.5 1.3 0", []))].map((x) => x[2])).toEqual([0, 2]);
    // (ammonia and formic acid, the proton the acid's; on the ammonia, still near; and well away)
    const shared = (n: number, own: boolean) =>
      placed(["C 0 0 0", "O 1.27 0 0", "O -0.62 1.09 0", "H -0.55 -0.94 0", `N ${1.27 + n} 0 0`, `H ${1.27 + n + 0.35} 0.95 0`, `H ${1.27 + n + 0.35} -0.48 0.82`, `H ${1.27 + n + 0.35} -0.48 -0.82`, `H ${own ? 2.27 : 1.27 + n - 1.04} 0 0`], [[0, 1], [0, 2], [0, 3], [4, 5], [4, 6], [4, 7], [own ? 1 : 4, 8]]);
    expect([outcome(shared(2.75, true)), outcome(shared(2.45, false)), outcome(shared(2.8, false))]).toEqual([[said("OC=O.N"), 0, 0], [said("[O-]C=O.[NH4+]"), 0, 2], [said("[O-]C=O.[NH4+]"), 0, 0]]);
  });

  it("a sulfur's bond to an oxygen too long for one is told: sulfur trioxide and a water beside it, no acid", () => {
    const three = [0, 1, 2].map((k) => `O ${1.35 * Math.cos((2 * Math.PI * k) / 3)} ${1.35 * Math.sin((2 * Math.PI * k) / 3)} 0.35`);
    const water = (d: number) => placed(["S 0 0 0", ...three, `O 0 0 ${-d}`, `H 0.76 0 ${-d - 0.59}`, `H -0.76 0 ${-d - 0.59}`], [[0, 1], [0, 2], [0, 3], [0, 4], [4, 5], [4, 6]]);
    expect(outcome(water(1.85))[2]).toBe(2);
    // (a methyl methanesulfenate's own, 1.66)
    const sulfenate = placed(["S 0 0 0", "O 0.29 1.63 0", "C -1.8 0 0", "C 1.72 1.63 0", ...methyl(-1.8, 0, 0, 1), ...methyl(1.72, 1.63, 0, -1)], [[0, 1], [0, 2], [1, 3], [2, 4], [2, 5], [2, 6], [3, 7], [3, 8], [3, 9]]);
    expect(outcome(sulfenate)).toEqual([said("CSOC"), 0, 0]);
  });

  it("a sheet of a hundred fused carbons is given up on early, and not known", () => {
    const at: [number, number][] = [];
    for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) for (let k = 0; Math.abs(q + r) <= 3 && k < 6; k++) {
      const [x, y] = [1.42 * (Math.sqrt(3) * (q + r / 2) + Math.cos((Math.PI * (2 * k + 1)) / 6)), 1.42 * (1.5 * r + Math.sin((Math.PI * (2 * k + 1)) / 6))];
      if (!at.some(([u, v]) => Math.hypot(u - x, v - y) < 0.1)) at.push([x, y]);
    }
    const pairs = at.flatMap(([x, y], i) => at.flatMap(([u, v], j): [number, number][] => (j > i && Math.hypot(u - x, v - y) < 1.5 ? [[i, j]] : [])));
    const edge = at.flatMap(([x, y], i) => {
      const near = pairs.flatMap(([p, q]) => (p === i ? [at[q]] : q === i ? [at[p]] : []));
      const [dx, dy] = near.reduce(([a, b], [u, v]) => [a + x - u, b + y - v], [0, 0]);
      return near.length === 2 ? [{ i, line: `H ${x + (1.09 * dx) / Math.hypot(dx, dy)} ${y + (1.09 * dy) / Math.hypot(dx, dy)} 0` }] : [];
    });
    const sheet = placed([...at.map(([x, y]) => `C ${x} ${y} 0`), ...edge.map((h) => h.line)], [...pairs, ...edge.map((h, k): [number, number] => [h.i, at.length + k])]);
    const before = work.steps;
    expect([at.length, edge.length, outcome(sheet)]).toEqual([96, 24, "unknown"]);
    expect(work.steps - before).toBeLessThan(40_000);
  });

  it.each(Object.entries({
    cyclohexanehexone: [oxocarbon(6, 1.53, 1.2), "O=C1C(=O)C(=O)C(=O)C(=O)C1=O"],
    alloxan: [ringed([["C", 1.53, ["O", 1.2]], ["C", 1.37, ["O", 1.21]], ["N", 1.37, ["H", 1.01]], ["C", 1.37, ["O", 1.21]], ["N", 1.37, ["H", 1.01]], ["C", 1.53, ["O", 1.21]]]), "O=C1NC(=O)C(=O)C(=O)N1"],
    indanetrione: [indane([1.53, 1.53, 1.48, 1.4, 1.48], ["O", "O", "O"]), "O=C1C(=O)c2ccccc2C1=O"],
    "1,2-indanedione": [indane([1.54, 1.52, 1.5, 1.4, 1.47], ["O", "O", "HH"]), "O=C1C(=O)Cc2ccccc12"],
  } as const))("%s, of C=O side by side, is read as itself", (_name, [m, smiles]) => {
    const r = read(m, true);
    expect([r.ordersUnknown, r.doubtful]).toEqual([false, []]);
    expect(identity(unplacedOf(r).input).text).toBe(said(smiles));
  });

  it("a quinone is read as itself; its hydroquinone's dianion, with the same hydrogens, is left unknown and not taken for either", () => {
    // (a six-ring on its long axis: half the length between the carbons that bear the O's, the other four's places, and the C-O length)
    const paraO2 = (across: number, [x, y]: [number, number], co: number) =>
      placed(
        [`C ${across} 0 0`, `C ${x} ${y} 0`, `C ${-x} ${y} 0`, `C ${-across} 0 0`, `C ${-x} ${-y} 0`, `C ${x} ${-y} 0`, `O ${across + co} 0 0`, `O ${-across - co} 0 0`, ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([p, q]) => `H ${p * (x + 0.54)} ${q * (y + 0.94)} 0`)],
        [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [3, 7], [1, 8], [2, 9], [4, 10], [5, 11]],
      );
    const quinone = paraO2(1.43, [0.67, 1.27], 1.22);
    expect(read(quinone).ordersUnknown).toBe(false);
    expect(compound(quinone)).toBe(said("O=C1C=CC(=O)C=C1"));
    expect(read(quinone).doubtful).toEqual([]);
    const dianion = read(paraO2(1.42, [0.69, 1.2], 1.33));
    expect([dianion.ordersUnknown, dianion.atoms.some((a) => a.charge)]).toEqual([true, false]);
    // (halfway between the two: a quinone, and every atom of the ways between its O's told)
    const half = read(paraO2(1.42, [0.68, 1.235], 1.27));
    expect([half.ordersUnknown, half.doubtful.length]).toEqual([false, 8]);
  });

  it("is left with them unknown, every bond single and no charge guessed, where its shape does not settle them", () => {
    // (three chlorines round a carbon, in its plane: a radical's as much as a cation's)
    const trichloromethyl = placed(["C 0 0 0", "Cl 1.7 0 0", "Cl -0.85 1.472 0", "Cl -0.85 -1.472 0"], [[0, 1], [0, 2], [0, 3]]);
    const r = read(trichloromethyl, true);
    expect([r.ordersUnknown, r.bonds.map((b) => b.order), r.atoms.some((a) => a.charge)]).toEqual([true, [1, 1, 1], false]);
  });
});

describe("bonds only a halogen or an oxygen of three has, in a file that gives no bond orders", () => {
  /** `n` atoms of `el` round a `middle` at the origin, `length` away, each two of them `angle` degrees apart. */
  const round = (middle: string, el: string, n: 2 | 3, length: number, angle: number) => {
    const half = (angle * Math.PI) / 360;
    const out = n === 2 ? Math.sin(half) : (2 * Math.sin(half)) / Math.sqrt(3);
    return placed([`${middle} 0 0 0`, ...Array.from({ length: n }, (_, k) => `${el} ${length * out * Math.cos((2 * Math.PI * k) / n)} ${length * out * Math.sin((2 * Math.PI * k) / n)} ${length * Math.sqrt(1 - out * out)}`)], Array.from({ length: n }, (_, k) => [0, k + 1]));
  };

  /** A SMILES's molecule in 3D as a file of coordinates has it: no order, no charge. */
  const coordinates = (smiles: string) => {
    const { atoms, bonds } = seedIn3d(smiles);
    return { atoms: atoms.map(({ el, x, y, z }) => ({ el, x, y, z })), bonds: bonds.map(({ a1, a2 }) => ({ a1, a2, order: 1 })) };
  };

  it("a halogen's end oxygens are doubly bonded as its valences of 3, 5 and 7 have it, the one left over with the charge: chlorite, chlorate, bromate, iodate", () => {
    // (as measured in their salts' crystals: Cl-O 1.57 A at 108 degrees; 1.49 at 107; Br-O 1.65 at 104; I-O 1.81 at 99)
    const known = [["Cl", 2, 1.57, 108, "[O-]Cl=O"], ["Cl", 3, 1.49, 107, "[O-]Cl(=O)=O"], ["Br", 3, 1.65, 104, "[O-]Br(=O)=O"], ["I", 3, 1.81, 99, "[O-]I(=O)=O"]] as const;
    for (const [el, n, length, angle, smiles] of known) {
      const r = read(round(el, "O", n, length, angle), true);
      expect(r.ordersUnknown, smiles).toBe(false);
      expect(identity(unplacedOf(r).input).text, smiles).toBe(said(smiles));
      expect(r.unsaid.charge, smiles).toEqual({ read: -1, given: 0, radical: true });
    }
  });

  it.each(Object.entries({
    iodosylbenzene: "O=Ic1ccccc1",
    iodylbenzene: "O=I(=O)c1ccccc1",
    "2-iodoxybenzoic acid, its iodine in the ring": "O=I1(O)OC(=O)c2ccccc12",
    "iodic acid": "OI(=O)=O",
    "perchloric acid's methyl ester": "COCl(=O)(=O)=O",
  }))("%s, no charge", (_name, smiles) => {
    const r = read(coordinates(smiles));
    expect([r.ordersUnknown, r.unsaid.charge, identity(unplacedOf(r).input).text]).toEqual([false, null, said(smiles)]);
  });

  /** Two methyls on `el`, `length` away and `angle` degrees apart. */
  const dimethyl = (el: string, length: number, angle: number) => {
    const at = [1, -1].map((side) => {
      const half = (side * angle * Math.PI) / 360;
      const [out, across] = [[Math.sin(half), Math.cos(half), 0], [Math.cos(half), -Math.sin(half), 0]];
      const c = out.map((v) => v * length);
      const h = [0, 1, 2].map((k) => c.map((v, d) => v + 1.09 * (out[d] / 3 + 0.943 * (across[d] * Math.cos((2 * Math.PI * k) / 3) + (d === 2 ? Math.sin((2 * Math.PI * k) / 3) : 0)))));
      return { c, h };
    });
    return placed([`${el} 0 0 0`, ...at.map(({ c }) => `C ${c.join(" ")}`), ...at.flatMap(({ h }) => h.map((x) => `H ${x.join(" ")}`))], [[0, 1], [0, 2], [1, 3], [1, 4], [1, 5], [2, 6], [2, 7], [2, 8]]);
  };

  it("a halogen bent between two carbons is a halonium: diphenyliodonium, dimethylchloronium; in a line between them it is none, and not known", () => {
    for (const [m, smiles] of [[coordinates("c1ccc(cc1)[I+]c1ccccc1"), "c1ccc(cc1)[I+]c1ccccc1"], [dimethyl("Cl", 1.81, 101), "C[Cl+]C"]] as const) {
      const r = read(m);
      expect([r.ordersUnknown, r.unsaid.charge?.read, identity(unplacedOf(r).input).text]).toEqual([false, 1, said(smiles)]);
    }
    // (as an iodanide's two groups lie, whose charge is the other one)
    expect(read(dimethyl("I", 2.4, 180)).ordersUnknown).toBe(true);
  });

  it.each(Object.entries({
    "acetone with a proton on its oxygen": "CC(C)=[OH+]",
    "acetic acid with one": "CC(O)=[OH+]",
    "methyl formate with a methyl on its oxygen": "COC=[O+]C",
    pyrylium: "c1cc[o+]cc1",
  }))("%s: an oxygen of three bonds has the charge, said", (_name, smiles) => {
    const r = read(coordinates(smiles));
    expect([r.ordersUnknown, r.unsaid.charge, identity(unplacedOf(r).input).text]).toEqual([false, { read: 1, given: 0, radical: true }, said(smiles)]);
  });

  it("an ion that can have its charge on a nitrogen has it there, not on an oxygen: acetamide with a proton on its oxygen, a rhodamine", () => {
    for (const smiles of ["CC(O)=[NH2+]", "CN(C)c1ccc2cc3ccc(cc3oc2c1)=[N+](C)C"]) {
      const r = read(coordinates(smiles));
      expect(r.ordersUnknown, smiles).toBe(false);
      expect(r.atoms.filter((a) => a.charge).map((a) => [a.el, a.charge]), smiles).toEqual([["N", 1]]);
    }
  });
});

describe("what a drawing does not say of a molecule in 3D", () => {
  it("a charge it is read with and its file does not give it: said, and that without one it is a radical, where its electrons are odd", () => {
    expect([{ read: -1, given: 0, radical: true }, { read: 2, given: 0, radical: false }, { read: -2, given: -1, radical: true }].map(chargeWords)).toEqual([
      "Read with charge -1: the file gives none. With none, this is a radical.",
      "Read with charge +2: the file gives none.",
      "Read with charge -2: the file gives -1. With that, this is a radical.",
    ]);
  });

  it("the atoms its places do not tell the orders at for certain: named, or many of them counted", () => {
    const m = { atoms: Array.from({ length: 9 }, (_, i) => ({ el: i ? "C" : "O", x: 0, y: 0, z: 0 })) };
    expect(doubtfulWords(m, [])).toBeNull();
    expect(doubtfulWords(m, [0])).toBe("Bond orders not certain at one atom: O1. It is selected in the formula.");
    expect(doubtfulWords(m, [0, 3, 4])).toBe("Bond orders not certain at 3 atoms: O1, C4 and C5. They are selected in the formula.");
    expect(doubtfulWords(m, [0, 1, 2, 3, 4, 5, 6])).toBe("Bond orders not certain at 7 atoms. They are selected in the formula.");
  });

  /** A biphenyl with no hydrogens, one ring in the page's plane and the other across it, its ortho places holding `ortho`. */
  const biaryl = (ortho: [string, string, string, string]) => {
    const ring = [0, 60, 120, 180, 240, 300].map((d) => (d * Math.PI) / 180);
    const atoms: string[] = [];
    const bonds: SolidBond[] = [{ a1: 0, a2: 12, order: 1 }];
    [-1, 1].forEach((side, r) => {
      const at = (radius: number, t: number) => {
        const [x, h] = [side * (0.75 + 1.4 - radius * Math.cos(t)), radius * Math.sin(t)];
        return r ? `${x} 0 ${h}` : `${x} ${h} 0`;
      };
      const on = 12 * r;
      ring.forEach((t) => atoms.push(`C ${at(1.4, t)}`));
      ring.slice(1).forEach((t, k) => atoms.push(`${k === 0 ? ortho[2 * r] : k === 4 ? ortho[2 * r + 1] : "F"} ${at(3, t)}`));
      ring.forEach((_, k) => bonds.push({ a1: on + k, a2: on + ((k + 1) % 6), order: k % 2 ? 1 : 2 }));
      ring.slice(1).forEach((_, k) => bonds.push({ a1: on + k + 1, a2: on + 6 + k, order: 1 }));
      atoms.push("He 90 90 90");
    });
    // (a stand-in at each ring's end keeps the numbering even; dropped)
    const all = placed(atoms, []).atoms;
    const kept = all.flatMap((a, i) => (a.el === "He" ? [] : [i]));
    return { atoms: kept.map((i) => all[i]), bonds: bonds.map((b) => ({ ...b, a1: kept.indexOf(b.a1), a2: kept.indexOf(b.a2) })) };
  };

  it("two rings held turned about their bond are said, where the other turn is another molecule", () => {
    expect(read(biaryl(["Cl", "Br", "Cl", "Br"]), true).unsaid.axes).toBe(1);
    expect(read(biaryl(["Cl", "Br", "Cl", "F"]), true).unsaid.axes).toBe(1);
    // (its four ortho places alike: turned or not, one molecule; and a fluorine holds no ring turned)
    expect(read(biaryl(["Cl", "Cl", "Cl", "Cl"]), true).unsaid.axes).toBe(0);
    expect(read(biaryl(["Cl", "F", "Cl", "F"]), true).unsaid.axes).toBe(0);
    expect(unsaidWords({ axes: 1, metals: [], hands: [], faces: [], ions: [], charge: null, oxygen: false, ran: null })).toEqual(["The formula does not say which way the rings are turned about one bond that holds them."]);
  });

  it("two rings held turned about a ring's N, which has no double bond of its own: an N-arylmaleimide's; not an N-arylpyrrolidine's, whose N is no flat end", () => {
    // (N at the origin, its ring of five in the page's plane to the left of it, a benzene ring across that plane to the right; Cl and O the
    //  places beside the bond, another Cl on one side of the ring of five, so that its two faces differ)
    const ring = (n: number, radius: number, from: number, deep: boolean, out: (string | null)[]) => {
      const spot = (r: number, k: number) => {
        const t = (2 * Math.PI * k) / n;
        const [x, h] = [from + Math.sign(from) * -r * Math.cos(t), r * Math.sin(t)];
        return deep ? `${x} 0 ${h}` : `${x} ${h} 0`;
      };
      return [...out.map((_, k) => ["C", spot(radius, k)]), ...out.flatMap((el, k) => (el ? [[el, spot(radius + (el === "H" ? 1.1 : 1.5), k)]] : []))].map((a) => a.join(" "));
    };
    const five = ring(5, 1.17, -1.17, false, [null, "O", "Cl", "H", "O"]).map((a, k) => (k ? a : a.replace("C", "N")));
    const six = ring(6, 1.4, 1.43 + 1.4, true, [null, "Cl", "H", "H", "H", "H"]);
    const orders: [number, number, number][] = [
      [0, 1, 1], [1, 2, 1], [2, 3, 2], [3, 4, 1], [4, 0, 1], [1, 5, 2], [2, 6, 1], [3, 7, 1], [4, 8, 2], [0, 9, 1],
      ...[0, 1, 2, 3, 4, 5].map((k): [number, number, number] => [9 + k, 9 + ((k + 1) % 6), k % 2 ? 1 : 2]), ...[1, 2, 3, 4, 5].map((k): [number, number, number] => [9 + k, 14 + k, 1]),
    ];
    const made = (single: boolean) => ({ atoms: placed([...five, ...six], []).atoms, bonds: orders.map(([a1, a2, order]) => ({ a1, a2, order: single && a1 < 9 && a2 < 9 ? 1 : order })) });
    expect(read(made(false)).unsaid.axes).toBe(1);
    expect(read(made(true)).unsaid.axes).toBe(0);
  });

  /** A run of `n` carbons, double bonds between them, along x, a Cl and an H at each end, the far end turned about it by `deg`. */
  const run = (n: number, deg: number) => {
    const [x, t] = [1.32 * (n - 1), (deg * Math.PI) / 180];
    const { atoms } = placed(
      [...Array.from({ length: n }, (_, k) => `C ${1.32 * k} 0 0`), "Cl -0.8 1.5 0", "H -0.55 -0.95 0", `Cl ${x + 0.8} ${1.5 * Math.cos(t)} ${1.5 * Math.sin(t)}`, `H ${x + 0.55} ${-0.95 * Math.cos(t)} ${-0.95 * Math.sin(t)}`],
      [],
    );
    const bonds = [...Array.from({ length: n - 1 }, (_, k) => ({ a1: k, a2: k + 1, order: 2 })), { a1: 0, a2: n, order: 1 }, { a1: 0, a2: n + 1, order: 1 }, { a1: n - 1, a2: n + 2, order: 1 }, { a1: n - 1, a2: n + 3, order: 1 }];
    return { atoms, bonds };
  };
  /** CHFClBr pressed flat but for `off` angstroms: F and Br across from each other that far below its carbon, Cl and H as far above it. */
  const halomethane = (off: number) =>
    placed(["C 0 0 0", `F 1.3 0 ${-off}`, `Cl 0 1.6 ${off}`, `Br -1.8 0 ${-off}`, `H 0 -1 ${off}`], [[0, 1], [0, 2], [0, 3], [0, 4]]);
  /** What the drawing of `m` says: how many centres, double bonds and axes it gives a configuration, and what is said beside it. */
  const drawnOf = async (m: ReturnType<typeof run>) => {
    const { model, unsaid } = await formulaOf(noPlugin, { id: 1, at: { x: 0, y: 0 }, ...m } as unknown as Molecule3D, 0);
    const d = drawingOfModel(model);
    const s = readStereo(d.atoms, d.bonds);
    return [s.tetra.size, s.cisTrans.size, s.axes.length, s.cumulated.length, unsaid];
  };

  it("a configuration the places do not show clearly is not drawn, whichever way they lean, and which centre or double bond it is, is said", async () => {
    // (1,2-dichloroethene: cis, trans, and turned nearly half way)
    expect([compound(run(2, 30)), compound(run(2, 150))]).toEqual([said("Cl/C=C\\Cl"), said("Cl/C=C/Cl")]);
    expect(await drawnOf(run(2, 30))).toEqual([0, 1, 0, 0, []]);
    for (const deg of [80, 90, 100]) {
      expect(compound(run(2, deg)), `${deg}`).toBe(said("ClC=CCl"));
      expect(await drawnOf(run(2, deg)), `${deg}`).toEqual([0, 0, 0, 0, ["C1=C2 is twisted nearly a right angle in 3D, and is drawn without a configuration."]]);
    }
    // (1,3-dichloroallene, its ends nearly in one plane; 1,4-dichlorobutatriene, square)
    for (const deg of [-10, 170]) expect(await drawnOf(run(3, deg)), `${deg}`).toEqual([0, 0, 0, 0, ["C1=C2 has the groups at its two ends nearly in one plane in 3D, and is drawn without a configuration."]]);
    expect(await drawnOf(run(3, 90))).toEqual([0, 0, 1, 0, []]);
    for (const deg of [80, 100]) expect(await drawnOf(run(4, deg)), `${deg}`).toEqual([0, 0, 0, 0, ["C1=C2 is twisted nearly a right angle in 3D, and is drawn without a configuration."]]);
    expect(await drawnOf(run(4, 0))).toEqual([0, 0, 0, 1, []]);
    // (CHFClBr, its carbon a little to either side of its groups' plane, and well off it)
    for (const off of [0.05, -0.05]) expect(await drawnOf(halomethane(off)), `${off}`).toEqual([0, 0, 0, 0, ["C1 is nearly flat in 3D, and is drawn without a configuration."]]);
    expect(await drawnOf(halomethane(0.8))).toEqual([1, 0, 0, 0, []]);
    expect(compound(halomethane(0.8))).not.toBe(compound(halomethane(-0.8)));
  }, 60000);

  it("nothing is said of a flat centre or a twisted double bond that has no configuration: CH2FCl, 1,1-dichloroethene; many are counted", async () => {
    const swapped = (m: ReturnType<typeof run>, at: number, el: string) => ({ ...m, atoms: m.atoms.map((a, i) => (i === at ? { ...a, el } : a)) });
    expect(await drawnOf(swapped(halomethane(0.05), 3, "H"))).toEqual([0, 0, 0, 0, []]);
    expect(await drawnOf(swapped(run(2, 90), 3, "Cl"))).toEqual([0, 0, 0, 0, []]);
    const m = { atoms: Array.from({ length: 9 }, () => ({ el: "C", x: 0, y: 0, z: 0 })) };
    expect(unreadWords(m, { centres: [1, 4], doubles: [], axes: [] })).toEqual(["C2 and C5 are nearly flat in 3D, and are drawn without configurations."]);
    expect(unreadWords(m, { centres: [0, 1, 2, 3, 4, 5, 6], doubles: [[7, 8]], axes: [] })).toEqual(["7 stereocentres are nearly flat in 3D, and are drawn without configurations.", "C8=C9 is twisted nearly a right angle in 3D, and is drawn without a configuration."]);
  });

  /** A metal at the middle with `donors` along the axes, each an atom and its hydrogens' count written off it. */
  const PT = (order: string[]) => {
    const ways = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    const atoms = ["Pt 0 0 0", ...order.map((el, i) => `${el} ${2.1 * ways[i][0]} ${2.1 * ways[i][1]} 0`)];
    const pairs: [number, number][] = order.map((_, i) => [0, i + 1]);
    order.forEach((el, i) => {
      if (el !== "N") return;
      for (let k = 0; k < 3; k++) {
        pairs.push([i + 1, atoms.length]);
        const t = (2 * Math.PI * k) / 3;
        atoms.push(`H ${2.45 * ways[i][0] - 0.95 * Math.cos(t) * ways[i][1]} ${2.45 * ways[i][1] + 0.95 * Math.cos(t) * ways[i][0]} ${0.95 * Math.sin(t)}`);
      }
    });
    return placed(atoms, pairs);
  };

  it("cisplatin and transplatin are two compounds, each ammine's bond a coordination bond, and nothing is left to say", () => {
    const [cis, trans] = [read(PT(["N", "N", "Cl", "Cl"])), read(PT(["N", "Cl", "N", "Cl"]))];
    expect(cis.bonds.map((b) => !!b.coordination)).toEqual([true, true, false, false]);
    expect(cis.ordersUnknown).toBe(false);
    expect(cis.unsaid).toEqual({ axes: 0, metals: [], hands: [], faces: [], ions: [], charge: null, oxygen: false, ran: null });
    expect(identity(cis.input).text).not.toBe(identity(trans.input).text);
  });

  it("a metal's ion beside its anions has no charge in a file of coordinates: said, none given", () => {
    const acetate = (y: number) => [`C 0 ${y} 0`, `O 0.62 ${y + 1.1} 0`, `O 0.62 ${y - 1.1} 0`, `C -1.52 ${y} 0`, ...methyl(-1.52, y, 0, 1)];
    const of = (k: number): [number, number][] => [[k, k + 1], [k, k + 2], [k, k + 3], ...[4, 5, 6].map((h): [number, number] => [k + 3, k + h])];
    const r = read(placed([...acetate(0), ...acetate(8), "Zn 4 4 0"], [...of(0), ...of(7)]));
    expect([r.ordersUnknown, r.atoms.map((a) => a.charge ?? 0).reduce((x, y) => x + y, 0), r.unsaid.ions]).toEqual([false, -2, ["Zn"]]);
    expect(unsaidWords(r.unsaid)).toEqual(["The file gives no charge for Zn, and the formula shows none."]);
  });

  it("a metal's charge: what is left of the one it was calculated with; else said not to be there, where the rest asks for one", () => {
    const of = (m: ReturnType<typeof placed>, run?: Run) => {
      const r = drawingFrom3d(m.atoms, m.bonds, m.atoms.flatMap((a) => [a.x, a.y, a.z]), false, run);
      return [r.atoms.find((a) => a.el === "Pt")!.charge ?? 0, r.unsaid.ions, r.unsaid.ran];
    };
    // (four ammines, pairs lent alone; with two chlorides on it, nothing asks; with one, its electrons are odd)
    expect(of(PT(["N", "N", "N", "N"]))).toEqual([0, ["Pt"], null]);
    expect(of(PT(["N", "N", "Cl", "Cl"]))).toEqual([0, [], null]);
    expect(of(PT(["N", "N", "N", "Cl"]))).toEqual([0, ["Pt"], null]);
    // (four chlorides, on no platinum(IV): that has six groups round it)
    expect(of(PT(["Cl", "Cl", "Cl", "Cl"]))).toEqual([0, ["Pt"], null]);
    // (two formates beside a complex that would ask for none itself)
    const salt = PT(["N", "N", "Cl", "Cl"]);
    const formate = (z: number, from: number) => placed([`C 0 0 ${z}`, `O 0.62 1.09 ${z}`, `O 0.62 -1.09 ${z}`, `H -1.1 0 ${z}`], [[from, from + 1], [from, from + 2], [from, from + 3]]);
    const [up, down] = [formate(7, 11), formate(-7, 15)];
    expect(salt.atoms.length).toBe(11);
    expect(of({ atoms: [...salt.atoms, ...up.atoms, ...down.atoms], bonds: [...salt.bonds, ...up.bonds, ...down.bonds] })).toEqual([0, ["Pt"], null]);
    expect(of(PT(["N", "N", "N", "N"]), { charge: 2, multiplicity: 1 })).toEqual([2, [], null]);
    expect(of(PT(["N", "N", "Cl", "Cl"]), { charge: 0, multiplicity: 3 })).toEqual([0, [], null]);
  });

  /** `el` at the middle, and on it groups of one or two atoms in a line - `CO`, `CN`, `I` - each its way off, its bonds this long. */
  const groups = (el: string, on: string[], ways: number[][], off: number, further = 1.15) => {
    const atoms = [`${el} 0 0 0`];
    const pairs: [number, number][] = [];
    on.forEach((g, i) => g.split(/(?=[A-Z])/).forEach((a, k) => {
      const r = (off + k * further) / Math.hypot(...ways[i]);
      pairs.push([k ? atoms.length - 1 : 0, atoms.length]);
      atoms.push(`${a} ${ways[i].map((x) => x * r).join(" ")}`);
    }));
    return placed(atoms, pairs);
  };
  const LINE = [[1, 0, 0], [-1, 0, 0]];
  const CORNERS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const AXES = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const times = (n: number, g: string) => Array.from({ length: n }, () => g);

  it("a molecule of no hydrogen that has none is held to its valences and its electrons as any other: a triiodide's, a dicyanidocuprate's, a cobaltate's", () => {
    // (three iodines in a line are no neutral molecule; carbon dioxide, tetrachloromethane, xenon difluoride's like in sulfur hexafluoride are)
    expect(read(groups("I", ["I", "I"], LINE, 2.92)).ordersUnknown).toBe(true);
    expect(read(groups("I", ["Cl", "Cl"], LINE, 2.55)).ordersUnknown).toBe(true);
    for (const [m, smiles] of [[groups("C", ["O", "O"], LINE, 1.16), "O=C=O"], [groups("C", times(4, "Cl"), CORNERS, 1.77), "ClC(Cl)(Cl)Cl"], [groups("S", times(6, "F"), AXES, 1.56), "FS(F)(F)(F)(F)F"]] as const) expect(compound(m), smiles).toBe(said(smiles));
    // (CF3, whose carbon's fourth bond is open: no CHF3)
    expect(read(placed(["C 0 0 0.33", "F 1.25 0 0", "F -0.625 1.083 0", "F -0.625 -1.083 0"], [[0, 1], [0, 2], [0, 3]])).ordersUnknown).toBe(true);
    const ions = (m: ReturnType<typeof placed>) => { const r = read(m); return [r.ordersUnknown, r.unsaid.ions]; };
    expect(ions(groups("Cu", ["CN", "CN"], LINE, 1.9))).toEqual([false, ["Cu"]]);
    expect(ions(groups("Co", times(4, "CO"), CORNERS, 1.78))).toEqual([false, ["Co"]]);
    expect(ions(groups("Ni", times(4, "CO"), CORNERS, 1.82))).toEqual([false, []]);
  });

  it("a boron's adduct has its two charges, as its SMILES does: ammonia-borane, boron trifluoride with dimethyl ether", () => {
    // (along x: three hydrogens or fluorines on the boron, staggered to the nitrogen's)
    const three = (el: string, x: number, r: number, turn: number) => [0, 1, 2].map((k) => `${el} ${x} ${r * Math.cos(turn + (2 * Math.PI * k) / 3)} ${r * Math.sin(turn + (2 * Math.PI * k) / 3)}`);
    const ammonia = placed(["B 0 0 0", "N 1.65 0 0", ...three("H", -0.35, 1.15, 0), ...three("H", 2.02, 0.95, Math.PI)], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], [1, 7]]);
    const ether = placed(["B 0 0 0", "O 1.62 0 0", ...three("F", -0.35, 1.3, 0), "C 2.2 1.3 0.35", "C 2.2 -1.3 0.35", ...methyl(2.2, 1.3, 0.35, 1), ...methyl(2.2, -1.3, 0.35, 1)], [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [1, 6], ...[7, 8, 9].map((h): [number, number] => [5, h]), ...[10, 11, 12].map((h): [number, number] => [6, h])]);
    for (const [m, smiles] of [[ammonia, "[NH3+][BH3-]"], [ether, "F[B-](F)(F)[O+](C)C"]] as const) expect(compound(m), smiles).toBe(said(smiles));
  });

  it("a skeleton, its hydrogens left out, is refused as one, and not taken for a radical: propane's, benzene's; not a tetrachloromethane", async () => {
    const formula = (m: ReturnType<typeof placed>) => formulaOf(noPlugin, { id: 1, at: { x: 0, y: 0 }, bondOrders: "unknown", ...m } as unknown as Molecule3D, 0);
    const benzene = placed([0, 1, 2, 3, 4, 5].map((k) => `C ${1.39 * Math.cos((k * Math.PI) / 3)} ${1.39 * Math.sin((k * Math.PI) / 3)} 0`), [0, 1, 2, 3, 4, 5].map((k) => [k, (k + 1) % 6]));
    for (const m of [placed(["C 0 0 0", "C 1.25 0.88 0", "C -1.25 0.88 0"], [[0, 1], [0, 2]]), benzene]) await expect(formula(m)).rejects.toThrow("has no hydrogens");
    expect((await formula(groups("C", times(4, "Cl"), CORNERS, 1.77))).unsaid).toEqual([]);
    // (read as it stands, by the valences its hydrogens would fill)
    expect(compound(benzene)).toBe(said("c1ccccc1"));
  });

  it("three ammines and a chloride in a flat square are a copper(II)'s, its charge said; no copper(I)'s", () => {
    const square = PT(["N", "N", "N", "Cl"]);
    expect(read({ ...square, atoms: square.atoms.map((o) => (o.el === "Pt" ? { ...o, el: "Cu" } : o)) }).unsaid.ions).toEqual(["Cu"]);
  });

  it("a carbon-bound metal of groups 6 to 9 that would not have eighteen electrons without a charge is an ion's: said", () => {
    const ions = (m: ReturnType<typeof placed>) => { const r = read(m); return [r.ordersUnknown, r.unsaid.ions]; };
    // (hexacarbonylchromium 18, pentacarbonyliron 18; hexacarbonyliron 20, tetracarbonyliron 16, tetracarbonyldichloridomolybdenum 16)
    expect(ions(groups("Cr", times(6, "CO"), AXES, 1.91))).toEqual([false, []]);
    expect(ions(groups("Fe", times(5, "CO"), [[1, 0, 0], [-1, 1.73, 0], [-1, -1.73, 0], [0, 0, 1], [0, 0, -1]], 1.82))).toEqual([false, []]);
    expect(ions(groups("Fe", times(6, "CO"), AXES, 1.91))).toEqual([false, ["Fe"]]);
    expect(ions(groups("Fe", times(4, "CO"), CORNERS, 1.75))).toEqual([false, ["Fe"]]);
    expect(ions(groups("Mo", ["CO", "CO", "CO", "CO", "Cl", "Cl"], AXES, 2.1))).toEqual([false, ["Mo"]]);
    // (three carbonyls and two cyanides on an iron, a dianion's: sixteen without its charge, as one of five donors has with one carbonyl at most)
    expect(ions(groups("Fe", ["CN", "CN", "CO", "CO", "CO"], [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 1.73, 0], [-1, -1.73, 0]], 1.85))).toEqual([false, ["Fe"]]);
    // (dicarbonyldinitrosyliron: a nitrosyl in a line with its metal gives three)
    expect(ions(groups("Fe", ["CO", "CO", "NO", "NO"], CORNERS, 1.75))).toEqual([false, []]);
    // (a nitrosyl across from a chloride on a ruthenium, with four ammines: twenty without its charge of two; with two chlorides more and two of them, eighteen)
    const nitrosyl = (more: string[]) => {
      const m = PT(more);
      return placed(
        [...m.atoms.map((a, i) => `${i ? a.el : "Ru"} ${a.x} ${a.y} ${a.z}`), "N 0 0 1.75", "O 0 0 2.9", "Cl 0 0 -2.36"],
        [...m.bonds.map((b): [number, number] => [b.a1, b.a2]), [0, m.atoms.length], [m.atoms.length, m.atoms.length + 1], [0, m.atoms.length + 2]],
      );
    };
    expect(ions(nitrosyl(["N", "N", "N", "N"]))).toEqual([false, ["Ru"]]);
    expect(ions(nitrosyl(["N", "Cl", "N", "Cl"]))).toEqual([false, []]);
    // (decacarbonyldimanganese: seventeen each, and one from the other: nothing asked of two metals bonded)
    const half = groups("Mn", times(5, "CO"), [[-1, 0, 0], ...AXES.filter(([x]) => !x)], 1.85);
    const other = half.atoms.map((o) => ({ ...o, x: 2.9 - o.x }));
    expect(ions({ atoms: [...half.atoms, ...other], bonds: [...half.bonds, ...half.bonds.map((b) => ({ ...b, a1: b.a1 + 11, a2: b.a2 + 11 })), { a1: 0, a2: 11, order: 1 }] })).toEqual([false, []]);
  });

  it("the charge and multiplicity it was calculated with, where the formula has not those: said", () => {
    const methoxy = placed(["O 1.39 0 0", "C 0 0 0", ...methyl(0, 0, 0, 1)], [[0, 1], [1, 2], [1, 3], [1, 4]]);
    const ran = (run: Run) => drawingFrom3d(methoxy.atoms, methoxy.bonds, methoxy.atoms.flatMap((a) => [a.x, a.y, a.z]), false, run).unsaid;
    expect([ran({ charge: -1, multiplicity: 1 }).ran, ran({ charge: -1 }).ran, ran({}).ran]).toEqual([null, null, null]);
    expect(unsaidWords(ran({ charge: 0, multiplicity: 2 }))).toEqual(["The formula does not have the charge 0 and multiplicity 2 the molecule was calculated with."]);
  });

  it("an octahedron's three chelates turn one way or the other: said", () => {
    const [d, m] = [2, 2.4];
    const ways = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, 0, 1], [0, -1, 0], [0, 0, -1]];
    const atoms = ["Co 0 0 0", ...ways.map((w) => `O ${w.map((x) => x * d).join(" ")}`)];
    const pairs: [number, number][] = ways.map((_, i) => [0, i + 1]);
    for (const [p, q] of [[0, 1], [2, 3], [4, 5]]) {
      const c = atoms.length;
      atoms.push(`C ${ways[p].map((x, k) => m * x + 0.7 * ways[q][k]).join(" ")}`, `C ${ways[q].map((x, k) => m * x + 0.7 * ways[p][k]).join(" ")}`);
      pairs.push([p + 1, c], [q + 1, c + 1], [c, c + 1]);
    }
    expect(read({ ...placed(atoms, pairs), bonds: placed(atoms, pairs).bonds.map((b, i) => (i < 6 ? b : { ...b, order: i % 3 === 2 ? 2 : 1 })) }, true).unsaid.hands).toEqual(["Co"]);
  });
});

describe("a ring or chain bound to a metal through all its atoms", () => {
  /** A metal with rings flat across the z axis, each `[atoms, height, side, what each bears]`, every ring atom bonded to it. */
  const rings = (metal: string, ...of: [n: number, z: number, side: number, subs?: Record<number, string>, els?: Record<number, string>][]) => {
    const atoms = [`${metal} 0 0 0`];
    const pairs: [number, number][] = [];
    for (const [n, z, side, subs = {}, els = {}] of of) {
      const s = atoms.length;
      const at = (k: number, far: number) => `${far * Math.cos((2 * Math.PI * k) / n)} ${far * Math.sin((2 * Math.PI * k) / n)} ${z}`;
      const far = side / (2 * Math.sin(Math.PI / n));
      for (let k = 0; k < n; k++) atoms.push(`${els[k] ?? "C"} ${at(k, far)}`);
      for (let k = 0; k < n; k++) pairs.push([0, s + k], [s + k, s + ((k + 1) % n)]);
      for (let k = 0; k < n; k++) if (!els[k]) { pairs.push([s + k, atoms.length]); atoms.push(`${subs[k] ?? "H"} ${at(k, far + (subs[k] ? 1.75 : 1.08))}`); }
    }
    return { atoms, pairs };
  };
  const whole = ({ atoms, pairs }: ReturnType<typeof rings>) => read(placed(atoms, pairs), true);
  const cp = (subs?: Record<number, string>, els?: Record<number, string>) => rings("Fe", [5, 1.66, 1.42, subs, els], [5, -1.66, 1.42]);
  const doubles = (r: ReturnType<typeof read>) => r.bonds.filter((b) => b.order === 2).length;
  /** The labels `model` is drawn with. */
  const texts = (model: Awaited<ReturnType<typeof formulaOf>>["model"], showCarbonLabels: boolean) => {
    const at = new Map(model.atoms.map((a, i) => [a.id, i]));
    const bonds = model.bonds.map((b) => ({ ...b, a1: at.get(b.a)!, a2: at.get(b.b)! }));
    return layoutMolecule(model.atoms as unknown as Atom[], bonds, { ...labelled, showCarbonLabels }, 40).texts.map((t) => (t.text === "HC" ? "CH" : t.text)).sort();
  };

  it("ferrocene, its rings' carbons with one hydrogen each: two double bonds a ring, no charge given, drawn bound at each ring's middle", async () => {
    const { atoms, pairs } = cp();
    const m = placed(atoms, pairs);
    const r = read(m);
    expect([r.ordersUnknown, doubles(r), r.unread, r.unsaid]).toEqual([false, 4, { centres: [], doubles: [], axes: [] }, { axes: 0, metals: [], hands: [], faces: [], ions: [], charge: null, oxygen: false, ran: null }]);
    expect(r.atoms.map((a) => `${a.el}${a.hs}${a.charge ?? ""}`)).toEqual(["Fe0", ...Array.from({ length: 10 }, () => "C1")]);
    const { model, unsaid } = await formulaOf(noPlugin, { id: 1, at: { x: 0, y: 0 }, ...m } as unknown as Molecule3D, 0);
    expect([model.bonds.filter((b) => b.endpoints?.length === 5).length, model.bonds.filter((b) => [b.a, b.b].includes(1)).length, unsaid]).toEqual([2, 2, []]);
    // (no carbon of a ring stands out as a CH; where a style writes every carbon, each has its one hydrogen)
    expect(texts(model, false)).toEqual(["Fe"]);
    expect(texts(model, true)).toEqual([...Array(10).fill("CH"), "Fe"]);
  });

  it("an azaferrocene's odd atom is its N; uranocene's rings, an even number, have none", () => {
    const aza = whole(cp({}, { 2: "N" }));
    expect([aza.ordersUnknown, doubles(aza), aza.bonds.some((b) => b.order === 2 && [b.a, b.b].includes(3))]).toEqual([false, 4, false]);
    const cot = whole(rings("U", [8, 1.92, 1.39], [8, -1.92, 1.39]));
    expect([cot.ordersUnknown, doubles(cot), cot.atoms.every((a) => a.valence == null)]).toEqual([false, 8, true]);
  });

  it("(benzene)Cr(CO)3: an aromatic ring, and each carbonyl as a complex's is written", () => {
    const { atoms, pairs } = rings("Cr", [6, 1.72, 1.41]);
    for (const w of [0.3, 0.3 + (2 * Math.PI) / 3, 0.3 + (4 * Math.PI) / 3]) {
      const c = atoms.length;
      const at = (d: number) => `${0.83 * d * Math.cos(w)} ${0.83 * d * Math.sin(w)} ${-0.55 * d}`;
      atoms.push(`C ${at(1.84)}`, `O ${at(2.99)}`);
      pairs.push([0, c], [c, c + 1]);
    }
    const r = read(placed(atoms, pairs));
    expect([r.ordersUnknown, doubles(r), r.bonds.filter((b) => b.order === 3).length]).toEqual([false, 3, 3]);
    expect(r.atoms.slice(7).map((a) => `${a.el}${a.charge}${a.hs}`)).toEqual(["C-10", "O10", "C-10", "O10", "C-10", "O10"]);
  });

  it("an allyl: one double bond, its odd carbon at an end and not written out", async () => {
    const allyl = {
      atoms: ["Pd 0 0 0", "C -1.2 0 1.75", "C 0 0.65 1.95", "C 1.2 0 1.75", "Cl 1.65 0 -1.6", "Cl -1.65 0 -1.6", "H 0 1.7 2.1", "H -2.1 0.55 1.8", "H -1.25 -1.05 1.6", "H 2.1 0.55 1.8", "H 1.25 -1.05 1.6"],
      pairs: [[0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [2, 3], [2, 6], [1, 7], [1, 8], [3, 9], [3, 10]] as [number, number][],
    };
    const r = whole(allyl);
    expect([r.ordersUnknown, doubles(r), r.atoms.slice(1, 4).map((a) => a.hs)]).toEqual([false, 1, [2, 1, 2]]);
    expect(r.bonds.find((b) => b.order === 2)!.a === 2 || r.bonds.find((b) => b.order === 2)!.b === 2).toBe(true);
    const { model } = await formulaOf(noPlugin, { id: 1, at: { x: 0, y: 0 }, ...placed(allyl.atoms, allyl.pairs) } as unknown as Molecule3D, 0);
    expect(texts(model, false)).toEqual(["Cl", "Cl", "Pd"]);
  });

  it("which face of a ring the metal is on is said, where the other is another molecule", () => {
    expect(whole(cp({ 0: "Br", 1: "Cl" })).unsaid.faces.map((f) => f.el)).toEqual(["Fe"]);
    expect(whole(cp({ 0: "Br", 2: "Cl" })).unsaid.faces.map((f) => f.el)).toEqual(["Fe"]);
    expect(whole(cp({ 0: "Cl", 1: "Cl" })).unsaid.faces).toEqual([]);
    expect(whole(cp({ 0: "Cl" })).unsaid.faces).toEqual([]);
    expect(unsaidWords({ axes: 0, metals: [], hands: [], faces: [{ el: "Fe", metal: 0, atoms: [1, 2, 3, 4, 5] }], ions: [], charge: null, oxygen: false, ran: null })).toEqual(["The formula does not say on which face of its ring or chain Fe is."]);
  });
});

describe("a quadruple bond of two metals", () => {
  it("is one in what the layout and the identity are given too, and none of a triple bond so said between carbons", () => {
    const of = (el: string, on: string) => read({ ...placed([`${on} -0.8 -2.1 0`, `${el} 0 0 0`, `${el} 2.1 0 0`, `${on} 2.9 -2.1 0`], []), bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 3, quadruple: true }, { a1: 2, a2: 3, order: 1 }] }, true);
    expect(identity(of("Mo", "Cl").input).text).toBe(said("Cl[Mo]$[Mo]Cl"));
    expect(identity(of("C", "Cl").input).text).toBe(said("ClC#CCl"));
  });
});

describe("a metal held by two atoms of one group, as near the atom between them as a bonded one", () => {
  // (the group's middle atom at the origin; the metal beyond the two, 2.3 A from each)
  const methyl = ["C -1.52 0 0", "H -1.9 1.02 0", "H -1.9 -0.51 0.88", "H -1.9 -0.51 -0.88"];
  const onMethyl: [number, number][] = [[1, 2], [1, 3], [1, 4]];
  const acetate = ["C 0 0 0", ...methyl, "O 0.62 1.1 0", "O 0.62 -1.1 0"];

  it("sodium acetate: held by its two oxygens, not bonded to the carbon", () => {
    const r = read(placed([...acetate, "Na 2.64 0 0"], [[0, 1], ...onMethyl, [0, 5], [0, 6], [5, 7], [6, 7], [0, 7]]));
    expect(r.unbonded).toEqual([8]);
    expect([r.ordersUnknown, r.doubtful, r.unsaid.ions, r.unsaid.charge]).toEqual([false, [], [], null]);
    expect(identity(unplacedOf(r).input).text).toBe(said("CC1=[O]->[Na]O1"));
  });

  it("sodium nitrate: nor to the nitrogen; its metal's charge is said to be the file's to give", () => {
    const r = read(placed(["N 0 0 0", "O -1.22 0 0", "O 0.62 1.1 0", "O 0.62 -1.1 0", "Na 2.64 0 0"], [[0, 1], [0, 2], [0, 3], [2, 4], [3, 4], [0, 4]]), true);
    expect([r.unbonded, r.unsaid.ions]).toEqual([[5], ["Na"]]);
  });

  it("not where the metal is on the face of the ring the two are in; nor by one oxygen alone, as the carbon has every bond it can", () => {
    const five = Array.from({ length: 5 }, (_, k) => [1.15 * Math.cos((2 * Math.PI * k) / 5), 1.15 * Math.sin((2 * Math.PI * k) / 5)]);
    const ring = (metal: string) => [...five.map(([x, y], k) => `${k === 1 || k === 4 ? "N" : "C"} ${x} ${y} 0`), ...[0, 2, 3].map((k) => `H ${five[k][0] * 1.94} ${five[k][1] * 1.94} 0`), metal];
    const round: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [0, 5], [2, 6], [3, 7]];
    expect(read(placed(ring("Fe 0 0 1.75"), [...round, ...[0, 1, 2, 3, 4].map((k): [number, number] => [k, 8])]), true).unbonded).toEqual([]);
    expect(read(placed([...acetate, "Na 1.6 1.9 0"], [[0, 1], ...onMethyl, [0, 5], [0, 6], [5, 7], [0, 7]]), true).unbonded).toEqual([7]);
  });

  /** An atom with others of one kind round it, so far from it, and a metal on some of them (`on`), so far from each: a line from it to each of those, and to the atom in the middle. */
  const heldBy = (el: string, outer: string, way: readonly number[][], far: number, metal: string, on: readonly number[], toMetal: number) => {
    const at = way.map((v) => v.map((x) => (x * far) / Math.hypot(...v)));
    const sum = [0, 1, 2].map((d) => on.reduce((n, k) => n + at[k][d], 0) / on.length);
    const [mid, aside] = [Math.hypot(...sum), Math.hypot(...sum.map((x, d) => x - at[on[0]][d]))];
    const out = (mid + Math.sqrt(toMetal ** 2 - aside ** 2)) / mid;
    return placed([`${el} 0 0 0`, ...at.map((v) => `${outer} ${v.join(" ")}`), `${metal} ${sum.map((x) => x * out).join(" ")}`], [...at.map((_, k): [number, number] => [0, k + 1]), ...on.map((k): [number, number] => [k + 1, at.length + 1]), [0, at.length + 1]]);
  };
  const four = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  const six = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];

  it("a salt's metal folded out of the plane of an acetate's two oxygens: held by them as in it", () => {
    for (const [metal, far] of [["Li", 2.0], ["Na", 2.4], ["K", 2.75], ["Mg", 2.1], ["Ca", 2.45], ["La", 2.55]] as const)
      for (const fold of [20, 40, 60]) {
        const [m, turn] = [Math.sqrt(far ** 2 - 1.21), (fold * Math.PI) / 180];
        const r = read(placed([...acetate, `${metal} ${0.62 + m * Math.cos(turn)} 0 ${m * Math.sin(turn)}`], [[0, 1], ...onMethyl, [0, 5], [0, 6], [5, 7], [6, 7], [0, 7]]));
        expect([r.unbonded, r.ordersUnknown, identity(unplacedOf(r).input).text], `${metal} ${fold}`).toEqual([[8], false, said(`CC1=[O]->[${metal}]O1`)]);
      }
  });

  it("nor bonded to the middle of a sulfate, a phosphate, a perchlorate, a tetrafluoroborate or a hexafluorophosphate, by two of its atoms or three", () => {
    for (const metal of ["Na", "K", "Ca", "La"])
      for (const [el, outer, way, far, sets] of [["S", "O", four, 1.49, [[0, 1], [0, 1, 2]]], ["P", "O", four, 1.55, [[0, 1], [0, 1, 2]]], ["Cl", "O", four, 1.44, [[0, 1], [0, 1, 2]]], ["B", "F", four, 1.4, [[0, 1], [0, 1, 2]]], ["P", "F", six, 1.6, [[0, 1], [0, 1, 2]]]] as const)
        for (const on of sets) expect(read(heldBy(el, outer, way, far, metal, on, 2.45), true).unbonded, `${metal} ${el}${outer} ${on}`).toEqual([way.length + on.length]);
  });

  it("bonded to every atom of a carborane's open face, whose atoms have more bonds than four", () => {
    // (an icosahedron with the metal at one of its twelve places: C2B9H11, its two carbons beside each other on the open face)
    const g = (1 + Math.sqrt(5)) / 2;
    const at = [-1, 1].flatMap((a) => [-g, g].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]])).map((v) => v.map((x) => x * 0.885));
    const apart = (p: readonly number[], q: readonly number[]) => Math.hypot(...p.map((x, k) => x - q[k]));
    const [top, ...cage] = at;
    const face = cage.flatMap((v, i) => (apart(v, top) < 2 ? [i] : []));
    const second = face.find((i) => i !== face[0] && apart(cage[i], cage[face[0]]) < 2)!;
    const el = (i: number) => (i === face[0] || i === second ? "C" : "B");
    for (const [metal, out] of [["Li", 1.2], ["Mg", 1.25], ["Y", 1.45], ["La", 1.55]] as const) {
      const lines: [number, number][] = cage.flatMap((v, i) => [[i, i + 11] as [number, number], ...cage.flatMap((w, j) => (j > i && apart(v, w) < 2 ? [[i, j] as [number, number]] : []))]);
      const m = placed(
        [...cage.map((v, i) => `${el(i)} ${v.join(" ")}`), ...cage.map((v) => `H ${v.map((x) => x * 1.7).join(" ")}`), `${metal} ${top.map((x) => x * out).join(" ")}`],
        [...lines, ...face.map((i): [number, number] => [i, 22])],
      );
      expect([face.length, read(m, true).unbonded], metal).toEqual([5, []]);
    }
  });

  it("two sodiums across an alkoxide's oxygens are not bonded to each other; two that hold each other alone are left as they are", () => {
    const pair = placed(["O 1.6 0 0", "O -1.6 0 0", "Na 0 1.6 0", "Na 0 -1.6 0", "H 2.56 0 0", "H -2.56 0 0"], [[0, 2], [0, 3], [1, 2], [1, 3], [2, 3], [0, 4], [1, 5]]);
    expect(read(pair).unbonded).toEqual([4]);
    expect(read(placed(["Na 0 0 0", "Na 3.08 0 0", "K 9 0 0", "Cl 11.7 0 0"], [[0, 1], [2, 3]])).unbonded).toEqual([]);
    // (two magnesiums that are bonded, each held by a chlorine)
    expect(read(placed(["Mg 0 0 0", "Mg 2.85 0 0", "Cl -2.2 0 0", "Cl 5.05 0 0"], [[0, 1], [0, 2], [1, 3]])).unbonded).toEqual([]);
  });

  it("every bond of a metal to a carbon is kept: an alkyl's, an aryl's, a trifluoromethyl's, a carbonyl's, a carbon dioxide's; and a sulfinate's by its sulfur to palladium", () => {
    const alkyl = (metal: string, far: number) => placed([...methyl, `${metal} ${far - 1.52} 0 0`], [[0, 1], [0, 2], [0, 3], [0, 4]]);
    for (const [metal, far] of [["Li", 2.0], ["Na", 2.4], ["Mg", 2.1], ["Ca", 2.5], ["La", 2.5], ["Zn", 1.95]] as const) expect(read(alkyl(metal, far)).unbonded, metal).toEqual([]);
    const phenyl = Array.from({ length: 6 }, (_, k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)]);
    expect(read(placed([...phenyl.map(([x, y]) => `C ${1.39 * x} ${1.39 * y} 0`), ...phenyl.slice(1).map(([x, y]) => `H ${2.48 * x} ${2.48 * y} 0`), "Li 3.39 0 0"], [...phenyl.map((_, k): [number, number] => [k, (k + 1) % 6]), ...[1, 2, 3, 4, 5].map((k): [number, number] => [k, k + 5]), [0, 11]])).unbonded).toEqual([]);
    expect(read(placed(["C 0 0 0", "Li -2.1 0 0", "F 0.45 1.27 0", "F 0.45 -0.64 1.1", "F 0.45 -0.64 -1.1"], [[0, 1], [0, 2], [0, 3], [0, 4]]), true).unbonded).toEqual([]);
    expect(read(placed(["C 0 0 0", "O 1.15 0 0", "Ca -2.5 0 0"], [[0, 1], [0, 2]]), true).unbonded).toEqual([]);
    expect(read(placed(["C 0 0 0", "O 0.62 1.1 0", "O 0.62 -1.1 0", "Mg -2.2 0 0"], [[0, 1], [0, 2], [0, 3]]), true).unbonded).toEqual([]);
    expect(read(placed(["S 0 0 0", "O 0.5 1.35 0", "O 0.5 -0.68 1.2", "C 0.6 -0.9 -1.4", "Pd -2.25 0 0"], [[0, 1], [0, 2], [0, 3], [0, 4]]), true).unbonded).toEqual([]);
  });
});

describe("a salt, its anion beside its cation", () => {
  const WAYS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const CORNERS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((w) => w.map((x) => x / Math.sqrt(3)));
  const round = (middle: string, outer: string, ways: number[][], d: number) => [`${middle} 0 0 0`, ...ways.map((w) => `${outer} ${w.map((x) => x * d).join(" ")}`)];
  const ANIONS: Record<string, string[]> = { "[Cl-]": ["Cl 0 0 0"], "[Br-]": ["Br 0 0 0"], "[I-]": ["I 0 0 0"], "F[B-](F)(F)F": round("B", "F", CORNERS, 1.39), "F[P-](F)(F)(F)(F)F": round("P", "F", WAYS, 1.6), "[O-]Cl(=O)(=O)=O": round("Cl", "O", CORNERS, 1.44) };

  type Solid = { atoms: (SolidAtom & { x: number; y: number; z: number })[]; bonds: SolidBond[] };
  /** `m` as coordinates alone give it - no charge, every bond single - with `anions` along x, 4 angstroms and more off it. */
  const salt = (m: Solid, ...anions: string[]): Solid => {
    const atoms = m.atoms.map(({ el, x, y, z }) => ({ el, x, y, z }));
    const bonds = m.bonds.map(({ a1, a2 }) => ({ a1, a2, order: 1 }));
    for (const smiles of anions) {
      const [from, x] = [atoms.length, Math.max(...atoms.map((a) => a.x)) + 5];
      const ion = placed(ANIONS[smiles], ANIONS[smiles].slice(1).map((_, k) => [0, k + 1]));
      atoms.push(...ion.atoms.map((a) => ({ ...a, x: a.x + x })));
      bonds.push(...ion.bonds.map((b) => ({ a1: b.a1 + from, a2: b.a2 + from, order: 1 })));
    }
    return { atoms, bonds };
  };
  const quiet = (m: Solid) => {
    const r = read(m);
    return [identity(unplacedOf(r).input).text, r.ordersUnknown, r.unsaid.charge];
  };

  it.each([
    ["methylammonium chloride", "C[NH3+]", "[Cl-]"],
    ["triethylamine hydrobromide", "CC[NH+](CC)CC", "[Br-]"],
    ["S-methylmethionine's iodide", "C[S+](C)CC[C@H](N)C(=O)O", "[I-]"],
    ["guanidinium perchlorate", "NC(N)=[NH2+]", "[O-]Cl(=O)(=O)=O"],
    ["benzenediazonium tetrafluoroborate", "c1ccccc1[N+]#N", "F[B-](F)(F)F"],
    ["1,3-dimethylimidazolium hexafluorophosphate", "Cn1cc[n+](C)c1", "F[P-](F)(F)(F)(F)F"],
  ])("%s", (_name, cation, anion) => {
    const m = salt(seedIn3d(cation), anion);
    expect(quiet(m)).toEqual([said(`${cation}.${anion}`), false, null]);
  });

  it("a hydrochloride whose carbons' hydrogens are not in the file", () => {
    const cation = "Oc1ccc(C[NH3+])cc1";
    expect(quiet(salt(polarOnly(seedIn3d(cation)), "[Cl-]"))).toEqual([said(`${cation}.[Cl-]`), false, null]);
  });

  it("two chlorides beside a cation of two charges; with one, the charge left is said", () => {
    const cation = "[NH3+]CC[NH3+]";
    expect(quiet(salt(seedIn3d(cation), "[Cl-]", "[Cl-]"))).toEqual([said(`${cation}.[Cl-].[Cl-]`), false, null]);
    expect(read(salt(seedIn3d(cation), "[Cl-]")).unsaid.charge).toEqual({ read: 1, given: 0, radical: true });
  });

  it("a perchlorate alone in its file, with no hydrogen missing: the ion, its charge said", () => {
    const m = placed(ANIONS["[O-]Cl(=O)(=O)=O"], [[0, 1], [0, 2], [0, 3], [0, 4]]);
    const r = read(m, true);
    expect([identity(unplacedOf(r).input).text, r.ordersUnknown, r.unsaid.charge]).toEqual([said("[O-]Cl(=O)(=O)=O"), false, { read: -1, given: 0, radical: true }]);
  });

  it("beside a molecule of no charge, the anion's is said", () => {
    const r = read(salt(seedIn3d("c1ccccc1"), "[Cl-]"));
    expect([r.ordersUnknown, r.unsaid.charge]).toEqual([false, { read: -1, given: 0, radical: true }]);
  });

  it("methylene blue: of the cation and the anion of the same atoms, the one that goes with the chloride", () => {
    const cation = "CN(C)c1ccc2N=C3C=CC(=[N+](C)C)C=C3Sc2c1";
    expect(quiet(salt(seedIn3d(cation), "[Cl-]"))).toEqual([said(`${cation}.[Cl-]`), false, null]);
  });

  it("a hydrogen half way to a chloride may be either's, and is said", () => {
    const m = salt(seedIn3d("C[NH3+]"), "[Cl-]");
    const [n, cl] = [m.atoms.findIndex((a) => a.el === "N"), m.atoms.findIndex((a) => a.el === "Cl")];
    const h = m.atoms[m.bonds.flatMap((b) => (b.a1 === n ? [b.a2] : b.a2 === n ? [b.a1] : [])).find((i) => m.atoms[i].el === "H")!];
    const beyond = (d: number) => Object.fromEntries((["x", "y", "z"] as const).map((k) => [k, h[k] + (d * (h[k] - m.atoms[n][k])) / Math.hypot(h.x - m.atoms[n].x, h.y - m.atoms[n].y, h.z - m.atoms[n].z)]));
    const near = (d: number) => read({ ...m, atoms: m.atoms.map((a, i) => (i === cl ? { ...a, ...beyond(d) } : a)) });
    expect(near(1.7).doubtful.length).toBeGreaterThan(0);
    expect(near(2.2).doubtful).toEqual([]);
  });

  it("a carbon with three bonds beside a chloride is not guessed at", () => {
    const r = read(salt(seedIn3d("C[C+](C)C"), "[Cl-]"));
    expect([r.ordersUnknown, r.atoms.some((a) => a.charge)]).toEqual([true, false]);
  });

  it("ferrocene's ion beside a hexafluorophosphate: the metal's charge is said, not the file's", () => {
    const five = [0, 1, 2, 3, 4].map((k) => [Math.cos((2 * Math.PI * k) / 5), Math.sin((2 * Math.PI * k) / 5)]);
    const ring = (z: number) => [...five.map(([x, y]) => `C ${1.208 * x} ${1.208 * y} ${z}`), ...five.map(([x, y]) => `H ${2.288 * x} ${2.288 * y} ${z}`)];
    const pairs = [1, 11].flatMap((s) => five.flatMap((_, k): [number, number][] => [[0, s + k], [s + k, s + ((k + 1) % 5)], [s + k, s + k + 5]]));
    const r = read(salt(placed(["Fe 0 0 0", ...ring(1.66), ...ring(-1.66)], pairs), "F[P-](F)(F)(F)(F)F"));
    expect([r.ordersUnknown, r.unsaid.ions, r.unsaid.charge]).toEqual([false, ["Fe"], null]);
  });
});

describe("a molecule in 3D drawn as its SMILES is", () => {
  it("tetrodotoxin and beta-D-glucose: the same marks on the same bonds, at the same places", async () => {
    for (const smiles of [benchSmiles("Tetrodotoxin"), "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"]) {
      const [typed, solid] = [await structureFromSmiles(smiles, MENO), (await formulaOf(noPlugin, seedIn3d(smiles), 0, MENO)).model];
      const marks = (m: typeof solid) => m.bonds.flatMap((b) => (b.stereo ? [`${b.a}-${b.b} ${b.stereo} ${b.narrow ?? ""}`] : [])).sort();
      expect(marks(solid), smiles).toEqual(marks(typed));
      solid.atoms.forEach((a, i) => expect([a.el, Math.hypot(a.x - typed.atoms[i].x, a.y - typed.atoms[i].y) < 1e-6], `${smiles} ${i}`).toEqual([typed.atoms[i].el, true]));
    }
  }, 120000);
});
