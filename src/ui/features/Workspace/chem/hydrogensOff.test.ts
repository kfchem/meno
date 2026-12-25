import { afterEach, describe, expect, it, vi } from "vitest";
import { hydrogensByShape } from "../../../../lib/chem/hydrogensByShape";
import { hydrogensPlaced, type HydrogensAnswer, type HydrogensAsked } from "./hydrogensOff";

/** Waters, three angstroms apart in a row. */
const waters = (n: number): HydrogensAsked => [Array.from({ length: n }, (_, i) => ({ el: "O", x: 3 * i, y: 0, z: 0 })), [], Array.from({ length: n }, () => 2)];

/** A worker that answers as told, and what was made of it. */
const made: { asked: unknown[]; ended: boolean }[] = [];
const worker = (answers: (asked: HydrogensAsked) => HydrogensAnswer | null) =>
  class {
    onmessage: ((e: { data: HydrogensAnswer }) => void) | null = null;
    onerror: (() => void) | null = null;
    its = { asked: [] as unknown[], ended: false };
    constructor() {
      made.push(this.its);
    }
    postMessage(asked: HydrogensAsked) {
      this.its.asked.push(asked);
      const answer = answers(structuredClone(asked));
      queueMicrotask(() => (answer ? this.onmessage?.({ data: answer }) : this.onerror?.()));
    }
    terminate() {
      this.its.ended = true;
    }
  };

afterEach(() => {
  vi.unstubAllGlobals();
  made.length = 0;
});

describe("where a molecule's hydrogens are worked out", () => {
  it("a small molecule's here, with no worker started; a large one's in a worker, ended as it has answered, with the same hydrogens", async () => {
    vi.stubGlobal("Worker", worker((asked) => ({ hydrogens: hydrogensByShape(...asked) })));
    expect(await hydrogensPlaced(...waters(3))).toHaveLength(6);
    expect(made).toEqual([]);
    const many = waters(501);
    expect(await hydrogensPlaced(...many)).toEqual(hydrogensByShape(...many));
    expect(made).toEqual([{ asked: [many], ended: true }]);
  });

  it("the atoms about it count too", async () => {
    vi.stubGlobal("Worker", worker((asked) => ({ hydrogens: hydrogensByShape(...asked) })));
    const [atoms, bonds, counts] = waters(2);
    await hydrogensPlaced(atoms, bonds, counts, Array.from({ length: 499 }, (_, i) => ({ el: "C", x: 3 * i, y: 9, z: 0 })));
    expect(made).toHaveLength(1);
  });

  it("where a worker does not run, here all the same; why there are none is said as the worker says it", async () => {
    vi.stubGlobal("Worker", worker(() => null));
    expect(await hydrogensPlaced(...waters(501))).toHaveLength(1002);
    vi.stubGlobal("Worker", worker(() => ({ why: "No length is known here." })));
    await expect(hydrogensPlaced(...waters(501))).rejects.toThrow("No length is known here.");
    expect(made.map((m) => m.ended)).toEqual([true, true]);
  });
});
