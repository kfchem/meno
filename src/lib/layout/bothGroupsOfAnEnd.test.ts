import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { faultsWritten, layout2D } from "./engine";
import { misreadCentres, turnedDoubleBonds } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";

// A double bond given cis or trans is drawn so where both groups of each end say so: the given one on its side of the bond, and the other
// not on that side with it. Two on one side say neither (perception/stereo/from2d), and the drawing is not of the molecule given.

/** (E)-3-methylpent-2-ene: C1-C2=C3(-C4)-C5-C6 along the page, C2 at 0,0 and C3 at 1,0, C1 above on the left; C4 (the methyl) and C5 (the ethyl's CH2) by how far each is turned from straight on, in degrees, up as positive. */
const drawn = (smiles: string, methyl: number, ethyl: number) => {
  const input = fromSmiles(smiles);
  const at = (deg: number, r = 1) => ({ x: 1 + r * Math.cos((deg * Math.PI) / 180), y: r * Math.sin((deg * Math.PI) / 180) });
  const places = [{ x: -0.5, y: Math.sqrt(3) / 2 }, { x: 0, y: 0 }, { x: 1, y: 0 }, at(methyl), at(ethyl), at(ethyl, 2)];
  return turnedDoubleBonds(input, { x: places.map((p) => p.x), y: places.map((p) => p.y) });
};
// (C1 and the ethyl on opposite sides: E, the ethyl first by the CIP rules)
const E = "C/C=C(C)/CC";
const Z = "C/C=C(C)\\CC";

describe("the double bonds a drawing does not show as given", () => {
  it("none where the two groups of an end are on either side of the bond, as given", () => {
    expect(drawn(E, 60, -60)).toEqual([]);
    expect(drawn(Z, -60, 60)).toEqual([]);
  });
  it("one drawn the other way round", () => {
    expect(drawn(E, -60, 60)).toEqual(["C1=C2: drawn cis, given trans"]);
    expect(drawn(Z, 60, -60)).toEqual(["C1=C2: drawn trans, given cis"]);
  });
  it("one with both groups of an end on one side, whichever of them the configuration is given by", () => {
    for (const [methyl, ethyl] of [[-40, -100], [-100, -40]]) expect(drawn(E, methyl, ethyl), `${methyl} ${ethyl}`).toEqual(["C1=C2: drawn with both groups of C2 on one side of it, given trans"]);
    for (const [methyl, ethyl] of [[40, 100], [100, 40]]) expect(drawn(Z, methyl, ethyl), `${methyl} ${ethyl}`).toEqual(["C1=C2: drawn with both groups of C2 on one side of it, given cis"]);
  });
  it("not one the reader reads as given by the one group clearly off the bond's line, the other about on it", () => {
    expect(drawn(E, -8, -60)).toEqual([]);
    // (the ethyl about on the line and the methyl clearly below it: read, the ethyl is above, as the Z isomer has it)
    expect(drawn(E, -60, -8)).toEqual(["C1=C2: drawn with both groups of C2 on one side of it, given trans"]);
  });
});

describe("hederacine A and its methyl ester, their C(CH3)CO2 end on a cage", () => {
  // (the cage's CH2, and the bridgehead with the OH, at the other end of the double bond)
  const ACID = "[C@H]12C/C(=C(\\C)C(=O)O)[C@](O)(C[C@]3(C)[C@H](N)CC[C@@]31C)N2C";
  const ESTER = ACID.replace("C(=O)O)", "C(=O)OC)");
  it.each([["the acid", ACID], ["the methyl ester", ESTER]])("%s is drawn with the double bond and every centre as given", (_, smiles) => {
    const input = fromSmiles(smiles);
    const out = layout2D(input);
    expect(input.bonds.filter((b) => b.stereo).length).toBe(1);
    expect(turnedDoubleBonds(input, out)).toEqual([]);
    expect(misreadCentres(input, out)).toEqual([]);
    expect(faultsWritten(input, out).unread).toBe(0);
    // (and the same with its CO2 turned over to the side the methyl is on, which the configuration is given by, is a drawing worse shown)
    const [end, c, methyl, acid] = [2, 3, 4, 5];
    expect(input.bonds.find((b) => b.stereo)!.stereo!.refs).toContain(methyl);
    const [dx, dy] = [out.x[c] - out.x[end], out.y[c] - out.y[end]];
    const up = Math.sign(dx * (out.y[methyl] - out.y[c]) - dy * (out.x[methyl] - out.x[c]));
    const way = Math.atan2(dy, dx) + (up * 110 * Math.PI) / 180;
    const over = { ...out, x: [...out.x], y: [...out.y] };
    [over.x[acid], over.y[acid]] = [out.x[c] + Math.hypot(dx, dy) * Math.cos(way), out.y[c] + Math.hypot(dx, dy) * Math.sin(way)];
    expect(faultsWritten(input, over).unread).toBe(1);
  }, measured(8000));
});
