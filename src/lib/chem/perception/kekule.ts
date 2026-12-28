/**
 * Bond orders to draw a molecule with, aromatic bonds written out as a Kekulé
 * structure.
 *
 * A MOL file may mark a ring's bonds as aromatic (bond type 4) rather than
 * single and double. The editor draws single, double and triple bonds, so an
 * aromatic system has to be given its double bonds back: every carbon in it
 * takes exactly one, a pyrrole-type N-H or a furan O takes none, and of the
 * nitrogens whose hydrogens the file does not state, those left without one
 * - each read as an N-H - are as many as make each ring system's pi
 * electrons 4n + 2 (Hückel's rule, each atom counted as lib/chem/
 * aromaticity counts it): a tetrazine none, a tetrazole and a
 * benzotriazole one, porphine two, guanine two beside its C=O. Where no
 * choice makes 4n + 2, as few as can be. Which nitrogen
 * carries it, where the file does not say - a tetrazole's, a purine's - is
 * chosen by the atoms' ranks, not their order in the file, so that one
 * molecule written two ways is read as one; the tautomer itself is not in
 * the file. This works that out
 * without anything outside TypeScript, so a file opens the same before the
 * chemistry backend is available as after.
 *
 * Where the atoms say their hydrogens and charges, as SMILES's brackets do,
 * those decide too: an N that carries its H ([nH]) takes no double bond,
 * and a charged one may with a third bond (an N-alkylpyridinium's [n+], a
 * pyrylium's [o+]); without them, a charged aromatic atom is judged as if
 * it were neutral. A query atom - A, Q, *, an atom list - takes one where
 * the ring needs it, as a pyridine's N does. Where no assignment satisfies every atom, as many
 * carbons as possible still get their double bond and the rest stay single.
 */

import { piElectrons } from "./aromatic";
import { metal, notMetal } from "./elements";
import { implicitHydrogens } from "./hydrogens";
import { ringParts } from "./rings";

/** MDL bond type 4: aromatic. */
export const AROMATIC_BOND = 4;

export type KekuleAtom = { el: string; hs?: number; charge?: number };
export type KekuleBond = { a1: number; a2: number; order: number };

export type KekuleRole = "needs" | "may" | "never";

/** The ring atoms that take a double bond, or carry an H in its place, as nitrogen does: N, P, As, Sb. */
const PNICTOGENS = new Set(["N", "P", "As", "Sb"]);

/** A CTfile's query atoms that a ring of aromatic bonds may run through: A, Q, * and an atom list, L. */
const QUERY_ATOMS = new Set(["A", "Q", "*", "L"]);

/** Per bond, the order to draw it with: 1, 2 or 3. */
export function kekuleOrders(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[]): (1 | 2 | 3)[] {
  return kekulized(atoms, bonds).orders;
}

/**
 * Per bond, its order with those given as aromatic (4) written out as a
 * Kekulé structure (`kekuleOrders`), the rest as given: what an atom's
 * hydrogens are counted from by its valence. Counted as 1.5 each, an
 * aromatic bond rounds a pyrrole's N, two such bonds and no H stated, to
 * none. An aromatic bond no Kekulé structure gives a double bond stays
 * single (1), as `kekuleOrders` leaves it - so its atoms count it as a
 * single bond, and may carry a hydrogen more than 1.5 would have given,
 * never fewer. (No aromatic bond at all: the orders as given, untouched -
 * a shortcut only.)
 */
export function valenceOrders(atoms: readonly KekuleAtom[], bonds: readonly { a: number; b: number; order: number }[]): number[] {
  if (!bonds.some((b) => b.order === AROMATIC_BOND)) return bonds.map((b) => b.order);
  const kekule = kekuleOrders(atoms, bonds.map((b) => ({ a1: b.a, a2: b.b, order: b.order })));
  return bonds.map((b, i) => (b.order === AROMATIC_BOND ? kekule[i] : b.order));
}

/**
 * Per bond, the order to draw it with (`kekuleOrders`); the atoms read
 * as carrying an H the input did not state, where another atom of their
 * ring system could have carried it instead (`hChosen`, by index): which
 * nitrogen of an imidazole, a tetrazole, a purine or a porphine has it is
 * Meno's choice there, and not the input's (the maintainer, 2026-10-22: to
 * be said where the structure is shown), with all of that system that could,
 * those chosen among them, a system at a time (`hCould`); and the atoms of its aromatic
 * bonds left without the double bond they need, so read with an H nobody
 * wrote (`left`, by index): a carbon no Kekulé structure gives one -
 * c1cccc1's fifth - and a neutral N or P of two bonds, its H not stated,
 * left without one - c1ccnc1's n, read as pyrrole's N-H; an imidazole's,
 * c1cncn1, which of its two is Meno's choice (`hChosen` too). A file's
 * aromatic bonds are read so, leniently; typed input is refused on it
 * (`aromaticRefusal`).
 */
export function kekulized(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[], stated = false): { orders: (1 | 2 | 3)[]; hChosen: number[]; hCould: number[][]; left: number[] } {
  // (judged ring system by ring system - its aromatic bonds joined at their atoms, no atom in two - where the molecule as a whole
  // has no Kekule structure: a ring with none leaves the others theirs, and is itself as it would be alone)
  const whole = kekulizedAs(atoms, bonds, stated);
  if (whole.solved) return { orders: whole.orders, hChosen: whole.hChosen, hCould: whole.hCould, left: whole.left };
  const orders = [...whole.orders];
  let { hChosen, hCould } = whole;
  // (and those left without the double bond they need, each system's as it is alone)
  const left: number[] = [];
  for (const system of aromaticSystems(atoms.length, bonds)) {
    // (the system alone: the molecule's other aromatic bonds single, which leaves every atom's bonds as many as they were)
    const own = kekulizedAs(atoms, bonds.map((b, k) => (b.order === AROMATIC_BOND && !system.has(k) ? { ...b, order: 1 } : b)), stated);
    const at = new Set([...system].flatMap((k) => [bonds[k].a1, bonds[k].a2]));
    for (const k of system) orders[k] = own.orders[k];
    hChosen = [...hChosen.filter((i) => !at.has(i)), ...own.hChosen.filter((i) => at.has(i))];
    hCould = [...hCould.filter((of) => !at.has(of[0])), ...own.hCould.filter((of) => at.has(of[0]))];
    left.push(...own.left.filter((i) => at.has(i)));
  }
  return { orders, hChosen, hCould, left: left.sort((p, q) => p - q) };
}

/** A metal, by its symbol: an element not among the nonmetals and metalloids (perception/elements `notMetal`). */

/**
 * `kekulized`'s orders and the atoms it leaves without the double bond they need (`left`), found ring system by ring system, in time
 * that grows with the molecule, not with its square - for a reader that keeps its aromatic bonds and asks only whether they can be given
 * single and double bonds as written, and each atom's H, never which of a ring's forms is drawn. In each system, every atom that needs
 * a double bond and every N, P, As or Sb whose H is not stated (`kekuleRoles`) is given one by a first pass through them in order, each
 * to its first partner still free: where that pass gives each its own, it is a form, and the system is read. A system it does not close,
 * or one with an atom that may take a double bond or be left without and whose H hangs on which, is given them by `kekulized`, from
 * that system's atoms and their own bonds alone. A molecule with aromatic bonds outside any ring is given them whole by `kekulized`.
 * With them, whether any aromatic bond lies outside a ring (`outside`: only then can `outsideRingRefused` refuse one).
 */
export function kekulizedBySystem(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[], inRing: ReadonlySet<number> = new Set()): { orders: (1 | 2 | 3)[]; left: number[]; outside: boolean } {
  const orders: (1 | 2 | 3)[] = bonds.map((b) => (b.order === 2 ? 2 : b.order === 3 ? 3 : 1));
  if (!bonds.some((b) => b.order === AROMATIC_BOND) && !inRing.size) return { orders, left: [], outside: false };
  const { degree, bound, chain, roles, outside } = kekuleRoles(atoms, bonds, true);
  // (every atom written in lowercase in a ring of such atoms that needs a double bond has one at the end, the bonds written between
  //  them kept as written: one left without - c1c=ccc=c1's C4, or c1c-ccc-c1's, its ring of aromatic bonds cut in two by the bonds
  //  written - is left, never given an H nobody wrote)
  const unalternated = (o: readonly number[], left: readonly number[]) => {
    const doubled = new Set(bonds.flatMap((b, k) => (o[k] === 2 || o[k] === 3 ? [b.a1, b.a2] : [])));
    const more = [...inRing].filter((i) => roles[i] === "needs" && !chain.has(i) && !doubled.has(i) && !left.includes(i));
    return [...left, ...more].sort((p, q) => p - q);
  };
  if (chain.size) {
    const whole = kekulized(atoms, bonds, true);
    return { orders: whole.orders, left: unalternated(whole.orders, whole.left), outside };
  }
  const near = atoms.map(() => [] as number[]);
  bonds.forEach((b, k) => {
    near[b.a1].push(k);
    near[b.a2].push(k);
  });
  const other = (k: number, i: number) => (bonds[k].a1 === i ? bonds[k].a2 : bonds[k].a1);
  // (an atom's partners: its aromatic bonds to atoms that can take a double bond, found once; and those that must have one of them, as
  //  `kekulizedAs` counts them - one with no partner is not among them)
  const partnersOf: (number[] | undefined)[] = [];
  const partners = (i: number) => (partnersOf[i] ??= near[i].filter((k) => bonds[k].order === AROMATIC_BOND && roles[other(k, i)] !== "never"));
  const carrier = (i: number) => PNICTOGENS.has(canonical(atoms[i].el)) && degree[i] === 2 && (atoms[i].charge ?? 0) === 0 && atoms[i].hs == null && !bound.has(i);
  const must = (i: number) => (roles[i] === "needs" || (roles[i] === "may" && carrier(i))) && partners(i).length > 0;
  const hangs = (i: number) => roles[i] === "may" && !carrier(i) && atoms[i].hs == null && !QUERY_ATOMS.has(atoms[i].el) && partners(i).length > 0;
  // (each system: its atoms, found by a walk over aromatic bonds)
  const system = new Int32Array(atoms.length).fill(-1);
  const systems: number[][] = [];
  for (let s0 = 0; s0 < atoms.length; s0++) {
    if (system[s0] >= 0 || !near[s0].some((k) => bonds[k].order === AROMATIC_BOND)) continue;
    const members = [s0];
    system[s0] = systems.length;
    for (let n = 0; n < members.length; n++)
      for (const k of near[members[n]]) {
        const j = other(k, members[n]);
        if (bonds[k].order !== AROMATIC_BOND || system[j] >= 0) continue;
        system[j] = systems.length;
        members.push(j);
      }
    systems.push(members.sort((p, q) => p - q));
  }
  const matched = new Int32Array(atoms.length).fill(-1);
  const left: number[] = [];
  for (const members of systems) {
    let closed = !members.some(hangs);
    for (const i of members) {
      if (!closed) break;
      if (matched[i] >= 0 || !must(i)) continue;
      const k = partners(i).find((x) => matched[other(x, i)] < 0);
      if (k == null) closed = false;
      else matched[i] = matched[other(k, i)] = k;
    }
    if (closed) {
      for (const i of members) if (matched[i] >= 0) orders[matched[i]] = 2;
      continue;
    }
    // (the system alone: its atoms, the atoms bonded to them, and their bonds)
    const inSub = new Map<number, number>();
    const add = (i: number) => inSub.has(i) || inSub.set(i, inSub.size);
    members.forEach(add);
    for (const i of members) for (const k of near[i]) add(other(k, i));
    const subAtoms = [...inSub.keys()].map((i) => atoms[i]);
    const subBonds: KekuleBond[] = [];
    const from: number[] = [];
    for (const [i] of inSub)
      for (const k of near[i])
        if (bonds[k].a1 === i && (system[i] === system[members[0]] || system[bonds[k].a2] === system[members[0]])) {
          subBonds.push({ a1: inSub.get(bonds[k].a1)!, a2: inSub.get(bonds[k].a2)!, order: bonds[k].order });
          from.push(k);
        }
    const own = kekulized(subAtoms, subBonds, true);
    own.orders.forEach((o, x) => {
      if (bonds[from[x]].order === AROMATIC_BOND) orders[from[x]] = o;
    });
    const back = [...inSub.keys()];
    left.push(...own.left.map((x) => back[x]));
  }
  return { orders, left: unalternated(orders, left), outside };
}

function isMetalEl(el: string | undefined): boolean {
  const s = canonical(el ?? "");
  return /^[A-Z][a-z]?$/.test(s) && !notMetal.has(s) && !QUERY_ATOMS.has(s);
}

/** Which end of a centre of aromatic bonds outside a ring takes its double bond first, by its element: O, then S and Se, then N, then C. */
const END_ORDER: Record<string, number> = { O: 0, S: 1, Se: 2, N: 3, C: 4 };
const endOrder = (el: string | undefined): number => END_ORDER[canonical(el ?? "")] ?? 5;

/** The aromatic bonds that lie in no ring of the molecule, by index. */
function outsideRings(atoms: number, bonds: readonly KekuleBond[]): number[] {
  const inRing = new Set(ringParts(atoms, bonds.map((b) => [b.a1, b.a2] as const)).flatMap((p) => p.edges));
  return bonds.flatMap((b, k) => (b.order === AROMATIC_BOND && !inRing.has(k) ? [k] : []));
}

/** The atoms whose aromatic bonds all lie in no ring, each with how many it has. */
function chainAtoms(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[], outside = new Set(outsideRings(atoms.length, bonds))): Map<number, number> {
  const count = new Map<number, number>();
  const inside = new Set<number>();
  bonds.forEach((b, k) => {
    if (b.order !== AROMATIC_BOND) return;
    for (const a of [b.a1, b.a2]) {
      if (outside.has(k)) count.set(a, (count.get(a) ?? 0) + 1);
      else inside.add(a);
    }
  });
  for (const a of inside) count.delete(a);
  return count;
}

/**
 * Why a structure's bonds marked aromatic outside any ring cannot be read: where a group of them, joined at their atoms, has no form
 * with single and double bonds as its atoms' valences, H and charges stand - a nitro written N(:O):O with no charges - in words; none
 * where each has one (a carboxyl's C(:O):O: one C=O). Never filled with an H nobody wrote: an aromatic bond outside a ring takes its
 * Kekulé form by the same matching as one in a ring.
 */
export function outsideRingRefusal(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[]): string | null {
  const at = outsideRingRefused(atoms, bonds);
  return at && outsideRingSaid(at);
}

/** `outsideRingRefusal`'s sentence for the atoms of the bonds it refuses, by index. */
export function outsideRingSaid(at: readonly number[]): string {
  const listed = at.length === 1 ? String(at[0] + 1) : `${at.slice(0, -1).map((a) => a + 1).join(", ")} and ${at[at.length - 1] + 1}`;
  return `its bonds marked aromatic outside a ring (atoms ${listed}) have no form with single and double bonds: is a charge missing?`;
}

/** The atoms of the first group of bonds marked aromatic outside a ring that `outsideRingRefusal` refuses, by index, in order - or none. */
export function outsideRingRefused(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[]): number[] | null {
  const outside = outsideRings(atoms.length, bonds);
  if (!outside.length) return null;
  const { orders, left } = kekulized(atoms, bonds);
  const root = Array.from({ length: atoms.length }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const k of outside) root[find(bonds[k].a1)] = find(bonds[k].a2);
  const groups = new Map<number, number[]>();
  for (const k of outside) groups.set(find(bonds[k].a1), [...(groups.get(find(bonds[k].a1)) ?? []), k]);
  const chain = chainAtoms(atoms, bonds);
  // (an atom left without the double bond it needs - a centre of two or more such bonds, or an end whose H is stated - or a centre
  //  with room still left once its form is given - one that needs more than one double bond, CO2 written O:C:O, which one double bond
  //  to an atom cannot close: never filled with an H, which would make another compound)
  const roomLeft = (a: number) => {
    let sum = atoms[a]?.hs ?? 0;
    let toMetals = 0;
    bonds.forEach((b, k) => {
      if (b.a1 !== a && b.a2 !== a) return;
      const o = b.order === AROMATIC_BOND ? orders[k] : b.order >= 1 && b.order <= 3 ? b.order : 0;
      sum += o;
      if (metal.has(canonical(atoms[b.a1 === a ? b.a2 : b.a1]?.el ?? ""))) toMetals += o;
    });
    return implicitHydrogens(canonical(atoms[a]?.el ?? ""), sum, atoms[a]?.charge ?? 0, undefined, toMetals) > 0;
  };
  for (const ks of groups.values()) {
    const at = [...new Set(ks.flatMap((k) => [bonds[k].a1, bonds[k].a2]))].sort((p, q) => p - q);
    const centreOpen = at.some((a) => left.includes(a) || ((chain.get(a) ?? 0) >= 2 && roomLeft(a)));
    if (ks.some((k) => orders[k] === 2) && !centreOpen) continue;
    return at;
  }
  return null;
}

/** The aromatic bonds by ring system: those joined at their atoms, by bond index. */
function aromaticSystems(n: number, bonds: readonly KekuleBond[]): Set<number>[] {
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const b of bonds) if (b.order === AROMATIC_BOND) root[find(b.a1)] = find(b.a2);
  const by = new Map<number, Set<number>>();
  bonds.forEach((b, k) => {
    if (b.order !== AROMATIC_BOND) return;
    const r = find(b.a1);
    if (!by.has(r)) by.set(r, new Set());
    by.get(r)!.add(k);
  });
  return [...by.values()];
}


/**
 * What each atom of a ring of aromatic bonds is to its double bonds (`kekulizedAs`): one it needs ("needs" - a carbon, an atom of a
 * centre of aromatic bonds outside a ring), one it may take or be left without ("may" - a pyridine-type N, a ring cation), or none
 * ("never" - a furan's O, a pyrrole's stated N-H); with the counts that decide it: each atom's bonds, a ring atom bound to a metal
 * not counting that bond (`degree`), whether it has a double or triple bond already, the ring atoms bound to a metal, and the atoms
 * of aromatic bonds outside any ring (`chain`); and whether any aromatic bond lies outside a ring (`outside`).
 */
export function kekuleRoles(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[], stated = false): { degree: number[]; hasMultiple: boolean[]; bound: Set<number>; chain: Map<number, number>; roles: KekuleRole[]; outside: boolean } {
  const degree = new Array<number>(atoms.length).fill(0);
  const hasMultiple = new Array<boolean>(atoms.length).fill(false);
  // (a ring atom bound to a metal: that bond is not among the ring's - the atom may take a double bond in its ring, lending its
  // pair to the metal as a pyridine's N does, or be left without one, the bond its own as a pyrrolide's or a porphyrin's N-metal
  // is; which, the ring decides, as it does a pyrrole-type N's H - and left without, it carries no H: the metal is where one would be)
  const aromaticAt = new Set(bonds.flatMap((b) => (b.order === AROMATIC_BOND ? [b.a1, b.a2] : [])));
  // (each atom's metal or not, found once: a bond asks it of both its ends)
  const metalAt = atoms.map((a) => isMetalEl(a?.el));
  const lends = (i: number, other: number) => aromaticAt.has(i) && !!metalAt[other] && !metalAt[i];
  const bound = new Set<number>();
  for (const b of bonds) {
    const [one, two] = [lends(b.a1, b.a2), lends(b.a2, b.a1)];
    if (one) bound.add(b.a1);
    if (two) bound.add(b.a2);
    if (!one) degree[b.a1]++;
    if (!two) degree[b.a2]++;
    if (b.order === 2 || b.order === 3) {
      hasMultiple[b.a1] = true;
      hasMultiple[b.a2] = true;
    }
  }
  // (`stated`, for a SMILES read strictly: an atom whose H is stated - a bracket's [o+], [n+], [nH+], [c-] - has its bonds fixed by what
  //  is written, as the specification's *Aromaticity Algorithm* asks valences kept: the room its valence leaves is the double bond it
  //  needs, and with none left it takes none - never one left open, so c1cc[o+]c1 and C[n+]1cccc1 are refused as c1ccnc1 is. A file's
  //  atoms, and one bound to a metal, keep "may")
  const role = (i: number): KekuleRole => {
    // (a boron anion, [bH-] or [b-] - a boratabenzene's - stated: of carbon's valence, 4, and so given a double bond as its room says)
    const boronAnion = stated && canonical(atoms[i]?.el ?? "") === "B" && atoms[i]?.charge === -1 && atoms[i]?.hs != null && !hasMultiple[i] && !bound.has(i);
    const r = boronAnion ? "may" : roleAsWritten(i);
    if (r !== "may" || !stated || atoms[i]?.hs == null || bound.has(i) || QUERY_ATOMS.has(atoms[i]?.el ?? "")) return r;
    return implicitHydrogens(canonical(atoms[i]?.el ?? ""), degree[i] + atoms[i]!.hs!, atoms[i]?.charge ?? 0) > 0 ? "needs" : "never";
  };
  const roleAsWritten = (i: number): KekuleRole => {
    if (hasMultiple[i]) return "never"; // already has its double bond, e.g. a pyridone's C=O
    const el = canonical(atoms[i]?.el ?? "");
    const charge = atoms[i]?.charge ?? 0;
    const hs = atoms[i]?.hs;
    // (a charged carbon, a tropylium's or a cyclopentadienide's: as the ring needs - and a silabenzene's Si, a germabenzene's
    //  Ge, as carbon. One whose H is stated has its bonds fixed by it: a [cH+] or a [cH-] of two ring bonds has its three,
    //  and takes no double bond - never a fourth bond at a carbocation)
    if (el === "C" || el === "Si" || el === "Ge") {
      if (!charge) return "needs";
      return hs != null && implicitHydrogens(el, degree[i] + hs, charge) <= 0 ? "never" : "may";
    }
    if (PNICTOGENS.has(el)) {
      // a pyrrole-type N-H that says so takes none; nor an azolide's [n-], which lends its pair as that N-H's N does
      if (degree[i] === 2 && charge <= 0 && hs != null && hs > 0) return "never";
      if (degree[i] === 2 && charge < 0) return "never";
      // two connections: pyridine-like, or a pyrrole-type N-H whose H the
      // file leaves implicit; the ring decides which. Three, as a cation: a
      // pyridinium's
      if (degree[i] === 2 || (degree[i] === 3 && charge > 0)) return "may";
    }
    // a pyrylium's, a thiopyrylium's, a selenopyrylium's or a telluropyrylium's
    if ((el === "O" || el === "S" || el === "Se" || el === "Te") && degree[i] === 2 && charge > 0) return "may";
    // (a borabenzene's B, of two ring bonds: as the ring needs, as a pyridine's N)
    if (el === "B" && degree[i] === 2 && !charge) return "may";
    // a query atom - any atom (A, *), any but C (Q), one of a list (L) -
    // in a ring of aromatic bonds: as the ring needs, as a pyridine's N
    if (QUERY_ATOMS.has(atoms[i]?.el ?? "")) return "may";
    return "never";
  };
  // (an atom whose aromatic bonds all lie outside any ring - a carboxyl written C(:O):O, a nitro N(:O):O - takes its form by the same
  //  matching, by the room its valence leaves with its H and its charge: two or more such bonds, it needs a double bond; at an end, it
  //  may take one; no room, none. Never a ring's count of electrons, and never an H to fill what no form closes: `outsideRingRefusal`)
  const outside = new Set(outsideRings(atoms.length, bonds));
  const chain = chainAtoms(atoms, bonds, outside);
  const chainRole = (i: number): KekuleRole => {
    if (hasMultiple[i]) return "never";
    const hs = atoms[i]?.hs;
    let sum = hs ?? 0;
    let toMetals = 0;
    for (const b of bonds) {
      if (b.a1 !== i && b.a2 !== i) continue;
      const o = b.order === AROMATIC_BOND ? 1 : b.order >= 1 && b.order <= 3 ? b.order : 0;
      sum += o;
      if (metal.has(canonical(atoms[b.a1 === i ? b.a2 : b.a1]?.el ?? ""))) toMetals += o;
    }
    if (implicitHydrogens(canonical(atoms[i]?.el ?? ""), sum, atoms[i]?.charge ?? 0, undefined, toMetals) <= 0) return "never";
    // (at an end, an atom whose H is stated - a bracket's [NH2+], [OH+] - has its valence fixed by what is written: the room it has
    //  left is a double bond it needs; one whose H is left to its valence may take the double or carry an H in its place)
    return (chain.get(i) ?? 0) >= 2 || hs != null ? "needs" : "may";
  };
  const roles = atoms.map((_, i) => (chain.has(i) ? chainRole(i) : role(i)));
  return { degree, hasMultiple, bound, chain, roles, outside: outside.size > 0 };
}

/** `kekulized` of the molecule whole; and whether every atom that needs a double bond has one. */
function kekulizedAs(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[], stated = false): { orders: (1 | 2 | 3)[]; hChosen: number[]; hCould: number[][]; left: number[]; solved: boolean } {
  const out: (1 | 2 | 3)[] = bonds.map((b) =>
    b.order === 2 ? 2 : b.order === 3 ? 3 : 1,
  );
  const aromatic = bonds
    .map((b, i) => (b.order === AROMATIC_BOND ? i : -1))
    .filter((i) => i >= 0);
  if (aromatic.length === 0) return { orders: out, hChosen: [], hCould: [], left: [], solved: true };

  const { degree, hasMultiple, bound, chain, roles } = kekuleRoles(atoms, bonds, stated);
  // (where a centre of such bonds needs one double and more than one of its ends may take it, the double goes to O first, then S and Se,
  //  then N, then C: an amide written CC(:O):N is the amide, C=O, never the imidic acid; a thioamide C=S, a urea C=O. Between two of
  //  one element - an amidine's two N - by rank alone, which makes no claim of which form is the more stable)
  const endsFirst = (centre: number, p: number, q: number): number =>
    chain.has(centre) && chain.has(p) && chain.has(q) ? endOrder(atoms[p]?.el) - endOrder(atoms[q]?.el) : 0;

  // Each atom's rank by what it is and where it stands, not where the file
  // put it: choices between equals are made in this order, so that a
  // molecule written two ways is read as one (which nitrogen of a
  // tetrazole carries its H, say)
  const rank = canonicalRanks(atoms, bonds);
  const byRank = (p: number, q: number) => rank[p] - rank[q] || p - q;

  // Candidate double bonds per atom: aromatic bonds to atoms that can take one.
  const partners = atoms.map(() => [] as { bond: number; other: number }[]);
  for (const i of aromatic) {
    const { a1, a2 } = bonds[i];
    if (roles[a1] === "never" || roles[a2] === "never") continue;
    partners[a1].push({ bond: i, other: a2 });
    partners[a2].push({ bond: i, other: a1 });
  }
  for (const p of partners) p.sort((x, y) => byRank(x.other, y.other));
  const needy = atoms
    .map((_, i) => i)
    .filter((i) => roles[i] === "needs" && partners[i].length > 0)
    .sort(byRank);
  // (the atoms that may take one - a pyridine-type N, a charged ring atom: each
  // left without one is read as carrying an H the file does not state, or a
  // lone pair, so how many are is chosen by the electrons: below)
  const willing = atoms
    .map((_, i) => i)
    .filter((i) => roles[i] === "may" && !chain.has(i) && !QUERY_ATOMS.has(atoms[i]?.el ?? "") && partners[i].length > 0)
    .sort(byRank);

  // Each atom's pi electrons are counted as Meno counts them for its rule on
  // aromatic rings (lib/chem/perception/aromatic `piElectrons`). How many N carry an
  // H is a count over each ring system whole: of the ways to give the double
  // bonds, those whose every system holding an atom that may take one counts
  // 4n + 2 come first - guanine's two N-H with its C=O, a tetrazine's none,
  // a porphine's two (26) - and where none does, the fewest left without
  // (an atom of no known count: no count). Not the rule's rings and pairs:
  // a porphine with no N-H has 18 round each pyrrole and the inner ring,
  // which would take it for aromatic with two hydrogens fewer
  const system = new Int32Array(atoms.length).fill(-1);
  {
    const near = atoms.map(() => [] as number[]);
    for (const i of aromatic) {
      near[bonds[i].a1].push(bonds[i].a2);
      near[bonds[i].a2].push(bonds[i].a1);
    }
    let k = 0;
    for (let i = 0; i < atoms.length; i++) {
      if (system[i] >= 0 || !near[i].length) continue;
      const edge = [i];
      system[i] = k;
      while (edge.length) {
        for (const j of near[edge.pop()!]) {
          if (system[j] >= 0) continue;
          system[j] = k;
          edge.push(j);
        }
      }
      k++;
    }
  }
  const inRing = (i: number, j: number) => system[i] >= 0 && system[i] === system[j];
  /** An atom's pi electrons as the matching stands (lib/chem/perception/aromatic `piElectrons`); null where not known. */
  const electrons = (i: number): number | null => {
    if (QUERY_ATOMS.has(atoms[i]?.el ?? "")) return null;
    // (its double bond made already: in the ring, or out of it - a C=O, a C=S - to the element across it)
    const out = bonds.find((b) => b.order === 2 && (b.a1 === i || b.a2 === i) && !inRing(b.a1, b.a2));
    return piElectrons({
      el: canonical(atoms[i]?.el ?? ""),
      charge: atoms[i]?.charge ?? 0,
      inSystem: matched[i] >= 0 || (hasMultiple[i] && !out),
      outTo: out ? canonical(atoms[out.a1 === i ? out.a2 : out.a1]?.el ?? "") : null,
      triple: bonds.some((b) => b.order === 3 && (b.a1 === i || b.a2 === i)),
      degree: degree[i] + (atoms[i]?.hs ?? 0),
    });
  };
  const counted = new Set(willing.map((i) => system[i]));
  const huckel = (): boolean => {
    const sum = new Map<number, number | null>();
    for (let i = 0; i < atoms.length; i++) {
      const k = system[i];
      if (!counted.has(k)) continue;
      const was = sum.get(k);
      if (was === null) continue;
      const e = electrons(i);
      sum.set(k, e === null ? null : (was ?? 0) + e);
    }
    for (const total of sum.values()) if (total !== null && total % 4 !== 2) return false;
    return true;
  };

  // (a neutral N, P, As or Sb of two bonds whose H the input did not state, bound to no metal: left without its double bond, it carries one)
  const supplies = (i: number) => PNICTOGENS.has(canonical(atoms[i]?.el ?? "")) && degree[i] === 2 && (atoms[i]?.charge ?? 0) === 0 && atoms[i]?.hs == null && !bound.has(i);
  const carriers = willing.filter(supplies);

  const matched = new Array<number>(atoms.length).fill(-1);
  const free = (i: number) => partners[i].filter((p) => matched[p.other] < 0);
  let budget = 200_000;

  // Most constrained atom first - every one that needs a double bond, then
  // those that may take one, `slack` of them at most left without and of
  // those `supplied` at most carrying an H the input does not state; a partner
  // that needs a double bond before one that merely may take it; between
  // equals, the lower rank.
  const solve = (slack: number, rule: boolean, supplied: number): boolean => {
    if (--budget < 0) return false;
    let pick = -1;
    let options: { bond: number; other: number }[] = [];
    for (const a of needy) {
      if (matched[a] >= 0) continue;
      const f = free(a);
      if (f.length === 0) return false;
      if (pick < 0 || f.length < options.length) {
        pick = a;
        options = f;
      }
    }
    if (pick < 0) {
      // (each that needs one has it: now those that may)
      let left = 0;
      let h = 0;
      for (const a of willing) {
        if (matched[a] >= 0) continue;
        const f = free(a);
        if (f.length === 0) {
          if (++left > slack || (supplies(a) && ++h > supplied)) return false;
          continue;
        }
        if (pick < 0 || f.length < options.length) {
          pick = a;
          options = f;
        }
      }
      if (pick < 0) return !rule || huckel();
      for (const p of options) {
        matched[pick] = p.bond;
        matched[p.other] = p.bond;
        if (solve(slack, rule, supplied)) return true;
        matched[pick] = -1;
        matched[p.other] = -1;
      }
      // (or this one left without, where there is slack for it: counted with those left below)
      if (left + 1 > slack || (supplies(pick) && h + 1 > supplied)) return false;
      const was = partners[pick];
      partners[pick] = [];
      const ok = solve(slack, rule, supplied);
      partners[pick] = was;
      return ok;
    }
    options.sort(
      (p, q) =>
        Number(roles[p.other] !== "needs") - Number(roles[q.other] !== "needs") || endsFirst(pick, p.other, q.other) || byRank(p.other, q.other),
    );
    for (const p of options) {
      matched[pick] = p.bond;
      matched[p.other] = p.bond;
      if (solve(slack, rule, supplied)) return true;
      matched[pick] = -1;
      matched[p.other] = -1;
    }
    return false;
  };
  // (the fewest left without first; of those, where a ring atom bound to a metal could be one of them, the fewest carrying an H the
  // input does not state - a pyrazine on a platinum lends its bound N's pair rather than take an H on its other N)
  const solved = () => {
    for (const rule of [true, false]) {
      for (let slack = 0; slack <= willing.length; slack++) {
        for (let supplied = bound.size ? 0 : slack; supplied <= slack; supplied++) {
          matched.fill(-1);
          if (solve(slack, rule, supplied)) return true;
          if (budget < 0) return false;
        }
      }
    }
    return false;
  };

  const ok = solved();
  if (!ok) {
    // Nothing satisfies every atom, or the search ran out: give as many
    // carbons as will take one a double bond, and leave the rest single.
    matched.fill(-1);
    for (const a of needy) {
      if (matched[a] >= 0) continue;
      const p = free(a).sort(
        (x, y) =>
          Number(roles[x.other] !== "needs") -
          Number(roles[y.other] !== "needs"),
      )[0];
      if (p) {
        matched[a] = p.bond;
        matched[p.other] = p.bond;
      }
    }
  }

  // A query atom the carbons left without one takes its double bond with a
  // neighbour left without one too - the ring's last, which carbons alone
  // did not need: a pyridine with * for a carbon
  for (let a = 0; a < atoms.length; a++) {
    if (matched[a] >= 0 || !QUERY_ATOMS.has(atoms[a]?.el ?? "")) continue;
    const p = free(a)[0];
    if (p) {
      matched[a] = p.bond;
      matched[p.other] = p.bond;
    }
  }

  for (const i of aromatic) {
    const { a1, a2 } = bonds[i];
    out[i] = matched[a1] === i && matched[a2] === i ? 2 : 1;
  }
  // (a carrier left without its double bond carries an H; where others of its ring system could have carried it, which does is a
  // choice made here)
  const hChosen: number[] = [];
  const hCould: number[][] = [];
  // (each left without its double bond, with an H nobody wrote: a carbon that needs one; an N or P whose H was not stated)
  const left: number[] = [...needy.filter((a) => matched[a] < 0), ...carriers.filter((i) => matched[i] < 0)];
  for (const k of new Set(carriers.map((i) => system[i]))) {
    const here = carriers.filter((i) => system[i] === k);
    const without = here.filter((i) => matched[i] < 0);
    if (!without.length || without.length === here.length) continue;
    hChosen.push(...without);
    hCould.push([...here]);
  }
  return { orders: out, hChosen: hChosen.sort((p, q) => p - q), hCould, left: left.sort((p, q) => p - q), solved: ok };
}

/**
 * Where typed input's aromatic bonds cannot be given single and double
 * bonds as written - an atom left without the double bond it needs, so read
 * with an H nobody wrote (`kekulized`'s `left`) - the atoms of the ring
 * system it is in, by index, in order: what refuses it, with smilesWhy's
 * sentence for them (`ringCannotAlternate`). None where every atom has its
 * double bond, or carries the H it was written with.
 */
export function aromaticRefusal(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[]): number[] | null {
  return systemLeft(bonds, kekulized(atoms, bonds).left);
}

/** `aromaticRefusal` from what `kekulized` left (`left`), so that one kekulization serves both: the ring system of the first, or null. */
export function systemLeft(bonds: readonly KekuleBond[], left: readonly number[], through: (k: number) => boolean = () => false): number[] | null {
  if (!left.length) return null;
  // (the system of aromatic bonds the first of them is in)
  const ring = new Set([left[0]]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [k, b] of bonds.entries()) {
      if ((b.order !== AROMATIC_BOND && !through(k)) || ring.has(b.a1) === ring.has(b.a2)) continue;
      ring.add(ring.has(b.a1) ? b.a2 : b.a1);
      grew = true;
    }
  }
  return [...ring].sort((p, q) => p - q);
}

function canonical(el: string): string {
  const s = el.trim();
  return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s;
}

/**
 * Each atom's rank by what it is - its element, charge, stated H and
 * number of bonds - and, round after round, by its neighbours' ranks and
 * the bonds to them (Morgan's refinement, H. L. Morgan, J. Chem. Doc. 5,
 * 107 (1965)), until the ranks part no further. Atoms alike in every way
 * share a rank; the file's order decides only between them.
 *
 * Its own, not the core's symmetry (perception/symmetry), by design: which
 * N carries an H where the structure does not say is a tautomer drawn, an
 * answer, and the symmetry's classes, ordered by more than these keys,
 * would turn the H of guanine, hypoxanthine and their kin from N1 and N9 to
 * N3 and N9 (kekulize.test, the forms usually drawn, kept as known answers).
 */
function canonicalRanks(atoms: readonly KekuleAtom[], bonds: readonly KekuleBond[]): number[] {
  const near = atoms.map(() => [] as { other: number; order: number }[]);
  for (const b of bonds) {
    near[b.a1]?.push({ other: b.a2, order: b.order });
    near[b.a2]?.push({ other: b.a1, order: b.order });
  }
  const rankOf = (keys: string[]) => {
    const sorted = [...new Set(keys)].sort();
    const at = new Map(sorted.map((k, i) => [k, i]));
    return keys.map((k) => at.get(k)!);
  };
  let rank = rankOf(atoms.map((a, i) => `${canonical(a.el)}|${a.charge ?? 0}|${a.hs ?? "-"}|${near[i].length}`));
  let classes = new Set(rank).size;
  for (let round = 0; round < atoms.length; round++) {
    const next = rankOf(
      rank.map((r, i) => `${String(r).padStart(6, "0")}|${near[i].map((x) => `${String(rank[x.other]).padStart(6, "0")}:${x.order}`).sort().join(",")}`),
    );
    const now = new Set(next).size;
    rank = next;
    if (now === classes) break;
    classes = now;
  }
  return rank;
}
