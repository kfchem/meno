/**
 * Which atom of one geometry is which of another, where both are one
 * compound and their atoms are listed in different orders - two records of
 * one molecule written by two programs (docs/WORKFLOWS.md, *As conformers*;
 * docs/ATOM-MAPPING.md, *One compound, its atoms in another order*). Atoms
 * are matched by how they are bonded, and then by where they stand, so that
 * the one geometry in the other's order is a conformer of it: got from it by
 * turning about bonds, no atom changing places with another.
 *
 * - **Bonded alike**: each atom onto one of its own element and mass number,
 *   and each bond onto a bond, no atom of either left over. The bonds'
 *   orders and the charges agree as they are written, or so that the two are
 *   one by resonance (./writtenForms): a double bond and a charge moved along
 *   one system of bonds - a carboxylate's oxygens, a nitro group's, an
 *   amidinium's nitrogens, the ends of an allyl anion -, a sulfoxide's S=O
 *   and S(+)-O(-), an aromatic ring's two Kekule structures. A ring whose
 *   double bonds stay where they are - a cyclooctatetraene's - has each on a
 *   double bond.
 * - **Standing alike** (`Held`): what turning about bonds never changes is
 *   the same in both, atom for atom - which way round the neighbours of an
 *   atom of four or more stand, and of a pyramid of three that keeps its
 *   shape (a sulfoxide's S, a phosphine's P; never an amine's N, which turns
 *   over); which two are across a centre from each other, where any are (a
 *   square's, a trigonal bipyramid's, an octahedron's, a T-shaped
 *   halogen's); which side of a double bond each group is on; which way an
 *   allene's ends, or an axis said to be a stereogenic one, are turned. So a
 *   CH2's two hydrogens, a CF3's fluorines, two like branches and the two
 *   faces of a ring are never changed for each other, though their bonds
 *   alone cannot tell them apart.
 * - **Listed as the first already**: an entry whose atoms and bonds are the
 *   first's, place for place, and which stands and is written as it by the
 *   two rules above, stays exactly as it is listed: no atom is moved, also
 *   where a methyl's hydrogens would lie nearer in each other's place. Only
 *   the hydrogens of one N - whose hand identity does not count, for it turns
 *   over - are paired by place there too, as a CH2's or a methyl's of the
 *   other hand are (`hydrogensPaired`): an NH3(+)'s, an NH2(+)'s or an NH2's
 *   listed in each other's place. One with an atom-map number stays.
 *   Another - a CH2's two hydrogens listed the other way round, a meso
 *   compound's two halves - is matched as any that is listed otherwise. Where
 *   it stands otherwise and no order has it as the first, it stays as listed,
 *   and that is said (`unlike`); where its double bonds are at others' places
 *   and no order has them at the first's, it is refused: but by resonance, a
 *   double bond is never laid on a single one.
 * - **Which of several**: orders alike by all this differ by turns about
 *   bonds, or by like parts taken for each other - a methyl's hydrogens, a
 *   phenyl's two sides, two ends alike, three waters - and are all right:
 *   the one that lies nearest the first is taken of all there are, by the
 *   RMSD of every atom (./equalAtoms), so that one geometry listed in two
 *   orders comes out as one; and of those as near as each other one that
 *   leaves atoms at their places. An atom keeps its atom-map number before
 *   that. Where there were too many
 *   ways to be sure that none is nearer, that is said (`cut`).
 * - **Meno's own identity has the last word**: what it counts as no
 *   configuration - the side of a C=N whose double bond moves or whose N has
 *   a hydrogen (perception/stereo/movingCN), the hand of an N with a
 *   hydrogen among its four, or of a metal that is no known centre and has
 *   three neighbours, or four of which none are across from each other - is
 *   held where an order has it, and given up where none does. And a centre
 *   whose neighbours change places by themselves - of five, of seven and
 *   more, a T or a seesaw of a main-group atom - puts no entry listed in the
 *   first's order already in another.
 * - **None, and why**: atoms not bonded alike, or no order that stands
 *   alike, or too many to try (`MOST_TRIED`), gives no order. Nothing is
 *   guessed.
 *
 * The search places one atom at a time, outwards along the bonds, and where
 * one cannot be placed goes back to the last atom that stands in its way
 * (conflict-directed backjumping), so that what is alike elsewhere - ten
 * phenyls, twenty methyls - is not tried again and again. The ways a
 * compound's equal atoms can be exchanged are found by the same search, of
 * the first onto itself, once for all its others (`exchangesOf`) - by what
 * is read alike in both; what is told in one of the two alone is asked of
 * each order they make (`exchangedIn`).
 */
import { aboutCentre, atOnce, eigen, exchangesFrom, laid, MOST_WAYS, MOST_WEIGHED, nearestOf, type Due, type Exchanges, type Ways } from "./equalAtoms";
import { COORDINATION_BOND, type Molecule } from "./molecule";
import { huckelForm } from "./perception/aromatic";
import { endsShared, unchargedEnds } from "./perception/chalcogenEnds";
import { metal } from "./perception/elements";
import { trigonalEnd } from "./perception/stereo/lonePairs";
import { movingCN } from "./perception/stereo/movingCN";
import { runsOf } from "./perception/stereo/runs";
import { oneAtom, unsaidMoves, writtenApart, writtenOf, type Written } from "./writtenForms";

/** A geometry whose atoms are ordered: its atoms, each with its place, and its bonds. */
export type Placed = Pick<Molecule, "atoms" | "bonds">;

/** What a caller knows besides of the first geometry's configuration: its centres and its stereogenic axes, by their atoms. */
export type Known = { centres?: readonly number[]; axes?: readonly (readonly number[])[] };

/** The other geometry's atoms in the first's order - `order[i]` its atom that is atom `i` there; `cut`, where not every way to match equal atoms was tried, and another could lie nearer; `kept`, where it could lie nearer by `KEPT_SAID` with three ligands round a metal, or four twisted, the other way round; `unlike`, left as it is listed, in the first's order, though no order of its atoms has it standing as the first at every centre and double bond - or why there is none. */
export type Ordered = { order: number[]; cut?: true; kept?: true; unlike?: true } | { why: string };

/** How a reading of places is taken: a centre's three neighbours one way round or the other, two neighbours across a centre, two groups on one side of a double bond, one way of a turn about an axis. */
type Kind = "round" | "across" | "side" | "turn";
/** A reading at places: the atoms it is read from; from what size it is told, where not `TOLD`. */
type Reading = { kind: Kind; atoms: readonly number[]; told?: number };
/**
 * A reading of the first geometry that the other must share: what it is, and at which of the `Site`s. `moves`: at a centre
 * whose neighbours change places by themselves. `loose`: of what identity counts as no configuration.
 */
type Held = Reading & { is: boolean; site: number; moves?: boolean; loose?: boolean };
/** Where the first geometry is read: about a centre, or along a double bond, a run of them or an axis - its centre or its two ends (`at`), and the atoms on them (`round`); and all that is read there, told (`is`) or not (null). */
type Site = { at: readonly number[]; round: readonly number[]; readings: (Reading & { is: boolean | null })[] };

/** Under this, a reading is not told: three directions this near one plane (their volume, each of length 1), a torsion this near flat (its sine) or square (its cosine). */
const TOLD = 0.3;
/** The same of an axis known to be stereogenic: only one all but flat, 6 degrees and less, is not told. */
const TOLD_KNOWN = 0.1;
/** Two neighbours are across a centre from each other from this angle up, 150 degrees; and not across up to 135: between, it is not told. */
const ACROSS = Math.cos((150 * Math.PI) / 180);
const NOT_ACROSS = Math.cos((135 * Math.PI) / 180);
/** The elements of whose atoms of three bonds the pyramid keeps its shape at room temperature. (Bismuth is among the metals here: its three as a metal's.) */
const KEEPS_PYRAMID: ReadonlySet<string> = new Set(["P", "As", "Sb", "S", "Se", "Te"]);
/** By how much less the squared distances between two orders' atoms add up before one is nearer than the other, in square angstroms: past the last digits of the places. */
const NEARER = 1e-6;
/** How much nearer, as an RMSD in angstrom, an entry has to lie with a metal's ligands the other way round for it to be said that it was kept as it stands (`Ordered.kept`). */
const KEPT_SAID = 0.1;
/** How many places are tried before the search is given up. */
export const MOST_TRIED = 400_000;
/** The same of the search for the ways a compound's equal atoms can be exchanged, all of it together. */
const MOST_TRIED_EXCHANGES = 2_000_000;
/** How many ways the neighbours of a centre can stand in each other's place, by their classes, for each to be tried: six alike have so many. */
const MOST_ROUND = 720;

type V = readonly [number, number, number];
const less = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
};
/** The torsion a-b-c-d, in radians; none where three of them are in line. */
function torsionOf(a: V, b: V, c: V, d: V): number | null {
  const axis = unit(less(c, b));
  const m = cross(less(b, a), axis);
  const n = cross(axis, less(d, c));
  if (Math.hypot(...m) < 1e-3 || Math.hypot(...n) < 1e-3) return null;
  return Math.atan2(dot(cross(m, n), axis), dot(m, n));
}

/** What `kind` - but "across" (`told`) - reads at places `p`: yes, no, or not told - where what is read is under `least`. */
function read(kind: Kind, p: readonly V[], least = TOLD): boolean | null {
  if (kind === "round") {
    const [u, v, w] = [1, 2, 3].map((i) => unit(less(p[i], p[0])));
    const volume = dot(u, cross(v, w));
    return Math.abs(volume) < least ? null : volume > 0;
  }
  const t = torsionOf(p[0], p[1], p[2], p[3]);
  if (t == null) return null;
  const told = kind === "side" ? Math.cos(t) : Math.sin(t);
  return Math.abs(told) < least ? null : told > 0;
}

/**
 * A geometry as it is matched: each atom's place and what it is, whatever way its bonds are written; how they are (`written`); and
 * its neighbours with their bonds' orders and the charges as its arrangement is read from them (`heldIn`): an aromatic ring's bonds
 * one order, a phosphate's ends alike.
 */
type Graph = { n: number; at: V[]; what: string[]; el: string[]; charge: number[]; radical: boolean[]; map: (number | undefined)[]; near: Map<number, number>[]; written: Written };

function graphOf(m: Placed): Graph {
  const g = endsShared(
    huckelForm(
      unchargedEnds({
        atoms: m.atoms.map((a) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}) })),
        bonds: m.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order === COORDINATION_BOND ? 1 : b.order })),
      }),
    ),
  );
  const near = m.atoms.map(() => new Map<number, number>());
  for (const b of g.bonds) {
    near[b.a].set(b.b, b.order);
    near[b.b].set(b.a, b.order);
  }
  return {
    n: m.atoms.length,
    at: m.atoms.map((a) => [a.x, a.y, a.z]),
    what: m.atoms.map((a) => `${a.el}${a.isotope ? `^${a.isotope}` : ""}`),
    el: m.atoms.map((a) => a.el),
    charge: g.atoms.map((a) => a.charge ?? 0),
    radical: m.atoms.map((a) => !!a.radical),
    written: writtenOf(m),
    map: m.atoms.map((a) => a.map || undefined),
    near,
  };
}

/** The cosine of the angle two neighbours have at a centre in `g`. */
const cosAt = (g: Graph, c: number, a: number, b: number) => dot(unit(less(g.at[a], g.at[c])), unit(less(g.at[b], g.at[c])));
/** Whether two neighbours of a centre are across it from each other in `g`. */
const isAcross = (g: Graph, c: number, a: number, b: number) => cosAt(g, c, a, b) <= ACROSS;

/**
 * What is read in `g` at `atoms`, another's in their places: yes, no, or not told. Which way round three neighbours stand is not
 * told where two of them are across from each other. Whether two are across is not told where they all but are; nor at a centre
 * of four where none is from any - round a metal, twisted out of their plane.
 */
function told(g: Graph, { kind, told: least }: Reading, atoms: readonly number[]): boolean | null {
  const [c, a, b, d] = atoms;
  if (kind !== "across") return kind === "round" && g.near[c].size > 3 && (isAcross(g, c, a, b) || isAcross(g, c, a, d) || isAcross(g, c, b, d)) ? null : read(kind, atoms.map((x) => g.at[x]), least);
  const cos = cosAt(g, c, a, b);
  if (cos <= ACROSS) return true;
  if (cos < NOT_ACROSS) return null;
  const near = [...g.near[c].keys()];
  return near.length === 4 && !near.some((x, i) => near.slice(i + 1).some((y) => isAcross(g, c, x, y))) ? null : false;
}

/** What the first geometry holds the other to (the file's header, *Standing alike*), and where each is read. */
function heldIn(g: Graph, known: Known): { held: Held[]; sites: Site[] } {
  const held: Held[] = [];
  const sites: Site[] = [];
  const site = (at: readonly number[], round: readonly number[]) => sites.push({ at, round, readings: [] }) - 1;
  const add = (on: number, reading: Reading, how: Pick<Held, "moves" | "loose"> = {}) => {
    const is = told(g, reading, reading.atoms);
    sites[on].readings.push({ ...reading, is });
    if (is != null) held.push({ ...reading, is, site: on, ...how });
  };
  const centres = new Set(known.centres ?? []);
  g.near.forEach((near, c) => {
    // (a metal's ligands bound by several atoms at once - an alkene, a ring - turn on it: only those bound by one are read)
    const isMetal = metal.has(g.el[c]);
    const ns = [...near.keys()].filter((x) => !isMetal || ![...near.keys()].some((y) => g.near[x].has(y)));
    const single = [...near.values()].every((o) => o === 1);
    if (ns.length < 3) return;
    const pairs = ns.flatMap((a, i) => ns.slice(i + 1).map((b) => [c, a, b]));
    const acrossIt = pairs.some(([, a, b]) => isAcross(g, c, a, b));
    const how = centres.has(c)
      ? {}
      : ns.length === 5 || ns.length > 6 || (!isMetal && ns.length < 5 && acrossIt)
        ? { moves: true }
        : // (and four round a metal: not across from each other here, flat or twisted the other way in another
          //  geometry; nor is a pyramid of three round one, which turns over)
          (g.el[c] === "N" && ns.some((x) => g.el[x] === "H")) || (isMetal && ((ns.length === 4 && !acrossIt) || near.size === 3))
          ? { loose: true }
          : {};
    const on = site([c], ns);
    if (acrossIt) for (const atoms of pairs) add(on, { kind: "across", atoms }, how);
    // (an atom of three: a pyramid that keeps its shape, one its configuration is known of, or a carbon whose hydrogen is not there)
    if (ns.length === 3 && !isMetal && !KEEPS_PYRAMID.has(g.el[c]) && !centres.has(c) && !(g.el[c] === "C" && single && !g.charge[c] && !g.radical[c])) return;
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) for (let k = j + 1; k < ns.length; k++) add(on, { kind: "round", atoms: [c, ns[i], ns[j], ns[k]] }, how);
  });
  // (double bonds, and runs of them: two groups' side of an odd run, which way an even one's ends are turned)
  const bonds = g.near.flatMap((near, a) => [...near].flatMap(([b, order]) => (a < b ? [{ a, b, order }] : [])));
  const runs = runsOf({ atoms: g.el.map((el, i) => ({ el, charge: g.charge[i] })), bonds });
  const across = (kind: Kind, a: number, toB: number, b: number, toA: number, how: Pick<Held, "told" | "loose"> = {}) => {
    const [xs, ys] = [[...g.near[a].keys()].filter((x) => x !== toB), [...g.near[b].keys()].filter((y) => y !== toA)];
    const on = site([a, b], [...xs, ...ys]);
    const { told: least, ...loosely } = how;
    for (const x of xs) for (const y of ys) if (x !== y) add(on, { kind, atoms: [x, a, b, y], ...(least ? { told: least } : {}) }, loosely);
  };
  const moving = movingCN(g.el.map((el, i) => ({ el, charge: g.charge[i] })), bonds);
  const loose = new Set([...moving.keys()].map((i) => `${bonds[i].a},${bonds[i].b}`));
  const planar = (x: number) => trigonalEnd(g.el[x], g.charge[x], g.near[x].size, [...g.near[x].values()].reduce((s, o) => s + o, 0), 0);
  const done = new Set<string>();
  for (const { a, b, order } of bonds) {
    if (order !== 2) continue;
    const run = runs.of(a, b);
    const [first, last] = [run.atoms[0], run.atoms[run.atoms.length - 1]];
    const key = `${Math.min(first, last)},${Math.max(first, last)}`;
    if (done.has(key)) continue;
    done.add(key);
    if (planar(first) && planar(last)) across(run.odd ? "side" : "turn", first, run.atoms[1], last, run.atoms[run.atoms.length - 2], loose.has(`${a},${b}`) ? { loose: true } : {});
  }
  for (const [a, b] of known.axes ?? []) if (g.near[a]?.has(b) && g.near[a].get(b) !== 2) across("turn", a, b, b, a, { told: TOLD_KNOWN });
  return { held, sites };
}

/**
 * Each atom's class, by what it is and what it is bonded to, out to where
 * nothing more tells two apart - but not by its bonds' orders, which can be
 * written in more than one way (`writtenApart`): the first graph's, and how another's are
 * numbered the same - none, where it has an atom of no class of the first's,
 * or not as many of each.
 */
function classesOf(f: Graph): { mine: number[]; of: (o: Graph) => number[] | null } {
  const own = (g: Graph) => g.what.map((w, i) => `${w}|${g.near[i].size}`);
  const further = (g: Graph, was: readonly number[]) =>
    g.near.map((near, i) => {
      const around = Array.from(near.keys(), (x) => was[x]);
      return `${was[i]}|${around.sort((a, b) => a - b).join(",")}`;
    });
  const rounds: Map<string, number>[] = [];
  let mine: number[] = [];
  for (let said = own(f); ; said = further(f, mine)) {
    const numbers = new Map<string, number>();
    const classes = said.map((s) => numbers.get(s) ?? numbers.set(s, numbers.size).get(s)!);
    if (numbers.size === rounds[rounds.length - 1]?.size) break;
    rounds.push(numbers);
    mine = classes;
  }
  const many = (c: readonly number[]) => {
    const counts = new Array<number>(rounds[rounds.length - 1].size).fill(0);
    for (const x of c) counts[x]++;
    return counts;
  };
  const had = f.n ? many(mine) : [];
  return {
    mine,
    of: (o) => {
      let now: number[] = [];
      for (const [k, numbers] of rounds.entries()) {
        const next: number[] = [];
        for (const s of k ? further(o, now) : own(o)) {
          const c = numbers.get(s);
          if (c == null) return null;
          next.push(c);
        }
        now = next;
      }
      return f.n && many(now).some((c, i) => c !== had[i]) ? null : now;
    },
  };
}

/**
 * The first graph's atoms in the order they are placed: each piece from an
 * atom of the class with the fewest, and of those one with the fewest
 * neighbours alike - which are told apart by their torsion about the bond
 * the walk came along, and it came along none - outwards along the bonds,
 * an atom's neighbours together - each with the atom it was reached from, by its place
 * in this order (-1, a piece's first).
 */
function walkOf(g: Graph, classes: readonly number[]): { atoms: number[]; from: number[] } {
  const size = new Map<number, number>();
  for (const c of classes) size.set(c, (size.get(c) ?? 0) + 1);
  const alike = g.near.map((near) => near.size - new Set([...near.keys()].map((x) => classes[x])).size);
  const starts = classes.map((_, i) => i).sort((a, b) => size.get(classes[a])! - size.get(classes[b])! || alike[a] - alike[b] || g.near[b].size - g.near[a].size || a - b);
  const atoms: number[] = [];
  const from: number[] = [];
  const seen = new Set<number>();
  for (const s of starts) {
    if (seen.has(s)) continue;
    seen.add(s);
    atoms.push(s);
    from.push(-1);
    for (let k = atoms.length - 1; k < atoms.length; k++) {
      // (the larger of its neighbours first: a hydrogen's place follows from theirs)
      const next = [...g.near[atoms[k]].keys()].filter((x) => !seen.has(x)).sort((a, b) => g.near[b].size - g.near[a].size || a - b);
      for (const x of next) {
        seen.add(x);
        atoms.push(x);
        from.push(k);
      }
    }
  }
  return { atoms, from };
}

/** Whether two geometries hold the same elements, atom by atom, and join the same pairs: in one order already, as far as their bonds tell. */
export function inOneOrder(a: Placed, b: Placed): boolean {
  if (a.atoms.length !== b.atoms.length || a.bonds.length !== b.bonds.length) return false;
  if (a.atoms.some((x, i) => x.el !== b.atoms[i].el || (x.isotope ?? 0) !== (b.atoms[i].isotope ?? 0))) return false;
  const pair = (x: Placed["bonds"][number]) => `${Math.min(x.a1, x.a2)}-${Math.max(x.a1, x.a2)}`;
  const pairs = new Set(a.bonds.map(pair));
  return b.bonds.every((x) => pairs.has(pair(x)));
}

/**
 * What puts any other geometry of `first`'s compound in its order (the
 * file's header): made once for a compound, asked for each of its others.
 * One listed as the first already (`inOneOrder`) that stands as it and is
 * written as it, or so that the two are one by resonance, is given back as
 * it is listed, before anything is matched. One that does not is matched as
 * any other, and stays as listed where no order fits - and at a centre
 * whose neighbours change places by themselves, or where identity counts no
 * configuration.
 */
export function orderedAs(first: Placed, known: Known = {}): (other: Placed) => Ordered {
  const like = orderedInTurns(first, known);
  return (other) => atOnce(like(other, () => false));
}

/** `orderedAs`, letting go wherever its turn is up (`due`): one record of a thousand atoms can take a second. */
export function orderedInTurns(first: Placed, known: Known = {}): (other: Placed, due: Due) => Generator<void, Ordered> {
  const f = graphOf(first);
  const { held, sites } = heldIn(f, known);
  const firm = held.filter((h) => !h.loose);
  const settled = firm.filter((h) => !h.moves);
  // (three ligands round a metal, or four twisted, whose hand identity does not count)
  const ofMetal = (h: Held) => !!h.loose && h.kind === "round" && metal.has(f.el[h.atoms[0]]);
  const places = aboutCentre(f.at.flat());
  const own = first.atoms.map((_, i) => i);
  const onN = hydrogensOnN(f);
  let ready: Ready | null = null;
  return function* (other, due) {
    const paired = inOneOrder(first, other);
    // (whether its bonds are written at other places, and are not the first's by resonance)
    const elsewhere = paired && writtenApart(f.written, writtenOf(other), own) != null;
    if (paired && !elsewhere) {
      const there: Graph = { ...f, at: other.atoms.map((a): V => [a.x, a.y, a.z]), map: other.atoms.map((a) => a.map || undefined) };
      if (standsAs(there, settled, own)) return { order: hydrogensPaired(f, there, onN, places) ?? own };
    }
    /** Not to be matched: as it is listed, where that is right but for how it stands; else why. */
    const none = (why: string): Ordered => (paired && !elsewhere ? { order: own, unlike: true } : { why });
    const o = graphOf(other);
    ready ??= readyOf(f, sites);
    const theirs = f.n === o.n ? ready.classes.of(o) : null;
    if (!theirs) return none(f.n === o.n ? UNLIKE : `it has ${o.n} atoms and the first ${f.n}`);
    const r = ready;
    const by = function* (hs: readonly Held[]): Generator<void, Ordered> {
      const found = yield* search(r, o, theirs, hs, due);
      return "why" in found ? found : yield* nearest(r, o, theirs, hs, found.order, places, due);
    };
    // (what identity counts as no configuration, and then what changes places by itself, given up where no order has it)
    let hs: readonly Held[] = held;
    let found = yield* by(hs);
    for (const less of [firm, settled]) if ("why" in found && less.length < hs.length) found = yield* by((hs = less));
    if ("why" in found) return none(found.why);
    if (!hs.some(ofMetal)) return found;
    const turned = yield* by(hs.filter((h) => !ofMetal(h)));
    if ("why" in turned) return found;
    const theirPlaces = aboutCentre(o.at.flat());
    const [here, there] = [found, turned].map(({ order }) => Math.sqrt(laid(places, theirPlaces, order).off / f.n));
    return here - there > KEPT_SAID ? { ...found, kept: true } : found;
  };
}

/** Each N of `g` with two hydrogens or more of one kind on it, itself first. */
function hydrogensOnN(g: Graph): { n: number; hs: number[] }[] {
  return g.near.flatMap((near, n) => {
    if (g.el[n] !== "N") return [];
    const kinds = new Map<string, number[]>();
    for (const x of near.keys()) if (g.el[x] === "H" && g.near[x].size === 1) kinds.set(g.what[x], [...(kinds.get(g.what[x]) ?? []), x]);
    return [...kinds.values()].filter((hs) => hs.length > 1).map((hs) => ({ n, hs }));
  });
}

/**
 * The order of `o`, listed as `f`, in which two hydrogens of one N (`onN`) change places wherever that lies nearer the first, by the
 * RMSD of every atom: where the N stands the other way round, or is flat and has no way round. Where it stands as the first's, they
 * differ by a turn about its bond, as a methyl's do, and stay. None where no two change.
 */
function hydrogensPaired(f: Graph, o: Graph, onN: ReturnType<typeof hydrogensOnN>, places: ReturnType<typeof aboutCentre>): number[] | null {
  let order: number[] | null = null;
  let theirs: typeof places | null = null;
  for (const { n, hs } of onN) {
    const free = hs.filter((h) => f.map[h] == null && o.map[h] == null);
    if (free.length < 2) continue;
    // (three of its neighbours, the two that may change among them)
    const third = [...f.near[n].keys()].find((x) => x !== free[0] && x !== free[1]);
    const way: Reading | null = third == null ? null : { kind: "round", atoms: [n, third, free[0], free[1]] };
    const [here, there] = way ? [told(f, way, way.atoms), told(o, way, way.atoms)] : [null, null];
    if (here != null && here === there) continue;
    theirs ??= aboutCentre(o.at.flat());
    const now: number[] = order ?? f.at.map((_, i) => i);
    let best = laid(places, theirs, now).off - NEARER;
    for (const [i, a] of free.entries())
      for (const b of free.slice(i + 1)) {
        const turned = [...now];
        [turned[a], turned[b]] = [now[b], now[a]];
        const { off } = laid(places, theirs, turned);
        if (off < best) [best, order] = [off, turned];
      }
  }
  return order;
}

const UNLIKE = "its atoms are not bonded as the first's are";

/** Whether `o`, its atoms in `order`, stands as each of `held` says, where it is told there. */
function standsAs(o: Graph, held: readonly Held[], order: readonly number[]): boolean {
  return held.every((h) => (told(o, h, h.atoms.map((a) => order[a])) ?? h.is) === h.is);
}

/** The ways a compound's equal atoms can be exchanged, and what is asked of an order besides: of the atoms of each group (`asks`, by its place), and of those of none (`rest`); and which groups' ways (`unsaid`, by its place), or whether those of the large parts (`wholeUnsaid`), take a charge that is not written to another atom - found by the first's own bonds' lengths, asked of the other's too. */
type Exchanged = { ways: Exchanges; asks: Held[][]; rest: Held[]; unsaid: boolean[]; wholeUnsaid: boolean };
/** The first geometry made ready to be matched: its atoms' classes, where it is read, the walk its atoms are placed along, each atom's place in it; which sites are exact (`exactIn`), and the exchanges of its equal atoms, found so far. */
type Ready = { f: Graph; sites: readonly Site[]; alike: number[][]; classes: ReturnType<typeof classesOf>; atoms: number[]; from: number[]; level: number[]; exact: Map<number[], boolean>; exchanges: Map<string, Exchanged> };

function readyOf(f: Graph, sites: readonly Site[]): Ready {
  const classes = classesOf(f);
  const { atoms, from } = walkOf(f, classes.mine);
  const level = new Array<number>(f.n);
  atoms.forEach((a, k) => (level[a] = k));
  // (sites whose atoms are alike: one can stand in the other's place)
  const groups = new Map<string, number[]>();
  sites.forEach((s, i) => {
    const key = s.at.map((a) => classes.mine[a]).sort((a, b) => a - b).join();
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(i);
  });
  return { f, sites, alike: [...groups.values()], classes, atoms, from, level, exact: new Map(), exchanges: new Map() };
}

/**
 * Whether a site's atoms can only be exchanged for those of a site alike
 * (`alike`): not where the first is read at one of its equal atoms and not
 * at another, for how its bonds are written there - at the double bond of
 * an allyl anion, and not at the single one that is its equal.
 */
function onlySites(r: Ready, alike: readonly number[]): boolean {
  const { f, sites } = r;
  const mine = r.classes.mine;
  const [a, b] = sites[alike[0]].at;
  if (b == null) return mine.filter((c) => c === mine[a]).length === alike.length;
  if (!f.near[a].has(b)) return true;
  let bonds = 0;
  f.near.forEach((near, x) => {
    for (const y of near.keys()) if (x < y && ((mine[x] === mine[a] && mine[y] === mine[b]) || (mine[x] === mine[b] && mine[y] === mine[a]))) bonds++;
  });
  return bonds === new Set(alike.map((i) => [...sites[i].at].sort((x, y) => x - y).join())).size;
}

/**
 * Whether sites alike are read the same after any exchange of their atoms
 * that their readings allow, what is not told there too: then these
 * exchanges, one after the other, are exchanges they allow. So where every
 * reading is told; round a centre of which some are not - the three about
 * the middle of a trigonal bipyramid, all in one plane - every way its
 * neighbours can change places, or stand in another's, is gone through.
 */
function exactIn(r: Ready, alike: number[]): boolean {
  const had = r.exact.get(alike);
  if (had != null) return had;
  const { f } = r;
  const sites = alike.map((i) => r.sites[i]);
  const mine = r.classes.mine;
  let tries = 20_000;
  const between = (s: Site, t: Site): boolean => {
    const is = new Map<number, number>([[s.at[0], t.at[0]]]);
    const taken = new Set<number>();
    const from = (k: number): boolean => {
      if (--tries < 0) return false;
      if (k === s.round.length) return s.readings.every((h) => (h.is == null) === (told(f, h, h.atoms.map((a) => is.get(a)!)) == null));
      const a = s.round[k];
      return t.round.every((x) => {
        if (taken.has(x) || mine[x] !== mine[a]) return true;
        is.set(a, x);
        taken.add(x);
        const fits = s.readings.every((h) => {
          if (h.is == null || !h.atoms.includes(a) || !h.atoms.every((b) => is.has(b))) return true;
          return (told(f, h, h.atoms.map((b) => is.get(b)!)) ?? h.is) === h.is;
        });
        const good = !fits || from(k + 1);
        is.delete(a);
        taken.delete(x);
        return good;
      });
    };
    return from(0);
  };
  const exact = onlySites(r, alike) && (sites.every((s) => s.readings.every((h) => h.is != null)) || (sites[0].at.length === 1 && sites.length <= 4 && sites.every((s) => sites.every((t) => between(s, t)))));
  r.exact.set(alike, exact);
  return exact;
}

/** How many ways the atoms on a site can stand in each other's place, by their classes. */
function waysRound(r: Ready, s: Site): number {
  const many = new Map<number, number>();
  return s.round.reduce((n, a) => {
    const c = (many.get(r.classes.mine[a]) ?? 0) + 1;
    many.set(r.classes.mine[a], c);
    return n * c;
  }, 1);
}

/**
 * The ways equal atoms can be exchanged in `order`, one way `o`'s atoms are
 * the first's, that every one of `held` allows, `fixed` atoms left where
 * they are. They are found of the first onto itself, and are `o`'s too
 * where both are read alike at a site: told in both, or in neither, and the
 * site exact (`exactIn`). What is read at any other site is not asked of
 * them, but of each order they make (`Exchanged`), all its atoms together;
 * round a centre of more ways than `MOST_ROUND` it is asked of both, and
 * they are not said to be all there are.
 */
function* exchangedIn(r: Ready, o: Graph, held: readonly Held[], order: readonly number[], fixed: readonly number[], due: Due): Generator<void, Exchanged> {
  const read = new Set(held.map((h) => h.site));
  const [free, wide] = [new Set<number>(), new Set<number>()];
  for (const alike of r.alike) {
    if (!alike.some((i) => read.has(i))) continue;
    const exact = alike.every((i) => read.has(i) && r.sites[i].readings.every((h) => (h.is == null) === (told(o, h, h.atoms.map((a) => order[a])) == null))) && exactIn(r, alike);
    if (!exact) for (const i of alike) (r.sites[i].at.length === 1 && waysRound(r, r.sites[i]) > MOST_ROUND ? wide : free).add(i);
  }
  const key = [[...read], [...free], [...wide], fixed].join("|");
  const had = r.exchanges.get(key);
  if (had) return had;
  const loose = [...free, ...wide];
  const ways = yield* exchangesOf(r, held.filter((h) => !free.has(h.site)), new Set(fixed), !wide.size, loose.map((i) => [...r.sites[i].at, ...r.sites[i].round]), due);
  const asked = held.filter((h) => free.has(h.site) || wide.has(h.site));
  const groups = ways.groups.map((g) => new Set(g.atoms));
  const asks = groups.map((g) => asked.filter((h) => h.atoms.some((a) => g.has(a))));
  const moves = (some: Ways) => some.some((way) => unsaidMoves(r.f.written, way));
  const found = { ways, asks, rest: asked.filter((h) => !groups.some((g) => h.atoms.some((a) => g.has(a)))), unsaid: ways.groups.map((g) => moves(g.ways)), wholeUnsaid: ways.whole.some(moves) };
  r.exchanges.set(key, found);
  return found;
}

/**
 * `order`, one way `o`'s atoms are the first's, with equal atoms exchanged
 * so that it lies nearest the first (./equalAtoms): never an atom matched by
 * its atom-map number. Of ways as near as each other, `order` itself, or
 * the one that leaves most of its atoms.
 */
function* nearest(r: Ready, o: Graph, theirs: readonly number[], held: readonly Held[], order: number[], places: ReturnType<typeof aboutCentre>, due: Due): Generator<void, Exclude<Ordered, { why: string }>> {
  const { f } = r;
  const fixed = order.flatMap((x, a) => (f.map[a] != null && o.map[x] === f.map[a] ? [a] : []));
  const { ways, asks, rest, unsaid, wholeUnsaid } = yield* exchangedIn(r, o, held, order, fixed, due);
  if (!ways.whole.length && !ways.groups.length && ways.every) return { order };
  const theirPlaces = aboutCentre(o.at.flat());
  const stands = (by: readonly number[], group: number) => standsAs(o, group < 0 ? rest : asks[group], by) && (!(group < 0 ? wholeUnsaid : unsaid[group]) || !writtenApart(f.written, o.written, by));
  const tries = { left: MOST_WEIGHED };
  let best = yield* nearestOf(places, theirPlaces, order, ways, stands, tries, due);
  // (too many ways to try each: laid along the two geometries' own axes, each of the four ways they can point, every atom's partner the
  //  nearest of those it can be, and laid anew - which finds one geometry listed twice, whatever the ways)
  if (!best.every) {
    const [mine, its] = [axesOf(places.at), axesOf(theirPlaces.at)];
    for (const [s, t] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const signs = [s, t, s * t];
      let turn: ArrayLike<number> = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => signs.reduce((sum, sign, k) => sum + sign * mine[k][i] * its[k][j], 0)));
      let off = Infinity;
      for (let round = 0; round < 10 && !best.every; round++) {
        const at = theirPlaces.at;
        const turned = o.at.map((_, x): V => [0, 1, 2].map((i) => turn[3 * i] * at[3 * x] + turn[3 * i + 1] * at[3 * x + 1] + turn[3 * i + 2] * at[3 * x + 2]) as unknown as V);
        const far = (a: number, x: number) => (turned[x][0] - places.at[3 * a]) ** 2 + (turned[x][1] - places.at[3 * a + 1]) ** 2 + (turned[x][2] - places.at[3 * a + 2]) ** 2;
        const found = yield* search(r, o, theirs, held, due, { rank: far });
        if ("why" in found) break;
        const here = yield* nearestOf(places, theirPlaces, found.order, ways, stands, { left: 0 }, due);
        if (here.every || here.off < best.off - 1e-6) best = here;
        if (here.off >= off - 1e-6) break;
        off = here.off;
        turn = laid(places, theirPlaces, here.order).turn;
      }
    }
  }
  // (an exchange that is none of its own after all: the order there was)
  if (!standsAs(o, held, best.order) || writtenApart(f.written, o.written, best.order)) return { order, cut: true };
  return best.every ? { order: best.order } : { order: best.order, cut: true };
}

/** A geometry's own axes, from the one it is longest along to the one it is least, right-handed. */
function axesOf(at: Float64Array): V[] {
  const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => at.reduce((s, _, k) => (k % 3 ? s : s + at[k + i] * at[k + j]), 0)));
  const { values, vectors } = eigen(m);
  const [a, b] = [0, 1, 2].sort((i, j) => values[j] - values[i]).map((k) => vectors.map((r) => r[k]) as unknown as V);
  return [a, b, cross(a, b)];
}

/**
 * The ways the first's equal atoms can be exchanged and every one of `held`
 * still be told as it is, `fixed` atoms left where they are: along the walk,
 * for each atom, one way to each other atom it can be with all those before
 * it left where they are. Every way there is is one of each, one after the
 * other (a chain of stabilisers) - where all `held` allows one after the
 * other it allows, which its caller says (`all`). `tied`: atoms whose
 * exchanges belong together (./equalAtoms `exchangesFrom`).
 */
function* exchangesOf(r: Ready, held: readonly Held[], fixed: ReadonlySet<number>, all: boolean, tied: readonly (readonly number[])[], due: Due): Generator<void, Exchanges> {
  const { f, classes, atoms, from } = r;
  const levels: Ways[] = [];
  const left = { tries: MOST_TRIED_EXCHANGES };
  let every = all;
  const own = f.at.map((_, i) => i);
  /** The ways whole pieces can stand in each other's place, so far: past `MOST_WAYS` none is taken (./equalAtoms `nearestOf`), and no more are looked for. */
  let pieces = 1;
  for (let k = 0; k < f.n; k++) {
    const a = atoms[k];
    if (fixed.has(a)) continue;
    if (from[k] < 0 && pieces > MOST_WAYS) {
      every = false;
      continue;
    }
    const others = (from[k] < 0 ? own : [...f.near[atoms[from[k]]].keys()]).filter((x) => x !== a && classes.mine[x] === classes.mine[a] && r.level[x] > k && !fixed.has(x));
    const ways: number[][] = [];
    for (const x of others) {
      const found = yield* search(r, f, classes.mine, held, due, { fixed, start: { level: k, as: x }, left });
      if (!("why" in found)) ways.push(found.order);
      else if (left.tries <= 0) every = false;
    }
    if (ways.length) levels.push([own, ...ways]);
    if (from[k] < 0) pieces *= ways.length + 1;
  }
  return exchangesFrom(levels, every, tied);
}

/** How soon the other's atom `x` is tried as the first's atom `a`: the least first. */
type Rank = (a: number, x: number) => number;

/** What a search is asked besides (`search`). */
type Search = { rank?: Rank; fixed?: ReadonlySet<number>; start?: { level: number; as: number }; left?: { tries: number } };

/**
 * An order of `o`'s atoms bonded as the first's and standing as `held`
 * says, its bonds written as the first's or so that the two are one by
 * resonance: the first found, or why there is none. `rank`: which is tried
 * first; without it, the atom at its place, and then as listed - but one
 * with the atom's atom-map number before any. `fixed`: atoms that are themselves. `start`: every atom of the
 * walk before `level` is itself, and the one there `as`. `left`: the tries
 * left, for several searches together. In turns: it lets go wherever its
 * turn is up (`due`).
 */
function* search(r: Ready, o: Graph, theirs: readonly number[], held: readonly Held[], due: Due, how: Search = {}): Generator<void, { order: number[] } | { why: string }> {
  const { f, atoms, from, level } = r;
  const mine = r.classes.mine;
  const { rank, fixed, start } = how;
  const alike = new Map<number, number[]>();
  theirs.forEach((c, i) => (alike.get(c) ?? alike.set(c, []).get(c)!).push(i));
  // (each reading asked once the last of its atoms is placed)
  const asked: Held[][] = atoms.map(() => []);
  for (const h of held) asked[Math.max(...h.atoms.map((a) => level[a]))].push(h);
  /** Whether an order as a whole is written as the first (`writtenApart`): the places in the walk that stand in its way, where not. */
  const apart = (order: readonly number[]) => writtenApart(f.written, o.written, order, level)?.map((a) => level[a]);

  /** The other's atom placed as each of the first's, and the place in the walk each of the other's was placed at; -1, none. */
  const is = new Array<number>(f.n).fill(-1);
  const by = new Array<number>(f.n).fill(-1);
  /** The candidates at place `k`: the likeliest first. */
  const candidates = (k: number): readonly number[] => {
    const a = atoms[k];
    if (start?.level === k) return [start.as];
    if (fixed?.has(a)) return [a];
    let near: number[] = [];
    if (from[k] < 0) near = alike.get(mine[a])!.filter((x) => by[x] < 0);
    else for (const x of o.near[is[atoms[from[k]]]].keys()) if (theirs[x] === mine[a] && by[x] < 0) near.push(x);
    if (near.length < 2) return near;
    const unnamed = (x: number) => (f.map[a] != null && o.map[x] === f.map[a] ? 0 : 1);
    return near
      .map((x) => ({ x, unnamed: rank ? 0 : unnamed(x), rank: rank ? rank(a, x) : a === x ? 0 : 1 }))
      .sort((s, t) => s.unnamed - t.unnamed || s.rank - t.rank || s.x - t.x)
      .map((s) => s.x);
  };
  /** Where `x` cannot be the first's atom at place `k`: the places it stands in the way of; none where it can. */
  const clashes = (k: number, x: number): number[] | null => {
    if (by[x] >= 0) return [by[x]];
    const a = atoms[k];
    if (!oneAtom(f.written, o.written, a, x)) return [];
    for (const y of f.near[a].keys()) if (is[y] >= 0 && !o.near[x].has(is[y])) return [level[y]];
    for (const y of o.near[x].keys()) if (by[y] >= 0 && !f.near[a].has(atoms[by[y]])) return [by[y]];
    for (const h of asked[k]) {
      const said = told(o, h, h.atoms.map((b) => (b === a ? x : is[b])));
      if (said != null && said !== h.is) return h.atoms.filter((b) => b !== a).map((b) => level[b]);
    }
    return null;
  };

  const tries: (readonly number[])[] = [];
  const next: number[] = [];
  const inTheWay: Set<number>[] = [];
  /** Whether a place's candidates are all there: of a thousand waters each is most often itself, tried alone first. */
  const whole: boolean[] = [];
  const open = (k: number) => {
    const a = atoms[k];
    whole[k] = from[k] >= 0 || !!rank || f.map[a] != null || by[a] >= 0 || theirs[a] !== mine[a] || !!fixed?.has(a) || start?.level === k;
    tries[k] = whole[k] ? candidates(k) : [a];
    next[k] = 0;
    inTheWay[k] = new Set(from[k] < 0 ? [] : [from[k]]);
  };
  /** Whether place `k` has another candidate to try. */
  const more = (k: number): boolean => {
    if (next[k] >= tries[k].length && !whole[k]) {
      whole[k] = true;
      tries[k] = candidates(k);
    }
    return next[k] < tries[k].length;
  };
  /** The places that stand in the way of place `k`, none of its candidates fitting: those that held one back, and those of atoms that would be one, placed already. */
  const wayAt = (k: number): ReadonlySet<number> => {
    const [a, p] = [atoms[k], from[k] < 0 ? -1 : atoms[from[k]]];
    for (const x of p < 0 ? alike.get(mine[a])! : o.near[is[p]].keys()) if (by[x] >= 0 && theirs[x] === mine[a]) inTheWay[k].add(by[x]);
    return inTheWay[k];
  };
  const first = start?.level ?? 0;
  for (let k = 0; k < first; k++) {
    is[atoms[k]] = atoms[k];
    by[atoms[k]] = k;
  }
  const left = how.left ?? { tries: MOST_TRIED };
  // (whether any order was refused for where its atoms stand, and not for their bonds alone)
  let stands = false;
  let k = first;
  if (k < f.n) open(k);
  /** Back to the last of the places in the way of place `at`, those between taken up again; false where none is left to go back to. */
  const backFrom = (at: number, way: ReadonlySet<number>): boolean => {
    const back = Math.max(-1, ...way);
    if (back < first) return false;
    for (const l of way) if (l !== back) inTheWay[back].add(l);
    for (let l = at - 1; l >= back; l--) {
      by[is[atoms[l]]] = -1;
      is[atoms[l]] = -1;
    }
    k = back;
    return true;
  };
  const none = () => ({ why: stands ? "no way to match its atoms with the first's keeps every centre and double bond as the first has them" : UNLIKE });
  for (;;) {
    if (k >= f.n) {
      const way = apart(is);
      if (!way) return { order: is };
      stands = true;
      if (!backFrom(k, new Set(way))) return none();
    }
    let placed = false;
    while (!placed && more(k)) {
      if (!(left.tries & 255) && due()) yield;
      if (--left.tries < 0) return { why: "there are too many ways to match its atoms with the first's to try them all" };
      const x = tries[k][next[k]++];
      const clash = clashes(k, x);
      if (clash) {
        clash.forEach((l) => inTheWay[k].add(l));
        if (clash.length > 1) stands = true;
        continue;
      }
      is[atoms[k]] = x;
      by[x] = k;
      placed = true;
    }
    if (placed) {
      k++;
      if (k < f.n) open(k);
      continue;
    }
    if (!backFrom(k, wayAt(k))) return none();
  }
}
