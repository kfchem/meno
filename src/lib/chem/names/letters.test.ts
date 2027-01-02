/** A letter in the name of a sugar's compound is settled in the whole compound, not in the group by itself (P-92.1, P-102.5.6.2, P-102.6.1). Names made by the rules, structures worked out by hand. */
import { describe, expect, it } from "vitest";
import { smilesInput } from "../../layout/smilesInput";
import { identity } from "../identity";
import { lettersTurned } from "./letters";
import { readName } from "./read";
import { writeClassName } from "./write";

const GAL = "[C@@H]1O[C@H](CO)[C@H](O)[C@H](O)[C@H]1O";
const RIB = "[C@@H]9O[C@H](CO)[C@@H](O)[C@H]9O";
const WHOLE: readonly (readonly [string, string, string])[] = [
  ["the carbon with OH goes before the one with the sugar's O", "(2S,3R)-2-amino-3-hydroxybutyl beta-D-galactopyranoside", `C([C@H](N)[C@H](O)C)O${GAL}`],
  ["the acetate's carbon goes before the sugar's", "(2S)-3-(beta-D-galactopyranosyloxy)-2-hydroxypropyl acetate", `CC(=O)OC[C@@H](O)CO${GAL}`],
  ["Cl goes before the sugar's O, at a double bond", "(2Z)-2-(chloromethyl)but-2-en-1-yl beta-D-galactopyranoside", `C(O${GAL})/C(CCl)=C/C`],
  ["a base's sulfur goes before the carbon with OH", "2-{[(2R,3R)-2-amino-3-hydroxybutyl]sulfanyl}adenosine", `C([C@H](N)[C@H](O)C)SC1=NC(N)=C2N=CN(${RIB})C2=N1`],
];

describe("letters beside a sugar", () => {
  for (const [why, name, smiles] of WHOLE) {
    it(`${name}: ${why}`, () => {
      const read = readName(name);
      const of = smilesInput(smiles);
      expect("stopped" in read ? read.stopped.said : read.readings.map((r) => r.identity)).toEqual([identity(of).text]);
      const written = writeClassName(of);
      const letters = /\(([^()]*[RSZ])\)/.exec(name)![1];
      expect("none" in written ? written.none : written.name).toContain(`(${letters})`);
    });
  }
  it("the mirror image has R for S, and the same E and Z", () => {
    const turned = lettersTurned({ atoms: [], bonds: [], letters: [{ label: "R", atom: 0 }, { label: "s", atom: 1 }, { label: "Z", bond: 0 }] });
    expect(turned.letters!.map((l) => l.label)).toEqual(["S", "s", "Z"]);
  });
});

describe("r and s beside a place the name leaves open", () => {
  it.each([
    ["(1r,4r)-4-(butan-2-yl)cyclohexan-1-ol", "O[C@H]1CC[C@@H](CC1)C(C)CC"],
    ["(1s,4s)-4-(butan-2-yl)cyclohexan-1-ol", "O[C@@H]1CC[C@@H](CC1)C(C)CC"],
  ])("%s is read, the open place left open", (name, smiles) => {
    const read = readName(name);
    expect("stopped" in read ? read.stopped.said : read.readings.map((r) => r.identity)).toEqual([identity(smilesInput(smiles)).text]);
  });
  it("where the letters hang on the open place they are refused, and the refusal says so", () => {
    const read = readName("(1s,3s)-cyclohexane-1,3,5-triol");
    expect("stopped" in read && read.stopped.said).toMatch(/hang on a place the name leaves open/);
  });
});
