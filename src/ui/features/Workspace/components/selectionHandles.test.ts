import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import type { Model } from "../store/types";
import { joined } from "../utils/fitExtent";
import { selectionHandlesBox } from "./selectionHandles";

const NOTHING_ELSE = { molecules: [], sel3d: new Set<number>(), style: STYLE_3D, turns: {}, frames: {} };

/** A benzene ring about the origin, a vertex at its top. */
function benzene(): Model {
  const atoms = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, el: "C", x: L * Math.sin((i * Math.PI) / 3), y: L * Math.cos((i * Math.PI) / 3), r: 0 }));
  const bonds = atoms.map((a, i) => ({ id: 10 + i, a: a.id, b: atoms[(i + 1) % 6].id, order: i % 2 ? 1 : 2 }));
  return { atoms, bonds } as unknown as Model;
}

describe("what is drawn round a selection, for Fit to content to leave room for", () => {
  const ring = benzene();
  const all = new Set([1, 2, 3, 4, 5, 6]);

  it("holds the turn handle, the port and the 3D button of a ring selected whole: worked out by hand", () => {
    const box = selectionHandlesBox(ring, all, 0, NOTHING_ELSE)!;
    // (a page pixel is a 48th of a bond: the handle 6 of them across its radius, the button 12; the port, half of 9)
    const port = L * Math.sin(Math.PI / 3) + L / 2;
    // right: the button, standing over the port, a quarter bond out past it
    expect(box.x1).toBeCloseTo(port + L / 4, 9);
    // left: the handle, over the ring's middle, an eighth of a bond out past it
    expect(box.x0).toBeCloseTo(-L / 8, 9);
    // top: the button, level with the handle, three quarters of a bond over the ring's top atom
    expect(box.y1).toBeCloseTo(L + 0.75 * L + L / 4, 9);
  });

  it("is none for nothing selected and for a part of a structure with one atom", () => {
    expect(selectionHandlesBox(ring, new Set(), 0, NOTHING_ELSE)).toBeNull();
    const lone = selectionHandlesBox(ring, new Set([1]), 0, NOTHING_ELSE);
    expect(lone).toBeNull();
  });

  it("reaches past the atoms, so that a fit taking it in leaves room on the right and above", () => {
    const box = selectionHandlesBox(ring, all, 0, NOTHING_ELSE)!;
    const atoms = { x0: -L * Math.sin(Math.PI / 3), x1: L * Math.sin(Math.PI / 3), y0: -L, y1: L };
    const both = joined(atoms, box)!;
    expect(both.x1).toBeGreaterThan(atoms.x1 + L / 2);
    expect(both.y1).toBeGreaterThan(atoms.y1 + L / 2);
    expect(both.x0).toBe(atoms.x0);
  });
});
