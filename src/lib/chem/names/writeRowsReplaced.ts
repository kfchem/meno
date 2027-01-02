/**
 * Unbranched chains with atoms other than carbon in them, named by replacement: "2,5,8,11-tetraoxatridecane" (P-15.4.3, P-51.4.1). Here they are
 * found, and the principal one chosen with its numbers (P-44.3, P-44.4.1, P-46.1); the words are put together in write.ts.
 */
import type { IdentityInput } from "../identity";
import { CLASS, groupsOf, type Group } from "../perception/locantGroups";
import { PARENT_ELEMENTS, type Naming, type Way } from "../perception/locants";
import type { Near } from "./writeMultiplied";
import { bondsOf } from "./rings";

/** From the most senior on, as they are counted and cited (P-15.4.1.2, P-44.3 (c)). */
const ORDER = ["O", "S", "Se", "Te", "N", "P", "As", "Sb", "Bi", "Si", "Ge", "Sn", "Pb", "B"];
/** What a chain may end on (P-51.4.1.4). */
const ENDS = new Set(["C", ...ORDER.slice(ORDER.indexOf("P"))]);
/** Units of other atoms than carbon a chain has before it is named so (P-51.4.1.1). */
const LEAST = 4;
/** Above this many atoms outside rings no chain is looked for. */
const MOST = 160;

/**
 * How many units of other atoms than carbon a chain has: two alike side by side are one, and so is a row that alternates and ends on the later
 * element, Si-O-Si or S-O-S (P-51.4.1.1, P-21.2.3.1). Null where three alike stand side by side: that is a parent of its own.
 */
export function unitsOf(els: readonly string[]): number | null {
  let units = 0;
  for (let i = 0; i < els.length; units++) {
    if (els[i] === "C") { units--; i++; continue; }
    if (els[i + 1] === els[i]) {
      if (els[i + 2] === els[i]) return null;
      i += 2;
      continue;
    }
    const [a, b] = [els[i], els[i + 1]];
    i++;
    if (b && b !== "C" && a !== "N" && b !== "N" && ORDER.indexOf(a) > ORDER.indexOf(b)) while (els[i] === b && els[i + 1] === a) i += 2;
  }
  return units;
}

const compare = (p: readonly number[], q: readonly number[]): number => {
  for (let i = 0; i < Math.max(p.length, q.length); i++) if (p[i] !== q[i]) return (p[i] ?? -1) - (q[i] ?? -1);
  return 0;
};

/** The chains named by replacement that a structure has, as they are asked for; null where it has none. An atom with a charge is in none of them but with `cations`: then those of S, P and their kin with one bond more are (P-73.4). */
function rowsIn(m: IdentityInput, near: Near, inRing: readonly boolean[], cations = false) {
  const el = (i: number) => m.atoms[i].el;
  // (the charge of a nitrogen is on its amine, whose name has no such chain through it, P-73.4)
  const cation = (i: number) => cations && m.atoms[i].charge === 1 && el(i) !== "C" && el(i) !== "N";
  const usual = (i: number) => (!m.atoms[i].charge || cation(i)) && (m.atoms[i].hs ?? 0) + near[i].reduce((n, b) => n + b.order, 0) === (el(i) === "C" ? 4 : bondsOf(el(i)) + (cation(i) ? 1 : 0));
  const able = m.atoms.map((_, i) => !inRing[i] && (el(i) === "C" || ORDER.includes(el(i))) && usual(i));
  if (able.filter(Boolean).length > MOST || able.filter((a, i) => a && el(i) !== "C").length < LEAST) return null;

  // (a group given by its own atom is on the one beside it)
  const beside = (at: number) => (el(at) === "C" ? [] : near[at].map((n) => n.to));

  /** How early the senior one of these atoms comes, where a ring and a chain are chosen between (P-44.1.2). */
  const senior = (atoms: readonly number[]) => Math.min(...atoms.map((a) => PARENT_ELEMENTS.indexOf(el(a))).map((k) => (k < 0 ? PARENT_ELEMENTS.length : k)));

  /** The best chains (with their numbers) whose atoms are all `may`; with `x` those that have it, its free valence counted in the place of a suffix; with `before` those with an atom senior to that one. `cut` is what the free valence is on. */
  const rows = (may: (i: number) => boolean, x: number | null, groups: readonly Group[], { before = Infinity, cut = -1 } = {}): Way[] => {
    let best: { key: number[]; way: Way }[] = [];
    const weigh = (path: readonly number[], others: number) => {
      // (most of the ways through a large molecule have fewer than the best there is: P-44.3.1)
      if (others < LEAST || others === path.length || (!cations && !groups.length && best.length && others < -best[0].key[1])) return;
      const els = path.map(el);
      const hetero = els.flatMap((e, i) => (e === "C" ? [] : [i + 1]));
      if ((x != null && !path.includes(x)) || (before < Infinity && senior(path) >= before) || (unitsOf(els) ?? 0) < LEAST) return;
      const on = new Set(path);
      const principal = groups.filter((g) => !g.atoms.some((a) => on.has(a) && el(a) !== "C") && (g.carbon != null ? g.carbon === path[0] || g.carbon === path[path.length - 1] : on.has(g.at) || beside(g.at).some((a) => on.has(a))));
      const ending = new Set(principal.flatMap((g) => g.atoms));
      const ends = principal.map((g) => path.findIndex((a) => a === g.carbon || a === g.at || (g.carbon == null && beside(g.at).includes(a))) + 1).sort((p, q) => p - q);
      // (as many cations as can be, and their places where an ending has its own: P-73.7 (a), P-14.4 (d))
      const charged = path.flatMap((a, i) => (cation(a) ? [i + 1] : []));
      const bonds = path.slice(1).map((a, i) => near[a].find((n) => n.to === path[i])!.order);
      const many = bonds.flatMap((o, i) => (o > 1 ? [i + 1] : []));
      const double = bonds.flatMap((o, i) => (o === 2 ? [i + 1] : []));
      const held = path.flatMap((a, i) => near[a].filter((n) => !on.has(n.to) && !ending.has(n.to) && n.to !== cut).map(() => i + 1));
      const key = [
        ...(cations ? [-charged.length] : []), -principal.length, -hetero.length, -path.length, ...ORDER.map((e) => -els.filter((o) => o === e).length), -many.length, -double.length,
        ...hetero, ...ORDER.flatMap((e) => els.flatMap((o, i) => (o === e ? [i + 1] : []))), ...(x == null ? [...charged, ...ends] : [path.indexOf(x) + 1]), ...many, ...double, -held.length, ...held,
      ];
      const by = best.length ? compare(key, best[0].key) : -1;
      if (by > 0) return;
      const made = { key, way: { kind: "chain" as const, atoms: [...path], locants: path.map((_, i) => String(i + 1)), principal, replaced: true as const } };
      best = by < 0 ? [made] : [...best, made];
    };
    const on = near.map((b, i) => (may(i) ? b.flatMap((n) => (may(n.to) ? [n.to] : [])) : []));
    // (a group's free valence is on `x`: only what hangs together with it)
    const reached = new Set(x == null ? m.atoms.keys() : [x]);
    if (x != null) for (const i of reached) for (const n of on[i]) reached.add(n);
    if ([...reached].filter((i) => may(i) && el(i) !== "C").length < LEAST) return [];
    const walk = (path: number[], others: number) => {
      const last = path[path.length - 1];
      if (path.length > LEAST && ENDS.has(el(last))) weigh(path, others);
      for (const n of on[last]) if (n !== path[path.length - 2]) { path.push(n); walk(path, others + (el(n) === "C" ? 0 : 1)); path.pop(); }
    };
    for (const i of reached) if (may(i) && ENDS.has(el(i))) walk([i], el(i) === "C" ? 0 : 1);
    return best.map((b) => b.way);
  };
  // (most structures have no such chain anywhere, and nothing more is asked of them)
  return rows((i) => able[i], null, []).length ? { el, able, senior, rows } : null;
}

/** Whether a structure has a chain named by replacement, its ions apart, or with its cations in it. */
export const hasRows = (m: IdentityInput, near: Near, inRing: readonly boolean[], cations = false): boolean => !!rowsIn(m, near, inRing, cations);

/** The units and numbers a name is written from, with the chains named by replacement in their places; null where no such chain is the parent and there is no other. */
export function withRows(m: IdentityInput, near: Near, inRing: readonly boolean[], naming: Naming, cations = false): Naming | null {
  const found = rowsIn(m, near, inRing, cations);
  if (!found) return null;
  const { el, able, senior, rows } = found;
  const all = groupsOf(m.atoms.map((a) => ({ ...a, hs: a.hs ?? 0, charge: a.charge ?? 0 })) as never, m.bonds as never, inRing);
  const first = Math.min(...all.map((g) => g.rank));
  const top = all.filter((g) => g.rank === first);
  // (an acid's or a nitrile's carbon in a substituent is in no chain: it is "carboxy", "cyano")
  const capped = (i: number) => el(i) === "C" && near[i].some((n) => n.order > 1 && el(n.to) !== "C") && (near[i].some((n) => n.order === 3 && el(n.to) === "N") || near[i].filter((n) => el(n.to) !== "C" && n.order === 1).some((n) => near[n.to].length === 1));
  const substituent = (x: number, from: number): Way[] => {
    const own = el(x) === "C" && able[x] && near[x].find((n) => n.to === from)?.order === 1 ? rows((i) => able[i] && i !== from && !capped(i), x, [], { cut: from }) : [];
    return own.length ? own : naming.substituent(x, from);
  };

  if (cations) {
    // (a cation is senior to every group, P-41: those are all said before it)
    const parents = rows((i) => able[i] && !capped(i), null, []);
    return parents.some((w) => w.atoms.some((a) => m.atoms[a].charge)) ? { ...naming, parents, multiplied: false, substituent } : null;
  }

  // (as many groups of the principal class as the other parent has, P-51.4.1.3; the ends of an ester are not built)
  const taken = new Set(top.flatMap((g) => (g.rank === CLASS.amine ? [] : g.atoms.filter((a) => el(a) !== "C"))));
  const other = naming.parents[0];
  const ringed = !other && inRing.some(Boolean);
  const free = (i: number) => able[i] && !taken.has(i) && !(capped(i) && !top.some((g) => g.carbon === i));
  const parents = ringed || top.some((g) => g.away != null) ? [] : rows(free, null, top);
  // (with as many of them the senior atom chooses, a ring before a chain only where they have the same: P-44.1.2, P-52.2.8. Where a chain has it,
  // the parent is the senior one of all chains, P-44.3, though that one has not the atom)
  const ring = other && (other.kind === "ring" || other.kind === "assembly") ? senior(other.principal.length ? other.atoms : [...m.atoms.keys()].filter((i) => inRing[i])) : null;
  const chosen = (way: Way) => ring == null || senior(way.atoms) < ring || (m.atoms.some((_, i) => free(i) && senior([i]) < ring) && rows(free, null, top, { before: ring }).some((w) => w.principal.length === way.principal.length));
  const least = other ? other.principal.length : top.length;
  if (parents.length && (parents[0].principal.length > least || (parents[0].principal.length === least && chosen(parents[0])))) return { ...naming, parents, multiplied: false, substituent };
  return other && !naming.multiplied ? { ...naming, substituent } : null;
}
