/**
 * A structure as a SMARTS sees it (./smarts): what the language leaves to a program, decided once, by Meno's own perception
 * (docs/FILE-IO.md, *SMARTS*).
 *
 * - **Aromatic** is Meno's rule (./perception/aromatic): 4n + 2 pi electrons round a ring of the smallest set or round two fused at a bond,
 *   whichever Kekule structure is drawn. A bond is aromatic where it is one of such a ring's, or of the outer ring of such a pair: the
 *   bond azulene's two rings share is single, and so are the two that join a fluoranthene's benzene to its naphthalene. A ring or chain
 *   bound to a metal face-on is as identity takes it, one form however it is drawn (./perception/faceOnForm): the rings of ferrocene are
 *   aromatic.
 * - **The rings** counted (`R<n>`) are those of a smallest set and every other as small that could stand in one's place: cubane's six
 *   faces, where a smallest set holds five of them, picked by the order the atoms come in. Macrocycles alike but for the way they take
 *   round smaller rings are one (`Facts.ringFamilies`): that of a paracyclophane, whichever side of each para ring it goes by. The
 *   smallest ring an atom is in (`r<n>`), and its ring bonds (`x<n>`), are the same by either.
 * - **Hydrogens**: a plain one (./perception/fold `plainHydrogenAtoms`) is its atom's, drawn or not. It is counted by `H`, `h`, `X` and
 *   `v`, never by `D`, and it is an atom found only by one that asks for hydrogen, `[H]` or `[#1]`: `*` finds none. Any other - one
 *   with a mass number or a charge, a bridging one, H2's, a hydride on a metal of the d or f block - is an atom like any.
 * - **Bonds**: a pair lent to a metal is a single bond. A metal bound face-on is joined to each atom of its ligand by a bond that `~`
 *   alone finds, and that no count takes in, nor any ring.
 */
import { aromaticAtoms, piElectrons, ringSystems } from "./aromaticity";
import { elementOf } from "./elements";
import type { IdentityInput } from "./identity";
import { AROMATIC, aromaticForm } from "./perception/aromatic";
import { drawnRoundMetal } from "./perception/elements";
import { faceOnShared, faceOnStarred } from "./perception/faceOnForm";
import { factsOf } from "./perception/facts";
import { plainHydrogenAtoms } from "./perception/fold";
import { bondingPairs, isQuadruple } from "./perception/graph";
import { SMALL_RING } from "./perception/rings";
import type { Tetrahedral } from "./perception/stereo/types";

export type TargetAtom = {
  /** Its place among the structure's atoms; -1 a hydrogen counted, not drawn. */
  at: number;
  /** Its atomic number; 0 an open group's, or a label's with no element. */
  number: number;
  charge: number;
  isotope: number;
  aromatic: boolean;
  /** A plain hydrogen: its atom's own. */
  plain: boolean;
  /** `D`, `H`, `h`, `X`, `v`, `r` (0 in no ring), `x`. */
  degree: number;
  hydrogens: number;
  implicit: number;
  connections: number;
  valence: number;
  ringSize: number;
  ringBonds: number;
  /** The molecule it is of. */
  piece: number;
  tetra?: Tetrahedral;
  /** The AND or OR group its configuration is drawn in. */
  group?: number;
};
export type TargetBond = {
  a: number;
  b: number;
  /** 1, 2 or 3; 0 one that is none of them, a face-on metal's or one shared along a chain. */
  order: 0 | 1 | 2 | 3;
  quadruple: boolean;
  aromatic: boolean;
  ring: boolean;
  /** A double bond's two neighbours, one on each end, `a`'s first, and whether they are on one side: as drawn, or cis in a small ring. */
  sides?: { refs: readonly [number, number]; cis: boolean };
};
export type SmartsTarget = {
  atoms: readonly TargetAtom[];
  bonds: readonly TargetBond[];
  /** Each atom's neighbours, each with its bond's place. */
  around: readonly (readonly { to: number; bond: number }[])[];
  /** How many rings each atom is in (`R<n>`): worked out on the first asking. */
  rings(atom: number): number;
  /** The structure as given, for the arrangements and axes it states. */
  input: IdentityInput;
};

/** `input` as a SMARTS sees it: made once for every pattern asked of it. */
export function smartsTarget(input: IdentityInput): SmartsTarget {
  // (a map is no condition: a hydrogen mapped is a hydrogen all the same)
  const given = { ...input, atoms: input.atoms.map(({ mapped: _mapped, ...a }) => a) };
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  const starred = faceOnStarred(given);
  const held = new Set(starred.atoms.flatMap((a) => a.pi ?? []));
  // (a ligand bound face-on: its charges and its own bonds as identity gives them; every other bond as it is drawn)
  const form = held.size ? faceOnShared(aromaticForm(starred)) : starred;
  const shared = new Set(held.size ? form.bonds.flatMap((b) => (b.order === AROMATIC && held.has(b.a) && held.has(b.b) ? [key(b.a, b.b)] : [])) : []);
  const star = form.atoms.map((a) => !!a.pi);
  const own = starred.bonds.flatMap((b) => (b.a === b.b || star[b.a] || star[b.b] ? [] : [shared.has(key(b.a, b.b)) ? { a: b.a, b: b.b, order: AROMATIC } : b]));
  const graph = { atoms: form.atoms, bonds: own };
  const facts = factsOf(graph);
  // (each bond's order as given: a ligand's shared bonds are counted as they were drawn)
  const drawn = new Map(input.bonds.map((b) => [key(b.a, b.b), b]));
  const aromatic = aromaticOf(graph.atoms, own, facts.rings);
  const plain = plainHydrogenAtoms(given);

  const place = new Map<number, number>();
  const atoms: TargetAtom[] = [];
  const add = (at: number, a: Partial<TargetAtom>): number => {
    atoms.push({ at, number: 0, charge: 0, isotope: 0, aromatic: false, plain: false, degree: 0, hydrogens: 0, implicit: 0, connections: 0, valence: 0, ringSize: 0, ringBonds: 0, piece: 0, ...a });
    return atoms.length - 1;
  };
  const groupOf = new Map((input.groups ?? []).flatMap((g, n) => g.atoms.map((i) => [i, n] as const)));
  form.atoms.forEach((a, i) => {
    if (star[i]) return;
    const tetra = input.atoms[i]?.tetra;
    place.set(
      i,
      add(i, {
        number: elementOf(a.el)?.number ?? 0,
        charge: a.charge ?? 0,
        isotope: input.atoms[i]?.isotope ?? 0,
        plain: !!plain[i],
        aromatic: aromatic.atoms.has(i),
        ringSize: facts.sizeAt(i),
        ...(tetra ? { tetra } : {}),
        ...(groupOf.has(i) ? { group: groupOf.get(i)! } : {}),
      }),
    );
  });
  const bonds: TargetBond[] = [];
  own.forEach((b, k) => {
    const spread = b.order === AROMATIC;
    const ring = facts.inRing[k];
    const sides = b.order === 2 ? (b.stereo ?? cisInRing(b.a, b.b, facts.rings, k, facts.inRing)) : undefined;
    bonds.push({
      a: place.get(b.a)!,
      b: place.get(b.b)!,
      order: spread ? 0 : (Math.min(b.order, 3) as 1 | 2 | 3),
      quadruple: isQuadruple(b),
      aromatic: aromatic.bonds.has(key(b.a, b.b)),
      ring,
      ...(sides ? { sides } : {}),
    });
    const pairs = bondingPairs(drawn.get(key(b.a, b.b)) ?? b);
    for (const [i, j] of [[b.a, b.b], [b.b, b.a]] as const) {
      const [atom, other] = [atoms[place.get(i)!], atoms[place.get(j)!]];
      atom.connections++;
      atom.valence += pairs === AROMATIC && spread ? 1.5 : pairs;
      if (other.number === 1) atom.hydrogens++;
      if (other.plain) atom.implicit++;
      else atom.degree++;
      if (ring) atom.ringBonds++;
    }
  });
  // (its hydrogens counted, not drawn: on a metal of the d or f block each an atom like any, on any other its own)
  form.atoms.forEach((a, i) => {
    if (star[i]) return;
    const on = place.get(i)!;
    const hydride = drawnRoundMetal.has(a.el);
    for (let k = 0; k < (a.hs ?? 0); k++) {
      const h = add(-1, { number: 1, plain: !hydride, degree: 1, connections: 1, valence: 1 });
      bonds.push({ a: on, b: h, order: 1, quadruple: false, aromatic: false, ring: false });
      const atom = atoms[on];
      atom.hydrogens++;
      atom.connections++;
      atom.valence++;
      if (hydride) atom.degree++;
      else atom.implicit++;
    }
  });
  for (const a of atoms) a.valence = Math.round(a.valence);
  // (a metal bound face-on: a bond to each atom of its ligand, that no count takes in)
  form.bonds.forEach((b) => {
    if (star[b.a] === star[b.b]) return;
    const [s, m] = star[b.a] ? [b.a, b.b] : [b.b, b.a];
    for (const i of form.atoms[s].pi!) if (i !== m && place.has(i)) bonds.push({ a: place.get(m)!, b: place.get(i)!, order: 0, quadruple: false, aromatic: false, ring: false });
  });
  const around: { to: number; bond: number }[][] = atoms.map(() => []);
  bonds.forEach((b, k) => {
    around[b.a].push({ to: b.b, bond: k });
    around[b.b].push({ to: b.a, bond: k });
  });
  const seen = new Set<number>();
  atoms.forEach((_, i) => {
    if (seen.has(i)) return;
    const queue = [i];
    seen.add(i);
    for (const x of queue) {
      atoms[x].piece = i;
      for (const { to } of around[x]) {
        if (seen.has(to)) continue;
        seen.add(to);
        queue.push(to);
      }
    }
  });
  let counted: Map<number, number> | null = null;
  const rings = (i: number): number => {
    if (!atoms[i].ringSize) return 0;
    if (!counted) {
      counted = new Map();
      for (let s = 0; s < facts.ringSystems.length; s++) for (const family of facts.ringFamilies(s)) for (const x of family) counted.set(x, (counted.get(x) ?? 0) + 1);
    }
    return counted.get(atoms[i].at) ?? 0;
  };
  return { atoms, bonds, around, rings, input };
}

/** The ring neighbours of a double bond in a ring of seven atoms or fewer, which are cis; undefined where it is in none. */
function cisInRing(a: number, b: number, rings: readonly (readonly number[])[], bond: number, inRing: readonly boolean[]): TargetBond["sides"] {
  if (!inRing[bond]) return undefined;
  for (const r of rings) {
    if (r.length > SMALL_RING) continue;
    const [i, j] = [r.indexOf(a), r.indexOf(b)];
    const n = r.length;
    if (i < 0 || j < 0 || ((j - i + n) % n !== 1 && (i - j + n) % n !== 1)) continue;
    const step = (j - i + n) % n === 1 ? 1 : -1;
    return { refs: [r[(i - step + n) % n], r[(j + step + n) % n]], cis: true };
  }
  return undefined;
}

/**
 * The aromatic atoms, as Meno's rule has them (./aromaticity `aromaticIn`, whose reading of how an atom stands in its ring system this
 * is), and with them the aromatic bonds: those of each aromatic ring, and of the outer ring of each aromatic pair. A ligand's bonds
 * shared round a ring as identity gives them (order 4) are aromatic.
 */
function aromaticOf(
  atoms: readonly { el: string; charge?: number }[],
  bonds: readonly { a: number; b: number; order: number }[],
  rings: readonly (readonly number[])[],
): { atoms: Set<number>; bonds: Set<string> } {
  const key = (x: number, y: number) => (x < y ? `${x},${y}` : `${y},${x}`);
  const around: [number, number][][] = atoms.map(() => []);
  const order = new Map<string, number>();
  for (const b of bonds) {
    around[b.a].push([b.b, b.order]);
    around[b.b].push([b.a, b.order]);
    order.set(key(b.a, b.b), b.order);
  }
  const { system, ringBonds } = ringSystems(atoms.length, rings);
  const within = (x: number, j: number) => system[x] >= 0 && system[j] === system[x] && ringBonds.has(key(x, j));
  const electrons = (x: number) => {
    const multiple = around[x].filter(([, o]) => o === 2 || o === AROMATIC);
    const out = multiple.find(([j]) => !within(x, j));
    return piElectrons({ el: atoms[x].el, charge: atoms[x].charge ?? 0, inSystem: multiple.some(([j]) => within(x, j)), outTo: out ? atoms[out[0]].el : null, triple: around[x].some(([, o]) => o === 3), degree: around[x].length });
  };
  const edges = rings.map((r) => r.map((x, k) => key(x, r[(k + 1) % r.length])));
  const alone = rings.map((r, i) => aromaticAtoms([r], electrons).size > 0 || edges[i].every((e) => order.get(e) === AROMATIC));
  const found = { atoms: new Set<number>(), bonds: new Set<string>() };
  const take = (ring: readonly number[], of: readonly string[]) => {
    ring.forEach((x) => found.atoms.add(x));
    of.forEach((e) => found.bonds.add(e));
  };
  rings.forEach((r, i) => {
    if (alone[i]) take(r, edges[i]);
    for (let j = i + 1; j < rings.length; j++) {
      if (alone[i] && alone[j]) continue;
      const both = edges[i].filter((e) => edges[j].includes(e));
      if (both.length !== 1) continue;
      const pair = new Set([...r, ...rings[j]]);
      const hold = aromaticAtoms([r, rings[j]], electrons);
      if (hold.size === pair.size) take([...pair], [...edges[i], ...edges[j]].filter((e) => e !== both[0]));
    }
  });
  return found;
}
