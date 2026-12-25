import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { inventedChain, inventedPdb, type InventedResidue } from "../../../../testing/inventedChain";
import { readStructures } from "../../../../lib/io/structures";
import type { Component } from "../../../../lib/chem/ccd";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D, Turn3D } from "../store/types";
import { isSkeleton, noHydrogensInFile, ordersUnknown, stillBare, stillBareMark, withComponents, withoutHMark } from "../utils/completeness";
import { readCarried3D } from "../utils/copyPaste";
import { knownOfMolecules } from "../utils/written";
import { poseOf, seenOnPage, solidOf } from "../utils/molecule3d";
import { withoutAtoms } from "../utils/withoutAtoms";
import { canAskDictionary } from "./bondOrders";
import { addChainHydrogens, canAddToChains, canAddToWaters, chainsAsked, chosenOf, residueName, rowsOf, saidOfChains, saidOfWaters, totalOf, WATERS_AS } from "./chainProtonation";

const opened = (residues: InventedResidue[], extra?: Parameters<typeof inventedChain>[1]): Omit<Molecule3D, "id"> => ({ ...inventedChain(residues, extra), at: { x: 0, y: 0 } });

function editor(m: Omit<Molecule3D, "id">) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, m));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store, molecule: () => store.getState().molecules3d[0] };
}

const CHAIN: InventedResidue[] = [{ name: "GLY" }, { name: "HIS" }, { name: "ASP" }, { name: "HIS", end: true }];

describe("a protein's chains given hydrogens as chosen", () => {
  it("adds nothing until each histidine is chosen; then all of it in one step, taken back by one undo", async () => {
    const { doc, store, molecule } = editor(opened(CHAIN));
    const before = molecule();
    expect([isSkeleton(before), canAddToChains(before)]).toEqual([true, true]);
    const p = chainsAsked(before)!;
    const start = p.survey.sites.map((s) => s.start);
    expect(totalOf(p, start)).toBeNull();
    await expect(addChainHydrogens(store, p, start)).rejects.toThrow("Choose each histidine's hydrogens first.");
    expect(molecule()).toEqual(before);

    const his = p.survey.sites.flatMap((s, k) => (s.kind === "his" ? [k] : []));
    const chosen = start.map((c, k) => (k === his[0] ? "epsilon" : k === his[1] ? "both" : c));
    // (Gly 5 with its NH3+, His 7 and 8, Asp 4; charges 1 + 0 - 1 + 1 - 1)
    expect(totalOf(p, chosen)).toEqual({ hydrogens: 24, charge: 0, off: 0 });
    await addChainHydrogens(store, p, chosen);
    const after = molecule();
    const n = before.atoms.length;
    expect(after.atoms.length).toBe(n + 24);
    // (every atom there already where it was, and the hydrogens after them - each in its residue, by its name)
    expect(after.atoms.slice(0, n).map(({ x, y, z, el }) => ({ x, y, z, el }))).toEqual(before.atoms.map(({ x, y, z, el }) => ({ x, y, z, el })));
    expect(after.atoms.slice(n).every((a) => a.el === "H")).toBe(true);
    const names = (r: number) => after.biopolymer!.names.filter((_, i) => i >= n && after.biopolymer!.residueOf[i] === r);
    expect(names(1)).toEqual(["H", "HA", "HB2", "HB3", "HD2", "HE1", "HE2"]);
    expect(names(3)).toEqual(["H", "HA", "HB2", "HB3", "HD1", "HD2", "HE1", "HE2"]);
    // (each charge on its atom, and the ring's double bonds as the hydrogens leave them)
    const bp = after.biopolymer!;
    const called = (i: number) => `${bp.names[i]} ${bp.residues[bp.residueOf[i]].seq}`;
    expect(after.atoms.flatMap((a, i) => (a.charge ? [`${called(i)} ${a.charge}`] : []))).toEqual(["N 1 1", "OD2 3 -1", "ND1 4 1", "OXT 4 -1"]);
    expect(after.bonds.filter((b) => b.order === 2 && bp.residueOf[b.a1] === 1).map((b) => [called(b.a1), called(b.a2)].sort().join("="))).toEqual(expect.arrayContaining(["CE1 2=ND1 2", "CD2 2=CG 2", "C 2=O 2"]));
    expect([after.chainOrders, after.hydrogensAdded?.[0].by, isSkeleton(after), ordersUnknown(after, true), canAddToChains(after)]).toEqual(["chosen", "chosen", false, false, false]);

    doc.undo();
    expect(molecule()).toEqual(before);
    doc.redo();
    expect(molecule()).toEqual(after);
  });

  it("leaves every atom that was there where it is seen, the molecule turned and magnified", async () => {
    const { store, molecule } = editor({ ...opened(CHAIN), at: { x: 40, y: -7, z: 90 }, magnified: 2 });
    store.getState().setTurn3d(molecule().id, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.7)).toArray() as Turn3D);
    const seen = (m: Molecule3D) => seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", store.getState().turns3d[m.id])).map(({ x, y, z }) => ({ x, y, z }));
    const before = seen(molecule());
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
    const after = seen(molecule());
    expect(molecule().at).not.toEqual({ x: 40, y: -7, z: 90 });
    const off = Math.max(...before.map((a, i) => Math.hypot(a.x - after[i].x, a.y - after[i].y, a.z - after[i].z)));
    expect(off).toBeLessThan(1e-3);
  });

  it("keeps what was chosen through a copy and a saved file, and the dictionary asked after it", async () => {
    const { store, molecule } = editor(opened(CHAIN));
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
    const m = molecule();
    const back = readCarried3D(JSON.parse(JSON.stringify(m)))!;
    expect([back.chainOrders, back.hydrogensAdded, back.biopolymer]).toEqual(["chosen", m.hydrogensAdded, m.biopolymer]);
    expect(canAskDictionary(m)).toBe(false);
    // (an aspartic acid as the dictionary has it, uncharged: the residue keeps what was chosen)
    const bp = m.biopolymer!;
    const inAsp = m.atoms.flatMap((_, i) => (bp.residueOf[i] === 2 ? [i] : []));
    const component = {
      id: "ASP",
      atoms: inAsp.map((i) => ({ name: bp.names[i], element: m.atoms[i].el, charge: 0 })),
      bonds: m.bonds.filter((b) => inAsp.includes(b.a1) && inAsp.includes(b.a2)).map((b) => ({ a: bp.names[b.a1], b: bp.names[b.a2], order: 1 })),
    } as unknown as Component;
    const asked = withComponents(m, new Map([["ASP", component]]))!;
    expect([asked.given, asked.molecule.chainOrders]).toEqual([[], "chosen"]);
    expect(asked.molecule.atoms).toEqual(m.atoms);
  });

  it("says how many residues were left, and does not take the entry for whole", async () => {
    const { store, molecule } = editor(opened([{ name: "GLY" }, { name: "LYS", without: ["NZ"] }, { name: "GLY", end: true }]));
    // (none has any yet, and that is said another way)
    expect(stillBareMark(molecule())).toBeNull();
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    expect([stillBare(m).residues, stillBareMark(m)]).toEqual([1, "1 residue without hydrogens"]);
    expect([m.chainOrders, noHydrogensInFile(m), isSkeleton(m), ordersUnknown(m, true)]).toEqual([undefined, false, true, true]);
  });

  const STILL: [string, InventedResidue[], Parameters<typeof inventedChain>[1], string][] = [
    ["a water", [{ name: "GLY" }, { name: "SER" }, { name: "GLY", end: true }], { water: true }, "1 water without hydrogens"],
    ["a chain cut at a gap", [{ name: "GLY" }, { name: "SER" }, { name: "GLY", gap: true, seq: 9, end: true }], undefined, "2 cut chain ends without hydrogens"],
    ["an end whose last oxygen is not there", [{ name: "GLY" }, { name: "SER" }], undefined, "1 cut chain end without hydrogens"],
    ["a cap with an atom missing", [{ name: "ACE", without: ["CH3"] }, { name: "GLY", end: true }], undefined, "1 residue without hydrogens"],
  ];
  it.each(STILL)("stays a skeleton, with no charge or spin, while it has %s without hydrogens", async (_, residues, extra, mark) => {
    const { store, molecule } = editor(opened(residues, extra));
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    expect([noHydrogensInFile(m), isSkeleton(m), stillBareMark(m)]).toEqual([false, true, mark]);
    expect(knownOfMolecules([m])).not.toHaveProperty("charge");
    expect(knownOfMolecules([m])).not.toHaveProperty("multiplicity");
  });

  it("is whole, its charge and spin known, once every atom that carries hydrogens has them - its caps' too", async () => {
    const { store, molecule } = editor(opened([{ name: "ACE" }, { name: "ASP" }, { name: "NH2" }]));
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    // (N-acetylaspartamide's anion, C6H9N2O4-: its hydrogens 3 of the acetyl, 4 of the residue, 2 of the amide)
    const count = (el: string) => m.atoms.filter((a) => a.el === el).length;
    expect([count("C"), count("H"), count("N"), count("O")]).toEqual([6, 9, 2, 4]);
    expect([isSkeleton(m), stillBareMark(m), m.chainOrders, ordersUnknown(m, true)]).toEqual([false, null, "chosen", false]);
    expect(knownOfMolecules([m])).toMatchObject({ charge: -1, multiplicity: 1 });
  });

  it("counts them together in its mark", () => {
    expect(withoutHMark({ residues: 16, ends: 2, waters: 1200, others: 1 })).toBe("16 residues, 2 cut chain ends, 1,200 waters, 1 other atom without hydrogens");
    expect(withoutHMark({ residues: 0, ends: 0, waters: 0, others: 0 })).toBeNull();
  });

  it("takes away a bond of a residue's to water, which a molecule saved before may have, and with undo gives it back", async () => {
    const m = opened([{ name: "GLY" }, { name: "ASP" }, { name: "GLY", end: true }], { waters: [[1, "OD2", 1.25]] });
    const [od2, o] = [m.biopolymer!.names.indexOf("OD2"), m.atoms.length - 1];
    expect(m.bonds.some((b) => b.a2 === o)).toBe(false);
    const { doc, store, molecule } = editor({ ...m, bonds: [...m.bonds, { a1: od2, a2: o, order: 1 }] });
    const before = molecule();
    const p = chainsAsked(before)!;
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    expect(molecule().bonds.filter((b) => b.a1 === o || b.a2 === o)).toEqual([]);
    expect(molecule().atoms[od2].charge).toBe(-1);
    doc.undo();
    expect(molecule()).toEqual(before);
  });

  it("adds nothing to a molecule changed while the card was open, and is not offered where there are hydrogens, or frames", async () => {
    const { store, molecule } = editor(opened([{ name: "GLY" }, { name: "SER", end: true }]));
    const p = chainsAsked(molecule())!;
    const chosen = p.survey.sites.map((s) => s.start);
    // (its atoms given anew, the same: still what was asked)
    store.getState().changeMolecule3d("same", molecule().id, (m) => ({ ...m, atoms: [...m.atoms] }));
    // (an atom gone: not)
    store.getState().changeMolecule3d("rename", molecule().id, (m) => ({ ...m, biopolymer: { ...m.biopolymer!, names: m.biopolymer!.names.map((x) => (x === "OG" ? "XX" : x)) } }));
    const now = molecule();
    await expect(addChainHydrogens(store, p, chosen)).rejects.toThrow("The molecule changed while this was open");
    expect(molecule()).toEqual(now);
    const m = p.of as unknown as Molecule3D;
    expect(canAddToChains({ ...m, frames: [[]] as unknown as Molecule3D["frames"] })).toBe(false);
    expect(canAddToChains({ ...m, wholeWithoutH: true })).toBe(false);
    expect(canAddToChains({ ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, el: "H" })) })).toBe(false);
    expect(canAddToChains({ ...m, biopolymer: undefined })).toBe(false);
  });

  it("gives all the others theirs where one residue is bonded as none is: a glycine by its alpha carbon", async () => {
    const { store, molecule } = editor(opened([{ name: "CYS" }, { name: "ALA" }, { name: "ALA" }, { name: "GLY" }, { name: "ALA", end: true }], { links: [[0, "SG", 3, "CA"]] }));
    const p = chainsAsked(molecule())!;
    expect(saidOfChains(p).map((s) => [s.said, ...s.residues.map((r) => r.name)])).toContainEqual(["Bonded to another residue", "CYS 1 (A)–GLY 4 (A)"]);
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    const names = (r: number) => m.biopolymer!.names.filter((_, i) => m.atoms[i].el === "H" && m.biopolymer!.residueOf[i] === r);
    // (its one hydrogen on the side its three neighbours leave)
    expect(names(3)).toEqual(["H", "HA"]);
    const [h, ca] = ["HA", "CA"].map((n) => m.atoms[m.biopolymer!.names.findIndex((x, i) => x === n && m.biopolymer!.residueOf[i] === 3)]);
    const near = m.bonds.flatMap((b) => (m.atoms[b.a1] === ca ? [m.atoms[b.a2]] : m.atoms[b.a2] === ca ? [m.atoms[b.a1]] : [])).filter((a) => a !== h);
    expect(near.map((a) => a.el).sort()).toEqual(["C", "N", "S"]);
    const way = (a: typeof h) => new THREE.Vector3(a.x - ca.x, a.y - ca.y, a.z - ca.z);
    for (const a of near) expect(THREE.MathUtils.radToDeg(way(a).angleTo(way(h)))).toBeGreaterThan(100);
    expect([isSkeleton(m), stillBareMark(m)]).toEqual([false, null]);
  });
});

describe("an entry's waters, left, given hydrogens or taken off", () => {
  /** Turns as short as can be, `meanwhile` told at the pause after each how many there have been: what the page does between two. */
  const turns = (meanwhile: (n: number) => void = () => {}) => {
    let n = 0;
    return { slice: 0, most: 0, pause: async () => meanwhile(++n), count: () => n };
  };
  const het = (name: string, res: string, seq: number, x: number, y: number, z: number, el: string) =>
    `HETATM 9999 ${el.length === 2 ? name.padEnd(4) : ` ${name}`.padEnd(4)} ${res.padStart(3)} A${String(seq).padStart(4)}    ${[x, y, z].map((v) => v.toFixed(3).padStart(8)).join("")}  1.00 10.00          ${el.toUpperCase().padStart(2)}`;
  // (a chain; then a magnesium with a water on it; a water named with a copy of the entry; one by itself; two too near each other)
  const WATERS = [
    het("MG", "MG", 300, -30, 0, 0, "Mg"),
    het("O", "HOH", 401, -30, 2.07, 0, "O"),
    het("O", "HOH", 402, -30, 20, 0, "O"),
    het("O", "HOH", 403, -30, 30, 0, "O"),
    het("O", "HOH", 404, -30, 40, 0, "O"),
    het("O", "HOH", 405, -30, 42, 0, "O"),
  ];
  const LINK = `LINK         O   HOH A 402 ${" ".repeat(15)} O   HOH A 402     1555   3655  2.60`;
  const RESIDUES: InventedResidue[] = [{ name: "GLY" }, { name: "SER" }, { name: "GLY", end: true }];
  /** That entry, its waters listed before its chain (`first`) or after it. */
  function withWaters(first = false): Omit<Molecule3D, "id"> {
    const lines = inventedPdb(RESIDUES).split("\n");
    const text = [LINK, ...(first ? WATERS : []), ...lines.slice(0, -2), ...(first ? [] : WATERS), "END", ""].join("\n");
    return { ...readStructures("pdb", "waters.pdb", text).molecules3d![0], at: { x: 0, y: 0 } };
  }
  const start = (p: NonNullable<ReturnType<typeof chainsAsked>>) => p.survey.sites.map((s) => s.start);
  const names = (m: Molecule3D) => m.biopolymer!.residues.map((r) => `${r.name} ${r.seq}`);
  const said = (...a: Parameters<typeof saidOfWaters>) => saidOfWaters(...a).map((s) => [s.said, ...s.residues.map((r) => r.name)]);

  it("are left as in the entry at first, their count and what each way gives said before", async () => {
    const { store, molecule } = editor(withWaters());
    const p = chainsAsked(molecule())!;
    expect(p.waters.all).toHaveLength(5);
    expect([totalOf(p, start(p)), totalOf(p, start(p), "hydrogens"), totalOf(p, start(p), "off")]).toEqual([
      { hydrogens: 13, charge: 0, off: 0 },
      { hydrogens: 19, charge: 0, off: 0 },
      { hydrogens: 13, charge: 0, off: 3 },
    ]);
    expect(said(p, "entry")).toEqual([]);
    expect(said(p, "hydrogens")).toEqual([["2 waters too near another atom for both to be there, left without hydrogens", "HOH 404 (A)", "HOH 405 (A)"]]);
    expect(said(p, "off")).toEqual([
      ["1 water on a metal, not taken off", "HOH 401 (A)"],
      ["1 water the entry has bonded to another residue or to a copy of the entry beside it, not taken off", "HOH 402 (A)"],
    ]);
    await addChainHydrogens(store, p, start(p));
    expect([stillBare(molecule()).waters, molecule().atoms.length]).toEqual([5, p.of.atoms.length + 13]);
  });

  it("with hydrogens: two each in its residue by name, with the chains' in one step, no atom there moved", async () => {
    const { doc, store, molecule } = editor(withWaters());
    const before = molecule();
    const p = chainsAsked(before)!;
    // (what is selected of its atoms and bonds is so still)
    const chosen3d = { id: before.id, atoms: [3], bonds: [2] };
    store.setState({ chosen3d });
    await addChainHydrogens(store, p, start(p), "hydrogens");
    expect(store.getState().chosen3d).toEqual(chosen3d);
    const m = molecule();
    const n = before.atoms.length;
    expect(m.atoms.length).toBe(n + 19);
    expect(m.atoms.slice(0, n).map(({ x, y, z }) => [x, y, z])).toEqual(before.atoms.map(({ x, y, z }) => [x, y, z]));
    const bp = m.biopolymer!;
    for (const seq of [401, 402, 403]) {
      const its = bp.names.filter((_, i) => bp.residues[bp.residueOf[i]].seq === seq);
      expect(its).toEqual(["O", "H1", "H2"]);
    }
    expect(m.bonds.filter((b) => b.a2 >= n).length).toBe(19);
    expect(m.bonds.filter((b) => b.a2 >= n).every((b) => bp.residueOf[b.a1] === bp.residueOf[b.a2])).toBe(true);
    expect([stillBare(m).waters, stillBareMark(m), canAddToWaters(m)]).toEqual([2, "2 waters without hydrogens", true]);
    // (not in its file: said of the waters' atoms as of the chains')
    const o = bp.residueOf.findIndex((r) => bp.residues[r].seq === 403);
    expect(m.hydrogensAdded!.filter((h) => h.atoms.includes(o)).map((h) => h.by)).toEqual(["chosen"]);
    const back = readCarried3D(JSON.parse(JSON.stringify(m)))!;
    expect(back.biopolymer).toEqual(m.biopolymer);
    doc.undo();
    expect(molecule()).toEqual(before);
  });

  it("in turns that let the page go on: what is given is the same, and nothing is there before all of it is", async () => {
    for (const { key: as } of WATERS_AS) {
      const [once, slowly] = [editor(withWaters()), editor(withWaters())];
      const before = slowly.molecule();
      const how = turns(() => expect(slowly.molecule()).toBe(before));
      const p = chainsAsked(before)!;
      expect(await addChainHydrogens(once.store, chainsAsked(once.molecule())!, start(p), as)).toBe(true);
      expect(await addChainHydrogens(slowly.store, p, start(p), as, how)).toBe(true);
      expect(slowly.molecule()).toEqual(once.molecule());
      // (a turn for each residue of the chain at the least, and for each water given its own)
      expect(how.count()).toBeGreaterThan(as === "hydrogens" ? 12 : 7);
      slowly.doc.undo();
      expect(slowly.molecule()).toEqual(before);
    }
  });

  it("stopped after any of the turns, the last too: the molecule is as it was, with nothing to undo", async () => {
    const { doc, store, molecule } = editor(withWaters());
    const before = molecule();
    const p = chainsAsked(before)!;
    const whole = turns();
    await addChainHydrogens(editor(withWaters()).store, p, start(p), "hydrogens", whole);
    for (let last = 1; last <= whole.count(); last++) {
      const how = turns();
      expect(await addChainHydrogens(store, p, start(p), "hydrogens", { ...how, stopped: () => how.count() >= last })).toBe(false);
      expect([how.count(), molecule() === before]).toEqual([last, true]);
    }
    doc.undo();
    expect(store.getState().molecules3d).toEqual([]);
  });

  it("what is done to the molecule meanwhile is kept: moved, it is given its hydrogens where it is now; its atoms changed, nothing is", async () => {
    for (const as of ["hydrogens", "off"] as const) {
      const { store, molecule } = editor(withWaters());
      const p = chainsAsked(molecule())!;
      const still = editor(withWaters());
      await addChainHydrogens(still.store, p, start(p), as);
      const move = turns((n) => n === 3 && store.getState().changeMolecule3d("move", p.id, (m) => ({ ...m, name: "held", at: { x: m.at.x + 40, y: m.at.y - 7 } })));
      expect(await addChainHydrogens(store, p, start(p), as, move)).toBe(true);
      const { at, ...rest } = molecule();
      const { at: was, ...others } = still.molecule();
      expect(rest).toEqual({ ...others, name: "held" });
      expect([at.x - was.x, at.y - was.y].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([40, -7]);
    }
    for (const change of [
      (m: Molecule3D): Molecule3D => withoutAtoms(m, new Set([m.atoms.length - 1])),
      (m: Molecule3D): Molecule3D => ({ ...m, frames: [m.atoms.flatMap((a) => [a.x, a.y, a.z])] }),
    ]) {
      const { store, molecule } = editor(withWaters());
      const p = chainsAsked(molecule())!;
      const cut = turns((n) => n === 3 && store.getState().changeMolecule3d("change", p.id, change));
      const then = change(molecule());
      await expect(addChainHydrogens(store, p, start(p), "hydrogens", cut)).rejects.toThrow("The molecule changed while this was open");
      expect(molecule()).toEqual(then);
    }
    // (its atoms given anew, all where they were: worked out on those, and what was given them is kept)
    const same = editor(withWaters());
    const q = chainsAsked(same.molecule())!;
    const anew = turns((n) => n === 3 && same.store.getState().changeMolecule3d("name", q.id, (m) => ({ ...m, atoms: m.atoms.map((a, i) => (i ? { ...a } : { ...a, isotope: 15 })) })));
    expect(await addChainHydrogens(same.store, q, start(q), "hydrogens", anew)).toBe(true);
    expect([same.molecule().atoms[0].isotope, same.molecule().atoms.length]).toEqual([15, q.of.atoms.length + 19]);
  });

  it("nothing is done where a water has gone, or the chains were given theirs, while the card was open", async () => {
    for (const change of [
      async (m: Molecule3D): Promise<Molecule3D> => withoutAtoms(m, new Set([m.atoms.length - 1])),
      async (m: Molecule3D): Promise<Molecule3D> => {
        const other = editor(m);
        const asked = chainsAsked(other.molecule())!;
        await addChainHydrogens(other.store, asked, start(asked));
        return { ...other.molecule(), id: m.id };
      },
    ])
      for (const { key: as } of WATERS_AS) {
        const { store, molecule } = editor(withWaters());
        const p = chainsAsked(molecule())!;
        const other = await change(molecule());
        store.getState().changeMolecule3d("change", p.id, () => other);
        const now = molecule();
        expect(now.atoms.length).not.toBe(p.of.atoms.length);
        await expect(addChainHydrogens(store, p, start(p), as)).rejects.toThrow("The molecule changed while this was open");
        expect(molecule()).toBe(now);
      }
  });

  it("taken off: all but one on a metal and one a LINK record names, in one step with the chains' hydrogens", async () => {
    const { doc, store, molecule } = editor(withWaters());
    const before = molecule();
    const p = chainsAsked(before)!;
    await addChainHydrogens(store, p, start(p), "off");
    const m = molecule();
    expect(m.atoms.length).toBe(before.atoms.length + 13 - 3);
    expect(names(m)).toEqual(["GLY 1", "SER 2", "GLY 3", "MG 300", "HOH 401", "HOH 402"]);
    expect([stillBare(m).waters, stillBareMark(m)]).toEqual([2, "2 waters without hydrogens"]);
    doc.undo();
    expect(molecule()).toEqual(before);
    doc.redo();
    expect(molecule()).toEqual(m);
  });

  it("taken off from an entry saved before its links were kept: one on a metal stays, and it is said that they are not known", async () => {
    const { linksRead: _, ...bp } = withWaters().biopolymer!;
    const before = { ...bp, residues: bp.residues.map(({ linked: _, ...r }) => r) };
    const { store, molecule } = editor(readCarried3D(JSON.parse(JSON.stringify({ ...withWaters(), id: 1, biopolymer: before })))!);
    const p = chainsAsked(molecule())!;
    const unknown = "The entry's own links are not known here, and a water they name is taken off with the others. To have it stay, open the entry's file again.";
    expect(said(p, "off")).toEqual([["1 water on a metal, not taken off", "HOH 401 (A)"], [unknown]]);
    expect([said(p, "entry"), said(p, "hydrogens").map(([s]) => s)]).toEqual([[], ["2 waters too near another atom for both to be there, left without hydrogens"]]);
    expect(totalOf(p, start(p), "off")!.off).toBe(4);
    await addChainHydrogens(store, p, start(p), "off");
    expect(names(molecule())).toEqual(["GLY 1", "SER 2", "GLY 3", "MG 300", "HOH 401"]);
    // (nor known after, of those that stay)
    expect(molecule().biopolymer!.linksRead).toBeUndefined();
  });

  it("taken off where they are listed first: what is said of the other atoms is said of them still, and they are seen where they were", async () => {
    const open = withWaters(true);
    const place = (m: Omit<Molecule3D, "id">, seq: number, name: string) => m.biopolymer!.names.findIndex((x, i) => x === name && m.biopolymer!.residues[m.biopolymer!.residueOf[i]].seq === seq);
    const [n, ca, lone, og] = [place(open, 1, "N"), place(open, 1, "CA"), place(open, 403, "O"), place(open, 2, "OG")];
    const { doc, store, molecule } = editor({
      ...open,
      at: { x: 12, y: 5, z: 90 },
      measures: [{ id: 1, atoms: [n, ca] }, { id: 2, atoms: [og, lone] }] as Molecule3D["measures"],
    });
    const id = molecule().id;
    const seen = (m: Molecule3D, seq: number, name: string) => {
      const { x, y, z } = seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", store.getState().turns3d[id]))[place(m, seq, name)];
      return [x, y, z];
    };
    const before = molecule();
    const was = seen(before, 2, "OG");
    store.setState({ chosen3d: { id, atoms: [n], bonds: [] } });
    const p = chainsAsked(before)!;
    await addChainHydrogens(store, p, start(p), "off");
    const m = molecule();
    expect(m.measures).toEqual([{ id: 1, atoms: [place(m, 1, "N"), place(m, 1, "CA")] }]);
    expect(place(m, 1, "N")).toBe(n - 3);
    seen(m, 2, "OG").forEach((v, k) => expect(v).toBeCloseTo(was[k], 5));
    // (the atom selected was the third before it: another is there now)
    expect(store.getState().chosen3d).toBeNull();
    // (every bond of the chain is between the same two atoms by name)
    const bonds = (x: Molecule3D) => x.bonds.map((b) => [b.a1, b.a2].map((i) => `${x.biopolymer!.names[i]} ${x.biopolymer!.residues[x.biopolymer!.residueOf[i]].seq}`).sort().join("-")).sort();
    expect(bonds(m)).toEqual(expect.arrayContaining(bonds(before)));
    doc.undo();
    expect(molecule()).toEqual(before);
  });

  it("asked by themselves where the chains have hydrogens and a water has none", async () => {
    const { doc, store, molecule } = editor(withWaters());
    const p = chainsAsked(molecule())!;
    await addChainHydrogens(store, p, start(p));
    const given = molecule();
    expect([canAddToChains(given), canAddToWaters(given), canAddToWaters({ ...given, wholeWithoutH: true }), canAddToWaters({ ...given, frames: [[]] as unknown as Molecule3D["frames"] })]).toEqual([false, true, false, false]);
    const q = chainsAsked(given)!;
    expect([q.chains, q.survey.sites, rowsOf(q.survey), saidOfChains(q)]).toEqual([false, [], [], []]);
    expect([totalOf(q, []), totalOf(q, [], "hydrogens"), totalOf(q, [], "off")]).toEqual([
      { hydrogens: 0, charge: 0, off: 0 },
      { hydrogens: 6, charge: 0, off: 0 },
      { hydrogens: 0, charge: 0, off: 3 },
    ]);
    // (left as they are: nothing done, and no step to undo)
    await addChainHydrogens(store, q, []);
    expect(molecule()).toBe(given);
    await addChainHydrogens(store, q, [], "off");
    expect(names(molecule())).toEqual(["GLY 1", "SER 2", "GLY 3", "MG 300", "HOH 401", "HOH 402"]);
    // (its chains' own hydrogens are there still)
    expect(molecule().atoms.length).toBe(given.atoms.length - 3);
    doc.undo();
    expect(molecule()).toEqual(given);
    // (a card open for the chains does nothing once they have theirs)
    await expect(addChainHydrogens(store, p, start(p), "off")).rejects.toThrow("The molecule changed while this was open");
  });

  it("is whole with every water given hydrogens, or none left", async () => {
    for (const as of ["hydrogens", "off"] as const) {
      const { store, molecule } = editor(opened(RESIDUES, { water: true }));
      const p = chainsAsked(molecule())!;
      await addChainHydrogens(store, p, start(p), as);
      expect([isSkeleton(molecule()), stillBareMark(molecule()), canAddToWaters(molecule())]).toEqual([false, null, false]);
    }
  });
});

describe("what the card shows", () => {
  it("a row for each kind it has, histidine first, and what each stands at", () => {
    const p = chainsAsked({ id: 1, ...opened(CHAIN) })!;
    const start = p.survey.sites.map((s) => s.start);
    const rows = rowsOf(p.survey);
    expect(rows.map((r) => [r.kind, r.sites.length, chosenOf(r.kind, r.sites, start)])).toEqual([
      ["his", 2, "Choose…"],
      ["asp", 1, "COO−"],
      ["start", 1, "Charged"],
      ["end", 1, "COO−"],
    ]);
    const [one] = rows[0].sites;
    expect(chosenOf("his", rows[0].sites, start.map((c, k) => (k === one ? "delta" : c)))).toBe("One by one");
  });
  it("the residues left and why, a gap, disulfides, residues on a metal or bonded to another, by name", () => {
    const m = opened(
      [{ name: "CYS" }, { name: "LYS", without: ["CE", "NZ"] }, { name: "HIS" }, { name: "CYS" }, { name: "ASN", gap: true, seq: 12 }, { name: "GLY", seq: 13 }, { name: "SER", end: true, seq: 14 }],
      { links: [[0, "SG", 3, "SG"], [4, "ND2", 6, "OG"]], metals: [{ el: "Zn", to: [[2, "NE2"]] }] },
    );
    const p = chainsAsked({ id: 1, ...m })!;
    expect(saidOfChains(p).map((s) => [s.said, s.residues.map((r) => [r.name, ...(r.more ? [r.more] : [])].join(" "))])).toEqual([
      ["Atoms missing, left without hydrogens", ["LYS 2 (A) no CE, NZ"]],
      ["Beside a gap in the chain, or its end not in the entry", ["CYS 4 (A)", "ASN 12 (A)"]],
      ["Not known whether this is the chain's start", ["CYS 1 (A)"]],
      ["Disulfides", ["CYS 1 (A)–CYS 4 (A)"]],
      ["On a metal", ["HIS 3 (A)"]],
      ["Bonded to another residue", ["ASN 12 (A)–SER 14 (A)"]],
    ]);
  });
  it("the first and last residue of a chain, where the entry does not say whether it goes on beyond them; an end with its last atom is one", () => {
    const seqres = (names: string[]) => [`SEQRES   1 A ${String(names.length).padStart(4)}  ${names.map((n) => n.padStart(3)).join(" ")}`];
    const said = (m: ReturnType<typeof opened>) => saidOfChains(chainsAsked({ id: 1, ...m })!).map((s) => [s.said, ...s.residues.map((r) => r.name)]);
    const ENDS: InventedResidue[] = [{ name: "GLY" }, { name: "SER" }, { name: "GLY", end: true }];
    expect(said(opened(ENDS))).toEqual([["Not known whether this is the chain's start", "GLY 1 (A)"]]);
    const m = opened(ENDS, { head: seqres(["GLY", "SER", "GLY"]) });
    expect(said(m)).toEqual([]);
    // (its list of those not located has one of the first one's number, and does not say on which side)
    expect(said(opened(ENDS, { head: ["REMARK 465     ALA A     1A"] }))).toEqual([["Not known whether this is the chain's start", "GLY 1 (A)"]]);
    // (a workspace saved before Meno kept what the entry says: asked as before, and said)
    const saved = JSON.parse(JSON.stringify({ ...m, id: 1 }));
    for (const r of saved.biopolymer.residues) delete r.tip;
    const back = readCarried3D(saved)!;
    expect(said(back)).toEqual([["Not known whether this is the chain's start", "GLY 1 (A)"]]);
    expect(rowsOf(chainsAsked({ ...back, id: 1 })!.survey).map((r) => r.kind)).toEqual(["start", "end"]);
    // (a nitrogen another residue holds is no start; nor one the entry says is cut)
    expect(said(opened([{ name: "ACE" }, { name: "SER" }, { name: "NH2" }]))).toEqual([]);
    expect(said(opened(ENDS, { head: seqres(["ALA", "GLY", "SER", "GLY"]) }))).toEqual([["Beside a gap in the chain, or its end not in the entry", "GLY 1 (A)"]]);
    const RNA: InventedResidue[] = [{ name: "A", without: ["P", "OP1", "OP2"] }, { name: "G" }];
    expect(said(opened(RNA))).toEqual([["Not known whether this is the chain's start", "A 1 (A)"], ["Not known whether this is the chain's end", "G 2 (A)"]]);
    expect(said(opened(RNA, { head: seqres(["A", "G"]) }))).toEqual([]);
    expect(said(opened([{ name: "A", end: true }, { name: "G" }], { head: seqres(["A", "G"]) }))).toEqual([]);
    // (a start with its phosphate's last oxygen is one; and a ring of residues has neither, nor a residue after a gap in a chain)
    expect(said(opened([{ name: "A", end: true }, { name: "G" }]))).toEqual([["Not known whether this is the chain's end", "G 2 (A)"]]);
    const RING: InventedResidue[] = ["GLY", "ALA", "GLY", "ALA", "GLY", "ALA"].map((name) => ({ name }));
    expect(said(opened(RING, { links: [[5, "C", 0, "N"]] }))).toEqual([]);
    expect(said(opened([{ name: "ACE" }, { name: "SER" }, { name: "GLY", gap: true }, { name: "NH2" }]))).toEqual([["Beside a gap in the chain, or its end not in the entry", "SER 2 (A)", "GLY 3 (A)"]]);
  });
  it("two residues in one place, each named once and lit whole, their atoms listed in turn", () => {
    const m = opened([{ name: "GLY" }, { name: "SER" }, { name: "GLY", end: true }], { either: { at: 1, name: "ALA", inTurn: true } });
    const [twice] = saidOfChains(chainsAsked({ id: 1, ...m })!);
    expect([twice.said, twice.residues.map((r) => [r.name, r.atoms.map((i) => m.biopolymer!.names[i])])]).toEqual([
      "Two residues in one place, left without hydrogens",
      [
        ["SER 2 (A)", ["N", "CA", "C", "O", "CB", "OG"]],
        ["ALA 2 (A)", ["N", "CA", "C", "O", "CB"]],
      ],
    ]);
  });
  it("names a residue as pointing at it does", () => {
    const r = { chain: "B", seq: 57, iCode: "A", standard: true };
    expect([residueName({ ...r, name: "HIS" }), residueName({ ...r, name: "DA", chain: "" })]).toEqual(["HIS 57A (B)", "DA 57A"]);
  });
});
