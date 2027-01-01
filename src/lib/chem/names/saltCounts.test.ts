import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";

const ids = (all: readonly string[]) => all.map((s) => identity(smilesInput(s)).text);
const read = (name: string) => {
  const r = readName(name);
  return "stopped" in r ? r.stopped.said : r.readings.map((x) => x.identity);
};

const GLU1 = "N[C@@H](CCC(=O)O)C(=O)[O-]";
const GLU2 = "N[C@@H](CCC(=O)[O-])C(=O)[O-]";
const ASP1 = "N[C@@H](CC(=O)O)C(=O)[O-]";
const ASP2 = "N[C@@H](CC(=O)[O-])C(=O)[O-]";

describe("how many metal ions a salt has", () => {
  it.each<[string, string[]]>([
    ["sodium L-glutamate", [`[Na+].${GLU1}`, `[Na+].[Na+].${GLU2}`]],
    ["potassium glutamate", ["[K+].NC(CCC(=O)O)C(=O)[O-]", "[K+].[K+].NC(CCC(=O)[O-])C(=O)[O-]"]],
    ["sodium aspartate", ["[Na+].NC(CC(=O)O)C(=O)[O-]", "[Na+].[Na+].NC(CC(=O)[O-])C(=O)[O-]"]],
    ["ammonium L-glutamate", [`[NH4+].${GLU1}`, `[NH4+].[NH4+].${GLU2}`]],
    ["magnesium L-aspartate", [`[Mg+2].${ASP1}.${ASP1}`, `[Mg+2].${ASP2}`]],
    ["monosodium L-glutamate", [`[Na+].${GLU1}`]],
    ["monosodium glutamate", ["[Na+].NC(CCC(=O)O)C(=O)[O-]"]],
    ["monopotassium L-aspartate", [`[K+].${ASP1}`]],
    ["monoammonium L-glutamate", [`[NH4+].${GLU1}`]],
    ["disodium L-glutamate", [`[Na+].[Na+].${GLU2}`]],
    ["monopotassium phthalate", ["[K+].OC(=O)c1ccccc1C(=O)[O-]"]],
    ["monosodium acetate", ["[Na+].CC(=O)[O-]"]],
    ["disodium citrate", ["[Na+].[Na+].OC(=O)CC(O)(CC(=O)[O-])C(=O)[O-]", "[Na+].[Na+].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)O"]],
    // (the ending's own number of them, as before)
    ["sodium citrate", ["[Na+].[Na+].[Na+].[O-]C(=O)CC(O)(CC(=O)[O-])C(=O)[O-]"]],
    ["potassium tartrate", ["[K+].[K+].[O-]C(=O)C(O)C(O)C(=O)[O-]"]],
    ["sodium N-acetyl-L-glutamate", ["[Na+].[Na+].CC(=O)N[C@@H](CCC(=O)[O-])C(=O)[O-]"]],
    ["calcium (2S)-2-aminopentanedioate", [`[Ca+2].${GLU2}`]],
    ["L-lysine monohydrochloride", ["NCCCC[C@H](N)C(=O)O.Cl"]],
  ])("%s", (name, smiles) => expect(read(name)).toEqual(ids(smiles)));

  it("says that the charges do not cancel where a number leaves none or too many", () => {
    for (const name of ["trisodium L-glutamate", "monosodium sulfate"]) expect(read(name)).toMatch(/charges/);
  });
});
