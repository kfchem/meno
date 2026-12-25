/**
 * What settling the labels of an earlier version's file (./groupsSince) reads to do its work: each structure of the page by itself, a few
 * times however many the page holds, and none whose labels hang on one plain bond in a flat drawing without a wedge - counted in readings
 * and in the atoms given to them, not in time.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { groupsBoundAsDrawn } from "../../../../lib/fileForms/groupsBoundAsDrawn";
import type { Model } from "../store/types";
import { doubtsOf } from "../utils/labelMarks";
import { groupsSettled } from "./groupsSince";

/** The atoms given to each reading of a drawing, its identity's and its configurations' and its wedges', in the order they were asked. */
const read = vi.hoisted(() => [] as number[]);
vi.mock("./identityOf", async (own) => {
  const real = await own<typeof import("./identityOf")>();
  return { ...real, identityInputOf: (m: Parameters<typeof real.identityInputOf>[0]) => (read.push(m.atoms.length), real.identityInputOf(m)) };
});
vi.mock("./stereoOf", async (own) => {
  const real = await own<typeof import("./stereoOf")>();
  return { ...real, stereoOf: (m: Parameters<typeof real.stereoOf>[0]) => (read.push(m.atoms.length), real.stereoOf(m)) };
});
vi.mock("./drawing", async (own) => {
  const real = await own<typeof import("./drawing")>();
  return { ...real, wedgesExchanged: (m: Model, ids: ReadonlySet<number>) => (read.push(m.atoms.length), real.wedgesExchanged(m, ids)) };
});
beforeEach(() => void (read.length = 0));

const [X, Y] = [1.5 * Math.cos(Math.PI / 6), 0.75];
/** An oxime's C=N, or an ether's C-O, the N or O under a label with the atoms on it, the page turned over since: `n` of them side by side. */
function page(n: number, order: 1 | 2): Model {
  const atoms: object[] = [];
  const bonds: object[] = [];
  for (let k = 0; k < n; k++) {
    const [id, x] = [10 * k + 1, 20 * k];
    atoms.push({ id, el: "C", x: x + 2 * X, y: 0, r: 0.9 }, { id: id + 1, el: "C", x: x + X, y: Y, r: 0.9 });
    const held = { atoms: [{ el: order === 2 ? "N" : "O", x: 0, y: 0 }, { el: order === 2 ? "O" : "C", x: X, y: Y }, { el: "C", x: 2 * X, y: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }, { a1: 1, a2: 2, order: 1 }], attach: [0], toward: { x: -X, y: Y } };
    atoms.push({ id: id + 2, el: "Xx", x, y: 0, r: 0.9, abbrev: held });
    bonds.push({ id: 10000 + id, a: id, b: id + 1, order: 1, stereo: "none" }, { id: 10001 + id, a: id + 1, b: id + 2, order, stereo: "none" });
  }
  return groupsBoundAsDrawn({ atoms, bonds }) as unknown as Model;
}
const asked = (m: Model) => m.atoms.flatMap((a) => doubtsOf(a));

describe("a page of many labels of an earlier version", () => {
  it("is read a structure at a time, as many times for each as for one alone", () => {
    expect(asked(groupsSettled(page(1, 2)))).toEqual(["ez"]);
    const [one, most] = [read.length, Math.max(...read)];
    expect(most).toBeLessThanOrEqual(5);
    read.length = 0;
    expect(asked(groupsSettled(page(200, 2)))).toHaveLength(200);
    expect(read.length).toBe(200 * one);
    expect(Math.max(...read)).toBe(most);
  });

  it("is not read at all for labels each on one plain bond", () => {
    expect(asked(groupsSettled(page(200, 1)))).toEqual([]);
    expect(read).toEqual([]);
  });
});
