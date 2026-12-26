/**
 * A surely square-planar complex says which of its donors lie across whichever way it is turned on the page (chem/identityOf
 * `arrangementsDrawn`), and Clean-up leaves it that isomer or refuses with a sentence, moving nothing. Known answers: turning a drawing
 * changes no compound; cis and trans are two; and an N-heterocyclic carbene lends its metal a pair, so (NHC)PdCl2(pyridine) is Pd(II).
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { cleanUp } from "./cleanUp";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles, withoutStereoOpen } from "./fromSmiles";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";

vi.mock("../../../../lib/roles/worker", () => ({ chemAtHand: async () => false, chemWorker: async () => { throw new Error("no worker"); } }));

const style = styleOf(createWorkspaceDocument().getState().style);
const drawn = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;
const identity = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
const turned = (m: Model, degrees: number): Model => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
};
/** The drawing cleaned up on a page, or what is said where it is refused. */
async function cleaned(m: Model): Promise<Model | string> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: { atoms: m.atoms, bonds: m.bonds }, nextId: 5000 }));
  const all = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(all), bonds: new Set() });
  try {
    await cleanUp(store, all, CLEAN_UP_DEFAULTS);
  } catch (e) {
    expect(store.getState().model.atoms).toEqual(m.atoms);
    return (e as Error).message;
  }
  return store.getState().model;
}

const DIPP = "c2c(C(C)C)cccc2C(C)C";
const COMPLEXES: Record<string, (sp: string) => string> = {
  "PdCl2(PMe3)2": (sp) => `Cl[Pd@${sp}](<-P(C)(C)C)(Cl)<-P(C)(C)C`,
  "PdCl2(carbene)(pyridine)": (sp) => `CN1C=CN(C)[C]1->[Pd@${sp}](Cl)(<-n1ccccc1)Cl`,
  "PdCl2(carbene)(3-chloropyridine), its N's groups large": (sp) => `C1=CN(${DIPP})[C](N1${DIPP.replace(/2/g, "3")})->[Pd@${sp}](Cl)(<-n1cccc(Cl)c1)Cl`,
};

describe("a square-planar complex turned on the page", () => {
  for (const [name, smiles] of Object.entries(COMPLEXES))
    it(`${name}: cis and trans are what they were at every angle, and after Clean-up`, async () => {
      const [trans, cis] = [await drawn(smiles("SP1")), await drawn(smiles("SP2"))];
      expect(identity(trans)).not.toBe(identity(cis));
      for (const m of [trans, cis])
        for (const by of [0, 15, 23, 30, 45, 60, 77, 90, 200]) {
          expect(identity(turned(m, by)), `turned ${by}`).toBe(identity(m));
          if (by % 30) continue;
          const after = await cleaned(turned(m, by));
          if (typeof after === "string") expect(after).toMatch(/keeping its metal's donors opposite each other/);
          else expect(identity(after), `cleaned up from ${by}`).toBe(identity(m));
        }
    }, 60_000);

  it("a carbene's Pd(II) is written with its mark, and says so where nothing gave which donors lie across", async () => {
    expect(drawnSmiles(await drawn(COMPLEXES["PdCl2(carbene)(pyridine)"]("SP1")))).toContain("[Pd@SP");
    const marked = (await structureFromSmiles("CN1C=CN(C)[C]1->[Pd](Cl)(<-n1ccccc1)Cl", style)).atoms.filter((a) => a.unsure);
    expect(marked.map((a) => a.el)).toEqual(["Pd"]);
  });

  it("another metal's cross states nothing, turned or not: zinc's", async () => {
    const zinc = await drawn("Cl[Zn](Cl)(<-N(C)(C)C)<-N(C)(C)C");
    for (const by of [0, 30]) expect(drawnSmiles(turned(zinc, by))).not.toContain("@");
  });
});
