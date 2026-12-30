import { describe, expect, it } from "vitest";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import type { Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { stereoOf } from "./stereoOf";
import { sameStereo } from "./sameStereo";
import { drawnFromSmiles } from "../utils/smilesDrawn";

const atom = (id: number, x: number, y: number, el = "C") => ({ id, x, y, r: 0.9, el });

// propan-2-ol drawn plain, and drawn again with a wedge at its CH: two methyls alike on it, so no centre either way
const plain: Model = {
  atoms: [atom(1, 0, 0), atom(2, 0.866, 0.5), atom(3, 1.732, 0), atom(4, 0.866, 1.5, "O")],
  bonds: [
    { id: 5, a: 1, b: 2, order: 1 },
    { id: 6, a: 2, b: 3, order: 1 },
    { id: 7, a: 2, b: 4, order: 1 },
  ],
};
const wedged: Model = { ...plain, bonds: plain.bonds.map((b) => (b.id === 7 ? { ...b, stereo: "up" as const, narrow: 2 } : b)) };

// butan-2-ol, the same drawn so: its CH a centre, the wedge a configuration
const butanol: Model = { atoms: [...plain.atoms, atom(8, -0.866, 0.5)], bonds: [...plain.bonds, { id: 9, a: 1, b: 8, order: 1 }] };
const butanolWedged: Model = { ...butanol, bonds: butanol.bonds.map((b) => (b.id === 7 ? { ...b, stereo: "up" as const, narrow: 2 } : b)) };

describe("two readings compared as the one comparison is meant, with where groups are alike", () => {
  it("finds no centre gained at a CH of two methyls: a wedge there states nothing", () => {
    const [was, now] = [stereoOf(plain), stereoOf(wedged)];
    // (without where groups are alike, the wedge reads as a centre closed)
    expect(compared(was, now)).toEqual([{ kind: "centre", at: 2, how: "closed" }]);
    expect(compared(was, now, new Map(), { was: alikeIn(plain), now: alikeIn(wedged) })).toEqual([]);
    expect(sameStereo(plain, wedged)).toBe(true);
  });

  it("still finds one gained at a CH whose groups differ", () => {
    expect(sameStereo(butanol, butanolWedged)).toBe(false);
    expect(sameStereo(butanolWedged, butanol)).toBe(false);
  });

  it("asked whether a configuration changed, finds nothing where a wedge at a CH of two methyls, or at a ring carbon with two, is lost or turned", () => {
    // (the wedge there said nothing - the two methyls swap and all else stays - so a layout without it changes no configuration)
    const changed = (was: Model, now: Model) => compared(stereoOf(was), stereoOf(now), new Map(), { was: alikeIn(was), now: alikeIn(now) }, "configuration changed");
    const turned: Model = { ...wedged, bonds: wedged.bonds.map((b) => (b.id === 7 ? { ...b, stereo: "down" as const } : b)) };
    expect(changed(wedged, plain)).toEqual([]);
    expect(changed(wedged, turned)).toEqual([]);
    // (1,1-dimethylcyclohexane drawn, then with a wedge on one methyl at its C1: no configuration either way)
    const ring = drawnFromSmiles("CC1(C)CCCCC1");
    const c1 = ring.atoms[1].id;
    const methyl = ring.bonds.find((b) => (b.a === c1 && b.b === ring.atoms[0].id) || (b.b === c1 && b.a === ring.atoms[0].id))!;
    const ringWedged: Model = { ...ring, bonds: ring.bonds.map((b) => (b.id === methyl.id ? { ...b, stereo: "up" as const, narrow: c1 } : b)) };
    expect(changed(ringWedged, ring)).toEqual([]);
    expect(changed(ring, ringWedged)).toEqual([]);
    // (butan-2-ol's centre losing its wedge is a change)
    expect(changed(butanolWedged, butanol)).toEqual([{ kind: "centre", at: 2, how: "opened" }]);
  });

  it("asked whether every group is on the face it was drawn on, still finds a wedge at a CH of two methyls lost or turned", () => {
    // (the drawing's question: a chair drawn from it must put the methyl drawn on a wedge up, though the wedge states nothing)
    const turned: Model = { ...wedged, bonds: wedged.bonds.map((b) => (b.id === 7 ? { ...b, stereo: "down" as const } : b)) };
    expect(sameStereo(wedged, plain)).toBe(false);
    expect(sameStereo(wedged, turned)).toBe(false);
    expect(sameStereo(wedged, wedged)).toBe(true);
  });

  it("reads a 1,4-dimethylcyclohexane's ring carbons as told apart by each other: one turned is the other isomer", () => {
    // (both given: the ring's mirror through C1 and C4 would turn C4 over, so it maps nothing - each carbon a unit, as identity says)
    const trans = drawnFromSmiles("C[C@H]1CC[C@H](C)CC1");
    const alike = alikeIn(trans);
    expect([alike(trans.atoms[1].id), alike(trans.atoms[4].id)]).toEqual([false, false]);
    // (its C1 alone wedged: the mirror keeps all, the wedge says nothing)
    const one = drawnFromSmiles("C[C@H]1CCC(C)CC1");
    expect(alikeIn(one)(one.atoms[1].id)).toBe(true);
  });
});
