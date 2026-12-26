// A catalytic cycle's circle is on the page as any thing is: what comes by itself - a file opened, a set, a table's rows, what a step gives -
// lies neither on it nor in it; what the person puts there themselves, or what is made of a thing standing there, may.
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { exitsOf } from "../workflow/kinds";
import { placeAgain, placeFor, placeNearest } from "../workflow/place";
import { resultOf } from "../workflow/flow";
import type { Box } from "./extent";
import { drawnFoot, freeRoomFor, pageBoxes, takenBy3d } from "./freePlace";
import { putStructure, readOne } from "./readEach";
import { textsPlace } from "./textsPlace";

const MIDDLE = { x: 0, y: 0 };
const R = 10 * B;
const CIRCLE: Box = { x0: -R, y0: -R, x1: R, y1: R };
/** A page with a cycle about its middle, nothing standing on it. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().addCycle({ ...MIDDLE, r: R });
  return { doc, store, st: () => store.getState() };
}
const clear = (b: Box) => b.x1 <= CIRCLE.x0 || b.x0 >= CIRCLE.x1 || b.y1 <= CIRCLE.y0 || b.y0 >= CIRCLE.y1;
const roundOf = (points: readonly { x: number; y: number }[]): Box => ({ x0: Math.min(...points.map((p) => p.x)), x1: Math.max(...points.map((p) => p.x)), y0: Math.min(...points.map((p) => p.y)), y1: Math.max(...points.map((p) => p.y)) });
const drawn = (at = MIDDLE): Model => ({ atoms: [0, 1, 2].map((k) => ({ id: k + 1, el: "C", x: at.x + (k - 1) * B, y: at.y, r: 0.9 })), bonds: [{ id: 4, a: 1, b: 2, order: 1, stereo: "none" }, { id: 5, a: 2, b: 3, order: 1, stereo: "none" }] });
const water = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "H", x: 0.96, y: 0, z: 0 }, { el: "H", x: -0.24, y: 0.93, z: 0 }], bonds: [] } as never;
const MOL = "ethanol\n\n\n  3  2  0  0  0  0  0  0  0  0999 V2000\n    0.0000    0.0000    0.0000 C   0  0\n    0.8660    0.5000    0.0000 C   0  0\n    1.7320    0.0000    0.0000 O   0  0\n  1  2  1  0\n  2  3  1  0\nM  END\n";
const read = async () => {
  const r = await readOne(new File([MOL], "a.mol"));
  if (r.kind !== "structure") throw new Error(r.kind);
  return r.result;
};
const TEXT = [{ name: "a.txt", text: "words" }];

describe("what comes onto the page by itself lies off a catalytic cycle", () => {
  it("a file opened: a drawing, a text", async () => {
    const p = page();
    putStructure(p.st(), await read(), MIDDLE, "opened");
    expect(p.st().model.atoms).toHaveLength(3);
    expect(clear(roundOf(p.st().model.atoms))).toBe(true);
    const at = textsPlace(p.st(), TEXT, MIDDLE, true);
    expect(clear({ x0: at.x, x1: at.x, y0: at.y, y1: at.y })).toBe(true);
  });

  it("a set: a table's rows put on the page", () => {
    const p = page();
    p.st().placeAsSet([water], MIDDLE, "From a table");
    expect(clear(p.st().sets[0])).toBe(true);
  });

  it("what a step beside it gives, and a card put down for a wire let go beside it", () => {
    const p = page();
    const id = p.st().putDownStep("optimise", "meno", CIRCLE.x0 - 12 * B, 0)!;
    const step = p.st().steps.find((s) => s.id === id)!;
    const exit = exitsOf("optimise")[0].id;
    expect(clear(resultOf(p.doc.getState(), id, exit)!)).toBe(true);
    expect(clear(placeFor(p.doc.getState(), step, exit, 12 * B, 8 * B))).toBe(true);
    const at = placeNearest(p.doc.getState(), CIRCLE.x0 - 2 * B, 0);
    expect(at.x < CIRCLE.x0 - 2 * B || at.y !== 0).toBe(true);
    expect(clear({ x0: at.x, x1: at.x + 1, y0: at.y - 1, y1: at.y })).toBe(true);
  });
});

describe("what the person puts on a catalytic cycle, or in it, stays there", () => {
  it("a structure typed or drawn there, files dropped there, one or several, and a text", async () => {
    const p = page();
    for (const at of [MIDDLE, { x: R, y: 0 }]) {
      expect(freeRoomFor(p.st(), drawnFoot(drawn(at), at, MENO), at, MENO)).toEqual(at);
      expect(textsPlace(p.st(), TEXT, at, false)).toEqual(at);
    }
    putStructure(p.st(), await read(), MIDDLE, "dropped");
    const b = roundOf(p.st().model.atoms);
    expect([Math.abs(b.x0 + b.x1) < B, Math.abs(b.y0 + b.y1) < B]).toEqual([true, true]);
  });

  it("a card let go in it, and a set put in it by hand, its step run again", () => {
    const p = page();
    expect(placeNearest(p.doc.getState(), 0, 0)).toEqual(MIDDLE);
    const id = p.st().putDownStep("optimise", "meno", CIRCLE.x0 - 12 * B, 0)!;
    const step = p.st().steps.find((s) => s.id === id)!;
    const set = resultOf(p.doc.getState(), id, exitsOf("optimise")[0].id)!;
    const within = { ...p.doc.getState(), sets: p.doc.getState().sets!.map((b) => (b.id === set.id ? { ...b, x0: -4 * B, x1: 0, y0: -2 * B, y1: 2 * B } : b)) };
    expect(placeAgain(within, step, within.sets.find((b) => b.id === set.id)!, 5 * B, 5 * B)).toMatchObject({ x0: -4 * B, y1: 2 * B });
  });

  it("a molecule in 3D made of a drawing on it, beside that; of one off it, off the cycle", () => {
    const p = page();
    expect(pageBoxes(p.st(), MENO)).toEqual([CIRCLE]);
    const has = (boxes: readonly Box[]) => boxes.some((b) => b.x0 === CIRCLE.x0 && b.x1 === CIRCLE.x1);
    const on = drawn({ x: R, y: 0 });
    const off = drawn({ x: 3 * R, y: 0 });
    expect([has(takenBy3d(p.st(), MENO, [{ atoms: [1, 2, 3], part: on }])), has(takenBy3d(p.st(), MENO, [{ atoms: [1, 2, 3], part: off }]))]).toEqual([false, true]);
  });
});
