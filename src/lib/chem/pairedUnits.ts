/**
 * What two molecules in 3D hold the other way round where their atoms are paired (./pairing): each place that can carry a configuration
 * read in the one and in the other, by the atoms that are partners.
 *
 * - **A centre**: which way round its groups go (`wayRound`). A metal of four donors is one, where they stand as a tetrahedron's corners do.
 * - **A double bond**: cis or trans, as Meno reads it from places (./perception/stereo/from3d `cisAt`), of the bonds that can hold one
 *   (./perception/stereo/candidates: not an amidine's C=N, nor one in a small ring); a butatriene's likewise (`runsFrom3d`).
 * - **An axis**: an allene's (`runsFrom3d`), whose ends must have their hydrogens for it to be read.
 * - **A metal's donors**: which are across from each other, of four or six (./arrangement `pairingIn3d`) - cis and trans, fac and mer -; and
 *   where these are the same, of six, which way round they go: a tris-chelate's hand.
 *
 * Nothing else is read, here or by Meno's identity: not the hand of a hindered biaryl, of a helicene or of a trans-cyclooctene, nor five
 * donors. So nothing found here is not that there is nothing. A place read in one alone is no difference. Pure.
 */
import { arrangedCentre, pairingIn3d } from "./arrangement";
import { hydrogenCounts } from "./perception/hydrogens";
import { candidates } from "./perception/stereo/candidates";
import { cisAt, runsFrom3d, type Place } from "./perception/stereo/from3d";
import { signedVolume } from "./perception/stereo/geometry";
import { runsOf } from "./perception/stereo/runs";

/** The least a centre's three bonds, each taken as long as 1, must span for it to be read as going one way round: a tetrahedral centre's span 0.77, a flat one's nought, and three at 116 degrees to each other this. */
const ONE_WAY_ROUND = 0.5;

/** A run of cumulated double bonds read from its places: its atoms by their places in the molecule's list; its two ends, and the groups on each, by their numbers here (-1 for one not here); an axis or a cis or trans; and its sense as the first group of each end has it. */
type Run = { atoms: number[]; ends: [number, number]; groups: [number[], number[]]; axis: boolean; sense: 1 | -1 };

/** The configurations a molecule's places give, by its atoms' numbers here. */
export type InSpace = {
  /** The atom each holds a double bond with that has a cis and a trans; -1 for none. */
  double: number[];
  runs: Run[];
  /** Of each metal whose donors' arrangement is read, the donor across from each (-1 for one not here); null for every other atom. */
  across: (Map<number, number> | null)[];
};

/** Atoms with their places, what each is bonded to, and what is read of them. */
type Placed = { of: readonly number[]; at: readonly Place[]; near: readonly ReadonlyMap<number, number>[]; holds: readonly boolean[]; space: InSpace };

/** A structure as its configurations are read: its atoms, hydrogens and what is bonded to them too, `of` their places in the molecule's list; its bonds, aromatic ones as such, and of these the ones between ends that share them (`shared`), which are no double bonds of their own. */
type Read = {
  atoms: readonly { el: string; charge?: number; x: number; y: number; z: number }[];
  of: readonly number[];
  bonds: readonly { a: number; b: number; order: number }[];
  shared: ReadonlySet<number>;
};

/** What a structure's places give, by the numbers `place` gives its atoms. */
export function inSpace({ atoms, of, bonds, shared }: Read, place: ReadonlyMap<number, number>): InSpace {
  const here = (i: number) => place.get(i) ?? -1;
  const double = [...place].map(() => -1);
  const across: InSpace["across"] = double.map(() => null);
  const around = atoms.map((): number[] => []);
  for (const { a, b } of bonds) {
    around[a].push(b);
    around[b].push(a);
  }
  const at = (i: number): Place => [atoms[i].x, atoms[i].y, atoms[i].z];
  atoms.forEach(({ el }, m) => {
    if (here(m) < 0 || !arrangedCentre(el, around[m].length)) return;
    const partner = pairingIn3d(at(m), around[m].map(at));
    if (partner) across[here(m)] = new Map(around[m].flatMap((d, i) => (here(d) >= 0 ? [[here(d), here(around[m][partner[i]])] as const] : [])));
  });
  if (!bonds.some((b) => b.order === 2)) return { double, runs: [], across };
  // (what can hold a cis or a trans, or a hand, as identity asks it: a hydrogen atom one of its atom's count)
  const plain = (i: number) => ["H", "D", "T"].includes(atoms[i].el) && around[i].length === 1;
  const left = hydrogenCounts(atoms, bonds);
  const kept = atoms.flatMap((_, i) => (plain(i) ? [] : [i]));
  const folded = new Map(kept.map((i, k) => [i, k]));
  const between = bonds.flatMap((b, k) => (folded.has(b.a) && folded.has(b.b) ? [{ ...b, shared: shared.has(k) }] : []));
  const can = candidates({
    atoms: kept.map((i) => ({ el: atoms[i].el, charge: atoms[i].charge ?? 0, hs: left[i] + around[i].filter(plain).length })),
    bonds: between.map((b) => ({ a: folded.get(b.a)!, b: folded.get(b.b)!, order: b.order })),
  });
  for (const c of can) {
    if (c.kind !== "bond" || between[c.at].shared) continue;
    const [a, b] = [here(between[c.at].a), here(between[c.at].b)];
    if (a >= 0 && b >= 0) [double[a], double[b]] = [b, a];
  }
  const runs: Run[] = [];
  if (can.some((c) => c.kind === "axis" || c.kind === "cumulated")) {
    const held = new Set(can.flatMap((c) => (c.kind === "axis" || c.kind === "cumulated" ? [c.ends.map((k) => kept[k]).sort((x, y) => x - y).join()] : [])));
    const all = runsOf({ atoms, bonds }, "linear").all.map((r) => [...r.atoms]);
    const read = runsFrom3d(around, bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })), atoms.map((_, i) => at(i)), atoms);
    const add = (ends: readonly number[], refs: readonly number[], axis: boolean, sense: 1 | -1) => {
      const run = all.find((r) => ends.includes(r[0]) && ends.includes(r[r.length - 1]));
      if (!run || !held.has([...ends].sort((x, y) => x - y).join()) || ends.some((i) => here(i) < 0)) return;
      const groups = ends.map((i, k) => [refs[k], ...around[i].filter((j) => j !== refs[k] && !run.includes(j))].map(here));
      runs.push({ atoms: run.map((i) => of[i]), ends: [here(ends[0]), here(ends[1])], groups: [groups[0], groups[1]], axis, sense });
    };
    for (const x of read.axes) add(x.atoms, x.refs, true, x.sense);
    for (const x of read.cumulated) add(x.atoms, x.refs, false, x.cis ? 1 : -1);
  }
  return { double, runs, across };
}

/** What is read of some of a molecule's atoms, by the numbers `place` gives them. */
export function spaceWithin({ double, runs, across }: InSpace, place: ReadonlyMap<number, number>): InSpace {
  const here = (k: number) => place.get(k) ?? -1;
  const keep = [...place.keys()];
  return {
    double: keep.map((k) => here(double[k])),
    runs: runs.flatMap((r) => (r.ends.every((k) => here(k) >= 0) ? [{ ...r, ends: [here(r.ends[0]), here(r.ends[1])], groups: [r.groups[0].map(here), r.groups[1].map(here)] } satisfies Run] : [])),
    across: keep.map((k) => across[k] && new Map([...across[k]].flatMap(([d, e]) => (here(d) >= 0 ? [[here(d), here(e)] as const] : [])))),
  };
}

/** Which way round an atom's neighbours go, seen from it - three of them, or four, taken three at a time -: 0 where it is too flat to say. */
export function wayRound({ at }: Pick<Placed, "at">, centre: number, around: readonly number[]): 1 | -1 | 0 {
  const c = at[centre];
  const units = around.map((k): Place => {
    const v = [at[k][0] - c[0], at[k][1] - c[1], at[k][2] - c[2]] as const;
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  });
  const [a, b, d, e] = units;
  const v = e ? (signedVolume(a, b, d) - signedVolume(a, b, e) + signedVolume(a, d, e) - signedVolume(b, d, e)) / 4 : signedVolume(a, b, d);
  return Math.abs(v) < ONE_WAY_ROUND ? 0 : v > 0 ? 1 : -1;
}

/** A place that is compared: what of, the atoms whose partners say how - its own first -, and how much a difference there counts: a metal's other arrangement for more than any one hand. */
type Kind = "centre" | "double" | "run" | "metal";
export type Unit = { kind: Kind; at: number; atoms: number[] };

/** Every place of a molecule that can be compared with another's, by its atoms that have a partner (`has`). */
export function unitsOf(p: Placed, has: (k: number) => boolean = () => true): Unit[] {
  const out: Unit[] = [];
  p.of.forEach((_, k) => {
    if (!has(k)) return;
    const around = [...p.near[k].keys()].filter(has);
    if (p.holds[k] && around.length >= 3) out.push({ kind: "centre", at: k, atoms: [k, ...around] });
    if (p.space.across[k] && around.length >= 2) out.push({ kind: "metal", at: k, atoms: [k, ...around] });
    const other = p.space.double[k];
    if (other > k && has(other)) {
      const groups = [[k, other], [other, k]].map(([one, two]) => [...p.near[one].keys()].filter((j) => j !== two && has(j)));
      if (groups.every((some) => some.length)) out.push({ kind: "double", at: k, atoms: [k, other, ...groups[0], ...groups[1]] });
    }
  });
  p.space.runs.forEach((r, at) => {
    const groups = r.groups.map((some) => some.find((j) => j >= 0 && has(j)));
    if (r.ends.every(has) && groups.every((j) => j !== undefined)) out.push({ kind: "run", at, atoms: [...r.ends, groups[0]!, groups[1]!] });
  });
  return out;
}

/** A run's sense as two of its ends' groups have it. */
const sensed = (r: Run, x: number, y: number) => r.sense * (r.groups[0].indexOf(x) === 0 ? 1 : -1) * (r.groups[1].indexOf(y) === 0 ? 1 : -1);

/** How much a place of `p` differs where its atoms' partners in `t` stand: 0 where the two are the same there, or one of them cannot be read; 1 for the other hand, or side; 2 for another arrangement of a metal's donors. */
export function differs(p: Placed, t: Placed, { kind, at, atoms }: Unit, map: ArrayLike<number>): 0 | 1 | 2 {
  const [c, ...rest] = atoms;
  const onto = (ks: readonly number[]) => ks.map((k) => map[k]);
  if (kind === "centre") return t.holds[map[c]] && wayRound(p, c, rest) * wayRound(t, map[c], onto(rest)) < 0 ? 1 : 0;
  if (kind === "double") {
    if (t.space.double[map[c]] !== map[rest[0]]) return 0;
    // (by every group of one end with every one of the other: a bond so twisted that they do not agree is not read, whatever order the groups are listed in)
    const cis = (g: Placed, a: number, b: number, x: number, y: number) => cisAt(g.at[a], g.at[b], g.at[x], g.at[y]);
    const [d, ...groups] = rest;
    const said = groups.filter((x) => p.near[c].has(x)).flatMap((x) => groups.filter((y) => p.near[d].has(y)).map((y) => [cis(p, c, d, x, y), cis(t, map[c], map[d], map[x], map[y])]));
    const read = said.filter(([one, two]) => one !== null && two !== null);
    return read.length > 0 && read.every(([one, two]) => one !== two) ? 1 : 0;
  }
  if (kind === "run") {
    const [a, b, x, y] = onto(atoms);
    const [its, r] = [p.space.runs[at], partnerRun(t, a, b)];
    if (!r || r.axis !== its.axis) return 0;
    const [i, j] = r.ends[0] === a ? [x, y] : [y, x];
    return sensed(its, atoms[2], atoms[3]) * sensed(r, i, j) < 0 ? 1 : 0;
  }
  const [mine, theirs] = [p.space.across[c]!, t.space.across[map[c]]];
  if (!theirs || !rest.every((d) => theirs.has(map[d]))) return 0;
  if (rest.some((d) => rest.some((e) => e > d && (mine.get(d) === e) !== (theirs.get(map[d]) === map[e])))) return 2;
  // (of six, one of each three pairs: the same way round in both, or not)
  const one = rest.filter((d) => !(mine.get(d)! >= 0 && rest.indexOf(mine.get(d)!) >= 0 && rest.indexOf(mine.get(d)!) < rest.indexOf(d)));
  return one.length === 3 && wayRound(p, c, one) * wayRound(t, map[c], onto(one)) < 0 ? 1 : 0;
}

const partnerRun = (t: Placed, a: number, b: number) => t.space.runs.find((r) => r.ends.includes(a) && r.ends.includes(b));

/** What two molecules hold the other way round, or otherwise: centres, a metal's hand among them; double bonds, each its atoms along it - two, or a butatriene's four -; allenes' axes, each its atoms along it; and the metals whose donors stand in another arrangement. Atoms by their places in the molecule's list. */
export type Differing = { opposite: number[]; doubles: number[][]; axes: number[][]; metals: number[] };

/** How much a pairing leaves the two molecules different at the places compared (`differs`). */
export const difference = (p: Placed, t: Placed, map: ArrayLike<number>) => unitsOf(p, (k) => map[k] >= 0).reduce((sum, u) => sum + differs(p, t, u, map), 0);

/** Where a pairing leaves the two molecules different: said of `p`, and of `t`, by the atoms of each. */
export function differing(p: Placed, t: Placed, map: ArrayLike<number>): [Differing, Differing] {
  const each = [p, t].map((g, side) => {
    const out: Differing = { opposite: [], doubles: [], axes: [], metals: [] };
    for (const u of unitsOf(p, (k) => map[k] >= 0)) {
      const by = differs(p, t, u, map);
      if (!by) continue;
      const atoms = side ? u.atoms.map((k) => map[k]) : u.atoms;
      if (u.kind === "double") out.doubles.push([g.of[atoms[0]], g.of[atoms[1]]].sort((x, y) => x - y));
      else if (u.kind === "run") {
        const run = side ? partnerRun(t, atoms[0], atoms[1])! : p.space.runs[u.at];
        (run.axis ? out.axes : out.doubles).push(run.atoms[0] <= run.atoms[run.atoms.length - 1] ? run.atoms : [...run.atoms].reverse());
      } else (by === 2 ? out.metals : out.opposite).push(g.of[atoms[0]]);
    }
    out.opposite.sort((x, y) => x - y);
    out.metals.sort((x, y) => x - y);
    for (const some of [out.doubles, out.axes]) some.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return out;
  });
  return [each[0], each[1]];
}
