import { describe, expect, it } from "vitest";
import { inventedChain } from "../../../../testing/inventedChain";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { addChainHydrogens, chainsAsked } from "../chem/chainProtonation";
import { addMolecules3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { poseOf, seenOnPage, solidOf } from "./molecule3d";
import { readStructures } from "../../../../lib/io/structures";
import { pdbFileText } from "../fileActions";
import { carriedOf } from "./workspace";

// The hydrogens of an entry's chains (docs/WORKSPACE.md, *A protein's hydrogens*) given to one of two entries laid on each other: the
// hydrogens are none of what they were laid by, so the two stay as they lie, and the RMSD is as it was.
describe("two entries superposed, and one's chains given their hydrogens", () => {
  it("both lie where they lay, by the same atoms, with the same RMSD", async () => {
    const chain = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "ASP" }, { name: "LYS" }, { name: "SER" }, { name: "ALA", end: true }]);
    const doc = createWorkspaceDocument();
    // (the other turned about z and shifted)
    doc.edit("add", (d) => addMolecules3d(d, [chain, { ...chain, atoms: chain.atoms.map((a) => ({ ...a, x: -a.y + 3, y: a.x, z: a.z - 5 })) }].map((m, k) => ({ ...m, at: { x: 300 * k, y: 20 * k } }) as Omit<Molecule3D, "id">)));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    expect(await st().superpose3d(1, [2])).toBeNull();
    const seen = (id: number, n: number) => {
      const m = st().molecules3d.find((x) => x.id === id)!;
      return seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", st().turns3d[id])).slice(0, n);
    };
    const n = chain.atoms.length;
    const fit = st().molecules3d[1].superposed!.fit;
    const before = [seen(1, n), seen(2, n)];
    for (const id of [2, 1]) {
      const p = chainsAsked(st().molecules3d.find((m) => m.id === id)!)!;
      await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start ?? "delta"));
      expect(st().molecules3d.find((m) => m.id === id)!.atoms.length).toBeGreaterThan(n);
      // (higher above the page, the two of them alike, where the hydrogens need the room)
      const [mine, others] = [seen(1, n), seen(2, n)];
      const up = mine[0].z - before[0][0].z;
      [mine, others].forEach((ps, k) => ps.forEach((q, i) => expect(Math.hypot(q.x - before[k][i].x, q.y - before[k][i].y, q.z - before[k][i].z - up)).toBeLessThan(1e-6)));
      expect(st().molecules3d[1].superposed!.fit).toEqual(fit);
    }
  });

  it("and one's waters taken off, listed before its chain as they are: both lie where they lay, laid by the same atoms", async () => {
    const chain = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "ASP" }, { name: "LYS" }, { name: "SER" }, { name: "ALA", end: true }]);
    // (two waters far from it, and all the chain's atoms two places further on)
    const water = (seq: number) => ({ name: "HOH", chain: "A", seq, iCode: "", standard: false });
    const bp = chain.biopolymer!;
    const wet = {
      ...chain,
      atoms: [{ el: "O", x: 40, y: 0, z: 0 }, { el: "O", x: 44, y: 0, z: 0 }, ...chain.atoms],
      bonds: chain.bonds.map((b) => ({ ...b, a1: b.a1 + 2, a2: b.a2 + 2 })),
      biopolymer: { ...bp, linksRead: true as const, names: ["O", "O", ...bp.names], residueOf: [0, 1, ...bp.residueOf.map((r) => r + 2)], residues: [water(401), water(402), ...bp.residues], structure: [null, null, ...bp.structure] },
    };
    for (const id of [2, 1]) {
      const doc = createWorkspaceDocument();
      doc.edit("add", (d) => addMolecules3d(d, [wet, { ...wet, atoms: wet.atoms.map((a) => ({ ...a, x: -a.y + 3, y: a.x, z: a.z - 5 })) }].map((m, k) => ({ ...m, at: { x: 300 * k, y: 20 * k } }) as Omit<Molecule3D, "id">)));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      const st = () => store.getState();
      expect(await st().superpose3d(1, [2])).toBeNull();
      const named = (m: Molecule3D) => m.atoms.map((_, i) => `${m.biopolymer!.residues[m.biopolymer!.residueOf[i]].seq} ${m.biopolymer!.names[i]}`);
      const seen = (of: number) => {
        const m = st().molecules3d.find((x) => x.id === of)!;
        const at = seenOnPage(poseOf(m, solidOf(m, STYLE_3D), "primary", st().turns3d[of]));
        return new Map(named(m).map((name, i) => [name, at[i]]));
      };
      const pairs = () => {
        const [a, b] = [1, 0].map((k) => named(st().molecules3d[k]));
        return st().molecules3d[1].superposed!.fit!.pairs.map(([i, j]) => [a[i], b[j]]);
      };
      const before = [seen(1), seen(2)];
      const laid = pairs();
      expect(laid.every(([a, b]) => a === b)).toBe(true);
      const p = chainsAsked(st().molecules3d.find((m) => m.id === id)!)!;
      await addChainHydrogens(store, { ...p, chains: false }, [], "off");
      expect(st().molecules3d.map((m) => m.atoms.length - chain.atoms.length)).toEqual(id === 1 ? [0, 2] : [2, 0]);
      // (the pairs of atoms the chain has: the same ones, by their places now)
      expect(pairs()).toEqual(laid.filter(([a]) => !/^40[12] /.test(a)));
      const now = [seen(1), seen(2)];
      const up = now[0].get("1 CA")!.z - before[0].get("1 CA")!.z;
      now.forEach((m, k) => m.forEach((q, name) => { const w = before[k].get(name)!; expect(Math.hypot(q.x - w.x, q.y - w.y, q.z - w.z - up)).toBeLessThan(1e-5); }));
    }
  });
});

describe("two entries superposed, written as one PDB file", () => {
  it("are read back on each other, every atom of its residue, the second's chain by the next letter", async () => {
    const chain = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "ASP" }, { name: "LYS" }, { name: "SER" }, { name: "ALA", end: true }]);
    const doc = createWorkspaceDocument();
    doc.edit("add", (d) => addMolecules3d(d, [chain, { ...chain, atoms: chain.atoms.map((a) => ({ ...a, x: -a.y + 3, y: a.x, z: a.z - 5 })) }].map((m, k) => ({ ...m, at: { x: 300 * k, y: 20 * k } }) as Omit<Molecule3D, "id">)));
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    expect(await store.getState().superpose3d(1, [2])).toBeNull();
    const [back, ...others] = readStructures("pdb", "both.pdb", pdbFileText(carriedOf(store.getState()))).molecules3d!;
    expect(others).toEqual([]);
    const n = chain.atoms.length;
    const { names, residues, residueOf } = back.biopolymer!;
    const said = names.map((name, i) => { const r = residues[residueOf[i]]; return [r.name, r.seq, name].join(" "); });
    expect(said).toHaveLength(2 * n);
    expect(said.slice(n)).toEqual(said.slice(0, n));
    expect(residues.map((r) => r.chain)).toEqual([..."AAAAAABBBBBB"]);
    for (let i = 0; i < n; i++) expect(Math.hypot(...(["x", "y", "z"] as const).map((k) => back.atoms[i][k] - back.atoms[n + i][k]))).toBeLessThan(2e-3);
  });
});
