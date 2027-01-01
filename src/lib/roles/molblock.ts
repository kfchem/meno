import { writeMolfile, type WriterModel } from "../chem/molWriter";
import { labelRead, standingBeside } from "../chem/labelRead";
import { isElementSymbol } from "../chem/elements";
import { groupSymbols } from "../chem/symbolOnBonds";

export { isElementSymbol };

/**
 * The structure as a plugin is asked about it: a V3000 MOL block, with every
 * label that is not an element - an abbreviation, an R group, any text - as
 * an atom of no element ("*"), which it neither counts bonds on nor gives
 * hydrogens; and a query bond as the bond it is drawn as, since
 * what is asked about is a structure, not a search.
 */
export function chemMolblock(model: WriterModel): string {
  const beside = standingBeside(model);
  // (as the writer reads it on its bonds: PhHC on the left of its bond, and no MeOH on a carbon)
  const known = (a: WriterModel["atoms"][number]) => !!labelRead(a, beside(a.id));
  // (an element's symbol that stands for a group there, Ar on a bond, is no element: ../chem/symbolOnBonds)
  const groups = groupSymbols(model);
  return writeMolfile(
    {
      // (an abbreviation is written out, as the dictionary or the file has it)
      atoms: model.atoms.map((a) =>
        (isElementSymbol(a.el) && !groups.has(a.id)) || a.abbrev || known(a)
          ? a
          : { ...a, el: "*", list: undefined, rgroups: undefined },
      ),
      bonds: model.bonds.map((b) => (b.query ? { ...b, query: undefined } : b)),
    },
    { version: "V3000" },
  );
}

/**
 * Which model atom and bond each of the block's atoms and bonds is, by
 * position: the writer lists every atom in order, and every bond whose atoms
 * are both there.
 */
export function molIndex<
  A extends { id: number },
  B extends { a: number; b: number },
>(model: { atoms: A[]; bonds: B[] }): { atoms: A[]; bonds: B[] } {
  const ids = new Set(model.atoms.map((a) => a.id));
  return {
    atoms: model.atoms,
    bonds: model.bonds.filter((b) => ids.has(b.a) && ids.has(b.b)),
  };
}
