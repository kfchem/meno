import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { notAsGiven } from "./readBack";
import benchmark from "../../../scripts/layout/molecules.json";
import heldOut from "../../../scripts/layout/heldout.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

/**
 * A ring atom with one group out, in a ring system with no ring of nine or more (docs/LAYOUT-2D.md, *Not opened past 150
 * degrees*): its group's bond near its ring bonds' outward bisector (IUPAC 2008 GR-4.2.1, GR-4.2.2), so that no two of its
 * bonds stand more than 150 degrees apart. The known answers are those of the construction: on a regular six-membered ring the
 * group on the bisector stands 120 degrees from each ring bond, on a five-membered one 126; a group turned off it by t opens the
 * wider pair by t. And a sugar hung by its O on such a ring: its anomeric carbon's bond to the O on that carbon's bisector, no H
 * drawn there and the angle at the O near 120 degrees (IUPAC 2006 ST-1.2.1). Atoms by their index in the SMILES.
 */

const smilesOf = (name: string) => [...benchmark.molecules, ...heldOut.molecules].find((m) => m.name === name)!.smiles!;
const deg = (r: number) => (r * 180) / Math.PI;

function laid(name: string) {
  const input = fromSmiles(smilesOf(name));
  const out = layout2D(input);
  const heavy = (a: number) =>
    input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((v) => input.atoms[v].el !== "H");
  const way = (a: number, b: number) => Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]);
  const apart = (a: number, b: number, c: number) => Math.abs(deg(Math.atan2(Math.sin(way(a, b) - way(a, c)), Math.cos(way(a, b) - way(a, c)))));
  // (the widest angle between two of an atom's bonds to heavy atoms, the shorter way round)
  const widest = (a: number) => {
    const n = heavy(a);
    return Math.max(...n.flatMap((b, i) => n.slice(i + 1).map((c) => apart(a, b, c))));
  };
  const hydrogenOn = (a: number) => out.hydrogens.some((h) => h.on === a);
  return { input, out, widest, apart, hydrogenOn };
}

describe("a ring atom with one group out, not opened past 150 degrees", () => {
  it.each([
    // (the sugar's anomeric carbon C5, its glycosidic O7 on the aglycone's C8)
    ["Doxorubicin", 5, 7, 8],
    ["Ouabain", 5, 7, 8],
  ])("%s: the anomeric carbon's O on its bisector, 114 to 126 degrees, no H drawn there; 115 to 125 at the O", (name, c, o, ag) => {
    const { widest, apart, hydrogenOn } = laid(name);
    expect(widest(c)).toBeGreaterThanOrEqual(114);
    expect(widest(c)).toBeLessThanOrEqual(126);
    expect(hydrogenOn(c)).toBe(false);
    expect(Math.abs(apart(o, c, ag) - 120)).toBeLessThanOrEqual(5);
  }, measured(7_000)); // (ouabain)

  it("ouabain: C10's OH at most 150 degrees from a ring bond, the CH2OH on C11 beside it", () => {
    const { widest } = laid("Ouabain");
    expect(widest(10)).toBeGreaterThanOrEqual(120);
    expect(widest(10)).toBeLessThanOrEqual(150);
  }, measured(7_000));

  it("okadaic acid: the chain leaves C29 of its five-membered ring 126 to 141 degrees from either ring bond", () => {
    const { widest } = laid("Okadaic acid");
    expect(widest(29)).toBeGreaterThanOrEqual(126);
    expect(widest(29)).toBeLessThanOrEqual(141);
  }, measured(2_000));

  it.each(["Doxorubicin", "Ouabain", "Okadaic acid"])("%s reads back as the molecule given, its wedges where they now go", (name) => {
    const { input, out } = laid(name);
    expect(notAsGiven(input, out)).toEqual([]);
  }, measured(7_000)); // (ouabain)
});
