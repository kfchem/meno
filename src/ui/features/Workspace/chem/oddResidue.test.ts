import { afterEach, describe, expect, it, vi } from "vitest";
import type * as Placing from "../../../../lib/chem/placeHydrogens";
import { inventedChain, type InventedResidue } from "../../../../testing/inventedChain";
import type { Molecule3D } from "../store/types";
import { stillBareMark } from "../utils/completeness";
import { addChainHydrogens, chainsAsked, saidOfChains } from "./chainProtonation";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";

/** The atom whose hydrogen cannot be placed, and what comes of it: a throw, or a place that is none. */
const odd = vi.hoisted(() => ({ at: null as { x: number; y: number; z: number } | null, as: "throws" as "throws" | "nowhere" }));
vi.mock("../../../../lib/chem/placeHydrogens", async (original) => {
  const real = await original<typeof Placing>();
  const opposite: typeof real.opposite = (at, ...rest) => {
    if (!odd.at || Math.hypot(at.x - odd.at.x, at.y - odd.at.y, at.z - odd.at.z) > 1e-6) return real.opposite(at, ...rest);
    if (odd.as === "throws") throw new Error("no such place");
    return { x: NaN, y: 0, z: 0 };
  };
  return { ...real, opposite };
});
afterEach(() => {
  odd.at = null;
});

const CHAIN: InventedResidue[] = [{ name: "GLY" }, { name: "ALA" }, { name: "SER" }, { name: "GLY", end: true }];
const editor = () => {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, { ...inventedChain(CHAIN), at: { x: 0, y: 0 } }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, molecule: () => store.getState().molecules3d[0] };
};
/** How many hydrogens each residue has. */
const counts = (m: Molecule3D) => m.biopolymer!.residues.map((_, r) => m.atoms.filter((a, i) => a.el === "H" && m.biopolymer!.residueOf[i] === r).length);
const alphaOf = (m: Molecule3D, r: number) => m.atoms[m.biopolymer!.names.findIndex((n, i) => n === "CA" && m.biopolymer!.residueOf[i] === r)];

describe("a residue whose hydrogens cannot be worked out", () => {
  it("is left and named on the card, and the others given theirs", async () => {
    for (const as of ["throws", "nowhere"] as const) {
      const { store, molecule } = editor();
      Object.assign(odd, { at: { ...alphaOf(molecule(), 1) }, as });
      const p = chainsAsked(molecule())!;
      expect(saidOfChains(p).slice(0, 1).map((s) => [s.said, ...s.residues.map((r) => [r.name, r.more])])).toEqual([["Atoms or bonds unlike the residue's, left without hydrogens", ["ALA 2 (A)", undefined]]]);
      await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
      expect([counts(molecule()), stillBareMark(molecule())]).toEqual([[5, 0, 5, 3], "1 residue without hydrogens"]);
      expect(molecule().chainOrders).toBeUndefined();
      odd.at = null;
    }
  });
  it("also where that shows only as they are put: the others are, and it is not counted as given", async () => {
    const { store, molecule } = editor();
    const p = chainsAsked(molecule())!;
    expect(p.survey.left).toEqual([]);
    Object.assign(odd, { at: { ...alphaOf(molecule(), 1) }, as: "throws" });
    await addChainHydrogens(store, p, p.survey.sites.map((s) => s.start));
    const m = molecule();
    expect([counts(m), stillBareMark(m), m.chainOrders]).toEqual([[5, 0, 5, 3], "1 residue without hydrogens", undefined]);
    expect(m.hydrogensAdded!.flatMap((h) => h.atoms).some((i) => m.biopolymer!.residueOf[i] === 1)).toBe(false);
  });
});
