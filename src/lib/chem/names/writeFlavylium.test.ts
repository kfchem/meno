/** Anthocyanidins and their glycosides on the word flavylium: Flv-3.5.1, Flv-3.5.2, P-73.3.2. */
import { describe, expect, it } from "vitest";
import { inputOf } from "./letters";
import { writeNames } from "./write";

const written = (smiles: string) => { const w = writeNames(inputOf(smiles)); return "names" in w ? w.names : []; };
const GLUCOSE = "[C@@H]9O[C@H](CO)[C@@H](O)[C@H](O)[C@H]9O";

describe("a flavylium's name", () => {
  it.each([
    ["Oc1cc(O)c2cc(O)c(-c3ccc(O)c(O)c3)[o+]c2c1", "3,3',4',5,7-pentahydroxyflavylium"],
    [`Oc1cc(O)c2cc(O${GLUCOSE})c(-c3ccc(O)c(O)c3)[o+]c2c1`, "3-(β-D-glucopyranosyloxy)-3',4',5,7-tetrahydroxyflavylium"],
    [`Oc1cc(O${GLUCOSE})c2cc(O${GLUCOSE})c(-c3ccc(O)cc3)[o+]c2c1`, "3,5-bis(β-D-glucopyranosyloxy)-4',7-dihydroxyflavylium"],
    [`Oc1cc(O)c2cc(O${GLUCOSE})c(-c3ccc(O)cc3)[o+]c2c1.[Cl-]`, "3-(β-D-glucopyranosyloxy)-4',5,7-trihydroxyflavylium chloride"],
    // the places of the phenyl group as low as they can be, and of two ways alike the group cited first
    ["Oc1ccc2ccc(-c3cccc(O)c3)[o+]c2c1", "3',7-dihydroxyflavylium"],
    ["Cc1cc(-c2ccc3ccccc3[o+]2)cc(OC)c1O", "4'-hydroxy-3'-methoxy-5'-methylflavylium"],
  ])("%s", (smiles, name) => {
    const [first, second] = written(smiles);
    expect(first).toEqual({ name, preferred: false, kind: "class" });
    expect(second.name).toMatch(/chromenylium/);
  }, 20_000);

  it.each(["Oc1ccc2ccc(-c3ccc4OCOc4c3)[o+]c2c1", "Oc1ccc2ccc(-c3cccs3)[o+]c2c1", "Oc1ccc2cccc(-c3ccccc3)c2[o+]1"])("%s is no flavylium with groups", (smiles) => {
    expect(written(smiles).every((n) => !n.name.includes("flavylium"))).toBe(true);
  });
});
