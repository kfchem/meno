/** *Copy as* name (docs/EDITOR-2D.md): a name a line, in the order of *Copy as* SMILES, and why there is none. */
import { describe, expect, it } from "vitest";
import { smilesText } from "./chem/drawnText";
import { namesOfDrawn } from "./chem/namesOfDrawn";
import type { Drawn, Model } from "./store/types";

/** Chains side by side, each written by its atoms. */
function chains(...of: string[][]): Model {
  const atoms: Model["atoms"] = [], bonds: Model["bonds"] = [];
  of.forEach((els, row) => els.forEach((el, i) => {
    atoms.push({ id: atoms.length + 1, el, x: i * 1.3, y: row * 5 + (i % 2) * 0.75 } as Model["atoms"][number]);
    if (i) bonds.push({ id: bonds.length + 1, a: atoms.length - 1, b: atoms.length, order: 1 } as Model["bonds"][number]);
  }));
  return { atoms, bonds };
}

describe("the names of what is drawn", () => {
  it("are one a line, in the order its SMILES has", async () => {
    const drawn = chains(["C", "C", "C", "O"], ["C", "C", "C", "C"]);
    expect(smilesText(drawn as Drawn)).toMatchObject({ smiles: "CCCO.CCCC" });
    expect(await namesOfDrawn(drawn)).toEqual({ text: "propan-1-ol\nbutane" });
  });
  it("are none where one has none, and why is said", async () => {
    const one = await namesOfDrawn(chains(["C", "Si", "C"]));
    expect("why" in one && one.why).toMatch(/^Meno /);
    const two = await namesOfDrawn(chains(["C", "C"], ["C", "Si", "C"]));
    expect("why" in two && two.why).toMatch(/^1 of 2 structures: Meno /);
    expect(await namesOfDrawn({ atoms: [], bonds: [] })).toEqual({ why: "There is no structure to name." });
  });
});
