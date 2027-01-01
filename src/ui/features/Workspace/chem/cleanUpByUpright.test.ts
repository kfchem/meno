import { describe, expect, it } from "vitest";
import { labelSetOf, layoutMolecule, runsWidth } from "../../../../lib/chem/layout2d";
import { labelFont, registerCut, type GlyphSource } from "../../../../lib/chem/labelFonts";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { editorLayoutOptions } from "../layoutOptions";
import type { Model } from "../store/types";
import { labelsDrawn } from "./engineLayout";

/** t-Bu, drawn with an italic t, on a carbon. */
const model = { atoms: [{ id: 1, x: 0, y: 0, el: "C" }, { id: 2, x: L, y: 0, el: "t-Bu" }], bonds: [{ id: 3, a: 1, b: 2, order: 1 }] } as unknown as Model;

describe("a clean-up", () => {
  it("measures labels alike whether or not the typeface's own italic has been read, as the page has it", () => {
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    const boxes = () => [...labelsDrawn(model, [1, 2], style)([0, 1], [0, 0])];
    const drawn = () => layoutMolecule(model.atoms, [{ a1: 0, a2: 1, order: 1 }], editorLayoutOptions(style), 1).texts.map((t) => runsWidth(t.runs!, 10, labelSetOf(editorLayoutOptions(style))));
    const [was, wide] = [boxes(), drawn()];
    expect(was).toHaveLength(1);
    // (an italic twice as wide as the upright, to be seen by what goes by it)
    const upright = labelFont(style.fontFamily);
    const own: GlyphSource = { capHeight: 0.7, has: () => true, advance: (ch) => 2 * upright.advance(ch), hull: (ch) => upright.hull(ch).map((p) => ({ x: 2 * p.x, y: p.y })) };
    registerCut(style.fontFamily, { italic: true }, own);
    expect(boxes()).toEqual(was);
    expect(drawn()).not.toEqual(wide);
  });
});
