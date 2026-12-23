/**
 * Which atom of one geometry is which of another, where both are one
 * compound and their atoms are listed in different orders - two records of
 * one molecule written by two programs (docs/WORKFLOWS.md, *As conformers*;
 * docs/ATOM-MAPPING.md, *One compound, its atoms in another order*). Atoms
 * are matched by how they are bonded, and then by where they stand, so that
 * the one geometry in the other's order is a conformer of it: got from it by
 * turning about bonds, no atom changing places with another.
 *
 * - **Bonded alike**: each atom onto one of its own element, mass number,
 *   charge and unpaired electrons, and each bond onto a bond, in the form
 *   identity compares structures in (lib/chem/identity `compared`): an
 *   aromatic ring's two Kekule structures one, a sulfoxide's S=O and
 *   S(+)-O(-) one, a coordination bond as a single one. No atom of either is
 *   left over.
 * - **Standing alike** (`Held`): what turning about bonds never changes is
 *   the same in both, atom for atom - which way round the neighbours of an
 *   atom of four or more stand, and of a pyramid of three that keeps its
 *   shape (a sulfoxide's S, a phosphine's P; never an amine's N, which turns
 *   over); which two are across a centre from each other, where any are (a
 *   square-planar or octahedral metal's, a T-shaped halogen's); which side of a double bond each
 *   group is on; which way an allene's ends, or an axis said to be a
 *   stereogenic one, are turned. So a CH2's two hydrogens, a CF3's
 *   fluorines, two like branches and the two faces of a ring are never
 *   changed for each other, though their bonds alone cannot tell them apart.
 * - **Listed as the first already**: an entry whose elements and bonds are
 *   the first's, place for place, stays as it is listed; only what stands
 *   otherwise there - a CH2's two hydrogens listed the other way round, a
 *   meso compound's two halves - changes places, and nothing else with it.
 * - **Which of several**: orders alike by all this differ by turns about
 *   bonds, or by like parts taken for each other - a methyl's hydrogens, a
 *   phenyl's two sides, two ends alike, three waters - and are all right:
 *   the one that lies nearest the first is taken, by the RMSD of every atom
 *   (./equalAtoms), so that one geometry listed twice comes out as one. An
 *   atom keeps its atom-map number before that. Where there were too many
 *   ways to be sure that none is nearer, that is said (`cut`).
 * - **Meno's own identity has the last word**: what it counts as no
 *   configuration - the side of a C=N whose double bond moves or whose N has
 *   a hydrogen (perception/stereo/movingCN), the hand of an N with a
 *   hydrogen among its four - is held where an order has it, and given up
 *   where none does. And a centre whose neighbours change places by
 *   themselves - of five, of seven and more, a T or a seesaw of a main-group
 *   atom - puts no entry listed in the first's order already in another.
 * - **None, and why**: atoms not bonded alike, or no order that stands
 *   alike, or too many to try (`MOST_TRIED`), gives no order. Nothing is
 *   guessed.
 *
 * The search places one atom at a time, outwards along the bonds, and where
 * one cannot be placed goes back to the last atom that stands in its way
 * (conflict-directed backjumping), so that what is alike elsewhere - ten
 * phenyls, twenty methyls - is not tried again and again. The ways a
 * compound's equal atoms can be exchanged are found by the same search, of
 * the first onto itself, once for all its others (`exchangesOf`).
 */
import { aboutCentre, eigen, exchangesFrom, laid, nearestOf, type Exchanges, type Ways } from "./equalAtoms";
import { aromaticForm } from "./identity";
import { COORDINATION_BOND, type Molecule } from "./molecule";
import { endElement, endsShared, unchargedEnds } from "./perception/chalcogenEnds";
import { metal } from "./perception/elements";
import { trigonalEnd } from "./perception/stereo/lonePairs";
import { movingCN } from "./perception/stereo/movingCN";
import { runsOf } from "./perception/stereo/runs";

/** A geometry whose atoms are ordered: its atoms, each with its place, and its bonds. */
export type Placed = Pick<Molecule, "atoms" | "bonds">;

/** What a caller knows besides of the first geometry's configuration: its centres and its stereogenic axes, by their atoms. */
export type Known = { centres?: readonly number[]; axes?: readonly (readonly number[])[] };

/** The other geometry's atoms in the first's order - `order[i]` its atom that is atom `i` there; `cut`, where not every way to match equal atoms was tried, and another could lie nearer - or why there is none. */
export type Ordered = { order: number[]; cut?: true } | { why: string };

/** How a reading of places is taken: a centre's three neighbours one way round or the other, two neighbours across a centre, two groups on one side of a double bond, one way of a turn about an axis. */
type Kind = "round" | "across" | "side" | "turn";
/**
 * A reading of the first geometry that the other must share: the atoms it is read from, and what it is; from what size it is
 * told, where not `TOLD`. `moves`: at a centre whose neighbours change places by themselves. `loose`: of what identity
 * counts as no configuration.
 */
type Held = { kind: Kind; atoms: readonly number[]; is: boolean; told?: number; moves?: boolean; loose?: boolean };

/** Under this, a reading is not told: three directions this near one plane (their volume, each of length 1), a torsion this near flat (its sine) or square (its cosine). */
const TOLD = 0.3;
/** The same of an axis known to be stereogenic: only one all but flat, 6 degrees and less, is not told. */
const TOLD_KNOWN = 0.1;
/** Two neighbours are across a centre from each other from this angle up, 150 degrees. */
const ACROSS = Math.cos((150 * Math.PI) / 180);
/** The elements of whose atoms of three bonds the pyramid keeps its shape at room temperature. */
const KEEPS_PYRAMID: ReadonlySet<string> = new Set(["P", "As", "Sb", "Bi", "S", "Se", "Te"]);
/** How many places are tried before the search is given up. */
export const MOST_TRIED = 400_000;
/** The same of the search for the ways a compound's equal atoms can be exchanged, all of it together. */
const MOST_TRIED_EXCHANGES = 2_000_000;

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

/** A geometry as it is matched: each atom's place and what it is, its neighbours with their bonds' orders, in the form identity compares. */
type Graph = { n: number; at: V[]; what: string[]; el: string[]; charge: number[]; map: (number | undefined)[]; near: Map<number, number>[] };

function graphOf(m: Placed): Graph {
  const key = (a: Placed["atoms"][number]) => `${a.el}${a.isotope ? `^${a.isotope}` : ""}${a.radical ? `.${a.radical}` : ""}`;
  const g = endsShared(
    aromaticForm(
      unchargedEnds({
        atoms: m.atoms.map((a) => ({ el: key(a), ...(a.charge ? { charge: a.charge } : {}) })),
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
    // (ends alike on one centre are numbered in that form: their number left off, one is any other)
    what: g.atoms.map((a) => `${endElement(a.el)}|${a.charge ?? 0}`),
    el: m.atoms.map((a) => a.el),
    charge: g.atoms.map((a) => a.charge ?? 0),
    map: m.atoms.map((a) => a.map || undefined),
    near,
  };
}

/** Whether two neighbours of a centre are across it from each other in `g`. */
const isAcross = (g: Graph, c: number, a: number, b: number) => dot(unit(less(g.at[a], g.at[c])), unit(less(g.at[b], g.at[c]))) <= ACROSS;

/** What `kind` reads of `atoms` in `g`: yes, no, or not told. Two neighbours are not across from each other where one of them is from another; where neither is from any - four round a metal, twisted out of their plane - it is not told. */
function told(g: Graph, kind: Kind, atoms: readonly number[], least?: number): boolean | null {
  if (kind !== "across") return read(kind, atoms.map((a) => g.at[a]), least);
  const [c, a, b] = atoms;
  if (isAcross(g, c, a, b)) return true;
  for (const x of g.near[c].keys()) if ((x !== a && isAcross(g, c, a, x)) || (x !== b && isAcross(g, c, b, x))) return false;
  return null;
}

/** What turning about bonds never changes in `g` (the file's header), as its places tell it. */
function heldIn(g: Graph, known: Known): Held[] {
  const out: Held[] = [];
  const add = (kind: Kind, atoms: readonly number[], how: Pick<Held, "told" | "moves" | "loose"> = {}) => {
    const is = told(g, kind, atoms, how.told);
    if (is != null) out.push({ kind, atoms, is, ...how });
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
        : // (and four round a metal: not across from each other here, flat or twisted the other way in another)
          (g.el[c] === "N" && ns.some((x) => g.el[x] === "H")) || (isMetal && ns.length === 4 && !acrossIt)
          ? { loose: true }
          : {};
    if (acrossIt) for (const p of pairs) add("across", p, how);
    // (an atom of three: a pyramid that keeps its shape, one its configuration is known of, or a carbon whose hydrogen is not there)
    if (ns.length === 3 && !isMetal && !KEEPS_PYRAMID.has(g.el[c]) && !centres.has(c) && !(g.el[c] === "C" && single && !g.charge[c] && !g.what[c].includes("."))) return;
    for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) for (let k = j + 1; k < ns.length; k++) add("round", [c, ns[i], ns[j], ns[k]], how);
  });
  // (double bonds, and runs of them: two groups' side of an odd run, which way an even one's ends are turned)
  const bonds = g.near.flatMap((near, a) => [...near].flatMap(([b, order]) => (a < b ? [{ a, b, order }] : [])));
  const runs = runsOf({ atoms: g.el.map((el, i) => ({ el, charge: g.charge[i] })), bonds });
  const across = (kind: Kind, a: number, toB: number, b: number, toA: number, how?: Pick<Held, "told" | "loose">) => {
    for (const x of g.near[a].keys()) for (const y of g.near[b].keys()) if (x !== toB && y !== toA && x !== y) add(kind, [x, a, b, y], how);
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
  return out;
}

/**
 * Each atom's class, by what it is and what it is bonded to, out to where
 * nothing more tells two apart: the first graph's, and how another's are
 * numbered the same - none, where it has an atom of no class of the first's,
 * or not as many of each.
 */
function classesOf(f: Graph): { mine: number[]; of: (o: Graph) => number[] | null } {
  const own = (g: Graph) => g.what.map((w, i) => `${w}|${g.near[i].size}`);
  const further = (g: Graph, was: readonly number[]) =>
    g.near.map((near, i) => {
      const around = Array.from(near, ([x, order]) => `${order}:${was[x]}`);
      return `${was[i]}|${around.sort().join(",")}`;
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
 * One whose atoms are in that order already, by their bonds, keeps it where
 * no order stands alike - and at a centre whose neighbours change places by
 * themselves, or where identity counts no configuration.
 */
export function orderedAs(first: Placed, known: Known = {}): (other: Placed) => Ordered {
  const f = graphOf(first);
  const held = heldIn(f, known);
  const firm = held.filter((h) => !h.loose);
  const settled = firm.filter((h) => !h.moves);
  const places = aboutCentre(f.at.flat());
  let ready: Ready | null = null;
  return (other) => {
    const own = first.atoms.map((_, i) => i);
    const same = inOneOrder(first, other);
    // (its places alone are read, before anything is matched)
    if (same) {
      const o = { ...f, at: other.atoms.map((a): V => [a.x, a.y, a.z]) };
      if (standsAs(o, settled, own)) return { order: own };
    }
    ready ??= readyOf(f);
    const o = graphOf(other);
    const theirs = f.n === o.n ? ready.classes.of(o) : null;
    if (!theirs) return same ? { order: own } : { why: f.n === o.n ? UNLIKE : `it has ${o.n} atoms and the first ${f.n}` };
    const by = (hs: readonly Held[], rank?: Rank) => {
      const found = search(ready!, o, theirs, hs, { rank });
      return "why" in found ? found : nearest(ready!, o, theirs, hs, found.order, places, same);
    };
    if (same) {
      // (each atom at its own place but where it cannot be: only what stands otherwise is moved)
      const found = by(settled, (a, x) => (a === x ? 0 : 1));
      return "why" in found ? { order: own } : found;
    }
    const found = by(held);
    if ("why" in found && firm.length < held.length) {
      const without = by(firm);
      if (!("why" in without)) return without;
    }
    return found;
  };
}

const UNLIKE = "its atoms are not bonded as the first's are";

/** Whether `o`, its atoms in `order`, stands as each of `held` says, where it is told there. */
function standsAs(o: Graph, held: readonly Held[], order: readonly number[]): boolean {
  return held.every((h) => (told(o, h.kind, h.atoms.map((a) => order[a]), h.told) ?? h.is) === h.is);
}

/** The first geometry made ready to be matched: its atoms' classes, the walk its atoms are placed along, each atom's place in it, and the exchanges of its equal atoms found so far, by what holds them. */
type Ready = { f: Graph; classes: ReturnType<typeof classesOf>; atoms: number[]; from: number[]; level: number[]; exchanges: Map<string, Exchanges> };

function readyOf(f: Graph): Ready {
  const classes = classesOf(f);
  const { atoms, from } = walkOf(f, classes.mine);
  const level = new Array<number>(f.n);
  atoms.forEach((a, k) => (level[a] = k));
  return { f, classes, atoms, from, level, exchanges: new Map() };
}

/**
 * `order`, one way `o`'s atoms are the first's, with equal atoms exchanged
 * so that it lies nearest the first (./equalAtoms). What is exchanged is
 * what the readings told in `o` leave free; never an atom matched by its
 * atom-map number, nor, of an entry listed as the first already (`same`),
 * one that is at its place.
 */
function nearest(r: Ready, o: Graph, theirs: readonly number[], held: readonly Held[], order: number[], places: ReturnType<typeof aboutCentre>, same: boolean): Ordered {
  const { f } = r;
  const fixed = order.flatMap((x, a) => ((same ? x === a : f.map[a] != null && o.map[x] === f.map[a]) ? [a] : []));
  const telling = held.filter((h) => told(o, h.kind, h.atoms.map((a) => order[a]), h.told) != null);
  const key = `${telling.length === held.length ? held.length : telling.map((h) => `${h.kind} ${h.atoms}`).join(";")}|${fixed}`;
  const ways = r.exchanges.get(key) ?? r.exchanges.set(key, exchangesOf(r, telling, new Set(fixed))).get(key)!;
  if (!ways.whole.length && !ways.groups.length && ways.every) return { order };
  const theirPlaces = aboutCentre(o.at.flat());
  const stands = (by: readonly number[]) => standsAs(o, held, by);
  let best = nearestOf(places, theirPlaces, order, ways, stands);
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
        const found = search(r, o, theirs, held, { rank: far });
        if ("why" in found) break;
        const here = nearestOf(places, theirPlaces, found.order, ways, stands);
        if (here.every || here.off < best.off - 1e-6) best = here;
        if (here.off >= off - 1e-6) break;
        off = here.off;
        turn = laid(places, theirPlaces, here.order).turn;
      }
    }
  }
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
 * other (a chain of stabilisers).
 */
function exchangesOf(r: Ready, held: readonly Held[], fixed: ReadonlySet<number>): Exchanges {
  const { f, classes, atoms, from } = r;
  const levels: Ways[] = [];
  const left = { tries: MOST_TRIED_EXCHANGES };
  let every = true;
  const own = f.at.map((_, i) => i);
  const rank: Rank = (a, x) => (a === x ? 0 : 1);
  for (let k = 0; k < f.n; k++) {
    const a = atoms[k];
    if (fixed.has(a)) continue;
    const others = (from[k] < 0 ? own : [...f.near[atoms[from[k]]].keys()]).filter((x) => x !== a && classes.mine[x] === classes.mine[a] && r.level[x] > k && !fixed.has(x));
    const ways: number[][] = [];
    for (const x of others) {
      const found = search(r, f, classes.mine, held, { rank, fixed, start: { level: k, as: x }, left });
      if (!("why" in found)) ways.push(found.order);
      else if (left.tries <= 0) every = false;
    }
    if (ways.length) levels.push([own, ...ways]);
  }
  return exchangesFrom(levels, every);
}

/** How soon the other's atom `x` is tried as the first's atom `a`: the least first. */
type Rank = (a: number, x: number) => number;

/**
 * An order of `o`'s atoms bonded as the first's and standing as `held`
 * says: the first found, or why there is none. `rank`: which is tried
 * first; without it, as listed - but one with the atom's atom-map number
 * before any. `fixed`: atoms that are themselves. `start`: every atom of the
 * walk before `level` is itself, and the one there `as`. `left`: the tries
 * left, for several searches together.
 */
function search(r: Ready, o: Graph, theirs: readonly number[], held: readonly Held[], how: { rank?: Rank; fixed?: ReadonlySet<number>; start?: { level: number; as: number }; left?: { tries: number } }): { order: number[] } | { why: string } {
  const { f, atoms, from, level } = r;
  const mine = r.classes.mine;
  const { rank, fixed, start } = how;
  const alike = new Map<number, number[]>();
  theirs.forEach((c, i) => (alike.get(c) ?? alike.set(c, []).get(c)!).push(i));
  // (each reading asked once the last of its atoms is placed)
  const asked: Held[][] = atoms.map(() => []);
  for (const h of held) asked[Math.max(...h.atoms.map((a) => level[a]))].push(h);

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
    else {
      const p = atoms[from[k]];
      const order = f.near[p].get(a);
      for (const [x, ord] of o.near[is[p]]) if (ord === order && theirs[x] === mine[a] && by[x] < 0) near.push(x);
    }
    if (near.length < 2) return near;
    const unnamed = (x: number) => (f.map[a] != null && o.map[x] === f.map[a] ? 0 : 1);
    return near
      .map((x) => ({ x, unnamed: rank ? 0 : unnamed(x), rank: rank ? rank(a, x) : 0 }))
      .sort((s, t) => s.unnamed - t.unnamed || s.rank - t.rank || s.x - t.x)
      .map((s) => s.x);
  };
  /** Where `x` cannot be the first's atom at place `k`: the places it stands in the way of; none where it can. */
  const clashes = (k: number, x: number): number[] | null => {
    if (by[x] >= 0) return [by[x]];
    const a = atoms[k];
    for (const [y, order] of f.near[a]) if (is[y] >= 0 && o.near[x].get(is[y]) !== order) return [level[y]];
    for (const y of o.near[x].keys()) if (by[y] >= 0 && !f.near[a].has(atoms[by[y]])) return [by[y]];
    for (const h of asked[k]) {
      const said = told(o, h.kind, h.atoms.map((b) => (b === a ? x : is[b])), h.told);
      if (said != null && said !== h.is) return h.atoms.filter((b) => b !== a).map((b) => level[b]);
    }
    return null;
  };

  const tries: (readonly number[])[] = [];
  const next: number[] = [];
  const inTheWay: Set<number>[] = [];
  const open = (k: number) => {
    tries[k] = candidates(k);
    next[k] = 0;
    // (those not among them for being placed already stand in the way too)
    inTheWay[k] = new Set(from[k] < 0 ? [] : [from[k]]);
    const [a, p] = [atoms[k], from[k] < 0 ? -1 : atoms[from[k]]];
    for (const x of p < 0 ? alike.get(mine[a])! : o.near[is[p]].keys()) if (by[x] >= 0 && theirs[x] === mine[a]) inTheWay[k].add(by[x]);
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
  while (k < f.n) {
    let placed = false;
    while (next[k] < tries[k].length && !placed) {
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
    // (none fits: back to the last atom in the way, those between taken up again)
    const back = Math.max(-1, ...inTheWay[k]);
    if (back < first) return { why: stands ? "no way to match its atoms with the first's keeps every centre and double bond as the first has them" : UNLIKE };
    for (const l of inTheWay[k]) if (l !== back) inTheWay[back].add(l);
    for (let l = k - 1; l >= back; l--) {
      by[is[atoms[l]]] = -1;
      is[atoms[l]] = -1;
    }
    k = back;
  }
  return { order: is };
}
