// A centre a bold or hashed line leaves open (lib/chem/perception/stereo/from2d `linesRead`) is marked on the page as not read, in the
// line's own words - the sentence a structure read from a figure notes there - whether or not the structure holds a wedge or a double bond.
import { describe, expect, it, vi } from "vitest";
import * as drawn from "../../../../lib/layout/drawn";
import { BOLD_BETWEEN, BOLD_TO_LARGE, BOLD_TWO, HASHED_BETWEEN, HASHED_TO_LARGE, HASHED_TWO, lineOpenSaid } from "../../../../lib/chem/perception/stereo/from2d";
import type { FigureRead } from "../../../../lib/figure/read";
import { structureOf } from "../../../../lib/figure/structure";
import { layout2D } from "../../../../lib/layout/engine";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import type { Model } from "../store/types";
import { figureLabels, modelOf } from "../utils/figures";
import { unsureOf } from "./drawing";

vi.mock("../../../../lib/layout/drawn", async (original) => {
  const real = await original<typeof import("../../../../lib/layout/drawn")>();
  return { ...real, unsureStereo: vi.fn(real.unsureStereo) };
});

type Look = "bold" | "hashed";
/** A structure from SMILES laid out as the engine draws it, the bonds between the atoms given (by SMILES index) drawn as `look`; atom i has id i + 1. */
function page(smiles: string, looks: [number, number, Look][] = []): Model {
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  const look = (a: number, b: number) => looks.find(([p, q]) => (p === a && q === b) || (p === b && q === a))?.[2];
  return {
    atoms: input.atoms.map((a, i) => ({ id: i + 1, x: out.x[i], y: out.y[i], r: 0.9, el: a.el })),
    bonds: input.bonds.map(({ a, b, order }, k) => ({ id: 1000 + k, a: a + 1, b: b + 1, order: order as 1 | 2 | 3, ...(look(a, b) ? { display: look(a, b) } : {}) })),
  };
}
/** The atoms marked as not read, by SMILES index, and what each mark says. */
function marked(m: Model): Map<number, string | undefined> {
  const u = unsureOf(m);
  return new Map([...u.atoms].map((id) => [id - 1, u.said.get(id)]));
}

describe("a centre a line leaves open, in a structure with no wedge and no double bond", () => {
  // (butane-2,3-diol's kin, CC(O)C(N)CC: C2 and C3 are stereocentres, the line between them states neither)
  it("a bold bond between two stereocentres: both marked, the bold bond's words", () => {
    const words = lineOpenSaid(BOLD_BETWEEN);
    expect(words).toBe("A bold bond between two stereocentres states neither: none is read here.");
    expect(marked(page("CC(O)C(N)CC", [[1, 3, "bold"]]))).toEqual(new Map([[1, words], [3, words]]));
  });

  it("a hashed line between two stereocentres: both marked, the hashed line's words", () => {
    expect(marked(page("CC(O)C(N)CC", [[1, 3, "hashed"]]))).toEqual(new Map([[1, lineOpenSaid(HASHED_BETWEEN)], [3, lineOpenSaid(HASHED_BETWEEN)]]));
  });

  // (2-hydroxy-2-methylbutanenitrile, its C2 quaternary: two lines of one kind at it state no one configuration)
  it("two bold bonds at one centre: marked, the two bold bonds' words", () => {
    expect(marked(page("CCC(C)(O)C#N", [[2, 3, "bold"], [2, 4, "bold"]]))).toEqual(new Map([[2, lineOpenSaid(BOLD_TWO)]]));
  });

  it("two hashed lines at one centre: marked, the two hashed lines' words", () => {
    expect(marked(page("CCC(C)(O)C#N", [[2, 3, "hashed"], [2, 4, "hashed"]]))).toEqual(new Map([[2, lineOpenSaid(HASHED_TWO)]]));
  });

  // (1-cyclohexylethan-1-ol: a line to the cyclohexyl, a group of two other groups, does not say which end it belongs to)
  it("a bold bond to a cyclohexyl: marked, the words for a group of that size", () => {
    expect(marked(page("CC(O)C1CCCCC1", [[1, 3, "bold"]])).get(1)).toBe(lineOpenSaid(BOLD_TO_LARGE));
  });

  it("a hashed line to a cyclohexyl: marked, the words for a group of that size", () => {
    expect(marked(page("CC(O)C1CCCCC1", [[1, 3, "hashed"]])).get(1)).toBe(lineOpenSaid(HASHED_TO_LARGE));
  });

  // (2-methylcyclohexan-1-ol: the bold bond to the methyl, an end group, is read as the solid wedge it stands for - C1 open, nothing
  //  drawn at it, so not marked as read by luck)
  it("a bold bond to a methyl that is read: no mark", () => {
    expect(marked(page("CC1CCCCC1O", [[0, 1, "bold"]])).size).toBe(0);
  });

  // (the same ring drawn flat, one ring bond bold: a ring's near edge, no line out of a centre)
  it("a flat ring with one ring bond bold: no mark", () => {
    expect(marked(page("CC1CCCCC1O", [[1, 2, "bold"]])).size).toBe(0);
  });

  it("no line, no wedge, no double bond and no ring: nothing is read at all", () => {
    const read = vi.mocked(drawn.unsureStereo);
    read.mockClear();
    expect(marked(page("CC(O)C(N)CC")).size).toBe(0);
    expect(read).not.toHaveBeenCalled();
    marked(page("CC(O)C(N)CC", [[1, 3, "bold"]]));
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe("the figure's note and the page's mark", () => {
  it("say the same sentence of one drawing", () => {
    const m = page("CC(O)C1CCCCC1", [[1, 3, "bold"]]);
    // (the same drawing as a figure read: in points, y down, the OH labelled, the bold bond bold)
    const L = 20;
    const figure: FigureRead = {
      atoms: m.atoms.map((a) => ({ x: 100 + a.x * L, y: 100 - a.y * L, ...(a.el === "O" ? { label: "OH" } : {}) })),
      bonds: m.bonds.map((b) => ({ a: b.a - 1, b: b.b - 1, order: b.order as 1 | 2 | 3, ...(b.display === "bold" ? { bold: true } : {}) })),
      bond: L * 1.5,
      left: { letters: [] },
    };
    const noted = structureOf(figure, figureLabels).atoms[1].unsure ?? [];
    expect(noted).toEqual([lineOpenSaid(BOLD_TO_LARGE)]);
    const fromFigure = modelOf(figure, (x, y) => ({ sha256: "0", x, y, bond: L * 1.5 }));
    expect([unsureOf(fromFigure).said.get(fromFigure.atoms[1].id)]).toEqual(noted);
    expect([marked(m).get(1)]).toEqual(noted);
  });
});
