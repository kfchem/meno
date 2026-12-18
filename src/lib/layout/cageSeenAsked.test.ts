import { describe, expect, it, vi } from "vitest";
import { layout2D, layout2DWithoutForms } from "./engine";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";
import { seenDrawings } from "./cageSeen";

// (the search for a seen drawing, counted: what a drawing that stays as it was must not pay for)
vi.mock("./cageSeen", async (original) => {
  const real = await original<typeof import("./cageSeen")>();
  return { ...real, seenDrawings: vi.fn(real.seenDrawings) };
});

// (a flat drawing kept, with a bridge across it: five of them)
const FLAT_KEPT = [
  "CN1CC[C@]23c4c5ccc(O)c4O[C@H]2[C@@H](O)C=C[C@H]3[C@H]1C5",
  "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC",
  "C[C@@]12[C@H](C=C[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
  "C/C=C/1\\[C@@H]2CC3=C([C@]1(CC(=C2)C)N)C=CC(=O)N3",
  "CC(=C)[C@@H]1[C@@H]2[C@@H]3[C@@]4([C@]([C@H]1C(=O)O2)(C[C@@H]5[C@]4(O5)C(=O)O3)O)C",
];
// (a three-ring across a norbornane: its first drawing is from its solid, one pair of bonds crossing)
const THREE_ON_CAGE = "CC1(C)C2CC3C1(C)C3C2";
// (three benzene rings on a bicyclo[2.2.2]octane: its first drawing is from its solid, bonds crossing, rings fused onto its cage)
const PADDLE = "c1ccc2c(c1)C1c3ccccc3C2c2ccccc12";
// (a lone cage, and a cage drawn by its chairs)
const NEVER = ["CC1(C)C2CCC1(C)C(=O)C2", "C1C2CC3CC1CC(C2)C3"];

describe("when a drawing as the solid is seen is looked for", () => {
  it.each(FLAT_KEPT)("not where a flat drawing is kept: %s", (smiles) => {
    vi.mocked(seenDrawings).mockClear();
    layout2D(fromSmiles(smiles));
    expect(seenDrawings).not.toHaveBeenCalled();
  }, measured(1500));

  it.each(NEVER)("not for a lone cage: %s", (smiles) => {
    vi.mocked(seenDrawings).mockClear();
    layout2D(fromSmiles(smiles));
    expect(seenDrawings).not.toHaveBeenCalled();
  }, measured(1500));

  it("not for a system too large to be seen as one solid, drawn as it was", () => {
    // (the same cage, one of its rings a naphthalene's: 24 atoms)
    const g = fromSmiles("c1ccc2c(c1)C1c3ccccc3C2c2cc3ccccc3cc12");
    vi.mocked(seenDrawings).mockClear();
    const out = layout2D(g);
    expect(seenDrawings).not.toHaveBeenCalled();
    expect(out).toEqual(layout2DWithoutForms(g));
  }, measured(1500));

  it("not where a ring is fused onto the cage: it keeps its regular polygon", () => {
    vi.mocked(seenDrawings).mockClear();
    layout2D(fromSmiles(PADDLE));
    expect(seenDrawings).not.toHaveBeenCalled();
  }, measured(1500));

  it("where the first drawing is from the solid with bonds crossing, once, and only for fewer crossings than it has", () => {
    vi.mocked(seenDrawings).mockClear();
    layout2D(fromSmiles(THREE_ON_CAGE));
    expect(seenDrawings).toHaveBeenCalledTimes(1);
    expect(vi.mocked(seenDrawings).mock.calls[0][6]).toBe(1);
  }, measured(1500));
});
