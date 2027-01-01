import { describe, expect, it, vi } from "vitest";
import { byLengths } from "../../../../testing/byLengths";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { isSkeleton } from "../utils/completeness";
import { ordersFromSmiles } from "./bondOrders";
import { addHydrogensAsChosen, protonationOf } from "./protonate";

vi.mock("../../../../lib/roles/worker", () => ({ chemWorker: () => Promise.reject(new Error("No plugin is asked.")), chemAtHand: async () => false }));

/** Structures as a file of coordinates gives them, the metal first, with a SMILES of each and how many hydrides it says. */
const cases: [name: string, atoms: string, bonds: string, smiles: string, hydrides: number, inAll: number][] = [
  ["HCo(CO)4", "Co C C C C O O O O", "1-2:1.82 1-3:1.82 1-4:1.82 1-5:1.76 2-6:1.14 3-7:1.14 4-8:1.14 5-9:1.14", "[CoH](C#O)(C#O)(C#O)C#O", 1, 1],
  ["HMn(CO)5", "Mn C C C C C O O O O O", "1-2:1.85 1-3:1.85 1-4:1.85 1-5:1.85 1-6:1.84 2-7:1.14 3-8:1.14 4-9:1.14 5-10:1.14 6-11:1.14", "[MnH](<-[C-]#[O+])(<-[C-]#[O+])(<-[C-]#[O+])(<-[C-]#[O+])<-[C-]#[O+]", 1, 1],
  ["RuHCl(CO)(PMe3)3", "Ru Cl C O P C C C P C C C P C C C", "1-2:2.45 1-3:1.83 3-4:1.15 1-5:2.36 5-6:1.83 5-7:1.83 5-8:1.83 1-9:2.36 9-10:1.83 9-11:1.83 9-12:1.83 1-13:2.4 13-14:1.83 13-15:1.83 13-16:1.83", "[RuH](Cl)(<-[C-]#[O+])(<-P(C)(C)C)(<-P(C)(C)C)<-P(C)(C)C", 1, 28],
  ["Me3SnH", "Sn C C C", "1-2:2.14 1-3:2.14 1-4:2.14", "C[SnH](C)C", 1, 10],
  ["AlH4-", "Al", "", "[AlH4-]", 4, 4],
];

function opened(atoms: string, bonds: string) {
  const doc = createWorkspaceDocument();
  doc.edit("add", (d) => addMolecule3d(d, { ...byLengths(atoms, bonds), at: { x: 0, y: 0 }, bondOrders: "unknown" }));
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { store, now: () => store.getState().molecules3d[0] };
}

describe("a hydride on a metal, by the SMILES a molecule in 3D is given", () => {
  it.each(cases)("%s has it put on with its hydrogens", async (_, atoms, bonds, smiles, hydrides, inAll) => {
    const { store, now } = opened(atoms, bonds);
    await ordersFromSmiles(store, now().id, null, smiles);
    // (it lacks hydrogens, though no other atom of it may: a calculation waits for them)
    expect(isSkeleton(now())).toBe(true);
    const p = protonationOf(now(), null)!;
    await addHydrogensAsChosen(store, p, { forms: p.start, charges: new Map() });
    const m = now();
    expect(m.bonds.filter((b) => b.a1 === 0 || b.a2 === 0).filter((b) => m.atoms[b.a1 || b.a2].el === "H")).toHaveLength(hydrides);
    expect(m.atoms.filter((a) => a.el === "H")).toHaveLength(inAll);
    // (what it has in all said no longer: its hydrides are there)
    expect(m.atoms[0].valence).toBeUndefined();
    expect(isSkeleton(m)).toBe(false);
  });

  it("is refused where the molecule has all its other hydrogens, and told where it leaves out carbon's: none can be put on then", async () => {
    const water = opened("Ru Cl O H H", "1-2:2.4 1-3:2.1 3-4:0.97 3-5:0.97");
    await expect(ordersFromSmiles(water.store, water.now().id, null, "[RuH](Cl)<-[OH2]")).rejects.toThrow(/Ru, has 1 H in the SMILES and no H in the molecule/);
    const ammine = opened("Ru Cl N H H H P C C C", "1-2:2.4 1-3:2.1 3-4:1.01 3-5:1.01 3-6:1.01 1-7:2.3 7-8:1.83 7-9:1.83 7-10:1.83");
    const said = await ordersFromSmiles(ammine.store, ammine.now().id, null, "[RuH](Cl)(<-[NH3])<-P(C)(C)C");
    expect(said).toMatch(/Ru1 has no hydrogen in the file, and the SMILES gives it one\./);
    expect(ammine.now().atoms[0].valence).toBeUndefined();
  });
});
