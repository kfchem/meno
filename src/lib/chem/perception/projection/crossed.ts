/**
 * Which of two bonds that cross in a flat drawing passes behind the other, from the configuration the structure has (`crossedBehind`): a ring
 * system no drawing can lay flat - ginkgolide B's, three rings on one bond - has a bond across another, and which of them is nearer the viewer
 * is no matter of taste: the configuration fixes it, as it fixes which bridge of a cage is in front.
 *
 * Two sources, in turn:
 *
 * - **The solid** (./embed): the small rings the two bonds are in and those next to them, each stereocentre the way round it is given, seen the
 *   way they are drawn - the straight map of the solid onto the page that best puts its atoms where they are drawn (`viewed`); the way that map
 *   looks along is the depth. Mirrored, the solid is the other hand's and the depth the other way round.
 * - **The wedges and hashes** at the four atoms, where no solid says: the broad end of a solid wedge out of the page, of a hashed one behind it,
 *   every other atom in it.
 *
 * Nothing is guessed. The solid says nothing where a ring junction beside the crossing, or a group's own centre, has no configuration given - its
 * hand would be the finder's choice - where it has a centre the wrong way round, where the bonds beside the crossing and the whole of it disagree,
 * or where the two bonds are less than `LEAST_APART` of a bond apart in depth. Where the solid and the wedges say different things neither is
 * taken. Pure arithmetic on places and bonds: the drawing's places in, pairs of bonds out.
 */
import { CAGE_MOST_RING, solidSized, WHOLE_SOLID_MOST_ATOMS } from "../cages";
import { ringsAlike } from "../rings";
import { awayFrom, bondAngle, crossV, dotV, embed, normalise, orderBetween, subV, type Order, type SolidMolecule } from "./embed";
import * as ownMath from "../../../ownMath";

type Vec3 = [number, number, number];
type Pt = { readonly x: number; readonly y: number };

/** Two bonds of a drawing that cross, by their places among the structure's bonds: the one that passes behind, and the one in front of it. */
export type Crossed = { back: number; front: number };

/** A wedge as drawn: narrow at `from`, broad at `to`, out of the page (up) or behind it (down). */
export type DrawnWedge = { from: number; to: number; stereo: "up" | "down" };

/** The least two bonds of a solid are apart in depth where they cross, in bonds, for one to be said to pass behind the other: nearer, they all but meet. */
export const LEAST_APART = 0.5;

/** How much of a solid's spread its thickness is, as a part of the whole, before its drawing says how it is tilted: benzene's is none, a chair's is 0.03. */
const LEAST_THICKNESS = 0.01;

/** Where two bonds cross on the page, as a part of the way along each, away from their ends; none where they do not. */
function crossing(p: Pt, q: Pt, r: Pt, s: Pt): { t: number; u: number } | null {
  const d = { x: q.x - p.x, y: q.y - p.y };
  const e = { x: s.x - r.x, y: s.y - r.y };
  const den = d.x * e.y - d.y * e.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((r.x - p.x) * e.y - (r.y - p.y) * e.x) / den;
  const u = ((r.x - p.x) * d.y - (r.y - p.y) * d.x) / den;
  return t > 1e-9 && t < 1 - 1e-9 && u > 1e-9 && u < 1 - 1e-9 ? { t, u } : null;
}

/** Whether an atom's bonds go to a tetrahedron's corners, as a stereocentre's do - not beside a double bond, nor straight through. */
const tetrahedral = (mol: SolidMolecule, a: number) => Math.abs(bondAngle(mol, a) - ownMath.acos(-1 / 3)) < 1e-6;

/** A solid's part round a crossing: its atoms with their places in space, and which of them are of the rings the two bonds are in or start from. */
type Part = { atoms: number[]; index: Map<number, number>; X: Vec3[]; near: number[] };

/** The atoms of `rings` joined to `from` through shared ring atoms: one body - two rings a plain bond joins turn about it, and are two. */
function joined(rings: readonly number[][], from: number): Set<number> {
  const out = new Set([from]);
  for (let grown = true; grown; ) {
    grown = false;
    for (const r of rings) {
      if (!r.some((a) => out.has(a)) || r.every((a) => out.has(a))) continue;
      for (const a of r) out.add(a);
      grown = true;
    }
  }
  return out;
}

/**
 * The small rings round two crossing bonds, as one solid: of the rings that hold an atom of either, those that are one body with an atom of each
 * bond in it; then the rings sharing an atom with these, a whole round of rings at a time, as many as a ring system seen as one solid has atoms
 * (`WHOLE_SOLID_MOST_ATOMS`). None where there is no such body or are two, where a metal or a star is in it, or where a junction of its rings beside the
 * crossing has no configuration given.
 */
function partRound(mol: SolidMolecule, rings: readonly number[][], [a, b, c, d]: readonly [number, number, number, number], same: Order): Part | null {
  const holding = rings.filter((r) => [a, b, c, d].some((v) => r.includes(v)));
  const bodies = [a, b, c, d].map((v) => joined(holding, v)).filter((body) => (body.has(a) || body.has(b)) && (body.has(c) || body.has(d)));
  const near = bodies[0];
  // (two bodies, the bonds joining them: how they stand to each other is not the rings' to say)
  if (!near || bodies.some((body) => ![...body].every((v) => near.has(v)))) return null;
  let taken = holding.filter((r) => near.has(r[0]));
  if (!taken.length || !solidSized(mol.el, [...near], taken, WHOLE_SOLID_MOST_ATOMS)) return null;
  let atoms = near;
  for (;;) {
    const next = rings.filter((r) => !taken.includes(r) && r.some((v) => atoms.has(v)));
    const more = new Set([...atoms, ...next.flat()]);
    if (!next.length || !solidSized(mol.el, [...more], next, WHOLE_SOLID_MOST_ATOMS)) break;
    taken = [...taken, ...next];
    atoms = more;
  }
  // (a ring junction beside the crossing with no configuration given: the hand of its solid would be the finder's choice)
  const inside = (v: number) => mol.neighbours[v].filter((n) => atoms.has(n)).length;
  if ([...near].some((v) => inside(v) >= 3 && tetrahedral(mol, v) && !mol.tetra.has(v))) return null;
  const list = [...atoms].sort((p, q) => p - q);
  return { atoms: list, index: new Map(list.map((v, i) => [v, i])), X: embed(mol, list, false, same), near: list.filter((v) => near.has(v)) };
}

/** Whether each centre given is that way round in the solid, of those with three bonds or more in it. */
function handGiven(mol: SolidMolecule, part: Part): boolean {
  return part.atoms.every((a) => {
    const t = mol.tetra.get(a);
    if (!t) return true;
    const p = part.X[part.index.get(a)!];
    const known = t.neighbours.map((n, k) => [n, k] as const).filter(([n]) => n >= 0 && part.index.has(n));
    if (known.length < 3) return true;
    const three = known.slice(0, 3);
    // (the volume of three, as the volume of the first three says it: the same, or the other way, by which one is left out)
    const left = [0, 1, 2, 3].find((k) => !three.some(([, q]) => q === k))!;
    const v = three.map(([n]) => subV(part.X[part.index.get(n)!], p));
    return Math.sign(dotV(v[0], crossV(v[1], v[2]))) === t.volume * (left % 2 === 1 ? 1 : -1);
  });
}

/**
 * Where an atom of the crossing stands in the solid: its place there; or, a group's first atom, a bond out from the ring atom it is on - only
 * where the rings leave it one way to go: off an atom with a double bond, in its plane (a lactone's C=O), or off a junction of three ring bonds.
 * None elsewhere: a group on a ring's own tetrahedral atom, or on a nitrogen, stands up from the ring or along it as the ring puckers.
 */
function standsAt(mol: SolidMolecule, part: Part, a: number, on: number): Vec3 | null {
  const own = part.index.get(a);
  if (own != null) return part.X[own];
  const c = part.index.get(on);
  if (c == null) return null;
  const inside = mol.neighbours[on].filter((b) => part.index.has(b));
  if (inside.length < 3 && !mol.neighbours[on].some((b) => orderBetween(mol, on, b) === 2)) return null;
  const p = part.X[c];
  const way = awayFrom(inside.map((b) => normalise(subV(part.X[part.index.get(b)!], p))));
  return [p[0] + way[0], p[1] + way[1], p[2] + way[2]];
}

/**
 * How deep each point of a solid lies, seen the way it is drawn: the straight map from space onto the page that takes the solid's points nearest
 * to where they are drawn (least squares), its two rows the page's right and up as the solid has them, and what is square to both, the right-hand
 * way round, toward the viewer. None where the points are drawn all but on one line.
 */
function viewed(from: readonly Vec3[], to: readonly Pt[]): ((p: Vec3) => number) | null {
  const n = from.length;
  const mid = [0, 1, 2].map((k) => from.reduce((s, p) => s + p[k], 0) / n) as Vec3;
  const [mx, my] = [to.reduce((s, p) => s + p.x, 0) / n, to.reduce((s, p) => s + p.y, 0) / n];
  const A = [0, 1, 2].map(() => [0, 0, 0]);
  const [bx, by]: [Vec3, Vec3] = [[0, 0, 0], [0, 0, 0]];
  from.forEach((p, i) => {
    const f = subV(p, mid);
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) A[r][c] += f[r] * f[c];
      bx[r] += (to[i].x - mx) * f[r];
      by[r] += (to[i].y - my) * f[r];
    }
  });
  // (a solid all but flat has no thickness for the drawing's liberties to be laid to: its map runs along it)
  const least = LEAST_THICKNESS * (A[0][0] + A[1][1] + A[2][2]);
  const rows = A.map((row, r) => row.map((v, c) => (r === c ? v + least : v)) as Vec3);
  const det = dotV(rows[0], crossV(rows[1], rows[2]));
  if (Math.abs(det) < 1e-12) return null;
  const inverse = [crossV(rows[1], rows[2]), crossV(rows[2], rows[0]), crossV(rows[0], rows[1])];
  const solved = (b: Vec3) => [0, 1, 2].map((k) => (inverse[0][k] * b[0] + inverse[1][k] * b[1] + inverse[2][k] * b[2]) / det) as Vec3;
  const [right, up] = [solved(bx), solved(by)];
  const toward = crossV(right, up);
  if (ownMath.hypotOf(toward) < 1e-3) return null;
  const way = normalise(toward);
  return (p) => dotV(subV(p, mid), way);
}

/** Which of two crossing bonds is behind, as the solid has them: below nothing the first, above it the second; 0 where it does not say. */
function bySolid(mol: SolidMolecule, rings: readonly number[][], at: readonly Pt[], four: readonly [number, number, number, number], t: number, u: number, same: Order): number {
  const part = partRound(mol, rings, four, same);
  if (!part || !handGiven(mol, part)) return 0;
  const [a, b, c, d] = four;
  const places = [standsAt(mol, part, a, b), standsAt(mol, part, b, a), standsAt(mol, part, c, d), standsAt(mol, part, d, c)];
  if (!places.every((p): p is Vec3 => p != null)) return 0;
  // (seen as the rings beside the crossing are drawn, and as all of the part is: a drawing pulled about says one thing by both, or nothing)
  const says = [part.near, part.atoms].map((of) => {
    const more = four.map((v, k) => [v, places[k]] as const).filter(([v]) => !of.includes(v));
    const depth = viewed([...of.map((v) => part.X[part.index.get(v)!]), ...more.map(([, p]) => p)], [...of, ...more.map(([v]) => v)].map((v) => at[v]));
    if (!depth) return 0;
    const [za, zb, zc, zd] = places.map(depth);
    const apart = za + (zb - za) * t - (zc + (zd - zc) * u);
    return Math.abs(apart) < LEAST_APART ? 0 : Math.sign(apart);
  });
  return says[0] === says[1] ? says[0] : 0;
}

/** Which of two crossing bonds is behind, as the wedges drawn at their atoms say (as `bySolid`): 0 where they do not, or one atom is said to be both before the page and behind it. */
function byWedges(wedges: readonly DrawnWedge[], four: readonly [number, number, number, number], t: number, u: number): number {
  const lift = (a: number) => {
    const said = new Set(wedges.filter((w) => w.to === a).map((w) => (w.stereo === "up" ? 1 : -1)));
    return said.size > 1 ? null : ([...said][0] ?? 0);
  };
  const [a, b, c, d] = four.map(lift);
  if (a == null || b == null || c == null || d == null) return 0;
  const apart = a + (b - a) * t - (c + (d - c) * u);
  return Math.abs(apart) < 1e-6 ? 0 : Math.sign(apart);
}

/** Two bonds that cross as drawn, by their places among the structure's bonds (`p` the lower), and how far along each. */
export type Crossing = { p: number; q: number; t: number; u: number };

/** Each two of `bonds` that cross where their atoms are drawn (`at`), of those sharing no atom. */
export function crossingsDrawn(bonds: readonly { a: number; b: number }[], at: readonly Pt[]): Crossing[] {
  const out: Crossing[] = [];
  bonds.forEach((p, i) => {
    for (let j = i + 1; j < bonds.length; j++) {
      const q = bonds[j];
      if (p.a === q.a || p.a === q.b || p.b === q.a || p.b === q.b) continue;
      const x = crossing(at[p.a], at[p.b], at[q.a], at[q.b]);
      if (x) out.push({ p: i, q: j, ...x });
    }
  });
  return out;
}

/**
 * Of `crossings` (`crossingsDrawn`), each of which the structure's configuration says which bond passes behind. `at` is where each atom is drawn,
 * `wedges` those drawn; `same` orders atoms the structure leaves alike (./embed `Order`), so that the answer is the same in any order of the atoms.
 */
export function crossedBehind(mol: SolidMolecule, at: readonly Pt[], wedges: readonly DrawnWedge[], same: Order, crossings: readonly Crossing[]): Crossed[] {
  if (!crossings.length) return [];
  // (every ring as small as those of the smallest set, so that which rings are beside a crossing does not go by the order of the atoms)
  const rings = ringsAlike(mol.rings.filter((r) => r.length <= CAGE_MOST_RING), mol.neighbours);
  return crossings.flatMap(({ p, q, t, u }): Crossed[] => {
    const four = [mol.bonds[p].a, mol.bonds[p].b, mol.bonds[q].a, mol.bonds[q].b] as const;
    const solid = bySolid(mol, rings, at, four, t, u, same);
    const drawn = byWedges(wedges, four, t, u);
    const says = solid && drawn && solid !== drawn ? 0 : solid || drawn;
    return says ? [says < 0 ? { back: p, front: q } : { back: q, front: p }] : [];
  });
}
