import { describe, expect, it } from "vitest";
import { arrangementDecides, arrangementKey, arrangementsIn3d, shapedIn3d } from "./arrangement";
import { identityKey } from "./identity";
import { arrangementsIn, leastTurned, type Polyhedral, type Shape } from "./perception/polyhedral";

// A complex of five or six donors in 3D: its two hands, its axial and equatorial places, its apex, at ideal places and at places thrown
// from them, and half-way between two shapes.

type V = [number, number, number];
const deg = Math.PI / 180;
const toward = (from: number, about: number): V => [Math.sin(from * deg) * Math.cos(about * deg), Math.sin(from * deg) * Math.sin(about * deg), Math.cos(from * deg)];
const round = (n: number, from: number) => Array.from({ length: n }, (_, k) => toward(from, (360 * k) / n));
/** Each shape's corners, in the order it names them. */
const PLACES: Record<Shape, V[]> = { "OC-6": [toward(0, 0), toward(180, 0), ...round(4, 90)], "TBPY-5": [toward(0, 0), toward(180, 0), ...round(3, 90)], "SPY-5": [toward(0, 0), ...round(4, 100)] };
const SHAPES = Object.keys(PLACES) as Shape[];
/** Numbers from 0 to 1, the same each run. */
const numbers = (seed: number) => () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
const unit = (v: V): V => v.map((x) => x / Math.hypot(...v)) as V;
/** `v` turned away from itself by up to `most` degrees, any way. */
const thrown = (v: V, most: number, next: () => number): V => {
  const any = unit([next() - 0.5, next() - 0.5, next() - 0.5]);
  const along = any[0] * v[0] + any[1] * v[1] + any[2] * v[2];
  const side = unit([any[0] - along * v[0], any[1] - along * v[1], any[2] - along * v[2]]);
  const by = next() * most * deg;
  return v.map((x, k) => x * Math.cos(by) + side[k] * Math.sin(by)) as V;
};
/** A centre `el` at the origin with an end atom of each of `ends`, the one at each corner of `shape` in turn; `places` instead of the ideal ones. */
const complex = (el: string, shape: Shape, ends: readonly string[], places: readonly V[] = PLACES[shape]) => ({
  atoms: [{ el }, ...ends.map((e) => ({ el: e }))],
  bonds: ends.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 })),
  xyz: [0, 0, 0, ...places.flatMap((p) => p.map((x) => 2 * x))],
});
type Molecule = ReturnType<typeof complex>;
const key = (m: Molecule) => arrangementKey(m.atoms, m.bonds, m.xyz);
const read = (m: Molecule) => shapedIn3d(m.atoms, m.bonds, m.xyz, arrangementsIn3d(m.atoms, m.bonds, m.xyz));
const mirror = (m: Molecule): Molecule => ({ ...m, xyz: m.xyz.map((x, i) => (i % 3 ? x : -x)) });

describe("a complex of five or six donors in 3D", () => {
  it("every arrangement of donors all different is read as itself, its mirror image as another", () => {
    const ends = ["F", "Cl", "Br", "I", "N", "O"];
    for (const [shape, count] of [["OC-6", 30], ["TBPY-5", 20], ["SPY-5", 30]] as const) {
      const p: Polyhedral = { metal: 0, shape, sites: PLACES[shape].map((_, i) => i) };
      const keys = arrangementsIn(p).map(({ sites }) => {
        const m = complex("Co", shape, sites.map((i) => ends[i]));
        expect([key(m) === key(mirror(m)), read(m).unread]).toEqual([false, []]);
        return key(m);
      });
      expect([shape, new Set(keys).size]).toEqual([shape, count]);
    }
  });

  it("places thrown by up to 15 degrees are never read as another arrangement, an octahedron's always as its own", () => {
    for (const shape of SHAPES) {
      const next = numbers(17);
      const own = PLACES[shape].map((_, i) => i + 1).join();
      let itself = 0;
      for (let k = 0; k < 2000; k++) {
        const m = complex("Co", shape, PLACES[shape].map(() => "Cl"), PLACES[shape].map((v) => thrown(v, 15, next)));
        const { shaped } = read(m);
        if (shaped.length) expect(`${shaped[0].shape} ${leastTurned(shape, shaped[0].sites).join()}`, `${shape} ${k}`).toBe(`${shape} ${own}`);
        itself += shaped.length;
      }
      expect(itself, shape).toBeGreaterThanOrEqual(shape === "OC-6" ? 2000 : 1500);
    }
  });

  it("axial and equatorial, apical and basal are two; Fe(CO)5's likes are one in either shape", () => {
    const of = (el: string, shape: Shape, ...ends: string[]) => key(complex(el, shape, ends));
    expect(of("Fe", "TBPY-5", "P", "C", "C", "C", "C")).not.toBe(of("Fe", "TBPY-5", "C", "C", "P", "C", "C"));
    expect(of("Fe", "TBPY-5", "P", "C", "C", "C", "C")).toBe(of("Fe", "TBPY-5", "C", "P", "C", "C", "C"));
    expect(of("V", "SPY-5", "O", "Cl", "Cl", "Cl", "Cl")).not.toBe(of("V", "SPY-5", "Cl", "O", "Cl", "Cl", "Cl"));
    expect(new Set([of("P", "TBPY-5", "Cl", "Cl", "F", "F", "F"), of("P", "TBPY-5", "Cl", "F", "Cl", "F", "F"), of("P", "TBPY-5", "F", "F", "Cl", "Cl", "F")]).size).toBe(3);
    expect(of("Mo", "TBPY-5", "Cl", "Cl", "Cl", "Cl", "Cl")).toBe(of("Mo", "SPY-5", "Cl", "Cl", "Cl", "Cl", "Cl"));
  });

  /** [Co(en)3]3+'s Co, N and C, its chelates at neighbouring corners, each C a little way out from its N. */
  const tris = (places: readonly V[] = PLACES["OC-6"]): Molecule => {
    const m = complex("Co", "OC-6", ["N", "N", "N", "N", "N", "N"], places);
    for (const [p, q] of [[0, 2], [3, 4], [5, 1]]) {
      const [a, b] = [places[p], places[q]];
      const n = m.atoms.length;
      m.atoms.push({ el: "C" }, { el: "C" });
      m.bonds.push({ a1: p + 1, a2: n, order: 1 }, { a1: n, a2: n + 1, order: 1 }, { a1: n + 1, a2: q + 1, order: 1 });
      m.xyz.push(...a.map((x, k) => 2.4 * x + 0.6 * b[k]), ...b.map((x, k) => 2.4 * x + 0.6 * a[k]));
    }
    return m;
  };

  it("Lambda and Delta [Co(en)3]3+ are two, and ten conformers of the one are one", () => {
    const next = numbers(5);
    const ten = Array.from({ length: 10 }, () => tris(PLACES["OC-6"].map((v) => thrown(v, 12, next))));
    expect([new Set(ten.map(key)).size, new Set(ten.map((m) => key(mirror(m)))).size, key(ten[0]) === key(mirror(ten[0]))]).toEqual([1, 1, false]);
    // (the key a SMILES or a drawing that states the same writes: identity's, the hand with it)
    const [x] = read(tris()).shaped;
    const m = tris();
    const input = { atoms: m.atoms.map((a) => ({ ...a, hs: 0 })), bonds: m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })) };
    expect(key(m)).toBe(identityKey({ ...input, shaped: [x] }));
  });

  it("half-way between two shapes is not read, and is the same as neither", () => {
    // (Berry's turn of five donors: a bipyramid's axis bent and one of its angles opened till it is a square pyramid)
    const berry = (t: number): V[] => {
      // (about the third donor: the axis from 180 to 160, the other two's angle from 120 to 160)
      const [axis, open] = [90 + 10 * t, 120 - 20 * t];
      return [toward(axis, 0), toward(axis, 180), toward(0, 0), toward(open, 90), toward(open, 270)];
    };
    const ends = ["Cl", "C", "P", "C", "C"];
    const at = (t: number) => complex("Fe", "TBPY-5", ends, berry(t));
    expect([read(at(0)).shaped[0].shape, read(at(1)).shaped[0].shape, read(at(0.5))]).toEqual(["TBPY-5", "SPY-5", { shaped: [], unread: [0] }]);
    expect(key(at(0.5))).toContain("not read at Fe");
    expect(new Set([0, 0.5, 1].map((t) => key(at(t)))).size).toBe(3);
    // (a trigonal prism of six is no octahedron; where it makes one compound either way, nothing is said)
    const prism = [...round(3, 49), ...round(3, 131)];
    expect(key(complex("Co", "OC-6", ["F", "Cl", "Br", "I", "N", "O"], prism))).toContain("not read at Co");
    expect(key(complex("W", "OC-6", ["C", "C", "C", "C", "C", "C"], prism))).toBe(key(complex("W", "OC-6", ["C", "C", "C", "C", "C", "C"])));
  });

  it("decides which compound it is only where the same donors can stand another way: counted by hand", () => {
    /** Donors at ±x, ±y, ±z in turn, those of `bridged` joined two by two by a CH2CH2, as an ethylenediamine's N are. */
    const six: V[] = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const decides = (el: string, ends: readonly string[], bridged: readonly [number, number][] = []) => {
      const atoms = [{ el }, ...ends.map((e) => ({ el: e }))];
      const bonds = ends.map((_, k) => ({ a1: 0, a2: k + 1, order: 1 }));
      const xyz = [0, 0, 0, ...ends.flatMap((_, k) => six[k].map((x) => 2.1 * x))];
      for (const [p, q] of bridged) {
        const at = atoms.length;
        for (const [k, w] of [[p, q], [q, p]]) {
          atoms.push({ el: "C" });
          xyz.push(...[0, 1, 2].map((x) => 3.1 * six[k - 1][x] + 0.8 * six[w - 1][x]));
        }
        bonds.push({ a1: p, a2: at, order: 1 }, { a1: at, a2: at + 1, order: 1 }, { a1: at + 1, a2: q, order: 1 });
      }
      return arrangementDecides(atoms, bonds, xyz);
    };
    const [cl4, cl4br2] = [["Cl", "Cl", "Cl", "Cl"], ["Cl", "Br", "Cl", "Br", "Cl", "Cl"]];
    // (one way each: all alike, one unlike the rest, a chelate whose two N cannot lie across)
    expect([decides("Pt", cl4), decides("Pt", ["Cl", "Cl", "Cl", "Br"]), decides("Co", [...cl4, "Cl", "Cl"]), decides("Co", [...cl4, "Cl", "Br"])]).toEqual([[], [], [], []]);
    expect([decides("Pt", ["N", "N", "Cl", "Cl"], [[1, 2]]), decides("Pt", ["N", "N", "N", "N"], [[1, 2], [3, 4]]), decides("Co", ["N", "N", ...cl4], [[1, 2]])]).toEqual([[], [], []]);
    // (cis or trans; six unlike; the two hands of three chelates)
    expect([decides("Pt", ["Cl", "Cl", "N", "N"]), decides("Co", cl4br2), decides("Co", ["F", "Cl", "Br", "I", "N", "O"])]).toEqual([[0], [0], [0]]);
    expect(decides("Co", ["N", "N", "N", "N", "N", "N"], [[1, 2], [3, 5], [4, 6]])).toEqual([0]);
    // (five on an axis and round a middle: P on the axis or not; and no metal)
    const five = (ends: string[]) => complex("Fe", "TBPY-5", ends);
    const at = (m: ReturnType<typeof complex>) => arrangementDecides(m.atoms, m.bonds, m.xyz);
    expect([at(five(["P", "C", "C", "C", "C"])), at(five(["C", "C", "C", "C", "C"])), decides("C", ["F", "Cl", "Br", "I"])]).toEqual([[0], [], []]);
    // (half-way between two shapes, and so not read: it decides all the same, where another would be another compound)
    expect(at(complex("Co", "OC-6", ["F", "Cl", "Br", "I", "N", "O"], [...PLACES["TBPY-5"], toward(45, 60)]))).toEqual([0]);
  });
});
