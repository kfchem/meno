import { describe, expect, it } from "vitest";
import { STYLE_PRESETS, styleOf } from "../../../../lib/chem/style";
import { figureOfSvg } from "../../../../testing/drawnFigure";
import { identityOfDrawn } from "../chem/identityOf";
import { emptyWorkspaceDocument } from "../document";
import { drawingSvg } from "../fileActions";
import { figureFrom } from "./figures";
import { drawnFromSmiles } from "./smilesDrawn";
import { measured } from "../../../../testing/timeouts";

// Rifabutin's nine stereocentres in its large ring, some with a hash at the corner beside them: each read as drawn, in every style, nothing said.
const RIFABUTIN = "C[C@H]1/C=C/C=C(\\C(=O)NC2=C(C3=C(C4=C(C(=C3O)C)O[C@@](C4=O)(O/C=C/[C@@H]([C@H]([C@H]([C@@H]([C@@H]([C@@H]([C@H]1O)C)O)C)OC(=O)C)C)OC)C)C5=NC6(CCN(CC6)CC(C)C)N=C25)O)/C";

describe("a large ring with hashes at its corners, read from a figure", () => {
  it("has every centre as drawn, in five styles", () => {
    const doc = emptyWorkspaceDocument();
    const aromatic = { aromaticEnabled: doc.aromaticEnabled, aromaticRings: doc.aromaticRings };
    const model = drawnFromSmiles(RIFABUTIN);
    for (const { id } of STYLE_PRESETS) {
      const read = figureFrom(figureOfSvg(drawingSvg(model, aromatic, styleOf({ preset: id, changes: {} }), false)), "a".repeat(64), 0);
      if ("none" in read) throw new Error(`${id}: ${read.none}`);
      expect(identityOfDrawn(read.model).text, id).toBe(identityOfDrawn(model).text);
      expect([...read.model.atoms, ...read.model.bonds].flatMap((x) => x.unsure?.said ?? []), id).toEqual([]);
    }
  }, measured(2400));
});
