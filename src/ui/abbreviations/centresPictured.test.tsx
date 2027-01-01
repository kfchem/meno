/**
 * The picture of a label of one's own (Settings, *Dictionary*) shows the
 * centres and double bonds its SMILES gives, drawn by what draws the group
 * where it is expanded: read back from the picture, each is as it was given.
 */
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { drawnSmiles as pictured } from "../../lib/chem/abbreviationPlace";
import { readSmiles } from "../../lib/chem/smiles";
import { drawnSmiles } from "../features/Workspace/chem/drawnSmiles";
import { drawnFromSmiles } from "../features/Workspace/chem/testdata/identityCases";
import { identityOfDrawn } from "../features/Workspace/chem/identityOf";
import type { Model } from "../features/Workspace/store/types";
import AbbreviationPicture from "./AbbreviationPicture";

/** The picture as a drawing, its "*" a chlorine: a compound, whose configuration can be read. */
function compound(smiles: string): Model {
  const p = pictured(smiles, 1.5)!;
  return {
    atoms: p.atoms.map((a, i) => ({ ...a, id: i + 1, r: 0.9, ...(a.el === "*" ? { el: "Cl" } : {}) })),
    bonds: p.bonds.map((b, k) => ({ id: 1000 + k, a: b.a1 + 1, b: b.a2 + 1, order: b.order, stereo: b.stereo ?? "none", ...(b.narrow != null ? { narrow: b.narrow + 1 } : {}) })),
  } as Model;
}

/** Which compound a SMILES is, its configuration with it. */
const identityOfText = (smiles: string) => identityOfDrawn(drawnFromSmiles(smiles)).text;

const wedged = (bonds: readonly { stereo?: string }[]) => bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length;

describe("a label's picture, of a group whose centres are given", () => {
  it.each([
    ["3-hydroxypentan-2-yl", "*[C@H](C)[C@@H](O)CC", 2],
    ["the same with its star inside", "CC[C@H](O)[C@H](*)C", 2],
    ["the other hand at one centre", "*[C@@H](C)[C@@H](O)CC", 2],
    ["sec-butyl", "*[C@H](C)CC", 1],
    ["a centre of four groups", "*[C@](F)(C)CC", 2],
    ["a trans double bond", "*C/C=C/C", 0],
    ["a cis one", "*C/C=C\\C", 0],
  ])("%s: read back, it is the one given", (_name, smiles, centres) => {
    const m = compound(smiles);
    expect(wedged(m.bonds)).toBe(centres);
    // (its star a chlorine in the text too)
    expect(identityOfText(drawnSmiles(m))).toBe(identityOfText(smiles.replace("*", "Cl")));
  });

  it("tells the two hands, and cis from trans", () => {
    const text = (s: string) => identityOfText(drawnSmiles(compound(s)));
    expect(text("*[C@H](C)CC")).not.toBe(text("*[C@@H](C)CC"));
    expect(text("*C/C=C/C")).not.toBe(text("*C/C=C\\C"));
  });

  it("has no wedge on the bond to its star, as the group expanded has none on its bond out", () => {
    for (const smiles of ["*[C@H](C)CC", "*[C@](F)(C)CC", "*[C@H](C)[C@@H](O)CC", "*[C@H]1CCCC[C@@H]1C"]) {
      const p = pictured(smiles, 1.5)!;
      const star = readSmiles(smiles).atoms.findIndex((a) => a.el === "*");
      expect(p.bonds.filter((b) => (b.a1 === star || b.a2 === star) && b.stereo), smiles).toEqual([]);
      expect(wedged(p.bonds), smiles).toBeGreaterThan(0);
    }
  });

  it("is in what Settings shows: a wedge drawn, where a group of no given centre has none", () => {
    const svg = (smiles: string) => renderToString(<AbbreviationPicture smiles={smiles} />);
    const shapes = (s: string) => (svg(s).match(/<(polygon|path) /g) ?? []).length;
    expect(svg("*C(C)CC")).toContain("<line ");
    expect(shapes("*[C@](F)(C)CC")).toBeGreaterThan(shapes("*C(F)(C)CC"));
  });
});
