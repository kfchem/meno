import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import type { Atom, Bond, Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairDrawing, seenPlaces } from "./chair";
import { chairOffered, projectionOffered, type MenuTarget } from "./ringMenu";

// What the menu of an atom or a bond offers on a structure's rings, as functions of the drawing and what was right-clicked.

/** A chair of the tool's, ring atoms 1 to 6 and ring bonds 100 to 105, with a methyl (atom 50, bond 200) on atom 1's upper face. */
function methylChair(): Model {
  const d = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
  const place = seenPlaces(d, 0).find((p) => p.free.face === 1)!;
  const atoms: Atom[] = [...d.atoms, { id: 50, el: "C", r: 0.9, x: place.place.x, y: place.place.y }];
  const bonds: Bond[] = [...d.bonds, { id: 200, a: 1, b: 50, order: 1 }];
  return { atoms, bonds };
}

const atom = (id: number): MenuTarget => ({ kind: "atom", id, at: id });
const bondOf = (m: Model, id: number): MenuTarget => ({ kind: "bond", id, at: m.bonds.find((b) => b.id === id)!.a });

describe("a ring's menu on a chair of the tool's", () => {
  const m = methylChair();

  it("offers Draw flat and the ring flip, and no Draw as chair", () => {
    const offered = projectionOffered(m, atom(3));
    expect(offered).not.toBeNull();
    expect(offered!.flip && "moves" in offered!.flip).toBe(true);
    expect(offered!.fuseOn).toBeNull();
    expect(chairOffered(m, atom(3))).toBeNull();
  });

  it("offers to fuse a chair on a ring bond right-clicked, and not on the methyl's bond", () => {
    expect(projectionOffered(m, bondOf(m, 102))!.fuseOn).toBe(102);
    expect(projectionOffered(m, bondOf(m, 200))!.fuseOn).toBeNull();
  });
});

describe("a ring's menu on a flat drawing", () => {
  it("offers Draw as chair on flat cyclohexanol, from a ring atom and a ring bond, and nothing a projection offers", () => {
    // (the ring: atoms 2 to 7, the O atom 1)
    const m = drawnFromSmiles("OC1CCCCC1");
    const ringBond = m.bonds.find((b) => [b.a, b.b].sort().join() === "3,4")!;
    for (const target of [atom(3), bondOf(m, ringBond.id)]) {
      const made = chairOffered(m, target);
      expect(made && !("refused" in made)).toBe(true);
      expect(projectionOffered(m, target)).toBeNull();
    }
  }, measured(1300));

  it("offers nothing on trans-decalin: a fused ring is not drawn as a chair", () => {
    const m = drawnFromSmiles("C1CC[C@@H]2CCCC[C@H]2C1");
    for (let id = 1; id <= 10; id++) {
      expect(chairOffered(m, atom(id))).toBeNull();
      expect(projectionOffered(m, atom(id))).toBeNull();
    }
  }, measured(1300));
});
