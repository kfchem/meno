// The style of a structure superposed with others (docs/WORKSPACE.md, *Superposition*).
import { describe, expect, it } from "vitest";
import { atomColour, STYLE_3D } from "../../../../lib/chem/style3d";
import { entry, onHelix } from "../../../../lib/chem/superpose.fixtures";
import { chainRuns } from "../../../../lib/chem/biopolymer";
import { memberStyle } from "./memberLook";
import { ribbonPoints } from "./ribbon";

const style = STYLE_3D;
const one = { superposed: { id: 1, n: 2, colour: "#d98a4b" } };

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

  it("is not taken by one told apart by paleness, nor by a molecule by itself: the page's style, the same object", () => {
    expect(memberStyle(style, { superposed: { ...one.superposed, pale: true } })).toBe(style);
    expect(memberStyle(style, {})).toBe(style);
  });

  it("is made once for a style and a colour, so that nothing is drawn anew for being asked again", () => {
    expect(memberStyle(style, { superposed: { ...one.superposed, n: 3 } })).toBe(memberStyle(style, one));
    expect(memberStyle(style, { superposed: { ...one.superposed, colour: "#5aa469" } })).not.toBe(memberStyle(style, one));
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
});
