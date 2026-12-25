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
});
