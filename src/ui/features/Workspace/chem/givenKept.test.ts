import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import type { Given } from "./givenConfiguration";
import { givenKept, keepGiven } from "./givenKept";

/**
 * What a drawing kept as it came was given, held for the session (chem/givenKept; docs/LAYOUT-2D.md, *When the layout cannot draw it
 * right*): by how the drawing looks, the latest 32 drawings.
 */

/** A drawing of a chain of `n` carbons, a zigzag at bond length `bond`, from (`x`, `y`). */
function chain(n: number, bond = 1, x = 0, y = 0): Model {
  const atoms = Array.from({ length: n }, (_, i) => ({ id: 1 + i, el: "C", x: x + i * bond * 0.866, y: y + (i % 2) * bond * 0.5, r: 0.9 }));
  const bonds = atoms.slice(1).map((a, i) => ({ id: 100 + i, a: i + 1, b: a.id, order: 1 as const }));
  return { atoms, bonds } as Model;
}

/** A configuration given beside a drawing, told apart by its one axis's atom. */
const given = (k: number): Given => ({ axes: [{ atom: k } as unknown as Given["axes"][number]], cumulated: [] });

describe("what a drawing kept as it came was given", () => {
  it("is had back for the same drawing, put anywhere at any bond length, and not for one changed", () => {
    keepGiven(chain(5), given(1));
    expect(givenKept(chain(5, 1.5, 40, -7))).toEqual(given(1));
    // (an atom moved, a bond wedged, an atom more: another drawing)
    const moved = chain(5);
    moved.atoms[2] = { ...moved.atoms[2], y: moved.atoms[2].y + 0.2 };
    expect(givenKept(moved)).toBeUndefined();
    const wedged = chain(5);
    wedged.bonds[1] = { ...wedged.bonds[1], stereo: "up" } as Model["bonds"][number];
    expect(givenKept(wedged)).toBeUndefined();
    expect(givenKept(chain(6))).toBeUndefined();
  });

  it("holds the latest 32: the oldest let go first, one kept again counted as the latest", () => {
    for (let n = 2; n < 2 + 32; n++) keepGiven(chain(n), given(n));
    keepGiven(chain(2), given(2));
    keepGiven(chain(2 + 32), given(2 + 32));
    expect(givenKept(chain(2))).toEqual(given(2));
    expect(givenKept(chain(3))).toBeUndefined();
    expect(givenKept(chain(4))).toEqual(given(4));
    expect(givenKept(chain(2 + 32))).toEqual(given(2 + 32));
  });
});
