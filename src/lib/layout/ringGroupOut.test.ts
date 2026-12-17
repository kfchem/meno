import { describe, expect, it } from "vitest";
import { layout2D } from "./engine";
import { notAsGiven } from "./readBack";
import benchmark from "../../../scripts/layout/molecules.json";
import heldOut from "../../../scripts/layout/heldout.json";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";
import { roomOut, standsAsItMay, WITHIN } from "./testdata/roomOut";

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

/** The drawing `out` with the OH `o` on ring atom `a` turned round it to `to` degrees off the outward bisector of its ring bonds (+ toward `toward`), the rest as drawn. */
function turned(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>, a: number, o: number, toward: number, to: number) {
  const way = (v: number) => Math.atan2(out.y[v] - out.y[a], out.x[v] - out.x[a]);
  const ring = input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : [])).filter((v) => v !== o && input.atoms[v].el !== "H");
  const outward = Math.atan2(-ring.reduce((s, v) => s + Math.sin(way(v)), 0), -ring.reduce((s, v) => s + Math.cos(way(v)), 0));
  const side = Math.sign(Math.atan2(Math.sin(way(toward) - outward), Math.cos(way(toward) - outward)));
  const r = Math.hypot(out.x[o] - out.x[a], out.y[o] - out.y[a]);
  const t = outward + (side * to * Math.PI) / 180;
  const [x, y] = [[...out.x], [...out.y]];
  [x[o], y[o]] = [out.x[a] + r * Math.cos(t), out.y[a] + r * Math.sin(t)];
  return { ...out, x, y };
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

  // An OH stands outside 150 degrees only where every place within crowds it (`roomOut`) and no room is made there by moving the
  // group in the way (`roomWithin`): then clear where it is drawn, at least 30 degrees from each other bond of its atom, no two of
  // them more than 165 apart, all to one side or not. Ouabain's C10 had none until the 19-CH2OH beside it was moved: now within.
  it("ouabain: C10's OH within 150 degrees, clear where drawn, 90 degrees from C9's bond and 150 from C11's; turned 40 degrees off its bisector toward C11's bond, onto the CH2OH, it would not stand as it may", () => {
    const { input, out } = laid("Ouabain");
    const c = roomOut(input, out, 10)!;
    expect(c.o).toBe(37);
    expect(c.clear.length).toBeGreaterThan(0);
    expect(c.clearAsDrawn).toBe(true);
    expect(c.widest).toBeLessThanOrEqual(WITHIN + 1e-9);
    expect(c.oneSide).toBe(false);
    expect(Math.abs(c.nearest - 90)).toBeLessThanOrEqual(1e-6);
    expect(Math.abs(c.widest - 150)).toBeLessThanOrEqual(1e-6);
    expect(standsAsItMay(c)).toBe(true);
    // (turned instead 40 degrees off the bisector toward C11's bond, two bonds 160 apart: onto the CH2OH, and with room within)
    const onto = roomOut(input, turned(input, out, 10, 37, 11, 40), 10)!;
    expect(Math.abs(onto.widest - 160)).toBeLessThanOrEqual(1e-6);
    expect(onto.clearAsDrawn).toBe(false);
    expect(standsAsItMay(onto)).toBe(false);
  }, measured(7_000));

  it("ouabain: C25's OH, room within 150 degrees beside the same crowd, stands within (150); turned out to 160 it would not stand as it may", () => {
    const { input, out, apart } = laid("Ouabain");
    const c = roomOut(input, out, 25)!;
    expect(c.o).toBe(26);
    expect(c.clear.length).toBeGreaterThan(0);
    expect(c.clear.length).toBeLessThan(c.places);
    expect(c.widest).toBeLessThanOrEqual(WITHIN);
    expect(c.oneSide).toBe(false);
    expect(standsAsItMay(c)).toBe(true);
    // (turned to 40 degrees off its ring bonds' bisector, two of C25's bonds 160 apart; and on past the line straight on from one
    // of them to 25 degrees from the other, no two more than 145 apart but all three to one side: with room within, neither)
    const [p, q] = input.bonds.flatMap((b) => (b.a === 25 ? [b.b] : b.b === 25 ? [b.a] : [])).filter((v) => v !== 26 && input.atoms[v].el !== "H");
    const opened = roomOut(input, turned(input, out, 25, 26, p, 40), 25)!;
    expect(Math.abs(opened.widest - 160)).toBeLessThanOrEqual(1e-9);
    expect(opened.clear.length).toBeGreaterThan(0);
    expect(standsAsItMay(opened)).toBe(false);
    const aside = roomOut(input, turned(input, out, 25, 26, p, 180 - apart(25, p, q) / 2 - 25), 25)!;
    expect(Math.abs(aside.widest - 145)).toBeLessThanOrEqual(1e-9);
    expect(aside.oneSide).toBe(true);
    expect(standsAsItMay(aside)).toBe(false);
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
