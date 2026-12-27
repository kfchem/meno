// The style of a structure superposed with others (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import { Color } from "three";
import { atomColour, STYLE_3D } from "../../../../lib/chem/style3d";
import { entry, onHelix } from "../../../../lib/chem/superpose.fixtures";
import { chainRuns } from "../../../../lib/chem/biopolymer";
import { memberStyle, paled, paledPoints, shapedBy } from "./memberLook";
import { ribbonPoints } from "./ribbon";

const style = STYLE_3D;
const carbon = [{ el: "C", x: 0, y: 0, z: 0 }];
const one = { atoms: carbon, superposed: { id: 1, n: 2, colour: "#d98a4b" } };

describe("a structure's own colour", () => {
  it("is its carbons' and its ribbon's in either look; every other element keeps its own, and nothing else differs", () => {
    const own = memberStyle(style, one);
    for (const look of ["primary", "secondary"] as const) {
      expect(atomColour("C", own[look])).toBe("#d98a4b");
      for (const el of ["H", "N", "O", "S", "Fe"]) expect(atomColour(el, own[look])).toBe(atomColour(el, style[look]));
      expect({ ...own[look], colours: style[look].colours }).toEqual(style[look]);
    }
    expect(own.ribbonColours).toBe("#d98a4b");
    expect({ ...own, primary: style.primary, secondary: style.secondary, ribbonColours: style.ribbonColours }).toEqual(style);
  });

  it("without a carbon, is its heaviest element's, whichever atom that is; every other element keeps its own", () => {
    const of = (...els: string[]) => memberStyle(style, { ...one, atoms: els.map((el, i) => ({ el, x: i, y: 0, z: 0 })) });
    for (const [els, told, kept] of [
      [["Cl", "Pt", "Cl", "N", "H"], "Pt", ["Cl", "N", "H", "C"]],
      [["O", "P", "O", "H"], "P", ["O", "H", "C"]],
      [["H", "O", "H"], "O", ["H", "C"]],
      [["H", "H"], "H", ["C"]],
      // (a carbon anywhere: its carbons, as ever)
      [["Pt", "Cl", "C"], "C", ["Pt", "Cl"]],
    ] as const) {
      const { primary } = of(...els);
      expect(atomColour(told, primary), els.join(" ")).toBe("#d98a4b");
      for (const el of kept) expect(atomColour(el, primary), `${el} of ${els.join(" ")}`).toBe(atomColour(el, style.primary));
    }
  });

  it("is not taken by one told apart by paleness, nor by a molecule by itself: the page's style, the same object", () => {
    expect(memberStyle(style, { ...one, superposed: { ...one.superposed, pale: true } })).toBe(style);
    expect(memberStyle(style, { atoms: carbon })).toBe(style);
  });

  it("is made once for a style and a colour, so that nothing is drawn anew for being asked again", () => {
    expect(memberStyle(style, { ...one, superposed: { ...one.superposed, n: 3 } })).toBe(memberStyle(style, one));
    expect(memberStyle(style, { ...one, superposed: { ...one.superposed, colour: "#5aa469" } })).not.toBe(memberStyle(style, one));
    expect(memberStyle({ ...style }, one)).not.toBe(memberStyle(style, one));
  });

  it("is its ribbon's from end to end, whatever its chains and its structure", () => {
    const chains = entry([["A", "MKTAYIAK", Array.from({ length: 8 }, (_, k) => onHelix(k))], ["B", "GSHMLEDP", Array.from({ length: 8 }, (_, k) => onHelix(k + 20))]]);
    const places = chains.atoms.flatMap((a) => [a.x, a.y, a.z]);
    const runs = chainRuns(chains.biopolymer!, chains.atoms);
    expect(runs).toHaveLength(2);
    const seen = (by: Parameters<typeof ribbonPoints>[3]) => new Set(runs.flatMap((run) => ribbonPoints(places, run, chains.biopolymer!, by, 1, 1).map((p) => `#${p.colour.getHexString()}`)));
    expect(seen(memberStyle(style, one).ribbonColours)).toEqual(new Set(["#d98a4b"]));
    expect(seen("chain").size).toBeGreaterThan(1);
  });

  it("shares the page's style's shapes, so that they are worked out once", () => {
    expect(shapedBy(memberStyle(style, one))).toBe(style);
    expect(shapedBy(style)).toBe(style);
  });
});

describe("a colour drawn paler", () => {
  it("is so much of it over white: all of it, none of it, and half", () => {
    expect(paled("#d98a4b", 1)).toBe("#d98a4b");
    expect(paled("#000000", 0)).toBe("#ffffff");
    expect(paled("#000000", 0.5)).toBe("#808080");
    expect(paled("#ff0000", 0.36)).toBe("#ffa3a3");
  });

  it("is the same for a ribbon's points, whose colours are light: a red and a black point side by side", () => {
    const of = ["#ff0000", "#000000"].map((c) => new Color(c));
    const points = Float32Array.from(of.flatMap((c) => c.toArray()));
    paledPoints(points, 0.36);
    expect([0, 3].map((i) => `#${new Color().fromArray(points, i).getHexString()}`)).toEqual([paled("#ff0000", 0.36), paled("#000000", 0.36)]);
  });
});
