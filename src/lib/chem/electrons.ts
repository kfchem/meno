/**
 * The electrons of a structure as it is drawn: for each of its connected pieces its charge, how many electrons it has, and which of them
 * are unpaired - what *Check structures* tells a radical by, and a part with no electrons.
 *
 * - **How many**: the atomic numbers of its atoms and of the hydrogens they carry (perception/hydrogens, the one count), less its charge.
 *   None said for a piece with an atom that is no element's - an R, a label Meno does not know. A substituent at a variable place, a file's
 *   bond to one of several atoms, is on one of them, in place of a hydrogen.
 * - **Unpaired as drawn**: a doublet's one, a triplet's two. A singlet's two are a pair (perception/lonePairs `unpairedOf`). Not a doublet
 *   on an atom bound to a metal through its pi system with no double bond of its own - the fifth carbon of a neutral Cp, an allyl's end:
 *   that electron is the pi system's, shared with the metal as a bond's is. One on a carbon with its double bond drawn is a radical's.
 * - **Unpaired as counted**: an atom drawn with no such mark, whose own valence electrons - its element's, less its charge - are not all in
 *   its bonds (perception/overBonded `valenceTaken`): an odd number left has one with no partner, [CH3]'s, Me3Sn's.
 * - **Not said**: an even number left on an atom with a valence orbital empty besides may be a pair or two electrons unpaired - a carbene's
 *   C, a nitrene's N, a lone O atom - and the drawing does not say which. Not so an s2 pair: a lone atom's or ion's two (Sn2+, Tl+), and
 *   the pair tin, lead and bismuth keep in their lower valence (SnCl2), are paired.
 * - **A metal's d electrons**: an atom bonded to a metal that donors coordinate is not judged, a bond to one being a pair either of the two
 *   may have brought. How a transition metal's own electrons are paired a drawing says only where its d count does (./metalHolds
 *   `dElectrons`, an oxo's two bonds two charges: OsO4 is d0; a cyclopentadienyl's, an allyl's or a hydride's one: Cp2TiCl2 and Cp2ZrHCl
 *   are d0): d0 and d10, and the d8 of a second- or third-row metal of four donors, square planar and low spin (Pd(II), Pt(II), Rh(I),
 *   Ir(I), Au(III)). Any other - Fe(II) high or low spin - is not said (`beyond`).
 *   Zinc, cadmium and mercury keep their d10, and are counted as a main-group metal is.
 * - **O=O**: oxygen's ground state has two unpaired electrons, a triplet's, in orbitals no line drawn shows; alone, uncharged and unmarked it
 *   is told of (`oxygen`), and its multiplicity not said: singlet oxygen is drawn so too.
 * - **Odd all told**: a piece of an odd number of electrons with none of them found on an atom has one unpaired all the same (Na, Me2Al).
 *
 * A transition metal's unpaired d electrons are never called a radical's (IUPAC, *Compendium of Chemical Terminology*, "radical":
 * paramagnetic metal ions are not normally regarded as radicals).
 */
import { elementOf } from "./elements";
import { dElectrons, groupOf } from "./metalHolds";
import { hydrogenIsotope, transitionMetal } from "./perception/elements";
import { faceOnSystems } from "./perception/faceOn";
import { VALENCE_ELECTRONS, valenceCounts, type CountedAtom, type CountedBond } from "./perception/hydrogens";
import { valenceOrders } from "./perception/kekule";
import { unpairedOf } from "./perception/lonePairs";
import { overBonded, valenceTaken } from "./perception/overBonded";

/** A bond as the electrons are counted by it: a multi-centre bond's besides, the atoms it holds by index (`endpoints`) - all of them, or any one (`attach`). */
export type ElectronBond = CountedBond & { endpoints?: readonly number[]; attach?: "all" | "any" };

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
  /** Whether it is oxygen, O2, drawn O=O and nothing marked on it (`isOxygen`). */
  oxygen?: true;
  /** Its spin multiplicity as drawn, one more than its unpaired electrons; null where the drawing does not say it. */
  multiplicity: number | null;
};

/** Whether the atoms of one molecule are oxygen, O2, with nothing said of its electrons: two O bonded to each other alone, no charge, no electron marked, no hydrogen. */
export const isOxygen = (atoms: readonly Pick<CountedAtom, "el" | "charge" | "radical" | "hs">[]): boolean =>
  atoms.length === 2 && atoms.every((a) => a.el === "O" && !a.charge && !a.radical && !a.hs);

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

/** An atom's atomic number; none of what is no element. */
const numberOf = (el: string): number | undefined => elementOf(el)?.number;

/** The elements whose atom bonded to a metal alone, by a double bond, is an oxo or its like: two charges. */
const OXO = new Set(["O", "S", "Se", "Te"]);

/** A structure as its metals' d electrons are counted by: each atom's hydrogens (`hs`), each bond's order, an aromatic one's by a Kekule structure's, and the bonds at each atom. */
type Metals = { atoms: readonly CountedAtom[]; bonds: readonly ElectronBond[]; hs: readonly number[]; orders: readonly number[]; at: readonly (readonly number[])[] };

/** `Metals` of a structure. */
function metalsOf(atoms: readonly CountedAtom[], bonds: readonly ElectronBond[], hs: readonly number[]): Metals {
  const at: number[][] = atoms.map(() => []);
  bonds.forEach((b, k) => {
    if (b.hydrogen) return;
    at[b.a]?.push(k);
    if (b.b !== b.a) at[b.b]?.push(k);
  });
  const orders = valenceOrders(atoms, bonds);
  return { atoms, bonds, hs, orders: bonds.map((b, k) => (b.dative || b.coordination ? b.order : orders[k])), at };
}

/**
 * The ligands a metal is bound to by their pi system, each by the metal's bonds to it: one to its middle, or a line to each of its atoms, as
 * Meno reads such lines everywhere (./perception/faceOn) - an alkene's two too, but for a C=C that may be an alkyne's complex.
 */
function piLigands(metal: number, { atoms, bonds, at }: Metals): { bonds: number[]; atoms: readonly number[] }[] {
  const held = at[metal].flatMap((k) => (bonds[k].endpoints?.length && bonds[k].attach !== "any" ? [{ bonds: [k], atoms: bonds[k].endpoints! }] : []));
  const drawn = faceOnSystems(atoms, bonds).flatMap((s) => (s.metal === metal && s.lines.length ? [{ bonds: s.lines, atoms: s.atoms }] : []));
  return [...held, ...drawn];
}

/**
 * What such a ligand takes from its metal, as the ionic count has it, the charge drawn on it left out: 1 of an odd number of carbons, three
 * or five - an allyl's, a cyclopentadienyl's -, 0 of an even one, two, six, or four in a row - an alkene's, an arene's, a diene's. Null
 * where that is not told: a ring of four, seven or eight, which takes none or two; an atom that is no carbon; a double bond that leaves it
 * (a fulvene's); one bound to a second metal as well.
 */
function piCharge(pi: { bonds: number[]; atoms: readonly number[] }, { atoms, bonds, orders, at }: Metals): number | null {
  const of = new Set(pi.atoms);
  const n = of.size;
  if (n < 2 || n > 6 || pi.atoms.some((i) => atoms[i].el !== "C" || atoms[i].radical === "triplet")) return null;
  if (bonds.some((b, k) => !pi.bonds.includes(k) && b.endpoints?.some((i) => of.has(i)))) return null;
  let within = 0;
  for (const i of of)
    for (const k of at[i]) {
      if (pi.bonds.includes(k)) continue;
      const y = bonds[k].a === i ? bonds[k].b : bonds[k].a;
      if (of.has(y)) within += 0.5;
      else if (orders[k] !== 1 || transitionMetal.has(atoms[y].el)) return null;
    }
  if (n === 4 && within !== 3) return null;
  const takes = (n % 2) + pi.atoms.reduce((q, i) => q + (atoms[i].charge ?? 0), 0);
  return takes === 0 || takes === 1 ? takes : null;
}

/**
 * Whether the drawing says a transition metal's own electrons are all paired: its d count none, ten, or eight on a heavier one of four
 * donors, none of them a pi system. Read from the metal, its donors and the atoms on them alone, whatever the size of the rest; each hydrogen of theirs an atom of
 * its own, as the count takes a donor's charge from the bonds it has.
 */
function dPaired(metals: Metals, metal: number): boolean {
  const { atoms, bonds, hs, orders, at } = metals;
  const near = at[metal];
  // (a lone neutral atom's are shared between its s and d orbitals: Ni 3d8 4s2)
  if (!near.length && !hs[metal] && !atoms[metal].charge) return false;
  const far = (k: number, i: number) => (bonds[k].a === i ? bonds[k].b : bonds[k].a);
  // (an oxo, bonded to the metal alone: two charges, its bond counted here)
  const oxo = near.filter((k) => {
    const x = far(k, metal);
    return !bonds[k].dative && !bonds[k].coordination && orders[k] === 2 && OXO.has(atoms[x].el) && !atoms[x].charge && !atoms[x].radical && !hs[x] && at[x].length === 1;
  });
  // (a hydride, on the metal alone, drawn as an atom or not: one charge, counted here)
  const hydrides = near.filter((k) => {
    const x = far(k, metal);
    return !bonds[k].dative && !bonds[k].coordination && orders[k] === 1 && atoms[x].el === "H" && !atoms[x].charge && !atoms[x].radical && at[x].length === 1;
  });
  // (what is bound by its pi system: its charge counted here too)
  const pi = piLigands(metal, metals);
  const charges = pi.map((p) => piCharge(p, metals));
  if (charges.some((q) => q == null)) return false;
  const ofPi = new Set(pi.flatMap((p) => p.bonds));
  const own = near.filter((k) => !oxo.includes(k) && !hydrides.includes(k) && !ofPi.has(k));
  const here: number[] = [];
  const place = new Map<number, number>();
  const put = (i: number): number => {
    if (!place.has(i)) place.set(i, here.push(i) - 1);
    return place.get(i)!;
  };
  put(metal);
  const taken = new Set([...own, ...own.flatMap((k) => at[far(k, metal)])]);
  const joined = [...taken].map((k) => ({ a: put(bonds[k].a), b: put(bonds[k].b), order: orders[k], ...(bonds[k].dative || bonds[k].coordination ? { dative: true } : {}) }));
  const all = here.map((i) => ({ el: atoms[i].el, charge: atoms[i].charge ?? 0, ...(atoms[i].radical ? { radical: atoms[i].radical } : {}) }));
  for (const i of new Set(own.map((k) => far(k, metal))))
    for (let k = 0; k < hs[i]; k++) {
      joined.push({ a: place.get(i)!, b: all.length, order: 1 });
      all.push({ el: "H", charge: 0 });
    }
  // (a donor drawn to a second metal as well - a chloride between two Pd - brings its charge once, to the two together: half of it to
  //  each, which is halfway between its count with that other bond, a second pair lent, and without it; an oxo, two charges, one to each
  //  either way. The other metal stands there as no transition metal, so that nothing but this halving shares the donor. To three or more:
  //  not told)
  const others = (b: { a: number; b: number; dative?: boolean }, x: number) => !b.dative && (b.a === x || b.b === x) && b.a !== 0 && b.b !== 0 && transitionMetal.has(all[b.a === x ? b.b : b.a].el);
  const donors = joined.flatMap((b) => (!b.dative && (b.a === 0 || b.b === 0) ? [b.a === 0 ? b.b : b.a] : []));
  const between = donors.filter((x) => joined.some((b) => others(b, x)));
  if (between.some((x) => joined.filter((b) => others(b, x)).length > 1)) return false;
  const whole = dElectrons(all.map((a, i) => (i && transitionMetal.has(a.el) ? { ...a, el: "Mg" } : a)), joined, 0);
  const alone = between.length ? dElectrons(all, joined.filter((b) => !between.some((x) => others(b, x))), 0) : whole;
  if (whole == null || alone == null) return false;
  const d = (whole + alone) / 2 - 2 * oxo.length - hydrides.length - hs[metal] - charges.reduce<number>((q, x) => q + x!, 0);
  return (d === 0 && (groupOf(atoms[metal].el) ?? 0) <= 8) || d === 10 || (d === 8 && !pi.length && near.length + hs[metal] === 4 && heavier(atoms[metal].el));
}

/**
 * The atoms bound to a metal through their pi system that have no double or triple bond of their own drawn (`orders`): each gives one of
 * its bonds to that system - the fifth CH of a cyclopentadienyl ring drawn with two double bonds, an allyl's other CH2.
 */
function givenToPi(bonds: readonly ElectronBond[], orders: readonly number[]): Set<number> {
  const given = new Set(bonds.flatMap((b) => b.endpoints ?? []));
  if (given.size) bonds.forEach((b, k) => orders[k] > 1 && !b.hydrogen && [b.a, b.b].forEach((end) => given.delete(end)));
  return given;
}

/**
 * A bond to one of several atoms, which one not said (a file's variable attachment: a methyl at any place of a ring), as the bond it is,
 * to the first of them with a hydrogen to give for it: which one changes no count.
 */
function atOnePlace(atoms: readonly CountedAtom[], bonds: readonly ElectronBond[], stars: ReadonlySet<number>): { atoms: readonly CountedAtom[]; bonds: readonly ElectronBond[] } {
  const placed = { atoms: [...atoms], bonds: [...bonds] };
  bonds.forEach(({ endpoints, attach, coordination: _, ...b }, k) => {
    if (attach !== "any" || !endpoints?.length) return;
    const { hs } = valenceCounts(placed.atoms, placed.bonds);
    const to = endpoints.find((i) => hs[i] >= b.order) ?? endpoints[0];
    placed.bonds[k] = { ...b, a: stars.has(b.a) ? b.b : b.a, b: to };
    // (its hydrogens stated: one of them is the one replaced)
    const { hs: stated } = placed.atoms[to];
    if (stated != null) placed.atoms[to] = { ...placed.atoms[to], hs: Math.max(0, stated - b.order) };
  });
  return placed;
}

/**
 * The electrons of each connected piece of a structure (`PieceElectrons`), in the order of their first atoms. `unnamed`: its atoms that
 * are no element's; `stars`: those that stand for the centre of a pi system, whose `endpoints` its bond holds, and are no atoms;
 * `together`: atoms of one piece whatever bonds are drawn between them.
 */
export function electronsOf(
  givenAtoms: readonly CountedAtom[],
  drawnBonds: readonly ElectronBond[],
  { unnamed = new Set(), stars = new Set(), together = [] }: { unnamed?: ReadonlySet<number>; stars?: ReadonlySet<number>; together?: readonly number[] } = {},
): PieceElectrons[] {
  // (a D and a T each a hydrogen, by its isotope's own symbol)
  const drawnAtoms = givenAtoms.some((a) => hydrogenIsotope.has(a.el)) ? givenAtoms.map((a) => (hydrogenIsotope.has(a.el) ? { ...a, el: "H" } : a)) : givenAtoms;
  const { atoms, bonds } = drawnBonds.some((b) => b.attach === "any") ? atOnePlace(drawnAtoms, drawnBonds, stars) : { atoms: drawnAtoms, bonds: drawnBonds };
  // (each atom's hydrogens by the one count, which gives those of a ligand bound to a metal by its face)
  const { hs } = valenceCounts(atoms, bonds);
  // (the atoms that give a bond to a pi system bound to a metal: a doublet drawn on one is that bond's)
  const given = bonds.some((b) => b.endpoints?.length) ? givenToPi(bonds, valenceOrders(atoms, bonds)) : new Set<number>();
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
  for (const i of together) join(together[0], i);
  const pieces = new Map<number, number[]>();
  atoms.forEach((_, i) => {
    if (stars.has(i)) return;
    const k = find(i);
    const piece = pieces.get(k);
    if (piece) piece.push(i);
    else pieces.set(k, [i]);
  });
  let metalsRead: Metals | null = null;
  return [...pieces.values()].map((at): PieceElectrons => {
    const charge = at.reduce((q, i) => q + (atoms[i].charge ?? 0), 0);
    const known = at.every((i) => !unnamed.has(i) && numberOf(atoms[i].el) != null);
    const electrons = known ? at.reduce((n, i) => n + numberOf(atoms[i].el)! + hs[i], 0) - charge : null;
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
      // (a doublet on an atom that gives a bond to a pi system on a metal is that bond's electron, no radical's)
      if (radical && !(radical === "doublet" && given.has(i))) {
        const n = unpairedOf(radical);
        alone += n;
        if (n) unpaired.push(i);
        continue;
      }
      if (transitionMetal.has(el) && !GROUP_12.has(el)) {
        if (!dPaired((metalsRead ??= metalsOf(atoms, bonds, hs)), i)) beyond.push(i);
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
    const oxygen = !unpaired.length && isOxygen(at.map((i) => ({ ...atoms[i], hs: hs[i] })));
    const said = electrons != null && !beyond.length && !either.length && !oxygen;
    // (an electron left over, all told, that no atom was found to have: one more unpaired)
    const multiplicity = said ? alone + ((electrons - alone) % 2 !== 0 ? 1 : 0) + 1 : null;
    return { atoms: at, charge, electrons, unpaired, either, beyond, multiplicity, ...(oxygen ? { oxygen } : {}) };
  });
}
