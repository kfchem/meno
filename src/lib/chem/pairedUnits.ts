/**
 * What two molecules in 3D hold the other way round where their atoms are paired (./pairing): each place that can carry a configuration
 * read in the one and in the other, by the atoms that are partners.
 *
 * - **A centre**: which way round its groups go (`wayRound`).
 * - **A double bond**: cis or trans, as Meno reads it from places (./perception/stereo/from3d `cisAt`), of the bonds that can hold one
 *   (./perception/stereo/candidates: not an amidine's C=N, nor one in a small ring); a butatriene's likewise (`runsFrom3d`).
 * - **An axis**: an allene's (`runsFrom3d`), whose ends must have their hydrogens for it to be read.
 * - **A metal's donors** - any metal's, of the main groups too - and those of a P, S, Si or the like with five or six of them (`arranged`): how
 *   they stand (./donorShape) - cis and trans, fac and mer, which two of five are the axial ones, square or tetrahedral -; and where that is
 *   the same, which way round they go: a tris-chelate's hand. Where they are too far from any ideal shape to say, that is said.
 *
 * The hand of a crowded biaryl, of a helicene or of a trans-cyclooctene is not read, here or by Meno's identity: where the two are turned
 * opposite ways at such a place, or one of them too flat to say, that is said, and no more (./unreadHands, which names what is not even looked
 * for). So nothing found here is not that there is nothing. A place read in one alone is no difference. Pure.
 */
import { standAlike, standingOf, type Standing } from "./donorShape";
import { notMetal } from "./perception/elements";
import { hydrogenCounts } from "./perception/hydrogens";
import { candidates } from "./perception/stereo/candidates";
import { cisAt, runsFrom3d, type Place } from "./perception/stereo/from3d";
import { signedVolume } from "./perception/stereo/geometry";
import { runsOf } from "./perception/stereo/runs";
import { unreadHands, type Hand } from "./unreadHands";

/** The least a centre's three bonds, each taken as long as 1, must span for it to be read as going one way round: a tetrahedral centre's span 0.77, a flat one's nought, and three at 116 degrees to each other this. */
const ONE_WAY_ROUND = 0.5;

/** A run of cumulated double bonds read from its places: its atoms by their places in the molecule's list; its two ends, and the groups on each, by their numbers here (-1 for one not here); an axis or a cis or trans; and its sense as the first group of each end has it. */
type Run = { atoms: number[]; ends: [number, number]; groups: [number[], number[]]; axis: boolean; sense: 1 | -1 };

/** The configurations a molecule's places give, by its atoms' numbers here. */
export type InSpace = {
  /** The atom each holds a double bond with that has a cis and a trans; -1 for none. */
  double: number[];
  runs: Run[];
  /** Of each atom whose donors' arrangement is read, how they stand; null for every other atom. */
  standing: (Standing | null)[];
  /** The places with a hand that is not read, their atoms' numbers here (-1 for one not here). */
  hands: (Hand & { of: number[] })[];
};

/** Atoms with their places, what each is bonded to, and what is read of them. */
type Placed = { of: readonly number[]; at: readonly Place[]; near: readonly ReadonlyMap<number, number>[]; holds: readonly boolean[]; space: InSpace };

/** Atoms no metal that bond to four, five or six in other shapes than a tetrahedron. */
const HYPERVALENT: ReadonlySet<string> = new Set(["Si", "Ge", "P", "As", "Sb", "S", "Se", "Te", "Cl", "Br", "I", "Xe"]);
/** Whether an atom's bonds, so many, are read as donors that stand in one of the shapes of ./donorShape: a metal's, and those of an atom that has more than a tetrahedron's four. */
const arranged = (el: string, bonds: number) => (notMetal.has(el) ? HYPERVALENT.has(el) && bonds > 4 : bonds > 1);

/** A structure as its configurations are read: its atoms, hydrogens and what is bonded to them too, `of` their places in the molecule's list; its bonds, aromatic ones as such, and of these the ones between ends that share them (`shared`), which are no double bonds of their own. */
type Read = {
  atoms: readonly { el: string; charge?: number; x: number; y: number; z: number }[];
  of: readonly number[];
  bonds: readonly { a: number; b: number; order: number }[];
  shared: ReadonlySet<number>;
};

/** How an atom's donors stand, by the numbers `here` gives them: none for one that takes no part. */
const placed = (s: Standing, here: (d: number) => number): Standing => ({ ...s, site: new Map([...s.site].flatMap(([d, k]) => (here(d) >= 0 ? [[here(d), k] as const] : []))) });

/** What a structure's places give, by the numbers `place` gives its atoms. */
export function inSpace({ atoms, of, bonds, shared }: Read, place: ReadonlyMap<number, number>): InSpace {
  const here = (i: number) => place.get(i) ?? -1;
  const double = [...place].map(() => -1);
  const standing: InSpace["standing"] = double.map(() => null);
  const around = atoms.map((): number[] => []);
  for (const { a, b } of bonds) {
    around[a].push(b);
    around[b].push(a);
  }
  const at = (i: number): Place => [atoms[i].x, atoms[i].y, atoms[i].z];
  atoms.forEach(({ el }, m) => {
    if (here(m) < 0 || !arranged(el, around[m].length)) return;
    const its = standingOf(at(m), around[m].map((id) => ({ at: at(id), id })), (a, b) => around[a].includes(b));
    if (its) standing[here(m)] = placed(its, here);
  });
  // (told of by its atoms' places in the molecule's list)
  const unread = (between: ArrayLike<number>) =>
    unreadHands(around, atoms.map(({ el }) => el), atoms.map((_, i) => at(i)), between).flatMap((h) => {
      const hand = within({ ...h, of: h.atoms.map((i) => of[i]) }, here);
      return hand ? [hand] : [];
    });
  if (!bonds.some((b) => b.order === 2)) return { double, runs: [], standing, hands: unread(atoms.map(() => -1)) };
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
  const joined = atoms.map(() => -1);
  for (const c of can) {
    if (c.kind !== "bond" || between[c.at].shared) continue;
    const { a: i, b: j } = between[c.at];
    [joined[i], joined[j]] = [j, i];
    const [a, b] = [here(i), here(j)];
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
  return { double, runs, standing, hands: unread(joined) };
}

/** A place with a hand by other numbers: none where an atom of it has none. */
function within(h: InSpace["hands"][number], here: (k: number) => number): InSpace["hands"][number] | null {
  const atoms = h.atoms.map(here);
  return atoms.every((k) => k >= 0) ? { ...h, atoms, ...(h.groups ? { groups: [h.groups[0].map(here), h.groups[1].map(here)] } : {}) } : null;
}

/** What is read of some of a molecule's atoms, by the numbers `place` gives them. */
export function spaceWithin({ double, runs, standing, hands }: InSpace, place: ReadonlyMap<number, number>): InSpace {
  const here = (k: number) => place.get(k) ?? -1;
  const keep = [...place.keys()];
  return {
    double: keep.map((k) => here(double[k])),
    runs: runs.flatMap((r) => (r.ends.every((k) => here(k) >= 0) ? [{ ...r, ends: [here(r.ends[0]), here(r.ends[1])], groups: [r.groups[0].map(here), r.groups[1].map(here)] } satisfies Run] : [])),
    standing: keep.map((k) => standing[k] && placed(standing[k], here)),
    hands: hands.flatMap((h) => within(h, here) ?? []),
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

/** A place that is compared: what of, and the atoms whose partners say how - its own first. */
type Kind = "centre" | "double" | "run" | "metal" | "hand";
export type Unit = { kind: Kind; at: number; atoms: number[] };

/** Every place of a molecule that can be compared with another's, by its atoms that have a partner (`has`). */
export function unitsOf(p: Placed, has: (k: number) => boolean = () => true): Unit[] {
  const out: Unit[] = [];
  p.of.forEach((_, k) => {
    if (!has(k)) return;
    const around = [...p.near[k].keys()].filter(has);
    if (p.holds[k] && around.length >= 3) out.push({ kind: "centre", at: k, atoms: [k, ...around] });
    if (p.space.standing[k] && around.length >= 2) out.push({ kind: "metal", at: k, atoms: [k, ...around] });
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
  p.space.hands.forEach((h, at) => {
    const groups = h.groups?.map((some) => some.find((j) => j >= 0 && has(j))) ?? [];
    if (h.atoms.every(has) && groups.every((j) => j !== undefined)) out.push({ kind: "hand", at, atoms: [...h.atoms, ...(groups as number[])] });
  });
  return out;
}

/** A run's sense, or a biaryl's, as two of its ends' groups have it. */
const sensed = (r: { sense: 1 | -1 | 0; groups: readonly [number[], number[]] }, x: number, y: number) => r.sense * (r.groups[0].indexOf(x) === 0 ? 1 : -1) * (r.groups[1].indexOf(y) === 0 ? 1 : -1);

/** What a place of `p` is to where its atoms' partners in `t` stand: the same, or not there to be read in one of them; the other hand, or side; another arrangement of a metal's donors; or not to be told. */
type Beside = "alike" | "other hand" | "otherwise" | "not told";
/** How much each counts for, of two ways of pairing: another arrangement for more than any one hand; and a way by which a place can be told before one by which it cannot. */
const COUNTS: Record<Beside, 0 | 1 | 2> = { alike: 0, "other hand": 1, "not told": 1, otherwise: 2 };

function beside(p: Placed, t: Placed, { kind, at, atoms }: Unit, map: ArrayLike<number>): Beside {
  const other = (is: boolean): Beside => (is ? "other hand" : "alike");
  const [c, ...rest] = atoms;
  const onto = (ks: readonly number[]) => ks.map((k) => map[k]);
  if (kind === "centre") return other(t.holds[map[c]] && wayRound(p, c, rest) * wayRound(t, map[c], onto(rest)) < 0);
  if (kind === "double") {
    if (t.space.double[map[c]] !== map[rest[0]]) return "alike";
    // (by every group of one end with every one of the other: a bond so twisted that they do not agree is not read, whatever order the groups are listed in)
    const cis = (g: Placed, a: number, b: number, x: number, y: number) => cisAt(g.at[a], g.at[b], g.at[x], g.at[y]);
    const [d, ...groups] = rest;
    const said = groups.filter((x) => p.near[c].has(x)).flatMap((x) => groups.filter((y) => p.near[d].has(y)).map((y) => [cis(p, c, d, x, y), cis(t, map[c], map[d], map[x], map[y])]));
    const read = said.filter(([one, two]) => one !== null && two !== null);
    return other(read.length > 0 && read.every(([one, two]) => one !== two));
  }
  if (kind === "run") {
    const [a, b, x, y] = onto(atoms);
    const [its, r] = [p.space.runs[at], partnerRun(t, a, b)];
    if (!r || r.axis !== its.axis) return "alike";
    const [i, j] = r.ends[0] === a ? [x, y] : [y, x];
    return other(sensed(its, atoms[2], atoms[3]) * sensed(r, i, j) < 0);
  }
  if (kind === "hand") {
    const its = p.space.hands[at];
    const theirs = partnerHand(t, its, map);
    if (!theirs) return "alike";
    if (!its.groups || !theirs.groups) return its.sense === theirs.sense ? "alike" : "not told";
    const [x, y] = atoms.slice(-2);
    const [i, j] = theirs.atoms[0] === map[its.atoms[0]] ? [map[x], map[y]] : [map[y], map[x]];
    return sensed({ ...its, groups: its.groups }, x, y) === sensed({ ...theirs, groups: theirs.groups }, i, j) ? "alike" : "not told";
  }
  const theirs = t.space.standing[map[c]];
  return theirs ? standAlike(p.space.standing[c]!, theirs, rest.map((d) => [d, map[d]])) : "alike";
}

/** How much a place of `p` differs where its atoms' partners in `t` stand: 0 where the two are the same there, or one of them is not there to be read. */
export const differs = (p: Placed, t: Placed, unit: Unit, map: ArrayLike<number>) => COUNTS[beside(p, t, unit, map)];

/** The place of `t` whose atoms are a hand's partners: all of the shorter's, of two helicenes. */
const partnerHand = (t: Placed, h: Hand, map: ArrayLike<number>) =>
  t.space.hands.find((r) => {
    const those = new Set(r.atoms);
    return r.kind === h.kind && h.atoms.filter((k) => those.has(map[k])).length === Math.min(h.atoms.length, r.atoms.length);
  });

const partnerRun = (t: Placed, a: number, b: number) => t.space.runs.find((r) => r.ends.includes(a) && r.ends.includes(b));

/** What two molecules hold the other way round, or otherwise: centres, a metal's hand among them; double bonds, each its atoms along it - two, or a butatriene's four -; allenes' axes, each its atoms along it; the metals whose donors stand in another arrangement; those of which that could not be told (`metalsUntold`); and the crowded biaryls, helicenes and trans double bonds in rings of eight or nine turned opposite ways, or one of them too flat to say, whose hands were not compared (`handsUntold`), each the atoms along it. Atoms by their places in the molecule's list. */
export type Differing = { opposite: number[]; doubles: number[][]; axes: number[][]; metals: number[]; metalsUntold: number[]; handsUntold: number[][] };

/** How much a pairing leaves the two molecules different at the places compared (`differs`). */
export const difference = (p: Placed, t: Placed, map: ArrayLike<number>) => unitsOf(p, (k) => map[k] >= 0).reduce((sum, u) => sum + differs(p, t, u, map), 0);

/** Where a pairing leaves the two molecules different: said of `p`, and of `t`, by the atoms of each. */
export function differing(p: Placed, t: Placed, map: ArrayLike<number>): [Differing, Differing] {
  const each = [p, t].map((g, side) => {
    const out: Differing = { opposite: [], doubles: [], axes: [], metals: [], metalsUntold: [], handsUntold: [] };
    for (const u of unitsOf(p, (k) => map[k] >= 0)) {
      const by = beside(p, t, u, map);
      if (by === "alike") continue;
      const atoms = side ? u.atoms.map((k) => map[k]) : u.atoms;
      if (u.kind === "double") out.doubles.push([g.of[atoms[0]], g.of[atoms[1]]].sort((x, y) => x - y));
      else if (u.kind === "run") {
        const run = side ? partnerRun(t, atoms[0], atoms[1])! : p.space.runs[u.at];
        (run.axis ? out.axes : out.doubles).push(run.atoms[0] <= run.atoms[run.atoms.length - 1] ? run.atoms : [...run.atoms].reverse());
      } else if (u.kind === "hand") {
        const its = p.space.hands[u.at];
        const along = (side ? partnerHand(t, its, map)! : its).of;
        out.handsUntold.push(along[0] <= along[along.length - 1] ? along : [...along].reverse());
      } else (by === "otherwise" ? out.metals : by === "not told" ? out.metalsUntold : out.opposite).push(g.of[atoms[0]]);
    }
    for (const some of [out.opposite, out.metals, out.metalsUntold]) some.sort((x, y) => x - y);
    for (const some of [out.doubles, out.axes, out.handsUntold]) some.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return out;
  });
  return [each[0], each[1]];
}
