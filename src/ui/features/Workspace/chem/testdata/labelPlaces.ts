/**
 * What a drawing with a label in it is written as in every place, and drawings to put a label in: the helpers of the tests that hold a
 * label's reading against the same compound drawn out by hand. The files are read by their own numbers (./contractedBlock).
 */
import type { Atom, Bond, Model } from "../../store/types";
import { emptyWorkspaceDocument, expandAbbreviation } from "../../document";
import { drawnOf } from "../../fileActions";
import { structureFileText } from "../../exportMade";
import { drawnFromSmiles } from "../../utils/smilesDrawn";
import { drawnBlocksOf } from "../make3d";
import { identityOfDrawn, labelsDrawnOut } from "../identityOf";
import { formulaOfDrawn, formulaWritten } from "../nameLookup";
import { formulaByNumbers } from "./contractedBlock";

export const atom = (id: number, el: string, x: number, y: number): Atom => ({ id, el, x, y, r: 0.9 }) as Atom;
export const tie = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1): Bond => ({ id, a, b, order, stereo: "none" }) as Bond;

export const docOf = (model: Model) => ({ ...emptyWorkspaceDocument(), model, nextId: 1000 });
export const drawnOut = (smiles: string) => drawnFromSmiles(smiles) as Model;
export const keyOf = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
export const formulaOf = (m: Model) => {
  const f = formulaOfDrawn(labelsDrawnOut(m));
  return f && formulaWritten(f);
};
/** The drawing with every label of it expanded in turn, as Expand does it. */
export const allExpanded = (m: Model): Model => m.atoms.filter((a) => !/^[A-Z][a-z]?$/.test(a.el)).reduce((d, a) => expandAbbreviation(d, a.id), docOf(m)).model;
/** The files a drawing is written as, and what its 3D is made from. */
export const filesOf = (m: Model) => {
  const drawn = drawnOf(docOf(m) as unknown as Parameters<typeof drawnOf>[0]);
  return {
    V2000: structureFileText(drawn, "a.mol"),
    V3000: structureFileText(drawn, "a.mol", { version: "V3000" }),
    SD: structureFileText(drawn, "a.sdf"),
    RXN: structureFileText({ ...drawn, arrows: [{ id: 900, x: Math.max(...m.atoms.map((a) => a.x)) + 4, y: 0, angle: 0, length: 3 }] }, "a.rxn").replace(/^[\s\S]*?\$MOL\n/, ""),
    "what 3D is made from": drawnBlocksOf(m, m.atoms.map((a) => a.id)).map((b) => b.molblock).join("\n"),
  };
};
/** What a drawing is in every place: its identity, its formula, and each file's formula by the file's own numbers. */
export const read = (m: Model) => ({ key: keyOf(m), formula: formulaOf(m), files: Object.values(filesOf(m)).map(formulaByNumbers) });
