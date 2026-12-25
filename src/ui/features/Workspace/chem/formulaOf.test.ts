import { describe, expect, it, vi } from "vitest";
import { WILEY } from "../../../../lib/chem/style";

// (the engine's layout, stood in for: what is asked of it is what is looked at)
const laidOut = vi.fn(async (...a: unknown[]) => a[0]);
vi.mock("./cleanUp", () => ({ laidOut: (...a: unknown[]) => laidOut(...a) }));

describe("a molecule in 3D drawn as a formula", () => {
  it("is laid out in the style of the drawing it goes into, where one is given", async () => {
    const { formulaOf } = await import("./make3d");
    const plugin = vi.fn(async () => null);
    // (ethene, with its hydrogens: a skeleton is not drawn - make3d.test)
    const places = [[-0.67, 0], [0.67, 0], [-1.24, 0.93], [-1.24, -0.93], [1.24, 0.93], [1.24, -0.93]];
    const ethene = { id: 1, at: { x: 0, y: 0 }, atoms: places.map(([x, y], i) => ({ el: i < 2 ? "C" : "H", x, y, z: 0 })), bonds: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]].map(([a1, a2]) => ({ a1, a2, order: 1 })) };
    const { model, link } = await formulaOf(plugin, ethene, 0, WILEY);
    expect(model.atoms.map((a) => a.el)).toEqual(["C", "C"]);
    expect(model.bonds.map((b) => b.order)).toEqual([2]);
    expect(link).toEqual([1, 2, null, null, null, null]);
    expect(laidOut.mock.lastCall!.slice(0, 2)).toEqual([expect.objectContaining({ atoms: expect.any(Array) }), WILEY]);
    // (none given: the layout's own default, the app's style)
    await formulaOf(plugin, ethene, 0);
    expect(laidOut.mock.lastCall!.slice(0, 2)).toEqual([expect.objectContaining({ atoms: expect.any(Array) }), undefined]);
    // (Meno reads it itself: no plugin is asked)
    expect(plugin).not.toHaveBeenCalled();
  });

  it("of more atoms than are read in half a second is refused in words, hydrogens or none, and nothing read or asked", async () => {
    const { formulaOf } = await import("./make3d");
    const plugin = vi.fn(async () => null);
    const waters = (n: number, hs: boolean) => ({
      id: 1,
      at: { x: 0, y: 0 },
      atoms: Array.from({ length: n }, (_, k) => [{ el: "O", x: 4 * k, y: 0, z: 0 }, ...(hs ? [{ el: "H", x: 4 * k + 0.76, y: 0.59, z: 0 }, { el: "H", x: 4 * k - 0.76, y: 0.59, z: 0 }] : [])]).flat(),
      bonds: hs ? Array.from({ length: n }, (_, k) => [{ a1: 3 * k, a2: 3 * k + 1, order: 1 }, { a1: 3 * k, a2: 3 * k + 2, order: 1 }]).flat() : [],
    });
    await expect(formulaOf(plugin, waters(400, true), 0)).rejects.toThrow("It has 1,200 atoms, and a formula is drawn of a molecule of 750 at the most.");
    // (not told to add its hydrogens first, which would not help)
    await expect(formulaOf(plugin, waters(751, false), 0)).rejects.toThrow("It has 751 atoms, and a formula is drawn of a molecule of 750 at the most.");
    expect(plugin).not.toHaveBeenCalled();
  });
});
