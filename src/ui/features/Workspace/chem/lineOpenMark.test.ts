// A centre a bold or hashed line leaves open (lib/chem/perception/stereo/from2d `linesRead`) is marked on the page as not read, in the
// line's own words - the sentence a structure read from a figure notes there - whether or not the structure holds a wedge or a double bond.
import { describe, expect, it, vi } from "vitest";
import * as drawn from "../../../../lib/layout/drawn";
import { BOLD_BETWEEN, BOLD_TWO, HASHED_BETWEEN, HASHED_TWO, lineOpenSaid } from "../../../../lib/chem/perception/stereo/from2d";
import type { FigureRead } from "../../../../lib/figure/read";
import { structureOf } from "../../../../lib/figure/structure";
import { layout2D } from "../../../../lib/layout/engine";
import { readStereo } from "../../../../lib/layout/drawn";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import type { Model } from "../store/types";
import { figureLabels, modelOf } from "../utils/figures";
import { drawingOf, unsureOf } from "./drawing";
import { drawingRead } from "../../../../lib/layout/drawingOf";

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

  // (1-(4-methylcyclohexyl)ethan-1-ol: the ring's C1 is a stereocentre, cis or trans to the methyl, so the line may be either end's)
  it("a bold bond to a 4-methylcyclohexyl: both ends marked, the words for two stereocentres", () => {
    expect(marked(page("CC(O)C1CCC(C)CC1", [[1, 3, "bold"]]))).toEqual(new Map([[1, lineOpenSaid(BOLD_BETWEEN)], [3, lineOpenSaid(BOLD_BETWEEN)]]));
  });

  it("a hashed line to a 4-methylcyclohexyl: both ends marked, the words for two stereocentres", () => {
    expect(marked(page("CC(O)C1CCC(C)CC1", [[1, 3, "hashed"]]))).toEqual(new Map([[1, lineOpenSaid(HASHED_BETWEEN)], [3, lineOpenSaid(HASHED_BETWEEN)]]));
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
    const m = page("CC(O)C1CCC(C)CC1", [[1, 3, "bold"]]);
    // (the same drawing as a figure read: in points, y down, the OH labelled, the bold bond bold)
    const L = 20;
    const figure: FigureRead = {
      atoms: m.atoms.map((a) => ({ x: 100 + a.x * L, y: 100 - a.y * L, ...(a.el === "O" ? { label: "OH" } : {}) })),
      bonds: m.bonds.map((b) => ({ a: b.a - 1, b: b.b - 1, order: b.order as 1 | 2 | 3, ...(b.display === "bold" ? { bold: true } : {}) })),
      bond: L * 1.5,
      left: { letters: [] },
    };
    const noted = structureOf(figure, figureLabels).atoms[1].unsure ?? [];
    expect(noted).toEqual([lineOpenSaid(BOLD_BETWEEN)]);
    const fromFigure = modelOf(figure, (x, y) => ({ sha256: "0", x, y, bond: L * 1.5 }));
    expect([unsureOf(fromFigure).said.get(fromFigure.atoms[1].id)]).toEqual(noted);
    expect([marked(m).get(1)]).toEqual(noted);
  });
});

/** The same drawing as a figure read: in points, y down, an O labelled OH where it has one bond and an S as S, a bold bond bold, a hashed line as even hashes. */
function figureOf(m: Model): FigureRead {
  const L = 20;
  const degree = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id).length;
  return {
    atoms: m.atoms.map((a) => ({ x: 100 + a.x * L, y: 100 - a.y * L, ...(a.el === "O" ? { label: degree(a.id) === 1 && !m.bonds.some((b) => (b.a === a.id || b.b === a.id) && b.order === 2) ? "OH" : "O" } : a.el === "S" ? { label: "S" } : {}) })),
    bonds: m.bonds.map((b) => ({ a: b.a - 1, b: b.b - 1, order: b.order as 1 | 2 | 3, ...(b.display === "bold" ? { bold: true } : {}), ...(b.display === "hashed" ? { stereo: "down" as const, either: true as const } : {}), ...(b.stereo === "up" || b.stereo === "down" ? { stereo: b.stereo, narrow: (b.narrow ?? b.a) - 1 } : {}) })),
    bond: L * 1.5,
    left: { letters: [] },
  };
}
/** The configuration the drawing reads at atom i (SMILES index), as the page reads it. */
const readAt = (m: Model, i: number) => {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).tetra.get(i);
};
/** The same structure with the bond i-j a wedge narrow at i, `stereo` - what the line stands for. */
const wedgeAt = (m: Model, i: number, j: number, stereo: "up" | "down"): Model => ({
  ...m,
  bonds: m.bonds.map((b) => ((b.a === i + 1 && b.b === j + 1) || (b.a === j + 1 && b.b === i + 1) ? { id: b.id, a: b.a, b: b.b, order: b.order, stereo, narrow: i + 1 } : b)),
});
/** Read at centre c, as the wedge narrow at c it stands for, with no mark and no figure note there. */
function readAsWedge(m: Model, c: number, far: number, stereo: "up" | "down") {
  expect(drawingRead(m).read.has(c)).toBe(true);
  expect(readAt(m, c)).toEqual(readAt(wedgeAt(m, c, far, stereo), c));
  expect(unsureOf(m).atoms.has(c + 1)).toBe(false);
  expect((structureOf(figureOf(m), figureLabels).atoms[c].unsure ?? []).filter((u) => /read/.test(u))).toEqual([]);
}

describe("a line from a stereocentre to an atom that is no place for a stereocentre, whatever its size", () => {
  // (1-methyl-2-(prop-1-en-2-yl)pyrrolidin-3-one: the isopropenyl carbon is trigonal, no place for a configuration, so the line can only
  //  belong to the ring CH between the N and the C=O - read there as the wedge it stands for)
  it("a bold bond from a ring CH to an isopropenyl: read as towards the viewer, no mark, no note", () => {
    readAsWedge(page("CN1CCC(=O)C1C(C)=C", [[6, 7, "bold"]]), 6, 7, "up");
  });
  it("the same bond as a hashed line: read as away", () => {
    readAsWedge(page("CN1CCC(=O)C1C(C)=C", [[6, 7, "hashed"]]), 6, 7, "down");
  });
  // (1-phenylethan-1-ol: the ring's ipso carbon is trigonal)
  it("a bold bond from a CH(OH) to a phenyl: read at the CH", () => {
    readAsWedge(page("CC(O)c1ccccc1", [[1, 3, "bold"]]), 1, 3, "up");
  });
  // (3-hydroxybutan-2-one: the carbonyl carbon is trigonal)
  it("a hashed line from a CH(OH) to an acetyl's C=O carbon: read at the CH", () => {
    readAsWedge(page("CC(O)C(C)=O", [[1, 3, "hashed"]]), 1, 3, "down");
  });
  // (3-methylbut-3-en-2-ol: a hashed wedge narrow at the isopropenyl carbon, wide at the CH(OH) centre, stands for one narrow there)
  it("a hashed wedge the wrong way round, narrow at an isopropenyl carbon: read as away at the centre", () => {
    const flat = page("OC(C)C(C)=C");
    const m = wedgeAt(flat, 3, 1, "down");
    expect(drawingRead(m).read.has(1)).toBe(true);
    expect(readAt(m, 1)).toEqual(readAt(wedgeAt(flat, 1, 3, "down"), 1));
    expect(unsureOf(m).atoms.has(2)).toBe(false);
  });
  // (3-methylbutan-2-ol: the isopropyl's CH has two methyls alike, so it is no stereocentre (the core's open places, nothing read) and the
  //  line can only be C2's - read there, the CH not marked)
  it("a bold bond from a CH(OH) to an isopropyl's CH: read at the CH(OH), nothing marked", () => {
    const m = page("CC(O)C(C)C", [[1, 3, "bold"]]);
    readAsWedge(m, 1, 3, "up");
    expect(marked(m).size).toBe(0);
  });
  it("the same bond as a hashed line: read as away", () => {
    const m = page("CC(O)C(C)C", [[1, 3, "hashed"]]);
    readAsWedge(m, 1, 3, "down");
    expect(marked(m).size).toBe(0);
  });
  // (1-cyclohexylethan-1-ol: the ring's C1 has its two ring arms alike, no stereocentre either)
  it("a bold bond from a CH(OH) to a cyclohexyl's C1: read at the CH(OH), nothing marked", () => {
    const m = page("CC(O)C1CCCCC1", [[1, 3, "bold"]]);
    readAsWedge(m, 1, 3, "up");
    expect(marked(m).size).toBe(0);
  });
  it("the same bond as a hashed line: read as away", () => {
    const m = page("CC(O)C1CCCCC1", [[1, 3, "hashed"]]);
    readAsWedge(m, 1, 3, "down");
    expect(marked(m).size).toBe(0);
  });
});

describe("a line to a stereocentre", () => {
  // (1-(methylsulfinyl)ethan-1-ol: a sulfoxide's S is a stereocentre by its lone pair, so the line may be either end's - both marked)
  it("a bold bond from a carbon centre to a sulfoxide's S: open, the words for two stereocentres at both", () => {
    const m = page("CC(O)S(C)=O", [[1, 3, "bold"]]);
    expect(drawingRead(m).read.has(1)).toBe(false);
    expect(marked(m)).toEqual(new Map([[1, lineOpenSaid(BOLD_BETWEEN)], [3, lineOpenSaid(BOLD_BETWEEN)]]));
  });
});

describe("the figure's note and the page's mark at a centre a line leaves open: one sentence at each centre", () => {
  const cases: [string, string, [number, number, Look][], number[], string][] = [
    // (C2 and C3 of CC(O)C(N)CC are both stereocentres: the line between them states neither)
    ["a bold bond between two stereocentres", "CC(O)C(N)CC", [[1, 3, "bold"]], [1, 3], lineOpenSaid(BOLD_BETWEEN)],
    // (3,4-dimethylhexane: C3 and C4 each carry an H, a methyl, an ethyl and the other)
    ["a bold bond between two stereocentres of a hydrocarbon", "CCC(C)C(C)CC", [[2, 4, "bold"]], [2, 4], lineOpenSaid(BOLD_BETWEEN)],
    ["a hashed line between two stereocentres", "CC(O)C(N)CC", [[1, 3, "hashed"]], [1, 3], lineOpenSaid(HASHED_BETWEEN)],
    // (two lines of one kind at one quaternary centre state no one configuration)
    ["two bold bonds at one atom", "CCC(C)(O)C#N", [[2, 3, "bold"], [2, 4, "bold"]], [2], lineOpenSaid(BOLD_TWO)],
    ["two hashed lines at one atom", "CCC(C)(O)C#N", [[2, 3, "hashed"], [2, 4, "hashed"]], [2], lineOpenSaid(HASHED_TWO)],
    // (1-(4-methylcyclohexyl)ethan-1-ol: the ring's C1 is a stereocentre too, the line between the two states neither - the CH(OH)'s
    //  sentence)
    ["a bold bond to a 4-methylcyclohexyl", "CC(O)C1CCC(C)CC1", [[1, 3, "bold"]], [1], lineOpenSaid(BOLD_BETWEEN)],
    ["a hashed line to a 4-methylcyclohexyl", "CC(O)C1CCC(C)CC1", [[1, 3, "hashed"]], [1], lineOpenSaid(HASHED_BETWEEN)],
  ];
  for (const [what, smiles, looks, at, words] of cases) {
    it(`${what}: the line's sentence in both`, () => {
      const m = page(smiles, looks);
      const notes = structureOf(figureOf(m), figureLabels).atoms;
      for (const c of at) {
        expect(marked(m).get(c)).toBe(words);
        expect((notes[c].unsure ?? []).filter((u) => /read/.test(u))).toEqual([words]);
      }
    });
  }
});
