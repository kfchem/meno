// Whether a metal of four bonds is a chelate's goes by all its donors, not by the one whose bond comes first: its drawing is the same whatever
// the order of its bonds (docs/LAYOUT-2D.md, *At an atom in no ring*).
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { fourForms } from "./engineLayout";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** Six palladacycles, each Pd with a C and an N of one ligand, a halide and one ligand more. */
const palladacycles: [string, string][] = [
  ["of N,N-dimethylbenzylamine", "CN1(C)CC2=CC=CC=C2[Pd]<-1(Cl)<-P(C)(C)C"],
  ["of 2-phenylpyridine", "C1=CC=N2C(=C1)C1=CC=CC=C1[Pd]<-2(Cl)<-P(C)(C)C"],
  ["of 2-aminobiphenyl", "[NH2]1C2=CC=CC=C2C2=CC=CC=C2[Pd]<-1(Cl)<-P(C)(C)C"],
  ["of 2-phenylethylamine", "[NH2]1CCC2=CC=CC=C2[Pd]<-1(Cl)<-P(C)(C)C"],
  ["of benzo[h]quinoline", "C1=CC2=CC=C3C=CC=C4C3=C2N(=C1)->[Pd]4(Cl)<-N1=CC=CC=C1"],
  ["of acetophenone oxime", "CC1=N(O)->[Pd](Cl)(<-P(C)(C)C)C2=CC=CC=C12"],
];

const drawn = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, MENO));
const turned = (m: Model, degrees: number): Model => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
};
/** The bonds in twenty orders, the first as they are, the same each time the test runs. */
function shuffled(m: Model): Model[] {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 20 }, (_, k) => {
    const bonds = [...m.bonds];
    if (k) for (let i = bonds.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [bonds[i], bonds[j]] = [bonds[j], bonds[i]];
    }
    return { ...m, bonds };
  });
}
/** `m` cleaned up: each atom's place about the middle of them all, by element, to a twentieth of a bond. */
async function cleaned(m: Model): Promise<string> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(m);
  const was = store.getState().model;
  store.getState().setSel({ atoms: new Set(was.atoms.map((a) => a.id)), bonds: new Set(was.bonds.map((b) => b.id)) });
  await cleanUp(store, was.atoms.map((a) => a.id), CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  const { atoms } = store.getState().model;
  const middle = (of: (a: (typeof atoms)[number]) => number) => atoms.reduce((t, a) => t + of(a), 0) / atoms.length;
  const [x, y] = [middle((a) => a.x), middle((a) => a.y)];
  const at = (v: number) => (Math.round((20 * v) / L) / 20 + 0).toFixed(2);
  return atoms.map((a) => `${a.el} ${at(a.x - x)} ${at(a.y - y)}`).sort().join("; ");
}

describe("a palladacycle's metal, its bonds in any order", () => {
  it.each(palladacycles)("%s: laid out by a chelate's rules, held to no cross and no X, and Clean up makes one drawing", async (_, smiles) => {
    const m = await drawn(smiles);
    for (const degrees of [0, 45]) {
      const orders = shuffled(turned(m, degrees));
      expect(orders.map((o) => fourForms(o).size)).toEqual(orders.map(() => 0));
      expect(new Set(await Promise.all(orders.map(cleaned))).size).toBe(1);
    }
  }, 60000);

  it("a metal of four separate ligands keeps its form in any order, and so does one whose ligand goes on from one donor", async () => {
    // (trans-dichlorobis(trimethylphosphine)palladium; chloro(phenyl)bis(trimethylphosphine)palladium)
    for (const smiles of ["Cl[Pd](Cl)(<-P(C)(C)C)<-P(C)(C)C", "Cl[Pd](C1=CC=CC=C1)(<-P(C)(C)C)<-P(C)(C)C"]) {
      const forms = shuffled(await drawn(smiles)).map((o) => [...fourForms(o).values()].join());
      expect(new Set(forms).size, smiles).toBe(1);
      expect(["x", "cross"]).toContain(forms[0]);
    }
  });
});
