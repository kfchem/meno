/**
 * What a part of a molecule in 3D - a PDB entry's ligand - is bonded to
 * outside it: the asparagine that holds a glycan, the residue a covalent
 * inhibitor has reacted with. Each such bond stands in place of a hydrogen,
 * or of a group that left, so that whoever counts an atom's bonds must see
 * it: its hydrogens (./protonate), the SMILES it is held to (./bondOrders).
 * By the molecule's bonds, however it came by them: its file's, or by
 * distance. Pure.
 */
import type { Molecule3D } from "../store/types";
import { bondsAmong } from "../utils/completeness";

/** A file's bond type for a hydrogen bond: in no atom's valence. */
export const HYDROGEN_BOND = 10;

type Bonded = Pick<Molecule3D, "atoms" | "bonds">;

/** The bonds among some atoms of a molecule, each atom by its place among them, but for hydrogen bonds. */
export const boundAmong = (m: Bonded, atoms: readonly number[]) => bondsAmong(m, atoms).filter((b) => b.order !== HYDROGEN_BOND);

/** The bonds from some atoms of a molecule to others, no hydrogen at either end and none a hydrogen bond: each its end among them (`atom`), its other end (`to`) and its order, in the molecule's order. */
export function bondedOut(m: Bonded, atoms: Iterable<number>): { atom: number; to: number; order: number }[] {
  const among = new Set(atoms);
  return m.bonds.flatMap((b) => {
    if (b.order === HYDROGEN_BOND || among.has(b.a1) === among.has(b.a2) || m.atoms[b.a1].el === "H" || m.atoms[b.a2].el === "H") return [];
    return [among.has(b.a1) ? { atom: b.a1, to: b.a2, order: b.order } : { atom: b.a2, to: b.a1, order: b.order }];
  });
}

/** The atoms round a part of a molecule: those it is bonded to outside it, and their own neighbours, which say what those are - an amide's carbon by its oxygen. */
export function roundOf(m: Bonded, atoms: readonly number[]): number[] {
  const first = [...new Set(bondedOut(m, atoms).map((b) => b.to))];
  return [...first, ...new Set(bondedOut(m, [...atoms, ...first]).map((b) => b.to))];
}

/** An atom of a part of a molecule (`atoms`) as a sentence about that part names it: by its name alone where the part is of one residue - "C14" - else with its residue. */
export function calledIn(m: Pick<Molecule3D, "atoms" | "biopolymer">, atoms: readonly number[]): (i: number) => string {
  const bp = m.biopolymer;
  const one = bp && new Set(atoms.map((i) => bp.residueOf[i])).size === 1;
  return (i) => (one && bp.names[i]) || atomCalled(m, i);
}

/** An atom as a sentence names it: by its name in its entry and its residue where it is of an entry - "ND2 of ASN 45 (A)" - or by its element and number, "N3". */
export function atomCalled(m: Pick<Molecule3D, "atoms" | "biopolymer">, i: number): string {
  const bp = m.biopolymer;
  const name = bp?.names[i] || `${m.atoms[i].el}${i + 1}`;
  const r = bp?.residues[bp.residueOf[i]];
  return r ? `${name} of ${r.name} ${r.seq}${r.iCode}${r.chain ? ` (${r.chain})` : ""}` : name;
}
