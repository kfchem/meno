import { describe, expect, it } from "vitest";
import benchmark from "../../../scripts/layout/molecules.json";
import { measured } from "../../testing/timeouts";
import { forgetLaidOut, layout2D, type Layout2D } from "./engine";
import { perceive, type LayoutInput, type Molecule } from "./perceive";
import { latticeOutlines, type OutlineCosts } from "./outline";
import { notAsGiven } from "./readBack";
import { acrossOf, ringClass } from "./ringClasses";
import { fromSmiles } from "./testdata/fromSmiles";

// Two rings of nine or more sharing a path, drawn as one ring and a bridge across its inside (ringClasses.ts `acrossOf`,
// `acrossOutlines`; ringAcross.ts `acrossStretched`; ringSystem.ts `acrossDrawn`): alpha-amanitin's and phalloidin's two rings sharing
// the Trp-Cys link, romidepsin's sharing a run of its backbone, cryptand [2.2.2]'s sharing a chain from N to N. Atoms by their index in
// the SMILES.

type Point = { x: number; y: number };
type Drawn = { input: LayoutInput; mol: Molecule; out: Layout2D; at: (a: number) => Point; bond: number };

const CRYPTAND = "C1COCCOCCN2CCOCCOCCN1CCOCCOCC2";

const smilesOf = (name: string) => (name === "Cryptand [2.2.2]" ? CRYPTAND : benchmark.molecules.find((m) => m.name === name)!.smiles);

const drawings = new Map<string, Drawn>();

/** A molecule as the engine draws it, with its perceived molecule and its bond length; each drawn once. */
function drawn(name: string): Drawn {
  const known = drawings.get(name);
  if (known) return known;
  forgetLaidOut();
  const input = fromSmiles(smilesOf(name));
  const out = layout2D(input);
  const mol = perceive(input);
  const at = (a: number) => ({ x: out.x[a], y: out.y[a] });
  const lengths = mol.bonds
    .filter((b) => mol.el[b.a] !== "H" && mol.el[b.b] !== "H")
    .map((b) => Math.hypot(out.x[b.a] - out.x[b.b], out.y[b.a] - out.y[b.b]))
    .sort((p, q) => p - q);
  const d = { input, mol, out, at, bond: lengths[Math.floor(lengths.length / 2)] };
  drawings.set(name, d);
  return d;
}

/** The ring and the bridge across it of a molecule's one system with two large rings. */
function acrossIn(mol: Molecule) {
  const sys = mol.systems.find((s) => s.rings.filter((i) => mol.rings[i].length >= 9).length === 2)!;
  return acrossOf(
    mol,
    sys.rings.map((i) => mol.rings[i]),
  );
}

/** Whether a point lies inside a polygon. */
function inside(p: Point, poly: readonly Point[]): boolean {
  let within = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i], poly[j]];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) within = !within;
  }
  return within;
}

/** Whether segments ab and cd cross, not merely touching at an end. */
function crossing(a: Point, b: Point, c: Point, d: Point): boolean {
  const o = (p: Point, q: Point, r: Point) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** The angle at `a` between its bonds to `p` and `q`, in degrees, 0 to 180. */
function angleAt(d: Drawn, a: number, p: number, q: number): number {
  const [u, v] = [p, q].map((b) => Math.atan2(d.out.y[b] - d.out.y[a], d.out.x[b] - d.out.x[a]));
  const t = Math.abs(u - v) % (2 * Math.PI);
  return (Math.min(t, 2 * Math.PI - t) * 180) / Math.PI;
}

const FOUR = ["alpha-Amanitin", "Phalloidin", "Romidepsin", "Cryptand [2.2.2]"];

describe("two large rings sharing a path, read as one ring and a bridge across it", () => {
  it("reads the outer cycle of a cyclic peptide as its ring, every residue on it, and the shared path as its bridge", () => {
    // (alpha-amanitin's eight residues and phalloidin's seven on a ring of 24 and of 21, the Trp-Cys link across: from the Cys's
    // alpha carbon by its CH2, the S and the indole's C2 and C3 to the Trp's CH2 and alpha carbon; romidepsin's four residues and
    // its ester on its ring of 16, the S-S chain across)
    for (const [name, ring, bridge, residues] of [
      ["alpha-Amanitin", 24, 7, 8],
      ["Phalloidin", 21, 7, 7],
      ["Romidepsin", 16, 9, 4],
    ] as const) {
      const mol = perceive(fromSmiles(smilesOf(name)));
      const across = acrossIn(mol)!;
      expect(across, name).not.toBeNull();
      expect(across.ring, name).toHaveLength(ring);
      expect(across.bridge, name).toHaveLength(bridge);
      expect(ringClass(mol, across.ring), name).toBe("peptide");
      const on = [...mol.residues.values()].filter((r) => across.ring.includes(r.alpha) && across.ring.includes(r.carbonyl));
      expect(on, name).toHaveLength(residues);
      // (the ring from the bridge's first end; the bridge's atoms between its ends on neither path of the ring)
      expect(across.ring[0], name).toBe(across.bridge[0]);
      expect(across.ring, name).toContain(across.bridge[bridge - 1]);
      across.bridge.slice(1, -1).forEach((a) => expect(across.ring, `${name}: ${a}`).not.toContain(a));
    }
    const amanitin = acrossIn(perceive(fromSmiles(smilesOf("alpha-Amanitin"))))!;
    const mol = perceive(fromSmiles(smilesOf("alpha-Amanitin")));
    expect(amanitin.bridge.map((a) => mol.el[a]).join("")).toBe("CCSCCCC");
    const romidepsin = perceive(fromSmiles(smilesOf("Romidepsin")));
    expect(acrossIn(romidepsin)!.bridge.filter((a) => romidepsin.el[a] === "S")).toHaveLength(2);
  });

  it("reads cryptand [2.2.2] as a crown of 18, its N bare, with a chain of nine bonds from N to N across it", () => {
    const mol = perceive(fromSmiles(CRYPTAND));
    const across = acrossIn(mol)!;
    expect(across.ring).toHaveLength(18);
    expect(across.bridge).toHaveLength(10);
    expect([across.bridge[0], across.bridge[9]].map((a) => mol.el[a])).toEqual(["N", "N"]);
    // (its N bare, their third chains counted as the ring's own: a crown; without, each N carries a group, and is none)
    expect(ringClass(mol, across.ring, across.bridge.slice(1, -1))).toBe("crown");
    expect(ringClass(mol, across.ring)).toBe("other");
  });

  it("reads none where two large rings share one atom or two, or a smaller ring runs through either: vancomycin's as they were", () => {
    const none = (smiles: string) => {
      const mol = perceive(fromSmiles(smiles));
      return mol.systems.map((s) => acrossOf(mol, s.rings.map((i) => mol.rings[i])));
    };
    // (two twelve-rings spiro at one atom; two fused on a bond; vancomycin's rings strung through its benzenes)
    expect(none("C1CCCCCC2(CCCC1)CCCCCCCCCCC2")).toEqual([null]);
    expect(none("C1CCCCCC2CCCCCCCCCCC2CCCC1")).toEqual([null]);
    expect(none(smilesOf("Vancomycin")).every((a) => a === null)).toBe(true);
    // (one large ring alone, a crown: none)
    expect(none("C1COCCOCCOCCOCCOCCO1")).toEqual([null]);
  });
});

describe("an outline's walk on the lattice costing where an atom stands", () => {
  it("sets a bridge's two ends further apart where their distance short of its span costs, the cost counted in the outline's", () => {
    // (an 18-ring, atoms 0 and 9 pointing in, as a bridge's ends do; atom 9 costing the square of how far it stands from atom 0 short
    // of a nine-bond zigzag's 7.81: without, the best outline has them 4 apart; with, as far apart as the lattice lets two corners
    // pointing in stand in the ring's best outlines)
    const ends: OutlineCosts = { atom: (i, convex) => (convex && (i === 0 || i === 9) ? 20 : 0), pair: () => 0 };
    const span = 7.81;
    const apart = (pts: readonly { x: number; y: number }[]) => Math.hypot(pts[9].x - pts[0].x, pts[9].y - pts[0].y);
    const [without] = latticeOutlines(18, ends, 1, 1);
    const placed = latticeOutlines(18, { ...ends, place: (i, at) => (i === 9 ? (Math.hypot(at.x, at.y) - span) ** 2 : 0) }, 1, 10);
    expect(apart(without.pts)).toBeCloseTo(4, 6);
    expect(apart(placed[0].pts)).toBeGreaterThan(4.3);
    // (each outline's cost its walk's, area and corners, and the place's)
    for (const o of placed) {
      const rest = o.cost - (apart(o.pts) - span) ** 2;
      expect(rest).toBeGreaterThanOrEqual(without.cost - 1e-9);
      expect(rest).toBeLessThan(1);
    }
    // (atom 0 and 9 pointing in, in each)
    for (const o of [without, ...placed]) expect([o.convex[0], o.convex[9]]).toEqual([false, false]);
  });
});

describe("a ring and the bridge across it, drawn", () => {
  // (measured: about 4 s for the four drawings, the first time, on a busy machine)
  it(
    "keeps the ring on the lattice, the bridge inside it, a few of the ring's bonds drawn longer, no atom near another and no bond across another",
    { timeout: measured(4_000) },
    () => {
      // (each: how many of the ring's bonds are drawn longer, measured; how far the ring's angles and the bridge's miss 120 degrees, at
      // most - none but where a ring is odd: phalloidin's of 21 closed by its own bends, and the bridge where the two rings it parts
      // the ring into are odd, romidepsin's of 15 and 17 and phalloidin's of 15, its three bends sharing a sixth of a turn)
      for (const [name, longer, ringOff, bridgeOff] of [
        ["alpha-Amanitin", 4, 0, 0],
        ["Phalloidin", 4, 15, 21],
        ["Romidepsin", 3, 0, 21],
        ["Cryptand [2.2.2]", 2, 0, 0],
      ] as const) {
        const d = drawn(name);
        const across = acrossIn(d.mol)!;
        const { ring, bridge } = across;
        const n = ring.length;
        const poly = ring.map(d.at);
        bridge.slice(1, -1).forEach((a) => expect(inside(d.at(a), poly), `${name}: bridge atom ${a}`).toBe(true));
        // (the ring's angles, and the bridge's - at its ends, between it and each of the ring's bonds there too)
        ring.forEach((a, k) => expect(Math.abs(angleAt(d, a, ring[(k + n - 1) % n], ring[(k + 1) % n]) - 120), `${name}: ring at ${a}`).toBeLessThanOrEqual(ringOff + 0.5));
        for (let j = 1; j < bridge.length - 1; j++)
          expect(Math.abs(angleAt(d, bridge[j], bridge[j - 1], bridge[j + 1]) - 120), `${name}: bridge at ${bridge[j]}`).toBeLessThanOrEqual(bridgeOff + 0.5);
        for (const [e, next] of [
          [bridge[0], bridge[1]],
          [bridge[bridge.length - 1], bridge[bridge.length - 2]],
        ]) {
          const k = ring.indexOf(e);
          for (const r of [ring[(k + n - 1) % n], ring[(k + 1) % n]]) expect(Math.abs(angleAt(d, e, r, next) - 120), `${name}: end ${e}`).toBeLessThanOrEqual(ringOff + 0.5);
        }
        // (the ring's bonds drawn longer, straight and each at least a bond and a half; every other bond of the system its length)
        const length = (a: number, b: number) => Math.hypot(d.out.x[a] - d.out.x[b], d.out.y[a] - d.out.y[b]) / d.bond;
        const drawnLonger = ring.filter((a, k) => length(a, ring[(k + 1) % n]) > 1.05);
        expect(drawnLonger, name).toHaveLength(longer);
        ring.forEach((a, k) => {
          const l = length(a, ring[(k + 1) % n]);
          expect(l < 1.05 ? l > 0.95 : l >= 1.5, `${name}: ring bond at ${a}, ${l.toFixed(2)} long`).toBe(true);
        });
        const sys = d.mol.systemOf[ring[0]];
        const inRing = (a: number, b: number) => ring.some((x, k) => (x === a && ring[(k + 1) % n] === b) || (x === b && ring[(k + 1) % n] === a));
        for (const b of d.mol.bonds.filter((b) => d.mol.systemOf[b.a] === sys && d.mol.systemOf[b.b] === sys && !inRing(b.a, b.b)))
          expect(Math.abs(length(b.a, b.b) - 1), `${name}: bond ${b.a}-${b.b}`).toBeLessThan(0.05);
        // (no two atoms not bonded within 0.6 of a bond, no bond across another: on main the bridge was drawn through the ring)
        const heavy = [...Array(d.mol.n).keys()].filter((a) => d.mol.el[a] !== "H");
        const bonds = d.mol.bonds.filter((b) => d.mol.el[b.a] !== "H" && d.mol.el[b.b] !== "H");
        heavy.forEach((a, i) =>
          heavy.slice(i + 1).forEach((b) => {
            if (d.mol.neighbours[a].includes(b)) return;
            expect(length(a, b), `${name}: ${a} and ${b}`).toBeGreaterThan(0.6);
          }),
        );
        bonds.forEach((p, i) =>
          bonds.slice(i + 1).forEach((q) => {
            if ([p.a, p.b].some((a) => a === q.a || a === q.b)) return;
            expect(crossing(d.at(p.a), d.at(p.b), d.at(q.a), d.at(q.b)), `${name}: ${p.a}-${p.b} across ${q.a}-${q.b}`).toBe(false);
          }),
        );
      }
    },
  );

  it("draws every bond one bond long but the ring's bonds chosen for room: side chains and C=O included", { timeout: measured(4_000) }, () => {
    // (each bond between heavy atoms off one bond by more than 2%: exactly the ring's bonds drawn longer, as many as chosen; none of a
    // side chain, a C=O or the bridge - a group in the way turned, its bond kept: alpha-amanitin's Hyp C=O and its dihydroxyisoleucine's
    // CH-C(OH) and C-CH2OH among them; on main alpha-amanitin's C20=O21 and C43=O44, phalloidin's C0-C1 and C2=O3, and romidepsin's
    // C27=O28 were drawn shorter or longer)
    for (const [name, longer] of [
      ["alpha-Amanitin", 4],
      ["Phalloidin", 4],
      ["Romidepsin", 3],
      ["Cryptand [2.2.2]", 2],
    ] as const) {
      const d = drawn(name);
      const { ring } = acrossIn(d.mol)!;
      const n = ring.length;
      const length = (a: number, b: number) => Math.hypot(d.out.x[a] - d.out.x[b], d.out.y[a] - d.out.y[b]) / d.bond;
      const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
      const chosen = ring.flatMap((a, k) => (length(a, ring[(k + 1) % n]) >= 1.5 ? [key(a, ring[(k + 1) % n])] : []));
      expect(chosen, name).toHaveLength(longer);
      const off = d.mol.bonds.filter((b) => d.mol.el[b.a] !== "H" && d.mol.el[b.b] !== "H" && Math.abs(length(b.a, b.b) - 1) > 0.02).map((b) => key(b.a, b.b));
      expect(off.sort(), name).toEqual(chosen.sort());
    }
  });

  it("opens no branch point past 150 degrees between two of its bonds: alpha-amanitin's C12 and C19, romidepsin's C10 among them", { timeout: measured(4_000) }, () => {
    // (an atom of single bonds only and three heavy neighbours; on main alpha-amanitin's C12 and C19, phalloidin's C1, C5, N21 and its
    // chain's C52, and romidepsin's C10 were opened to 160-180)
    for (const name of FOUR) {
      const d = drawn(name);
      for (let a = 0; a < d.mol.n; a++) {
        const heavy = d.mol.neighbours[a].filter((v) => d.mol.el[v] !== "H");
        if (heavy.length !== 3 || d.mol.neighbours[a].some((v) => d.mol.bonds[d.mol.bondIndex.get(a < v ? `${a},${v}` : `${v},${a}`)!].order !== 1)) continue;
        // (150 to within 1e-9 degrees: an angle laid at 150 exactly measures a last bit either side of it)
        heavy.forEach((p, i) => heavy.slice(i + 1).forEach((q) => expect(angleAt(d, a, p, q), `${name}: at ${a}`).toBeLessThanOrEqual(150 + 1e-9)));
      }
    }
  });

  it("draws each as the molecule given: every stereocentre and double bond read back as it is", { timeout: measured(4_000) }, () => {
    for (const name of FOUR) {
      const d = drawn(name);
      expect(notAsGiven(d.input, d.out), name).toEqual([]);
    }
  });

  it("points no more ring C=O of alpha-amanitin's into the ring than two, none of romidepsin's", { timeout: measured(4_000) }, () => {
    // (main turned three of alpha-amanitin's into its ring, one of romidepsin's; of the outlines the bridge and the indole fused on it
    // find room in, the best leave two of alpha-amanitin's pointing in, none of romidepsin's)
    for (const [name, most] of [
      ["alpha-Amanitin", 2],
      ["Romidepsin", 0],
    ] as const) {
      const d = drawn(name);
      const across = acrossIn(d.mol)!;
      const poly = across.ring.map(d.at);
      const order = (a: number, b: number) => d.mol.bonds[d.mol.bondIndex.get(a < b ? `${a},${b}` : `${b},${a}`)!].order;
      const os = across.ring.flatMap((a) => d.mol.neighbours[a].filter((o) => d.mol.el[o] === "O" && !across.ring.includes(o) && order(a, o) === 2));
      expect(os.length, name).toBeGreaterThan(0);
      expect(os.filter((o) => inside(d.at(o), poly)).length, name).toBeLessThanOrEqual(most);
    }
  });
});
