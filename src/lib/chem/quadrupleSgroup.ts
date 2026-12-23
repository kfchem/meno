/**
 * The quadruple bond in a MOL or SD file: a file's bond types have none ("CTfile Formats", the bond block: 1 to 3, 4 an aromatic bond), so
 * it is written as a triple bond, type 3, with a data Sgroup on its two atoms - its field named `BOND_FIELD`, its data the word
 * "quadruple" - and read back from the two together. A reader that knows nothing of the field has a triple bond, and keeps the word as
 * data on the two atoms.
 *
 * Pure: no DOM, no Tauri, no network.
 */
import type { SgroupMark } from "./molecule";

/** The data field what a bond is beyond its type is written under. */
export const BOND_FIELD = "MENO_BOND";
const QUADRUPLE = "quadruple";

/** What a quadruple bond's data Sgroup holds. */
export const QUADRUPLE_FIELD: NonNullable<SgroupMark["field"]> = { name: BOND_FIELD, data: [QUADRUPLE] };

/**
 * The bond, by its index, that a file's Sgroup says is a quadruple bond: the triple bond between its two atoms. None where the group says
 * something else, or its atoms are no longer joined by a triple bond - changed by another program, which kept the word: the group is then
 * data as any other.
 */
export function quadrupleOf(g: { type: string; atoms: readonly number[]; field?: { name: string; data: readonly string[] } }, bonds: readonly { a1: number; a2: number; type: number }[]): number | null {
  if (g.type !== "DAT" || g.field?.name.trim() !== BOND_FIELD || g.field.data.join("").trim() !== QUADRUPLE || g.atoms.length !== 2) return null;
  const [p, q] = g.atoms;
  const k = bonds.findIndex((b) => b.type === 3 && ((b.a1 === p && b.a2 === q) || (b.a1 === q && b.a2 === p)));
  return k < 0 ? null : k;
}
