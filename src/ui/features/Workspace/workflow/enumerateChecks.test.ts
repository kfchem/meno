import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { valenceFlagged } from "./enumerateChecks";

const template = (smiles: string): Model => {
  const m = drawnFromSmiles(smiles);
  let n = 0;
  return { ...m, atoms: m.atoms.map((a) => (a.el === "*" ? { ...a, el: "R#", rgroups: [++n] } : a)) };
};

describe("Enumerate's valence, checked before it runs", () => {
  it("says nothing where Meno's rule flags nothing: a phenyl template, a methyl, a chlorine, a methoxy", () => {
    expect(valenceFlagged(template("*c1ccccc1"), "R1: Me\nCl\n*OC")).toEqual([]);
  });

  it("names the template or the option the rule flags, in its words", () => {
    // (an option drawn with a carbon of four single bonds and a double one - six - and a fluorine of two)
    const said = valenceFlagged(template("*c1ccccc1"), "R1: Me\n*C(C)(C)(C)=C\n*F(C)");
    expect(said).toEqual([
      'R1, option 2 ("*C(C)(C)(C)=C"): Too many bonds: a valence of 6, where carbon takes at most 4.',
      'R1, option 3 ("*F(C)"): Too many bonds: a valence of 2, where fluorine takes at most 1.',
    ]);
    // (an over-valent template)
    const over: Model = { ...template("*c1ccccc1") };
    const c = over.atoms.find((a) => a.el === "C")!;
    over.atoms = [...over.atoms, { id: 900, el: "C", x: c.x + 1.5, y: c.y, r: 0.9 }, { id: 901, el: "C", x: c.x - 1.5, y: c.y, r: 0.9 }];
    over.bonds = [...over.bonds, { id: 902, a: c.id, b: 900, order: 1 }, { id: 903, a: c.id, b: 901, order: 1 }];
    expect(valenceFlagged(over, "R1: Me")[0]).toMatch(/^The template: Too many bonds: a valence of \d, where carbon takes at most 4\.$/);
  });
});
