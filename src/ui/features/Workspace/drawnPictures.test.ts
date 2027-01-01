// What a drawing's picture holds, kind by kind (fileActions `drawingLayout`, `drawingSvg`): how many of each mark, its words, its size
// where that is the drawing's own, and what of Settings it is drawn by - so that where its code lives changes nothing of it.
import { afterEach, describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../lib/chem/acs";
import { SolidsNotDrawn } from "../../../lib/chem/layout2d";
import { acceptColours } from "../../../lib/chem/palette";
import { ACS_1996, MENO, RSC } from "../../../lib/chem/style";
import { DEFAULT_APP_SETTINGS, useAppSettings } from "../../../lib/settings/appSettings";
import { drawingLayout, drawingSvg, exportPxPerWorld } from "./fileActions";
import type { Drawn, Model } from "./store/types";
import { drawnFromSmiles } from "./utils/smilesDrawn";

const L = NOMINAL_BOND_LENGTH;
const look = { aromaticEnabled: false, aromaticRings: {} };
const drawn = (part: object) => part as unknown as Drawn;

/** `m` moved `x` along the page, its ids from `from`. */
const beside = (m: Model, x: number, from: number): Model => ({
  atoms: m.atoms.map((a) => ({ ...a, id: a.id + from, x: a.x + x })),
  bonds: m.bonds.map((b) => ({ ...b, id: b.id + from, a: b.a + from, b: b.b + from })),
});
/** Several drawings as one. */
const together = (...ms: Model[]): Model => ({ atoms: ms.flatMap((m) => m.atoms), bonds: ms.flatMap((m) => m.bonds) });

const DRAWINGS: Record<string, () => Drawn> = {
  butanol: () => drawnFromSmiles("CCCCO"),
  alanine: () => drawnFromSmiles("C[C@H](N)C(=O)O"),
  scheme: () =>
    drawn({
      ...together(drawnFromSmiles("CC(=O)O"), beside(drawnFromSmiles("CC(=O)OC"), 12 * L, 100)),
      arrows: [{ id: 300, x: 6 * L, y: 0, angle: 0, length: 3 * L }],
      pluses: [{ id: 301, x: 3 * L, y: 0 }],
      captions: [{ id: 302, x: 6 * L, y: L, text: "MeOH, H2SO4", arrow: 300 }],
    }),
  salt: () => drawnFromSmiles("[Na+].CC(=O)[O-]"),
  rings: () => drawnFromSmiles("C1CC2CCC3C(C2C1)CCC1CCCCC13"),
  peptide: () => drawnFromSmiles("C[C@H](N)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)O"),
};

/** What an SVG holds: how many of each of its marks, and its words, in order. */
const holds = (svg: string) => {
  const of = (tag: string) => (svg.match(new RegExp(`<${tag} `, "g")) ?? []).length;
  return { line: of("line"), path: of("path"), text: [...svg.matchAll(/<text [^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]*>/g, "")).join(" ") };
};

describe("a picture of a drawing", () => {
  it("holds every mark of it, of each kind of drawing", () => {
    expect(Object.fromEntries(Object.entries(DRAWINGS).map(([name, of]) => [name, holds(drawingSvg(of(), look, ACS_1996))]))).toEqual({
      butanol: { line: 4, path: 6, text: "O H" },
      alanine: { line: 5, path: 11, text: "N H 2 O O H" },
      scheme: { line: 9, path: 18, text: "O O H O O MeOH, H 2 SO 4" },
      salt: { line: 7, path: 88, text: "Na O O" },
      rings: { line: 20, path: 40, text: "" },
      peptide: { line: 40, path: 104, text: "H 2 N O N H O N H O N H O N H O N H O N H O N H O O H" },
    });
  });

  it("is as large as its style draws it, and has a molecule in 3D only as one is drawn", () => {
    expect([ACS_1996, RSC].map((s) => exportPxPerWorld(s) * L * 72)).toEqual([14.4 * 96, 12.2 * 96].map((n) => expect.closeTo(n, 9)));
    const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.76, y: 0.59, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], at: { x: 9, y: 0 } };
    const both = drawn({ ...DRAWINGS.butanol(), molecules3d: [water] });
    expect(drawingLayout(both, look, ACS_1996).reach).toHaveLength(1);
    expect(() => drawingSvg(both, look, ACS_1996)).toThrow(SolidsNotDrawn);
  });
});

describe("what a picture takes of Settings", () => {
  afterEach(() => useAppSettings.setState(DEFAULT_APP_SETTINGS));

  it("is the colour of a marker given none of its own: the set in use's, as it is when the picture is made", () => {
    const marked = drawn({ atoms: [], bonds: [], inks: [{ id: 1, pen: "marker", width: 4, strokes: [{ points: [0, 5, 0.5, 1, 6, 0.5] }] }] });
    const colour = () => drawingLayout(marked, look, MENO).layout.inks?.map((k) => k.color);
    const before = colour();
    useAppSettings.setState({ colours: acceptColours({ sets: [{ id: "own", name: "Own", colours: ["#123456"] }], use: "own" }) });
    expect([before, colour()]).toEqual([["#317689"], ["#123456"]]);
  });
});
