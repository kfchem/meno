import { describe, expect, it } from "vitest";
import molecules from "../../../../../scripts/layout/molecules.json";
import { KIN } from "../../../../lib/layout/testdata/kin";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { smallestRings } from "../../../../lib/layout/rings";
import { layoutMetrics } from "../../../../lib/layout/metrics";
import { measured } from "../../../../testing/timeouts";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { chairFromFlat } from "./fromFlat";

// What counts as a sugar, three times over, as main has it: the chair tool (*Draw as chair*: a pyranose's C-1 at the chair's right-hand
// end with its ring O behind it), the measure of a drawing (lib/layout/metrics: a sugar's ring O at the top and its anomeric carbon on
// the right count in its reading order) and the engine's flat drawing (ring O at the top, C-1 at its right). Each ring is named by its
// ring O, an atom of the SMILES by its index. Beside each, what ONE definition would say: a ring of five or six atoms, one O and the
// rest C; every bond at its atoms single; no ring fused, spiro or bridged on it; C-1 the one of the two carbons beside the ring O that
// carries O, N or S outside the ring - or, where neither does, the one whose outside carbon carries more carbon (a C-glycoside); and two
// or more ring carbons carrying O or N outside the ring.

const smilesOf = (name: string) => [...(molecules.molecules as { name: string; smiles: string }[]), ...KIN].find((m) => m.name === name)!.smiles;

type Said = {
  /** The tool's chair: its right-hand end and whether the ring O is behind it - or nothing drawn, a line why not, or a five-ring (no chair). */
  tool: { end: number; oBehind: boolean } | "nothing" | "refused" | "five-ring";
  /** The measure: whether it counts the ring as a sugar, and which carbons beside the ring O as anomeric. */
  measure: { sugar: boolean; anomeric: number[] };
  /** The engine's flat drawing: whether the ring O is at the top, and which carbons beside it are on the right. */
  engine: { oTop: boolean; right: number[] };
};

/**
 * The measure's word on one ring: the ring alone with the atoms bound to it, a regular ring of bond length 1, each group straight out -
 * measured with its O at the top and its two neighbours either way round, and with its O at the bottom. A sugar's ring O below counts
 * one in the reading order, an anomeric carbon on the left (and numbered on from it the wrong way round) more: nothing else in so small
 * a piece counts.
 */
function measureOf(smiles: string, ring: readonly number[]): Said["measure"] {
  const g = fromSmiles(smiles);
  const near: number[][] = g.atoms.map(() => []);
  for (const b of g.bonds) {
    near[b.a].push(b.b);
    near[b.b].push(b.a);
  }
  const n = ring.length;
  const o = ring.findIndex((a) => g.atoms[a].el === "O");
  const round = ring.map((_, k) => ring[(o + k) % n]);
  const [p, q] = [round[1], round[n - 1]];
  const radius = 1 / (2 * Math.sin(Math.PI / n));
  const orderOf = (turn: number, mirror: boolean) => {
    const index = new Map<number, number>();
    const [x, y]: number[][] = [[], []];
    const put = (a: number, px: number, py: number) => {
      index.set(a, x.length);
      x.push(mirror ? -px : px);
      y.push(py);
    };
    // (the ring O at the top, `p` next to it clockwise, before the turn)
    const angle = (k: number) => Math.PI / 2 - (2 * Math.PI * k) / n + turn;
    round.forEach((a, k) => put(a, radius * Math.cos(angle(k)), radius * Math.sin(angle(k))));
    round.forEach((a, k) => {
      const out = near[a].filter((b) => !ring.includes(b) && !index.has(b));
      out.forEach((b, j) => {
        const t = angle(k) + (j - (out.length - 1) / 2) * 0.9;
        put(b, radius * Math.cos(angle(k)) + Math.cos(t), radius * Math.sin(angle(k)) + Math.sin(t));
      });
    });
    const atoms = [...index.keys()];
    const bonds = g.bonds.filter((b) => index.has(b.a) && index.has(b.b));
    return layoutMetrics({
      x,
      y,
      edges: bonds.map((b) => [index.get(b.a)!, index.get(b.b)!] as const),
      orders: bonds.map((b) => b.order),
      elements: atoms.map((a) => g.atoms[a].el),
      hydrogens: atoms.map((a) => g.atoms[a].hs ?? 0),
    }).readingOrder;
  };
  // (O at the top with `p` on the right: what `q` costs as an anomeric carbon on the left; mirrored, what `p` costs; turned over, the O below)
  const [up, mirrored, down] = [orderOf(0, false), orderOf(0, true), orderOf(Math.PI, false)];
  return { sugar: down - (up + mirrored) / 2 === 1, anomeric: [...(mirrored > 0 ? [p] : []), ...(up > 0 ? [q] : [])].sort((a, b) => a - b) };
}

/** The engine's flat drawing of a ring: its O above the ring's middle, and the carbons beside it right of the middle - each by a quarter of a bond. */
function engineOf(m: Model, ring: readonly number[], ringO: number, near: (a: number) => number[]): Said["engine"] {
  const at = (i: number) => m.atoms.find((a) => a.id === i + 1)!;
  const [cx, cy] = [ring.reduce((s, a) => s + at(a).x, 0) / ring.length, ring.reduce((s, a) => s + at(a).y, 0) / ring.length];
  const bond = Math.hypot(at(ring[0]).x - at(ring[1]).x, at(ring[0]).y - at(ring[1]).y);
  return { oTop: at(ringO).y > cy + 0.25 * bond, right: near(ringO).filter((c) => ring.includes(c) && at(c).x > cx + 0.25 * bond).sort((a, b) => a - b) };
}

/** *Draw as chair* on the ring: where its right-hand end is and whether the ring O is behind that end's other ring neighbour. */
function toolOf(m: Model, ring: readonly number[], ringO: number, near: (a: number) => number[]): Said["tool"] {
  if (ring.length !== 6) return "five-ring";
  const made = chairFromFlat(m, ring.find((a) => a !== ringO)! + 1);
  if (!made) return "nothing";
  if ("refused" in made) return "refused";
  const place = new Map(made.atoms.map((a) => [a.id - 1, a]));
  const end = ring.reduce((best, a) => (place.get(a)!.x > place.get(best)!.x ? a : best));
  const beside = near(end).filter((c) => ring.includes(c));
  const other = beside.find((c) => c !== ringO)!;
  return { end, oBehind: beside.includes(ringO) && place.get(ringO)!.z! < place.get(other)!.z! };
}

/** What the three say of the ring of `name` through the ring O `ringO` (an index of its SMILES). */
function said(smiles: string, ringO: number): Said {
  const g = fromSmiles(smiles);
  const near = (a: number) => g.bonds.flatMap((b) => (b.a === a ? [b.b] : b.b === a ? [b.a] : []));
  const ring = smallestRings(
    g.atoms.length,
    g.bonds.map((b) => [b.a, b.b] as const),
  ).find((r) => r.includes(ringO) && (r.length === 5 || r.length === 6) && r.filter((a) => g.atoms[a].el === "O").length === 1)!;
  const m = drawnFromSmiles(smiles);
  return { tool: toolOf(m, ring, ringO, near), measure: measureOf(smiles, ring), engine: engineOf(m, ring, ringO, near) };
}

describe("what counts as a sugar: the chair tool, the measure and the engine, as main has them", () => {
  it.each([
    // (D-glucose, its pyranose: one definition - a sugar, C-1 is atom 5; all three agree)
    ["D-Glucose", 6, { tool: { end: 5, oBehind: true }, measure: { sugar: true, anomeric: [5] }, engine: { oTop: true, right: [5] } }],
    // (lactose's galactose: a sugar, C-1 atom 5; all three agree)
    ["Lactose", 6, { tool: { end: 5, oBehind: true }, measure: { sugar: true, anomeric: [5] }, engine: { oTop: true, right: [5] } }],
    // (lactose's glucose: a sugar, C-1 atom 11; all three agree)
    ["Lactose", 10, { tool: { end: 11, oBehind: true }, measure: { sugar: true, anomeric: [11] }, engine: { oTop: true, right: [11] } }],
    // (sucrose's glucose: a sugar, C-1 atom 5; all three agree)
    ["Sucrose", 6, { tool: { end: 5, oBehind: true }, measure: { sugar: true, anomeric: [5] }, engine: { oTop: true, right: [5] } }],
    // (sucrose's fructofuranose: a sugar, its anomeric carbon atom 8; the measure agrees; the engine draws its anomeric carbon off the
    //  right, as the ruling has it where two sugars are linked by their anomeric carbons; the tool draws no five-ring)
    ["Sucrose", 12, { tool: "five-ring", measure: { sugar: true, anomeric: [8] }, engine: { oTop: true, right: [] } }],
    // (methyl beta-D-glucopyranoside: a sugar, C-1 atom 4; all three agree)
    ["methyl beta-D-glucopyranoside", 3, { tool: { end: 4, oBehind: true }, measure: { sugar: true, anomeric: [4] }, engine: { oTop: true, right: [4] } }],
    // (digitoxin's three digitoxoses: each a sugar, C-1 atoms 6, 12 and 18; all three agree)
    ["digitoxin", 32, { tool: { end: 6, oBehind: true }, measure: { sugar: true, anomeric: [6] }, engine: { oTop: true, right: [6] } }],
    ["digitoxin", 29, { tool: { end: 12, oBehind: true }, measure: { sugar: true, anomeric: [12] }, engine: { oTop: true, right: [12] } }],
    ["digitoxin", 26, { tool: { end: 18, oBehind: true }, measure: { sugar: true, anomeric: [18] }, engine: { oTop: true, right: [18] } }],
    // (digitoxin's butenolide: not a sugar - a double bond at its atoms; the measure agrees; the engine's own test of a sugar's ring, a ring
    //  of five or six with one O, takes it for one where it is hung on a macrocycle - to change when the foundation has one sugar definition)
    ["digitoxin", 52, { tool: "five-ring", measure: { sugar: false, anomeric: [] }, engine: { oTop: true, right: [50] } }],
    // (erythromycin's cladinose and desosamine: sugars, C-1 atoms 20 and 33; the tool and the measure agree; the engine draws them as
    //  the ruling has sugars on a macrocycle, the anomeric carbon toward the ring, not the flat sugar's way)
    ["Erythromycin", 25, { tool: { end: 20, oBehind: true }, measure: { sugar: true, anomeric: [20] }, engine: { oTop: true, right: [] } }],
    // (erythromycin's desosamine: turned over on its link, so that both roots of the link stand on their bisectors with no H drawn -
    //  an orientation IUPAC 2-Carb-5.5 allows for showing a linkage - its ring O at the top)
    ["Erythromycin", 38, { tool: { end: 33, oBehind: true }, measure: { sugar: true, anomeric: [33] }, engine: { oTop: true, right: [] } }],
    // (alpha-cyclodextrin's units, each a sugar, C-1 its carbon beside the ring O that carries the link - to a chemist, though the
    //  macrocycle's smallest ring runs through three bonds of each unit, which a test by shared atoms takes for a bridge: the measure
    //  agrees; the tool draws no ring that does not stand alone. The engine does not draw these rings the same way round on every
    //  platform, so its answer for them is not on record here)
    ["alpha-Cyclodextrin", 6, { tool: "nothing", measure: { sugar: true, anomeric: [5] } }],
    ["alpha-Cyclodextrin", 10, { tool: "nothing", measure: { sugar: true, anomeric: [11] } }],
    ["alpha-Cyclodextrin", 19, { tool: "nothing", measure: { sugar: true, anomeric: [20] } }],
    // (2-methoxyoxane: not a sugar - one ring carbon carries O; the measure agrees; the tool's own test - one carbon beside the ring O
    //  carrying O - takes atom 2 for C-1 where the centre is given (below), to change when the foundation has one sugar definition; the
    //  engine draws its ring O at the top and atom 2 at its right)
    ["2-methoxyoxane", 7, { tool: "refused", measure: { sugar: false, anomeric: [] }, engine: { oTop: true, right: [2] } }],
    ["(R)-2-methoxyoxane", 7, { tool: { end: 2, oBehind: true }, measure: { sugar: false, anomeric: [] }, engine: { oTop: true, right: [2] } }],
    // (the spiroketal's two rings: not sugars - spiro, and one ring carbon carrying O; all three agree)
    ["1,7-dioxaspiro[5.5]undecane", 3, { tool: "nothing", measure: { sugar: false, anomeric: [] }, engine: { oTop: false, right: [4] } }],
    ["1,7-dioxaspiro[5.5]undecane", 10, { tool: "nothing", measure: { sugar: false, anomeric: [] }, engine: { oTop: false, right: [9] } }],
    // (the benzylidene glucoside's pyranose: not a sugar - the 1,3-dioxane fused on it; the tool draws no fused ring; the measure counts it
    //  as one, C-1 atom 11 - to change when the foundation has one sugar definition; the engine draws it as a flat sugar)
    ["methyl 4,6-O-benzylidene-alpha-D-glucopyranoside", 10, { tool: "nothing", measure: { sugar: true, anomeric: [11] }, engine: { oTop: true, right: [11] } }],
    // (D-glucal: not a sugar - its C=C; all three agree)
    ["D-glucal", 3, { tool: "nothing", measure: { sugar: false, anomeric: [] }, engine: { oTop: false, right: [2] } }],
    // (vitexin's glucose: a sugar, a C-glycoside, C-1 atom 4 - neither carbon beside the ring O carries O, and atom 4's aryl carbon carries
    //  more carbon than atom 2's CH2OH: the tool draws its chair with C-1 at its end, and the engine draws it as a flat sugar. The measure
    //  is asked here of the ring and its first neighbours alone, where the aryl carbon carries no carbon and no C-1 can be named: it
    //  takes the ring as one drawn as a sugar's (three of its carbons carry an O) with no acetal carbon, neither carbon beside the ring O
    //  carrying an O or an N; of the whole structure it is a sugar unit)
    ["vitexin", 3, { tool: { end: 4, oBehind: true }, measure: { sugar: true, anomeric: [] }, engine: { oTop: true, right: [4] } }],
    // (vitexin's chromone ring: not a sugar - its double bonds; all three agree. Its ring O falls where the flat sugar on it puts it)
    ["vitexin", 23, { tool: "nothing", measure: { sugar: false, anomeric: [] }, engine: { oTop: false, right: [15] } }],
    // (levoglucosan's pyranose: not a sugar - the anhydro bridge across it; the tool agrees; the measure, asked of the ring and its first
    //  neighbours alone, takes it as a ring drawn as a sugar's, its acetal carbon atom 4; the engine draws the cage in perspective)
    ["levoglucosan", 3, { tool: "nothing", measure: { sugar: true, anomeric: [4] }, engine: { oTop: true, right: [4] } }],
  ] as [string, number, Omit<Said, "engine"> & { engine?: Said["engine"] }][])("%s, the ring through O%i", (name, ringO, today) => {
    // ((R)-2-methoxyoxane: 2-methoxyoxane with its centre given - one hand, written here by hand)
    const smiles = name === "(R)-2-methoxyoxane" ? "CO[C@H]1CCCCO1" : smilesOf(name);
    const got = said(smiles, ringO);
    // (a row without the engine's answer: the tool's and the measure's only)
    expect(today.engine ? got : { tool: got.tool, measure: got.measure }).toEqual(today);
  }, measured(1000));
});
