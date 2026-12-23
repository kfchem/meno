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
 * - **Which of several**: orders alike by both differ by a turn about a bond
 *   - a methyl's by a third of a turn, a phenyl's by a half - and are all
 *   right; of a group's atoms the nearest to where the first geometry has
 *   them, by their torsion, is tried first (and before that, an atom with
 *   the same atom-map number).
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
 * phenyls, twenty methyls - is not tried again and again.
 */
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

/** The other geometry's atoms in the first's order - `order[i]` its atom that is atom `i` there - or why there is none. */
export type Ordered = { order: number[] } | { why: string };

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
/** Two neighbours are across a centre from 150 degrees up, and not across it under 125: between, not told. */
const ACROSS = { yes: Math.cos((150 * Math.PI) / 180), no: Math.cos((125 * Math.PI) / 180) };
/** The elements of whose atoms of three bonds the pyramid keeps its shape at room temperature. */
const KEEPS_PYRAMID: ReadonlySet<string> = new Set(["P", "As", "Sb", "Bi", "S", "Se", "Te"]);
/** How many of the atoms the first one placed can be are each followed to an order, for the nearest of them to be taken. */
const STARTS = 8;
/** How many places are tried before the search is given up. */
export const MOST_TRIED = 400_000;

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

/** What `kind` reads at places `p`: yes, no, or not told - where what is read is under `least`. */
function read(kind: Kind, p: readonly V[], least = TOLD): boolean | null {
  if (kind === "round") {
    const [u, v, w] = [1, 2, 3].map((i) => unit(less(p[i], p[0])));
    const volume = dot(u, cross(v, w));
    return Math.abs(volume) < least ? null : volume > 0;
  }
  if (kind === "across") {
    const cos = dot(unit(less(p[1], p[0])), unit(less(p[2], p[0])));
    return cos <= ACROSS.yes ? true : cos >= ACROSS.no ? false : null;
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

/** What turning about bonds never changes in `g` (the file's header), as its places tell it. */
function heldIn(g: Graph, known: Known): Held[] {
  const out: Held[] = [];
  const add = (kind: Kind, atoms: readonly number[], how: Pick<Held, "told" | "moves" | "loose"> = {}) => {
    const is = read(kind, atoms.map((a) => g.at[a]), how.told);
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
    const acrossIt = pairs.some((p) => read("across", p.map((a) => g.at[a])));
    const how = centres.has(c)
      ? {}
      : ns.length === 5 || ns.length > 6 || (!isMetal && ns.length < 5 && acrossIt)
        ? { moves: true }
        : g.el[c] === "N" && ns.some((x) => g.el[x] === "H")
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

/** Each atom's class in both graphs: by what it is and what it is bonded to, out to where nothing more tells two apart - one number, one class, in either. */
function classesOf(graphs: readonly Graph[]): number[][] {
  let now = graphs.map((g) => g.what.map((w, i) => `${w}|${g.near[i].size}`));
  let count = 0;
  for (;;) {
    const numbers = new Map<string, number>();
    const classes = now.map((c) => c.map((s) => numbers.get(s) ?? numbers.set(s, numbers.size).get(s)!));
    if (numbers.size === count) return classes;
    count = numbers.size;
    now = graphs.map((g, k) =>
      g.near.map(
        (near, i) =>
          `${classes[k][i]}|${[...near]
            .map(([x, order]) => `${order}:${classes[k][x]}`)
            .sort()
            .join(",")}`,
      ),
    );
  }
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
 * it stands alike - but at a centre whose neighbours change places by
 * themselves - and where no order does.
 */
export function orderedAs(first: Placed, known: Known = {}): (other: Placed) => Ordered {
  const f = graphOf(first);
  const held = heldIn(f, known);
  return (other) => {
    const asItIs = () => first.atoms.map((_, i) => i);
    const same = inOneOrder(first, other);
    if (same) {
      const at = other.atoms.map((a): V => [a.x, a.y, a.z]);
      if (held.every((h) => h.moves || (read(h.kind, h.atoms.map((a) => at[a]), h.told) ?? h.is) === h.is)) return { order: asItIs() };
    }
    const o = graphOf(other);
    const found = matched(f, o, held);
    if (!("why" in found)) return found;
    if (same) return { order: asItIs() };
    const firm = held.filter((h) => !h.loose);
    const without = firm.length < held.length ? matched(f, o, firm) : found;
    return "why" in without ? found : without;
  };
}

function matched(f: Graph, o: Graph, held: readonly Held[]): Ordered {
  const unlike = { why: "its atoms are not bonded as the first's are" };
  if (f.n !== o.n) return { why: `it has ${o.n} atoms and the first ${f.n}` };
  const [mine, theirs] = classesOf([f, o]);
  const sorted = (c: readonly number[]) => [...c].sort((a, b) => a - b).join();
  if (sorted(mine) !== sorted(theirs)) return unlike;
  const alike = new Map<number, number[]>();
  theirs.forEach((c, i) => alike.set(c, [...(alike.get(c) ?? []), i]));
  const { atoms, from } = walkOf(f, mine);
  const level = new Array<number>(f.n);
  atoms.forEach((a, k) => (level[a] = k));
  // (each reading asked once the last of its atoms is placed)
  const asked: Held[][] = atoms.map(() => []);
  for (const h of held) asked[Math.max(...h.atoms.map((a) => level[a]))].push(h);

  /** The other's atom placed as each of the first's, and the place in the walk each of the other's was placed at; -1, none. */
  const is = new Array<number>(f.n).fill(-1);
  const by = new Array<number>(f.n).fill(-1);
  const namedAs = (a: number) => (x: number) => (f.map[a] != null && o.map[x] === f.map[a] ? 0 : 1);
  /** What a piece's first atom can be: one with its atom-map number first. */
  const piece = (a: number): number[] => {
    const named = namedAs(a);
    return [...alike.get(mine[a])!].sort((x, y) => named(x) - named(y) || x - y);
  };
  /** What the walk's first atom is tried as (`search`). */
  let starts: readonly number[] = [];
  /** The candidates at place `k`: the likeliest first. */
  const candidates = (k: number): readonly number[] => {
    const a = atoms[k];
    const named = namedAs(a);
    if (from[k] < 0) return k ? piece(a) : starts;
    const p = atoms[from[k]];
    const order = f.near[p].get(a);
    const near = [...o.near[is[p]]].flatMap(([x, ord]) => (ord === order && theirs[x] === mine[a] ? [x] : []));
    if (near.length < 2) return near;
    const off = turnedBy(k);
    return near.map((x) => ({ x, off: off(x) })).sort((s, t) => named(s.x) - named(t.x) || s.off - t.off || s.x - t.x).map((s) => s.x);
  };
  /** How far a candidate at place `k` stands, by its torsion about the bond it was reached along, from where the first geometry has the atom. */
  const turnedBy = (k: number): ((x: number) => number) => {
    const none = () => 0;
    const back = from[from[k]];
    if (back == null || back < 0) return none;
    const [p, q] = [atoms[from[k]], atoms[back]];
    const w = [...f.near[q].keys()].find((x) => x !== p && is[x] >= 0 && torsionOf(f.at[x], f.at[q], f.at[p], f.at[atoms[k]]) != null);
    if (w == null) return none;
    const here = torsionOf(f.at[w], f.at[q], f.at[p], f.at[atoms[k]])!;
    return (x) => {
      const there = torsionOf(o.at[is[w]], o.at[is[q]], o.at[is[p]], o.at[x]);
      return there == null ? 0 : 1 - Math.cos(there - here);
    };
  };
  /** Where `x` cannot be the first's atom at place `k`: the places it stands in the way of; none where it can. */
  const clashes = (k: number, x: number): number[] | null => {
    if (by[x] >= 0) return [by[x]];
    const a = atoms[k];
    for (const [y, order] of f.near[a]) if (is[y] >= 0 && o.near[x].get(is[y]) !== order) return [level[y]];
    for (const y of o.near[x].keys()) if (by[y] >= 0 && !f.near[a].has(atoms[by[y]])) return [by[y]];
    for (const h of asked[k]) {
      const told = read(h.kind, h.atoms.map((b) => o.at[b === a ? x : is[b]]), h.told);
      if (told != null && told !== h.is) return h.atoms.filter((b) => b !== a).map((b) => level[b]);
    }
    return null;
  };

  const tries: (readonly number[])[] = [];
  const next: number[] = [];
  const inTheWay: Set<number>[] = [];
  const open = (k: number) => {
    tries[k] = candidates(k);
    next[k] = 0;
    inTheWay[k] = new Set(from[k] < 0 ? [] : [from[k]]);
  };
  let tried = 0;
  // (whether any order was refused for where its atoms stand, and not for their bonds alone)
  let stands = false;
  /** An order whose first atom is one of `from0`, or why there is none. */
  const search = (from0: readonly number[]): Ordered => {
    starts = from0;
    is.fill(-1);
    by.fill(-1);
    let k = 0;
    if (f.n) open(0);
    while (k < f.n) {
      let placed = false;
      while (next[k] < tries[k].length && !placed) {
        if (++tried > MOST_TRIED) return { why: "there are too many ways to match its atoms with the first's to try them all" };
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
      if (back < 0) return stands ? { why: "no way to match its atoms with the first's keeps every centre and double bond as the first has them" } : unlike;
      for (const l of inTheWay[k]) if (l !== back) inTheWay[back].add(l);
      for (let l = k - 1; l >= back; l--) {
        by[is[atoms[l]]] = -1;
        is[atoms[l]] = -1;
      }
      k = back;
    }
    return { order: [...is] };
  };
  // (a molecule with two ends alike has an order from either: the one whose atoms stand nearest to the first's, each from the others)
  const all = f.n ? piece(atoms[0]) : [];
  if (all.length < 2 || !namedAs(atoms[0])(all[0])) return search(all);
  let best: { order: number[]; off: number } | null = null;
  let none: Ordered = unlike;
  for (const x of all.slice(0, STARTS)) {
    const found = search([x]);
    if ("why" in found) {
      none = found;
      continue;
    }
    const off = apart(f, o, found.order);
    if (!best || off < best.off - 1e-6) best = { order: found.order, off };
    if (off < 1e-6) break;
  }
  return best ? { order: best.order } : all.length > STARTS ? search(all.slice(STARTS)) : none;
}

/** How far `o`, its atoms in `order`, stands from `f`: the squares of how much the distances between their atoms differ, together. */
function apart(f: Graph, o: Graph, order: readonly number[]): number {
  let sum = 0;
  const far = (g: Graph, a: number, b: number) => Math.hypot(g.at[a][0] - g.at[b][0], g.at[a][1] - g.at[b][1], g.at[a][2] - g.at[b][2]);
  for (let i = 0; i < f.n; i++) for (let j = 0; j < i; j++) sum += (far(f, i, j) - far(o, order[i], order[j])) ** 2;
  return sum;
}
