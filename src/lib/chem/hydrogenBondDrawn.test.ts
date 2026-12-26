// A hydrogen bond drawn is no bond of the structure (perception/graph `ofTheStructure`): it closes no ring, joins no two molecules into
// one and is no group of an atom - so all else of a drawing is laid out with it as without it.
import { describe, expect, it } from "vitest";
import { layoutMolecule, unspecifiedDoubles, type Atom, type Bond, type LayoutOptions } from "./layout2d";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";

const opts = (): LayoutOptions => acsWorldOptions([], [], { units: "world" });
/** Atoms by element and place, in bond lengths. */
const atomsAt = (...all: [string, number, number, Partial<Atom>?][]): Atom[] => all.map(([el, x, y, more], i) => ({ id: i + 1, el, x: x * L, y: y * L, ...more }));
const H = 0.866;
const and = (n: number) => ({ stereoGroup: { kind: "and" as const, n } });

type Drawing = [atoms: Atom[], bonds: Bond[], hydrogenBonds: [number, number][]];
/** The notes of its enhanced stereo groups: at their centres, or once beneath it. */
const notes = (atoms: Atom[], bonds: Bond[]) => layoutMolecule(atoms, bonds, opts(), 40).texts.flatMap((t) => (/^and/.test(t.text) ? [t.text] : []));
const withThem = ([, bonds, h]: Drawing): Bond[] => [...bonds, ...h.map(([a1, a2]) => ({ a1, a2, order: 1 as const, hydrogen: true }))];

describe("a drawing with a hydrogen bond", () => {
  it("says once beneath each of two molecules it holds together what the group of its centres is", () => {
    // (butane-2,3-diol, its two centres in one group; beside it butan-2-ol, its centre drawn and in none)
    const d: Drawing = [
      atomsAt(["C", 0, 0], ["C", H, 0.5, and(1)], ["C", 2 * H, 0, and(1)], ["C", 3 * H, 0.5], ["O", H, 1.5], ["O", 2 * H, -1], ["C", 6 * H, 0], ["C", 7 * H, 0.5], ["C", 8 * H, 0], ["C", 9 * H, 0.5], ["O", 7 * H, 1.5]),
      [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 1 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 1, a2: 4, order: 1, stereo: "up" },
        { a1: 2, a2: 5, order: 1, stereo: "down" },
        { a1: 6, a2: 7, order: 1 },
        { a1: 7, a2: 8, order: 1 },
        { a1: 8, a2: 9, order: 1 },
        { a1: 7, a2: 10, order: 1, stereo: "up" },
      ],
      [[4, 10]],
    ];
    expect(notes(d[0], d[1])).toEqual(["and enantiomer"]);
    expect(notes(d[0], withThem(d))).toEqual(["and enantiomer"]);
  });

  it("takes no carbon for a centre by it: two OH alike, one of them held to a water", () => {
    // (3-methylbutane-1,1,2-triol's C2 in a group; its C1, two OH on it, drawn with a wedge and no centre)
    const d: Drawing = [
      atomsAt(["O", 0, 0], ["C", H, 0.5], ["C", 2 * H, 0, and(1)], ["C", 3 * H, 0.5], ["O", H, 1.5], ["O", 2 * H, -1], ["O", 0, 2.5]),
      [
        { a1: 1, a2: 0, order: 1, stereo: "up" },
        { a1: 1, a2: 2, order: 1 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 1, a2: 4, order: 1 },
        { a1: 2, a2: 5, order: 1, stereo: "down" },
      ],
      [[4, 6]],
    ];
    expect(notes(d[0], d[1])).toEqual(["and enantiomer"]);
    expect(notes(d[0], withThem(d))).toEqual(["and enantiomer"]);
  });

  it("starts a wedge where it would without it, at the atom of most bonds, the end of a wedge not said", () => {
    // (a CH-OH wedged from its O's side of the list, two hydrogen bonds at the O: C and O of three lines each)
    const d: Drawing = [
      atomsAt(["O", H, 1.5], ["C", H, 0.5], ["C", 0, 0], ["C", 2 * H, 0], ["O", 0, 2], ["O", 2 * H, 2]),
      [
        { a1: 0, a2: 1, order: 1, stereo: "up" },
        { a1: 1, a2: 2, order: 1 },
        { a1: 1, a2: 3, order: 1 },
      ],
      [
        [0, 4],
        [0, 5],
      ],
    ];
    const wedge = (bonds: Bond[]) => layoutMolecule(d[0], bonds, opts(), 40).polys.map((p) => p.points);
    expect(wedge(d[1]).length).toBeGreaterThan(0);
    // (beside it, the dots of the two)
    expect(wedge(withThem(d))).toEqual(expect.arrayContaining(wedge(d[1])));
  });

  it("puts the wavy bond of a double bond of either configuration where it would without it", () => {
    // (acetone oxime's N, a hydrogen bond at it: its OH alone is its group)
    const d: Drawing = [
      atomsAt(["C", 0, 0], ["N", 0, 1], ["O", H, 1.5], ["C", -H, -0.5], ["C", H, -0.5], ["O", -H, 1.5]),
      [
        { a1: 0, a2: 1, order: 2, stereo: "either" },
        { a1: 1, a2: 2, order: 1 },
        { a1: 0, a2: 3, order: 1 },
        { a1: 0, a2: 4, order: 1 },
      ],
      [[1, 5]],
    ];
    const wavy = (bonds: Bond[]) => unspecifiedDoubles(d[0], bonds).flatMap((b, k) => (b.stereo === "wavy" ? [k] : []));
    expect(wavy(d[1])).toEqual([1]);
    expect(wavy(withThem(d))).toEqual([1]);
  });

  it("draws the second line of a double bond on the side it would without it", () => {
    // (4-hydroxypent-3-en-2-one, its OH held to its C=O: no ring, the C=C a chain's)
    const d: Drawing = [
      atomsAt(["C", -2 * H, -0.5], ["C", -H, 0], ["C", 0, -0.5], ["C", H, 0], ["C", 2 * H, -0.5], ["O", -H, 1], ["O", H, 1]),
      [
        { a1: 0, a2: 1, order: 1 },
        { a1: 1, a2: 2, order: 2 },
        { a1: 2, a2: 3, order: 1 },
        { a1: 3, a2: 4, order: 1 },
        { a1: 1, a2: 5, order: 1 },
        { a1: 3, a2: 6, order: 2 },
      ],
      [[5, 6]],
    ];
    const lines = (bonds: Bond[]) => layoutMolecule(d[0], bonds, opts(), 40).lines.filter((l) => !(l as { dash?: unknown }).dash).map((l) => [l.x1, l.y1, l.x2, l.y2].map((v) => Math.round(v * 1e4) / 1e4));
    const [without, having] = [lines(d[1]), lines(withThem(d))];
    for (const l of without) expect(having).toContainEqual(l);
  });
});
