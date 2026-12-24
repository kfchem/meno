import { beforeEach, describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { createWorkspaceDocument } from "../document";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { labelReading } from "../utils/labelTyping";
import { useNotices } from "../../../notices";
import { drawnFromSmiles } from "../chem/testdata/identityCases";
import { identityOfDrawn, labelsDrawnOut } from "../chem/identityOf";
import { drawnSmiles } from "../chem/drawnSmiles";

/** `label` typed on an ethyl, at its left end or its right: the label kept, and the drawing. */
function typed(label: string, end: "left" | "right") {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const s = end === "left" ? 1 : -1;
  const at = [0, 1, 2].map((k) => st().addAtom(k * 0.87 * s * NOMINAL_BOND_LENGTH, k % 2 ? 0.5 * NOMINAL_BOND_LENGTH : 0, "C"));
  st().addBond(at[0], at[1], 1);
  st().addBond(at[1], at[2], 1);
  st().beginLabelEdit(at[0], "");
  // (as the field gives it: the label as it is kept, and what was typed)
  st().setLabelEditValue(keptLabel(label, labelReading));
  st().commitLabelEdit(label);
  return { kept: st().model.atoms.find((a) => a.id === at[0])!.el, model: st().model };
}
const compound = (smiles: string) => identityOfDrawn(labelsDrawnOut(drawnFromSmiles(smiles))).text;
const said = () => useNotices.getState().notices.map((n) => n.text);

beforeEach(() => {
  for (const n of useNotices.getState().notices) useNotices.getState().dismiss(n.id);
});

describe("a label typed as it is drawn on a bond's left, at either end of an ethyl, is the compound it says", () => {
  // (each compound by hand)
  it.each([
    ["PhSO2", "SO2Ph", "CCS(=O)(=O)c1ccccc1"],
    ["MeSO2", "SO2Me", "CCS(=O)(=O)C"],
    ["TolSO2", "SO2Tol", "CCS(=O)(=O)c1ccc(C)cc1"],
    ["PhSO", "SOPh", "CCS(=O)c1ccccc1"],
    ["MeSO3", "OSO2Me", "CCOS(=O)(=O)C"],
    ["MeSO2O", "OSO2Me", "CCOS(=O)(=O)C"],
    ["O2NO", "ONO2", "CCO[N+](=O)[O-]"],
    ["MeSS", "SSMe", "CCSSC"],
    ["tBuSS", "SSt-Bu", "CCSSC(C)(C)C"],
    ["SSMe", "SSMe", "CCSSC"],
    ["SStBu", "SSt-Bu", "CCSSC(C)(C)C"],
    ["PhO2S", "SO2Ph", "CCS(=O)(=O)c1ccccc1"],
    ["TsNH", "NHTs", "CCNS(=O)(=O)c1ccc(C)cc1"],
    ["ClZn", "ZnCl", "CC[Zn]Cl"],
    ["BrZn", "ZnBr", "CC[Zn]Br"],
    ["BrMg", "MgBr", "CC[Mg]Br"],
    ["HZn", "ZnH", "CC[Zn][H]"],
    ["CuH", "CuH", "CC[Cu][H]"],
    ["H3Sn", "SnH3", "CC[SnH3]"],
    ["D3CO", "OCD3", "CCOC([2H])([2H])[2H]"],
    ["COSiPr", "COSiPr", "CCC(=O)SC(C)C"],
  ])("%s", (label, kept, smiles) => {
    for (const end of ["left", "right"] as const) {
      const t = typed(label, end);
      expect(t.kept, end).toBe(kept);
      expect(identityOfDrawn(labelsDrawnOut(t.model)).text, end).toBe(compound(smiles));
      expect(identityOfDrawn(drawnFromSmiles(drawnSmiles(t.model)!)).text, end).toBe(compound(smiles));
    }
    expect(said()).toEqual([]);
  });

  it("the letters turned round that a page saved earlier holds are the sulfone, the sulfonate and the nitrate; OSPh is what it says", () => {
    for (const [held, smiles] of [
      ["O2SPh", "CCS(=O)(=O)c1ccccc1"],
      ["O3SMe", "CCOS(=O)(=O)C"],
      ["OO2SMe", "CCOS(=O)(=O)C"],
      ["O2NO", "CCO[N+](=O)[O-]"],
      ["OSPh", "CCOSc1ccccc1"],
    ] as const) {
      const { model } = typed("Me", "right");
      const page = { ...model, atoms: model.atoms.map((a) => (a.el === "Me" ? { ...a, el: held } : a)) };
      expect(page.atoms.some((a) => a.el === held)).toBe(true);
      expect(identityOfDrawn(labelsDrawnOut(page)).text, held).toBe(compound(smiles));
    }
  });

  it("a label that is two compounds is words at either end, no compound of either, and both ways of writing it are said", () => {
    for (const end of ["left", "right"] as const) {
      const t = typed("Ph2PO", end);
      expect(t.kept).toBe("Ph2PO");
      expect(labelsDrawnOut(t.model).atoms).toHaveLength(3);
      expect(said()).toEqual(["Ph2PO may be OPPh2 or P(O)Ph2. Type the one you mean; until then the label is words."]);
    }
    typed("(EtO)2PO", "right");
    expect(said()).toEqual(["(EtO)2PO may be OP(OEt)2 or P(O)(OEt)2. Type the one you mean; until then the label is words."]);
  });
});
