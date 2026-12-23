import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { inventedChain, type InventedResidue } from "../../../../testing/inventedChain";
import type { Component } from "../../../../lib/chem/ccd";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { connectStoreToDocument, createEditorStore } from "../store";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import type { Molecule3D, Turn3D } from "../store/types";
import { isSkeleton, noHydrogensInFile, ordersUnknown, residuesWithoutH, withComponents, withoutHMark } from "../utils/completeness";
import { readCarried3D } from "../utils/copyPaste";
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
    expect(residuesWithoutH(molecule())).toBe(0);
    const p = chainsAsked(molecule())!;
    addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    expect([residuesWithoutH(m), withoutHMark(1), withoutHMark(3)]).toEqual([1, "1 residue without hydrogens", "3 residues without hydrogens"]);
    expect([m.chainOrders, noHydrogensInFile(m), isSkeleton(m), ordersUnknown(m, true)]).toEqual([undefined, false, true, true]);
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
      ["Disulfides", ["CYS 1 (A)–CYS 4 (A)"]],
      ["On a metal", ["HIS 3 (A)"]],
      ["Bonded to another residue", ["ASN 12 (A)", "SER 14 (A)"]],
    ]);
  });
  it("names a residue as pointing at it does", () => {
    const r = { chain: "B", seq: 57, iCode: "A", standard: true };
    expect([residueName({ ...r, name: "HIS" }), residueName({ ...r, name: "DA", chain: "" })]).toEqual(["HIS 57A (B)", "DA 57A"]);
  });
});
