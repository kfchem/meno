/**
 * A ring, a chain or a double bond bound to a metal at its middle, as SMILES (./etaLines): the text the same compound has with a line to
 * each atom, which reads back to the compound's formula, worked out by hand.
 */
import { describe, expect, it } from "vitest";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { drawnWritten, smilesToCopy } from "./drawnSmiles";
import { MIDDLE_WHY } from "./etaLines";
import { formulaByHand, Hand } from "./testdata/handDrawn";

const CP = [2, 1, 2, 1, 1] as const;
const BENZENE = [2, 1, 2, 1, 2, 1] as const;

type Drawn = (middle: boolean) => Model;
const sandwich = (el: string, orders: readonly (1 | 2)[], els: Record<number, string> = {}): Drawn => (middle) => {
  const h = new Hand();
  const m = h.at(el, 0, 0);
  const [over, under] = [h.ring(m, orders, 2, els), h.ring(m, orders, -2)];
  return h.on(m, over, middle).on(m, under, middle).model;
};
const chain = (el: string, orders: readonly (1 | 2 | 3)[], groups: readonly [number, number, number][] = []): Drawn => (middle) => {
  const h = new Hand();
  const m = h.at(el, 0, 0);
  const ids = [0, ...orders].map((_, i) => h.at("C", 1.4 * i, 2 + (i % 2) * 0.6));
  orders.forEach((o, i) => h.bond(ids[i], ids[i + 1], o));
  for (const [on, x, y] of groups) h.bond(ids[on], h.at("C", x, y));
  return h.on(m, ids, middle).model;
};
/** Ferrocene with a methyl and an aldehyde beside each other on one ring: `front` the ring's edge drawn bold, which says the face the iron is on. */
const planar = (front: boolean): Drawn => (middle) => {
  const h = new Hand();
  const fe = h.at("Fe", 0, 0);
  const [over, under] = [h.ring(fe, CP, 2), h.ring(fe, CP, -2)];
  h.bond(over[3], h.at("C", -1.5, 0.6)).bond(over[4], h.at("C", 1.6, 0.6)).bond(h.atoms.length, h.at("O", 2.9, 0.9), 2);
  h.on(fe, over, middle).on(fe, under, middle);
  if (front) h.bonds = h.bonds.map((b) => (b.a === over[3] && b.b === over[4] ? { ...b, display: "bold" as const } : b));
  return h.model;
};

const KNOWN: [string, Drawn, string][] = [
  ["ferrocene", sandwich("Fe", CP), "C10H10Fe"],
  ["ferrocene, its rings of single bonds", sandwich("Fe", [1, 1, 1, 1, 1]), "C10H10Fe"],
  ["azaferrocene, no hydrogen on its nitrogen", sandwich("Fe", CP, { 4: "N" }), "C9H9FeN"],
  ["bis(benzene)chromium", sandwich("Cr", BENZENE), "C12H12Cr"],
  ["an allyl on palladium", chain("Pd", [2, 1]), "C3H5Pd"],
  ["butadiene on iron", chain("Fe", [2, 1, 2]), "C4H6Fe"],
  ["ethene on platinum", chain("Pt", [2]), "C2H4Pt"],
  ["trans-but-2-ene on platinum", chain("Pt", [2], [[0, -0.7, 0.8], [1, 2.1, 3.8]]), "C4H8Pt"],
  ["but-2-yne on platinum", chain("Pt", [3], [[0, -1.4, 1.4], [1, 2.8, 3.2]]), "C4H6Pt"],
  ["2-methylferrocenecarbaldehyde, drawn flat", planar(false), "C12H12FeO"],
];

describe("a ligand bound to a metal at its middle, as SMILES", () => {
  it.each(KNOWN)("%s: the formula, and one text for both drawings, which reads back to it", (_, drawn, known) => {
    const [lines, middle] = [drawn(false), drawn(true)];
    expect([formulaByHand(lines), formulaByHand(middle)]).toEqual([known, known]);
    expect(smilesToCopy(middle).why).toBeUndefined();
    const text = smilesToCopy(middle);
    expect(text).toEqual(smilesToCopy(lines));
    expect(text.smiles).not.toMatch(/[*.]/);
    expect(formulaByHand(drawnFromSmiles(text.smiles, "flat", true))).toBe(known);
  }, 60_000);

  it("keeps the face of a ring its metal is on: one text by both drawings, the mirror image's another", () => {
    const [lines, middle] = [planar(true)(false), planar(true)(true)];
    const mirrored = { ...middle, atoms: middle.atoms.map((a) => ({ ...a, x: -a.x })) };
    const text = smilesToCopy(middle);
    expect(text).toEqual(smilesToCopy(lines));
    expect(text.left).toEqual([]);
    expect(text.smiles).toMatch(/@/);
    expect(smilesToCopy(mirrored).smiles).not.toBe(text.smiles);
    expect(smilesToCopy(mirrored).smiles.replace(/@/g, "")).toBe(text.smiles.replace(/@/g, ""));
  });

  it("a ring drawn in perspective whose two faces are alike has no mark, by either drawing", () => {
    const one = (middle: boolean) => {
      const m = planar(true)(middle);
      const gone = new Set(m.atoms.filter((a) => a.el === "O" || a.x === 1.6).map((a) => a.id));
      return { atoms: m.atoms.filter((a) => !gone.has(a.id)), bonds: m.bonds.filter((b) => !gone.has(b.a) && !gone.has(b.b)) };
    };
    const text = smilesToCopy(one(true));
    expect(text).toEqual(smilesToCopy(one(false)));
    expect(text.left).toEqual([]);
    expect(text.smiles).not.toMatch(/@/);
    expect(formulaByHand(one(true))).toBe("C11H12Fe");
  });

  it("writes nothing for a bond to some one of a ring's atoms, or to the middle of a ring no metal is on, and says why", () => {
    const ferrocene = sandwich("Fe", CP)(true);
    const oneOf = { ...ferrocene, bonds: ferrocene.bonds.map((b) => (b.endpoints ? { ...b, attach: "any" as const } : b)) };
    const noMetal = { ...ferrocene, atoms: ferrocene.atoms.map((a) => (a.el === "Fe" ? { ...a, el: "O" } : a)) };
    for (const m of [oneOf, noMetal]) {
      expect(smilesToCopy(m).why).toBe(MIDDLE_WHY);
      expect(drawnWritten(m)).toMatchObject({ smiles: "", why: MIDDLE_WHY });
    }
  });
});
