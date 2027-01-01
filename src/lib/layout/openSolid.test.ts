/**
 * A ring system of a structure typed with no configuration at all is drawn flat, never as a solid: not projected whole, not a cage in
 * perspective, not chairs, not by forms (openSolid.ts; docs/LAYOUT-2D.md, *Cages*). A solid is told by depth: an atom drawn with one
 * stands in front of the page or behind it. Known answers, measured on the drawings `layout2D` makes.
 */
import { describe, expect, it } from "vitest";
import { forgetLaidOut, layout2D } from "./engine";
import { formFaults } from "./cageForms";
import { distinctFlats, openFlatFaults, solidStatesOpen } from "./openSolid";
import { perceive } from "./perceive";
import { misreadCentres } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";
import { measured } from "../../testing/timeouts";

const ACONITINE = "CCN1C[C@@]2([C@@H](C[C@@H]([C@@]34[C@@H]2[C@H]([C@@H]([C@H]31)[C@@]5([C@@H]6[C@H]4C[C@@]([C@@H]6OC(=O)C7=CC=CC=C7)([C@H]([C@@H]5O)OC)O)OC(=O)C)OC)OC)O)COC";
const GELSEMINE = "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C6=CC=CC=C6NC5=O)C=C";
const TETRODOTOXIN = "C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O";
const CAMPHOR = "CC1(C2CCC1(C(=O)C2)C)C";
const NORBORNANE = "C1CC2CCC1C2";
const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC";
const GLUCOSE = "OCC1OC(O)C(O)C(O)C1O";
const PAEONIFLORIN = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
const HUPERZINE_A = "C/C=C/1\\[C@@H]2CC3=C([C@]1(CC(=C2)C)N)C=CC(=O)N3";
const PICROTOXININ = "CC(=C)[C@@H]1[C@@H]2[C@@H]3[C@@]4([C@]([C@H]1C(=O)O2)(C[C@@H]5[C@]4(O5)C(=O)O3)O)C";
const CAMPHOR_GIVEN = "CC1(C)[C@@H]2CC[C@@]1(C)C(=O)C2";
const SCOPOLAMINE = "CN1[C@@H]2C[C@H](C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)c4ccccc4";
/** Whether `smiles` is drawn with a ring system seen in space. */
const inSpace = (smiles: string) => layout2D(fromSmiles(smiles)).solid.some(Boolean);
/** `smiles` with every centre's configuration taken out. */
const open = (smiles: string) => smiles.replace(/@+/g, "");

/** The atoms `smiles` is drawn with a depth, the first `count` of them (all where not given). */
function deep(smiles: string, count?: number): number {
  forgetLaidOut();
  const out = layout2D(fromSmiles(smiles));
  return out.depth.slice(0, count ?? out.depth.length).filter((d) => d != null).length;
}

describe("a structure typed with no configuration: its systems drawn flat", () => {
  it("aconitine, gelsemine and tetrodotoxin typed without their centres: no atom with a depth, no wedge", () => {
    for (const smiles of [ACONITINE, GELSEMINE, TETRODOTOXIN]) {
      forgetLaidOut();
      const out = layout2D(fromSmiles(open(smiles)));
      expect([out.depth.filter((d) => d != null).length, out.wedges.length], smiles).toEqual([0, 0]);
    }
  }, 60000);

  it("with their centres given, each keeps its solid: aconitine 40 atoms with a depth, gelsemine 23, tetrodotoxin 21", () => {
    expect([deep(ACONITINE), deep(GELSEMINE), deep(TETRODOTOXIN)]).toEqual([40, 23, 21]);
  }, measured(10_000));

  it("aconitine with one centre left unmarked, or with only one marked, keeps its solid: some configuration is given", () => {
    expect(deep(ACONITINE.replace("[C@@]2", "[C]2"))).toBe(40);
    expect(deep(open(ACONITINE).replace("[C]2", "[C@@]2"))).toBe(29);
  }, 60000);

  it("aconitine with its centres open and an axis given - its N-ethyl a buta-1,2-dienyl - keeps its solid", () => {
    expect(deep(open(ACONITINE).replace(/^CCN1/, "CC=[C@]=CN1"))).toBe(29);
  }, 60000);

  it("aconitine typed without its centres beside an amino acid given as L: the aconitine is still drawn flat", () => {
    expect(deep(`${open(ACONITINE)}.C[C@H](N)C(=O)O`, 46)).toBe(0);
  }, 60000);

  it("a lone cage is drawn as its solid where every centre in it is given, or none can be: camphor, cocaine, scopolamine; norbornane, adamantane, cubane, tropinone", () => {
    const TROPINONE = "CN1C2CCC1CC(=O)C2";
    expect([CAMPHOR_GIVEN, COCAINE, SCOPOLAMINE, NORBORNANE, "C1C2CC3CC1CC(C2)C3", "C12C3C4C1C5C2C3C45", TROPINONE].map(inSpace)).toEqual([true, true, true, true, true, true, true]);
  }, measured(2_000));

  it.each([
    ["camphor", CAMPHOR],
    ["cocaine", open(COCAINE)],
    ["tropine", "CN1C2CCC1CC(O)C2"],
    ["alpha-pinene", "CC1=CCC2CC1C2(C)C"],
    ["bicyclo[2.2.1]heptan-2-ol", "OC1CC2CCC1C2"],
    ["scopolamine", open(SCOPOLAMINE)],
    // (some of the cage's centres given and one open, and one given that is not the cage's)
    ["borneol, its alcohol's centre open", "CC1(C)[C@@H]2CC[C@@]1(C)C(O)C2"],
    ["cocaine, its ester's centre open", "CN1[C@H]2CC[C@@H]1C([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC"],
    ["scopolamine, its acid's centre given alone", "CN1C2CC(CC1C3C2O3)OC(=O)[C@H](CO)c4ccccc4"],
  ])("a lone cage with a centre left open is drawn flat, what is given read back as given: %s", (_, smiles) => {
    expect(inSpace(smiles)).toBe(false);
    const input = fromSmiles(smiles);
    const mol = perceive(input);
    const out = layout2D(input);
    expect(misreadCentres(input, out)).toEqual([]);
    // (no atom, label or bond of it on something not its own: scopolamine's methyl lay on the carbon across its ring)
    const at = new Map(input.atoms.map((_, a) => [a, { x: out.x[a], y: out.y[a] }]));
    expect(openFlatFaults(mol, mol.pieces[0], at, mol.systems[0].atoms).faults).toBe(0);
  }, measured(1_100));

  it("an open cage with no flat drawing that reads keeps its solid: epibatidine, its NH on the bonds of the ring round it", () => {
    expect(inSpace("Clc1ccc(cn1)C1CC2CCC1N2")).toBe(true);
  });

  it("glucose typed without its centres stays flat, no chair", () => {
    expect(deep(GLUCOSE)).toBe(0);
  });

  it("a system with no centre at all is not asked: bicyclo[2.2.2]octane and adamantane", () => {
    for (const smiles of ["C1CC2CCC1CC2", "C1C2CC3CC1CC(C2)C3"]) {
      const mol = perceive(fromSmiles(smiles));
      expect(solidStatesOpen(mol, mol.systems[0]), smiles).toBe(false);
    }
  });
});

/**
 * How a drawing reads, bond length 1: each label - a heteroatom's, a box 0.5 across and 0.56 high round it - met by a bond not its own;
 * an atom within a tenth of a bond of a bond not its own; and how many bonds cross.
 */
function readsOf(smiles: string): { labelOnBond: string[]; atomOnBond: string[]; crossings: number; depth: number } {
  forgetLaidOut();
  const input = fromSmiles(smiles);
  const out = layout2D(input);
  const P = (i: number) => ({ x: out.x[i], y: out.y[i] });
  const bonds = input.bonds.map(({ a, b }) => [a, b] as const);
  const meetsBox = (p: number, q: number, c: number) => {
    for (let k = 0; k <= 200; k++) {
      const t = k / 200;
      const x = P(p).x + (P(q).x - P(p).x) * t;
      const y = P(p).y + (P(q).y - P(p).y) * t;
      if (Math.abs(x - P(c).x) < 0.25 && Math.abs(y - P(c).y) < 0.28) return true;
    }
    return false;
  };
  const toBond = (c: number, p: number, q: number) => {
    const vx = P(q).x - P(p).x;
    const vy = P(q).y - P(p).y;
    const t = Math.max(0, Math.min(1, ((P(c).x - P(p).x) * vx + (P(c).y - P(p).y) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(P(c).x - P(p).x - t * vx, P(c).y - P(p).y - t * vy);
  };
  const crosses = (a: readonly [number, number], b: readonly [number, number]) => {
    const side = (p: number, q: number, r: number) => (P(q).x - P(p).x) * (P(r).y - P(p).y) - (P(q).y - P(p).y) * (P(r).x - P(p).x);
    return side(a[0], a[1], b[0]) * side(a[0], a[1], b[1]) < -1e-9 && side(b[0], b[1], a[0]) * side(b[0], b[1], a[1]) < -1e-9;
  };
  const labelOnBond: string[] = [];
  const atomOnBond: string[] = [];
  input.atoms.forEach((atom, c) => {
    for (const [p, q] of bonds) {
      if (p === c || q === c) continue;
      if (atom.el !== "C" && meetsBox(p, q, c)) labelOnBond.push(`${atom.el}${c} on ${p}-${q}`);
      if (toBond(c, p, q) < 0.1) atomOnBond.push(`${c} on ${p}-${q}`);
    }
  });
  let crossings = 0;
  bonds.forEach((a, i) => bonds.slice(i + 1).forEach((b) => (crossings += a.some((v) => b.includes(v)) ? 0 : Number(crosses(a, b)))));
  return { labelOnBond, atomOnBond, crossings, depth: out.depth.filter((d) => d != null).length };
}

describe("its flat drawing: of those it has, one with no label on a bond and no atom on a bond, and of those the fewest crossings", () => {
  it.each([
    ["aconitine", 3, ACONITINE],
    ["gelsemine", 2, GELSEMINE],
    ["paeoniflorin", 3, PAEONIFLORIN],
    ["huperzine A", 1, HUPERZINE_A],
    ["picrotoxinin", 1, PICROTOXININ],
  ])("%s typed without its centres: every label clear, no atom on a bond, %i bonds crossing, plain", (_, crossings, smiles) => {
    expect(readsOf(open(smiles))).toEqual({ labelOnBond: [], atomOnBond: [], crossings, depth: 0 });
  }, 60000);

  // (tetrodotoxin's ring system has no flat drawing among those the layout makes without an atom on a bond or a label on one)
  it.fails("tetrodotoxin typed without its centres: no atom on a bond", () => {
    expect(readsOf(open(TETRODOTOXIN)).atomOnBond).toEqual([]);
  }, 60000);
});

describe("a system's flat drawings, each once", () => {
  it("one turned a quarter and one mirrored kept as the first; one with an atom moved kept apart", () => {
    const first = new Map([[0, { x: 0, y: 0 }], [1, { x: 1, y: 0 }], [2, { x: 0.5, y: 0.8 }]]);
    const turned = new Map([[0, { x: 2, y: 2 }], [1, { x: 2, y: 3 }], [2, { x: 1.2, y: 2.5 }]]);
    const mirrored = new Map([[0, { x: 0, y: 0 }], [1, { x: 1, y: 0 }], [2, { x: 0.5, y: -0.8 }]]);
    const moved = new Map([[0, { x: 0, y: 0 }], [1, { x: 1, y: 0 }], [2, { x: 0.5, y: 0.9 }]]);
    const out = distinctFlats([first, turned, mirrored, moved], [0, 1, 2]);
    expect(out).toEqual([first, moved]);
  });
});

describe("a flat drawing's faults: a crossing counted, never a fault", () => {
  it("1,2-dimethylcyclohexane, its two methyls' bonds laid across each other: no fault, one bond crossing", () => {
    const mol = perceive(fromSmiles("CC1CCCCC1C"));
    const ring = [1, 2, 3, 4, 5, 6];
    const pos = new Map(ring.map((a, k) => [a, { x: Math.cos(Math.PI - (k * Math.PI) / 3), y: Math.sin(Math.PI - (k * Math.PI) / 3) }]));
    pos.set(0, { x: -1.3, y: -1.6 });
    pos.set(7, { x: -1.9, y: -0.5 });
    const all = [0, ...ring, 7];
    // (by the forms' own measure the crossing is a fault - two groups' bonds across each other - and counted)
    expect(formFaults(mol, all, pos, ring).faults.map((f) => f.kind)).toEqual(["group's bond across another group's"]);
    expect(openFlatFaults(mol, all, pos, ring)).toEqual({ faults: 0, crossings: 1 });
  });
});
