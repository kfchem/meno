import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import heldout from "../../../scripts/layout/heldout.json";
import { symmetryOrbits } from "./canonical";
import { layout2D, partsAlike } from "./engine";
import { perceive } from "./perceive";
import { notAsGiven } from "./readBack";
import { fromSmiles } from "./testdata/fromSmiles";

const laid = (smiles: string) => {
  const input = fromSmiles(smiles);
  return { input, out: layout2D(input) };
};

/** How far each heavy atom's image lands from the nearest heavy atom of its own element, at most, under `map`. */
function offUnder(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>, map: (x: number, y: number) => [number, number]): number {
  const heavy = input.atoms.map((a, i) => ({ el: a.el, i })).filter((a) => a.el !== "H");
  let worst = 0;
  for (const { el, i } of heavy) {
    const [x, y] = map(out.x[i], out.y[i]);
    const nearest = Math.min(...heavy.filter((b) => b.el === el).map(({ i: j }) => Math.hypot(out.x[j] - x, out.y[j] - y)));
    worst = Math.max(worst, nearest);
  }
  return worst;
}

/** The drawing's mirror in the line through the middle of `a` and `b`, square to the line between them. */
function mirrorBetween(out: ReturnType<typeof layout2D>, a: number, b: number): (x: number, y: number) => [number, number] {
  const [mx, my] = [(out.x[a] + out.x[b]) / 2, (out.y[a] + out.y[b]) / 2];
  const len = Math.hypot(out.x[b] - out.x[a], out.y[b] - out.y[a]);
  const [ux, uy] = [(out.x[b] - out.x[a]) / len, (out.y[b] - out.y[a]) / len];
  return (x, y) => {
    const t = (x - mx) * ux + (y - my) * uy;
    return [x - 2 * t * ux, y - 2 * t * uy];
  };
}

// two L-valine methyl esters on a dibenzofuran's 4 and 6 by their amides: two parts alike, configurations and all; and one of
// them D
const ALIKE = "CC(C)[C@H](NC(=O)c1cccc2c1oc1c(C(=O)N[C@@H](C(C)C)C(=O)OC)cccc12)C(=O)OC";
const UNALIKE = "CC(C)[C@H](NC(=O)c1cccc2c1oc1c(C(=O)N[C@H](C(C)C)C(=O)OC)cccc12)C(=O)OC";
// (the two amide carbons: each with a double bond and a bond to an N)
const amideCarbons = (smiles: string) => {
  const input = fromSmiles(smiles);
  const carbonyls = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el === "C" && input.bonds.some((b) => (b.a === i || b.b === i) && b.order === 2) && input.bonds.some((b) => (b.a === i || b.b === i) && input.atoms[b.a === i ? b.b : b.a].el === "N"));
  return carbonyls;
};

describe("a molecule of two parts alike, drawn so its symmetry is plain", () => {
  it("draws the two parts as each other's mirror image, the mirror the ring's own", () => {
    const { input, out } = laid(ALIKE);
    const [a, b] = amideCarbons(ALIKE);
    expect(offUnder(input, out, mirrorBetween(out, a, b))).toBeLessThan(0.05);
  });

  it("states every configuration as given on the mirrored part: its wedges chosen from the configuration, not copied", () => {
    for (const s of [ALIKE, UNALIKE]) {
      const { input, out } = laid(s);
      expect(notAsGiven(input, out), s).toEqual([]);
    }
  });

  it("takes two parts that differ only in a configuration as unlike, and leaves them as drawn", () => {
    const alike = perceive(fromSmiles(ALIKE));
    const unalike = perceive(fromSmiles(UNALIKE));
    const all = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(partsAlike(alike, all(alike.n))?.atoms.map((p) => p.filter((a) => alike.el[a] !== "H").length)).toEqual([11, 11]);
    expect(partsAlike(unalike, all(unalike.n))).toBeNull();
  });
});

describe("a large ring the same all round, drawn so", () => {
  it("draws a cyclic hexapeptide of three alike repeats the same at each third of a turn", () => {
    const s = "O=C1N[C@@H](Cc2ccccc2)C(=O)NCC(=O)N[C@@H](Cc2ccccc2)C(=O)NCC(=O)N[C@@H](Cc2ccccc2)C(=O)NC1";
    const { input, out } = laid(s);
    // (the middle of all its heavy atoms: where a turn that takes the drawing onto itself turns it about)
    const heavy = input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H");
    const cx = heavy.reduce((t, i) => t + out.x[i], 0) / heavy.length;
    const cy = heavy.reduce((t, i) => t + out.y[i], 0) / heavy.length;
    const turn = (x: number, y: number): [number, number] => {
      const [c, sn] = [Math.cos((2 * Math.PI) / 3), Math.sin((2 * Math.PI) / 3)];
      return [cx + (x - cx) * c - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * c];
    };
    expect(offUnder(input, out, turn)).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);
});

const smilesOf = (name: string) => [...benchmark.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

type Pt = { x: number; y: number };

/** How far, as an RMS in bond lengths, `b` is from `a` taken by the best turn and shift - or, `mirrored`, mirror, turn and shift. */
function fitOff(a0: readonly Pt[], b: readonly Pt[], mirrored: boolean): number {
  const n = a0.length;
  const a = a0.map((p) => (mirrored ? { x: p.x, y: -p.y } : p));
  const mean = (ps: readonly Pt[]) => ps.reduce((t, p) => ({ x: t.x + p.x / n, y: t.y + p.y / n }), { x: 0, y: 0 });
  const [ca, cb] = [mean(a), mean(b)];
  let [dot, cross] = [0, 0];
  for (let i = 0; i < n; i++) {
    const [px, py, qx, qy] = [a[i].x - ca.x, a[i].y - ca.y, b[i].x - cb.x, b[i].y - cb.y];
    dot += px * qx + py * qy;
    cross += px * qy - py * qx;
  }
  const t = Math.atan2(cross, dot);
  const [c, s] = [Math.cos(t), Math.sin(t)];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const [px, py] = [a[i].x - ca.x, a[i].y - ca.y];
    sum += (px * c - py * s + cb.x - b[i].x) ** 2 + (px * s + py * c + cb.y - b[i].y) ** 2;
  }
  return Math.sqrt(sum / n);
}

/** A drawing's heavy atoms' places, in bond lengths (the middle bond's). */
function placesOf(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>): Map<number, Pt> {
  const heavy = new Set(input.atoms.map((_, i) => i).filter((i) => input.atoms[i].el !== "H"));
  const lengths = input.bonds
    .filter((b) => heavy.has(b.a) && heavy.has(b.b))
    .map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]))
    .sort((u, v) => u - v);
  const unit = lengths[lengths.length >> 1];
  return new Map([...heavy].map((i) => [i, { x: out.x[i] / unit, y: out.y[i] / unit }]));
}

/** How far a drawing is from its own image under the molecule's symmetry that moves a quarter or more of its heavy atoms, by the best such symmetry, turned or mirrored. */
function symmetryOff(input: ReturnType<typeof fromSmiles>, out: ReturnType<typeof layout2D>): number {
  const at = placesOf(input, out);
  const heavy = [...at.keys()];
  let best = Infinity;
  for (const s of symmetryOrbits(input).automorphisms) {
    if (heavy.filter((a) => s[a] !== a).length < heavy.length / 4) continue;
    for (const mirrored of [false, true]) best = Math.min(best, fitOff(heavy.map((a) => at.get(a)!), heavy.map((a) => at.get(s[a])!), mirrored));
  }
  return best;
}

describe("symmetry made plain on the benchmark's molecules", () => {
  it("draws actinomycin D's two lactones as each other's mirror image", () => {
    const smiles = smilesOf("Actinomycin D");
    const { input, out } = laid(smiles);
    const mol = perceive(input);
    const parts = partsAlike(mol, Array.from({ length: mol.n }, (_, i) => i))!;
    expect(parts.atoms.map((p) => p.length)).toEqual([36, 36]);
    const at = placesOf(input, out);
    const [a, b] = parts.atoms.map((p) => p.map((v) => at.get(v)!));
    expect(Math.min(fitOff(a, b, false), fitOff(a, b, true))).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);

  // (the cyclic peptides and depsipeptides the same all round: gramicidin S's two halves, valinomycin's three repeats, enniatin B's
  // and beauvericin's three; and the crowns drawn the same all round now - the bare crown ethers are a ring's outline's to draw)
  const sameAllRound = ["Gramicidin S", "Valinomycin", "Enniatin B", "Beauvericin"].map((name) => [name, smilesOf(name)] as const);
  const crowns = [
    ["dibenzo-18-crown-6", "C1COCCOc2ccccc2OCCOCCOc2ccccc2O1"],
    ["1-aza-18-crown-6", "C1CNCCOCCOCCOCCOCCO1"],
    ["1,10-diaza-18-crown-6", "C1CNCCOCCOCCNCCOCCO1"],
  ] as const;
  it.each([...sameAllRound, ...crowns])("draws %s the same at each of its repeats", (_, smiles) => {
    const { input, out } = laid(smiles);
    expect(symmetryOff(input, out)).toBeLessThan(0.05);
    expect(notAsGiven(input, out)).toEqual([]);
  }, 30_000);
});
