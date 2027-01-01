/**
 * A structure's double bonds in one form before it is laid out (docs/LAYOUT-2D.md, *One drawing however the double bonds are written*). The
 * double bonds of an aromatic ring can be written on either three of its bonds, a naphthalene's in three ways, a haem's in twelve, and the
 * texts and files a chemist meets have now one, now another. They are one compound and get one drawing: what the layout reads is one form
 * whichever is given - that whose atoms, by the ranks they have with those bonds alike, are paired first with first. The drawing keeps the
 * bonds as given; only the places do not follow them.
 *
 * Which bonds those are is the core's to say (chem/perception/aromatic `aromaticForm`: a bond on a ring of single and double bonds in turn),
 * of a ring of seven atoms or fewer. In a larger one - an annulene, a cyclooctatetraene, the bridge of a phane - a double bond has a cis
 * and a trans, which is drawn, and it stays where it is given. A tetrapyrrole's are ./tetrapyrroleForm's.
 */
import { aromaticForm } from "../chem/perception/aromatic";
import { AROMATIC_BOND } from "../chem/perception/kekule";
import { SMALL_RING, smallestRings } from "../chem/perception/rings";
import { canonicalRanks, canonicalSearched, reordered, walkOrder } from "./canonical";
import { key, type LayoutInput } from "./perceive";
import { tetrapyrroleBonds } from "./tetrapyrroleForm";

type LayoutBond = LayoutInput["bonds"][number];

/** The most steps the pairing of a ring system's atoms may take: past it, the bonds stay as given. */
const PAIRING_STEPS = 20_000;
/** And the most steps atoms alike are put in their places in: past it, which of them stands where is as found first. */
const PLACING_STEPS = 20_000;

/**
 * `input` in the molecule's own order, the double bonds that can be written either way in the one form of them, and nothing said of a side of
 * them: `own`, the same whichever form `input` was in and whatever order its atoms came in; and `to`, each atom's place in it. Of atoms
 * alike but for those bonds - a phenyl's two ortho carbons - each goes to the place where `own` has its bonds as `input` has them, and where
 * the form of `input` is another, by the molecule's own order as it was given: so which bonds of the drawing are double is the same in any
 * order of the atoms too.
 */
export function inOneForm(input: LayoutInput): { own: LayoutInput; to: number[] } {
  const given = walkOrder(input, canonicalRanks(input));
  const asGiven = () => ({ own: reordered(input, given), to: given });
  const found = eitherWay(input);
  if (!found) return asGiven();
  const { either, open, joining } = found;
  const atoms = input.atoms.map((a, i) => {
    if (!open.has(i)) return a;
    const { charge: _charge, ...rest } = a;
    return { ...rest, hs: 0 };
  });
  const written = (order: (b: LayoutBond) => number): LayoutInput => ({
    ...input,
    atoms,
    bonds: input.bonds.map((b) => {
      if (!either.has(b)) return b;
      const { stereo: _side, ...rest } = b;
      return { ...rest, order: order(b) };
    }),
  });

  // the molecule with those bonds alike, in its own order: one for every form and every order of the atoms, and all that follows is worked
  // out by the places in it
  const alike = written(() => AROMATIC_BOND);
  const { ranks, automorphisms } = canonicalSearched(alike);
  const place = walkOrder(alike, ranks);
  const plain = reordered(alike, place);
  const mate = pairedOff(either, open, joining, ranks);
  if (!mate) return asGiven();
  const pairs = new Set([...mate].map(([a, b]) => key(place[a], place[b])));
  const form = { ...plain, bonds: plain.bonds.map((b) => (b.order === AROMATIC_BOND ? { ...b, order: pairs.has(key(b.a, b.b)) ? 2 : 1 } : b)) };
  const on = walkOrder(form, canonicalRanks(form));
  const own = reordered(form, on);

  const text = (g: LayoutInput) => JSON.stringify(g);
  const asWritten = written((b) => b.order);
  if (text(reordered(asWritten, given)) === text(own)) return { own, to: given };
  const alikeOnes = automorphisms.length ? placesInOrder(asWritten, orbitsOf(ranks, automorphisms), place, form, given) : null;
  return { own, to: (alikeOnes && text(reordered(alike, alikeOnes)) === text(plain) ? alikeOnes : place).map((p) => on[p]) };
}

/**
 * The atoms of `input` in the places of `form`, the same molecule in its own order with its double bonds in one form (`place`: each atom's
 * place there as found first; `orbit`: which atoms are alike), put there anew: place by place, of the atoms alike that can stand in it with
 * their bonds to those placed, the one whose bonds there are written as `form` has them, or else the first in the order `given`. Null where
 * none is found within `PLACING_STEPS`.
 */
function placesInOrder(input: LayoutInput, orbit: readonly number[], place: readonly number[], form: LayoutInput, given: readonly number[]): number[] | null {
  const n = place.length;
  const near = input.atoms.map(() => new Map<number, number>());
  for (const { a, b, order } of input.bonds) {
    near[a].set(b, order);
    near[b].set(a, order);
  }
  // (each place's bonds to places before it)
  const before: { to: number; order: number }[][] = place.map(() => []);
  for (const { a, b, order } of form.bonds) before[Math.max(a, b)].push({ to: Math.min(a, b), order });
  const orbitAt = new Array<number>(n);
  place.forEach((p, a) => (orbitAt[p] = orbit[a]));
  const inOrder = place.map((_, a) => a).sort((p, q) => given[p] - given[q]);
  const atom: number[] = [];
  const to = new Array<number>(n).fill(-1);
  let steps = 0;
  const go = (p: number): boolean => {
    if (p === n) return true;
    if (++steps > PLACING_STEPS) return false;
    const bonds = before[p];
    const from = bonds.length ? [...near[atom[bonds[0].to]].keys()] : inOrder;
    const can = from.filter((a) => to[a] < 0 && orbit[a] === orbitAt[p] && bonds.every((b) => near[a].has(atom[b.to])) && [...near[a].keys()].filter((b) => to[b] >= 0).length === bonds.length);
    const otherwise = (a: number) => bonds.filter((b) => near[a].get(atom[b.to]) !== b.order).length;
    for (const a of can.length > 1 ? can.sort((p, q) => otherwise(p) - otherwise(q) || given[p] - given[q]) : can) {
      [atom[p], to[a]] = [a, p];
      if (go(p + 1)) return true;
      to[a] = -1;
    }
    return false;
  };
  return go(0) ? to : null;
}

/**
 * The bonds of `input` that can be written single or double - each between two atoms that have a double bond among them, or are an N of a
 * tetrapyrrole that may (`open`) -, and those of them such a ring shares with a small ring that is not one (`joining`); or null where there
 * are none.
 */
function eitherWay(input: LayoutInput): { either: ReadonlySet<LayoutBond>; open: ReadonlySet<number>; joining: ReadonlySet<LayoutBond> } | null {
  if (!input.bonds.some((b) => b.order === 2)) return null;
  const found = tetrapyrroleBonds(input);
  const pyrroles = found && input.bonds.some((b) => found.inSystem(b) && b.order !== 1 && b.order !== 2) ? null : found;
  const inPyrroles = (b: LayoutBond) => !!pyrroles?.inSystem(b);
  const asForm = aromaticForm(input);
  const turns = asForm === input ? [] : input.bonds.filter((b, i) => asForm.bonds[i].order === AROMATIC_BOND && b.order !== AROMATIC_BOND && !inPyrroles(b));
  const rings = turns.length ? smallestRings(input.atoms.length, input.bonds.map((b) => [b.a, b.b] as const)) : [];
  const bondsOf = (r: readonly number[]) => r.map((a, k) => key(a, r[(k + 1) % r.length]));
  const small = new Set(rings.flatMap((r) => (r.length <= SMALL_RING ? bondsOf(r) : [])));
  const ofRings = [...turns.filter((b) => small.has(key(b.a, b.b))), ...(pyrroles ? input.bonds.filter(inPyrroles) : [])];
  const open = new Set(pyrroles?.open);
  const paired = new Set([...ofRings.flatMap((b) => (b.order === 2 ? [b.a, b.b] : [])), ...open]);
  const both = ofRings.filter((b) => paired.has(b.a) && paired.has(b.b));
  if (!both.length) return null;
  const same = turnedOverAlike(input, both, rings);
  const either = new Set(both.filter((b) => !same.has(key(b.a, b.b))));
  if (!either.size) return null;
  const turning = new Set([...either].map((b) => key(b.a, b.b)));
  const joining = new Set(rings.flatMap((r) => (r.length > SMALL_RING ? [] : bondsOf(r).filter((k, i, all) => turning.has(k) && !turning.has(all[(i + 1) % r.length]) && !turning.has(all[(i + r.length - 1) % r.length])))));
  return { either, open, joining: new Set([...either].filter((b) => joining.has(key(b.a, b.b)))) };
}

/**
 * The bonds, of `both`, of each ring that is itself with its double bonds written the other way, turned over in a line through two atoms of
 * it: a phenyl, a para ring - what is either side of that line alike and bonded to nothing else. Most aromatic rings are such, and nothing
 * need be asked of them.
 */
function turnedOverAlike(input: LayoutInput, both: readonly LayoutBond[], rings: readonly (readonly number[])[]): ReadonlySet<string> {
  const count = (bonds: readonly LayoutBond[]) => {
    const n = input.atoms.map(() => 0);
    for (const { a, b } of bonds) {
      n[a]++;
      n[b]++;
    }
    return n;
  };
  const [bonded, turning] = [count(input.bonds), count(both)];
  // (nor an atom something else is said of by its number)
  const named = new Set([
    ...[...(input.axes ?? []), ...(input.cumulated ?? [])].flatMap((x) => [...x.atoms, ...x.refs]),
    ...(input.arrangements ?? []).flatMap((x) => x.pairs.flat()),
    ...(input.faces ?? []).flatMap((f) => f.ring),
    ...input.atoms.flatMap((a) => a.pi ?? []),
  ]);
  const plain = (a: number) => (bonded[a] === 2 && !named.has(a) ? JSON.stringify(input.atoms[a]) : null);
  return new Set(
    rings.flatMap((r) => {
      const n = r.length;
      const what = r.map(plain);
      // (how far from the line's one end the atoms either side of it are)
      const either = r.slice(1, n / 2).map((_, k) => k + 1);
      const over = n % 2 === 0 && r.every((a) => turning[a] === 2) && r.some((_, i) => either.every((k) => what[(i + k) % n] !== null && what[(i + k) % n] === what[(i + n - k) % n]));
      return over ? r.map((a, k) => key(a, r[(k + 1) % n])) : [];
    }),
  );
}

/**
 * The atoms of the bonds `either`, each paired with one it is bonded to by one of them, system by system: the first by their ranks with the
 * first it can have. As many of `open` go without as do now. None by a bond of `joining` where that can be: a ring a benzene ring is fused
 * to is then read by the shape its solid gives it - triptycene's three are boats, and its cage is drawn as one -, not as flat, as a ring
 * with a double bond of its own is. Null where a system has no way within its steps.
 */
function pairedOff(either: ReadonlySet<LayoutBond>, open: ReadonlySet<number>, joining: ReadonlySet<LayoutBond>, ranks: readonly number[]): Map<number, number> | null {
  const byRank = (p: number, q: number) => ranks[p] - ranks[q];
  const mates = new Map<number, number[]>();
  const doubled = new Set<number>();
  for (const b of either) {
    mates.set(b.a, [...(mates.get(b.a) ?? []), b.b]);
    mates.set(b.b, [...(mates.get(b.b) ?? []), b.a]);
    if (b.order === 2) doubled.add(b.a).add(b.b);
  }
  for (const list of mates.values()) list.sort(byRank);
  const shared = new Set([...joining].flatMap((b) => [`${b.a}>${b.b}`, `${b.b}>${b.a}`]));
  const apart = new Map([...mates].map(([a, list]) => [a, list.filter((b) => !shared.has(`${a}>${b}`))]));
  const mate = new Map<number, number>();
  const met = new Set<number>();
  for (const from of mates.keys()) {
    if (met.has(from)) continue;
    met.add(from);
    const system = [from];
    for (const a of system) for (const b of mates.get(a)!) if (!met.has(b)) {
      met.add(b);
      system.push(b);
    }
    system.sort(byRank);
    const without = system.filter((a) => !doubled.has(a)).length;
    const own = (system.every((a) => apart.get(a)!.length || open.has(a)) ? pairedInOrder(system, apart, open, without) : null) ?? pairedInOrder(system, mates, open, without);
    if (!own) return null;
    for (const [a, b] of own) mate.set(a, b);
  }
  return mate;
}

/** Each of `atoms` paired with one of its `mates`, `left` of those that may go without (`open`) left out: the first with the first it can have, each in the order given. Null where there is no way. */
function pairedInOrder(atoms: readonly number[], mates: ReadonlyMap<number, readonly number[]>, open: ReadonlySet<number>, left: number): Map<number, number> | null {
  const mate = new Map<number, number>();
  const out = new Set<number>();
  let steps = 0;
  const go = (from: number, spare: number): boolean => {
    let i = from;
    while (i < atoms.length && (mate.has(atoms[i]) || out.has(atoms[i]))) i++;
    if (i === atoms.length) return spare === 0;
    if (++steps > PAIRING_STEPS) return false;
    const a = atoms[i];
    for (const b of mates.get(a)!) {
      if (mate.has(b) || out.has(b)) continue;
      mate.set(a, b).set(b, a);
      if (go(i + 1, spare)) return true;
      mate.delete(a);
      mate.delete(b);
    }
    if (!spare || !open.has(a)) return false;
    out.add(a);
    if (go(i + 1, spare - 1)) return true;
    out.delete(a);
    return false;
  };
  return go(0, left) ? mate : null;
}

/** Each atom's orbit under `automorphisms`: the least rank among the atoms they take it onto. */
function orbitsOf(ranks: readonly number[], automorphisms: readonly (readonly number[])[]): number[] {
  const root = ranks.map((_, a) => a);
  const find = (a: number): number => (root[a] === a ? a : (root[a] = find(root[a])));
  for (const g of automorphisms) g.forEach((b, a) => (root[find(a)] = find(b)));
  const least = new Map<number, number>();
  ranks.forEach((r, a) => least.set(find(a), Math.min(least.get(find(a)) ?? Infinity, r)));
  return ranks.map((_, a) => least.get(find(a))!);
}
