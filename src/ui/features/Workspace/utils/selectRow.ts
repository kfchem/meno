/**
 * The *Select* row of the menu of atoms selected in a PDB entry
 * (docs/WORKSPACE.md, *Selecting in an entry*): the residues they are of,
 * the whole ligand, the residues near those, their chains, the water - one
 * picked is the selection, and what the menu does is done to it.
 */
import { atomsOfResidues, residueSaid, residuesNear, residuesOfAtoms, residuesOfChains, waterOf } from "../../../../lib/chem/entryParts";
import { isWater } from "../../../../lib/chem/biopolymer";
import type { ChoiceSet } from "../MenuChoice";
import type { Molecule3D } from "../store/types";
import { ligandOf } from "./completeness";

const same = (a: readonly number[], b: ReadonlySet<number>) => a.length === b.size && a.every((i) => b.has(i));

/**
 * The row for the atoms `from` of a molecule - those selected as its menu
 * opened, so that every choice is still there once one is picked -
 * `selected`, the atoms selected now: the choice they are is the one on.
 * `places`, where its atoms stand in the frame shown; `set` takes the atoms
 * picked. None for a molecule that is no entry, or for no atoms; and no
 * choice that is the whole entry, which is its own menu's.
 */
export function selectRow(
  m: Pick<Molecule3D, "atoms" | "bonds" | "biopolymer">,
  from: readonly number[],
  selected: readonly number[],
  places: ArrayLike<number>,
  set: (atoms: number[]) => void,
): ChoiceSet | null {
  const bp = m.biopolymer;
  const residues = bp ? residuesOfAtoms(bp, from) : [];
  if (!bp || !residues.length) return null;
  const offered: { name: string; atoms: number[] }[] = [];
  const offer = (name: string, atoms: number[]) => {
    if (!atoms.length || atoms.length === m.atoms.length) return;
    const held = new Set(atoms);
    // (the same atoms under two names - a chain selected whole, its residues and it - offered once, by the later: the wider says more)
    const already = offered.findIndex((o) => same(o.atoms, held));
    if (already >= 0) offered.splice(already, 1);
    offered.push({ name, atoms });
  };
  const chains = [...new Set(residues.map((r) => bp.residues[r].chain))];
  const chainsSaid = chains.length > 1 ? `${chains.length} chains` : `chain ${chains[0]}`;
  const own = atomsOfResidues(bp, residues);
  const ofChains = residuesOfChains(bp, chains);
  const water = residues.every((r) => isWater(bp.residues[r]));
  // (what they are called in "Near ...": the one residue, the chains, or these)
  const said = residues.length === 1 ? residueSaid(bp.residues[residues[0]]) : ofChains.length === residues.length && chains[0] !== "" ? chainsSaid : "these residues";
  offer(residues.length === 1 ? said : `${residues.length.toLocaleString("en")} residues`, own);
  const ligand = ligandOf(m, from);
  if (ligand && residuesOfAtoms(bp, ligand).length > residues.length) offer("Whole ligand", ligand);
  offer(`Near ${said}`, atomsOfResidues(bp, residuesNear(bp, places, residues)));
  if (water) offer("All water", atomsOfResidues(bp, waterOf(bp)));
  else if (chains.every((c) => c !== "")) offer(chainsSaid[0].toUpperCase() + chainsSaid.slice(1), atomsOfResidues(bp, ofChains));
  if (!offered.length) return null;
  const now = new Set(selected);
  const options = offered.map((o) => ({ name: o.name, on: same(o.atoms, now), pick: () => set(o.atoms) }));
  return { name: "Select", now: options.find((o) => o.on)?.name ?? "", options };
}
