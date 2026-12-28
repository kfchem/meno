/**
 * The quadruple bond in a MOL or SD file: a file's bond types have none ("CTfile Formats", the bond block: 1 to 3, 4 an aromatic bond), so
 * it is written as a triple bond, type 3, with a data Sgroup on its two atoms - its field named `BOND_FIELD`, its data the word
 * "quadruple" - and read back from the two together, between two metals. A reader that knows nothing of the field has a triple bond, and
 * keeps the word as data on the two atoms.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import type { SgroupMark } from "./molecule";
import { metal } from "./perception/elements";

/** The data field what a bond is beyond its type is written under. */
export const BOND_FIELD = "MENO_BOND";
const QUADRUPLE = "quadruple";

/** What a quadruple bond's data Sgroup holds. */
export const QUADRUPLE_FIELD: NonNullable<SgroupMark["field"]> = { name: BOND_FIELD, data: [QUADRUPLE] };

/** Whether a data Sgroup, or the mark of one on an atom, is the word "quadruple" under `BOND_FIELD`: said of a bond, whatever that bond is now. */
export const saysQuadruple = (g: { type: string; field?: { name: string; data: readonly string[] } }): boolean =>
  g.type === "DAT" && g.field?.name.trim() === BOND_FIELD && g.field.data.join("").trim() === QUADRUPLE;

/** Whether a triple bond between two atoms, by their symbols, is read as a quadruple one where a file has the word on them: between two metals alone. */
export const readsQuadruple = (p: string, q: string): boolean => metal.has(p) && metal.has(q);

/**
 * The bond, by its index, that a file's Sgroup says is a quadruple bond: the triple bond between its two atoms, both metals. None where the
 * group says something else, where its atoms are no longer joined by a triple bond - changed by another program, which kept the word - or
 * where one is no metal: the group is then data as any other.
 */
export function quadrupleOf(
  g: { type: string; atoms: readonly number[]; field?: { name: string; data: readonly string[] } },
  bonds: readonly { a1: number; a2: number; type: number }[],
  atoms: readonly { symbol: string }[],
): number | null {
  if (!saysQuadruple(g) || g.atoms.length !== 2) return null;
  const [p, q] = g.atoms;
  if (!readsQuadruple(atoms[p]?.symbol ?? "", atoms[q]?.symbol ?? "")) return null;
  const k = bonds.findIndex((b) => b.type === 3 && ((b.a1 === p && b.a2 === q) || (b.a1 === q && b.a2 === p)));
  return k < 0 ? null : k;
}
