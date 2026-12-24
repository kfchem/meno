/**
 * A formula drawn of a molecule in 3D and what is tied by its atoms: the numbers and the state its drawing shows, and the configuration
 * of an allene, read from the molecule's places. The plugin is stood in for as it answers: the heavy atoms in their order, and among them
 * the hydrogens a drawing keeps as atoms - H2's, and the one on an imine's nitrogen.
 */
import { describe, expect, it } from "vitest";
import { MENO } from "../../../../lib/chem/style";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { readStereo } from "../../../../lib/layout/drawn";
import type { ChemClient } from "../../../../lib/roles/client";
import { addMolecule3d, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model, Molecule3D } from "../store/types";
import { linkOf } from "../utils/drawnLink";
import { ownOrder } from "../utils/drawnNumbers";
import { drawingOf } from "./drawing";
import { formulaOf } from "./make3d";

type Places = Record<string, [string, number, number, number]>;
type Bonds = [string, string, number][];

/** A molecule in 3D of named atoms, in this order. */
const in3d = (places: Places, bonds: Bonds, order: string[]): Molecule3D => ({
  id: 1,
  at: { x: 0, y: 0 },
  atoms: order.map((n) => ({ el: places[n][0], x: places[n][1], y: places[n][2], z: places[n][3] })),
  bonds: bonds.map(([p, q, o]) => ({ a1: order.indexOf(p), a2: order.indexOf(q), order: o })),
});
/** The plugin's answer: the atoms `drawn`, in the molecule's order, on a zigzag. */
const answering = (bonds: Bonds, order: string[], drawn: (name: string) => boolean, places: Places) => {
  const names = order.filter(drawn);
  const picture = {
    atoms: names.map((n, k) => ({ id: k + 1, el: places[n][0], x: 1.3 * k, y: k % 2 ? 0.75 : 0, r: 0.9 })),
    bonds: bonds.filter(([p, q]) => drawn(p) && drawn(q)).map(([p, q, o], k) => ({ id: 100 + k, a: names.indexOf(p) + 1, b: names.indexOf(q) + 1, order: o })),
  } as Model;
  const molblock = writeMolfile(picture, { version: "V3000" });
  return { names, chem: { request: async () => ({ molblock, perceived: true }) } as unknown as ChemClient };
};

/** Ethanimine, its methyl and its nitrogen's hydrogen on opposite sides. */
const IMINE: Places = { me: ["C", -1.27, 0.73, 0], c: ["C", 0, 0, 0], n: ["N", 1.1, 0.64, 0], hn: ["H", 1.94, 0.07, 0], hc: ["H", 0, -1.09, 0], h1: ["H", -2.1, 0.02, 0], h2: ["H", -1.33, 1.37, 0.88], h3: ["H", -1.33, 1.37, -0.88] };
const IMINE_BONDS: Bonds = [["me", "c", 1], ["c", "n", 2], ["n", "hn", 1], ["c", "hc", 1], ["me", "h1", 1], ["me", "h2", 1], ["me", "h3", 1]];
const ORDERS = [
  ["me", "c", "n", "hn", "hc", "h1", "h2", "h3"],
  ["hn", "n", "c", "hc", "me", "h1", "h2", "h3"],
  ["h1", "me", "h2", "hn", "h3", "c", "hc", "n"],
];

describe("a formula drawn of a molecule in 3D", () => {
  it("is tied to the molecule atom by atom, an imine's hydrogen too: its atom order is the molecule's, whatever the order", async () => {
    for (const order of ORDERS) {
      const m = in3d(IMINE, IMINE_BONDS, order);
      const { names, chem } = answering(IMINE_BONDS, order, (n) => !["hc", "h1", "h2", "h3"].includes(n), IMINE);
      const { model, link } = await formulaOf(chem, m, 0, MENO);
      expect(link, order.join(" ")).toEqual(order.map((n) => (names.includes(n) ? model.atoms[names.indexOf(n)].id : null)));
      const doc = createWorkspaceDocument();
      doc.edit("add", (d) => addMolecule3d(d, m));
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      store.getState().drawFormula3d(store.getState().molecules3d[0].id, model, link);
      const drawn = store.getState();
      const numbers = ownOrder(drawn.model, drawn.molecules3d);
      // (what a chemist reads on the drawing: each atom's number in the molecule's file)
      expect(drawn.model.atoms.map((a) => numbers.get(a.id)), order.join(" ")).toEqual(names.map((n) => order.indexOf(n) + 1));
      // (and any atom of the drawing made another is seen: the molecule is no longer its)
      expect(linkOf(drawn.molecules3d[0], drawn.model)).toBe("live");
      for (const a of drawn.model.atoms) {
        const changed: Model = { ...drawn.model, atoms: drawn.model.atoms.map((x) => (x.id === a.id ? { ...x, el: "S" } : x)) };
        expect(linkOf(drawn.molecules3d[0], changed), `${order.join(" ")}: ${a.el}`).toBe("changed");
      }
    }
  }, 60000);

  it("has an allene's configuration as its places have it, H2 beside it or not", async () => {
    // (penta-2,3-diene: one end's groups in the page's plane, the other's across it)
    const penta = (s: 1 | -1): Places => ({ me1: ["C", -0.7, 1.1, 0], ha: ["H", -0.7, -1.1, 0], c1: ["C", 0, 0, 0], c2: ["C", 1.3, 0, 0], c3: ["C", 2.6, 0, 0], me3: ["C", 3.3, 0, 1.1 * s], hb: ["H", 3.3, 0, -1.1 * s], p: ["H", 8, 0, 0], q: ["H", 8.74, 0, 0] });
    const bonds: Bonds = [["me1", "c1", 1], ["ha", "c1", 1], ["c1", "c2", 2], ["c2", "c3", 2], ["c3", "me3", 1], ["c3", "hb", 1]];
    const senses = async (s: 1 | -1, order: string[]) => {
      const all: Bonds = order.includes("p") ? [...bonds, ["p", "q", 1]] : bonds;
      const { names, chem } = answering(all, order, (n) => n !== "ha" && n !== "hb", penta(s));
      const { model } = await formulaOf(chem, { ...in3d(penta(s), all, order), wholeWithoutH: true }, 0, MENO);
      const d = drawingOf(model);
      const place = (n: string) => names.indexOf(n);
      // (its sense, seen from the first of its ends, the methyl of each its group)
      return readStereo(d.atoms, d.bonds).axes.map((a) => {
        const turned = (a.refs[0] === place("me1") || a.refs[0] === place("me3")) === (a.refs[1] === place("me1") || a.refs[1] === place("me3"));
        return turned ? a.sense : -a.sense;
      });
    };
    const alone = ["me1", "ha", "c1", "c2", "c3", "me3", "hb"];
    const right = await senses(1, alone);
    expect(right).toHaveLength(1);
    expect(await senses(-1, alone)).toEqual([-right[0]]);
    for (const order of [["p", "q", ...alone], [...alone, "p", "q"], ["p", "me1", "ha", "c1", "q", "c2", "c3", "me3", "hb"], ["p", "me3", "c3", "ha", "q", "c1", "c2", "hb", "me1"]]) {
      expect(await senses(1, order), order.join(" ")).toEqual(right);
      expect(await senses(-1, order), order.join(" ")).toEqual([-right[0]]);
    }
  }, 60000);
});
