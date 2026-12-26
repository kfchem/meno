import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { mixedEntry } from "../../../../test/mixedEntry";
import { atomSaid } from "../../../../lib/chem/entryParts";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { deleteFromMenu } from "../menuDelete";
import { readRecord, recordText } from "../utils/copyPaste";
import { WORLD_PER_ANGSTROM } from "../utils/molecule3d";
import { entryPartTaken } from "../utils/partTaken";
import { connectStoreToDocument, createEditorStore } from ".";
import type { Molecule3D } from "./types";

/** A page with an entry (1), and with what else is given. */
function page(entry: Molecule3D = mixedEntry(), others: Omit<Molecule3D, "id">[] = []) {
  const doc = createWorkspaceDocument();
  const { id: _id, ...m } = entry;
  doc.edit("add", (d) => addMolecules3d(d, [m, ...others]));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, st: () => store.getState() };
}
const names = (m: Molecule3D) => m.atoms.map((_, i) => atomSaid(m.biopolymer!, i));
/** Where each atom of a molecule is seen, by what it is: about the mean of its atoms, turned as it is. */
function seenAt(st: ReturnType<ReturnType<typeof page>["st"]>, id: number): Map<string, [number, number]> {
  const m = st.molecules3d.find((x) => x.id === id)!;
  const { at } = m;
  const turn = st.turns3d[id] ?? [0, 0, 0, 1];
  const middle = m.atoms.reduce((c, a) => c.add(new THREE.Vector3(a.x, a.y, a.z)), new THREE.Vector3()).divideScalar(m.atoms.length);
  return new Map(
    m.atoms.map((a, i) => {
      const p = new THREE.Vector3(a.x, a.y, a.z).sub(middle).applyQuaternion(new THREE.Quaternion(...turn)).multiplyScalar(WORLD_PER_ANGSTROM);
      return [names(m)[i], [at.x + p.x, at.y + p.y]];
    }),
  );
}
const small: Omit<Molecule3D, "id"> = { atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.4, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 200, y: 0 } };

describe("the atoms selected in a PDB entry", () => {
  it("deleted go in one step, the entry left in its place, and come back with an undo", () => {
    const { doc, st } = page();
    const was = st().molecules3d[0];
    st().chooseAtoms3d(1, [0, 1, 2]);
    st().removeParts3d(1, st().chosen3d!);
    const [m] = st().molecules3d;
    expect(m.id).toBe(1);
    expect(names(m)).toEqual(names(was).slice(3));
    expect(st().chosen3d).toBeNull();
    expect(doc.history().undoLabel).toBe("delete atoms");
    doc.undo();
    expect(st().molecules3d).toEqual([was]);
    doc.redo();
    expect(names(st().molecules3d[0])).toEqual(names(was).slice(3));
  });

  it("are let go where an undo puts other atoms in their places, and stay where the same ones are there", () => {
    const { doc, st } = page();
    st().chooseAtoms3d(1, [0, 1, 2]);
    st().removeParts3d(1, st().chosen3d!);
    // (the first three atoms now: another residue's)
    st().chooseAtoms3d(1, [0, 1, 2]);
    doc.undo();
    expect(st().chosen3d).toBeNull();
    // (the last atoms deleted: the first are the ones they were)
    st().removeParts3d(1, { atoms: [35] });
    st().chooseAtoms3d(1, [0, 1, 2]);
    doc.undo();
    expect(st().chosen3d).toEqual({ id: 1, atoms: [0, 1, 2], bonds: [] });
  });

  it("a bond alone goes alone; every atom, the entry", () => {
    const { doc, st } = page();
    const { atoms, bonds } = st().molecules3d[0];
    st().chooseBond3d(1, 0);
    st().removeParts3d(1, st().chosen3d!);
    expect(st().molecules3d[0].atoms).toEqual(atoms);
    expect(st().molecules3d[0].bonds).toHaveLength(bonds.length - 1);
    expect(doc.history().undoLabel).toBe("delete bond");
    // (the next bond, in its place in the list now, is not selected for it)
    expect(st().chosen3d).toBeNull();
    st().removeParts3d(1, { atoms: atoms.map((_, i) => i) });
    expect(st().molecules3d).toEqual([]);
    doc.undo();
    expect(st().molecules3d).toHaveLength(1);
  });

  it("of an entry with several models: never edited, a copy of the one shown without them beside it", () => {
    const { doc, st } = page(mixedEntry({}, 3));
    st().setFrame3d(1, 2);
    st().setTurn3d(1, [0, 0, 1, 0]);
    st().chooseAtoms3d(1, [0, 1, 2]);
    st().removeParts3d(1, st().chosen3d!);
    const [was, copy] = st().molecules3d;
    expect(was.atoms).toHaveLength(36);
    expect(was.frames).toHaveLength(2);
    expect(copy.atoms).toHaveLength(33);
    expect(copy.frames).toBeUndefined();
    expect(copy.atoms.every((a) => a.z === 1)).toBe(true);
    expect(copy.at.x).toBeGreaterThan(was.at.x);
    expect(st().turns3d[copy.id]).toEqual([0, 0, 1, 0]);
    doc.undo();
    expect(st().molecules3d).toHaveLength(1);
  });

  it("copied are a molecule of their own, as it is read back from the clipboard; cut, the entry has them no more", () => {
    const { st } = page();
    const ligand = names(st().molecules3d[0]).flatMap((name, i) => (name.startsWith("STI 201 (A)") ? [i] : []));
    st().chooseAtoms3d(1, ligand);
    const taken = entryPartTaken(st())!;
    expect(taken.parts3d).toEqual({ id: 1, atoms: ligand, bonds: [] });
    const [m] = readRecord(recordText(taken.part))!.molecules3d!;
    expect(m).toMatchObject({ title: "STI 201 (A)", atoms: ligand.map((i) => st().molecules3d[0].atoms[i]) });
    // (a chain, with its residues, its waters and its ribbon)
    st().chooseAtoms3d(1, names(st().molecules3d[0]).flatMap((name, i) => (name.includes("(A)") ? [i] : [])));
    const [chain] = readRecord(recordText(entryPartTaken(st())!.part))!.molecules3d!;
    expect(chain.biopolymer!.residues.map((r) => r.name)).toEqual(["HIS", "GLY", "SER", "TYR", "ASP", "STI", "ZN", "HOH", "HOH"]);
    st().removeParts3d(1, entryPartTaken(st())!.parts3d);
    expect(names(st().molecules3d[0]).some((name) => name.includes("(A)"))).toBe(false);
  });

  it("a bond copied takes its two atoms, and cut goes alone", () => {
    const { st } = page();
    st().chooseBond3d(1, 0);
    const taken = entryPartTaken(st())!;
    expect(taken.part.molecules3d![0].atoms).toHaveLength(2);
    expect(taken.parts3d).toEqual({ id: 1, atoms: [], bonds: [0] });
  });

  it("of one laid on another: both stay laid, every atom left where it was seen", async () => {
    // (its chains bent: along a line, no turn of one is the best)
    const entry = mixedEntry();
    const bent = entry.atoms.map((a) => ({ ...a, z: Math.abs(Math.round(a.x / 3.8)) % 2 }));
    const { id: _id, ...second } = { ...entry, at: { x: 300, y: 40 }, atoms: bent.map((a) => ({ ...a, x: a.y + 3, y: -a.x, z: a.z + 1 })) };
    const { st } = page({ ...entry, atoms: bent }, [second]);
    expect(await st().superpose3d(1, [1, 2])).toBeNull();
    st().setTurn3d(1, [0, 0, Math.SQRT1_2, Math.SQRT1_2]);
    for (const id of [1, 2]) {
      const before = seenAt(st(), id);
      st().removeParts3d(id, { atoms: [0, 1, 2] });
      const after = seenAt(st(), id);
      expect(after.size).toBe(before.size - 3);
      for (const [name, [x, y]] of after) {
        expect(x).toBeCloseTo(before.get(name)![0], 3);
        expect(y).toBeCloseTo(before.get(name)![1], 3);
      }
    }
    expect(st().molecules3d.every((m) => m.superposed)).toBe(true);
  });

  it("deleted from their menu are those, and the entry stays; a small molecule's menu deletes nothing of it", () => {
    const { st } = page(mixedEntry(), [small]);
    st().chooseAtoms3d(1, [35]);
    deleteFromMenu(st(), { kind: "molecule3d", id: 1, parts3d: true, atom: 35, selection: "none" } as never, () => {});
    expect(st().molecules3d.map((m) => m.atoms.length)).toEqual([35, 2]);
    st().chooseAtoms3d(2, [0]);
    expect(entryPartTaken(st())).toBeNull();
    deleteFromMenu(st(), { kind: "molecule3d", id: 2, parts3d: true, atom: 0, selection: "none" } as never, () => {});
    expect(st().molecules3d.map((m) => m.atoms.length)).toEqual([35, 2]);
  });
});
