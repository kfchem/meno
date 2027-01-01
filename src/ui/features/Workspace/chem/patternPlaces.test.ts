import { describe, expect, it } from "vitest";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import type { Model } from "../store/types";
import { patternPlaces, SOLID_MOST, type SolidAsked } from "./patternPlaces";

let page = 100;
/** Several structures on one page, each with ids of its own. */
function drawn(...smiles: string[]): Model {
  const model: Model = { atoms: [], bonds: [] };
  smiles.forEach((s, n) => {
    const one = drawnFromSmiles(s);
    const up = (n + 1) * 1000;
    model.atoms.push(...one.atoms.map((a) => ({ ...a, id: a.id + up, x: a.x + n * 1000 })));
    model.bonds.push(...one.bonds.map((b) => ({ ...b, id: b.id + up, a: b.a + up, b: b.b + up })));
  });
  return model;
}
const find = (smarts: string, model: Model, molecules: SolidAsked[] = []) => patternPlaces({ smarts, page: ++page, model, molecules });
const elements = (model: Model, ids: number[]) => model.atoms.filter((a) => ids.includes(a.id)).map((a) => a.el).sort();

describe("where a pattern is found on a page", () => {
  it("counts its places and the structures that hold them, and takes the atoms and bonds of each", () => {
    // (malonic acid: two carboxylic acids; acetic acid: one; methyl acetate and ethanol: none)
    const model = drawn("OC(=O)CC(=O)O", "CC(=O)O", "CC(=O)OC", "CCO");
    const { drawn: d } = find("C(=O)[OX2;H1]", model);
    expect([d.places, d.structures, d.untold]).toEqual([3, 2, 0]);
    expect(elements(model, d.atoms)).toEqual(["C", "C", "C", "O", "O", "O", "O", "O", "O"]);
    // (each acid's C=O and C-O, and not the bond to the carbon beside it)
    expect(d.bonds).toHaveLength(6);
    const ends = model.bonds.filter((b) => d.bonds.includes(b.id));
    expect(ends.every((b) => d.atoms.includes(b.a) && d.atoms.includes(b.b))).toBe(true);
  });

  it("finds nothing where nothing matches", () => {
    expect(find("[NX3;H1]C=O", drawn("CC(=O)N(C)C")).drawn).toMatchObject({ places: 0, structures: 0, atoms: [], bonds: [] });
  });

  it("selects the label a place lies in", () => {
    const model = drawn("CC");
    const [a] = model.atoms;
    const labelled: Model = { ...model, atoms: [{ ...a, el: "OMe" }, ...model.atoms.slice(1)] };
    const { drawn: d } = find("[CH3][OX2]C", labelled);
    // (ethyl's carbon is a CH3 too: CH3-O-CH3, one set of atoms, all of it the label and its neighbour)
    expect(d.places).toBe(1);
    expect(new Set(d.atoms)).toEqual(new Set(model.atoms.map((x) => x.id)));
    expect(d.bonds).toEqual(model.bonds.map((b) => b.id));
  });

  it("leaves out a place of hydrogens that are counted and not drawn", () => {
    expect(find("[#1]", drawn("CCO")).drawn.places).toBe(0);
    expect(find("[H]O", drawn("CCO")).drawn).toMatchObject({ places: 1, bonds: [] });
  });

  // (methanol, every hydrogen an atom of it)
  const methanol: SolidAsked = {
    id: 7,
    atoms: ["C", "O", "H", "H", "H", "H"].map((symbol) => ({ symbol })),
    bonds: [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })),
  };
  it("finds it in a molecule in 3D, by its atoms' places", () => {
    expect(find("[CH3][OH]", { atoms: [], bonds: [] }, [methanol]).solid).toEqual({ in: [{ id: 7, places: 1, atoms: [0, 1] }], untold: 0 });
  });
  it("says it could not tell where a configuration is asked of a molecule in 3D, or the molecule is too large", () => {
    const none = { atoms: [], bonds: [] };
    expect(find("[C@](O)(N)C", none, [methanol]).solid).toEqual({ in: [], untold: 1 });
    expect(find("C", none, [{ id: 1, atoms: Array.from({ length: SOLID_MOST + 1 }, () => ({ symbol: "C" })), bonds: [] }]).solid).toEqual({ in: [], untold: 1 });
  });
});
