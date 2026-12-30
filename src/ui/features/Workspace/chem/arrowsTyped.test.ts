// A pair lent to a metal, typed as an arrow in a SMILES (`->`, `<-`): drawn as a plain line that keeps its donor, as a MOL file's coordination
// bond is, and still an arrow in the SMILES copied - as it was put down, cleaned up, and saved and opened. Written as a plain bond it was
// another compound: a phosphorus of four bonds and a nitrogen of four with no charge, one electron too many on each.
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { drawingFrom3d } from "../../../../lib/chem/drawingFrom3d";
import { COORDINATION_BOND } from "../../../../lib/chem/molecule";
import { readSmiles } from "../../../../lib/chem/smiles";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { COMPLEXES } from "./arrowsTyped.fixtures";
import { cleanUp } from "./cleanUp";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfStructure } from "./identityOf";
import { blocksOf } from "./blocks3d";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

/** A SMILES as it is read: its formula and charge, and the elements that lend its metal a pair - and that no atom of it has an unpaired electron or a charge of its own but what is typed. */
function said(smiles: string) {
  const s = readSmiles(smiles);
  const n = new Map<string, number>();
  s.atoms.forEach((a, i) => {
    n.set(a.el, (n.get(a.el) ?? 0) + 1);
    n.set("H", (n.get("H") ?? 0) + s.hydrogens[i]);
  });
  const charge = s.atoms.reduce((c, a) => c + (a.charge ?? 0), 0);
  const formula = [...n].filter(([, k]) => k).sort(([a], [b]) => (a === "C" ? -1 : b === "C" ? 1 : a === "H" ? -1 : b === "H" ? 1 : a < b ? -1 : 1)).map(([el, k]) => `${el}${k}`).join("");
  const metals = new Set(s.atoms.flatMap((a, i) => (/^(Pd|Ru)$/.test(a.el) ? [i] : [])));
  return {
    formula: formula + (charge ? ` ${charge}+` : ""),
    lent: s.bonds.flatMap((b) => (b.coordination && metals.has(b.a2) ? [s.atoms[b.a1].el] : [])).sort().join(" "),
    charged: s.atoms.filter((a) => a.charge).length,
  };
}

const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, style));
const onPage = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: m.atoms, bonds: m.bonds }, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
};
const cleaned = async (m: Model): Promise<Model> => {
  const store = onPage(m);
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
};
const reopened = (m: Model): Model => {
  const { atoms, bonds } = readWorkspace(workspaceText(onPage(m).getState()))!.drawn;
  return { atoms, bonds } as Model;
};

describe("a pair typed as an arrow to a metal", () => {
  it.each(COMPLEXES)("%s: copied as SMILES it is the same compound, its arrows arrows - put down, cleaned up, and saved and opened", async (_, typed, formula, lent) => {
    const charged = readSmiles(typed).atoms.filter((a) => a.charge).length;
    const compound = { formula, lent, charged };
    expect(said(typed)).toEqual(compound);
    const first = await placed(typed);
    const written = smilesToCopy(first).smiles;
    expect(said(written)).toEqual(compound);
    const tidy = await cleaned(first);
    expect(said(smilesToCopy(tidy).smiles)).toEqual(compound);
    expect(said(smilesToCopy(reopened(first)).smiles)).toEqual(compound);
    expect(said(smilesToCopy(reopened(tidy)).smiles)).toEqual(compound);
    // (and the text copied, pasted: the same structure, written the same way)
    const again = await placed(written);
    expect(identityOfStructure(again).text).toBe(identityOfStructure(first).text);
    // (made in 3D, each lent pair is marked so: what a drawing of it reads back)
    const [block] = blocksOf(first, first.atoms.map((a) => a.id));
    expect(block.coordination).toHaveLength(lent.split(" ").length);
  }, measured(3_450));

  it("is drawn as a plain line, its donor kept, with no valence said for the donor", async () => {
    const m = await placed(COMPLEXES[0][1]);
    const pd = m.atoms.find((a) => a.el === "Pd")!;
    const lines = m.bonds.filter((b) => b.a === pd.id || b.b === pd.id);
    expect(lines.filter((b) => b.dative)).toEqual([]);
    const lent = lines.filter((b) => b.coordination).map((b) => m.atoms.find((a) => a.id === b.a)!);
    expect(lent.map((a) => a.el).sort()).toEqual(["N", "P"]);
    expect(lent.every((a) => a.valence == null)).toBe(true);
  });

  it("typed as a plain bond, stays one: nothing is made of it that was not typed", async () => {
    const m = await placed("CC[Mg]Br");
    expect(m.bonds.some((b) => b.coordination || b.dative)).toBe(false);
    const zn = await placed("CC[Zn]CC");
    expect(smilesToCopy(zn).smiles).toBe("CC[Zn]CC");
  });
});

describe("a complex made in 3D and drawn again", () => {
  // (cis-PdCl2(NH3)2 as a molecule in 3D of the drawing's: flat square, Pd-Cl 2.30 and Pd-N 2.05, N-H 1.01, its two lent bonds marked as the drawing's block marks them)
  it("lends its pairs still: cis-PdCl2(NH3)2 with its hydrogens, from the donors marked", async () => {
    const flat = await placed("Cl[Pd](Cl)(<-[NH3])<-[NH3]");
    const [block] = blocksOf(flat, flat.atoms.map((a) => a.id));
    expect(block.coordination).toHaveLength(2);
    const sq = Math.SQRT1_2;
    const heavy: [string, number, number, number][] = [["Pd", 0, 0, 0], ["Cl", 2.3 * sq, 2.3 * sq, 0], ["Cl", 2.3 * sq, -2.3 * sq, 0], ["N", -2.05 * sq, 2.05 * sq, 0], ["N", -2.05 * sq, -2.05 * sq, 0]];
    const hydrogens = [3, 4].flatMap((n) => {
      const [, x, y] = heavy[n];
      const [ux, uy] = [x / 2.05, y / 2.05];
      return [0, 120, 240].map((t): [string, number, number, number] => {
        const [c, s] = [Math.cos((t * Math.PI) / 180), Math.sin((t * Math.PI) / 180)];
        return ["H", x + 0.34 * ux - 0.95 * c * uy, y + 0.34 * uy + 0.95 * c * ux, 0.95 * s];
      });
    });
    const all = [...heavy, ...hydrogens];
    const bonds = [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
      { a1: 3, a2: 0, order: COORDINATION_BOND },
      { a1: 4, a2: 0, order: COORDINATION_BOND },
      ...hydrogens.map((_, k) => ({ a1: k < 3 ? 3 : 4, a2: 5 + k, order: 1 })),
    ];
    const read = drawingFrom3d(all.map(([el]) => ({ el })), bonds, all.flatMap(([, x, y, z]) => [x, y, z]));
    const pd = read.atoms.findIndex((a) => a.el === "Pd");
    expect(read.bonds.filter((b) => b.b === pd && b.coordination).map((b) => [read.atoms[b.a].el, read.atoms[b.a].hs])).toEqual([["N", 3], ["N", 3]]);
    expect(read.bonds.filter((b) => !b.coordination && (b.a === pd || b.b === pd))).toHaveLength(2);
    expect(read.atoms.every((a) => !a.charge && !a.radical)).toBe(true);
  });
});
