/**
 * The classes as ruled today, as statements to assert on main's drawing of a molecule of the benchmark, of the held-out list, or of
 * those written here (../classesToday*.test.ts): each a molecule, the statement in words, and the test of it on the drawing. Atoms by
 * their index in the molecule's SMILES; the page's y runs up.
 */
import benchmark from "../../../../scripts/layout/molecules.json";
import heldOut from "../../../../scripts/layout/heldout.json";
import { layout2D, type Layout2D } from "../engine";
import { smallestRings } from "../rings";
import { fromSmiles } from "./fromSmiles";

/** Molecules on neither list that a statement is asserted on, by their SMILES. */
const MORE: Record<string, string> = {
  "(R)-Limonene": "CC1=CC[C@@H](CC1)C(C)=C",
  "(R)-Carvone": "CC1=CC[C@H](CC1=O)C(C)=C",
  "Salicylic acid": "OC(=O)c1ccccc1O",
  "Cyclohexanecarboxylic acid": "OC(=O)C1CCCCC1",
  Progesterone: "CC(=O)[C@H]1CC[C@@H]2[C@@]1(CC[C@H]3[C@H]2CCC4=CC(=O)CC[C@]34C)C",
  Digitoxigenin: "C[C@]12CC[C@@H](C[C@H]1CC[C@@H]3[C@@H]2CC[C@]4([C@@]3(CC[C@@H]4C5=CC(=O)OC5)O)C)O",
  Diosgenin: "C[C@@H]1CC[C@@]2([C@H]([C@H]3[C@@H](O2)C[C@@H]4[C@@]3(CC[C@H]5[C@H]4CC=C6[C@@]5(CC[C@@H](C6)O)C)C)C)OC1",
  Guanosine: "C1=NC2=C(N1[C@H]3[C@@H]([C@@H]([C@H](O3)CO)O)O)N=C(NC2=O)N",
  Uridine: "C1=CN(C(=O)NC1=O)[C@H]2[C@@H]([C@@H]([C@H](O2)CO)O)O",
  Thymidine: "CC1=CN(C(=O)NC1=O)[C@H]2C[C@@H]([C@H](O2)CO)O",
  "Cyclic AMP": "C1[C@@H]2[C@H]([C@H]([C@@H](O2)N3C=NC4=C(N=CN=C43)N)O)OP(=O)(O1)O",
  "L-Phenylalanine": "C1=CC=C(C=C1)C[C@@H](C(=O)O)N",
  "L-Histidine": "C1=C(NC=N1)C[C@@H](C(=O)O)N",
  "L-Glutamic acid": "C(CC(=O)O)[C@@H](C(=O)O)N",
  "L-Lysine": "C(CCN)C[C@@H](C(=O)O)N",
  "L-Valine": "CC(C)[C@@H](C(=O)O)N",
  "L-Threonine": "C[C@H]([C@@H](C(=O)O)N)O",
  "Ala-Phe-Gly": "C[C@H](N)C(=O)N[C@@H](Cc1ccccc1)C(=O)NCC(=O)O",
  "Leu-enkephalin": "N[C@@H](Cc1ccc(O)cc1)C(=O)NCC(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CC(C)C)C(=O)O",
  "Angiotensin II":
    "N[C@@H](CC(=O)O)C(=O)N[C@@H](CCCNC(=N)N)C(=O)N[C@@H](C(C)C)C(=O)N[C@@H](Cc1ccc(O)cc1)C(=O)N[C@@H]([C@@H](C)CC)C(=O)N[C@@H](Cc1c[nH]cn1)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)O",
  Bradykinin:
    "N[C@@H](CCCNC(=N)N)C(=O)N1CCC[C@H]1C(=O)N1CCC[C@H]1C(=O)NCC(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CO)C(=O)N1CCC[C@H]1C(=O)N[C@@H](Cc1ccccc1)C(=O)N[C@@H](CCCNC(=N)N)C(=O)O",
  "Stearic acid": "CCCCCCCCCCCCCCCCCC(=O)O",
  "Ingenol 3-angelate": "C[C@@H]1C[C@@H]2[C@@H](C2(C)C)[C@@H]3C=C([C@H]([C@]4([C@@]1(C3=O)C=C([C@@H]4OC(=O)/C(C)=C\\C)C)O)O)CO",
  Decarbamoylsaxitoxin: "C1CN2C(=N[C@H]([C@H]3[C@]2(C1(O)O)NC(=N3)N)CO)N",
  Dihydroartemisinin: "C[C@@H]1CC[C@H]2[C@H](C(O)O[C@H]3[C@@]24[C@H]1CC[C@](O3)(OO4)C)C",
  "Gibberellin A1": "C[C@@]12[C@H](CC[C@@]3([C@@H]1[C@@H]([C@]45[C@H]3CC[C@](C4)(C(=C)C5)O)C(=O)O)OC2=O)O",
};

const smilesOf = (name: string) =>
  MORE[name] ?? [...benchmark.molecules, ...heldOut.molecules].find((m: { name: string; smiles?: string }) => m.name === name)!.smiles!;

const drawings = new Map<string, Seen>();

/** A drawing as the statements see it: its places, its bond length (the median), and what its wedges say. */
export type Seen = ReturnType<typeof seenOf>;

/** Main's drawing of the benchmark molecule `name`, drawn once. */
export function seen(name: string): Seen {
  let s = drawings.get(name);
  if (!s) drawings.set(name, (s = seenOf(name)));
  return s;
}

function seenOf(name: string) {
  const g = fromSmiles(smilesOf(name));
  const d: Layout2D = layout2D(g);
  const lengths = g.bonds.map((b) => Math.hypot(d.x[b.a] - d.x[b.b], d.y[b.a] - d.y[b.b])).sort((p, q) => p - q);
  const L = lengths[lengths.length >> 1];
  const rings = smallestRings(
    g.atoms.length,
    g.bonds.map((b) => [b.a, b.b] as const),
  );
  type At = number | { x: number; y: number };
  const xOf = (a: At) => (typeof a === "number" ? d.x[a] : a.x);
  const yOf = (a: At) => (typeof a === "number" ? d.y[a] : a.y);
  return {
    d,
    L,
    rings,
    /** The middle of some atoms. */
    mid: (atoms: readonly number[]) => ({ x: atoms.reduce((s, a) => s + d.x[a], 0) / atoms.length, y: atoms.reduce((s, a) => s + d.y[a], 0) / atoms.length }),
    /** `a` above `b`, by a quarter of a bond. */
    above: (a: At, b: At) => yOf(a) > yOf(b) + 0.25 * L,
    /** `a` right of `b`, by a quarter of a bond. */
    right: (a: At, b: At) => xOf(a) > xOf(b) + 0.25 * L,
    /** The face the group `to` of the centre `from` is on, as the wedges draw it: a wedge to it, or the other face where its H is wedged. */
    face: (from: number, to: number): "front" | "back" | null => {
      const w = d.wedges.find((x) => x.from === from && x.to === to);
      if (w) return w.stereo === "up" ? "front" : "back";
      const h = d.wedges.find((x) => x.from === from && x.to < 0);
      if (h) return h.stereo === "up" ? "back" : "front";
      return null;
    },
    /** The direction from `a` to `b`, in degrees anticlockwise from the page's right. */
    direction: (a: number, b: number) => (Math.atan2(d.y[b] - d.y[a], d.x[b] - d.x[a]) * 180) / Math.PI,
  };
}

/** How far a direction is from level, in degrees. */
export const offLevel = (degrees: number) => Math.min(Math.abs(degrees), 180 - Math.abs(degrees));

/** A statement: the molecule, the words, its test on the drawing - and, where it does not hold on main, what will change it. */
export type Statement = { molecule: string; says: string; holds: (s: Seen) => boolean; notYet?: string };

/** What will change a statement that does not hold on main. */
export const ROW = "to change when Clean-up draws this class as its recorded ruling says";

/** A flat pyranose: its ring O at the ring's top, C-1 at its right, C-5 at its left with C-6 up and left of it. */
export function pyranose(molecule: string, ring: number[], o: number, c1: number, c5: number, c6: number): Statement[] {
  return [
    { molecule, says: `ring O ${o} at the ring's top`, holds: (s) => ring.every((a) => a === o || s.above(o, a)) },
    { molecule, says: `C-1 ${c1} at its right`, holds: (s) => s.right(c1, s.mid(ring)) && ring.every((a) => !s.right(a, c1)) },
    { molecule, says: `C-5 ${c5} at its left, C-6 ${c6} up and left of it`, holds: (s) => s.right(s.mid(ring), c5) && s.above(c6, c5) && s.right(c5, c6) },
  ];
}

/**
 * A pyranose drawn as a level chair (docs/LAYOUT-2D.md, *Sugars and nucleosides*): every ring atom in depth, C-1 the rightmost, C-4 the
 * leftmost, the ring O behind C-2 and C-3 and right of the ring's middle. `ring`: C-1 to C-5, then the ring O.
 */
export function chair(molecule: string, ring: number[]): Statement {
  const [c1, c2, c3, c4, , o] = ring;
  return {
    molecule,
    says: `a level chair: C-1 ${c1} at the right-hand end, C-4 ${c4} at the left, the ring O ${o} at the back right`,
    holds: (s) => {
      const z = (a: number) => s.d.depth[a];
      if (ring.some((a) => z(a) == null)) return false;
      const xs = ring.map((a) => s.d.x[a]);
      return s.d.x[c1] >= Math.max(...xs) - 1e-9 && s.d.x[c4] <= Math.min(...xs) + 1e-9 && z(o)! < z(c2)! && z(o)! < z(c3)! && s.right(o, s.mid(ring));
    },
  };
}

/**
 * A pyranose drawn as a level chair turned over - the same chair seen from its other side, as the unit further out of a beta(1->4) link
 * is drawn (docs/LAYOUT-2D.md, *Sugars and nucleosides*): every ring atom in depth, C-1 the rightmost, C-4 the leftmost, the ring O in
 * front of C-2 and C-3 and right of the ring's middle. `ring`: C-1 to C-5, then the ring O.
 */
export function chairTurnedOver(molecule: string, ring: number[]): Statement {
  const [c1, c2, c3, c4, , o] = ring;
  return {
    molecule,
    says: `a level chair turned over: C-1 ${c1} at the right-hand end, C-4 ${c4} at the left, the ring O ${o} at the front right`,
    holds: (s) => {
      const z = (a: number) => s.d.depth[a];
      if (ring.some((a) => z(a) == null)) return false;
      const xs = ring.map((a) => s.d.x[a]);
      return s.d.x[c1] >= Math.max(...xs) - 1e-9 && s.d.x[c4] <= Math.min(...xs) + 1e-9 && z(o)! > z(c2)! && z(o)! > z(c3)! && s.right(o, s.mid(ring));
    },
  };
}

/** A flat ring's groups: one above the ring on a solid wedge, one below on a hashed one - each [centre, group, face]. */
export function faces(molecule: string, groups: [number, number, "front" | "back"][]): Statement {
  return {
    molecule,
    says: `a group above the ring on a solid wedge, below on a hashed one: ${groups.map(([c, g, f]) => `${c}-${g} ${f}`).join(", ")}`,
    holds: (s) => groups.every(([c, g, f]) => s.face(c, g) === f),
  };
}

/** A flat ring's H's drawn on its centres: each in front on a solid wedge, or behind on a hashed one - each [centre, face]. */
export function hydrogenFaces(molecule: string, hydrogens: [number, "front" | "back"][]): Statement {
  return {
    molecule,
    says: `the H drawn at each centre in front on a solid wedge, behind on a hashed one: ${hydrogens.map(([c, f]) => `${c} ${f}`).join(", ")}`,
    holds: (s) => hydrogens.every(([c, f]) => s.d.wedges.some((w) => w.from === c && w.to < 0 && w.stereo === (f === "front" ? "up" : "down"))),
  };
}

/** A sugar on a steroid's O at C-3: the sugar's ring to the left of C-3, its anomeric carbon on the ring's side toward it. */
export function sugarOnSteroid(molecule: string, c3: number, ring: number[], anomeric: number): Statement {
  return {
    molecule,
    says: `the sugar on C-3 ${c3} to its left, its anomeric carbon ${anomeric} on the side toward it`,
    holds: (s) => s.right(c3, s.mid(ring)) && s.right(anomeric, s.mid(ring)),
  };
}

/** A furanose of a nucleoside: its ring O at the top, C-1' at the right with the base to its right, C-5' up and left of C-4'. */
export function nucleoside(molecule: string, ring: number[], o: number, c1: number, base: number, c4: number, c5: number, which = ""): Statement[] {
  const w = which ? `${which}: ` : "";
  return [
    { molecule, says: `${w}ring O ${o} at the top`, holds: (s) => ring.every((a) => a === o || s.above(o, a)) },
    { molecule, says: `${w}C-1' ${c1} at the right, the base ${base} to its right`, holds: (s) => s.right(c1, s.mid(ring)) && s.right(base, c1) },
    { molecule, says: `${w}C-5' ${c5} up and left of C-4' ${c4}`, holds: (s) => s.above(c5, c4) && s.right(c4, c5) },
  ];
}

/**
 * A steroid: rings A and B a level row, C and D above and to the right, C-3 the leftmost ring atom (C-2 beside it as far left) and low,
 * C-17 at the upper right of ring D, the methyls C-18 and C-19 - each [the ring atom it is on, the methyl] - straight up on solid wedges.
 */
export function steroid(molecule: string, a: number[], b: number[], c: number[], d: number[], c3: number, c17: number, methyls: [number, number][]): Statement[] {
  const all = [...new Set([...a, ...b, ...c, ...d])];
  return [
    { molecule, says: "rings A and B a level row, B to the right", holds: (s) => Math.abs(s.mid(a).y - s.mid(b).y) < 0.25 * s.L && s.right(s.mid(b), s.mid(a)) },
    { molecule, says: "rings C and D above and to the right", holds: (s) => s.above(s.mid(c), s.mid(b)) && s.right(s.mid(c), s.mid(b)) && s.right(s.mid(d), s.mid(c)) },
    { molecule, says: `C-3 ${c3} the leftmost ring atom, and low`, holds: (s) => all.every((x) => !s.right(c3, x)) && s.above(s.mid(a), c3) },
    { molecule, says: `C-17 ${c17} at the upper right of ring D`, holds: (s) => s.d.x[c17] > s.mid(d).x && s.above(c17, s.mid(d)) },
    {
      molecule,
      says: `the methyls ${methyls.map(([, m]) => m).join(" and ")} straight up on solid wedges`,
      holds: (s) => methyls.every(([on, m]) => Math.abs(s.direction(on, m) - 90) < 10 && s.d.wedges.some((w) => w.from === on && w.to === m && w.stereo === "up")),
    },
  ];
}

/** The rings of the ring system through `atom`: its rings of the smallest set, and every ring sharing an atom with one of them. */
export function systemRings(s: Seen, atom: number): number[][] {
  const own = s.rings.filter((r) => r.includes(atom));
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of s.rings) {
      if (own.includes(r) || !own.some((q) => q.some((a) => r.includes(a)))) continue;
      own.push(r);
      grew = true;
    }
  }
  return own;
}

/**
 * A row of fused rings, the ring system through `atom`, rising to the right: its rightmost ring's middle above its leftmost's, by a
 * quarter of a bond (GR-3.4.2: the extra rings toward the right and the top).
 */
export function rowRises(molecule: string, atom: number): Statement {
  return {
    molecule,
    says: "the ring row rises to the right",
    holds: (s) => {
      const middles = systemRings(s, atom).map((r) => s.mid(r));
      const left = middles.reduce((p, q) => (q.x < p.x ? q : p));
      const right = middles.reduce((p, q) => (q.x > p.x ? q : p));
      return s.right(right, left) && s.above(right, left);
    },
  };
}

/**
 * A lone six-ring standing on its axis, the ring atoms `ends` opposite each other, the first on top: the axis upright, within 15 degrees
 * (half the lattice's turn); the group `up` above every ring atom, each of `down` below the ring's middle by a quarter of a bond; and
 * `right`, where given, to the right of the axis (GR-3.1.2, the principal group to the right).
 */
export function loneRing(molecule: string, ends: [number, number], up: number, down: number[], right?: number): Statement[] {
  const ring = (s: Seen) => s.rings.find((r) => r.length === 6 && ends.every((a) => r.includes(a)))!;
  return [
    { molecule, says: `the ring stands upright on its axis ${ends.join("-")}`, holds: (s) => offLevel(s.direction(ends[1], ends[0])) > 75 },
    {
      molecule,
      says: `${up} above the ring, ${down.join(", ")} below it`,
      holds: (s) => ring(s).every((a) => s.above(up, a)) && down.every((a) => s.above(s.mid(ring(s)), a)),
    },
    ...(right == null ? [] : [{ molecule, says: `${right} to the right of the axis`, holds: (s: Seen) => s.right(right, s.mid(ends)) }]),
  ];
}

/** The big ring of a drawing: its largest ring of the smallest set (through `through`, where given). */
export function bigRing(s: Seen, through?: number): number[] {
  return s.rings.filter((r) => through == null || r.includes(through)).reduce((p, q) => (q.length > p.length ? q : p));
}

/** The six-ring through the ring O `o`. */
export function sixRing(s: Seen, o: number): number[] {
  return s.rings.find((r) => r.length === 6 && r.includes(o))!;
}

/** Whether a ring - its atoms in order round - is drawn a regular polygon of the drawing's bond, to a fiftieth of a bond. */
function regular(s: Seen, ring: number[]): boolean {
  const c = s.mid(ring);
  const r = 0.5 / Math.sin(Math.PI / ring.length);
  return ring.every((a, i) => {
    const b = ring[(i + 1) % ring.length];
    return Math.abs(Math.hypot(s.d.x[a] - c.x, s.d.y[a] - c.y) / s.L - r) < 0.02 && Math.abs(Math.hypot(s.d.x[a] - s.d.x[b], s.d.y[a] - s.d.y[b]) / s.L - 1) < 0.02;
  });
}

/** Whether atom `a` lies inside a ring's outline. */
function within(s: Seen, ring: number[], a: number): boolean {
  let inside = false;
  for (let i = 0; i < ring.length; i++) {
    const [p, q] = [ring[i], ring[(i + 1) % ring.length]];
    if (s.d.y[p] > s.d.y[a] !== s.d.y[q] > s.d.y[a] && s.d.x[a] < s.d.x[p] + ((s.d.y[a] - s.d.y[p]) / (s.d.y[q] - s.d.y[p])) * (s.d.x[q] - s.d.x[p])) inside = !inside;
  }
  return inside;
}

/**
 * The small rings on a large ring - each `[an atom of it, its size]`, fused on a side of it or run through by three atoms - drawn as
 * they are alone, regular, and outside it: the large ring, the one through the atom `through`, gives where one asks an angle the
 * lattice has not (ringSystem `smallRegular`, `placeHeldRun`).
 */
export function smallRingsRegular(molecule: string, through: number, small: [number, number][]): Statement[] {
  return small.map(([atom, size]) => ({
    molecule,
    says: `the ring of ${size} through ${atom} regular, and outside the big ring`,
    holds: (s) => {
      const ring = s.rings.find((r) => r.length === size && r.includes(atom))!;
      const big = bigRing(s, through);
      return regular(s, ring) && ring.every((a) => big.includes(a) || !within(s, big, a));
    },
  }));
}

/** Six-membered rings each standing point up, two sides upright within a degree - each by an atom of it and an atom next to that in no other six - so that a row of them runs level. */
export function pointUp(molecule: string, says: string, rings: [number, number][]): Statement {
  return {
    molecule,
    says,
    holds: (s) =>
      rings.every(([a, b]) => {
        const ring = s.rings.find((r) => r.length === 6 && r.includes(a) && r.includes(b))!;
        return ring.filter((v, i) => offLevel(s.direction(v, ring[(i + 1) % 6])) > 89).length === 2;
      }),
  };
}

/**
 * A large ring that meets two small ones at an atom (ringSystem `roundFromSmall`): the two small rings - `hub` and `beside`, each in
 * order round - regular and on opposite sides of the side they share, as they are drawn without the large ring; the large ring closed
 * round outside them; and nothing inside it, the groups on it (`groups`, each a first atom) pointing out.
 */
export function smallRingsWhole(molecule: string, through: number, hub: number[], beside: number[], groups: number[]): Statement[] {
  const shared = hub.filter((a) => beside.includes(a));
  return [
    { molecule, says: `the rings of ${hub.length} and ${beside.length} atoms that meet the big ring at one atom each regular`, holds: (s) => regular(s, hub) && regular(s, beside) },
    {
      molecule,
      says: `the two on opposite sides of the bond they share, ${shared.join("-")}`,
      holds: (s) => {
        const [p, q] = shared;
        const side = (m: { x: number; y: number }) => Math.sign((s.d.x[q] - s.d.x[p]) * (m.y - s.d.y[p]) - (s.d.y[q] - s.d.y[p]) * (m.x - s.d.x[p]));
        return side(s.mid(hub)) === -side(s.mid(beside));
      },
    },
    {
      molecule,
      says: `nothing inside the big ring: the two small rings outside it, and the groups at ${groups.join(", ")} pointing out`,
      holds: (s) => {
        const ring = bigRing(s, through);
        return [...hub, ...beside, ...groups].every((a) => ring.includes(a) || !within(s, ring, a));
      },
    },
  ];
}

/** A fatty acid: C-1 at the right of its chain with its C=O up, and the chain a level zigzag that steps at each cis double bond. */
/**
 * A peptide as ruled: its main chain (`chain`, in order from its N end's N to its C end's carbonyl carbon, through every alpha carbon)
 * a regular zigzag, level - every bond along it rightwards, 30 degrees above or below level in turn, within a degree - so that the N
 * end's amine is its left end; and the C end on the right. The bond on from the N of a proline (`prolines`), to its alpha carbon, is
 * level itself, the zigzag going on after it in the same phase.
 */
export function peptide(molecule: string, chain: number[], prolines: number[] = []): Statement[] {
  const [n, c] = [chain[0], chain[chain.length - 1]];
  return [
    {
      molecule,
      says: `the N end's amine ${n} is the left end of the level chain ${chain.join("-")}`,
      holds: (s) => {
        const ways = chain.slice(1).map((b, i) => s.direction(chain[i], b));
        const level = (i: number) => prolines.includes(chain[i]);
        const first = Math.sign(ways[0]) || 1;
        return ways.every((way, i) => Math.abs(way) < 90 && (!level(i) || Math.abs(way) < 1)) && ways.filter((_, i) => !level(i)).every((way, k) => Math.abs(way - first * (k % 2 ? -30 : 30)) < 1);
      },
    },
    { molecule, says: `C end ${c} right`, holds: (s) => s.right(c, n) },
  ];
}

/**
 * A fatty acid - C-1 `c1`, its =O `o`, its last carbon `end`, its cis double bonds `doubles` in order from the end: C-1 at the right
 * with its C=O up; and with one or two cis double bonds, or none, its chain a level zigzag, stepping at each; with three or more in a
 * row, folded back on itself, C-1 above its last carbon, both at the right, the fold at the left.
 */
export function fattyAcid(molecule: string, c1: number, o: number, end: number, doubles: [number, number][]): Statement[] {
  // (the runs between the double bonds: from the end to the first, ..., from the last to C-1)
  const cuts = [end, ...doubles.flat(), c1];
  const runs = Array.from({ length: doubles.length + 1 }, (_, k) => [cuts[2 * k], cuts[2 * k + 1]] as const);
  const chain = Array.from({ length: Math.abs(c1 - end) + 1 }, (_, k) => Math.min(c1, end) + k);
  const right = { molecule, says: `C-1 ${c1} at the right with its C=O up`, holds: (s: Seen) => chain.every((x) => !s.right(x, c1)) && s.right(c1, end) && s.above(o, c1) };
  if (doubles.length >= 3)
    return [
      right,
      {
        molecule,
        says: `the chain folded back on itself: C-1 ${c1} above its last carbon ${end}, both three bonds or more right of the fold's leftmost atom`,
        holds: (s) => {
          const left = Math.min(...chain.map((x) => s.d.x[x]));
          return s.above(c1, end) && [c1, end].every((x) => s.d.x[x] - left >= 3 * s.L);
        },
      },
    ];
  return [
    right,
    {
      molecule,
      says: "the chain a level zigzag, stepping at each cis double bond",
      // (each run between double bonds within 15 degrees of level; each double bond a step: its ends a quarter of a bond apart in height)
      holds: (s) => runs.every(([p, q]) => Math.abs(p - q) < 2 || offLevel(s.direction(p, q)) < 15) && doubles.every(([p, q]) => Math.abs(s.d.y[p] - s.d.y[q]) > 0.25 * s.L),
    },
  ];
}

/** An acyl chain of a lipid: its carbonyl carbon, its =O, its last carbon, and its cis double bonds, each by its two carbons. */
export type Acyl = [c1: number, o: number, end: number, doubles?: [number, number][]];

/**
 * A lipid: its acyl chains, each with its C=O up; those that leave its glycerol to the left - a phospholipid's two, a triglyceride's
 * first two - side by side, parallel and level, each carbonyl at its chain's right; a chain that leaves to the right, a triglyceride's
 * third, with its carbonyl at its left.
 */
export function lipid(molecule: string, left: Acyl[], right: Acyl[] = []): Statement[] {
  const all = [...left, ...right];
  const list = (chains: Acyl[]) => chains.map(([c1]) => c1).join(" and ");
  return [
    { molecule, says: "each chain's C=O up", holds: (s) => all.every(([c1, o]) => s.above(o, c1)) },
    {
      molecule,
      says: `the chains from ${list(left)} to the left, their carbonyls at their right, parallel and level`,
      holds: (s) => {
        const ways = left.map(([c1, , end]) => s.direction(c1, end));
        return left.every(([c1, , end]) => s.right(c1, end)) && ways.every((w) => offLevel(w) < 15 && Math.abs(((w - ways[0] + 540) % 360) - 180) < 15);
      },
    },
    ...(right.length ? [{ molecule, says: `the chain from ${list(right)} to the right, its carbonyl at its left`, holds: (s: Seen) => right.every(([c1, , end]) => s.right(end, c1)) }] : []),
  ];
}

/**
 * A lipid's acyl chains each straight: every carbon of a chain within one bond length of its run's line - the runs the chain's
 * stretches between its steps, a step a cis double bond with the bond on either side of it, each run's line through its first and
 * last carbons - so that no end hooks off its line.
 */
export function chainsOnTheirLines(molecule: string, chains: Acyl[]): Statement {
  return {
    molecule,
    says: `every carbon of the chains from ${chains.map(([c1]) => c1).join(" and ")} within one bond length of its run's line, the runs between its steps`,
    holds: (s) =>
      chains.every(([c1, o, end, doubles = []]) => {
        // (the chain's carbons numbered on from C-1 to its end, its =O passed over; the runs cut at each step, nearest C-1 first: from C-1
        // to the carbon before the double bond's near carbon, and so on from the carbon after its far carbon)
        const step = Math.sign(end - c1);
        const ends = doubles.map(([p, q]) => (step * (q - p) > 0 ? [p - step, q + step] : [q - step, p + step])).sort((u, v) => step * (u[0] - v[0]));
        const cuts = [c1, ...ends.flat(), end];
        return Array.from({ length: doubles.length + 1 }, (_, k) => [cuts[2 * k], cuts[2 * k + 1]]).every(([p, q]) => {
          const [dx, dy] = [s.d.x[q] - s.d.x[p], s.d.y[q] - s.d.y[p]];
          const len = Math.hypot(dx, dy);
          const atoms = Array.from({ length: Math.abs(q - p) + 1 }, (_, k) => p + step * k).filter((a) => a !== o);
          return atoms.every((a) => Math.abs((s.d.x[a] - s.d.x[p]) * dy - (s.d.y[a] - s.d.y[p]) * dx) / len <= s.L + 1e-9);
        });
      }),
  };
}
