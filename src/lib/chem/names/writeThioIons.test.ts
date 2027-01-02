import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { readName } from "./read";
import { writeName } from "./write";
import { drawnTwoWays } from "./writeSalts";

/** The ion of a thio acid: one name whichever of its two atoms is drawn with the charge (P-72.2.2.2.1.1), as an ester's without a letter (P-65.6.1, P-65.6.2.1). */
const WRITTEN: [rule: string, smiles: string, name: string, preferred: boolean][] = [
  ["P-72.2.2.2.1.1", "CCCC(=O)[S-]", "butanethioate", true],
  ["P-72.2.2.2.1.1", "CCCC(=S)[O-]", "butanethioate", true],
  ["P-65.6.2.1", "[Na+].CCCC(=O)[S-]", "sodium butanethioate", true],
  ["P-65.6.2.1", "[Na+].CCCC(=S)[O-]", "sodium butanethioate", true],
  ["P-65.6.2.1", "[K+].O=C([S-])C1CCCC1", "potassium cyclopentanecarbothioate", true],
  ["P-65.6.3.3.5", "[Li+].CCSC(=O)CCCC(=O)[S-]", "lithium 5-(ethylsulfanyl)-5-oxopentanethioate", true],
  ["P-65.6.2.1", "[Na+].[Na+].[S-]C(=O)CCCC(=O)[S-]", "disodium pentanebis(thioate)", false],
  ["P-65.6.2.1", "[Na+].[Na+].[S-]C(=O)C1CCC(C1)C(=O)[S-]", "disodium cyclopentane-1,3-dicarbothioate", false],
];

const readings = (name: string) => { const r = readName(name); return "stopped" in r ? [] : r.readings; };

describe("ions of acids with sulfur for one oxygen", () => {
  it.each(WRITTEN)("%s: %s is %s", (_rule, smiles, name, preferred) => {
    expect(writeName(smilesInput(smiles))).toEqual({ name, preferred });
  });

  it("takes the two drawings of one ion for one, and nothing else", () => {
    expect(readings("sodium butanethioate")).toHaveLength(2);
    expect(drawnTwoWays(readings("sodium butanethioate"), smilesInput("[Na+].CCCC(=S)[O-]"))).toBe(true);
    // (another ion than the two)
    expect(drawnTwoWays(readings("sodium butanethioate"), smilesInput("[Na+].CC(C)C(=O)[S-]"))).toBe(false);
    // (the free acid: its hydrogen is on one atom or on the other, and these are two compounds, P-65.1.5.1)
    expect(readings("butanethioic acid")).toHaveLength(2);
    expect(drawnTwoWays(readings("butanethioic acid"), smilesInput("CCCC(=O)S"))).toBe(false);
    // (two esters, each group at the one place or the other)
    const esters = readings("S-ethyl S-methyl 2-fluorobenzene-1,4-dicarbothioate");
    expect(esters).toHaveLength(2);
    expect(drawnTwoWays(esters, esters[0].input)).toBe(false);
    // (a charge on another group is another ion)
    const [one, other] = ["CC(C(=O)[S-])CC(=O)S", "CC(C(=O)S)CC(=O)[S-]"].map((s) => ({ input: smilesInput(s), identity: identity(smilesInput(s)).text }));
    expect(drawnTwoWays([one, other], one.input)).toBe(false);
  });
});
