import { describe, expect, it } from "vitest";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import type { Model } from "../store/types";
import { alikeIn } from "./alikeGroups";
import { sameStereo, stereoOf } from "./engineLayout";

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
    expect(compared(was, now, new Map(), { was: alikeIn(plain, was), now: alikeIn(wedged, now) })).toEqual([]);
    expect(sameStereo(plain, wedged)).toBe(true);
  });

  it("still finds one gained at a CH whose groups differ", () => {
    expect(sameStereo(butanol, butanolWedged)).toBe(false);
    expect(sameStereo(butanolWedged, butanol)).toBe(false);
  });
});
