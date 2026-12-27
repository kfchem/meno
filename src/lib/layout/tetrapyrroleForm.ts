/**
 * A tetrapyrrole's double bonds written in one form before it is laid out (docs/LAYOUT-2D.md, *Rings of rings*): a haem's can be written in
 * twelve - which bonds of the ring are the double ones, and on which two of its four N, where a metal holds them - and the texts and files
 * a chemist meets have now one, now another. They are one compound and get one drawing, so what the layout reads is one form whichever is
 * given: that whose atoms, by the ranks they have with those bonds alike, are paired first with first. The drawing keeps the bonds as given.
 */
import { AROMATIC_BOND } from "../chem/perception/kekule";
import { metal as anyMetal } from "../chem/perception/elements";
import { canonicalRanks, symmetryOrbits } from "../chem/perception/symmetry";
import { key, perceive, type LayoutInput } from "./perceive";
import { tetrapyrrolesOf } from "./tetrapyrrole";

/** The most steps the pairing of a ring's atoms may take: past it, the bonds stay as given. */
const PAIRING_STEPS = 20_000;

/** The most ways of laying a ring onto itself looked at: a porphine's are eight, two of them face to face 128. */
const WAYS = 1024;

/**
 * `form`, `input` with the double bonds of every tetrapyrrole's rings in the one form of them (above), and nothing said of a side of them, which
 * the square settles: `input` itself where it has none. `ways`: each way the molecule goes onto itself with those bonds alike, atom to atom, the
 * one that leaves all as it is first; a porphine's ring can be turned and turned over, a haem b's cannot.
 */
export function tetrapyrrolesInOneForm(input: LayoutInput): { form: LayoutInput; ways: number[][] } {
  const asIs = { form: input, ways: [input.atoms.map((_, i) => i)] };
  // (four N, each between two carbons at least: what most molecules have not)
  const near = input.atoms.map(() => [] as number[]);
  for (const { a, b } of input.bonds) {
    near[a].push(b);
    near[b].push(a);
  }
  const between = input.atoms.flatMap(({ el }, i) => (el === "N" && near[i].filter((v) => input.atoms[v].el === "C").length === 2 ? [i] : []));
  if (between.length < 4) return asIs;
  // the ring as it is without what its N hold: a metal, or a silicon or a phosphorus on all four
  const held = new Set(input.atoms.flatMap(({ el }, i) => (anyMetal.has(el) || near[i].filter((v) => between.includes(v)).length >= 4 ? [i] : [])));
  const bare = input.bonds.filter(({ a, b }) => !held.has(a) && !held.has(b));
  const mol = perceive({ atoms: input.atoms.map(({ el }) => ({ el })), bonds: bare.map(({ a, b, order }) => ({ a, b, order })) });
  const found = tetrapyrrolesOf(mol);
  if (!found.length) return asIs;

  // the bonds that can be written either way: those of its ring system between two atoms that each have a double bond in it now, or are an N with no H
  const systems = new Set(found.map(({ ring }) => mol.systemOf[ring[0]]));
  const open = new Set(found.flatMap(({ ns }) => ns).filter((n) => !input.atoms[n].hs && mol.neighbours[n].length === 2));
  const inSystem = (b: { a: number; b: number }) => mol.ringBonds.has(key(b.a, b.b)) && systems.has(mol.systemOf[b.a]) && !held.has(b.a) && !held.has(b.b);
  const double = input.bonds.filter((b) => b.order === 2 && inSystem(b));
  const paired = new Set([...double.flatMap(({ a, b }) => [a, b]), ...open]);
  const either = (b: { a: number; b: number }) => inSystem(b) && paired.has(b.a) && paired.has(b.b);
  if (input.bonds.some((b) => either(b) && b.order !== 1 && b.order !== 2)) return asIs;

  const atoms = input.atoms.map((a, i) => {
    if (!open.has(i)) return a;
    const { charge: _charge, ...rest } = a;
    return { ...rest, hs: 0 };
  });
  const bondsAlike = { ...input, atoms, bonds: input.bonds.map((b) => (either(b) ? { a: b.a, b: b.b, order: AROMATIC_BOND } : b)) };
  const rank = canonicalRanks(bondsAlike);
  const byRank = (p: number, q: number) => rank[p] - rank[q];
  const mates = new Map([...paired].map((a) => [a, [] as number[]]));
  for (const b of input.bonds) {
    if (!either(b)) continue;
    mates.get(b.a)!.push(b.b);
    mates.get(b.b)!.push(b.a);
  }
  for (const list of mates.values()) list.sort(byRank);
  const mate = pairedInOrder([...paired].sort(byRank), mates, open, paired.size - 2 * double.length);
  if (!mate) return asIs;
  const bonds = input.bonds.map((b) => {
    if (!either(b)) return b;
    const { stereo: _side, ...rest } = b;
    return { ...rest, order: mate.get(b.a) === b.b ? 2 : 1 };
  });
  return { form: { ...input, atoms, bonds }, ways: waysOnto(asIs.ways[0], symmetryOrbits(bondsAlike).automorphisms, [...paired]) };
}

/** Every way that `symmetries`, one after another, take the atoms, from `as` they are: one for each way they take `ring`'s. */
function waysOnto(as: number[], symmetries: readonly number[][], ring: readonly number[]): number[][] {
  const ways = [as];
  const met = new Set([ring.map((a) => as[a]).join()]);
  for (const way of ways) {
    for (const symmetry of symmetries) {
      const next = way.map((a) => symmetry[a]);
      const goes = ring.map((a) => next[a]).join();
      if (met.has(goes) || ways.length >= WAYS) continue;
      met.add(goes);
      ways.push(next);
    }
  }
  return ways;
}

/**
 * The places `to` in the molecule's own order for the atoms of `input`, whose `form` and `ways` onto itself are given: of the ways, the one that
 * writes the bonds and charges as `input` has them first. All give the ring one place on the page; which of its bonds are drawn double is then
 * the same whatever order the atoms came in.
 */
export function placesAsGiven(input: LayoutInput, ways: readonly number[][], to: readonly number[]): number[] {
  const written = (way: readonly number[]) => {
    const at = way.map((a) => to[a]);
    const doubles = input.bonds.filter((b) => b.order === 2).map((b) => [at[b.a], at[b.b]].sort((p, q) => p - q).map((p) => String(p).padStart(4, "0")).join("="));
    const charges = input.atoms.flatMap((a, i) => (a.charge ? [`${String(at[i]).padStart(4, "0")}:${a.charge}`] : []));
    return { at, text: [...doubles.sort(), ...charges.sort()].join() };
  };
  return ways.map(written).reduce((p, q) => (q.text < p.text ? q : p)).at;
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
