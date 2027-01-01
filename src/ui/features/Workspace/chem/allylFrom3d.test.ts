/** A complex in 3D with a group on an allyl's end: the drawing made from it has the side its places show, and conformers of the two sides are told apart. Places made by hand. */
import { describe, expect, it } from "vitest";
import { arrangementKey } from "../../../../lib/chem/arrangement";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { smilesUnplaced } from "../utils/smilesDrawn";
import { laidOut } from "./cleanUp";
import { formulaRead } from "./formulaRead";
import { unplacedLaidOut } from "./fromSmiles";
import { allylEndsNotGiven, identityInputOf } from "./identityOf";
import { allylIn3d } from "./testdata/allylIn3d";
import { measured } from "../../../../testing/timeouts";

const style = styleOf(createWorkspaceDocument().getState().style);
type Groups = Parameters<typeof allylIn3d>[0];
const flat = (m: { atoms: { x: number; y: number; z: number }[] }) => m.atoms.flatMap((a) => [a.x, a.y, a.z]);
/** `m` seen from another side: turned about x and then z. */
function seen(m: ReturnType<typeof allylIn3d>, p: number, q: number) {
  const [c, s, d, t] = [Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)];
  return { ...m, atoms: m.atoms.map(({ el, x, y, z }) => { const [v, w] = [y * c - z * s, y * s + z * c]; return { el, x: x * d - v * t, y: x * t + v * d, z: w }; }) };
}
const sides = (m: Model) => identityInputOf(m).input.bonds.flatMap((b) => (b.allyl ? [b.allyl] : [])).sort();
const TABLE: [string, Groups, string[]][] = [
  ["allyl", [], []],
  ["syn-crotyl", [[0, "syn"]], ["syn"]],
  ["anti-crotyl", [[0, "anti"]], ["anti"]],
  ["syn-crotyl, from its other end", [[1, "syn"]], ["syn"]],
  ["anti-crotyl, from its other end", [[1, "anti"]], ["anti"]],
  ["syn,syn-1,3-dimethylallyl", [[0, "syn"], [1, "syn"]], ["syn", "syn"]],
  ["syn,anti-1,3-dimethylallyl", [[0, "syn"], [1, "anti"]], ["anti", "syn"]],
  ["anti,anti-1,3-dimethylallyl", [[0, "anti"], [1, "anti"]], ["anti", "anti"]],
  ["3-methylbut-2-enyl", [[0, "syn"], [0, "anti"]], ["anti", "syn"]],
];

describe("an allyl on a metal in 3D", () => {
  it.each(TABLE)("%s: drawn with the sides its places show", async (_name, groups, want) => {
    for (const [p, q] of [[0, 0], [0.7, 2.1], [1.6, -0.9]]) {
      const m = seen(allylIn3d(groups), p, q);
      const { read, model, input } = formulaRead(m.atoms, m.bonds, flat(m));
      expect(read.ordersUnknown).toBe(false);
      const laid = await unplacedLaidOut({ model, input }, style);
      expect(laid.lost).toBeNull();
      expect(sides(laid.model)).toEqual(want);
      expect(allylEndsNotGiven(laid.model)).toEqual([]);
    }
  });
  it("one whose places show neither side is drawn open, on a wavy bond", async () => {
    // (all that hangs from the end turned a quarter round its bond to the middle: the methyl over the plane of the three, the hydrogen under it)
    const m = allylIn3d([[0, "syn"]]);
    const hung = new Set([0]);
    for (const i of hung) for (const { a1, a2 } of m.bonds) for (const [p, q] of [[a1, a2], [a2, a1]]) if (p === i && q !== 1 && m.atoms[q].el !== "Pd") hung.add(q);
    const [o, e] = [m.atoms[0], m.atoms[1]];
    const l = Math.hypot(e.x - o.x, e.y - o.y);
    const [ux, uy] = [(e.x - o.x) / l, (e.y - o.y) / l];
    const turned = { ...m, atoms: m.atoms.map((a, i) => {
      if (!hung.has(i)) return a;
      const [x, y] = [a.x - o.x, a.y - o.y];
      const [along, off] = [x * ux + y * uy, y * ux - x * uy];
      return { ...a, x: o.x + along * ux + a.z * uy, y: o.y + along * uy - a.z * ux, z: off };
    }) };
    const { model, input } = formulaRead(turned.atoms, turned.bonds, flat(turned));
    const laid = await unplacedLaidOut({ model, input }, style);
    expect([sides(laid.model), allylEndsNotGiven(laid.model).length, laid.model.bonds.filter((b) => b.stereo === "wavy").length]).toEqual([[], 1, 1]);
  });
  it("a side given is drawn where a ligand is written by its name too", async () => {
    const { model } = smilesUnplaced("C[CH]1[CH]2[CH2][Pd+]12(<-P(C3CCCCC3)(C3CCCCC3)C3CCCCC3)<-P(C1CCCCC1)(C1CCCCC1)C1CCCCC1");
    for (const side of ["syn", "anti"] as const) {
      const given = { axes: [], cumulated: [], configuration: { centres: [], doubles: [] }, ends: [{ atoms: [0, 1] as const, side }] };
      const byName = (m: Model) => m.atoms.some((a) => a.el.length > 2);
      const drawn = await laidOut(model, style, given, undefined, true, new Set(), true, undefined, byName);
      expect([byName(drawn), sides(drawn)]).toEqual([true, [side]]);
    }
  }, measured(3_150));
  it("syn and anti conformers are two compounds, and one from either end is one", () => {
    const key = (groups: Groups) => { const m = allylIn3d(groups); return arrangementKey(m.atoms, m.bonds, flat(m)); };
    expect(key([[0, "syn"]])).not.toBe(key([[0, "anti"]]));
    expect(new Set([key([[0, "syn"], [1, "syn"]]), key([[0, "syn"], [1, "anti"]]), key([[0, "anti"], [1, "anti"]])]).size).toBe(3);
    // (two methyls on one end: one compound, whichever is which)
    expect(key([[0, "syn"], [0, "anti"]])).toBe(key([[0, "anti"], [0, "syn"]]));
  });
});
