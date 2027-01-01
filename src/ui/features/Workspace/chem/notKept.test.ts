/**
 * What a 3D structure does not keep of a configuration asked for or drawn, read back from its frames (chem/pageMirror `notKept`,
 * chem/make3d `notKeptRows`): said where it is, never passed by - Troeger's base drawn with both N wedged, whose given sense the
 * plugin may not keep: the read-back names it (foundation part 13, item 225).
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID, arrangementAs } from "../utils/arrangement";
import { identityInputOf } from "./identityOf";
import { notKeptRows } from "./make3d";
import { hasConfiguration, notKept } from "./pageMirror";
import { drawnFromSmiles } from "./testdata/identityCases";

const NONE = { centres: [], doubles: [] };
/** Troeger's base's two N, by their place in its drawing below. */
const BOTH_N = [8, 17].map((i) => ({ of: "atom", atoms: [i] }));

/** Troeger's base drawn, each N's bond to its own ring's CH2 (atoms 8-7 and 17-16, by place) a wedge narrow at the N. */
function troeger(): Model {
  const m = drawnFromSmiles("Cc1ccc2c(c1)CN3c4ccc(C)cc4CN2C3");
  const id = (i: number) => m.atoms[i].id;
  const wedged = new Map([
    [id(8), id(7)],
    [id(17), id(16)],
  ]);
  return {
    ...m,
    bonds: m.bonds.map((b) => {
      const n = wedged.get(b.a) === b.b ? b.a : wedged.get(b.b) === b.a ? b.b : null;
      return n == null ? b : { ...b, a: n, b: wedged.get(n)!, stereo: "up" as const };
    }),
  };
}

/** A frame of `m`: its drawing's places, each wedge's far end lifted towards the eye (`up`) - or the whole turned over (`down`). */
function frame(m: Model, side: 1 | -1): number[] {
  const lifted = new Set(m.bonds.flatMap((b) => (b.stereo === "up" ? [b.b] : [])));
  return m.atoms.flatMap((a) => [a.x, a.y, side * (lifted.has(a.id) ? 0.8 : 0)]);
}

describe("a configuration asked for or drawn, read back from 3D", () => {
  const m = troeger();

  it("reads both of Troeger's base's N as drawn centres", () => {
    const { input } = identityInputOf(m);
    expect(input.atoms.flatMap((a, i) => (a.tetra ? [`${a.el}${i + 1}`] : []))).toEqual(["N9", "N18"]);
  });

  it("names each N whose sense the 3D does not keep; none where both are kept", () => {
    expect(notKept({ frames: [frame(m, 1)] }, m, NONE)).toEqual([]);
    expect(hasConfiguration({ frames: [frame(m, 1)] }, m, NONE)).toBe(true);
    expect(notKept({ frames: [frame(m, -1)] }, m, NONE)).toEqual(BOTH_N);
    // (one frame of several that turns them: said all the same)
    expect(notKept({ frames: [frame(m, 1), frame(m, -1)] }, m, NONE)).toEqual(BOTH_N);
  });

  it("says it on the structure made, in its Stereo row", () => {
    expect(notKeptRows({ frames: [frame(m, -1)] }, m, NONE)).toEqual([{ label: "Stereo", text: "configuration at atoms 9 and 18 (atom order) not kept in 3D" }]);
    expect(notKeptRows({ frames: [frame(m, 1)] }, m, NONE)).toEqual([]);
    // (its map numbers shown on the drawing: the same, the kind of number it is said)
    const mapped: Model = { ...m, atoms: m.atoms.map((a, i) => ({ ...a, map: 40 - i, numberShown: "map" as const, numberText: { base: String(40 - i) } })) };
    expect(notKeptRows({ frames: [frame(m, -1)] }, mapped, NONE)[0].text).toBe("configuration at atoms 9 and 18 (atom order) not kept in 3D");
  });
});

/** A metal of four donors drawn as an X, `round` their elements in order round it from the top right: its donors at atoms 2 to 5. */
function square(round: readonly string[], unsure = false): Model {
  const ways = [45, 135, 225, 315].map((d) => (d * Math.PI) / 180);
  const atoms: Model["atoms"] = [{ id: 1, x: 0, y: 0, r: 5, el: "Pt" }, ...round.map((el, i) => ({ id: i + 2, x: 50 * Math.cos(ways[i]), y: 50 * Math.sin(ways[i]), r: 5, el }))];
  const bonds: Model["bonds"] = round.map((el, i) => ({ id: i + 10, a: el === "NH3" ? i + 2 : 1, b: el === "NH3" ? 1 : i + 2, order: 1, ...(el === "NH3" ? { coordination: true as const } : {}) }));
  return { atoms: unsure ? atoms.map((a) => (a.id === 1 ? { ...a, unsure: { said: [ARRANGEMENT_SAID], as: arrangementAs(a, atoms, bonds) } } : a)) : atoms, bonds };
}

describe("which donors of a metal are across from each other, read back from 3D", () => {
  const flat = (m: Model) => m.atoms.flatMap((a) => [a.x, a.y, 0]);
  const cis = square(["NH3", "NH3", "Cl", "Cl"]);
  // (the same atoms with the second NH3 and the first Cl in each other's places: trans)
  const swapped = flat({ ...cis, atoms: cis.atoms.map((a, i, all) => (i === 2 ? { ...a, x: all[3].x, y: all[3].y } : i === 3 ? { ...a, x: all[2].x, y: all[2].y } : a)) });

  it("says a metal whose donors do not stand as they are drawn; nothing where they do", () => {
    expect(notKeptRows({ frames: [flat(cis)] }, cis, NONE)).toEqual([]);
    expect(notKeptRows({ frames: [swapped] }, cis, NONE)).toEqual([{ label: "Stereo", text: "arrangement round atom 1 (atom order) not kept in 3D" }]);
    // (one frame of several, and donors in no flat square at all: said all the same)
    expect(notKeptRows({ frames: [flat(cis), swapped] }, cis, NONE)).toHaveLength(1);
    const tetrahedral = [0, 0, 0, 1, 1, 1, 1, -1, -1, -1, 1, -1, -1, -1, 1];
    expect(notKeptRows({ frames: [tetrahedral] }, cis, NONE)).toHaveLength(1);
  });

  it("says of one nobody gave the arrangement of that it was not given, whatever was made", () => {
    const open = square(["NH3", "NH3", "Cl", "Cl"], true);
    for (const frame of [flat(open), swapped]) expect(notKeptRows({ frames: [frame] }, open, NONE)).toEqual([{ label: "Stereo", text: "arrangement round atom 1 (atom order) not given: this is one it can have" }]);
  });
});
