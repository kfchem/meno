// A structure read from a figure says "none is read" of a stereocentre only where the reading the page uses for the same structure
// (lib/layout/drawingOf `drawingRead`, lib/layout/drawn `readStereo`) reads none, in the reader's own words where its lines say why. Each
// structure here a stand-in made for the test.
import { describe, expect, it } from "vitest";
import type { FigureDrawn } from "../../../../lib/figure/drawn";
import atp from "../../../../lib/figure/fixtures/atp-rdkit.json";
import type { FigureRead, ReadAtom, ReadBond } from "../../../../lib/figure/read";
import { drawingModelOf, FISCHER_CROSS, NOT_DRAWN, structureOf } from "../../../../lib/figure/structure";
import { drawingRead } from "../../../../lib/layout/drawingOf";
import { readStereo, type DrawnAtom, type DrawnBond } from "../../../../lib/layout/drawn";
import { layout2D } from "../../../../lib/layout/engine";
import { fromSmiles } from "../../../../lib/layout/testdata/fromSmiles";
import { chair } from "../../../../lib/layout/testdata/projections";
import { figureFrom, figureLabels } from "./figures";
import type { FigureResult } from "./figurePlaces";

/** A bond on the page, in points. */
const L = 20;
type Spec = { atoms: [number, number, string?][]; bonds: ([number, number] | [number, number, 1 | 2 | 3] | [number, number, 1 | 2 | 3, Partial<ReadBond>])[] };
/** A figure read, from atoms in bond lengths with y up (the page's y turned down here) and bonds between them, `a` a wedge's narrow end. */
function figure(s: Spec): FigureRead {
  const atoms: ReadAtom[] = s.atoms.map(([x, y, label]) => ({ x: 100 + x * L, y: 100 - y * L, ...(label ? { label } : {}) }));
  const bonds: ReadBond[] = s.bonds.map(([a, b, order, more]) => ({ a, b, order: order ?? 1, ...(more ?? {}) }));
  return { atoms, bonds, bond: L, left: { letters: [] } };
}
/** A drawing of lib/layout (Meno's units, y up) as a figure read: its non-carbons labelled by element, with an OH's H. */
function fromDrawing(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): FigureRead {
  const atoms: ReadAtom[] = d.atoms.map((a) => ({ x: 100 + a.x * L, y: 100 - a.y * L, ...(a.el && a.el !== "C" ? { label: a.el === "O" && a.hs === 1 ? "OH" : a.el } : {}) }));
  const bonds: ReadBond[] = d.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order as 1 | 2 | 3, ...(b.bold ? { bold: true } : {}) }));
  return { atoms, bonds, bond: L * 1.5, left: { letters: [] } };
}

const NOTES = /none is read|no configuration is read/;
/** The atoms, by index, a structure read from `f` says no configuration is read at - and what each says. */
function noted(f: FigureRead): Map<number, string> {
  const s = structureOf(f, figureLabels);
  return new Map(s.atoms.flatMap((a, i) => a.unsure?.filter((u) => NOTES.test(u)).map((u): [number, string] => [i, u]) ?? []));
}
/** The atoms, by index, the page's reading of the same structure reads a configuration at. */
function pageRead(f: FigureRead): number[] {
  return [...drawingRead(drawingModelOf(structureOf(f, figureLabels))).read].sort((p, q) => p - q);
}

// (a zigzag of five carbons, C1..C5 as atoms 0..4, with an OH on C2, C3 and C4 - atoms 5, 6, 7 - drawn as `looks` gives)
const triol = (looks: [Partial<ReadBond>, Partial<ReadBond>]): Spec => ({
  atoms: [[0, 0], [0.87, 0.5], [1.73, 0], [2.6, 0.5], [3.46, 0], [0.87, 1.5, "OH"], [1.73, -1, "OH"], [2.6, 1.5, "OH"]],
  bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [1, 5, 1, looks[0]], [2, 6], [3, 7, 1, looks[1]]],
});
// (CH(OH)(Cl)CH3, its centre atom 0, its methyl's bond `look`)
const chloro = (look: Partial<ReadBond>, methyl: [number, number, string?][] = [[-0.87, -0.5]], more: Spec["bonds"] = []): Spec => ({
  atoms: [[0, 0], [0, 1, "OH"], [0.87, -0.5, "Cl"], ...methyl],
  bonds: [[0, 1], [0, 2], [0, 3, 1, look], ...more],
});
// (a carbon, atom 0, with a hashed line to its OH, an ethyl, a bold line to a methyl and `last` - a methyl where none is given)
const quaternary = (last?: string): Spec => ({
  atoms: [[0, 0], [0, 1, "OH"], [0.87, -0.5], [-0.87, -0.5], [1.73, 0], last ? [0, -1, last] : [0, -1]],
  bonds: [[0, 1, 1, { either: true }], [0, 2], [2, 4], [0, 3, 1, { bold: true }], [0, 5]],
});
// (a ring of six about (cx, cy), one bond long, its first atom down-right... on round)
const ring6 = (cx: number, cy: number): [number, number][] => [30, -30, -90, -150, 150, 90].map((d) => [cx + Math.cos((d * Math.PI) / 180), cy + Math.sin((d * Math.PI) / 180)]);

describe("the figure's note of a stereocentre none is read at", () => {
  it("nothing drawn at it: the present words; a wedge narrow at it: none", () => {
    expect([...noted(figure(chloro({})))]).toEqual([[0, NOT_DRAWN]]);
    expect(noted(figure(chloro({ stereo: "up" }))).size).toBe(0);
  });

  it("a bold plain bond to a methyl, no wedge: read as the solid wedge it stands for - no note", () => {
    const f = figure(chloro({ bold: true }));
    expect(noted(f).size).toBe(0);
    expect(pageRead(f)).toEqual([0]);
  });

  it("a bold plain bond to a phenyl, no wedge: the ipso carbon no place for a stereocentre - read, no note", () => {
    const ph = ring6(-1.73, -1);
    const f = figure(
      chloro({ bold: true }, ph, [
        [3, 4, 2],
        [4, 5],
        [5, 6, 2],
        [6, 7],
        [7, 8, 2],
        [8, 3],
      ]),
    );
    expect(noted(f).size).toBe(0);
    expect(pageRead(f)).toEqual([0]);
  });

  it("a hashed line between two stereocentres: the words the reader gives, where before the figure said nothing", () => {
    // (2,3-butanediol: C2 atom 0, C3 atom 3, the C2-C3 bond even hashes)
    const f = figure({
      atoms: [[0, 0], [-0.87, 0.5], [0.87, 0.5, "OH"], [0, -1], [-0.87, -1.5], [0.87, -1.5, "OH"]],
      bonds: [[0, 1], [0, 2], [0, 3, 1, { either: true }], [3, 4], [3, 5]],
    });
    const said = noted(f);
    expect(said.get(0)).toBe("A hashed line between two stereocentres states neither: none is read here.");
    expect(said.get(3)).toBe(said.get(0));
  });

  it("a wedge whose narrow end the figure does not show is narrow at the candidate centre: a sulfoxide's S, a phosphine's P - read, no note", () => {
    // (ethyl methyl sulfoxide: S atom 0, its O, the ethyl, and the methyl - atom 4 - on a wedge only known to face from the methyl)
    const sulfoxide = figure({
      atoms: [[0, 0, "S"], [0, 1, "O"], [0.87, -0.5], [1.73, 0], [-0.87, -0.5]],
      bonds: [[0, 1, 2], [0, 2], [2, 3], [4, 0, 1, { stereo: "up", facing: true }]],
    });
    expect(noted(sulfoxide).size).toBe(0);
    expect(pageRead(sulfoxide)).toEqual([0]);
    // (methylethylpropylphosphine: P atom 0, the methyl - atom 6 - on the wedge so)
    const phosphine = figure({
      atoms: [[0, 0, "P"], [0.87, 0.5], [1.73, 0], [0, -1], [0.87, -1.5], [1.73, -1], [-0.87, 0.5]],
      bonds: [[0, 1], [1, 2], [0, 3], [3, 4], [4, 5], [6, 0, 1, { stereo: "up", facing: true }]],
    });
    expect(noted(phosphine).size).toBe(0);
    expect(pageRead(phosphine)).toEqual([0]);
  });

  it("a Fischer projection's cross keeps its words", () => {
    const f = figure({
      atoms: [[0, 0], [0, 1], [0, -1], [-1, -1.5], [1, 0, "OH"], [-1, 0, "Br"]],
      bonds: [[0, 1], [0, 2], [2, 3], [0, 4], [0, 5]],
    });
    expect([...noted(f)]).toEqual([[0, FISCHER_CROSS]]);
  });
});

describe("which centres the note is on: those the core leaves open (lib/chem/identity `placesOpen`), with what the drawing reads", () => {
  // (each a known answer worked by hand from the structure's symmetry; the centres by atom index)
  const at = (f: FigureRead) => [...noted(f).keys()].sort((p, q) => p - q);

  it("pentane-2,3,4-triol: C3 noted wherever its two arms can be told apart", () => {
    // (C2, C3, C4 are atoms 1, 2, 3. Both OH wedged up on this zigzag: the mirror through C3 takes C2 onto C4, so they are opposite,
    //  (2R,4S) - C3 pseudo-asymmetric, its two ways two compounds (the two meso forms). One up and one down: (2R,4R) or (2S,4S), the
    //  turn about C3 takes one arm onto the other - C3 says nothing. One read: the other open, so its arms cannot be swapped - C3 too)
    expect(at(figure(triol([{ stereo: "up" }, { stereo: "up" }])))).toEqual([2]);
    expect(at(figure(triol([{ stereo: "up" }, { stereo: "down" }])))).toEqual([]);
    expect(at(figure(triol([{ stereo: "up" }, {}])))).toEqual([2, 3]);
    expect(at(figure(triol([{}, {}])))).toEqual([1, 2, 3]);
  });

  it("1,4-dimethylcyclohexane drawn flat: each centre noted, and the far one where the near one is wedged", () => {
    // (ring atoms 0..5, C1 atom 0 and C4 atom 3 across it, their methyls atoms 6 and 7: cis and trans are two compounds, so each centre
    //  says something, however flat the ring is drawn)
    const ring = ring6(0, 0);
    const spec = (look: Partial<ReadBond>): Spec => ({
      atoms: [...ring, [2 * ring[0][0], 2 * ring[0][1]], [2 * ring[3][0], 2 * ring[3][1]]],
      bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6, 1, look], [3, 7]],
    });
    expect(at(figure(spec({})))).toEqual([0, 3]);
    expect(at(figure(spec({ stereo: "up" })))).toEqual([3]);
    // (methylcyclohexane: its C1's two arms are the ring's two ways round, alike - no note)
    expect(at(figure({ atoms: [...ring, [2 * ring[0][0], 2 * ring[0][1]]], bonds: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6]] }))).toEqual([]);
  });

  it("a deuterium drawn on a carbon (its label 2H, the 2 set high) is an atom of its own, not one of its hydrogens: CHD(OH)CH3 noted, CHD(CH3)2 not", () => {
    expect(at(figure({ atoms: [[0, 0], [0, 1, "OH"], [0.87, -0.5, "2H"], [-0.87, -0.5]], bonds: [[0, 1], [0, 2], [0, 3]] }))).toEqual([0]);
    expect(at(figure({ atoms: [[0, 0], [0, 1], [0.87, -0.5, "2H"], [-0.87, -0.5]], bonds: [[0, 1], [0, 2], [0, 3]] }))).toEqual([]);
  });

  it("an isopropyl's CH is not noted, the centre beside it is", () => {
    // ((CH3)2CH-CH(OH)Cl: the centre atom 0, the isopropyl's CH atom 3, its two methyls alike)
    expect(at(figure(chloro({}, [[-0.87, -0.5], [-1.73, 0], [-0.87, -1.5]], [[3, 4], [3, 5]])))).toEqual([0]);
  });

  it("a phosphate diester's P is not noted: its two end O are one form, whichever is drawn double", () => {
    // (MeO-P(=O)(OH)-OEt: the P atom 0)
    const f = figure({
      atoms: [[0, 0, "P"], [0, 1, "O"], [0.87, -0.5, "OH"], [-0.87, -0.5, "O"], [-1.73, 0], [0, -1, "O"], [0.87, -1.5], [1.73, -1]],
      bonds: [[0, 1, 2], [0, 2], [0, 3], [3, 4], [0, 5], [5, 6], [6, 7]],
    });
    expect(at(f)).toEqual([]);
    // (and ATP as a figure draws it: none at any of its three P)
    const r = figureFrom(atp as unknown as FigureDrawn, "a".repeat(64), 0) as FigureResult;
    const said = r.model.atoms.filter((a) => a.unsure?.said.some((s) => NOTES.test(s)));
    expect(r.model.atoms.filter((a) => a.el === "P")).toHaveLength(3);
    expect(said.filter((a) => a.el === "P")).toEqual([]);
  });
});

describe("a ring drawn in perspective, its depth recognised as the page recognises it", () => {
  it("a chair of trans-1,2-dimethylcyclohexane, both methyls equatorial: its two centres read - no note", () => {
    const d = chair({ 0: "equatorial", 1: "equatorial" });
    const flat = { atoms: d.atoms.map(({ z: _z, centre: _c, ...a }) => a), bonds: d.bonds };
    // (the page's reading of the same drawing reads both)
    expect(readStereo(flat.atoms, flat.bonds).tetra.size).toBe(2);
    const f = fromDrawing(flat);
    expect(noted(f).size).toBe(0);
    expect(pageRead(f)).toEqual([0, 1]);
  });

  it("norbornan-2-ol drawn bond by bond as the engine draws it, its near edge bold: every centre read - no note", () => {
    const input = fromSmiles("O[C@@H]1C[C@@H]2CC[C@H]1C2");
    const out = layout2D(input);
    const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({ x: out.x[i], y: out.y[i], hs: a.hs ?? 0, el: a.el }));
    const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
    // (its nearest ring bond, by the depth the engine drew, bold)
    const ringC = (b: DrawnBond) => atoms[b.a].el === "C" && atoms[b.b].el === "C";
    const k = bonds
      .map((b, j) => ({ j, z: (out.depth[b.a] ?? -Infinity) + (out.depth[b.b] ?? -Infinity), ok: ringC(b) }))
      .filter((x) => x.ok)
      .sort((p, q) => q.z - p.z)[0].j;
    bonds[k] = { ...bonds[k], bold: true };
    expect(readStereo(atoms, bonds).tetra.size).toBe(3);
    const f = fromDrawing({ atoms, bonds });
    expect(noted(f).size).toBe(0);
    expect(pageRead(f)).toHaveLength(3);
  });
});

describe("the figure's note and the page's reading never contradict each other", () => {
  const cases: [string, Spec][] = [
    ["nothing drawn", chloro({})],
    ["a wedge", chloro({ stereo: "up" })],
    ["a bold line to a methyl", chloro({ bold: true })],
    ["a hashed line to a methyl", chloro({ either: true })],
    ["pentane-2,3,4-triol, up and down", triol([{ stereo: "up" }, { stereo: "down" }])],
    ["pentane-2,3,4-triol, bold and hashed lines", triol([{ bold: true }, { either: true }])],
    // (2-chlorobutan-2-ol: C2, atom 0, with its OH, its ethyl, a methyl and a Cl)
    ["a quaternary centre, a bold methyl and a hashed line to its OH", quaternary("Cl")],
    // (2-methylbutan-2-ol: the same drawing with a second methyl for the Cl - C2's two methyls alike, so no stereocentre)
    ["2-methylbutan-2-ol, a bold methyl and a hashed line to its OH", quaternary()],
  ];
  it.each(cases)("%s: no note where the reading reads one", (_what, spec) => {
    const f = figure(spec);
    const read = new Set(pageRead(f));
    expect([...noted(f).keys()].filter((i) => read.has(i))).toEqual([]);
  });
  it("a quaternary centre with a bold methyl and a hashed line to its OH is read", () => {
    expect(pageRead(figure(cases[6][1]))).toContain(0);
  });
  it("2-methylbutan-2-ol's C2, its two methyls alike, is no stereocentre: nothing read there", () => {
    expect(pageRead(figure(cases[7][1]))).toEqual([]);
  });
});
