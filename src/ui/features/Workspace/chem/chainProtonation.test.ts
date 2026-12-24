import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { inventedChain, type InventedResidue } from "../../../../testing/inventedChain";
import type { Component } from "../../../../lib/chem/ccd";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D, Turn3D } from "../store/types";
import { isSkeleton, noHydrogensInFile, ordersUnknown, stillBare, stillBareMark, withComponents, withoutHMark } from "../utils/completeness";
import { readCarried3D } from "../utils/copyPaste";
import { knownOfMolecules } from "../utils/written";
import { poseOf, seenOnPage, solidOf } from "../utils/molecule3d";
import { canAskDictionary } from "./bondOrders";
import { addChainHydrogens, canAddToChains, chainsAsked, chosenOf, residueName, rowsOf, saidOfChains, totalOf } from "./chainProtonation";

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
  it("adds nothing until each histidine is chosen; then all of it in one step, taken back by one undo", () => {
    const { doc, store, molecule } = editor(opened(CHAIN));
    const before = molecule();
    expect([isSkeleton(before), canAddToChains(before)]).toEqual([true, true]);
    const p = chainsAsked(before)!;
    const start = p.survey.sites.map((s) => s.start);
    expect(totalOf(p, start)).toBeNull();
    expect(() => addChainHydrogens(store, p, start)).toThrow("Choose each histidine's hydrogens first.");
    expect(molecule()).toEqual(before);

    const his = p.survey.sites.flatMap((s, k) => (s.kind === "his" ? [k] : []));
    const chosen = start.map((c, k) => (k === his[0] ? "epsilon" : k === his[1] ? "both" : c));
    // (Gly 5 with its NH3+, His 7 and 8, Asp 4; charges 1 + 0 - 1 + 1 - 1)
    expect(totalOf(p, chosen)).toEqual({ hydrogens: 24, charge: 0 });
    addChainHydrogens(store, p, chosen);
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

  it("leaves every atom that was there where it is seen, the molecule turned and magnified", () => {
    const { store, molecule } = editor({ ...opened(CHAIN), at: { x: 40, y: -7, z: 90 }, magnified: 2 });
    store.getState().setTurn3d(molecule().id, new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, -0.7)).toArray() as Turn3D);
    const seen = (m: Molecule3D) => seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", store.getState().turns3d[m.id])).map(({ x, y, z }) => ({ x, y, z }));
    const before = seen(molecule());
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
    const after = seen(molecule());
    expect(molecule().at).not.toEqual({ x: 40, y: -7, z: 90 });
    const off = Math.max(...before.map((a, i) => Math.hypot(a.x - after[i].x, a.y - after[i].y, a.z - after[i].z)));
    expect(off).toBeLessThan(1e-3);
  });

  it("keeps what was chosen through a copy and a saved file, and the dictionary asked after it", () => {
    const { store, molecule } = editor(opened(CHAIN));
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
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

  it("says how many residues were left, and does not take the entry for whole", () => {
    const { store, molecule } = editor(opened([{ name: "GLY" }, { name: "LYS", without: ["NZ"] }, { name: "GLY", end: true }]));
    // (none has any yet, and that is said another way)
    expect(stillBareMark(molecule())).toBeNull();
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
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
  it.each(STILL)("stays a skeleton, with no charge or spin, while it has %s without hydrogens", (_, residues, extra, mark) => {
    const { store, molecule } = editor(opened(residues, extra));
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    expect([noHydrogensInFile(m), isSkeleton(m), stillBareMark(m)]).toEqual([false, true, mark]);
    expect(knownOfMolecules([m])).not.toHaveProperty("charge");
    expect(knownOfMolecules([m])).not.toHaveProperty("multiplicity");
  });

  it("is whole, its charge and spin known, once every atom that carries hydrogens has them - its caps' too", () => {
    const { store, molecule } = editor(opened([{ name: "ACE" }, { name: "ASP" }, { name: "NH2" }]));
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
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

  it("takes away a bond of a residue's to water, which a molecule saved before may have, and with undo gives it back", () => {
    const m = opened([{ name: "GLY" }, { name: "ASP" }, { name: "GLY", end: true }], { waters: [[1, "OD2", 1.25]] });
    const [od2, o] = [m.biopolymer!.names.indexOf("OD2"), m.atoms.length - 1];
    expect(m.bonds.some((b) => b.a2 === o)).toBe(false);
    const { doc, store, molecule } = editor({ ...m, bonds: [...m.bonds, { a1: od2, a2: o, order: 1 }] });
    const before = molecule();
    const p = chainsAsked(before)!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    expect(molecule().bonds.filter((b) => b.a1 === o || b.a2 === o)).toEqual([]);
    expect(molecule().atoms[od2].charge).toBe(-1);
    doc.undo();
    expect(molecule()).toEqual(before);
  });

  it("adds nothing to a molecule changed while the card was open, and is not offered where there are hydrogens, or frames", () => {
    const { store, molecule } = editor(opened([{ name: "GLY" }, { name: "SER", end: true }]));
    const p = chainsAsked(molecule())!;
    const chosen = p.survey.sites.map((s) => s.start);
    // (its atoms given anew, the same: still what was asked)
    store.getState().changeMolecule3d("same", molecule().id, (m) => ({ ...m, atoms: [...m.atoms] }));
    // (an atom gone: not)
    store.getState().changeMolecule3d("rename", molecule().id, (m) => ({ ...m, biopolymer: { ...m.biopolymer!, names: m.biopolymer!.names.map((x) => (x === "OG" ? "XX" : x)) } }));
    const now = molecule();
    expect(() => addChainHydrogens(store, p, chosen)).toThrow("The molecule changed while this was open");
    expect(molecule()).toEqual(now);
    const m = p.of as unknown as Molecule3D;
    expect(canAddToChains({ ...m, frames: [[]] as unknown as Molecule3D["frames"] })).toBe(false);
    expect(canAddToChains({ ...m, wholeWithoutH: true })).toBe(false);
    expect(canAddToChains({ ...m, atoms: m.atoms.map((a, i) => (i ? a : { ...a, el: "H" })) })).toBe(false);
    expect(canAddToChains({ ...m, biopolymer: undefined })).toBe(false);
  });

  it("gives all the others theirs where one residue is bonded as none is: a glycine by its alpha carbon", () => {
    const { store, molecule } = editor(opened([{ name: "CYS" }, { name: "ALA" }, { name: "ALA" }, { name: "GLY" }, { name: "ALA", end: true }], { links: [[0, "SG", 3, "CA"]] }));
    const p = chainsAsked(molecule())!;
    expect(saidOfChains(p).map((s) => [s.said, ...s.residues.map((r) => r.name)])).toContainEqual(["Bonded to another residue", "CYS 1 (A)–GLY 4 (A)"]);
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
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
