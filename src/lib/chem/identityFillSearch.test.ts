import { afterEach, describe, expect, it, vi } from "vitest";
import * as canonical from "./perception/symmetry";
import { fromSmiles } from "../layout/testdata/fromSmiles";
import type { LayoutInput } from "../layout/perceive";
import { identity, identityText } from "./identity";

// Identity's fill (`filledIn`), with what it asks of the canonical search
// changed: the prefilter by the constitution's classes taken away, or a
// search that ran out of steps. Neither can be had from a structure small
// enough to test - the classes tell apart every such group met, and a
// search that runs out on a place runs out on the whole - so it is told so
// here.
const real = await vi.importActual<typeof import("./perception/symmetry")>("./perception/symmetry");
vi.mock("./perception/symmetry", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./perception/symmetry")>();
  return { ...actual, symmetryClasses: vi.fn(actual.symmetryClasses), canonicalWritten: vi.fn(actual.canonicalWritten), canonicalSearched: vi.fn(actual.canonicalSearched) };
});
afterEach(() => {
  vi.mocked(canonical.symmetryClasses).mockImplementation(real.symmetryClasses);
  vi.mocked(canonical.canonicalWritten).mockImplementation(real.canonicalWritten);
  vi.mocked(canonical.canonicalSearched).mockImplementation(real.canonicalSearched);
});

describe("the places that could carry a configuration, tried without the prefilter", () => {
  // (every atom one class: every place tried)
  const noShortcut = () => vi.mocked(canonical.symmetryClasses).mockImplementation((g) => g.atoms.map(() => 0));

  it("are weighed with the unit where it is: 1,3-dichloro-2,4-dimethylcyclobutane, one CHCl drawn and one open", () => {
    // (ring C0-C3: Cl on C0 and C2, methyls on C1 and C3; C0 and both methyls' CH drawn, C2 open. A half turn takes
    // C0 onto C2 and its arms onto each other, but no symmetry keeping C0 does where the methyls are cis)
    const ring = (v0: 1 | -1, v1: 1 | -1, v3: 1 | -1): LayoutInput => ({
      atoms: [
        { el: "C", hs: 1, tetra: { neighbours: [1, 3, 4, -1], volume: v0 } },
        { el: "C", hs: 1, tetra: { neighbours: [0, 2, 6, -1], volume: v1 } },
        { el: "C", hs: 1 },
        { el: "C", hs: 1, tetra: { neighbours: [2, 0, 7, -1], volume: v3 } },
        { el: "Cl", hs: 0 },
        { el: "Cl", hs: 0 },
        { el: "C", hs: 3 },
        { el: "C", hs: 3 },
      ],
      bonds: [
        { a: 0, b: 1, order: 1 },
        { a: 1, b: 2, order: 1 },
        { a: 2, b: 3, order: 1 },
        { a: 3, b: 0, order: 1 },
        { a: 0, b: 4, order: 1 },
        { a: 2, b: 5, order: 1 },
        { a: 1, b: 6, order: 1 },
        { a: 3, b: 7, order: 1 },
      ],
    });
    noShortcut();
    expect(identityText(ring(1, 1, 1))).not.toBe(identityText(ring(-1, 1, 1)));
    expect(identityText(ring(1, 1, -1))).toBe(identityText(ring(-1, 1, -1)));
  });

  it("come out as with it: the shortcut only spares searches", () => {
    const cases = [
      "C[C@H](C)O",
      "C/C(C)=C/CO",
      "C[C@H]1CC[C@@H](C)CC1",
      "C[C@H]1C[C@@H](C)C1",
      "O=C(O)[C@@H](O)[C@H](O)[C@@H](O)C(=O)O",
      "O=C(O)[C@H](O)[C@H](O)[C@@H](O)C(=O)O",
      "C/C=C1/CC[C@@H](C)CC1",
      "C[C@H](C)[C@H](O)[C@@H](C)C",
      "[C@@H]1(Cl)[C@H](Cl)[C@H](Cl)C1Cl",
    ];
    const withIt = cases.map((s) => identityText(fromSmiles(s)));
    noShortcut();
    expect(cases.map((s) => identityText(fromSmiles(s)))).toEqual(withIt);
  });
});

describe("a place whose two senses' searches ran out of steps", () => {
  it("is left as it is where they wrote two texts, and the identity says it may not be the only one", () => {
    // (each search with a centre in it stops short, its text telling the centre's sense apart)
    vi.mocked(canonical.canonicalWritten).mockImplementation((g) =>
      g.atoms.some((a) => a.tetra) ? { text: `${real.canonicalWritten(g).text}|${g.atoms.map((a) => a.tetra?.volume ?? 0).join(",")}`, complete: false } : real.canonicalWritten(g),
    );
    // (cyclohexanol: its alike groups are the ring's two ways round, no groups of their own, so its centre is searched - its
    //  symmetry, which would fill it with no writing, not found)
    vi.mocked(canonical.canonicalSearched).mockImplementation((g) => ({ ...real.canonicalSearched(g), automorphisms: [] }));
    const found = identity(fromSmiles("OC1CCCCC1"));
    expect(found.complete).toBe(false);
    expect(found.text).toBe(real.canonicalWritten(fromSmiles("OC1CCCCC1")).text);
  });
});

describe("a search that ran out", () => {
  it("is said so, with a text that tells the structure in any order of its atoms - one with a centre in an AND or OR group too", () => {
    vi.mocked(canonical.canonicalWritten).mockImplementation((g) => ({ ...real.canonicalWritten(g), complete: false }));
    for (const kind of ["and", "or"] as const) expect(identity({ ...fromSmiles("C[C@H](O)CC"), groups: [{ kind, atoms: [1] }] }).complete).toBe(false);
    // (cis from trans across a ring, whose two ways round each centre are alike)
    const [cis, trans] = ["C[C@H]1CC[C@@H](C)CC1", "C[C@H]1CC[C@H](C)CC1"].map((s) => identity(fromSmiles(s)).cut);
    expect(cis).toMatch(/^cut:/);
    expect(cis).not.toBe(trans);
    // (its text in any order: a racemate's the same whichever hand is drawn, and not that of one or the other)
    const cut = (smiles: string, kind: "and" | "or") => identity({ ...fromSmiles(smiles), groups: [{ kind, atoms: [1] }] }).cut;
    expect(cut("C[C@H](O)CC", "and")).toMatch(/^stereoisomers .*cut:/);
    expect(cut("C[C@@H](O)CC", "and")).toBe(cut("C[C@H](O)CC", "and"));
    expect(cut("C[C@H](O)CC", "or")).not.toBe(cut("C[C@H](O)CC", "and"));
  });
});

describe("every search identity asks for", () => {
  it("is told an alike atom by its first order: the whole structure's, a place's, and a group's written by itself", () => {
    vi.mocked(canonical.canonicalWritten).mockClear();
    vi.mocked(canonical.canonicalSearched).mockClear();
    // (a centre with two alike groups, each written alone; cyclohexanol's, searched; bicyclo[2.2.2]octan-1-ol's bridges, each written alone)
    for (const smiles of ["CCCC(O)(CC)CCC", "OC1CCCCC1", "OC12CCC(CC1)CC2"]) identity(fromSmiles(smiles));
    const asked = [...vi.mocked(canonical.canonicalWritten).mock.calls, ...vi.mocked(canonical.canonicalSearched).mock.calls];
    expect(asked.length).toBeGreaterThan(5);
    expect(asked.filter(([g]) => !g.alikeByFirst)).toEqual([]);
  });
});
