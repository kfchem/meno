import { describe, expect, it } from "vitest";
import { labelBox, labelSetOf, layoutMolecule, segmentMeetsBox, type TextItem } from "../../../../lib/chem/layout2d";
import { factsOf } from "../../../../lib/chem/perception/facts";
import { insidePolygon } from "../../../../lib/layout/geometry";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { drawnLocants } from "../utils/drawnNumbers";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "../layoutOptions";
import { smilesMadeDrawn } from "./fromSmiles";

// Where the numbers of a ring's atoms stand, on molecules as Meno draws them: round the ring, outside it - 1-tetralone's 4 beside its
// 4a as its 5 is, not inside the ring, where it would read as the ring's own or as the atom's across it.

/** `smiles` as Meno draws it with its locants shown: which of them stand inside a ring of their own atom's, whether any lies on a bond, a label or another number, and how far each is from its atom and from the nearest other. */
async function numbered(smiles: string) {
  const m = await smilesMadeDrawn(smiles);
  const locants = drawnLocants(m);
  const atoms = m.atoms.map((a) => ({ ...layoutAtomOf(a), ...(locants.has(a.id) ? { numberText: locants.get(a.id)! } : {}) }));
  const bonds = layoutBonds(m.bonds, new Map(m.atoms.map((a, i) => [a.id, i])));
  const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
  const laid = layoutMolecule(atoms, bonds, opts, 40);
  const { rings, ringsAt } = factsOf({ atoms: atoms.map((a) => ({ el: a.el })), bonds: bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) });
  const name = (n: { base: string; sup?: string }) => n.base + (n.sup ?? "");
  const box = (t: TextItem) => {
    const b = labelBox(t, t.fontPx, labelSetOf(opts));
    return { minX: t.x - b.left, maxX: t.x + b.right, minY: t.y - b.bottom, maxY: t.y + b.top };
  };
  const notes = laid.texts.filter((t) => t.beside && t.atom == null);
  const out = atoms.flatMap((a, i) => {
    if (!a.numberText) return [];
    const near = notes.filter((t) => t.text === name(a.numberText!)).sort((s, t) => Math.hypot(s.x - a.x, s.y - a.y) - Math.hypot(t.x - a.x, t.y - a.y))[0];
    const far = (q: { x: number; y: number }) => Math.hypot(near.x - q.x, near.y - q.y);
    return [{
      name: name(a.numberText),
      inside: ringsAt[i].some((k) => insidePolygon(near, rings[k].map((j) => atoms[j]))),
      on: [
        ...laid.lines.filter((l) => segmentMeetsBox({ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }, box(near))).map(() => "a bond"),
        ...laid.texts.filter((t) => t !== near && box(t).minX < box(near).maxX && box(near).minX < box(t).maxX && box(t).minY < box(near).maxY && box(near).minY < box(t).maxY).map((t) => t.text),
      ],
      own: far(a) < Math.min(...atoms.filter((q) => q !== a).map(far)),
    }];
  });
  return { all: out.map((n) => n.name), inside: out.filter((n) => n.inside).map((n) => n.name), on: out.filter((n) => n.on.length).map((n) => `${n.name} on ${n.on}`), strays: out.filter((n) => !n.own).map((n) => n.name) };
}

describe("a ring's numbers", () => {
  it.each([
    ["1-tetralone", "O=C1CCCc2ccccc21"],
    ["indole", "c1ccc2[nH]ccc2c1"],
    ["purine", "c1ncc2nc[nH]c2n1"],
    ["naphthalene", "c1ccc2ccccc2c1"],
    ["phenanthrene", "c1ccc2c(c1)ccc1ccccc12"],
    ["a spiro atom: spiro[4.5]decane", "C1CCC2(C1)CCCCC2"],
    ["substituted atoms: 2-chloro-4-methylaniline", "Cc1ccc(N)c(Cl)c1"],
    ["a large ring with corners turned in: cyclotetradecane", "C1CCCCCCCCCCCCC1"],
    ["cyclododecanone", "O=C1CCCCCCCCCCC1"],
  ])("stand outside it, on nothing, nearest their own atoms: %s", async (_, smiles) => {
    const n = await numbered(smiles);
    expect(n.all.length).toBeGreaterThan(5);
    expect(n).toMatchObject({ inside: [], on: [], strays: [] });
  });

  it("go inside only where the outside is taken: testosterone's 10 and 13 by their methyls, 14 by its hydrogen", async () => {
    const n = await numbered("C[C@]12CC[C@H]3[C@@H](CCC4=CC(=O)CC[C@]34C)[C@@H]1CC[C@@H]2O");
    expect(n).toMatchObject({ on: [], strays: [] });
    expect(n.inside.sort()).toEqual(["10", "13", "14"]);
  });

  it("stand on nothing in a bridged ring, whose atoms are on two rings and more: norbornane, camphor, adamantane", async () => {
    for (const smiles of ["C1CC2CCC1C2", "CC1(C)C2CCC1(C)C(=O)C2", "C1C2CC3CC1CC(C2)C3"]) expect(await numbered(smiles), smiles).toMatchObject({ on: [], strays: [] });
  });

  it("stand on nothing where three rings meet: pyrene's 10b and 10c", async () => {
    expect(await numbered("c1cc2ccc3cccc4ccc(c1)c2c34")).toMatchObject({ on: [], strays: [] });
  });
});
