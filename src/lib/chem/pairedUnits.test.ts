import { describe, expect, it } from "vitest";
import { molecule, moved, renumbered, shuffled, turn, type V } from "./superpose.fixtures";
import { superposed, type Superposed } from "./superpose";

const rad = Math.PI / 180;
const mirrored = (s: Superposed) => moved(s, ([x, y, z]) => [-x, y, z]);

/** What is said to be the other way round, or otherwise, of `b` where `a` is laid on it, and not to be told: every kind, those with something in them. */
const said = (a: Superposed, b: Superposed) => {
  const by = superposed(moved(a), b);
  if ("none" in by) return by;
  const { opposite, doubles, axes, metals, metalsUntold, handsUntold, mirror } = by;
  return Object.fromEntries(Object.entries({ opposite, doubles, axes, metals, metalsUntold, handsUntold, mirror }).filter(([, those]) => those !== undefined));
};
/** The same asked with either of the two moving: one answer, of molecules whose atoms are listed alike. */
const saidBothWays = (a: Superposed, b: Superposed) => {
  const one = said(a, b);
  expect(said(b, a)).toEqual(one);
  return one;
};

/** An ethene's two carbons on x with a group above and below the line at each end, in one plane: each an element, or none. */
const ethene = (one: [string?, string?], two: [string?, string?]): Superposed => {
  const atoms: [string, V][] = [["C", [0.67, 0, 0]], ["C", [-0.67, 0, 0]]];
  const bonds: [number, number, number][] = [[0, 1, 2]];
  [one, two].forEach((groups, end) =>
    groups.forEach((el, below) => {
      if (el) bonds.push([end, atoms.push([el, [end ? -1.45 : 1.45, below ? -1.3 : 1.3, 0]]) - 1, 1]);
    }),
  );
  return molecule(atoms, bonds);
};

/** A run of `n` double bonds on x with a chlorine and a hydrogen on each end, the far end's turned about it by `deg`. */
const run = (n: number, deg: number, hydrogens = true): Superposed => {
  const length = 1.31 * n;
  const atoms: [string, V][] = Array.from({ length: n + 1 }, (_, k): [string, V] => ["C", [1.31 * k, 0, 0]]);
  const bonds = Array.from({ length: n }, (_, k): [number, number, number] => [k, k + 1, 2]);
  const far = turn(deg, [1, 0, 0]);
  const add = (on: number, el: string, at: V) => bonds.push([on, atoms.push([el, at]) - 1, 1]);
  add(0, "Cl", [-0.87, 1.5, 0]);
  add(n, "Cl", far([length + 0.87, 1.5, 0]));
  if (hydrogens) {
    add(0, "H", [-0.54, -0.94, 0]);
    add(n, "H", far([length + 0.54, -0.94, 0]));
  }
  return molecule(atoms, bonds);
};

const CORNERS: V[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((x) => x / Math.sqrt(3)) as V);
const SQUARE: V[] = [[1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0]];
const OCTAHEDRON: V[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]];
/** The two axial donors of five first, then the three about them; and a square pyramid's apex first, then its base. */
const BIPYRAMID: V[] = [[0, 0, 1], [0, 0, -1], ...[0, 120, 240].map((a): V => [Math.cos(a * rad), Math.sin(a * rad), 0])];
const PYRAMID: V[] = [[0, 0, 1], ...[0, 90, 180, 270].map((a): V => [Math.sin(102 * rad) * Math.cos(a * rad), Math.sin(102 * rad) * Math.sin(a * rad), Math.cos(102 * rad)])];
/** A metal with a donor each way, 2.1 A off. */
const complex = (metal: string, donors: string[], ways: V[]) =>
  molecule([[metal, [0, 0, 0]], ...donors.map((el, k): [string, V] => [el, ways[k].map((x) => 2.1 * x) as V])], donors.map((_, k) => [0, k + 1, 1]));

/** Three ligands N-C-C-N round a metal, a propeller of one hand or the other: `lean`, how far each blade's ends stand from upright, in degrees. */
const propeller = (hand: 1 | -1, lean = 28): Superposed => {
  const at = (r: number, deg: number, z: number): V => [r * Math.cos(deg * rad), r * Math.sin(deg * rad), z];
  const atoms: [string, V][] = [["Co", [0, 0, 0]]];
  const bonds: [number, number, number][] = [];
  for (const t of [0, 120, 240]) {
    const n = atoms.length;
    atoms.push(["N", at(1.62, t - hand * lean, 1.12)], ["C", at(2.75, t - hand * 8, 0.74)], ["C", at(2.75, t + hand * 8, -0.74)], ["N", at(1.62, t + hand * lean, -1.12)]);
    bonds.push([0, n, 1], [n, n + 1, 1], [n + 1, n + 2, 1], [n + 2, n + 3, 1], [n + 3, 0, 1]);
  }
  return molecule(atoms, bonds);
};

/** Two flat rings of six on x, bonded, the one turned about the bond by `deg`: on the first a chlorine and a bromine beside it, on the other a fluorine and an iodine. */
const biaryl = (deg: number): Superposed => {
  const atoms: [string, V][] = [];
  const bonds: [number, number, number][] = [];
  [["Cl", "Br"], ["F", "I"]].forEach((beside, k) => {
    const n = atoms.length;
    const put = turn(k ? deg : 0, [1, 0, 0]);
    const out = (x: number, y: number) => put([(k ? 1 : -1) * (0.745 + x), y, 0]);
    atoms.push(...([[0, 0], [0.7, 1.21], [2.1, 1.21], [2.8, 0], [2.1, -1.21], [0.7, -1.21]] as const).map(([x, y]): [string, V] => ["C", out(x, y)]));
    atoms.push([beside[0], out(-0.1, 2.6)], [beside[1], out(-0.1, -2.6)]);
    bonds.push(...[0, 1, 2, 3, 4, 5].map((j): [number, number, number] => [n + j, n + ((j + 1) % 6), j % 2 ? 1 : 2]), [n + 1, n + 6, 1], [n + 5, n + 7, 1]);
  });
  bonds.push([0, 8, 1]);
  return molecule(atoms, bonds);
};

/** Six rings of six, each joined to the next to the same side, climbing by `rise` a turn: a helicene of one hand or, `rise` under 0, the other. Its inner rim first: 0 to 6, of which 1 to 5 are in two rings. */
const helicene = (rise: number, rings = 6, ends?: string): Superposed => {
  const at = (r: number, deg: number): V => [r * Math.cos(deg * rad), r * Math.sin(deg * rad), (rise * deg) / 360];
  const atoms: [string, V][] = [];
  for (const r of [1.4, 2.8]) for (let k = 0; k <= rings; k++) atoms.push(["C", at(r, 60 * k)]);
  const bonds: [number, number, number][] = [];
  const outer = (k: number) => rings + 1 + k;
  for (let k = 0; k <= rings; k++) bonds.push([k, outer(k), 1]);
  for (let k = 0; k < rings; k++) {
    const n = atoms.length;
    atoms.push(["C", at(3.7, 60 * k + 10.9)], ["C", at(3.7, 60 * k + 49.1)]);
    bonds.push([k, k + 1, 1], [outer(k), n, 1], [n, n + 1, 2], [n + 1, outer(k + 1), 1]);
  }
  if (ends) for (const [k, deg] of [[0, -35], [rings, 60 * rings + 35]]) {
    atoms.push([ends, at(2.1, deg)]);
    bonds.push([k, atoms.length - 1, 1]);
  }
  return molecule(atoms, bonds);
};
/** A ring of eight with a trans double bond, 0=1, the other six passing on one side of it. */
const transRing = molecule(
  [["C", [-0.67, 0, 0]], ["C", [0.67, 0, 0]], ["C", [1.2, 1.1, 0.8]], ["C", [1.3, 0.9, 2.3]], ["C", [0.7, -0.3, 2.8]], ["C", [-0.7, 0.3, 2.8]], ["C", [-1.3, -0.9, 2.3]], ["C", [-1.2, -1.1, 0.8]]],
  [[0, 1, 2], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 7, 1], [7, 0, 1]],
);

describe("what two molecules laid on each other hold otherwise", () => {
  it("a double bond, cis in the one and trans in the other: but-2-ene, and an oxime", () => {
    const [cis, trans] = [ethene(["C"], ["C"]), ethene(["C"], [undefined, "C"])];
    expect(saidBothWays(cis, trans)).toEqual({ doubles: [[0, 1]] });
    expect(said(cis, cis)).toEqual({});
    expect(said(trans, trans)).toEqual({});
    const oxime = (below: boolean) => {
      const s = ethene(["C", "Cl"], below ? [undefined, "O"] : ["O"]);
      return { ...s, atoms: s.atoms.map((a, k) => (k === 1 ? { ...a, el: "N" } : a)) };
    };
    expect(saidBothWays(oxime(true), oxime(false))).toEqual({ doubles: [[0, 1]] });
  });

  it("not where a C=N turns over by itself: an amidine's, whose N has a hydrogen beside it", () => {
    const amidine = (below: boolean) => {
      const s = ethene(["C", "N"], below ? [undefined, "C"] : ["C"]);
      return { ...s, atoms: s.atoms.map((a, k) => (k === 1 ? { ...a, el: "N" } : a)) };
    };
    expect(said(amidine(true), amidine(false))).toEqual({});
  });

  it("nor of a bond that is drawn double from one end and could as well be from the other: hexane-2,4-dionate's", () => {
    const dionate = (side: 1 | -1): Superposed => {
      const s = ethene(["O", "C"], side > 0 ? ["C"] : [undefined, "C"]);
      const more = [{ el: "O", x: -2.7, y: 1.3 * side, z: 0 }, { el: "C", x: -0.9, y: 2.7 * side, z: 0 }, { el: "C", x: -1.7, y: 4 * side, z: 0 }];
      return { atoms: [...s.atoms.map((v, k) => (k === 2 ? { ...v, charge: -1 } : v)), ...more], bonds: [...s.bonds, { a1: 4, a2: 5, order: 2 }, { a1: 4, a2: 6, order: 1 }, { a1: 6, a2: 7, order: 1 }] };
    };
    expect(said(dionate(1), dionate(-1))).toEqual({});
  });

  it("nor where no order says that a bond is a double one", () => {
    const single = (s: Superposed): Superposed => ({ ...s, bonds: s.bonds.map((b) => ({ ...b, order: 1 })), bondOrders: "unknown" });
    expect(said(single(ethene(["C"], ["C"])), single(ethene(["C"], [undefined, "C"])))).toEqual({});
  });

  it("nor of one so twisted that its groups do not agree, in whatever order they are listed", () => {
    const flat = ethene(["Cl", "C"], ["O", "F"]);
    // (both groups of the one end on one side of the bond)
    const twisted: Superposed = { ...flat, atoms: flat.atoms.map((v, k) => (k === 5 ? { ...v, y: 0.9, z: 0.9 } : v)) };
    const listed = (s: Superposed) => [[0, 1, 2, 3, 4], [4, 3, 2, 1, 0], [2, 0, 1, 4, 3], [1, 0, 2, 3, 4]].map((order) => ({ ...s, bonds: order.map((k) => s.bonds[k]) }));
    for (const one of listed(flat)) {
      for (const two of listed(twisted)) expect(saidBothWays(one, two)).toEqual({});
    }
    expect(saidBothWays(flat, ethene(["Cl", "C"], ["F", "O"]))).toEqual({ doubles: [[0, 1]] });
  });

  it("in a part two compounds share as in one compound: 1-chloropropene on 1-chlorobut-1-ene", () => {
    const propene = ethene(["Cl"], [undefined, "C"]);
    const [z, e] = [ethene(["Cl"], ["C"]), ethene(["Cl"], [undefined, "C"])].map((s): Superposed => {
      const c = s.atoms[3];
      return { atoms: [...s.atoms, { el: "C", x: c.x - 1.5, y: c.y, z: 0 }], bonds: [...s.bonds, { a1: 3, a2: 4, order: 1 }] };
    });
    expect(saidBothWays(propene, z)).toEqual({ doubles: [[0, 1]] });
    expect(saidBothWays(propene, e)).toEqual({});
  });

  it("two groups alike on one end are paired so that each stays on its side", () => {
    // (a chain on the other end that lies along the methyl beside it in the one, and along the other methyl in the other: by RMSD alone the two would be exchanged)
    const chain = (way: 1 | -1): Superposed => {
      const s = ethene(["C"], ["C", "C"]);
      const from = s.bonds.length;
      const more = [1, 2, 3, 4, 5].map((k) => ({ el: "C", x: 1.45 - 0.4 * k, y: 1.3 + way * 1.4 * k, z: 0.5 * k }));
      return { atoms: [...s.atoms, ...more], bonds: [...s.bonds, ...more.map((_, k) => ({ a1: k ? from + k : 2, a2: from + 1 + k, order: 1 }))] };
    };
    const by = superposed(moved(chain(1)), chain(-1));
    expect("pairs" in by && by.pairs.slice(0, 5)).toEqual([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]]);
    expect(said(chain(1), chain(-1))).toEqual({});
  });

  it("a butatriene's cis or trans, by all its atoms", () => {
    expect(saidBothWays(run(3, 0), run(3, 180))).toEqual({ doubles: [[0, 1, 2, 3]] });
    expect(said(run(3, 180), run(3, 180))).toEqual({});
  });

  it("an allene's axis: mirror images refused, and named where they are not quite", () => {
    expect(saidBothWays(run(2, 90), run(2, -90))).toEqual({ none: "mirror images" });
    expect(saidBothWays(run(2, 80), run(2, -100))).toEqual({ axes: [[0, 1, 2]] });
    expect(said(run(2, 90), run(2, 80))).toEqual({});
    // (whichever way the atoms are listed, and whichever group comes first)
    const order = shuffled(7);
    const other = said(run(2, 80), renumbered(run(2, -100), order)) as { axes: number[][] };
    expect(other.axes.map((run) => run.map((k) => order[k])).map((run) => (run[0] ? run.reverse() : run))).toEqual([[0, 1, 2]]);
  });

  it("without its hydrogens an allene's axis is not read: mirror images, and no more is said", () => {
    expect(saidBothWays(run(2, 90, false), run(2, -90, false))).toEqual({ mirror: true });
  });

  it("a metal's donors across from each other: cis and trans, fac and mer", () => {
    const planar = (...donors: string[]) => complex("Pt", donors, SQUARE);
    const [cis, trans] = [planar("Cl", "Cl", "N", "N"), planar("Cl", "N", "Cl", "N")];
    expect(saidBothWays(cis, trans)).toEqual({ metals: [0] });
    expect(said(cis, planar("N", "Cl", "Cl", "N"))).toEqual({});
    const six = (...donors: string[]) => complex("Co", donors, OCTAHEDRON);
    const [fac, mer] = [six("Cl", "Cl", "Cl", "N", "N", "N"), six("Cl", "Cl", "N", "Cl", "N", "N")];
    expect(saidBothWays(fac, mer)).toEqual({ metals: [0] });
    expect(said(mer, six("Cl", "N", "Cl", "Cl", "N", "N"))).toEqual({});
    // (a hydrogen on the metal is one of its donors, though it is paired with none)
    expect(saidBothWays(planar("H", "P", "Cl", "P"), planar("H", "P", "P", "Cl"))).toEqual({ metals: [0] });
  });

  it("a metal's hand: a propeller of three ligands, six donors all unlike, four at a tetrahedron's corners", () => {
    expect(saidBothWays(propeller(1), propeller(-1))).toEqual({ none: "mirror images" });
    expect(saidBothWays(propeller(1), propeller(-1, 20))).toEqual({ opposite: [0] });
    expect(said(propeller(1), propeller(1, 20))).toEqual({});
    const six = complex("Ir", ["Cl", "Br", "I", "N", "P", "S"], OCTAHEDRON);
    expect(saidBothWays(six, mirrored(six))).toEqual({ none: "mirror images" });
    const four = complex("Zn", ["Cl", "Br", "N", "S"], CORNERS);
    expect(saidBothWays(four, mirrored(four))).toEqual({ none: "mirror images" });
    expect(said(four, four)).toEqual({});
  });

  it("a main-group metal's as a transition metal's: tin and magnesium", () => {
    for (const metal of ["Sn", "Mg", "Ca", "Al", "Pb"]) {
      const six = (...donors: string[]) => complex(metal, donors, OCTAHEDRON);
      expect(saidBothWays(six("Cl", "Cl", "C", "C", "C", "C"), six("Cl", "C", "C", "Cl", "C", "C")), metal).toEqual({ metals: [0] });
      expect(saidBothWays(six("Cl", "Cl", "Cl", "N", "N", "N"), six("Cl", "Cl", "N", "Cl", "N", "N")), metal).toEqual({ metals: [0] });
      expect(said(six("Cl", "Cl", "C", "C", "C", "C"), six("C", "Cl", "Cl", "C", "C", "C")), metal).toEqual({});
    }
    const four = complex("Sn", ["Cl", "Br", "N", "S"], CORNERS);
    expect(saidBothWays(four, mirrored(four))).toEqual({ none: "mirror images" });
  });

  it("five donors: which two are the axial ones, which one the apex, and the one shape on the other", () => {
    for (const metal of ["Fe", "Cu", "Zn", "Sn", "P"]) {
      const [three, square] = [BIPYRAMID, PYRAMID].map((ways) => (...donors: string[]) => complex(metal, donors, ways));
      expect(saidBothWays(three("Cl", "Cl", "N", "N", "N"), three("Cl", "N", "Cl", "N", "N")), metal).toEqual({ metals: [0] });
      expect(saidBothWays(three("Cl", "Cl", "N", "N", "N"), three("N", "N", "N", "Cl", "Cl")), metal).toEqual({ metals: [0] });
      expect(said(three("Cl", "N", "Cl", "N", "N"), three("N", "Cl", "N", "N", "Cl")), metal).toEqual({});
      expect(saidBothWays(square("O", "N", "N", "N", "N"), square("N", "O", "N", "N", "N")), metal).toEqual({ metals: [0] });
      expect(saidBothWays(square("O", "Cl", "Cl", "N", "N"), square("O", "Cl", "N", "Cl", "N")), metal).toEqual({ metals: [0] });
      expect(said(square("O", "Cl", "Cl", "N", "N"), square("O", "N", "Cl", "Cl", "N")), metal).toEqual({});
      expect(saidBothWays(three("Cl", "Br", "N", "O", "S"), square("Cl", "Br", "N", "O", "S")), metal).toEqual({ metals: [0] });
      const all = three("Cl", "Br", "N", "O", "S");
      expect(saidBothWays(all, mirrored(all)), metal).toEqual({ none: "mirror images" });
    }
  });

  it("a metal square in the one and tetrahedral in the other is arranged otherwise", () => {
    expect(saidBothWays(complex("Ni", ["Cl", "Br", "N", "S"], SQUARE), complex("Ni", ["Cl", "Br", "N", "S"], CORNERS))).toEqual({ metals: [0] });
  });

  it("donors too far from any shape: said not to be told, and nothing where they stand alike all the same", () => {
    const heaped: V[] = [[1, 0, 0], [0.8, 0.6, 0], [0.8, -0.6, 0], [0.8, 0, 0.6], [0.8, 0, -0.6], [-1, 0, 0]];
    const donors = ["Cl", "Br", "I", "N", "P", "S"];
    const [one, six] = [complex("Ca", donors, heaped), complex("Ca", donors, OCTAHEDRON)];
    expect(saidBothWays(one, six)).toEqual({ metalsUntold: [0] });
    expect(said(one, one)).toEqual({});
    // (seven donors have no shape here: the same by their angles, or not told)
    const seven = (last: V) => complex("Zr", [...donors, "O"], [...OCTAHEDRON, last]);
    const [here, there]: V[] = [[0.6, 0.6, 0.53], [-0.6, -0.6, 0.53]];
    expect(said(seven(here), seven(here))).toEqual({});
    expect(saidBothWays(seven(here), seven(there))).toEqual({ metalsUntold: [0] });
  });

  it("two atoms of an alkene are one donor, and so are a ring's five", () => {
    // (ethene on a square metal, along the square's axis or in its plane: across from it is one and the same)
    const alkene = (across: "Cl" | "N", flat: boolean): Superposed => {
      const s = complex("Pt", ["Cl", "N", "Cl"], across === "Cl" ? [[0, 1, 0], [0, -1, 0], [-1, 0, 0]] : [[0, 1, 0], [-1, 0, 0], [0, -1, 0]]);
      const [y, z] = flat ? [0.7, 0] : [0, 0.7];
      return {
        atoms: [...s.atoms, { el: "C", x: 2, y, z }, { el: "C", x: 2, y: -y, z: -z }],
        bonds: [...s.bonds, { a1: 0, a2: 4, order: 1 }, { a1: 0, a2: 5, order: 1 }, { a1: 4, a2: 5, order: 1 }],
      };
    };
    expect(said(alkene("Cl", false), alkene("Cl", true))).toEqual({});
    expect(saidBothWays(alkene("Cl", false), alkene("N", true))).toEqual({ metals: [0] });
    const ring = (turned: number): Superposed => {
      const s = complex("Ru", ["Cl", "Br", "N"], [[0.8, 0, -0.6], [-0.4, 0.69, -0.6], [-0.4, -0.69, -0.6]]);
      const five = [0, 1, 2, 3, 4].map((k) => ({ el: "C", x: 1.2 * Math.cos((72 * k + turned) * rad), y: 1.2 * Math.sin((72 * k + turned) * rad), z: 1.8 }));
      return { atoms: [...s.atoms, ...five], bonds: [...s.bonds, ...five.flatMap((_, k) => [{ a1: 0, a2: 4 + k, order: 1 }, { a1: 4 + k, a2: 4 + ((k + 1) % 5), order: 1 }])] };
    };
    expect(said(ring(0), ring(30))).toEqual({});
    expect(saidBothWays(ring(0), mirrored(ring(0)))).toEqual({ none: "mirror images" });
  });

  it("the hand of a crowded biaryl, of a helicene and of a trans double bond in a ring of eight is not read: where the two are turned opposite ways, that these were not compared is said", () => {
    expect(saidBothWays(biaryl(80), biaryl(-80))).toEqual({ handsUntold: [[0, 8]], mirror: true });
    expect(saidBothWays(biaryl(80), biaryl(-65))).toEqual({ handsUntold: [[0, 8]] });
    // (one of them flat has no hand to compare)
    expect(saidBothWays(biaryl(80), biaryl(5))).toEqual({ handsUntold: [[0, 8]] });
    expect(saidBothWays(helicene(3.2), helicene(-3.2))).toEqual({ handsUntold: [[1, 2, 3, 4, 5]], mirror: true });
    expect(saidBothWays(transRing, mirrored(transRing))).toEqual({ handsUntold: [[0, 1]], mirror: true });
    // (a smaller one, held apart by what its two ends carry)
    expect(saidBothWays(helicene(3.2, 4, "Cl"), helicene(-3.2, 4, "Cl"))).toEqual({ handsUntold: [[1, 2, 3]], mirror: true });
  });

  it("nothing is said of such a place where the two are turned the same way, or can be paired so", () => {
    expect(said(biaryl(80), biaryl(65))).toEqual({});
    expect(said(helicene(3.2), helicene(2.6))).toEqual({});
    expect(said(transRing, transRing)).toEqual({});
    // (one ring the same on both sides, each group of it as good a partner as the other: mirror images as they stand, and no hand)
    const plain = (deg: number) => {
      const s = biaryl(deg);
      return { ...s, atoms: s.atoms.map((a, k) => (k === 15 ? { ...a, el: "F" } : a)) };
    };
    expect(said(plain(80), plain(-80))).toEqual({ mirror: true });
  });

  it("nor of one that turns over by itself: a biaryl with nothing beside its bond, four rings with nothing at the ends", () => {
    const open = (deg: number): Superposed => {
      const s = biaryl(deg);
      const keep = s.atoms.flatMap((_, k) => (k === 6 || k === 14 ? [] : [k]));
      return { atoms: keep.map((k) => s.atoms[k]), bonds: s.bonds.flatMap((b) => (keep.includes(b.a1) && keep.includes(b.a2) ? [{ ...b, a1: keep.indexOf(b.a1), a2: keep.indexOf(b.a2) }] : [])) };
    };
    expect(saidBothWays(open(80), open(-80))).toEqual({ mirror: true });
    expect(saidBothWays(helicene(3.2, 4), helicene(-3.2, 4))).toEqual({ mirror: true });
  });
});
