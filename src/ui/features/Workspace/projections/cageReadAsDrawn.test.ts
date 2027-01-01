import { describe, expect, it } from "vitest";
import heldout from "../../../../../scripts/layout/heldout.json";
import molecules from "../../../../../scripts/layout/molecules.json";
import { cipInput, cipSaid } from "../../../../lib/chem/cip/testdata/cipFrom";
import { cageFits } from "../../../../lib/chem/perception/projection/cageFit";
import { freeCorners } from "../../../../lib/chem/perception/stereo/senses";
import { fitsRead, sameConfiguration } from "../../../../lib/chem/perception/stereo/from2d";
import type { Tetrahedral } from "../../../../lib/chem/perception/stereo/types";
import { writeSmiles } from "../../../../lib/chem/smiles";
import { drawingOf } from "../../../../lib/layout/drawingOf";
import { readStereo, unsureStereo } from "../../../../lib/layout/drawn";
import { smilesInput } from "../../../../lib/layout/smilesInput";
import { measured } from "../../../../testing/timeouts";
import { unsureOf } from "../chem/drawing";
import type { Model } from "../store/types";
import { drawnFromSmiles } from "../utils/smilesDrawn";

// A cage drawn in space, read by the solid the drawing shows (lib/chem/perception/projection/drawnSolid). The known answers are compounds whose
// configuration every textbook gives, by name: each drawn from its SMILES and read back, and its epimer read as its epimer; the descriptors of the
// name (borneol 1R,2S,4R; isoborneol 1R,2R,4R; tropine 3r, pseudotropine 3s); and the side the name says the OH is on, by the drawing's own places,
// which no reader is asked. Then what a chemist does to such a drawing: a methyl more, a group dragged to its atom's other place.

type V3 = [number, number, number];
const less = (p: V3, q: V3): V3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const volume = (p: V3, q: V3, r: V3) => p[0] * (q[1] * r[2] - q[2] * r[1]) + p[1] * (q[2] * r[0] - q[0] * r[2]) + p[2] * (q[0] * r[1] - q[1] * r[0]);

const centresOf = (m: Model) => {
  const d = drawingOf(m);
  return readStereo(d.atoms, d.bonds).tetra;
};
/** Atom `c` turned over in a SMILES: its epimer there; or all of them, its mirror image. */
function epimer(smiles: string, c: number | "all"): string {
  const g = smilesInput(smiles);
  return writeSmiles(
    g.atoms.map(({ tetra, ...a }, i) => ({
      ...a,
      hs: a.hs ?? 0,
      ...(tetra ? { tetra: { neighbours: [...tetra.neighbours], volume: (c === "all" || i === c ? -tetra.volume : tetra.volume) as 1 | -1 } } : {}),
    })),
    g.bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order, ...(b.stereo ? { cisTrans: { refs: [...b.stereo.refs], cis: b.stereo.cis } } : {}) })),
  );
}
/** The centres of a SMILES whose own drawing does not read as they are given: "3 other" or "3 open". */
function unlike(smiles: string): string[] {
  const { atoms } = smilesInput(smiles);
  const read = centresOf(drawnFromSmiles(smiles));
  return atoms.flatMap((a, i) => {
    if (!a.tetra) return [];
    const r = read.get(i);
    if (!r) return [`${i} open`];
    const own: Tetrahedral = { ...r, neighbours: r.neighbours.map((n) => (n >= atoms.length ? -1 : n)) };
    return sameConfiguration(own, a.tetra) ? [] : [`${i} other`];
  });
}
/** What the CIP says of the centres as they are read from the drawing of a SMILES, in the order of its atoms. */
function descriptors(smiles: string): string[] {
  const input = cipInput(smiles);
  const read = centresOf(drawnFromSmiles(smiles));
  const n = input.atoms.length;
  const atoms = input.atoms.map(({ tetra: _, ...a }, i) => {
    const r = read.get(i);
    return r ? { ...a, tetra: { ...r, neighbours: r.neighbours.map((q) => (q >= n ? -1 : q)) } } : a;
  });
  return cipSaid({ ...input, atoms });
}

const listed = (name: string) => [...molecules.molecules, ...heldout.molecules].find((m) => m.name === name)!.smiles;

const BORNEOL = "C[C@@]12CC[C@@H](C1(C)C)C[C@@H]2O";
const ISOBORNEOL = "C[C@@]12CC[C@@H](C1(C)C)C[C@H]2O";
const FENCHOL = "C[C@@]12CC[C@@H](C1)C(C)(C)[C@@H]2O";
const TROPINE = "CN1[C@H]2CC[C@@H]1C[C@H](O)C2";

describe("a cage compound of the textbooks, drawn from its SMILES and read back", () => {
  it("camphor and the two quinuclidin-3-ols, by the descriptors of their names", () => {
    expect(descriptors("C[C@@]12CC[C@@H](C1(C)C)CC2=O")).toEqual(["C1:R", "C4:R"]);
    expect(descriptors("O[C@H]1CN2CCC1CC2")).toEqual(["C1:R"]);
    expect(descriptors("O[C@@H]1CN2CCC1CC2")).toEqual(["C1:S"]);
  }, measured(250));

  // `side`: the plane of the carbon with the OH and its two neighbours in the ring, and an atom on one side of it: C7, the one-carbon bridge, which an
  // exo OH is on the side of and an endo one is not; in the tropanes the N, the far end of the chair, which the axial OH is on the side of
  it.each([
    { name: "borneol, endo, 1R,2S,4R", smiles: BORNEOL, says: ["C1:R", "C4:R", "C9:S"], side: { plane: [9, 1, 8], of: 5, oh: 10, there: false } },
    { name: "isoborneol, exo, 1R,2R,4R", smiles: ISOBORNEOL, says: ["C1:R", "C4:R", "C9:R"], side: { plane: [9, 1, 8], of: 5, oh: 10, there: true } },
    { name: "endo-fenchol, 1R,2R,4S", smiles: FENCHOL, says: ["C1:R", "C4:S", "C9:R"], side: { plane: [9, 1, 6], of: 5, oh: 10, there: false } },
    { name: "exo-norbornan-2-ol, 1S,2S,4R", smiles: "O[C@H]1C[C@@H]2CC[C@H]1C2", says: ["C1:S", "C3:R", "C6:S"], side: { plane: [1, 6, 2], of: 7, oh: 0, there: true } },
    { name: "endo-norbornan-2-ol, 1S,2R,4R", smiles: "O[C@@H]1C[C@@H]2CC[C@H]1C2", says: ["C1:R", "C3:R", "C6:S"], side: { plane: [1, 6, 2], of: 7, oh: 0, there: false } },
    { name: "tropine, its OH axial, 3r", smiles: TROPINE, says: ["C2:S", "C5:R", "C7:r"], side: { plane: [7, 6, 9], of: 1, oh: 8, there: true } },
    { name: "pseudotropine, its OH equatorial, 3s", smiles: epimer(TROPINE, 7), says: ["C2:S", "C5:R", "C7:s"], side: { plane: [7, 6, 9], of: 1, oh: 8, there: false } },
  ])("$name", ({ smiles, says, side }) => {
    expect(descriptors(smiles)).toEqual(says);
    const { atoms } = drawingOf(drawnFromSmiles(smiles));
    const [c, p, q] = side.plane.map((i): V3 => [atoms[i].x, atoms[i].y, atoms[i].z!]);
    const above = (i: number) => volume(less(p, c), less(q, c), less([atoms[i].x, atoms[i].y, atoms[i].z!], c)) > 0;
    expect(above(side.oh) === above(side.of)).toBe(side.there);
  }, measured(250));

  it.each([
    ["camphor", "C[C@@]12CC[C@@H](C1(C)C)CC2=O"],
    ["borneol", BORNEOL],
    ["fenchol", FENCHOL],
    ["norbornan-2-ol", "O[C@H]1C[C@@H]2CC[C@H]1C2"],
    ["quinuclidin-3-ol", "O[C@H]1CN2CCC1CC2"],
    ["tropine", TROPINE],
    ["5-hydroxyadamantan-2-ol", "O[C@H]1C2CC3CC1C[C@](O)(C2)C3"],
    ["bicyclo[3.3.1]nonan-2-ol", "O[C@H]1CC[C@@H]2CCC[C@H]1C2"],
    ["bicyclo[3.2.1]octan-2-ol", "O[C@H]1CC[C@@H]2CC[C@H]1C2"],
    ["bicyclo[3.2.1]octan-3-ol", "O[C@H]1C[C@@H]2CC[C@H](C1)C2"],
    ["bicyclo[3.2.1]octan-6-ol", "O[C@H]1C[C@@H]2CCC[C@H]1C2"],
    ["Morphine", listed("Morphine")],
    ["Cocaine", listed("Cocaine")],
    ["Quinine", listed("Quinine")],
    ["Aconitine", listed("Aconitine")],
  ])("%s, and its epimer at every centre with two bonds in the cage", (name, smiles) => {
    expect(unlike(smiles)).toEqual([]);
    const { atoms, bonds } = smilesInput(smiles);
    const drawn = drawingOf(drawnFromSmiles(smiles));
    const cage = cageFits(drawn.atoms, drawn.bonds);
    expect(cage.size).toBeGreaterThan(0);
    const into = (c: number) => bonds.filter((b) => (b.a === c && cage.has(b.b)) || (b.b === c && cage.has(b.a))).length;
    const turned = atoms.flatMap((a, c) => (a.tetra && cage.has(c) && into(c) === 2 ? [c] : []));
    for (const c of turned) expect(unlike(epimer(smiles, c)), `${name}, atom ${c} turned`).toEqual([]);
  }, measured(20_000));

  it("2-adamantanol, and 2-deuterioadamantane, have no centre to read: C1 and C3 are alike", () => {
    for (const smiles of ["OC1C2CC3CC1CC(C2)C3", "[2H]C1C2CC3CC1CC(C2)C3"]) expect(centresOf(drawnFromSmiles(smiles)).size).toBe(0);
  });

  it("a deuterium and a methyl on one carbon: each of the two epimers as itself", () => {
    expect(unlike("[C@]1(C[C@@H]2OC[C@H](C1)O2)([2H])C")).toEqual([]);
    expect(unlike("[C@@]1(C[C@@H]2OC[C@H](C1)O2)([2H])C")).toEqual([]);
  }, measured(250));
});

/** The length of a drawing's first bond, for a bond more. */
const bondLength = (m: Model) => {
  const [a, b] = [m.bonds[0].a, m.bonds[0].b].map((id) => m.atoms.find((x) => x.id === id)!);
  return Math.hypot(a.x - b.x, a.y - b.y);
};
/** `m` with a methyl bonded to its atom `i` by a plain bond that leaves it at `deg`. */
function withMethyl(m: Model, i: number, deg: number): Model {
  const a = m.atoms[i];
  const [L, id] = [bondLength(m), Math.max(...m.atoms.map((x) => x.id), ...m.bonds.map((b) => b.id)) + 1];
  const methyl = { id, el: "C", r: a.r, x: a.x + L * Math.cos((deg * Math.PI) / 180), y: a.y + L * Math.sin((deg * Math.PI) / 180) };
  return { ...m, atoms: [...m.atoms, methyl], bonds: [...m.bonds, { id: id + 1, a: a.id, b: id, order: 1 as const }] };
}
const near = (m: Model, i: number) => m.bonds.flatMap((b) => (b.a === m.atoms[i].id ? [b.b] : b.b === m.atoms[i].id ? [b.a] : [])).map((id) => m.atoms.findIndex((a) => a.id === id));
/** The way out of the widest gap between an atom's bonds, in degrees: where a chemist puts one more. */
function widest(m: Model, i: number): number {
  const ways = near(m, i).map((n) => (Math.atan2(m.atoms[n].y - m.atoms[i].y, m.atoms[n].x - m.atoms[i].x) * 180) / Math.PI).sort((p, q) => p - q);
  const gaps = ways.map((w, k) => (k + 1 < ways.length ? ways[k + 1] : ways[0] + 360) - w);
  const k = gaps.indexOf(Math.max(...gaps));
  return ways[k] + gaps[k] / 2;
}
/** Where the drawing has the two free places of its cage's atom `i`, in degrees on the page. */
function placesOf(m: Model, i: number): number[] {
  const d = drawingOf(m);
  const { solid, map } = fitsRead(d.atoms, d.bonds, cageFits).get(i)!.drawn!;
  const ways = near(m, i).filter((n) => solid.has(n)).map((n) => less(solid.get(n)!, solid.get(i)!));
  return freeCorners(ways.map((w) => w.map((x) => x / Math.hypot(...w)) as V3)).map((w) => {
    const [x, y] = map(w);
    return (Math.atan2(y, x) * 180) / Math.PI;
  });
}

// (nargenicin A1 and nodusmicin: the ether-bridged ring system with its macrocycle, as a chemist types them)
const NARGENICIN = "C[C@@H]1/C=C(/[C@]23[C@@H](C[C@H](C(=O)O[C@H]1C(C)O)OC)C=C[C@@H]4[C@H]2[C@@H]([C@H]([C@H]([C@@H]4O3)OC(=O)C5=CC=CN5)C)O)\\C";
const NODUSMICIN = "C[C@@H]1/C=C(\\[C@]23[C@@H](C[C@H](C(=O)O[C@@H]1[C@@H](C)O)OC)C=C[C@@H]4[C@H]2[C@@H]([C@H]([C@H]([C@@H]4O3)O)C)O)/C";
const COCAINE = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)C3=CC=CC=C3)C(=O)OC";

describe("a natural product whose cage is drawn in space", () => {
  // `open`: the centres of the cage that their places alone do not say, by atom: each on a ring that looks flat, with three or four of its bonds in the
  // cage, or with its group half way between its two places. Clean-up marks each of them, and no other's reading leans on a mark
  it.each([
    { name: "cocaine", smiles: COCAINE, open: [] },
    { name: "scopolamine", smiles: "CN1[C@@H]2C[C@H](C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)C4=CC=CC=C4", open: [] },
    { name: "quinine", smiles: "COC1=CC2=C(C=CN=C2C=C1)[C@H]([C@@H]3C[C@@H]4CCN3C[C@@H]4C=C)O", open: [] },
    { name: "the quinuclidine of quinupristin", smiles: "CS[C@@H]1CN2CCC1CC2", open: [] },
    { name: "ibogaine", smiles: "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC", open: [6] },
    { name: "gelsemine", smiles: "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C6=CC=CC=C6NC5=O)C=C", open: [7] },
    { name: "paeoniflorin", smiles: "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O", open: [1, 3, 6, 7] },
    { name: "aconitine", smiles: listed("Aconitine"), open: [17, 18, 28, 29] },
    { name: "nargenicin A1", smiles: NARGENICIN, open: [1, 4, 5, 7, 11] },
    { name: "nodusmicin", smiles: NODUSMICIN, open: [1, 4, 5, 7, 11] },
  ])("$name: every centre as typed, its mirror image as its mirror image, none marked as readable either way", ({ smiles, open }) => {
    expect(unlike(smiles)).toEqual([]);
    expect(unlike(epimer(smiles, "all"))).toEqual([]);
    const input = smilesInput(smiles);
    const n = input.atoms.length;
    const m = drawnFromSmiles(smiles);
    const d = drawingOf(m);
    const centres = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    expect(unsureStereo(d.atoms, d.bonds).atoms.filter((i) => centres.includes(i))).toEqual([]);
    // (its marks taken off, and the H's drawn to carry one)
    const kept = new Set(m.atoms.slice(0, n).map((a) => a.id));
    const bare = { ...m, atoms: m.atoms.slice(0, n), bonds: m.bonds.filter((b) => kept.has(b.a) && kept.has(b.b)).map(({ stereo: _s, narrow: _n, ...b }) => b) } as Model;
    const b = drawingOf(bare);
    const cage = [...fitsRead(b.atoms, b.bonds, cageFits).keys()].filter((i) => centres.includes(i)).sort((p, q) => p - q);
    const read = readStereo(b.atoms, b.bonds).tetra;
    expect(cage.filter((i) => !read.has(i))).toEqual(open);
    expect(cage.filter((i) => read.has(i) && !sameConfiguration(read.get(i)!, input.atoms[i].tetra!))).toEqual([]);
  }, measured(4000));

  it("cocaine with a methyl on the carbon that bears the benzoate, and its epimer there: each as typed", () => {
    const more = COCAINE.replace("[C@H](C2)OC(=O)C3=CC=CC=C3)", "[C@](C2)(OC(=O)C3=CC=CC=C3)C)");
    expect(unlike(more)).toEqual([]);
    expect(unlike(epimer(more, 7))).toEqual([]);
    expect(unlike(epimer(more, "all"))).toEqual([]);
  }, measured(1500));

  it("tazettine, whose rings show no solid to be read by: its H and its OH beside three ring bonds, the same in any order of the bonds", () => {
    const smiles = "[H][C@]12C[C@H](OC)C=C[C@]13c1cc4c(cc1CO[C@]3(O)CN2C)OCO4";
    const { atoms } = smilesInput(smiles);
    const m = drawnFromSmiles(smiles);
    const said = new Set<string>();
    for (let k = 0; k < m.bonds.length; k++) {
      const read = centresOf({ ...m, bonds: [...m.bonds.slice(k), ...m.bonds.slice(0, k)].reverse() });
      for (const c of [1, 17]) {
        const r = read.get(c);
        const own = r && { ...r, neighbours: r.neighbours.map((n) => (n >= atoms.length ? -1 : n)) };
        said.add(`${c} ${own ? (sameConfiguration(own, atoms[c].tetra!) ? "as typed" : "other") : "open"}`);
      }
    }
    expect([...said].sort()).toEqual(["1 as typed", "17 as typed"]);
  });

  it("samaderine C with any group one atom long taken off: no other centre turned, and its bridgehead drawn all but flat marked where it is not read", { timeout: measured(2000) }, () => {
    const smiles = "[H][C@@]12C(=O)O[C@@]3([H])[C@H](O)[C@@]4([H])[C@@]1(CO[C@@]23C)C(=O)C[C@@]1([H])C(C)=C[C@H](O)[C@@H](O)[C@]41C";
    const { atoms } = smilesInput(smiles);
    const m = drawnFromSmiles(smiles);
    const at = (id: number) => m.bonds.filter((b) => b.a === id || b.b === id);
    const ends = m.atoms.filter((a) => a.id <= atoms.length && at(a.id).length === 1);
    expect(ends.length).toBeGreaterThan(5);
    const found = ends.flatMap((end) => {
      const less = { ...m, atoms: m.atoms.filter((a) => a !== end), bonds: m.bonds.filter((b) => b !== at(end.id)[0]) };
      const read = centresOf(less);
      const { atoms: marked, said } = unsureOf(less);
      return less.atoms.flatMap((a, i) => {
        const typed = a.id <= atoms.length ? atoms[a.id - 1].tetra : undefined;
        if (!typed || !a.stereoCentre || typed.neighbours.includes(end.id - 1)) return [];
        const r = read.get(i);
        if (!r) return [marked.has(a.id) ? `open: ${said.get(a.id)}` : "open and not marked"];
        const own = { ...r, neighbours: r.neighbours.map((n) => (n < 0 || less.atoms[n].id > atoms.length ? -1 : less.atoms[n].id - 1)) };
        return sameConfiguration(own, typed) ? (marked.has(a.id) ? ["read and marked"] : []) : [`${a.id - 1} turned without ${end.id - 1}`];
      });
    });
    // (the solid worked out from the structure is another one without a hydroxyl far off: it turned the bridgehead, with nothing said)
    expect([...new Set(found)]).toEqual(["open: No R or S: its bonds in the cage are drawn all but in one plane."]);
    expect(unsureOf(m).atoms.size).toBe(0);
  });

  it("flavalin A's bridgehead drawn all but flat, its atoms moved by a twentieth of a bond: read as it is or not at all, never the epimer", { timeout: measured(2000) }, () => {
    const smiles = "[H][C@@]12O[C@@]34C=CC[C@H](C)[C@@]3(C)[C@]([H])([C@@H]1C)[C@]([H])(CC4)O2";
    const { atoms } = smilesInput(smiles);
    const m = drawnFromSmiles(smiles);
    const long = m.bonds.map((b) => [b.a, b.b].map((id) => m.atoms.find((a) => a.id === id)!)).map(([p, q]) => Math.hypot(p.x - q.x, p.y - q.y)).sort((p, q) => p - q)[m.bonds.length >> 1];
    const answers = new Set<string>();
    for (let k = 0; k < 24; k++) {
      // (each atom its own way, the same each run)
      const moved = { ...m, atoms: m.atoms.map((a, i) => ({ ...a, x: a.x + 0.05 * long * Math.cos(2.4 * i * (k + 1) + k), y: a.y + 0.05 * long * Math.sin(2.4 * i * (k + 1) + k) })) };
      const r = centresOf(moved).get(9);
      answers.add(!r ? "open" : sameConfiguration({ ...r, neighbours: r.neighbours.map((n) => (n < 0 || moved.atoms[n].id > atoms.length ? -1 : moved.atoms[n].id - 1)) }, atoms[9].tetra!) ? "as it is" : "the epimer");
    }
    expect([...answers].sort()).toEqual(["as it is", "open"]);
  });

  it("a group clear of half way between its two places gets no mark, one within ten degrees of where its reading turns does", () => {
    const marks = (smiles: string) => drawnFromSmiles(smiles).bonds.filter((b) => b.stereo).length;
    expect(marks("Clc1ccc(cn1)[C@H]1C[C@@H]2CC[C@H]1N2")).toBe(0); // epibatidine, 12.75 left
    expect(marks("C1C[C@H]([C@@H]2CC[C@H](C1)CC2)C")).toBe(0); // 2-methylbicyclo[4.2.2]decane, 12.25 and more
    expect(marks("C1N[C@H]([C@@H]2CNC[C@H]1C2)C")).toBe(1); // a methylbispidine, 4
  }, measured(800));
});

describe("a cage already drawn, and what a chemist does to it", () => {
  it("2-methylbicyclo[3.2.1]octane: a methyl drawn on C4 turns no other centre", () => {
    const m = drawnFromSmiles("C1[C@H]([C@@H]2CC[C@H](C1)C2)C");
    const before = centresOf(m);
    expect([...before.keys()].sort()).toEqual([1, 2, 5]);
    const after = centresOf(withMethyl(m, 6, widest(m, 6)));
    for (const [c, was] of before) expect(sameConfiguration(after.get(c)!, was), `atom ${c}`).toBe(true);
  }, measured(250));

  it("a methyl drawn on any free atom of twelve such drawings turns no centre that was there, and loses none", () => {
    let asked = 0;
    for (const smiles of [
      "C1[C@H]([C@@H]2CC[C@H](C1)C2)C", "C1[C@@H]([C@@H]2CC[C@H](C1)C2)C", "C1[C@@H]([C@@H]2OC[C@H](C1)O2)C", "C1C[C@H]2CO[C@@H]([C@H]1C)O2",
      BORNEOL, ISOBORNEOL, TROPINE, epimer(TROPINE, 7),
      "O[C@H]1CC[C@@H]2CCC[C@H]1C2", "O[C@@H]1CC[C@@H]2CCC[C@H]1C2", "O[C@H]1CC[C@@H]2CC[C@H]1C2", "O[C@@H]1CC[C@@H]2CC[C@H]1C2",
    ]) {
      const m = drawnFromSmiles(smiles);
      const before = centresOf(m);
      const { atoms } = drawingOf(m);
      atoms.forEach((a, i) => {
        if (!a.hs) return;
        const after = centresOf(withMethyl(m, i, widest(m, i)));
        for (const [c, was] of before) {
          if (c === i) continue;
          asked++;
          expect(after.has(c) && sameConfiguration(after.get(c)!, was), `${smiles}, a methyl on ${i}, atom ${c}`).toBe(true);
        }
      });
    }
    expect(asked).toBeGreaterThan(250);
  }, measured(4000));

  it("a methyl dragged from its atom's one place to the other is the epimer's, and half way between the two it is read as neither", () => {
    for (const [smiles, c] of [["C1[C@@H]([C@@H]2OC[C@H](C1)O2)C", 1], ["C1C[C@H]2CO[C@@H]([C@H]1C)O2", 6]] as const) {
      const m = drawnFromSmiles(smiles);
      const was = centresOf(m).get(c)!;
      const [methyl] = near(m, c).filter((n) => near(m, n).length === 1);
      const L = bondLength(m);
      const led = (deg: number) => centresOf({ ...m, atoms: m.atoms.map((a, i) => (i === methyl ? { ...a, x: m.atoms[c].x + L * Math.cos((deg * Math.PI) / 180), y: m.atoms[c].y + L * Math.sin((deg * Math.PI) / 180) } : a)) }).get(c);
      const [p, q] = placesOf(m, c);
      const reads = [p, q].map((deg) => sameConfiguration(led(deg)!, was));
      expect([...reads].sort()).toEqual([false, true]);
      // (the middle of the two, on the narrower side)
      const mid = p + ((((q - p) % 360) + 540) % 360 - 180) / 2;
      expect(led(mid)).toBeUndefined();
      const toP = Math.sign(Math.sin(((p - mid) * Math.PI) / 180));
      expect(sameConfiguration(led(mid + 3 * toP)!, was)).toBe(reads[0]);
      expect(sameConfiguration(led(mid - 3 * toP)!, was)).toBe(reads[1]);
    }
  }, measured(400));

  it("ibogaine's CH2 beside its N, whose two places are seen in one direction: a methyl on a plain bond is read as neither, on a wedge as drawn", () => {
    const m = drawnFromSmiles(listed("Ibogaine"));
    const centre = { ...m, atoms: m.atoms.map((x, k) => (k === 10 ? { ...x, stereoCentre: true } : x)) };
    const [p, q] = placesOf(m, 10);
    expect(Math.abs(p - q)).toBeLessThan(12);
    const plain = [0, -30, 30, 80].map((off) => withMethyl(centre, 10, p + off));
    for (const drawn of plain) expect(centresOf(drawn).has(10)).toBe(false);
    const [up, down] = (["up", "down"] as const).map((stereo) => centresOf({ ...plain[0], bonds: plain[0].bonds.map((b, k) => (k === plain[0].bonds.length - 1 ? { ...b, stereo } : b)) }).get(10)!);
    expect(sameConfiguration(up, down)).toBe(false);
  }, measured(500));

  it("bicyclo[4.3.1]decane and 6,8-dioxabicyclo[3.2.1]octane: a methyl led to either place of a CH2 is one epimer, led to the other the other", () => {
    let asked = 0;
    for (const smiles of ["C1CC[C@H]2CCC[C@@H](C1)C2", "C1C[C@H]2OC[C@@H](C1)O2"]) {
      const m = drawnFromSmiles(smiles);
      const { atoms } = drawingOf(m);
      atoms.forEach((a, i) => {
        if (a.hs !== 2) return;
        const centre = { ...m, atoms: m.atoms.map((x, k) => (k === i ? { ...x, stereoCentre: true } : x)) };
        const [p, q] = placesOf(m, i).map((deg) => centresOf(withMethyl(centre, i, deg)).get(i));
        if (!p || !q) return;
        asked++;
        expect(sameConfiguration(p, q), `${smiles}, atom ${i}`).toBe(false);
      });
    }
    expect(asked).toBeGreaterThan(6);
  }, measured(500));
});

describe("a ring closed by hand over a cage", () => {
  const at = (m: Model, i: number) => m.atoms[i];
  /** `m` with an O bonded to its neighbours `i` and `j`, off the middle of their bond by `high` bonds to one side or, negative, the other: an epoxide closed by hand, every atom said to show its configuration by its place. */
  function epoxideOn(m: Model, i: number, j: number, high: number): Model {
    const [p, q] = [at(m, i), at(m, j)];
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    const k = (high * bondLength(m)) / l;
    const id = Math.max(...m.atoms.map((a) => a.id), ...m.bonds.map((b) => b.id)) + 1;
    return {
      atoms: [...m.atoms.map((a) => ({ ...a, stereoCentre: true })), { id, el: "O", r: 0.9, x: (p.x + q.x) / 2 - (q.y - p.y) * k, y: (p.y + q.y) / 2 + (q.x - p.x) * k }],
      bonds: [...m.bonds, { id: id + 1, a: p.id, b: id, order: 1 }, { id: id + 2, a: id, b: q.id, order: 1 }],
    };
  }
  /** Whether the ends `i` and `j` of the O last in `m` are on one side of the cage's ring, from what is read of the two: one turns the one way, the other the other. */
  const cis = (m: Model, i: number, j: number): boolean | null => {
    const read = centresOf(m);
    const o = m.atoms.length - 1;
    const turns = ([[i, j], [j, i]] as const).map(([c, other]) => {
      const back = near(m, c).find((n) => n !== other && n !== o)!;
      return read.has(c) ? sameConfiguration(read.get(c)!, { neighbours: [other, back, o, -1], volume: 1 }) : null;
    });
    return turns.includes(null) ? null : turns[0] !== turns[1];
  };
  /** Its bonds between two CH2 of the cage, by the atoms' places in the SMILES; with `heads`, those to a CH too. */
  const edges = (m: Model, heads = false) => {
    const { atoms, bonds } = drawingOf(m);
    const free = (i: number) => atoms[i].z != null && (atoms[i].hs === 2 || (heads && atoms[i].hs === 1));
    return bonds.filter(({ a, b }) => free(a) && free(b)).map(({ a, b }) => [a, b] as const);
  };
  const HIGHS = [0.6, 0.87, 1.1, -0.6, -0.87, -1.1];
  const CAGES = ["C1C[C@H]2CC[C@@H]1C2", "C1C[C@H]2CC[C@@H](C1)C2", "C1C[C@H]2CCC[C@@H](C1)C2", "C1C[C@]2(C)CC[C@@H]1C2(C)C", "CN1[C@H]2CCC[C@@H]1CC2"];

  it("norbornane, bicyclo[3.2.1]octane, bicyclo[3.3.1]nonane, camphane and tropane: the bridgeheads stay as they were, wherever the O is put", () => {
    let asked = 0;
    for (const smiles of CAGES) {
      const m = drawnFromSmiles(smiles);
      const before = centresOf(m);
      expect(before.size).toBe(2);
      // (the O on a bridgehead too, where its H was)
      const asH = (n: number) => (n === m.atoms.length ? -1 : n);
      for (const [i, j] of edges(m, true))
        for (const high of HIGHS) {
          const after = centresOf(epoxideOn(m, i, j, high));
          for (const [c, was] of before) expect(after.has(c) && sameConfiguration(after.get(c)!, was, asH), `${smiles}, O on ${i} and ${j}, atom ${c}`).toBe(true);
          asked++;
        }
    }
    expect(asked).toBeGreaterThan(150);
  }, measured(1500));

  it("its two ends are cis, or neither is read and each is marked, never trans", () => {
    const found = { cis: 0, open: 0 };
    for (const smiles of [...CAGES, "C1CC2CCC1CC2"]) {
      const m = drawnFromSmiles(smiles);
      for (const [i, j] of edges(m))
        for (const high of HIGHS) {
          const x = epoxideOn(m, i, j, high);
          const ends = cis(x, i, j);
          expect(ends, `${smiles}, O on ${i} and ${j}, ${high}`).not.toBe(false);
          const [read, { atoms: marked }] = [centresOf(x), unsureOf(x)];
          for (const c of [i, j]) expect(marked.has(at(x, c).id)).toBe(!read.has(c));
          found[ends ? "cis" : "open"]++;
        }
    }
    expect(found.cis).toBeGreaterThan(40);
    expect(found.open).toBeGreaterThan(20);
  }, measured(1500));

  it("norbornane's on the side of the one-carbon bridge: exo at both ends, as a methyl there is; nearer the ring, where the two ends would be trans, neither, and says why", () => {
    const m = drawnFromSmiles(CAGES[0]);
    const exo = (c: number) => {
      const shown = { ...m, atoms: m.atoms.map((a) => ({ ...a, stereoCentre: true })) };
      // (its two places by the solid as it is drawn: the one nearer the one-carbon bridge's CH2 in space, C7, atom 6)
      const [p, q] = placesOf(m, c).map((deg) => centresOf(withMethyl(shown, c, deg)).get(c)!);
      const [x, back, next, bridge] = [c, near(m, c).find((n) => near(m, n).length === 3)!, near(m, c).find((n) => near(m, n).length === 2)!, 6].map((k): V3 => [at(m, k).x, at(m, k).y, at(m, k).z!]);
      const up = volume(less(back, x), less(next, x), less(bridge, x)) > 0;
      const [b, n] = [near(m, c).find((k) => near(m, k).length === 3)!, near(m, c).find((k) => near(m, k).length === 2)!];
      return [p, q].find((t) => sameConfiguration(t, { neighbours: [b, n, m.atoms.length, -1], volume: up ? 1 : -1 }))!;
    };
    const drawn = epoxideOn(m, 0, 1, 1.1);
    for (const c of [0, 1]) expect(sameConfiguration(centresOf(drawn).get(c)!, exo(c)), `atom ${c}`).toBe(true);
    const between = epoxideOn(m, 0, 1, 0.6);
    expect([...centresOf(between).keys()].sort()).toEqual([2, 5]);
    expect([0, 1].map((c) => unsureOf(between).said.get(at(between, c).id))).toEqual(Array(2).fill("No R or S: the small ring at it is drawn joined to opposite sides."));
    // (one end with a wedge says its own, and it stands)
    for (const stereo of ["up", "down"] as const) {
      const wedged: Model = { ...between, bonds: between.bonds.map((b, k) => (k === m.bonds.length ? { ...b, stereo, narrow: at(m, 0).id } : b)) };
      expect(centresOf(wedged).has(0), stereo).toBe(true);
    }
  }, measured(500));

  it("over the bridge of five of bicyclo[5.3.1]undecane, in no ring under eight atoms, it may be trans, as in trans-cyclooctene's oxide", () => {
    const m = drawnFromSmiles("C1CCC[C@H]2CCC[C@@H](C1)C2");
    const all = edges(m).flatMap(([i, j]) => HIGHS.map((high) => ({ i, j, is: cis(epoxideOn(m, i, j, high), i, j) })));
    const trans = all.filter((x) => x.is === false);
    expect(trans.length).toBeGreaterThan(0);
    // (atoms 0 to 3 and 9: the bridge of five; 5 to 7 the bridge of three, in a ring of six)
    for (const { i, j } of trans) for (const c of [i, j]) expect([0, 1, 2, 3, 9]).toContain(c);
  }, measured(800));
});
