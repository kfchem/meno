import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import molecules from "../../../scripts/layout/molecules.json";
import { bridgeheadsWith, formFaults, widerReading } from "./cageForms";
import { faultsWritten, layout2D, layout2DWithoutTurningOff, layout2DWithoutWiderReading, type Layout2D } from "./engine";
import { LABEL_CLEARANCE, landingOf, LANDS_WITHIN } from "./labelsRead";
import { perceive, type LayoutInput } from "./perceive";
import { misreadCentres } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";

// The room a cage gives what hangs from it (docs/LAYOUT-2D.md, *Room for a cage's groups and labels*): a group whose label lies on a bond
// turned off it, the cage as it was; and where the cage itself is drawn with a fault, its forms read more widely - a bridgehead shown by
// its partner, labels one above the other, a group turned to stand clear - only where the finished drawing then has fewer faults.

const TETRODOTOXIN = molecules.molecules.find((m) => m.name === "Tetrodotoxin")!.smiles;
const METHYLLYCACONITINE =
  "CCN1C[C@@]2(CC[C@@H]([C@@]34[C@@H]2[C@@H]([C@@]([C@H]31)([C@]5(C[C@@H]([C@H]6C[C@@H]4[C@@H]5[C@H]6OC)OC)O)O)OC)OC)COC(=O)c7ccccc7N8C(=O)C[C@H](C)C8=O";
// (tetrodotoxin's lactone form)
const LACTONE = "C([C@@]1([C@H](O)[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1OC(=O)[C@H]4O)O)N)O)O)O";
// (aconine, C17 with no configuration given, its CH2OMe written as a label: "At" stands for it)
const ACONINE = "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H](C31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6O)([C@H]([C@@H]5O)OC)O)O)OC)OC)O)[At]";
// (hederacine A, its H on the bridgehead written on it)
const HEDERACINE = "[C@H]12C/C(=C(\\C)C(=O)O)[C@](O)(C[C@]3(C)[C@H](N)CC[C@@]31C)N2C";

/** The labels of a drawing a bond comes nearer to than `within`, or another label, as the page writes them, each by its atom. */
const tight = (input: LayoutInput, out: Layout2D, within = LABEL_CLEARANCE): string[] => {
  const mol = perceive(input);
  const lengths = input.bonds.map(({ a, b }) => Math.hypot(out.x[a] - out.x[b], out.y[a] - out.y[b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  return [
    ...landingOf(
      input.atoms.map((a, i) => ({ el: a.el, hs: mol.hs[i], charge: mol.charge[i] })),
      input.bonds.map(({ a, b, order }) => ({ a, b, order })),
      (i) => ({ x: out.x[i] / L, y: out.y[i] / L }),
      { wedges: out.wedges, hydrogens: out.hydrogens.map((h) => ({ on: h.on, at: { x: h.at.x / L, y: h.at.y / L } })) },
      out.reads,
      within,
      undefined,
      within,
    ),
  ].sort();
};

describe("the bridgeheads of a bicycle", () => {
  const tied = (smiles: string, a: number) => {
    const mol = perceive(fromSmiles(smiles));
    return bridgeheadsWith(mol, mol.systems[mol.systemOf[a]], a);
  };
  it("say each other's configuration in a small one: norbornane, bicyclo[2.2.2]octane, bicyclo[3.3.1]nonane", () => {
    expect(tied("C1CC2CCC1C2", 2)).toEqual([5]);
    expect(tied("C1CC2CCC1C2", 5)).toEqual([2]);
    expect(tied("C1CC2CCC1CC2", 2)).toEqual([5]);
    expect(tied("C1CC2CCCC(C1)C2", 2)).toEqual([6]);
  });
  it("and not in one whose ring round the two larger bridges is of ten, nor at a fusion, nor at an atom that is no bridgehead", () => {
    expect(tied("C1CCC2CCCCC1C2", 3)).toEqual([]);
    expect(tied("C1CCC2CCCCC2C1", 3)).toEqual([]);
    expect(tied("C1CC2CCC1C2", 0)).toEqual([]);
  });
});

describe("a cage's labels, read more widely", () => {
  const wide = <T>(f: () => T): T => {
    widerReading.on = true;
    try {
      return f();
    } finally {
      widerReading.on = false;
    }
  };
  // (cyclohexane-1,2-diol, its ring out of the way, its two OH put where the test says)
  const mol = perceive(fromSmiles("OC1CCCCC1O"));
  const ring = [1, 2, 3, 4, 5, 6];
  const kinds = (dx: number, dy: number) => {
    const pos = new Map(ring.map((a, k) => [a, { x: -4 + Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3) }]));
    pos.set(0, { x: 0, y: 0 });
    pos.set(7, { x: dx, y: dy });
    return formFaults(mol, [0, 7], pos, []).faults.map((f) => f.kind);
  };
  it("stand apart one above the other once they do not touch; side by side they still need a quarter of a bond", () => {
    // (0.72 of a bond up, their letters 0.12 to 0.18 apart)
    expect(kinds(0, 0.72)).toEqual(["labels too near to read apart"]);
    expect(wide(() => kinds(0, 0.72))).toEqual([]);
    expect(wide(() => kinds(0, 0.6))).toEqual(["label on a label"]);
    expect(kinds(1.07, 0)).toEqual(["labels too near to read apart"]);
    expect(wide(() => kinds(1.07, 0))).toEqual(["labels too near to read apart"]);
  });
  it("an NH2 is as wide as it is written, its 2 with it", () => {
    // (a bond upright 0.85 of a bond to the right of the N, past the H of an NH and through the 2 of an NH2)
    const through = (smiles: string) => {
      const m = perceive(fromSmiles(smiles));
      const pos = new Map([
        [0, { x: 0, y: 0 }],
        [1, { x: -1, y: 0 }],
        [2, { x: 0.85, y: -0.5 }],
        [3, { x: 0.85, y: 0.5 }],
      ]);
      return formFaults(m, [0, 1, 2, 3], pos, []).faults.map((f) => f.kind);
    };
    expect(through("OC.CC")).toEqual([]);
    expect(through("NC.CC")).toEqual(["label on a bond"]);
  });
});

describe("the faults of a finished drawing, as it is written", () => {
  it("count a label tight against another, though the two do not touch", () => {
    // (two methanols end to end, OH and HO facing each other, their O's `d` bonds apart)
    const input = fromSmiles("CO.CO");
    const facing = (d: number): Layout2D => ({ ...layout2D(input), x: [-1, 0, d + 1, d], y: [0, 0, 0, 0] });
    const touching = (d: number) =>
      landingOf(
        input.atoms.map((a) => ({ el: a.el, hs: a.hs })),
        input.bonds.map(({ a, b, order }) => ({ a, b, order })),
        (i) => ({ x: facing(d).x[i], y: 0 }),
        { wedges: [], hydrogens: [] },
      ).size;
    expect(faultsWritten(input, facing(2))).toEqual({ unread: 0, skeleton: 0, labels: 0 });
    expect(touching(1.42)).toBe(0);
    expect(faultsWritten(input, facing(1.42))).toEqual({ unread: 0, skeleton: 0, labels: 1 });
  });
});

describe("a group off a cage whose label lies on a bond", () => {
  /** The atoms not where they stand with no group turned, each with how far its bond was turned, in degrees, and its length by what it was. */
  const turned = (input: LayoutInput, out: Layout2D, was: Layout2D) =>
    input.atoms.flatMap((_, a) => {
      if (out.x[a] === was.x[a] && out.y[a] === was.y[a]) return [];
      const about = input.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : []))[0];
      const bond = (d: Layout2D) => ({ x: d.x[a] - d.x[about], y: d.y[a] - d.y[about] });
      const [p, q] = [bond(was), bond(out)];
      return [{ a, by: Math.round((Math.atan2(p.x * q.y - p.y * q.x, p.x * q.x + p.y * q.y) * 180) / Math.PI), long: Math.round((100 * Math.hypot(q.x, q.y)) / Math.hypot(p.x, p.y)) / 100 }];
    });

  it("tetrodotoxin: its OH behind is turned off the ring bond in front, a label's room on either side; the cage and its marks as they were", () => {
    const input = fromSmiles(TETRODOTOXIN);
    const [was, out] = [layout2DWithoutTurningOff(input), layout2D(input)];
    expect(tight(input, was, LANDS_WITHIN)).toEqual(["17/13-8"]);
    expect(turned(input, out, was)).toEqual([{ a: 17, by: 21, long: 0.95 }]);
    expect(tight(input, out)).toEqual([]);
    expect(out.wedges.map((w) => `${w.from} ${w.stereo}`)).toEqual(["13 up"]);
    expect(out.hydrogens).toEqual([]);
    expect(misreadCentres(input, out)).toEqual([]);
  }, measured(6000));

  it("its lactone: two OH one on the other each turned off, the one behind first; the one in front, with less room than a label's, to where it has the most", () => {
    const input = fromSmiles(LACTONE);
    const [was, out] = [layout2DWithoutTurningOff(input), layout2D(input)];
    expect(tight(input, was, LANDS_WITHIN)).toEqual(["17/15-9", "17~3", "3/10-17"]);
    expect(turned(input, out, was)).toEqual([
      { a: 3, by: -15, long: 1 },
      { a: 17, by: 15, long: 1 },
    ]);
    expect(tight(input, out, LANDS_WITHIN)).toEqual([]);
    expect(tight(input, out)).toEqual(["17/15-9"]);
    expect(misreadCentres(input, out)).toEqual([]);
  }, measured(6000));
});

describe("a cage's forms read more widely", () => {
  it("draw methyllycaconitine as aconitine is drawn: no label tight, no centre misread, the OH's on C7 and C8 clear of every other atom", () => {
    const input = fromSmiles(METHYLLYCACONITINE);
    const out = layout2D(input);
    // (the methyl of its succinimide on the fourth)
    expect(out.wedges.length).toBe(4);
    expect(out.hydrogens).toEqual([]);
    expect(tight(input, out)).toEqual([]);
    expect(misreadCentres(input, out)).toEqual([]);
    // (the OH on C7 and the OH on C8, each turned about its carbon: three quarters of a bond or more from every atom but its own - C8's
    // stood half a bond from C15 without that room asked for)
    for (const [c, oh] of [[11, 26], [13, 25]]) {
      expect(input.bonds.some(({ a, b }) => a === c && b === oh)).toBe(true);
      const near = Math.min(...input.atoms.flatMap((_, a) => (a === c || a === oh ? [] : [Math.hypot(out.x[oh] - out.x[a], out.y[oh] - out.y[a])])));
      expect(near).toBeGreaterThanOrEqual(0.75 - 1e-6);
    }
  }, measured(20_000));

  it("draw aconine so too, which was flat with bonds of its cage across others: fewer faults, if one is left", () => {
    const typed = fromSmiles(ACONINE);
    const input = { ...typed, atoms: typed.atoms.map((a) => (a.el === "At" ? { ...a, el: "MOM", hs: 0 } : a)) };
    const [was, out] = [layout2DWithoutWiderReading(input), layout2D(input)];
    expect(was.solid.some(Boolean)).toBe(false);
    expect(was.hydrogens.length).toBeGreaterThan(0);
    expect(out.solid.some(Boolean)).toBe(true);
    expect(out.hydrogens).toEqual([]);
    expect(out.wedges.length).toBe(4);
    expect(misreadCentres(input, out)).toEqual([]);
  }, measured(12_000));

  it("leave hederacine A as it is: drawn so, its OH would stand tight by the methyl on its N, one fault for one", () => {
    const input = fromSmiles(HEDERACINE);
    const out = layout2D(input);
    expect(out).toEqual(layout2DWithoutWiderReading(input));
    expect(tight(input, out)).toEqual([]);
  }, measured(8000));
});
