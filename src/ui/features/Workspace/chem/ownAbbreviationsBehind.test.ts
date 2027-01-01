/**
 * An abbreviation of the user's own whose SMILES has its "*" at the end or inside, behind an O, an S, an ester or a CH2, on a page
 * (docs/CTFILE.md, *Abbreviations of the user's own*). Known answers: the whole molecule's SMILES written out by hand, compared as the
 * structures they are, and formulas counted by hand (sec-butyl methyl sulfide C5H12S).
 */
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { labelProblem, setCustomAbbreviations } from "../../../../lib/chem/abbreviations";
import { readAlone } from "../../../../lib/chem/labelOnBonds";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { drawnSmiles } from "./drawnSmiles";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { formulaOfDrawn, formulaWritten } from "./nameLookup";

const OWN = [
  { label: "Rvq", smiles: "CC[C@H](*)C", name: "sec-butyl" },
  { label: "Rtq", smiles: "C1CC1*", name: "cyclopropyl" },
  { label: "Zcq", smiles: "C/C=C\\*", name: "(Z)-prop-1-enyl" },
  { label: "Axq", smiles: "CC=[C@]=C*", name: "buta-1,2-dienyl" },
];
afterEach(() => setCustomAbbreviations([]));

const identity = (m: Parameters<typeof labelsDrawnOut>[0]) => identityOfDrawn(labelsDrawnOut(m)).text;
/** `label` typed at the end of a bond to a carbon. */
function typed(label: string) {
  setCustomAbbreviations(OWN);
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const x = store.getState().addAtom(0, 0, "C");
  store.getState().addBond(x, store.getState().addAtom(-L, 0, "C"), 1);
  store.getState().writeLabel([x], label);
  const { model } = store.getState();
  const formula = formulaOfDrawn(labelsDrawnOut(model));
  return { identity: identity(model), formula: formula && formulaWritten(formula), smiles: drawnSmiles(model) };
}
const of = async (smiles: string) => identity(withoutStereoOpen(await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as Parameters<typeof labelsDrawnOut>[0]);

describe("an own abbreviation whose * is not first", () => {
  it.each([
    ["Rvq", "CC[C@H](C)C", "C5H12"],
    ["SRvq", "CC[C@H](SC)C", "C5H12S"],
    ["ORvq", "CC[C@H](OC)C", "C5H12O"],
    ["CO2Rvq", "CC[C@H](OC(=O)C)C", "C6H12O2"],
    ["CH2Rvq", "CC[C@H](CC)C", "C6H14"],
    ["ORtq", "C1CC1OC", "C4H8O"],
    ["NHRtq", "C1CC1NC", "C4H9N"],
    ["OZcq", "C/C=C\\OC", "C4H8O"],
  ])("%s on a methyl is %s", async (label, smiles, formula) => {
    const read = typed(label);
    expect(read.formula).toBe(formula);
    expect(read.identity).toBe(await of(smiles));
  });

  it("the other hand is told from it", async () => {
    expect(typed("SRvq").identity).not.toBe(await of("CC[C@@H](SC)C"));
  });

  it("one whose configuration no text from its * states stands by itself, and is words behind an O", () => {
    expect(typed("Axq").formula).toBe("C5H8");
    expect(typed("OAxq").smiles).toBe("*C");
  });

  it("is Z or E in a formula too, on the metal or the atom it is on, and has none in an ion or on an H", () => {
    setCustomAbbreviations([OWN[2], { label: "Ecq", smiles: "*/C=C/C", name: "(E)-prop-1-enyl" }]);
    // (the four atoms in turn, X-C=C-C: whether the ends are on one side)
    const sides = (label: string) => {
      const g = readAlone(label)!;
      return g.bonds.flatMap((b) => (b.order === 2 ? [b.cisTrans ? { from: g.atoms[b.cisTrans.refs[0]]?.el, to: g.atoms[b.cisTrans.refs[1]]?.el, cis: b.cisTrans.cis } : null] : []));
    };
    for (const [formula, el] of [["PdCl(?)(PMe3)2", "Pd"], ["SnMe3?", "Sn"], ["Si(?)Me3", "Si"], ["Li?", "Li"], ["?Cl", "Cl"]]) {
      expect(sides(formula.replace("?", "Zcq")), formula).toEqual([{ from: el, to: "C", cis: true }]);
      expect(sides(formula.replace("?", "Ecq")), formula).toEqual([{ from: el, to: "C", cis: false }]);
    }
    for (const label of ["NaZcq", "HZcq"]) expect(sides(label), label).toEqual([null]);
  });

  it("keeps its name when it is edited, and no other takes it", () => {
    setCustomAbbreviations(OWN);
    expect(labelProblem("Rvq", OWN[0])).toBeNull();
    expect(labelProblem("Rvq", OWN[1])).toBe("Rvq is already one of yours: sec-butyl.");
  });
});
