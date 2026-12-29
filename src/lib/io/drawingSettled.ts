/**
 * What a drawing a reader gives says of its chemistry and Meno's record does
 * not hold as said, settled by the core's own rules (./drawingGiven): its
 * aromatic bonds given single and double bonds (../chem/perception/kekule),
 * as a MOL file's are, and the hydrogens it states held to the core's one
 * count (../chem/perception/hydrogens). The reader only passes on what its
 * file says.
 */
import { isElementSymbol } from "../chem/elements";
import { hydrogenWritten } from "../chem/labelHydrogen";
import { valenceCounts, type CountedAtom, type CountedBond } from "../chem/perception/hydrogens";
import { AROMATIC_BOND, kekulized } from "../chem/perception/kekule";

type Json = Record<string, unknown>;
/** A bond by the places of its two atoms, `is` the bond given: changed in place. */
type Between = { a: number; b: number; is: Json };

/** What was settled: the bonds left single whose ring no single and double bonds alternate in, and, of the atoms, each given an H the file does not place, with those that could have carried it. */
export type Settled = { single: Json[]; chosen: { atom: Json; or: Json[] }[] };

/** The atoms of each part joined by `bonds`, those of a part of no bond left out; and the bonds of each. */
function partsOf(bonds: readonly Between[]): { atoms: number[]; bonds: Between[] }[] {
  const at = new Map<number, Between[]>();
  for (const b of bonds)
    for (const i of [b.a, b.b]) {
      const l = at.get(i);
      if (l) l.push(b);
      else at.set(i, [b]);
    }
  const seen = new Set<number>();
  const parts: { atoms: number[]; bonds: Between[] }[] = [];
  for (const start of at.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const atoms = [start];
    const own = new Set<Between>();
    for (let k = 0; k < atoms.length; k++)
      for (const b of at.get(atoms[k])!) {
        own.add(b);
        for (const i of [b.a, b.b])
          if (!seen.has(i)) {
            seen.add(i);
            atoms.push(i);
          }
      }
    parts.push({ atoms, bonds: [...own] });
  }
  return parts;
}

/** An atom as the double bonds are given by: its element, charge and the hydrogens stated - a label that writes its atom's H (NH, in a pyrrole) by what it writes. */
function kekuleAtom(a: Json): { el: string; hs?: number; charge?: number } {
  const el = a.el as string;
  const charge = a.charge != null ? { charge: a.charge as number } : {};
  const written = isElementSymbol(el) ? null : hydrogenWritten(el);
  if (written?.bonded) return { el: written.on, hs: 1, ...charge };
  return { el, ...(a.hydrogens != null ? { hs: a.hydrogens as number } : {}), ...charge };
}

/**
 * The aromatic bonds among `bonds` (order 4) given single and double bonds.
 * A ring system no alternation of them fits - a carbon left without the
 * double bond it needs, or an atom whose stated hydrogens leave it so - has
 * its aromatic bonds single, every one of them: half a ring's double bonds
 * would say something the file does not. A nitrogen of no stated H left
 * without one carries it, as a MOL file's pyrrole is read.
 */
function aromaticSettled(atoms: readonly Json[], bonds: readonly Between[], out: Settled): void {
  const aromatic = bonds.filter((b) => b.is.order === AROMATIC_BOND);
  if (!aromatic.length) return;
  const systems = partsOf(aromatic);
  const inAromatic = new Set(systems.flatMap((s) => s.atoms));
  // (each structure alone, with only what is bonded to it: what is worked out grows with a structure, not with the page)
  for (const part of partsOf(bonds)) {
    if (!part.atoms.some((i) => inAromatic.has(i))) continue;
    // (in the file's order, which decides between atoms alike in every way)
    const ids = [...part.atoms].sort((p, q) => p - q);
    const place = new Map(ids.map((i, k) => [i, k]));
    const its = ids.map((i) => kekuleAtom(atoms[i]));
    const { orders, left, hChosen, hCould } = kekulized(its, part.bonds.map((b) => ({ a1: place.get(b.a)!, a2: place.get(b.b)!, order: b.is.order as number })));
    part.bonds.forEach((b, k) => {
      if (b.is.order === AROMATIC_BOND) b.is.order = orders[k];
    });
    const without = new Set(left.filter((k) => !((its[k].el === "N" || its[k].el === "P") && its[k].hs == null)).map((k) => ids[k]));
    const refused = new Set(systems.filter((s) => s.atoms.some((i) => without.has(i))).flatMap((s) => (s.bonds.forEach((b) => ((b.is.order = 1), out.single.push(b.is))), s.atoms)));
    const has = new Set(hChosen);
    for (const system of hCould)
      for (const k of system) if (has.has(k) && !refused.has(ids[k])) out.chosen.push({ atom: atoms[ids[k]], or: system.filter((o) => !has.has(o)).map((o) => atoms[ids[o]]) });
  }
}

/** The hydrogens stated of `atoms`, held to the core's count: where the two agree, nothing is kept of them; where they do not, the atom's valence is what its bonds take and those stated. */
function hydrogensSettled(atoms: readonly Json[], bonds: readonly Between[]): void {
  if (!atoms.some((a) => a.hydrogens != null)) return;
  const at = new Map(atoms.map((a, i) => [a.id, i]));
  const { hs, drawn } = valenceCounts(
    atoms as unknown as CountedAtom[],
    bonds.map(({ a, b, is }) => ({ ...is, a, b, ...(Array.isArray(is.endpoints) ? { endpoints: is.endpoints.map((id) => at.get(id)!) } : {}) }) as unknown as CountedBond),
  );
  atoms.forEach((a, i) => {
    if (a.hydrogens != null && a.hydrogens !== hs[i]) a.valence = Math.round(drawn[i]) + (a.hydrogens as number);
    delete a.hydrogens;
  });
}

const settledOf = (atoms: readonly Json[], bonds: readonly Between[], out: Settled): void => {
  aromaticSettled(atoms, bonds, out);
  hydrogensSettled(atoms, bonds);
};

/** The atoms and bonds of a drawing given, settled in place, those of its abbreviations' groups with them - each group bonded, where it is attached, to an atom outside it. */
export function drawingSettled(atoms: readonly Json[], bonds: readonly Json[]): Settled {
  const out: Settled = { single: [], chosen: [] };
  const place = new Map(atoms.map((a, i) => [a.id, i]));
  settledOf(atoms, bonds.map((is) => ({ a: place.get(is.a)!, b: place.get(is.b)!, is })), out);
  for (const { abbrev } of atoms) {
    if (!abbrev) continue;
    const g = abbrev as { atoms: Json[]; bonds: Json[]; attach: number[] };
    const outside = g.attach.map((a, k) => ({ a, b: g.atoms.length + k, is: { order: 1 } }));
    const within: Settled = { single: [], chosen: [] };
    settledOf([...g.atoms, ...outside.map(() => ({ el: "C" }))], [...g.bonds.map((is) => ({ a: is.a1 as number, b: is.a2 as number, is })), ...outside], within);
    out.single.push(...within.single);
  }
  return out;
}
