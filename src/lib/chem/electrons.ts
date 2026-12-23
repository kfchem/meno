/**
 * The electrons of a structure as it is drawn: for each of its connected pieces its charge, how many electrons it has, and which of them
 * are unpaired - what *Check structures* tells a radical by, and a part with no electrons.
 *
 * - **How many**: the atomic numbers of its atoms and of the hydrogens they carry (perception/hydrogens, the one count), less its charge.
 *   None said for a piece with an atom that is no element's - an R, a label Meno does not know.
 * - **Unpaired as drawn**: a doublet's one, a triplet's two. A singlet's two are a pair (perception/lonePairs `unpairedOf`).
 * - **Unpaired as counted**: an atom drawn with no such mark, whose own valence electrons - its element's, less its charge - are not all in
 *   its bonds (perception/overBonded `valenceTaken`): an odd number left has one with no partner, [CH3]'s, Me3Sn's.
 * - **Not said**: an even number left on an atom with a valence orbital empty besides may be a pair or two electrons unpaired - a carbene's
 *   C, a nitrene's N, a lone O atom - and the drawing does not say which. Not so an s2 pair: a lone atom's or ion's two (Sn2+, Tl+), and
 *   the pair tin, lead and bismuth keep in their lower valence (SnCl2), are paired.
 * - **A metal's d electrons**: an atom bonded to a metal that donors coordinate is not judged, a bond to one being a pair either of the two
 *   may have brought. How a transition metal's own electrons are paired a drawing says only where its d count does (./metalHolds
 *   `dElectrons`): d0 and d10, and the d8 of a second- or third-row metal of four donors, square planar and low spin (Pd(II), Pt(II),
 *   Rh(I), Ir(I), Au(III)). Any other - Fe(II) high or low spin - is not said (`beyond`). Zinc, cadmium and mercury keep their d10, and
 *   are counted as a main-group metal is.
 * - **Odd all told**: a piece of an odd number of electrons with none of them found on an atom has one unpaired all the same (Na, Me2Al).
 *
 * A transition metal's unpaired d electrons are never called a radical's (IUPAC, *Compendium of Chemical Terminology*, "radical":
 * paramagnetic metal ions are not normally regarded as radicals).
 */
import { elementOf } from "./elements";
import { dElectrons, groupOf } from "./metalHolds";
import { transitionMetal } from "./perception/elements";
import { VALENCE_ELECTRONS, valenceCounts, type CountedAtom, type CountedBond } from "./perception/hydrogens";
import { unpairedOf } from "./perception/lonePairs";
import { overBonded, valenceTaken } from "./perception/overBonded";

/** A connected piece of a structure and its electrons, its atoms by index. */
export type PieceElectrons = {
  atoms: number[];
  charge: number;
  /** How many electrons it has; null where an atom of it is no element's. */
  electrons: number | null;
  /** Its atoms with an electron unpaired, as drawn or as counted. */
  unpaired: number[];
  /** Its atoms with electrons in no bond that may be paired or not: the drawing does not say. */
  either: number[];
  /** Its atoms whose own electrons a drawing does not tell: a transition metal, an atom that is no element's. */
  beyond: number[];
  /** Its spin multiplicity as drawn, one more than its unpaired electrons; null where the drawing does not say it. */
  multiplicity: number | null;
};

/** The metals that keep an s2 pair in their lower valence, whose bonds are counted as a nonmetal's are: tin(II), lead(II), bismuth(III). */
const KEEPS_PAIR = new Set(["Sn", "Pb", "Bi"]);
/** Zinc, cadmium and mercury: their d shell full in every compound. */
const GROUP_12 = new Set(["Zn", "Cd", "Hg"]);

/** How an atom's electrons in no bond stand, `own` of them its own (its valence electrons less its charge) and `taken` of those in bonds: all paired, one with no partner, or not said. */
function standing(el: string, own: number, taken: number): "paired" | "unpaired" | "either" {
  const left = own - taken;
  // (more bonds than it has electrons for: not counted)
  if (left <= 0) return "paired";
  if (left % 2 !== 0) return "unpaired";
  // (its s and p orbitals - a hydrogen's one - less those its bonds and pairs take)
  const empty = (el === "H" ? 1 : 4) - taken - left / 2;
  return empty > 0 && !(left === 2 && (taken === 0 || KEEPS_PAIR.has(el))) ? "either" : "paired";
}

/** The metals of the second and third rows of the d block. */
const heavier = (el: string): boolean => (elementOf(el)?.number ?? 0) >= 39;

/**
 * Whether the drawing says a transition metal's own electrons are all paired: its d count none, ten, or eight on a heavier one of four
 * donors. `hs`: the hydrogens of each atom, each an atom of its own here, as the count takes a donor's charge from the bonds it has.
 */
function dPaired(atoms: readonly CountedAtom[], bonds: readonly CountedBond[], hs: readonly number[], metal: number): boolean {
  const near = bonds.filter((b) => !b.hydrogen && (b.a === metal || b.b === metal));
  // (a lone neutral atom's are shared between its s and d orbitals: Ni 3d8 4s2)
  if (!near.length && !hs[metal] && !atoms[metal].charge) return false;
  const all = atoms.map((a) => ({ el: a.el, charge: a.charge ?? 0, ...(a.radical ? { radical: a.radical } : {}) }));
  const joined = bonds.flatMap((b) => (b.hydrogen ? [] : [{ a: b.a, b: b.b, order: b.order, ...(b.dative || b.coordination ? { dative: true } : {}) }]));
  hs.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      joined.push({ a: i, b: all.length, order: 1 });
      all.push({ el: "H", charge: 0 });
    }
  });
  // (a donor drawn to a second metal as well - a chloride between two Pd - brings its charge once, to the two together: half of it to
  //  each, which is halfway between its count with that other bond, a second pair lent, and without it. To three or more: not told)
  const others = (b: { a: number; b: number; dative?: boolean }, x: number) => !b.dative && (b.a === x || b.b === x) && b.a !== metal && b.b !== metal && transitionMetal.has(all[b.a === x ? b.b : b.a].el);
  const donors = joined.flatMap((b) => (!b.dative && (b.a === metal || b.b === metal) ? [b.a === metal ? b.b : b.a] : []));
  const between = donors.filter((x) => joined.some((b) => others(b, x)));
  if (between.some((x) => joined.filter((b) => others(b, x)).length > 1)) return false;
  const whole = dElectrons(all, joined, metal);
  const alone = between.length ? dElectrons(all, joined.filter((b) => !between.some((x) => others(b, x))), metal) : whole;
  if (whole == null || alone == null) return false;
  const d = (whole + alone) / 2;
  return (d === 0 && (groupOf(atoms[metal].el) ?? 0) <= 8) || d === 10 || (d === 8 && near.length + hs[metal] === 4 && heavier(atoms[metal].el));
}

/**
 * Each atom's hydrogens (./perception/hydrogens `valenceCounts`), a carbon bound through its pi system giving one of its four bonds to
 * that system: where no multiple bond of its own is drawn, nor a charge, nor an unpaired electron, one fewer - the fifth CH of a
 * cyclopentadienyl ring drawn with two double bonds, an allyl's other CH2.
 */
function boundHydrogens(atoms: readonly CountedAtom[], bonds: readonly (CountedBond & { endpoints?: readonly number[] })[]): number[] {
  const { hs } = valenceCounts(atoms, bonds);
  const bound = new Set(bonds.flatMap((b) => b.endpoints ?? []));
  if (!bound.size) return hs;
  for (const b of bonds) if (b.order > 1 && !b.hydrogen) for (const end of [b.a, b.b]) bound.delete(end);
  return hs.map((n, i) => (n > 0 && bound.has(i) && atoms[i].el === "C" && atoms[i].hs == null && !atoms[i].charge && !atoms[i].radical ? n - 1 : n));
}

/**
 * The electrons of each connected piece of a structure (`PieceElectrons`), in the order of their first atoms. `unnamed`: its atoms that
 * are no element's; `stars`: those that stand for the centre of a pi system, whose `endpoints` its bond holds, and are no atoms.
 */
export function electronsOf(
  atoms: readonly CountedAtom[],
  bonds: readonly (CountedBond & { endpoints?: readonly number[] })[],
  { unnamed = new Set(), stars = new Set() }: { unnamed?: ReadonlySet<number>; stars?: ReadonlySet<number> } = {},
): PieceElectrons[] {
  const hs = boundHydrogens(atoms, bonds);
  const taken = valenceTaken(atoms, bonds);
  const over = overBonded(atoms, bonds);
  // (each atom's piece, by its lowest atom: a star's with its pi system's)
  const root = atoms.map((_, i) => i);
  const find = (i: number): number => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  const join = (a: number, b: number) => {
    const [p, q] = [find(a), find(b)];
    root[Math.max(p, q)] = Math.min(p, q);
  };
  const inPi = new Set<number>();
  for (const b of bonds) {
    if (b.hydrogen || !atoms[b.a] || !atoms[b.b]) continue;
    join(b.a, b.b);
    for (const end of b.endpoints ?? []) {
      join(b.a, end);
      inPi.add(end);
    }
  }
  const pieces = new Map<number, number[]>();
  atoms.forEach((_, i) => {
    if (stars.has(i)) return;
    const k = find(i);
    pieces.set(k, [...(pieces.get(k) ?? []), i]);
  });
  return [...pieces.values()].map((at): PieceElectrons => {
    const charge = at.reduce((q, i) => q + (atoms[i].charge ?? 0), 0);
    const known = at.every((i) => !unnamed.has(i) && elementOf(atoms[i].el));
    const electrons = known ? at.reduce((n, i) => n + elementOf(atoms[i].el)!.number + hs[i], 0) - charge : null;
    const unpaired: number[] = [];
    const either: number[] = [];
    const beyond: number[] = [];
    const metals: number[] = [];
    let alone = 0;
    for (const i of at) {
      const { el, charge: q = 0, radical } = atoms[i];
      if (unnamed.has(i)) {
        beyond.push(i);
        continue;
      }
      if (radical) {
        const n = unpairedOf(radical);
        alone += n;
        if (n) unpaired.push(i);
        continue;
      }
      if (transitionMetal.has(el) && !GROUP_12.has(el)) {
        if (!dPaired(atoms, bonds, hs, i)) beyond.push(i);
        else metals.push(i);
        continue;
      }
      const own = VALENCE_ELECTRONS[el];
      const t = taken[i];
      if (own == null || t == null || over.has(i) || inPi.has(i)) continue;
      // (its bonds and hydrogens: those stated are in `taken`, those counted are not)
      const how = standing(el, own - q, t + (atoms[i].hs == null ? hs[i] : 0));
      if (how === "unpaired") {
        alone += 1;
        unpaired.push(i);
      } else if (how === "either") either.push(i);
    }
    // (an odd count that no other atom answers for: a transition metal's own are not all paired, whatever its d count was read as)
    if (metals.length && electrons != null && (electrons - alone) % 2 !== 0) beyond.push(...metals);
    const said = electrons != null && !beyond.length && !either.length;
    // (an electron left over, all told, that no atom was found to have: one more unpaired)
    const multiplicity = said ? alone + ((electrons - alone) % 2 !== 0 ? 1 : 0) + 1 : null;
    return { atoms: at, charge, electrons, unpaired, either, beyond, multiplicity };
  });
}
