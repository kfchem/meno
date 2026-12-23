/**
 * A ring system with a ring of eight atoms or more in it, drawn flat with its centres marked where a solid would be drawn and the finished
 * flat drawing has nothing at fault (engine.ts `largeRingsOpened`; docs/LAYOUT-2D.md, *A system with a ring of eight or more laid flat*).
 * The known answers: the configuration given, read from the marks alone (`readFromMarks`: neither the layout nor Meno's reader is asked);
 * and which drawings stay solids - the cages read in space, and those whose flat drawing has a bond crossing another.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { forgetLaidOut, layout2D, measureLaidOut, type Layout2D } from "./engine";
import { segmentsCross } from "./geometry";
import type { LayoutInput } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { readFromMarks } from "./testdata/readFromMarks";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";

const BIELSCHOWSKYSIN = "CC1=C[C@]23[C@H]4[C@H]5[C@]2([C@@H](C[C@@H]6[C@@H]([C@]1(O3)O)O[C@@H](C6=C)O)OC(=O)C)C(=O)O[C@H]5C[C@]4(C)O";
const mirrored = (smiles: string) => smiles.replace(/@+/g, (m) => (m === "@" ? "@@" : "@"));

const drawn = (input: LayoutInput) => {
  forgetLaidOut();
  return layout2D(input);
};
const given = (input: LayoutInput) => input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
const inSpace = (d: Layout2D) => d.x.filter((_, a) => d.solid[a] || d.marked?.[a] || d.depth[a] != null).length;
const crossings = ({ bonds }: LayoutInput, d: Layout2D) => {
  const at = (a: number) => ({ x: d.x[a], y: d.y[a] });
  return bonds.flatMap((p, i) =>
    bonds.slice(i + 1).filter((q) => p.a !== q.a && p.a !== q.b && p.b !== q.a && p.b !== q.b && segmentsCross(at(p.a), at(p.b), at(q.a), at(q.b))),
  ).length;
};

describe("a system with a ring of eight or more, laid flat", () => {
  it.each([["as given", BIELSCHOWSKYSIN], ["mirrored", mirrored(BIELSCHOWSKYSIN)]])("bielschowskysin %s: no atom in space, a mark at each of its eleven centres that says what is given, no bond crossing another", (_, smiles) => {
    const input = fromSmiles(smiles);
    const d = drawn(input);
    expect(given(input).length).toBe(11);
    expect(inSpace(d)).toBe(0);
    expect(given(input).filter((a) => !d.wedges.some((w) => w.from === a))).toEqual([]);
    expect(readFromMarks(input, d)).toEqual([]);
    expect(notAsGiven(input, d)).toEqual([]);
    expect(crossings(input, d)).toBe(0);
    expect(measureLaidOut(input, d)).toMatchObject({ overlaps: 0, crossings: 0, misshapenRings: 0 });
  }, measured(3000));

  it("is the same drawing with its atoms in any order", () => {
    const input = fromSmiles(BIELSCHOWSKYSIN);
    const as = asSeen(input, drawn(input));
    for (const seed of SHUFFLE_SEEDS.slice(0, 3)) {
      const s = shuffled(input, seed);
      expect(asSeen(s, drawn(s))).toEqual(as);
    }
  }, measured(8000));

  it("stays a solid where the flat drawing has a bond crossing another: nodusmicin, a ring of ten in it", () => {
    const d = drawn(fromSmiles("C[C@@H]1/C=C(\\[C@]23[C@@H](C[C@H](C(=O)O[C@@H]1[C@@H](C)O)OC)C=C[C@@H]4[C@H]2[C@@H]([C@H]([C@H]([C@@H]4O3)O)C)O)/C"));
    expect(d.solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(2000));

  // (its rings lie flat with nothing at fault, and no bond crosses: in the finished drawing an H drawn at a centre lands on an OH)
  it("stays a solid where something drawn lands on another atom: brachialactone, a ring of eight in it", () => {
    const d = drawn(fromSmiles("[C@H]12C[C@@]3(C)CC[C@H](C(C)C)[C@@H]3C/C=C3/C(=O)O[C@H](C[C@H]31)[C@]2(O)CO"));
    expect(d.solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(1500));

  // (each ring a chair, a boat or an envelope: read in space. Berkeleydione's flat drawing has nothing at fault either; its rings are of
  // six and seven)
  it.each([
    ["cocaine", "COC(=O)[C@H]1[C@@H](OC(=O)c2ccccc2)C[C@@H]2CC[C@H]1N2C"],
    ["quinine", "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O"],
    ["berkeleydione", "[C@@H]12C[C@]3(C)C(=C)[C@@](C(=O)OC)(C(=O)[C@@](C)(O)C3=O)[C@@]1(C)CC=C1C(=C2C)CC(=O)OC1(C)C"],
  ])("a system with no ring of eight or more is a solid as before: %s", (_, smiles) => {
    expect(drawn(fromSmiles(smiles)).solid.filter(Boolean).length).toBeGreaterThan(0);
  }, measured(1500));
});
