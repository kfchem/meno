/**
 * The menu's rows of what is seen of a PDB entry's chains (docs/WORKSPACE.md,
 * *Ribbons*): their ribbon and their atoms, each a row whose choices ease
 * open in place. On the molecule's own menu they are of the whole entry; on
 * the menu of atoms selected in it, of the residues those are of and - where
 * the entry has more than one - of their chains, each named in its row.
 */
import { chainPartsShown, chainRuns, chainsShown, residuesAmong, type AtomsDrawn, type ChainsChange, type LayerShown } from "../../../../lib/chem/biopolymer";
import { residueSaid } from "../../../../lib/chem/entryParts";
import type { ChoiceSet } from "../MenuChoice";
import type { Molecule3D } from "../store/types";
import { lookOf, type Look } from "./molecule3d";

/** What each of the atoms' choices is called. */
const ATOMS = { near: "Near what is bound", shown: "Shown", hidden: "Hidden" } as const;

/** A row of something shown or hidden - neither on, where only some of it is shown. */
const shownOrNot = (name: string, now: LayerShown, set: (on: boolean) => void): ChoiceSet => ({
  name,
  now: now === "some" ? "" : ATOMS[now],
  options: [
    { name: ATOMS.shown, on: now === "shown", pick: () => set(true) },
    { name: ATOMS.hidden, on: now === "hidden", pick: () => set(false) },
  ],
});

/** A row of which atoms are drawn - those near what is bound among the choices where any is; none on, where some are otherwise than the rest. */
const whichAtoms = (name: string, now: AtomsDrawn | null, bound: boolean, set: (which: AtomsDrawn) => void): ChoiceSet => ({
  name,
  now: now ? ATOMS[now] : "",
  options: (bound ? (["near", "shown", "hidden"] as const) : (["shown", "hidden"] as const)).map((which) => ({ name: ATOMS[which], on: now === which, pick: () => set(which) })),
});

/** Chains as a row names them. */
const chainsSaid = (chains: readonly string[]): string => (chains.length > 1 ? `${chains.length} chains` : chains[0] ? `chain ${chains[0]}` : "its chain");

/**
 * The chains whose ribbon can be given a colour on the menu of the atoms
 * `among` an entry: those the atoms are of, where any of their ribbons is
 * drawn - and the row's name. None, where there is none to colour.
 */
export function ribbonToColour(m: Pick<Molecule3D, "atoms" | "biopolymer" | "chainsDrawn" | "look">, ribbons: (look: Look) => boolean, among: readonly number[]): { name: string; chains: string[] } | null {
  const bp = m.biopolymer;
  if (!bp) return null;
  const { residues, chains } = residuesAmong(bp, m.atoms, among);
  if (!chains.length || chainPartsShown(bp, m.atoms, ribbons(lookOf(m)), m.chainsDrawn?.[lookOf(m)], chains, residues).ribbon === "hidden") return null;
  return { name: `Ribbon colour of ${chainsSaid(chains)}…`, chains };
}

/**
 * The rows for a molecule in 3D: of all of it, or of the atoms `among` it.
 * None, where it has no chain to draw, or none of the atoms is a chain's -
 * a ligand's. `ribbons`, whether a look draws ribbons of itself; `set` takes
 * the choice made.
 */
export function chainRows(
  m: Pick<Molecule3D, "atoms" | "biopolymer" | "chainsDrawn" | "look">,
  ribbons: (look: Look) => boolean,
  set: (change: ChainsChange) => void,
  among?: readonly number[],
): ChoiceSet[] {
  const bp = m.biopolymer;
  if (!bp) return [];
  const runs = chainRuns(bp, m.atoms);
  if (!runs.length) return [];
  const look = lookOf(m);
  const said = m.chainsDrawn?.[look];
  if (!among) {
    const now = chainsShown(bp, m.atoms, ribbons(look), said);
    return [
      shownOrNot("Ribbon", now.ribbon, (on) => set({ ribbon: on })),
      whichAtoms("Atoms", now.atoms, now.bound, (atoms) => set({ atoms })),
    ];
  }
  const { residues, chains } = residuesAmong(bp, m.atoms, among);
  if (!residues.length) return [];
  const now = chainPartsShown(bp, m.atoms, ribbons(look), said, chains, residues);
  const several = new Set(runs.map((r) => bp.residues[r.residues[0]].chain)).size > 1;
  const ofResidues = residues.length === 1 ? residueSaid(bp.residues[residues[0]]) : `${residues.length} residues`;
  const ofChains = chainsSaid(chains);
  return [
    shownOrNot(`Atoms of ${ofResidues}`, now.residues, (on) => set({ residues, atoms: on })),
    ...(several
      ? [
          whichAtoms(`Atoms of ${ofChains}`, now.atoms, now.bound, (atoms) => set({ chains, atoms })),
          shownOrNot(`Ribbon of ${ofChains}`, now.ribbon, (on) => set({ chains, ribbon: on })),
        ]
      : []),
  ];
}
