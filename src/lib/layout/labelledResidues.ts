/**
 * The residues of a peptide drawn with a group's label for a residue's N (NHAc, NHBoc: the first residue's of a peptide acylated at its N
 * end, its acyl group written with its N as one label): the core's (lib/chem/perception/residues) of the same bonds, the label read as the
 * N it is written for. So the peptide's main chain begins at that residue, as it does with its acyl group drawn out.
 */
import type { Facts } from "../chem/perception/facts";
import type { ChemGraph } from "../chem/perception/graph";
import { residuesOf, type Residues } from "../chem/perception/residues";

/**
 * Whether a label is an N's: NH before a group (NHAc, NHBoc). Its N has its H, its bond to the drawing and the one group, so single bonds
 * only, as a residue's N has: not NO2, N3 or NCO.
 */
const amineLabel = (el: string) => /^NH[A-Z(]/.test(el);

/** The residues of a drawing's graph: the core's as they are where it has no such label. */
export function residuesDrawn(graph: ChemGraph, facts: Facts): Residues {
  if (!graph.atoms.some((a) => amineLabel(a.el))) return facts.residues;
  const read = residuesOf({ ...graph, atoms: graph.atoms.map((a) => (amineLabel(a.el) ? { ...a, el: "N" } : a)) }, facts);
  // (none of them an amino acid alone: its N carries the label's group)
  return new Map([...read].map(([alpha, r]) => [alpha, r.alone && amineLabel(graph.atoms[r.n].el) ? { ...r, alone: false } : r]));
}
