/**
 * A molecule in 3D whose file leaves out its hydrogens, where they can go on in one way only (lib/chem/hydrogensOneWay): given them, and
 * said - *Hydrogens added: C7H8* - where it was refused before (docs/WORKSPACE.md, *Hydrogens that can go on in one way only*). One that
 * can take them in two ways or more is asked about, or refused, as every skeleton is. Its atoms' places and its bonds' orders stay as
 * they are, and the molecule on the page as well: what goes on - to a step, a drawing, a file - is a copy with its hydrogens.
 */
import { oneWayOnly } from "../../../../lib/chem/hydrogensOneWay";
import { formulaOf as formulaText } from "../../../../lib/io/coordinates";
import type { Molecule3D } from "../store/types";
import { isSkeleton } from "../utils/completeness";
import { drawnAs, moleculeProtonated, protonationOf } from "./protonate";

/** `m` with its hydrogens, where it lacks them all and can take them in one way only; null where it has them, or can take them in more. */
export function withHydrogensOneWay<M extends Omit<Molecule3D, "id">>(m: M): M | null {
  if (m.biopolymer || m.bondOrders === "unknown" || m.bondOrders === "estimated" || !isSkeleton(m)) return null;
  const bare = { ...m, id: 0 };
  const how = protonationOf(bare, null);
  if (!how || how.why || how.sites.length || how.atoms.length !== m.atoms.length) return null;
  const none = { forms: [], charges: new Map<number, number>() };
  const drawn = drawnAs(how, none);
  if ("why" in drawn) return null;
  const atoms = how.part.atoms.map((a, k) => ({ el: a.el, x: m.atoms[how.atoms[k]].x, y: m.atoms[how.atoms[k]].y, z: m.atoms[how.atoms[k]].z, charge: a.charge, radical: a.radical }));
  const bonds = how.part.bonds.map((b, k) => ({ a1: b.a1, a2: b.a2, order: drawn.orders[k] }));
  if (!oneWayOnly(atoms, bonds, drawn.hydrogens, how.aromatic)) return null;
  try {
    // (its bonds as they came, an aromatic ring's aromatic; its hydrogens chosen by nobody, so not said to be)
    const { atoms: all, bonds: joined, drawnFrom, fileResidues } = moleculeProtonated(bare, how, none);
    return { ...m, atoms: all, bonds: [...m.bonds, ...joined.slice(m.bonds.length)], ...(drawnFrom ? { drawnFrom } : {}), ...(fileResidues ? { fileResidues } : {}) };
  } catch {
    // (an atom with more bonds than it can have, or no place for a hydrogen)
    return null;
  }
}

/** The most formulas its line names. */
const NAMED = 3;

/** What was added, in one short line: "Hydrogens added: C7H8" - each molecule's formula with its hydrogens, each once, the first three; none, nothing. */
export function hydrogensAddedSaid(given: readonly { atoms: readonly { el: string }[] }[]): string | undefined {
  const formulas = [...new Set(given.map((m) => formulaText(m.atoms)))];
  if (!formulas.length) return undefined;
  const more = formulas.length - NAMED;
  return `Hydrogens added: ${formulas.slice(0, NAMED).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}
