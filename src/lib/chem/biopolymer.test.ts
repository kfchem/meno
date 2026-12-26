import { describe, expect, it } from "vitest";
import type { PdbAtom } from "./pdb";
import {
  biopolymerOf,
  chainLayers,
  chainPartsShown,
  chainRuns,
  chainsChanged,
  chainsShown,
  readBiopolymer,
  readChainsDrawn,
  residuesAmong,
  ribbonAtoms,
  traceKind,
  type ChainsChange,
  type ChainsDrawn,
} from "./biopolymer";

/** A PDB atom of a residue, its other fields as a plain entry has them. */
const atom = (name: string, element: string, resName: string, chainID: string, resSeq: number, x: number, y = 0, z = 0, record: PdbAtom["record"] = "ATOM"): PdbAtom => ({
  record,
  serial: 0,
  name,
  altLoc: "",
  resName,
  chainID,
  resSeq,
  iCode: "",
  x,
  y,
  z,
  element,
});

/**
 * Chain A: five residues, alpha carbons 3.8 Å apart along x, each with its
 * carbonyl oxygen; then one 9 Å further on (a break). A ligand, a calcium
 * ion (named CA, but no carbon) and a water.
 */
const atoms: PdbAtom[] = [
  ...[1, 2, 3, 4, 5].flatMap((k) => [atom("N", "N", "ALA", "A", k, 3.8 * k - 1), atom("CA", "C", "ALA", "A", k, 3.8 * k), atom("O", "O", "ALA", "A", k, 3.8 * k + 0.5, 1.2)]),
  atom("CA", "C", "GLY", "A", 6, 3.8 * 5 + 9),
  atom("C1", "C", "LIG", "A", 101, 0, 5, 0, "HETATM"),
  atom("CA", "Ca", "CA", "A", 102, 0, 8, 0, "HETATM"),
  atom("O", "O", "HOH", "A", 201, 0, -8, 0, "HETATM"),
];
const res = (seqNum: number) => ({ resName: "ALA", chainID: "A", seqNum, iCode: "" });

describe("a PDB entry's chains", () => {
  const bp = biopolymerOf(atoms, [{ serNum: 1, helixID: "1", init: res(2), end: res(4), helixClass: 1 }], [])!;

  it("keeps each atom's name and residue, and each residue's secondary structure from the records", () => {
    expect(bp.names.slice(0, 3)).toEqual(["N", "CA", "O"]);
    expect(bp.residues).toHaveLength(9);
    expect(bp.residues[0]).toEqual({ name: "ALA", chain: "A", seq: 1, iCode: "", standard: true });
    expect(bp.residues[6].standard).toBe(false);
    expect(bp.structure.slice(0, 6)).toEqual([null, "helix", "helix", "helix", null, null]);
  });

  it("keeps which residues the entry says are an expression tag's, and reads that back from a copy", () => {
    const tagged = biopolymerOf(atoms, [], [], [res(2), res(77)])!;
    expect(tagged.residues.map((r) => r.tag)).toEqual([undefined, true, ...Array(7).fill(undefined)]);
    expect(readBiopolymer(JSON.parse(JSON.stringify(tagged)), atoms.length)).toEqual(tagged);
    expect(readBiopolymer({ ...tagged, residues: tagged.residues.map((r) => ({ ...r, tag: 1 })) }, atoms.length)).toBeUndefined();
  });

  it("is no biopolymer without an alpha carbon or a nucleic acid's phosphorus", () => {
    expect(biopolymerOf([atom("C1", "C", "LIG", "A", 1, 0, 0, 0, "HETATM")], [], [])).toBeUndefined();
    expect(traceKind("CA", "Ca")).toBeNull();
    expect(traceKind("P", "P")).toBe("nucleic");
  });

  it("draws runs of residues whose backbone atoms are near, breaking where they are not; a lone residue is drawn as atoms", () => {
    const xyz = atoms.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
    const runs = chainRuns(bp, xyz);
    expect(runs).toHaveLength(1);
    expect(runs[0].residues).toEqual([0, 1, 2, 3, 4]);
    expect(runs[0].trace).toEqual([1, 4, 7, 10, 13]);
    expect(runs[0].guide).toEqual([2, 5, 8, 11, 14]);
    // what the ribbon stands for, and water, is not drawn as atoms; the ligand, the ion and the lone residue are
    const hidden = ribbonAtoms(bp, xyz);
    expect([...hidden.slice(0, 15)].every((h) => h === 1)).toBe(true);
    expect([...hidden.slice(15)]).toEqual([0, 0, 0, 1]);
  });

  it("draws a residue's side chain - from its alpha carbon, not its backbone - where it comes near a ligand", () => {
    // a ligand atom 3 A from residue 3's alpha carbon
    const near = [...atoms.slice(0, 15), atom("CB", "C", "ALA", "A", 3, 3.8 * 3, -1.5, 0), atom("C1", "C", "LIG", "A", 101, 3.8 * 3, 3, 0, "HETATM")];
    const nbp = biopolymerOf(near, [], [])!;
    const xyz = near.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
    const hidden = ribbonAtoms(nbp, xyz);
    // residue 3: N, CA, O; then its CB; then the ligand
    expect([hidden[6], hidden[7], hidden[8]]).toEqual([1, 0, 1]);
    expect([hidden[15], hidden[16]]).toEqual([0, 0]);
    // residue 1, far from it: all its ribbon's
    expect([hidden[0], hidden[1], hidden[2]]).toEqual([1, 1, 1]);
  });

  it("reads back from a copy as it was, and not where it does not fit its molecule", () => {
    const back = readBiopolymer(JSON.parse(JSON.stringify(bp)), atoms.length);
    expect(back).toEqual(bp);
    expect(readBiopolymer(bp, atoms.length - 1)).toBeUndefined();
    expect(readBiopolymer({ ...bp, structure: bp.structure.map(() => "sheet") }, atoms.length)).toBeUndefined();
    // (where a chain ends, and a residue that ATOM records gave: said, or not at all)
    const said = (r: object) => readBiopolymer({ ...bp, residues: bp.residues.map((x, i) => (i ? x : { ...x, ...r })) }, atoms.length);
    expect(said({ ends: true, asAtoms: true })?.residues[0]).toMatchObject({ ends: true, asAtoms: true });
    expect([said({ ends: 1 }), said({ asAtoms: "yes" })]).toEqual([undefined, undefined]);
    // (and with it what its file says of its atoms and of the entry)
    const kept = { ...bp, occupancies: atoms.map(() => 0.5), tempFactors: atoms.map((_, i) => i), entry: { title: "AN INVENTED ENTRY" } };
    expect(readBiopolymer(JSON.parse(JSON.stringify(kept)), atoms.length)).toEqual(kept);
    expect(readBiopolymer({ ...kept, occupancies: [0.5] }, atoms.length)).toBeUndefined();
  });
});

describe("hydrogens listed apart from their residues' other atoms", () => {
  /** A residue's nitrogen and alpha carbon at `y`, and a hydrogen of each. */
  const heavy = (seq: number, y: number, name = "ALA") => [atom("N", "N", name, "A", seq, 0, y), atom("CA", "C", name, "A", seq, 1.45, y)];
  const theirs = (seq: number, y: number, name = "ALA") => [atom("H", "H", name, "A", seq, -0.6, y + 0.8), atom("HA", "H", name, "A", seq, 2, y + 0.9)];
  const read = (listed: PdbAtom[]) => {
    const { residues, residueOf } = biopolymerOf(listed, [], [])!;
    return { residues: residues.map((r) => `${r.name} ${r.seq}`), residueOf };
  };

  it("are of the residue of their name, number and chain nearest them, wherever they are listed", () => {
    const all = [...heavy(1, 0), ...heavy(2, 6), ...theirs(2, 6), ...theirs(1, 0)];
    expect(read(all)).toEqual({ residues: ["ALA 1", "ALA 2"], residueOf: [0, 0, 1, 1, 1, 1, 0, 0] });
    expect(read([...theirs(1, 0), ...heavy(2, 6), ...heavy(1, 0), ...theirs(2, 6)])).toEqual({ residues: ["ALA 2", "ALA 1"], residueOf: [1, 1, 0, 0, 1, 1, 0, 0] });
    // (one number two residues' far apart, as a file past the format's numbers gives it)
    const twice = [...heavy(1, 0), ...heavy(2, 6), ...heavy(1, 50), ...theirs(1, 50), ...theirs(2, 6), ...theirs(1, 0)];
    expect(read(twice)).toEqual({ residues: ["ALA 1", "ALA 2", "ALA 1"], residueOf: [0, 0, 1, 1, 2, 2, 2, 2, 1, 1, 0, 0] });
  });

  it("stay as they are listed where no residue of their name, number and chain has an atom near", () => {
    const [h, ha] = theirs(1, 0);
    // (one 40 angstroms off; the other its residue's)
    expect(read([...heavy(1, 0), ...heavy(2, 6), { ...h, z: 40 }, ha])).toEqual({ residues: ["ALA 1", "ALA 2", "ALA 1"], residueOf: [0, 0, 1, 1, 2, 0] });
    // (as near, but said to be another residue's: by name, by number, by chain)
    for (const other of [{ resName: "UNL" }, { resSeq: 7 }, { chainID: "B" }]) {
      expect(read([...heavy(1, 0), ...heavy(2, 6), ...theirs(1, 0).map((a) => ({ ...a, ...other }))]).residueOf).toEqual([0, 0, 1, 1, 2, 2]);
    }
  });

  it("make water of a dynamics program's water whole, and no chain's residue of a ligand by the records they are written in", () => {
    const water = [atom("OW", "O", "SOL", "W", 9, 0, -20), atom("HW1", "H", "SOL", "W", 9, 0.96, -20), atom("HW2", "H", "SOL", "W", 9, -0.24, -19.07)];
    const ligand = atom("C1", "C", "LIG", "A", 101, 0, 12, 0, "HETATM");
    const bp = biopolymerOf([...heavy(1, 0), ligand, water[0], ...theirs(1, 0), atom("H1", "H", "LIG", "A", 101, 1, 12), atom("H2", "H", "LIG", "A", 101, -1, 12), ...water.slice(1)], [], [])!;
    expect(bp.residues.map((r) => [r.name, r.standard, r.water])).toEqual([["ALA", true, undefined], ["LIG", false, undefined], ["SOL", false, true]]);
  });
});

describe("water, as dynamics programs name it", () => {
  // the chain of five, with a ligand by residue 3 - and a hundred waters on a grid round it, each named as a program names it
  const base = [...atoms.slice(0, 15), atom("C1", "C", "LIG", "A", 101, 3.8 * 3, 3, 0, "HETATM")];
  const waters = (name: string, record: PdbAtom["record"] = "HETATM") =>
    Array.from({ length: 100 }, (_, k) => {
      const [x, y, z] = [(k % 10) * 3.1 - 8, Math.floor(k / 10) * 3.1 - 14, 6];
      return [atom("OW", "O", name, "W", 300 + k, x, y, z, record), atom("HW1", "H", name, "W", 300 + k, x + 0.96, y, z, record), atom("HW2", "H", name, "W", 300 + k, x - 0.24, y + 0.93, z, record)];
    }).flat();
  const last = <T>(xs: readonly T[]) => xs[xs.length - 1];
  const drawn = (all: PdbAtom[]) => {
    const bp = biopolymerOf(all, [], [])!;
    const hidden = ribbonAtoms(bp, all.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z })));
    return { bp, count: hidden.filter((h) => !h).length };
  };

  it("is water whether named HOH, or SOL, WAT or TIP3 as GROMACS, Amber and CHARMM write it - written as ATOM records or HETATM", () => {
    const hoh = drawn([...base, ...waters("HOH")]);
    // (the ligand, and residue 3's side chain about it: what is left drawn - named as no water, every water too)
    expect(hoh.count).toBeLessThan(10);
    expect(drawn([...base, ...waters("XWT")]).count).toBeGreaterThan(hoh.count + 290);
    for (const [name, record] of [["SOL", "ATOM"], ["WAT", "HETATM"], ["TIP3", "ATOM"], ["TIP4", "ATOM"], ["TIP", "ATOM"]] as const) {
      const md = drawn([...base, ...waters(name, record)]);
      expect(md.count).toBe(hoh.count);
      expect(last(md.bp.residues)).toMatchObject({ name, water: true, standard: false });
    }
  });

  it("is not where a residue of the name is no water by its atoms - L-sorbose (SOL); nor ever a component named as no program's water, as thymidine 3'-phosphate (T3P)", () => {
    const sorbose = [
      ...["C1", "C2", "C3", "C4", "C5", "C6"].map((n, k) => atom(n, "C", "SOL", "B", 401, k * 1.5, 12, 0, "HETATM")),
      ...["O1", "O2", "O3", "O4", "O5", "O6"].map((n, k) => atom(n, "O", "SOL", "B", 401, k * 1.5, 13.4, 0, "HETATM")),
    ];
    const t3p = [atom("P", "P", "T3P", "B", 402, 0, 20, 0, "HETATM"), atom("O1P", "O", "T3P", "B", 402, 1.5, 20, 0, "HETATM")];
    const bp = biopolymerOf([...base, ...sorbose, ...t3p], [], [])!;
    expect(bp.residues.find((r) => r.name === "SOL")!.water).toBeUndefined();
    expect(bp.residues.find((r) => r.name === "T3P")!.water).toBeUndefined();
    // (and so drawn: the sugar's twelve atoms and the phosphate's two)
    const all = [...base, ...sorbose, ...t3p];
    const hidden = ribbonAtoms(bp, all.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z })));
    expect([...hidden.slice(base.length)].every((h) => h === 0)).toBe(true);
    // (a lone oxygen named SOL - a crystal water without its hydrogens - is water; one with three hydrogens is not)
    expect(last(biopolymerOf([...base, atom("O", "O", "SOL", "W", 1, 0, -20)], [], [])!.residues).water).toBe(true);
    const h3 = [atom("O", "O", "SOL", "W", 1, 0, -20), ...[1, 2, 3].map((k) => atom(`H${k}`, "H", "SOL", "W", 1, k, -20))];
    expect(last(biopolymerOf([...base, ...h3], [], [])!.residues).water).toBeUndefined();
  });

  it("is each water where a file past the format's 9,999 residues numbers them over again: a residue is its atoms listed together, not every atom of its number", () => {
    // (a hundred waters in the chain's own chain A, numbered 0 to 49 and again 0 to 49: each number two waters far apart, some the chain's residues')
    const wrapped = waters("SOL", "ATOM").map((a, i) => ({ ...a, chainID: "A", resSeq: Math.floor(i / 3) % 50 }));
    const md = drawn([...base, ...wrapped]);
    expect(md.bp.residues.filter((r) => r.name === "SOL")).toHaveLength(100);
    expect(md.bp.residues.filter((r) => r.water)).toHaveLength(100);
    expect(md.bp.residues.slice(0, 5).map((r) => [r.name, r.seq])).toEqual([1, 2, 3, 4, 5].map((k) => ["ALA", k]));
    expect(md.count).toBe(drawn([...base, ...waters("HOH")]).count);
    // (a helix's residues, as its record numbers them: the first residues so numbered)
    const bp = biopolymerOf([...base, ...wrapped], [{ serNum: 1, helixID: "1", init: res(2), end: res(4), helixClass: 1 }], [])!;
    expect(bp.structure.slice(0, 5)).toEqual([null, "helix", "helix", "helix", null]);
    expect(bp.structure.slice(5).every((s) => s === null)).toBe(true);
  });

  it("reads back from a copy as water", () => {
    const { bp } = drawn([...base, ...waters("WAT")]);
    expect(readBiopolymer(JSON.parse(JSON.stringify(bp)), base.length + 300)).toEqual(bp);
  });
});

describe("what is seen of an entry's chains: its ribbon and its atoms, two layers", () => {
  // Chain A: six residues, each its N, CA, C, O and a side chain of two carbons, the third a proline; chain B: three more, 40 A
  // off. A ligand's one atom 4.0 A from residue 4's side chain, and farther than that from every other; and a water.
  const NAMES = ["N", "CA", "C", "O", "CB", "CG"];
  const residue = (chain: string, seq: number, x: number, y: number, name = "LEU") => [
    atom("N", "N", name, chain, seq, x - 1.2, y, 0.5),
    atom("CA", "C", name, chain, seq, x, y, 0),
    atom("C", "C", name, chain, seq, x + 1.2, y, 0.5),
    atom("O", "O", name, chain, seq, x + 1.2, y, 1.7),
    atom("CB", "C", name, chain, seq, x, y + 1.5, 0),
    atom("CG", "C", name, chain, seq, x, y + 3, 0),
  ];
  const all = [
    ...[1, 2, 3, 4, 5, 6].flatMap((k) => residue("A", k, 3.8 * k, 0, k === 3 ? "PRO" : "LEU")),
    ...[1, 2, 3].flatMap((k) => residue("B", k, 3.8 * k, -40)),
    atom("ZN", "Zn", "ZN", "A", 101, 3.8 * 4, 7, 0, "HETATM"),
    atom("O", "O", "HOH", "A", 201, 0, 20, 0, "HETATM"),
  ];
  const bp = biopolymerOf(all, [], [])!;
  const xyz = all.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
  const [ION, WATER] = [54, 55];
  /** The atoms drawn, as "A4 CB". */
  const drawn = (ribbons: boolean, said?: ChainsDrawn) =>
    [...chainLayers(bp, xyz, ribbons, said).left].flatMap((l, i) => (l ? [] : [i === ION ? "ion" : i === WATER ? "water" : `${bp.residues[bp.residueOf[i]].chain}${bp.residues[bp.residueOf[i]].seq} ${bp.names[i]}`]));
  const whole = (r: string, names = NAMES) => names.map((n) => `${r} ${n}`);
  const side = (r: string) => whole(r, ["CA", "CB", "CG"]);
  const chainsWithRibbon = (ribbons: boolean, said?: ChainsDrawn) => chainLayers(bp, xyz, ribbons, said).runs.map((r) => bp.residues[r.residues[0]].chain);
  const change = (ribbons: boolean, said: ChainsDrawn | undefined, ...changes: ChainsChange[]) => changes.reduce((s, c) => chainsChanged(bp, xyz, ribbons, s, c), said);
  // (the fourth residue of chain A is the fourth of the entry, and so on)
  const [A3, A4, A5] = [2, 3, 4];

  it("opens, in a look of ribbons, with the ribbon, what is bound and the side chain near it; in a look of atoms, with every atom", () => {
    expect(chainsWithRibbon(true)).toEqual(["A", "B"]);
    expect(drawn(true)).toEqual([...side("A4"), "ion"]);
    expect(chainLayers(bp, xyz, true).through).toBeNull();
    expect(chainsWithRibbon(false)).toEqual([]);
    expect(drawn(false)).toHaveLength(all.length);
  });

  it("shows a residue asked for from its alpha carbon outward, its ribbon going through that atom - a proline with the nitrogen its ring closes on", () => {
    const one = change(true, undefined, { residues: [A5], atoms: true });
    expect(one).toEqual({ residues: { shown: [A5] } });
    expect(drawn(true, one)).toEqual([...side("A4"), ...side("A5"), "ion"]);
    // (the residue near the ion, drawn as the look has it, is not one asked for: its ribbon goes past it as before)
    expect([...chainLayers(bp, xyz, true, one).through!]).toEqual(bp.residues.map((_, r) => (r === A5 ? 1 : 0)));
    const proline = change(true, undefined, { residues: [A3], atoms: true });
    expect(drawn(true, proline)).toEqual([...whole("A3", ["N", "CA", "CB", "CG"]), ...side("A4"), "ion"]);
  });

  it("draws the backbone of what it shows where the ribbon is hidden, and only there", () => {
    const said = change(true, undefined, { residues: [A5], atoms: true }, { chains: ["A"], ribbon: false });
    expect(chainsWithRibbon(true, said)).toEqual(["B"]);
    expect(drawn(true, said)).toEqual([...whole("A4"), ...whole("A5"), "ion"]);
    expect(chainLayers(bp, xyz, true, said).through).toBeNull();
    // (no atom of the chain whose ribbon went is drawn for it: the two are apart)
    expect(drawn(true, { ribbon: false })).toEqual([...whole("A4"), "ion"]);
  });

  it("hides every atom of the chains, what is bound to them still drawn; shows every atom, its water too, the ribbon as it was", () => {
    expect(drawn(true, change(true, undefined, { atoms: "hidden" }))).toEqual(["ion"]);
    const shown = change(true, undefined, { atoms: "shown" });
    expect(drawn(true, shown)).toHaveLength(all.length);
    expect(chainsWithRibbon(true, shown)).toEqual(["A", "B"]);
    expect(chainLayers(bp, xyz, true, shown).through).toBeNull();
    // one residue's alone hidden, near what is bound or among every atom
    expect(drawn(true, change(true, undefined, { residues: [A4], atoms: false }))).toEqual(["ion"]);
    expect(drawn(false, change(false, undefined, { residues: [A4], atoms: false }))).toEqual(drawn(false).filter((n) => !n.startsWith("A4 ")));
    // one chain's alone: whole, and no water
    expect(drawn(true, change(true, undefined, { chains: ["B"], atoms: "shown" }))).toEqual([...side("A4"), ...whole("B1"), ...whole("B2"), ...whole("B3"), "ion"]);
  });

  it("draws a ribbon over every atom in a look of atoms, and what a look of ribbons opens with, asked for there", () => {
    const over = change(false, undefined, { ribbon: true });
    expect(over).toEqual({ ribbon: true });
    expect(chainsWithRibbon(false, over)).toEqual(["A", "B"]);
    expect(drawn(false, over)).toHaveLength(all.length);
    expect(drawn(false, change(false, over, { atoms: "near" }))).toEqual(drawn(true));
  });

  it("keeps nothing where a choice comes to what the look has: each way back is nothing said", () => {
    const some = change(true, undefined, { residues: [A5, 6], atoms: true }, { chains: ["B"], atoms: "hidden" });
    // (chain B's own residue hidden with it; near nothing bound, it has none drawn as the look has it: nothing to say of it)
    expect(some).toEqual({ residues: { shown: [A5] } });
    const hidden = change(true, undefined, { residues: [A5, 6], atoms: true }, { chains: ["A"], atoms: "hidden" });
    expect(hidden).toEqual({ chains: [{ chain: "A", atoms: "hidden" }], residues: { shown: [6] } });
    expect(drawn(true, hidden)).toEqual([...side("B1"), "ion"]);
    expect(change(true, hidden, { chains: ["A"], atoms: "near" })).toEqual({ residues: { shown: [6] } });
    // (in an entry with every atom shown, one chain back to those near what is bound)
    expect(drawn(true, change(true, undefined, { atoms: "shown" }, { chains: ["A", "B"], atoms: "near" }))).toEqual([...side("A4"), "ion", "water"]);
    expect(change(true, some, { atoms: "near" })).toBeUndefined();
    expect(change(true, undefined, { residues: [A5], atoms: true }, { residues: [A5], atoms: false })).toBeUndefined();
    expect(change(true, undefined, { residues: [A4], atoms: true })).toBeUndefined();
    expect(change(true, undefined, { residues: [A4], atoms: false })).toEqual({ residues: { hidden: [A4] } });
    expect(change(true, undefined, { chains: ["A"], ribbon: false }, { ribbon: true })).toBeUndefined();
    expect(change(true, undefined, { ribbon: false }, { ribbon: true })).toBeUndefined();
    expect(change(false, undefined, { ribbon: true }, { atoms: "hidden" }, { atoms: "shown" }, { ribbon: false })).toBeUndefined();
    // (a residue of what is bound is none of the chains': nothing to say of it)
    expect(change(true, undefined, { residues: [bp.residueOf[ION]], atoms: false })).toBeUndefined();
  });

  it("never leaves nothing to see: hiding the last layer shows the other", () => {
    // (the ion and the water gone: a chain alone, near nothing)
    const alone = all.slice(0, 36);
    const abp = biopolymerOf(alone, [], [])!;
    const axyz = alone.map((a) => ({ el: a.element, x: a.x, y: a.y, z: a.z }));
    const noRibbon = chainsChanged(abp, axyz, true, undefined, { ribbon: false });
    expect(noRibbon).toEqual({ ribbon: false, atoms: "shown" });
    expect(chainsChanged(abp, axyz, true, noRibbon, { atoms: "hidden" })).toBeUndefined();
    expect(chainsChanged(abp, axyz, false, undefined, { atoms: "hidden" })).toEqual({ ribbon: true, atoms: "hidden" });
    // (a file's words that leave nothing: its ribbon)
    expect(chainLayers(abp, axyz, true, { ribbon: false, atoms: "hidden" }).runs).toHaveLength(1);
  });

  it("says what is seen, for its menus: all, none or some of each layer", () => {
    expect(chainsShown(bp, xyz, true)).toEqual({ ribbon: "shown", atoms: "near", bound: true });
    expect(chainsShown(bp, xyz, false)).toEqual({ ribbon: "hidden", atoms: "shown", bound: true });
    const said = change(true, undefined, { chains: ["A"], ribbon: false }, { residues: [A5], atoms: true });
    expect(chainsShown(bp, xyz, true, said)).toEqual({ ribbon: "some", atoms: null, bound: true });
    expect(chainPartsShown(bp, xyz, true, said, ["A"], [A5])).toEqual({ ribbon: "hidden", atoms: null, bound: true, residues: "shown" });
    expect(chainPartsShown(bp, xyz, true, said, ["A", "B"], [A5, 1])).toEqual({ ribbon: "some", atoms: null, bound: true, residues: "some" });
    expect(chainPartsShown(bp, xyz, true, said, ["B"], [7])).toEqual({ ribbon: "shown", atoms: "hidden", bound: false, residues: "hidden" });
    expect(chainPartsShown(bp, xyz, true, change(true, said, { chains: ["B"], atoms: "shown" }), ["B"], [7])).toEqual({ ribbon: "shown", atoms: "shown", bound: false, residues: "shown" });
    expect(chainPartsShown(bp, xyz, true, undefined, ["A"], [A4])).toEqual({ ribbon: "shown", atoms: "near", bound: true, residues: "shown" });
    // (nothing bound: near it is none)
    const alone = biopolymerOf(all.slice(0, 36), [], [])!;
    expect(chainsShown(alone, xyz.slice(0, 36), true)).toEqual({ ribbon: "shown", atoms: "hidden", bound: false });
    expect(residuesAmong(bp, xyz, [6 * A5 + 4, 1, ION, 36])).toEqual({ residues: [0, A5, 6], chains: ["A", "B"] });
  });

  it("keeps the colour a chain's ribbon is given, whatever else is chosen of it, until it is given none", () => {
    const red = change(true, undefined, { chains: ["A"], colour: "#D55E00" });
    expect(red).toEqual({ chains: [{ chain: "A", colour: "#d55e00" }] });
    // (it says nothing of what is drawn)
    expect(chainsWithRibbon(true, red)).toEqual(["A", "B"]);
    expect(drawn(true, red)).toEqual(drawn(true));
    expect(chainsShown(bp, xyz, true, red)).toEqual(chainsShown(bp, xyz, true));
    // hidden and shown again, of the chain and of the entry; its atoms too
    expect(change(true, red, { chains: ["A"], ribbon: false })).toEqual({ chains: [{ chain: "A", ribbon: false, colour: "#d55e00" }] });
    expect(change(true, red, { chains: ["A"], ribbon: false }, { chains: ["A"], ribbon: true }, { ribbon: false }, { ribbon: true }, { atoms: "shown" }, { atoms: "near" })).toEqual(red);
    // two chains, one colour, then none of one
    expect(change(true, red, { chains: ["A", "B"], colour: "#0072b2" }, { chains: ["A"], colour: null })).toEqual({ chains: [{ chain: "B", colour: "#0072b2" }] });
    expect(change(true, red, { chains: ["A"], colour: null })).toBeUndefined();
    // read back; and not, where it is no colour
    expect(readChainsDrawn(JSON.parse(JSON.stringify({ chains: [{ chain: "A", colour: "#D55E00" }] })), bp)).toEqual(red);
    for (const colour of ["red", "#d55e0", 3, null, "#d55e00;"]) expect(readChainsDrawn({ chains: [{ chain: "A", colour }] }, bp)).toBeUndefined();
  });

  it("reads back as it was, and not where it does not fit its entry", () => {
    const said: ChainsDrawn = { ribbon: false, atoms: "shown", chains: [{ chain: "A", ribbon: true }, { chain: "B", atoms: "hidden" }], residues: { shown: [7], hidden: [A4] } };
    expect(readChainsDrawn(JSON.parse(JSON.stringify(said)), bp)).toEqual(said);
    for (const bad of [null, 3, { ribbon: "yes" }, { atoms: "all" }, { chains: [{ chain: "Z", ribbon: true }] }, { chains: {} }, { residues: { shown: [99] } }, { residues: { hidden: ["1"] } }, { residues: [1] }])
      expect(readChainsDrawn(bad, bp)).toBeUndefined();
    expect(readChainsDrawn({}, bp)).toBeUndefined();
    // (nothing carried over that it does not know)
    expect(readChainsDrawn({ ribbon: false, other: 1 }, bp)).toEqual({ ribbon: false });
  });
});
