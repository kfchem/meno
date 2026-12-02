// Held beside layout2d.test.ts: the side an atom's label runs to, set by the chemist (`Atom.labelSide`) - left (HO, MeO) or right
// (OH, OMe), or its H on a line above or below its symbol - over the side its bonds would give it; unset, as the bonds give it.
import { describe, expect, it } from "vitest";
import { buildTextLabels, type Atom, type Bond } from "./layout2d";
import { acsWorldOptions } from "./acs";
import { hydrogenSpot, namesLaid } from "../layout/names";

const L = 1.5;
const opts = () => acsWorldOptions([], [], { units: "world" });
const label = (atoms: Atom[], bonds: Bond[], i = 0) => {
  const t = buildTextLabels(atoms, opts(), bonds).find((l) => l.atom === i && !l.beside)!;
  return { text: t.text, atom: t.runs?.[t.anchorRun ?? 0]?.text, stack: t.stack };
};

/** Methanol's O, its one bond to the C going right (`way` 1) or left (-1), its label's side set or not. */
const methanol = (way: 1 | -1, labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el: "O", ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: way * L, y: 0, el: "C" },
    ],
    [{ a1: 0, a2: 1, order: 1 }],
  );

/** A label at the end of a chain, its bond coming in from the right (a left end) - as at a ring's left - its side set or not. */
const leftEnd = (el: string, labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el, ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: L, y: 0, el: "C" },
      { id: 3, x: 2 * L, y: L / 2, el: "C" },
    ],
    [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
    ],
  );

/** An NH in a zigzag chain, its bonds on both sides falling to it, its side set or not. */
const chainNH = (labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el: "N", ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: -L * 0.866, y: L / 2, el: "C" },
      { id: 3, x: L * 0.866, y: L / 2, el: "C" },
    ],
    [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
  );

describe("an element's label set to a side", () => {
  it("methanol's O, its bond going right: HO by its bonds; OH set right; the O on the atom either way", () => {
    expect(methanol(1)).toMatchObject({ text: "HO", atom: "O" });
    expect(methanol(1, "right")).toMatchObject({ text: "OH", atom: "O" });
    expect(methanol(1, "left")).toMatchObject({ text: "HO", atom: "O" });
  });

  it("methanol's O, its bond going left: OH by its bonds; HO set left", () => {
    expect(methanol(-1)).toMatchObject({ text: "OH", atom: "O" });
    expect(methanol(-1, "left")).toMatchObject({ text: "HO", atom: "O" });
    expect(methanol(-1, "right")).toMatchObject({ text: "OH", atom: "O" });
  });

  it("an NH between two bonds: on a line of its own by its bonds; above or below as set; on the row as set left or right", () => {
    const auto = chainNH();
    expect(auto.stack).toBeDefined();
    expect(chainNH("above")).toMatchObject({ text: "NH", atom: "N", stack: "above" });
    expect(chainNH("below")).toMatchObject({ text: "NH", atom: "N", stack: "below" });
    expect(chainNH("right")).toMatchObject({ text: "NH", atom: "N", stack: undefined });
    expect(chainNH("left")).toMatchObject({ text: "HN", atom: "N", stack: undefined });
  });

  it("a side set over the way a Haworth ring's label is put to read: the chemist's", () => {
    const upright = (labelSide?: Atom["labelSide"]) =>
      label(
        [
          { id: 1, x: 0, y: 0, el: "O", reads: "left", ...(labelSide ? { labelSide } : {}) },
          { id: 2, x: 0, y: -L, el: "C" },
        ],
        [{ a1: 0, a2: 1, order: 1 }],
      );
    expect(upright().text).toBe("HO");
    expect(upright("right").text).toBe("OH");
  });

  it("a label with nothing to place - Cl - is drawn as it is whatever the side", () => {
    const cl = label(
      [
        { id: 1, x: 0, y: 0, el: "Cl", labelSide: "left" },
        { id: 2, x: L, y: 0, el: "C" },
      ],
      [{ a1: 0, a2: 1, order: 1 }],
    );
    expect(cl.text).toBe("Cl");
  });
});

describe("a group's label set to a side", () => {
  it("an OMe at a left end: MeO by its bond; OMe set right; the O on the atom either way", () => {
    expect(leftEnd("OMe")).toMatchObject({ text: "MeO", atom: "O" });
    expect(leftEnd("OMe", "right")).toMatchObject({ text: "OMe", atom: "O" });
    expect(leftEnd("OMe", "left")).toMatchObject({ text: "MeO", atom: "O" });
  });

  it("a PPh3 and a CO2Et at a left end set right: as typed; at a right end set left: turned as at a left end", () => {
    expect(leftEnd("PPh3")).toMatchObject({ text: "Ph3P", atom: "P" });
    expect(leftEnd("PPh3", "right")).toMatchObject({ text: "PPh3", atom: "P" });
    expect(leftEnd("CO2Et", "right").text).toBe("CO2Et");
    const rightEnd = (el: string, labelSide?: Atom["labelSide"]) =>
      label(
        [
          { id: 1, x: 0, y: 0, el, ...(labelSide ? { labelSide } : {}) },
          { id: 2, x: -L, y: 0, el: "C" },
          { id: 3, x: -2 * L, y: L / 2, el: "C" },
        ],
        [
          { a1: 0, a2: 1, order: 1 },
          { a1: 1, a2: 2, order: 1 },
        ],
      );
    expect(rightEnd("PPh3")).toMatchObject({ text: "PPh3", atom: "P" });
    expect(rightEnd("PPh3", "left")).toMatchObject({ text: "Ph3P", atom: "P" });
    expect(rightEnd("CO2Et", "left").text).toBe(leftEnd("CO2Et").text);
  });
});

describe("Clean-up's reckoning of a label set to a side", () => {
  it("an H's spot: where the side says, whatever the bonds", () => {
    const right = [{ x: 1, y: 0 }];
    expect(hydrogenSpot(right)).toEqual({ x: -0.5, y: 0 });
    expect(hydrogenSpot(right, "right")).toEqual({ x: 0.5, y: 0 });
    expect(hydrogenSpot(right, "above")).toEqual({ x: 0, y: 0.6 });
    expect(hydrogenSpot(right, "below")).toEqual({ x: 0, y: -0.6 });
  });

  it("a name's box: on the side set, not turned to where it runs into less", () => {
    const g = { x: [0, 1], y: [0, 0], edges: [[0, 1] as const], elements: ["OMe", "C"] };
    expect(namesLaid(g, 1).get(0)?.left).toBe(true);
    expect(namesLaid({ ...g, sides: ["right", undefined] }, 1).get(0)?.left).toBe(false);
  });
});
