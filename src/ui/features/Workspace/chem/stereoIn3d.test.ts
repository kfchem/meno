import { describe, expect, it } from "vitest";
import { ARRANGEMENTS, FLEXIBLE, round, standing, turned } from "../../../../lib/chem/geometries.fixtures";
import type { Molecule } from "../../../../lib/chem/molecule";
import { oftenUntold, ORDERS_NOT_KNOWN, stereoIn3d } from "../../../../lib/chem/stereoIn3d";
import { measured } from "../../../../testing/timeouts";
import { in3d, isomersOf, MAIN_GROUP, numbers, OCTAHEDRAL, SQUARE } from "./testdata/arrangedIsomers";
import { seedIn3d } from "./testdata/flatSeed";

// Which stereoisomer a molecule in 3D is, against known answers: every geometry made up here, by hand or from a SMILES (lib/chem/geometries.fixtures; ./testdata/flatSeed, which keeps the configuration the SMILES writes).

type Solid = { atoms: { el: string; charge?: number; isotope?: number }[]; bonds: { a1: number; a2: number; order: number }[]; xyz: number[] };
const solid = (m: Molecule): Solid => ({
  atoms: m.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), ...(a.isotope ? { isotope: a.isotope } : {}) })),
  bonds: m.bonds.map((b) => ({ a1: b.a1, a2: b.a2, order: b.order })),
  xyz: m.atoms.flatMap((a) => [a.x, a.y, a.z]),
});
const made = (smiles: string, seed = 1) => solid(standing(smiles, seed));
/** As the SMILES writes it, its configuration with it. */
const written = (smiles: string) => solid(seedIn3d(smiles) as unknown as Molecule);
/** What it is, its drawing stating an axis at the bonds of `stated`: none, unless given. */
type Stated = [number, number][];
const read = (m: Solid, stated?: Stated) => stereoIn3d(m.atoms, m.bonds, m.xyz, stated);
const key = (m: Solid, stated?: Stated) => {
  const r = read(m, stated);
  return "key" in r ? r.key : `error ${r.error}`;
};
const elements = (m: Solid, stated?: Stated) => {
  const r = read(m, stated);
  return "key" in r ? r.elements : [];
};
const solidOf = (m: ReturnType<typeof in3d>): Solid => m;
const mirrored = (m: Solid): Solid => ({ ...m, xyz: m.xyz.map((v, i) => (i % 3 === 2 ? -v : v)) });
/** Its atoms in another order, its bonds the other way round, and all of it turned. */
const renumbered = (m: Solid): Solid => {
  const order = m.atoms.map((_, i) => i).reverse();
  const at = new Map(order.map((o, k) => [o, k]));
  return {
    atoms: order.map((i) => m.atoms[i]),
    bonds: [...m.bonds].reverse().map((b) => ({ a1: at.get(b.a2)!, a2: at.get(b.a1)!, order: b.order })),
    xyz: order.flatMap((i) => [m.xyz[3 * i + 1], m.xyz[3 * i + 2], m.xyz[3 * i]]),
  };
};
/** Atoms by hand, `el x y z` each, and their bonds. */
const placed = (atoms: string[], bonds: [number, number, number][]): Solid => ({
  atoms: atoms.map((l) => ({ el: l.split(" ")[0] })),
  bonds: bonds.map(([a1, a2, order]) => ({ a1, a2, order })),
  xyz: atoms.flatMap((l) => l.split(" ").slice(1).map(Number)),
});

describe("which stereoisomer a molecule in 3D is", () => {
  const ISOMERS: Record<string, [string, string]> = {
    "R and S": ["C[C@H](O)CC", "C[C@@H](O)CC"],
    "E and Z": ["C/C=C/CC", "C/C=C\\CC"],
    "cis and trans on a ring": ["C[C@H]1CC[C@@H](C)CC1", "C[C@H]1CC[C@H](C)CC1"],
    "meso and dl": ["O[C@H]([C@H](O)C(=O)O)C(=O)O", "O[C@H]([C@@H](O)C(=O)O)C(=O)O"],
    "a sulfoxide's two": ["CC[S@](=O)C", "CC[S@@](=O)C"],
    "a phosphine's two": ["CC[P@](C)C(C)C", "CC[P@@](C)C(C)C"],
    "an oxime's two": ["CC/C(C)=N/O", "CC/C(C)=N\\O"],
    "decalin's two": ["C1CC[C@@H]2CCCC[C@@H]2C1", "C1CC[C@@H]2CCCC[C@H]2C1"],
    "two of glucose": ["OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O", "OC[C@H]1O[C@@H](O)[C@H](O)[C@@H](O)[C@@H]1O"],
  };
  it.each(Object.entries(ISOMERS))("tells %s apart, each given, whatever the order of its atoms", (_, [a, b]) => {
    const [p, q] = [written(a), written(b)];
    expect(key(p)).not.toBe(key(q));
    for (const m of [p, q]) {
      expect(elements(m).length).toBeGreaterThan(0);
      expect(elements(m).every((e) => e.specified)).toBe(true);
      expect(key(renumbered(m))).toBe(key(m));
    }
  });

  it.each([...FLEXIBLE, ["R-2-butanol", "C[C@H](O)CC"], ["an amide", "CC(=O)N(C)CC"], ["a peptide", "CC(=O)N[C@@H](C)C(=O)N[C@@H](C)C(=O)NC"]] as [string, string][])("gives every conformer of %s one key", (_, smiles) => {
    const m = standing(smiles);
    expect(new Set([1, 2, 3, 4].map((seed) => key(solid(turned(m, seed))))).size).toBe(1);
    expect(key(solid(turned(m, 1)))).toBe(key(solid(m)));
  });

  it.each([
    ["an amine whose N turns over", "CCN(C)C(C)C"],
    ["2,2'-dimethylbiphenyl, which turns freely", "Cc1ccccc1-c1ccccc1C"],
    ["1,1'-binaphthyl", "c1ccc2c(c1)cccc2-c1cccc2ccccc12"],
    ["BINOL, no axis stated", "Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12"],
    ["methaqualone, no axis stated", "Cc1ccccc1-n1c(C)nc2ccccc2c1=O"],
    ["meso-tartaric acid", "O[C@H]([C@H](O)C(=O)O)C(=O)O"],
  ])("gives %s one key in it and its mirror image", (_, smiles) => {
    const m = made(smiles);
    expect(key(mirrored(m))).toBe(key(m));
  });

  it("gives an amidine one key whichever side its C=N stands on, for it moves with its hydrogen", () => {
    const some = [1, 2, 3, 4, 5, 6].map((seed) => made("CCNC(C)=NCC", seed));
    expect(new Set(some.map((m) => key(m))).size).toBe(1);
    expect(some.flatMap((m) => elements(m))).toEqual([]);
  }, measured(510));

  it("gives (E)-cyclodecene, whose chain slips over the bond, one key in it and its mirror image", () => {
    const m = placed(
      ["C -0.67 0 0", "C 0.67 0 0", "C 1.2 1.25 0.5", "C 1.8 0.9 1.9", "C 1.4 0.3 3.2", "C 0.7 -0.2 4", "C -0.7 0.2 4", "C -1.4 -0.3 3.2", "C -1.8 -0.9 1.9", "C -1.2 -1.25 0.5"],
      Array.from({ length: 10 }, (_, k) => [k, (k + 1) % 10, k ? 1 : 2]),
    );
    expect(elements(m)).toEqual([expect.objectContaining({ kind: "double", specified: true })]);
    expect(key(mirrored(m))).toBe(key(m));
  });

  /** A benzene ring in the plane of x and y, `on` at its six places (a "" none), and at each place of `aryls` another ring, its two places beside the bond bearing `ortho`, turned `turn` degrees out of the first one's plane. */
  const rings = (on: string[], aryls: { at: number; ortho: [string, string]; turn: number }[]) => {
    const atoms: string[] = [];
    const bonds: [number, number, number][] = [];
    const rad = Math.PI / 180;
    const put = (el: string, v: number[]) => atoms.push(`${el} ${v.join(" ")}`) - 1;
    const hexagon = (first: number) => { for (let k = 0; k < 6; k++) bonds.push([first + k, first + ((k + 1) % 6), k % 2 ? 1 : 2]); };
    for (let k = 0; k < 6; k++) put("C", [1.4 * Math.cos(60 * k * rad), 1.4 * Math.sin(60 * k * rad), 0]);
    hexagon(0);
    on.forEach((el, k) => { if (el) bonds.push([k, put(el, [3 * Math.cos(60 * k * rad), 3 * Math.sin(60 * k * rad), 0]), 1]); });
    for (const { at, ortho, turn } of aryls) {
      const [c, n] = [Math.cos(60 * at * rad), Math.sin(60 * at * rad)];
      // (along the bond, and across it: in the first ring's plane as far as the turn's cosine, out of it as far as its sine)
      const place = (along: number, across: number) => [along * c - across * Math.cos(turn * rad) * n, along * n + across * Math.cos(turn * rad) * c, across * Math.sin(turn * rad)];
      const first = atoms.length;
      const corner = (k: number, r: number) => place(4.3 - r * Math.cos(60 * k * rad), r * Math.sin(60 * k * rad));
      for (let k = 0; k < 6; k++) put("C", corner(k, 1.4));
      hexagon(first);
      bonds.push([at, first, 1]);
      ["", ortho[0], "H", "H", "H", ortho[1]].forEach((el, k) => { if (el) bonds.push([first + k, put(el, corner(k, el === "H" ? 2.5 : 3.1)), 1]); });
    }
    return placed(atoms, bonds);
  };
  const biaryl = (own: [string, string], other: [string, string], turn: number) => rings(["", own[0], "H", "H", "H", own[1]], [{ at: 0, ortho: other, turn }]);

  it("tells the two hands of a biaryl only where its drawing states the axis, the same however far it is turned, and says one lying flat is not given", () => {
    const at = (turn: number) => biaryl(["Cl", "Br"], ["Cl", "Br"], turn);
    // (four groups that hold it, and no axis stated: its places alone tell nothing of it)
    expect([90, -90, 60, 3].flatMap((turn) => elements(at(turn)))).toEqual([]);
    expect(new Set([90, -90, 60, 120, 3].map((turn) => key(at(turn)))).size).toBe(1);
    const axis: Stated = [[0, 11]];
    expect(elements(at(90), axis)).toEqual([{ kind: "axis", atoms: [0, 11], specified: true }]);
    expect(key(at(90), axis)).not.toBe(key(at(-90), axis));
    // (nor is one of either hand the compound whose axis nothing states)
    expect([90, -90].map((turn) => key(at(turn), axis))).not.toContain(key(at(90)));
    for (const turn of [60, 120]) expect(key(at(turn), axis)).toBe(key(at(90), axis));
    expect(key(at(90), [[11, 0]])).toBe(key(at(90), axis));
    const last = at(90).atoms.length - 1;
    expect(key(renumbered(at(90)), [[last, last - 11]])).toBe(key(at(90), axis));
    expect(elements(at(3), axis)).toEqual([{ kind: "axis", atoms: [0, 11], specified: false }]);
    // (stated, it is taken for one whatever stands beside it: the drawing says so)
    expect(key(biaryl(["Cl", "H"], ["Br", "H"], 60), axis)).not.toBe(key(biaryl(["Cl", "H"], ["Br", "H"], -60), axis));
    // (alike either way round, or at no single bond of it: none)
    expect(elements(biaryl(["Cl", "Cl"], ["Br", "Br"], 90), axis)).toEqual([]);
    expect(elements(at(90), [[0, 1], [0, 12]])).toEqual([]);
  });

  it("tells the two hands of an anilide where its drawing states the axis, and gives it one key where none does", () => {
    // (the nitrogen its atom 3, the ring's atom beside it 5)
    const m = made("CC(=O)N(C)c1c(C)cccc1Cl");
    const axis: Stated = [[3, 5]];
    expect([3, 5].map((i) => m.atoms[i].el)).toEqual(["N", "C"]);
    expect(elements(m, axis)).toEqual([{ kind: "axis", atoms: [3, 5], specified: true }]);
    expect(key(mirrored(m), axis)).not.toBe(key(m, axis));
    expect(key(mirrored(m))).toBe(key(m));
  });

  it("tells syn from anti, and anti's two hands, where a ring alike on both sides carries two axes its drawing states", () => {
    const two = (p: number, q: number, stated: Stated) => key(rings(["", "H", "", "Cl", "H", "Cl"], [{ at: 0, ortho: ["Cl", "Br"], turn: p }, { at: 2, ortho: ["Cl", "Br"], turn: q }]), stated);
    const ways = [[90, 90], [-90, -90], [90, -90], [-90, 90]] as const;
    // (the two on one side are one compound, whichever the side; the two across are each other's mirror image)
    expect(new Set(ways.map(([p, q]) => two(p, q, [[0, 10], [2, 21]]))).size).toBe(3);
    expect(new Set(ways.map(([p, q]) => two(p, q, []))).size).toBe(1);
  });

  it("tells the two hands of (E)-cyclooctene, and gives (Z)-cyclooctene one", () => {
    const e = placed(
      ["C -0.67 0 0", "C 0.67 0 0", "C 1.2 1.25 0.5", "C 1.3 0.9 2", "C 0.7 -0.3 2.8", "C -0.7 0.3 2.8", "C -1.3 -0.9 2", "C -1.2 -1.25 0.5"],
      [[0, 1, 2], [1, 2, 1], [2, 3, 1], [3, 4, 1], [4, 5, 1], [5, 6, 1], [6, 7, 1], [7, 0, 1]],
    );
    const z = made("C1CCC/C=C\\CC1");
    expect(elements(e).map((x) => [x.kind, x.specified])).toEqual([["double", true], ["other", true]]);
    expect(key(mirrored(e))).not.toBe(key(e));
    expect(key(renumbered(e))).toBe(key(e));
    expect(key(mirrored(z))).toBe(key(z));
  });

  /** Rings of six, each joined to the next to the same side, climbing by `rise` a turn: its inner rim first, then the rim outside it. */
  const helicene = (rise: number, count: number) => {
    const at = (r: number, deg: number) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180), (rise * deg) / 360].join(" ");
    const atoms = [1.4, 2.8].flatMap((r) => Array.from({ length: count + 1 }, (_, k) => `C ${at(r, 60 * k)}`));
    const outer = (k: number) => count + 1 + k;
    const bonds: [number, number, number][] = Array.from({ length: count + 1 }, (_, k) => [k, outer(k), 4]);
    for (let k = 0; k < count; k++) {
      const n = atoms.length;
      atoms.push(`C ${at(3.7, 60 * k + 10.9)}`, `C ${at(3.7, 60 * k + 49.1)}`);
      bonds.push([k, k + 1, 4], [outer(k), n, 4], [n, n + 1, 4], [n + 1, outer(k + 1), 4]);
    }
    return placed(atoms, bonds);
  };
  it("tells the two hands of a helicene of six rings, and gives one of five, which turns over, one key", () => {
    expect(key(helicene(3.2, 6))).not.toBe(key(helicene(-3.2, 6)));
    expect(key(helicene(2.7, 6))).toBe(key(helicene(3.2, 6)));
    expect(key(renumbered(helicene(3.2, 6)))).toBe(key(helicene(3.2, 6)));
    expect(key(helicene(3.2, 5))).toBe(key(helicene(-3.2, 5)));
  });

  /** CH3-CH=C=CH-Cl, its two ends `turn` degrees from one plane. */
  const allene = (turn: number) => {
    const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
    return placed(
      ["C -1.31 0 0", "C 0 0 0", "C 1.31 0 0", "C -2.06 1.3 0", "H -1.85 -0.94 0", `Cl 2.18 ${1.5 * c} ${1.5 * s}`, `H 1.85 ${-0.94 * c} ${-0.94 * s}`, "H -1.38 2.15 0", "H -2.69 1.36 0.89", "H -2.69 1.36 -0.89"],
      [[0, 1, 2], [1, 2, 2], [0, 3, 1], [0, 4, 1], [2, 5, 1], [2, 6, 1], [3, 7, 1], [3, 8, 1], [3, 9, 1]],
    );
  };
  it("tells an allene's two at their right angle, the same however far it leans, and says one lying flat is not given", () => {
    expect(key(allene(90))).not.toBe(key(allene(-90)));
    expect(key(allene(75))).toBe(key(allene(90)));
    expect(elements(allene(90))).toEqual([expect.objectContaining({ kind: "axis", specified: true })]);
    expect(elements(allene(2))).toEqual([expect.objectContaining({ kind: "axis", specified: false })]);
  });

  it("says a centre lying flat, and a double bond turned a quarter, are not given: never one or the other", () => {
    const flat = placed(["C 0 0 0", "F 1.35 0 0", "Cl 0 1.75 0", "Br -1.95 0 0", "H 0 -1.09 0"], [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]]);
    expect(elements(flat)).toEqual([{ kind: "centre", atoms: [0], specified: false }]);
    const alkene = (turn: number) => {
      const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
      return placed(["C -0.67 0 0", "C 0.67 0 0", "F -1.35 1.1 0", "H -1.2 -0.95 0", `Cl 1.55 ${1.5 * c} ${1.5 * s}`, `H 1.2 ${-0.95 * c} ${-0.95 * s}`], [[0, 1, 2], [0, 2, 1], [0, 3, 1], [1, 4, 1], [1, 5, 1]]);
    };
    expect([0, 180, 90].map((turn) => elements(alkene(turn)))).toEqual([true, true, false].map((specified) => [{ kind: "double", atoms: [0, 1], specified }]));
    expect(key(alkene(0))).not.toBe(key(alkene(180)));
  });

  it("tells cis from trans and fac from mer round a metal, and gives each one key however its ligands are shaken", () => {
    const directions = (name: string) => ARRANGEMENTS.find(([n]) => n === name)![1];
    const [square, eight] = [directions("a square"), directions("an octahedron")];
    const [cl, n] = [["Cl"], ["N", "H"]];
    const complexes = {
      cis: round("Pt", square, [cl, cl, n, n]), trans: round("Pt", square, [cl, n, cl, n]),
      // (an octahedron's directions: top, foot, then four round it)
      fac: round("Rh", eight, [cl, n, cl, cl, n, n]), mer: round("Rh", eight, [cl, cl, cl, n, n, n]),
    };
    const keys = Object.fromEntries(Object.entries(complexes).map(([k, m]) => [k, key(solid(m))]));
    expect(new Set(Object.values(keys)).size).toBe(4);
    // (a prism is neither of an octahedron's two: said not to be given)
    expect(elements(solid(round("Rh", directions("a trigonal prism"), [cl, cl, n, n, n, cl])))).toEqual([{ kind: "other", atoms: [0], specified: false }]);
    expect(key(solid(round("Pt", square, [cl, n, cl, n], 0.08, 3)))).toBe(keys.trans);
    expect(key(solid(round("Rh", eight, [cl, n, cl, cl, n, n], 0.08, 3)))).toBe(keys.fac);
  });

  // (one by one in ./testdata/arrangedIsomers, counted by hand; each isomer's atoms in another order, and shaken, every time)
  it.each([["square-planar complex", SQUARE], ["octahedral complex", OCTAHEDRAL], ["main-group atom of six bonds", MAIN_GROUP]] as const)("gives every isomer of each %s one key of its own over many geometries", (_, compounds) => {
    const keys = compounds.map((compound) => {
      const each = isomersOf(compound).map((placed, k) => {
        const next = numbers(k + 1);
        return new Set(Array.from({ length: 12 }, () => {
          const m = in3d(placed, next);
          return key({ ...m, xyz: m.xyz.map((v) => v + 0.3 * (next() - 0.5)) });
        }));
      });
      return [compound.name, each.map((of) => of.size), new Set(each.flatMap((of) => [...of])).size];
    });
    expect(keys).toEqual(compounds.map((compound) => [compound.name, compound.isomers.map(() => 1), compound.isomers.length]));
  }, measured(800));

  it("tells the two hands of an octahedron: a complex Ma2b2cd is one of eight, two pairs of them mirror images", () => {
    const next = numbers(1);
    const six = isomersOf(OCTAHEDRAL.find((c) => c.name === "IrH2Cl(CO)(PMe3)2")!).map((placed) => in3d(placed, next));
    expect(new Set(six.flatMap((m) => [key(m), key(mirrored(m))])).size).toBe(8);
  });

  /** Ferrocene, `on` at the five places of its upper ring, the lower one turned `turn` degrees under it. */
  const ferrocene = (on: string[], turn = 0) => {
    const at = (radius: number, k: number, z: number, by = 0) => `${radius * Math.cos(((72 * k + by) * Math.PI) / 180)} ${radius * Math.sin(((72 * k + by) * Math.PI) / 180)} ${z}`;
    const five = [0, 1, 2, 3, 4];
    const ring = (first: number) => five.flatMap((k): [number, number, number][] => [[first + k, first + ((k + 1) % 5), k === 0 || k === 2 ? 2 : 1], [0, first + k, 1]]);
    return placed(
      ["Fe 0 0 0", ...five.map((k) => `C ${at(1.21, k, 1.65)}`), ...five.map((k) => `C ${at(1.21, k, -1.65, turn)}`), ...on.map((el, k) => `${el} ${at(el === "H" ? 2.29 : 2.9, k, 1.65)}`), ...five.map((k) => `H ${at(2.29, k, -1.65, turn)}`)],
      [...ring(1), ...ring(6), ...five.flatMap((k): [number, number, number][] => [[1 + k, 11 + k, 1], [6 + k, 16 + k, 1]])],
    );
  };
  it("tells the two hands of a ferrocene with two different groups on one ring, one key however the other ring is turned, and gives one with two alike one key", () => {
    const [m, alike] = [(turn = 0) => ferrocene(["Cl", "Br", "H", "H", "H"], turn), ferrocene(["Cl", "Cl", "H", "H", "H"])];
    expect(key(mirrored(m()))).not.toBe(key(m()));
    expect(key(m(36))).toBe(key(m()));
    expect(key(renumbered(m()))).toBe(key(m()));
    expect(key(mirrored(alike))).toBe(key(alike));
    // (nor is the ferrocenium ion, of the same atoms and bonds, the ferrocene)
    expect(key({ ...alike, atoms: alike.atoms.map((a) => (a.el === "Fe" ? { ...a, charge: 1 } : a)) })).not.toBe(key(alike));
  });

  it("reads bonds given all single by their places, and says where their orders are not known and one may have two sides", () => {
    const m = made("C/C=C/CC");
    const single = { ...m, bonds: m.bonds.map((b) => ({ ...b, order: 1 })) };
    expect(elements(single)).toEqual([expect.objectContaining({ kind: "double", specified: true })]);
    expect(key(single)).toBe(key(m));
    // (a hydrogen of it gone, its orders are not told; a molecule with nothing that may have two sides is read all the same)
    const without = (x: Solid, at: number): Solid => ({ atoms: x.atoms.filter((_, i) => i !== at), bonds: x.bonds.filter((b) => b.a1 !== at && b.a2 !== at).map((b) => ({ a1: b.a1 - +(b.a1 > at), a2: b.a2 - +(b.a2 > at), order: 1 })), xyz: x.xyz.filter((_, i) => Math.floor(i / 3) !== at) });
    const lost = without(single, single.atoms.findIndex((a) => a.el === "H"));
    expect(read(lost)).toEqual({ error: ORDERS_NOT_KNOWN });
    const chiral = written("C[C@H](O)CC");
    const radical = without(chiral, chiral.atoms.findIndex((a, i) => a.el === "H" && chiral.bonds.some((b) => b.order === 1 && [b.a1, b.a2].includes(i) && [b.a1, b.a2].includes(0))));
    expect(elements(radical)).toEqual([expect.objectContaining({ kind: "centre", specified: true })]);
  });
});

describe("what decides which stereoisomer it is and a plugin's key may hold nothing of", () => {
  const untold = (m: Solid, stated?: Stated) => oftenUntold(m.atoms, m.bonds, m.xyz, stated).map((e) => `${e.kind} ${e.atoms.length}`);
  it("is an axis stated, an allene, a longer cumulene, a metal's arrangement, a helicene's hand - never a centre or a double bond, nor an axis not stated", () => {
    const biaryl = made("Oc1ccc2ccccc2c1-c1c(O)ccc2ccccc12");
    expect([untold(biaryl), untold(biaryl, [[10, 11]])]).toEqual([[], ["axis 2"]]);
    expect([untold(made("CC=C=CC")), untold(made("CC=C=C=CC"))]).toEqual([["axis 2"], ["cumulene 2"]]);
    expect([untold(written("C[C@H](O)CC")), untold(written("C/C=C/C")), untold(made("CS(=O)CC"))]).toEqual([[], [], []]);
    const cis = isomersOf(SQUARE.find((c) => c.isomers.length > 1)!)[0];
    expect(untold(solidOf(in3d(cis, numbers(7))))).toEqual(["other 1"]);
  });
});
