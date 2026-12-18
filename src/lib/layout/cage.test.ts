import { describe, expect, it } from "vitest";
import { axialOut, drawnAsChairOrBoat, flatCost, idealPolyhedron, keepsConfigurations, projectCage, putBackTurned, solidOf, type Vec3 } from "./cage";
import { cageCore, isCage } from "../chem/perception/cages";
import { readSmiles } from "../chem/smiles";
import { kekuleOrders } from "../chem/kekulize";
import { implicitHydrogens } from "../chem/molecule";
import { layout2D } from "./engine";
import { perceive, type LayoutInput } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";
import { asSeen, shuffled, SHUFFLE_SEEDS } from "./testdata/shuffled";
import { prism } from "./testdata/polyhedra";
import { CROSSING_LEAST_ANGLE_DEG, passesBehind } from "../chem/layout2d";
import { measured } from "../../testing/timeouts";

/** Carbons joined by the bonds given. */
const carbons = (n: number, bonds: [number, number, number?][]): LayoutInput => ({
  atoms: Array.from({ length: n }, () => ({ el: "C" })),
  bonds: bonds.map(([a, b, order]) => ({ a, b, order: order ?? 1 })),
});

// norbornane (0-6, the bridge 6 between 0 and 3) with a benzene ring fused on its side 1-2
const norbornane: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [0, 6], [6, 3]];
const benzoNorbornene = carbons(11, [...norbornane, [1, 7, 2], [7, 8], [8, 9, 2], [9, 10], [10, 2, 2]]);

describe("a cage within a ring system", () => {
  it("is the rings bridged to one another, without the rings fused to them", () => {
    const mol = perceive(benzoNorbornene);
    const core = cageCore(mol, mol.systems[0])!;
    expect(core.atoms.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("is none in a cage as a whole, or in rings only fused", () => {
    const cage = perceive(carbons(7, norbornane));
    expect(cageCore(cage, cage.systems[0])).toBeNull();
    const naphthalene = perceive(carbons(10, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [4, 6], [6, 7], [7, 8], [8, 9], [9, 5]]));
    expect(cageCore(naphthalene, naphthalene.systems[0])).toBeNull();
  });

  it("is read the same whichever smallest set of rings the system was given - paeoniflorin's six-membered ring one of three, ibogaine's isoquinuclidine two of three", () => {
    const read = (smiles: string) => {
      const g = fromSmiles(smiles);
      return [g, ...SHUFFLE_SEEDS.map((seed) => shuffled(g, seed))].map((h) => {
        const mol = perceive(h);
        const sys = mol.systems.reduce((b, s) => (s.atoms.length > b.atoms.length ? s : b));
        const core = cageCore(mol, sys);
        return `${isCage(mol, sys)} ${core ? core.atoms.map((a) => mol.el[a]).sort().join("") : "-"}`;
      });
    };
    const paeoniflorin = "C[C@]12C[C@@]3([C@@H]4C[C@]1([C@@]4([C@H](O2)O3)COC(=O)C5=CC=CC=C5)O[C@H]6[C@@H]([C@H]([C@@H]([C@H](O6)CO)O)O)O)O";
    expect(new Set(read(paeoniflorin))).toEqual(new Set(["false -"]));
    const ibogaine = "CC[C@H]1C[C@@H]2C[C@@H]3[C@H]1N(C2)CCC4=C3NC5=C4C=C(C=C5)OC";
    expect(new Set(read(ibogaine))).toEqual(new Set(["false CCCCCCCN"]));
  });

  it("is drawn flat where the whole lies flat without a fault", () => {
    expect(layout2D(benzoNorbornene).solid.some(Boolean)).toBe(false);
  });

  it("is drawn in perspective where the whole will not lie flat - adamantane with a ring fused on its side - every bond whole", () => {
    const fused: [number, number, number?][] = [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [5, 6], [6, 7], [7, 8], [8, 1], [7, 9], [9, 3],
      [0, 10], [10, 11, 2], [11, 12], [12, 13, 2], [13, 14], [14, 1],
    ];
    const input = carbons(15, fused);
    // (the cage in perspective; the ring fused on its side, with its double
    // bonds, flat onto it)
    const { x, y, depth } = layout2D(input);
    expect(depth.slice(0, 10).every((d) => d != null)).toBe(true);
    for (const { a, b } of input.bonds) expect(Math.hypot(x[a] - x[b], y[a] - y[b])).toBeGreaterThan(0.6);
    // (the whole engine on the fused adamantane: about a second alone, a few
    // times that on a machine busy with the rest of the tests)
  }, measured(1_800));
});

describe("a six-membered ring drawn as a chair or a boat", () => {
  // the template's chair: two zigzags 15 degrees off level, joined by two bonds 60 degrees steep
  const c = Math.cos((15 * Math.PI) / 180);
  const s = Math.sin((15 * Math.PI) / 180);
  const o = { x: -Math.cos(Math.PI / 3), y: -Math.sin(Math.PI / 3) };
  const chair = [
    { x: 0, y: 0 },
    { x: c, y: s },
    { x: c + o.x, y: s + o.y },
    { x: o.x, y: o.y + 2 * s },
    { x: -c + o.x, y: s + o.y },
    { x: -c, y: s },
  ];
  it("is told by its shape, any way round, mirrored or at any size", () => {
    const turned = chair.map((p) => ({ x: 3 * (p.x * Math.cos(1) - p.y * Math.sin(1)) + 5, y: 3 * (p.x * Math.sin(1) + p.y * Math.cos(1)) - 2 }));
    expect(drawnAsChairOrBoat(turned)).toBe(true);
    expect(drawnAsChairOrBoat(chair.map((p) => ({ x: -p.x, y: p.y })))).toBe(true);
    expect(drawnAsChairOrBoat([...chair.slice(2), ...chair.slice(0, 2)].reverse())).toBe(true);
  });

  it("is not a regular hexagon, nor a chair pulled out of its shape", () => {
    const hexagon = Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3) }));
    expect(drawnAsChairOrBoat(hexagon)).toBe(false);
    expect(drawnAsChairOrBoat(chair.map((p, k) => (k === 3 ? { x: p.x + 0.25, y: p.y + 0.2 } : p)))).toBe(false);
  });
});

describe("a solid found from its bonds", () => {
  const fromSmiles = (smiles: string) => {
    const s = readSmiles(smiles);
    const orders = kekuleOrders(s.atoms, s.bonds);
    const sum = s.atoms.map(() => 0);
    s.bonds.forEach((b, i) => ([sum[b.a1], sum[b.a2]] = [sum[b.a1] + orders[i], sum[b.a2] + orders[i]]));
    return perceive({
      atoms: s.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? implicitHydrogens(a.el, sum[i]), ...(a.tetra ? { tetra: a.tetra } : {}) })),
      bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    });
  };
  const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  /** The torsion a-b-c-d, in degrees. */
  const torsion = (X: Map<number, Vec3>, a: number, b: number, c: number, d: number) => {
    const [pa, pb, pc, pd] = [a, b, c, d].map((v) => X.get(v)!);
    const n1 = cross(sub(pb, pa), sub(pc, pb));
    const n2 = cross(sub(pc, pb), sub(pd, pc));
    const b2 = sub(pc, pb);
    const m = cross(n1, b2.map((v) => v / Math.hypot(...b2)) as Vec3);
    return (Math.atan2(dot(m, n2), dot(n1, n2)) * 180) / Math.PI;
  };
  const angle = (X: Map<number, Vec3>, a: number, b: number, c: number) => {
    const u = sub(X.get(a)!, X.get(b)!);
    const v = sub(X.get(c)!, X.get(b)!);
    return (Math.acos(dot(u, v) / Math.hypot(...u) / Math.hypot(...v)) * 180) / Math.PI;
  };

  it("has cocaine's six-membered ring the chair it is, its torsions turning each way in turn", () => {
    // (eased from several placements: from the rough one alone, its angles
    // its own, it came out a boat)
    const mol = fromSmiles("CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)c1ccccc1)C(=O)OC");
    const sys = mol.systems.find((x) => x.atoms.includes(1))!;
    const X = solidOf(mol, sys);
    const ring = mol.rings.find((r) => r.length === 6 && r.includes(1))!;
    const t = ring.map((_, i) => torsion(X, ...([0, 1, 2, 3].map((k) => ring[(i + k) % 6]) as [number, number, number, number])));
    t.forEach((v, i) => {
      expect(Math.abs(v)).toBeGreaterThan(35);
      expect(Math.sign(v)).not.toBe(Math.sign(t[(i + 1) % 6]));
    });
  });

  it("keeps a double bond and its neighbours in one plane, at 120 degrees", () => {
    // cyclohexene: C1=C2 (atoms 0 and 1), their neighbours in the ring 5 and 2
    const mol = fromSmiles("C1=CCCCC1");
    const X = solidOf(mol, mol.systems[0]);
    expect(Math.abs(torsion(X, 5, 0, 1, 2))).toBeLessThan(5);
    expect(angle(X, 5, 0, 1)).toBeCloseTo(120, -1);
    expect(angle(X, 0, 1, 2)).toBeCloseTo(120, -1);
  });

  it("is found once for a molecule perceived anew, as a drawing read back is - and anew for its mirror image", () => {
    const cocaine = "CN1[C@H]2CC[C@@H]1[C@H]([C@H](C2)OC(=O)c1ccccc1)C(=O)OC";
    const solid = (smiles: string) => {
      const mol = fromSmiles(smiles);
      return solidOf(mol, mol.systems.find((x) => x.atoms.includes(1))!);
    };
    const once = solid(cocaine);
    const again = solid(cocaine);
    for (const [a, p] of once) expect(again.get(a)).toBe(p);
    // (the other enantiomer: every centre turned, the solid its mirror image)
    const mirror = solid(cocaine.replace(/@@|@/g, (m) => (m === "@" ? "@@" : "@")));
    for (const [a, p] of once) expect(mirror.get(a)).not.toBe(p);
    const [i, j, k, l] = [...once.keys()];
    const volume = (X: Map<number, Vec3>) => dot(sub(X.get(j)!, X.get(i)!), cross(sub(X.get(k)!, X.get(i)!), sub(X.get(l)!, X.get(i)!)));
    expect(Math.sign(volume(mirror))).toBe(-Math.sign(volume(once)));
  });
});

describe("a six-membered ring fused on a bond to a cage", () => {
  const input = (smiles: string): LayoutInput => {
    const s = readSmiles(smiles);
    const orders = kekuleOrders(s.atoms, s.bonds);
    const sum = s.atoms.map(() => 0);
    s.bonds.forEach((b, i) => ([sum[b.a1], sum[b.a2]] = [sum[b.a1] + orders[i], sum[b.a2] + orders[i]]));
    return {
      atoms: s.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? implicitHydrogens(a.el, sum[i]), ...(a.tetra ? { tetra: a.tetra } : {}) })),
      bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    };
  };

  it("is drawn as the chair the solid has it as, beside the cage, not flat", () => {
    // a cyclohexane fused to adamantane: its atoms 0-3 and the two it shares (its configuration given: typed without, it is drawn flat -
    // openSolid.ts)
    const g = input("C1CC[C@@H]2C3CC4CC(C3)CC2(C4)C1");
    const { x, y, depth } = layout2D(g);
    const mol = perceive(g);
    const ring = mol.rings.find((r) => r.length === 6 && r.includes(0))!;
    expect(ring.every((a) => depth[a] != null)).toBe(true);
    expect(drawnAsChairOrBoat(ring.map((a) => ({ x: x[a], y: y[a] })))).toBe(true);
    // (the whole engine on the cage with its chair: about a second alone, a few
    // times that on a machine busy with the rest of the tests)
  }, 30_000);

  it("has a group axial to that chair drawn along the chair's upright", () => {
    // (one methyl of a gem pair on the fused ring is axial; drawn as the
    // template has it - its upright 75 or 105 degrees from each level
    // bond, 30 or 150 from each steep one - the ring turned as its bond to
    // the cage lies)
    const g = input("CC1(C)CC[C@H]2C3CC4CC(C3)CC2(C4)C1");
    const { x, y } = layout2D(g);
    const mol = perceive(g);
    const sys = mol.systems[0];
    const ring = mol.rings.find((r) => r.length === 6 && r.includes(1))!;
    // (axial in the solid the drawing is made from: a system drawn by its forms, its solid found from the system alone - cageForms)
    const axial = axialOut(mol, sys, ring, solidOf(mol, sys, true));
    expect(axial.length).toBeGreaterThan(0);
    const angle = (ax: number, ay: number, bx: number, by: number) =>
      (Math.acos(Math.abs(ax * bx + ay * by) / Math.hypot(ax, ay) / Math.hypot(bx, by)) * 180) / Math.PI;
    for (const { from, to } of axial) {
      const [ux, uy] = [x[to] - x[from], y[to] - y[from]];
      ring.forEach((a, k) => {
        const b = ring[(k + 1) % 6];
        const t = angle(ux, uy, x[b] - x[a], y[b] - y[a]);
        expect(Math.min(Math.abs(t - 30), Math.abs(t - 75)), `${a}-${b}`).toBeLessThan(4);
      });
    }
    // (the whole engine on the cage with its chair: about a second alone, a few
    // times that on a machine busy with the rest of the tests)
  }, 30_000);
});

describe("a solid's configurations", () => {
  // a centre and three of its neighbours, the fourth an H not drawn
  const input: LayoutInput = {
    atoms: [{ el: "C", tetra: { neighbours: [1, 2, 3, -1], volume: 1 } }, { el: "C" }, { el: "C" }, { el: "C" }],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1 },
    ],
  };
  const mol = perceive(input);
  const pos = new Map([
    [0, { x: 0, y: 0 }],
    [1, { x: 1, y: 0 }],
    [2, { x: 0, y: 1 }],
    [3, { x: -0.5, y: -0.5 }],
  ]);

  it("are as given in a solid found from bond distances, a ring fusion those make trans turned cis", () => {
    // tetrodotoxin: its guanidine ring joins its cage at C4a, whose
    // configuration the distances alone leave the wrong way round
    const s = readSmiles("C([C@@]1([C@H]2[C@@H]3[C@H](N=C(N[C@@]34[C@@H]([C@@H]1O[C@]([C@H]4O)(O2)O)O)N)O)O)O");
    const orders = kekuleOrders(s.atoms, s.bonds);
    const sum = s.atoms.map(() => 0);
    s.bonds.forEach((b, i) => ([sum[b.a1], sum[b.a2]] = [sum[b.a1] + orders[i], sum[b.a2] + orders[i]]));
    const ttx = perceive({
      atoms: s.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? implicitHydrogens(a.el, sum[i]), ...(a.tetra ? { tetra: a.tetra } : {}) })),
      bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    });
    const sys = ttx.systems.find((x) => x.atoms.length === 14)!;
    const view = projectCage(ttx, sys);
    expect(keepsConfigurations(ttx, sys.atoms, view.pos, view.depth)).toBe(true);
  }, measured(280));

  it("are kept where the solid has the centre as given, and not where it has its mirror image", () => {
    const near = new Map([[0, 0], [1, 0], [2, 0], [3, 1]]);
    const far = new Map([[0, 0], [1, 0], [2, 0], [3, -1]]);
    expect(keepsConfigurations(mol, [0, 1, 2, 3], pos, near)).toBe(true);
    expect(keepsConfigurations(mol, [0, 1, 2, 3], pos, far)).toBe(false);
  });

  it("are put back where the easing turned one: the centre where the solid has it, unless the template holds it", () => {
    const atoms = [0, 1, 2, 3];
    const anchors = atoms.map((a) => pos.get(a)!);
    const depth = [0, 0, 0, 1];
    // (eased past its neighbours' line, the centre reads the other way)
    const eased = () => [{ x: 1, y: 1 }, ...anchors.slice(1)];
    const near = new Map(atoms.map((a, i) => [a, depth[i]]));
    expect(keepsConfigurations(mol, atoms, new Map(atoms.map((a, i) => [a, eased()[i]])), near)).toBe(false);
    const pts = eased();
    expect(putBackTurned(mol, atoms, pts, depth, anchors)).toBe(1);
    expect(pts[0]).toEqual(anchors[0]);
    expect(keepsConfigurations(mol, atoms, new Map(atoms.map((a, i) => [a, pts[i]])), near)).toBe(true);
    const held = eased();
    expect(putBackTurned(mol, atoms, held, depth, anchors, new Set([0]))).toBe(0);
    expect(held[0]).toEqual({ x: 1, y: 1 });
  });

  it("are looked at again once another is put back: a centre that read right before its neighbour moved", () => {
    // two centres bonded, 0 and 1, each with two more neighbours, one of
    // them nearer the viewer; 1 put back turns 0, which is put back in turn
    const pair = perceive({
      atoms: [
        { el: "C", tetra: { neighbours: [1, 2, 3, -1], volume: -1 } },
        { el: "C", tetra: { neighbours: [0, 4, 5, -1], volume: 1 } },
        ...[2, 3, 4, 5].map(() => ({ el: "C" })),
      ],
      bonds: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5]].map(([a, b]) => ({ a, b, order: 1 })),
    });
    const atoms = [0, 1, 2, 3, 4, 5];
    const depth = [0, 0, 0, 1, 0, 1];
    const pts = [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 0 }, { x: 0, y: -1 }, { x: -1, y: 0 }, { x: -1, y: 1 }];
    const anchors = [{ x: 2, y: 0 }, { x: 1, y: -1 }, ...pts.slice(2)];
    const near = new Map(atoms.map((a, i) => [a, depth[i]]));
    const reads = (p: typeof pts) => new Map(atoms.map((a, i) => [a, p[i]]));
    expect(keepsConfigurations(pair, [0, 1, 2, 3], reads(pts), near)).toBe(true);
    expect(keepsConfigurations(pair, [1, 0, 4, 5], reads(pts), near)).toBe(false);
    expect(putBackTurned(pair, atoms, pts, depth, anchors)).toBe(2);
    expect(pts.slice(0, 2)).toEqual(anchors.slice(0, 2));
    expect(keepsConfigurations(pair, atoms, reads(pts), near)).toBe(true);
  });
});

describe("a cage eased onto its template", () => {
  /** A molecule read from SMILES as the engine takes it. */
  const inputOf = (smiles: string): LayoutInput => {
    const s = readSmiles(smiles);
    const orders = kekuleOrders(s.atoms, s.bonds);
    const sum = s.atoms.map(() => 0);
    s.bonds.forEach((b, i) => ([sum[b.a1], sum[b.a2]] = [sum[b.a1] + orders[i], sum[b.a2] + orders[i]]));
    return {
      atoms: s.atoms.map((a, i) => ({ el: a.el, hs: a.hs ?? implicitHydrogens(a.el, sum[i]), ...(a.tetra ? { tetra: a.tetra } : {}) })),
      bonds: s.bonds.map((b, i) => ({ a: b.a1, b: b.a2, order: orders[i] })),
    };
  };
  /** The same molecule, its atoms numbered and its bonds listed in another order (none for seed 0). */
  const shuffled = (input: LayoutInput, seed: number): LayoutInput => {
    if (!seed) return input;
    let r = seed;
    const next = () => (r = (r * 16807) % 2147483647) / 2147483647;
    const shuffle = <T>(xs: T[]) => {
      for (let i = xs.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [xs[i], xs[j]] = [xs[j], xs[i]];
      }
      return xs;
    };
    const to = shuffle(input.atoms.map((_, i) => i));
    const atoms = [...input.atoms];
    input.atoms.forEach((a, i) => (atoms[to[i]] = a.tetra ? { ...a, tetra: { ...a.tetra, neighbours: a.tetra.neighbours.map((n) => (n < 0 ? n : to[n])) } } : a));
    return { atoms, bonds: shuffle(input.bonds.map((b) => ({ ...b, a: to[b.b], b: to[b.a] }))) };
  };
  /** The cage of `size` atoms seen from its template's side, in each of several orders of its atoms. */
  const views = (smiles: string, size: number) =>
    [0, 1, 2, 3, 4].map((seed) => {
      const mol = perceive(shuffled(inputOf(smiles), seed));
      const sys = mol.systems.find((x) => x.atoms.length === size)!;
      const view = projectCage(mol, sys);
      const at = (a: number, b: number) => Math.hypot(view.pos.get(a)!.x - view.pos.get(b)!.x, view.pos.get(a)!.y - view.pos.get(b)!.y);
      const pairs = sys.atoms.flatMap((a) => sys.atoms.filter((b) => a < b).map((b) => [a, b] as const));
      return {
        faults: flatCost(mol, sys, view.pos, view.depth, false, true),
        apart: pairs.filter(([a, b]) => !mol.neighbours[a].includes(b)).map(([a, b]) => at(a, b)),
        bonds: pairs.filter(([a, b]) => mol.neighbours[a].includes(b)).map(([a, b]) => at(a, b)),
      };
    });

  it("keeps atoms not bonded to each other apart: scopolamine's tropane seen as a solid, as cocaine's, no atom on another or on a bond, whatever order its atoms come in", () => {
    for (const { faults, apart } of views("CN1[C@@H]2CC(C[C@H]1[C@H]3[C@@H]2O3)OC(=O)[C@H](CO)C4=CC=CC=C4", 9)) {
      expect(faults).toBeLessThan(1);
      expect(Math.min(...apart)).toBeGreaterThan(0.55);
    }
  }, measured(300));

  it("leaves bicyclo[2.2.2]octane as the textbook draws it: its back bridge by its back bridgehead, its bonds one length, not eased apart", () => {
    for (const { apart, bonds } of views("OC1CC2CCC1CC2", 8)) {
      expect(apart.filter((d) => d < 0.6)).toHaveLength(1);
      expect(Math.max(...bonds) / Math.min(...bonds)).toBeLessThan(1.02);
    }
  });
});

describe("a ring system's solid, an atom in it asked to be straight", () => {
  it("keeps its two bonds in a line, found anew rather than as the same system's solid without it", () => {
    // (cyclooctane, and the same ring with atom 0 asked to be straight: the solid without it found first)
    const angleAt0 = (linear: boolean) => {
      const mol = perceive({ atoms: Array.from({ length: 8 }, (_, i) => ({ el: "C", ...(i === 0 && linear ? { linear: true } : {}) })), bonds: Array.from({ length: 8 }, (_, i) => ({ a: i, b: (i + 1) % 8, order: 1 })) });
      const s = solidOf(mol, mol.systems[0]);
      const [o, p, q] = [s.get(0)!, s.get(1)!, s.get(7)!];
      const u = p.map((v, k) => v - o[k]);
      const w = q.map((v, k) => v - o[k]);
      return (Math.acos(u.reduce((a, v, k) => a + v * w[k], 0) / Math.hypot(...u) / Math.hypot(...w)) * 180) / Math.PI;
    };
    expect(angleAt0(false)).toBeLessThan(120);
    expect(angleAt0(true)).toBeGreaterThan(165);
  });
});

describe("a polyhedron drawn as its ideal solid", () => {
  const CUBANE = "C12C3C4C1C5C2C3C45";
  const PRISMANE = "C12C3C1C1C2C31";
  const DODECAHEDRANE = "C12C3C4C5C1C1C6C2C2C3C3C4C4C5C1C1C6C2C3C41";
  const METHYLCUBANE = "CC12C3C4C1C5C2C3C45";
  const CUBANE_DIACID = "OC(=O)C12C3C4C1C5C2C3C45C(=O)O";
  /** A molecule as the engine draws it, with its largest ring system, that system's ideal solid and its bonds. */
  const drawnSolid = (input: LayoutInput) => {
    const mol = perceive(input);
    const sys = mol.systems.reduce((p, q) => (q.atoms.length > p.atoms.length ? q : p));
    const out = layout2D(input);
    const inSys = new Set(sys.atoms);
    const bonds = input.bonds.filter((b) => inSys.has(b.a) && inSys.has(b.b)).map((b): [number, number] => [b.a, b.b]);
    return { mol, sys, out, bonds, ideal: idealPolyhedron(mol, sys) };
  };
  const length = (out: { x: number[]; y: number[] }, [a, b]: [number, number]) => Math.hypot(out.x[b] - out.x[a], out.y[b] - out.y[a]);
  /** A bond's direction in the page, in degrees from 0 up to 180. */
  const heading = (out: { x: number[]; y: number[] }, [a, b]: [number, number]) => {
    const t = (Math.atan2(out.y[b] - out.y[a], out.x[b] - out.x[a]) * 180) / Math.PI;
    return ((t % 180) + 180) % 180;
  };
  const apartDeg = (p: number, q: number) => Math.min(Math.abs(p - q), 180 - Math.abs(p - q));

  it("draws cubane, prismane and dodecahedrane with the edges parallel in the solid parallel in the drawing, within a degree, and one length, within 2 percent", () => {
    for (const [smiles, pairs] of [
      [CUBANE, 18], // (three ways, four edges each)
      [PRISMANE, 6], // (the three edges between the triangles; each triangle's edges and the other's)
      [DODECAHEDRANE, 15], // (each edge and the one opposite it)
    ] as const) {
      const { out, bonds, ideal } = drawnSolid(fromSmiles(smiles));
      expect(ideal, smiles).not.toBeNull();
      const X = ideal!.solid;
      const along = ([a, b]: [number, number]) => {
        const d = X.get(b)!.map((v, k) => v - X.get(a)![k]);
        return d.map((v) => v / Math.hypot(...d));
      };
      let parallel = 0;
      for (let p = 0; p < bonds.length; p++)
        for (let q = p + 1; q < bonds.length; q++) {
          const [u, w] = [along(bonds[p]), along(bonds[q])];
          if (Math.abs(u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) < 1 - 1e-6) continue;
          parallel++;
          expect(apartDeg(heading(out, bonds[p]), heading(out, bonds[q])), smiles).toBeLessThan(1);
          expect(Math.abs(length(out, bonds[p]) / length(out, bonds[q]) - 1), smiles).toBeLessThan(0.02);
        }
      expect(parallel, smiles).toBe(pairs);
      // (drawn plain: no edge bold)
      expect(out.bold, smiles).toEqual([]);
    }
  }, measured(1100));

  it("sees cubane a little from the right and from above, its edges at 168, 33 and 90 degrees in the page and its back face up and to the right of the front - with a group on it too", () => {
    for (const smiles of [CUBANE, METHYLCUBANE, CUBANE_DIACID]) {
      const { out, bonds, ideal } = drawnSolid(fromSmiles(smiles));
      for (const b of bonds) expect(Math.min(...[168, 33, 90].map((t) => apartDeg(heading(out, b), t))), smiles).toBeLessThan(1);
      // (the front face the nearest on the whole, the back face the farthest)
      const mean = (atoms: number[], of: (a: number) => number) => atoms.reduce((s, a) => s + of(a), 0) / atoms.length;
      const byDepth = [...ideal!.faces].sort((p, q) => mean(q, (a) => out.depth[a]!) - mean(p, (a) => out.depth[a]!));
      const middle = (atoms: number[]) => ({ x: mean(atoms, (a) => out.x[a]), y: mean(atoms, (a) => out.y[a]) });
      const [front, back] = [middle(byDepth[0]), middle(byDepth[5])];
      expect(back.x, smiles).toBeGreaterThan(front.x);
      expect(back.y, smiles).toBeGreaterThan(front.y);
    }
  }, measured(300));

  it("keeps every atom 0.3 of a bond or more from every other, and each bond passing behind another behind it where they cross, to be broken there", () => {
    for (const smiles of [CUBANE, METHYLCUBANE, CUBANE_DIACID, PRISMANE, DODECAHEDRANE]) {
      const input = fromSmiles(smiles);
      const { out } = drawnSolid(input);
      const n = out.x.length;
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) expect(length(out, [a, b]), smiles).toBeGreaterThanOrEqual(0.3);
      let crossings = 0;
      for (const p of input.bonds)
        for (const q of input.bonds) {
          if (p === q || p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) continue;
          const d = { x: out.x[p.b] - out.x[p.a], y: out.y[p.b] - out.y[p.a] };
          const g = { x: out.x[q.b] - out.x[q.a], y: out.y[q.b] - out.y[q.a] };
          const den = d.x * g.y - d.y * g.x;
          if (Math.abs(den) < 1e-9) continue;
          const [ex, ey] = [out.x[q.a] - out.x[p.a], out.y[q.a] - out.y[p.a]];
          const t = (ex * g.y - ey * g.x) / den;
          const u = (ex * d.y - ey * d.x) / den;
          if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
          // (each crossing once: the bond behind, its depth there a quarter of a bond or more behind the other's, at an angle the drawing breaks)
          const z = [p.a, p.b, q.a, q.b].map((a) => out.depth[a] ?? undefined);
          const [bp, bq] = [{ a1: p.a, a2: p.b, order: 1 as const }, { a1: q.a, a2: q.b, order: 1 as const }];
          if (!passesBehind(bp, bq, z, t, u)) continue;
          crossings++;
          expect(z[2]! + (z[3]! - z[2]!) * u - (z[0]! + (z[1]! - z[0]!) * t), smiles).toBeGreaterThan(0.25);
          expect(apartDeg(heading(out, [p.a, p.b]), heading(out, [q.a, q.b])), smiles).toBeGreaterThan(CROSSING_LEAST_ANGLE_DEG);
        }
      expect(crossings, smiles).toBeGreaterThan(0);
    }
  }, measured(1100));

  it("puts a group on cubane straight out from its corner, the way the solid points it, and clear of the cage: methylcubane, cubane-1,4-dicarboxylic acid", () => {
    for (const smiles of [METHYLCUBANE, CUBANE_DIACID]) {
      const { mol, sys, out } = drawnSolid(fromSmiles(smiles));
      const inSys = new Set(sys.atoms);
      const middle = { x: sys.atoms.reduce((s, a) => s + out.x[a], 0) / 8, y: sys.atoms.reduce((s, a) => s + out.y[a], 0) / 8 };
      let groups = 0;
      for (const a of sys.atoms)
        for (const b of mol.neighbours[a].filter((c) => !inSys.has(c))) {
          groups++;
          // (a cube's corner points straight away from its middle, and so it is seen to)
          const out_ = { x: out.x[b] - out.x[a], y: out.y[b] - out.y[a] };
          const away = { x: out.x[a] - middle.x, y: out.y[a] - middle.y };
          const cos = (out_.x * away.x + out_.y * away.y) / Math.hypot(out_.x, out_.y) / Math.hypot(away.x, away.y);
          expect((Math.acos(Math.min(1, cos)) * 180) / Math.PI, smiles).toBeLessThan(1);
        }
      expect(groups, smiles).toBe(smiles === METHYLCUBANE ? 1 : 2);
      // (no atom of a group within a bond of a cage atom it is not bonded to)
      for (let i = 0; i < out.x.length; i++) {
        if (inSys.has(i)) continue;
        for (const c of sys.atoms) if (!mol.neighbours[i].includes(c)) expect(length(out, [i, c]), smiles).toBeGreaterThan(1);
      }
    }
  }, measured(300));

  it("draws dodecahedrane, a closed solid of twenty atoms, each atom at a depth", () => {
    const { sys, out, ideal } = drawnSolid(fromSmiles(DODECAHEDRANE));
    expect(ideal).not.toBeNull();
    expect(sys.atoms.filter((a) => out.depth[a] != null)).toHaveLength(20);
  }, measured(1100));

  it("draws a polyhedron the same whatever order its atoms come in", () => {
    for (const smiles of [CUBANE, METHYLCUBANE, CUBANE_DIACID, PRISMANE]) {
      const g = fromSmiles(smiles);
      const seen = asSeen(g, layout2D(g));
      for (const seed of SHUFFLE_SEEDS) {
        const other = shuffled(g, seed);
        expect(asSeen(other, layout2D(other)), `${smiles}, order ${seed}`).toBe(seen);
      }
    }
  }, measured(2000));

  it("has no ideal solid for a cage that is no polyhedron - adamantane, norbornane, DABCO, bicyclo[1.1.1]pentane, twistane - nor for octaprismane, seen no way clear: each drawn as any other cage", () => {
    for (const smiles of ["C1C2CC3CC1CC(C2)C3", "C1CC2CCC1C2", "C1CN2CCN1CC2", "C1C2CC1C2", "C1CC2CC3C1CC2CC3"]) {
      const mol = perceive(fromSmiles(smiles));
      expect(idealPolyhedron(mol, mol.systems[0]), smiles).toBeNull();
    }
    const octaprismane = perceive(prism(8));
    expect(idealPolyhedron(octaprismane, octaprismane.systems[0])).toBeNull();
    expect(isCage(octaprismane, octaprismane.systems[0])).toBe(true);
  });
});
