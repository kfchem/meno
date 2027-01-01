// Groups written by name on a large page: each looks at its own atoms and the bonds on them, so that putting a Clean up of hundreds of
// structures on the page does not go through the whole of it once a group (document `writtenAsLabels`). Counted by the looks taken at
// the page's bonds, not by the clock.
import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, writtenAsLabels } from "../document";
import type { Model } from "../store/types";

const looks = { n: 0 };
/** `n` structures C-C(C)(C)C, the first atom of each kept and the other four a tBu: each bond says when it is looked at. */
function page(n: number): Model {
  const atoms = Array.from({ length: 5 * n }, (_, i) => ({ id: i + 1, x: i % 5, y: 3 * Math.floor(i / 5), r: 0.9, el: "C" }));
  const bonds = Array.from({ length: n }, (_, k) => k * 5).flatMap((o) => [[1, 2], [2, 3], [2, 4], [2, 5]].map(([a, b], j) => ({ id: 100_000 + o + j, a: o + a, b: o + b, order: 1 as const, stereo: "none" as const })));
  for (const b of bonds) {
    const { a } = b;
    Object.defineProperty(b, "a", { enumerable: true, configurable: true, get: () => (looks.n++, a) });
  }
  return { atoms, bonds };
}
const groups = (n: number) => Array.from({ length: n }, (_, k) => ({ atoms: [2, 3, 4, 5].map((i) => 5 * k + i), at: 5 * k + 2, label: "tBu" }));
const written = (n: number) => {
  const doc = { ...emptyWorkspaceDocument(), model: page(n) };
  looks.n = 0;
  return { out: writtenAsLabels(doc, groups(n)).model, looks: looks.n };
};

describe("groups written by name, all in one go", () => {
  it("are each its label, bonded as the group was", () => {
    const { out } = written(3);
    expect(out.atoms.map((a) => [a.id, a.el])).toEqual([[1, "C"], [2, "tBu"], [6, "C"], [7, "tBu"], [11, "C"], [12, "tBu"]]);
    expect(out.bonds.map((b) => [b.a, b.b])).toEqual([[1, 2], [6, 7], [11, 12]]);
  });
  it("take ten times the looks for ten times the structures, not a hundred", () => {
    const [few, many] = [written(20).looks, written(200).looks];
    expect(few).toBeGreaterThan(0);
    expect(many / few).toBeLessThan(12);
  });
});
