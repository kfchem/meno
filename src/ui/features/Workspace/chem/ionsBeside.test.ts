/** Which pieces of a page are the ions of one salt, and where each is set once they are laid out (chem/ionsBeside), on made-up rows of atoms. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import type { Relayout } from "../document";
import type { Model } from "../store/types";
import { ionsBeside, type Ion } from "./ionsBeside";

/** A row of `n` atoms a bond apart from `x` on, the last with `charge`. */
const row = (id: number, x: number, n: number, charge: number, more: Partial<Model["atoms"][number]> = {}): Model => ({
  atoms: Array.from({ length: n }, (_, i) => ({ id: id + i, el: "C", r: 0.9, x: x + i * L, y: 0, ...(charge && i === n - 1 ? { charge } : {}), ...more })),
  bonds: Array.from({ length: n - 1 }, (_, i) => ({ id: id + 50 + i, a: id + i, b: id + i + 1, order: 1 as const })),
});
/** `part` drawn `by` times as long about its own middle. */
const drawn = (part: Model, by: number): Ion => {
  const middle = part.atoms.reduce((s, a) => s + a.x, 0) / part.atoms.length;
  return { part, laid: { part, change: { atoms: part.atoms.map((a) => ({ id: a.id, x: middle + (a.x - middle) * by, y: a.y })), bonds: [] } } };
};
const xs = (c: Relayout | null) => c?.atoms.map((a) => Math.round((100 * a.x) / L) / 100);

describe("ionsBeside", () => {
  const chain = row(1, 0, 9, -1);
  const ion = (x: number, more = {}): Ion => ({ part: row(100, x, 1, 1, more), laid: null });

  it("sets a cation as far from the chain's end as it stood, the chain folded to half its length; the chain itself stays about its middle", () => {
    const [c, i] = ionsBeside([drawn(chain, 0.5), ion(10 * L)], true, []);
    expect(xs(c)).toEqual([2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]);
    expect(xs(i)).toEqual([8]);
    // (and on the left)
    expect(xs(ionsBeside([drawn(chain, 0.5), ion(-1.5 * L)], true, [])[1])).toEqual([0.5]);
  });

  it("without a shape moves one only where the other came to lie on it", () => {
    expect(ionsBeside([drawn(chain, 0.5), ion(10 * L)], false, [])[1]).toBeNull();
    expect(xs(ionsBeside([drawn(chain, 2), ion(10 * L)], false, [])[1])).toEqual([14]);
  });

  it("takes for one salt only ions of both signs without a charge together, near each other, no plus sign between - or the parts of one structure", () => {
    const stays = (ions: readonly Ion[], plus: readonly { x: number; y: number }[] = []) => expect(ionsBeside(ions, true, plus)[1]).toEqual(ions[1].laid?.change ?? null);
    stays([drawn(chain, 0.5), ion(13 * L)]);
    stays([drawn(chain, 0.5), ion(10 * L)], [{ x: 9 * L, y: 0 }]);
    stays([drawn(chain, 0.5), { part: row(100, 10 * L, 1, -1), laid: null }]);
    stays([drawn(chain, 0.5), { part: row(100, 10 * L, 1, 2), laid: null }]);
    stays([drawn(chain, 0.5), { part: row(100, 10 * L, 2, 0), laid: null }]);
    const joined = { joined: 1 };
    expect(xs(ionsBeside([drawn(row(1, 0, 9, 0, joined), 0.5), { part: row(100, 13 * L, 1, 0, joined), laid: null }], true, [])[1])).toEqual([11]);
  });
});
