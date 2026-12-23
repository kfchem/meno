/**
 * The menu's rows of what is seen of a PDB entry's chains (docs/WORKSPACE.md,
 * *Ribbons*): their ribbon and their atoms, each a row whose choices ease
 * open in place. On the molecule's own menu they are of the whole entry; on
 * the menu of atoms selected in it, of the residues those are of and - where
 * the entry has more than one - of their chains, each named in its row.
 */
import { chainPartsShown, chainRuns, chainsShown, residuesAmong, type BioResidue, type ChainsChange, type LayerShown } from "../../../../lib/chem/biopolymer";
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

/** A residue as its rows name it: its name and number. */
const residueName = (r: BioResidue) => `${r.name} ${r.seq}${r.iCode}`;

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
      {
        name: "Atoms",
        now: now.atoms ? ATOMS[now.atoms] : "",
        options: (now.bound ? (["near", "shown", "hidden"] as const) : (["shown", "hidden"] as const)).map((which) => ({ name: ATOMS[which], on: now.atoms === which, pick: () => set({ atoms: which }) })),
      },
    ];
  }
  const { residues, chains } = residuesAmong(bp, m.atoms, among);
  if (!residues.length) return [];
  const now = chainPartsShown(bp, m.atoms, ribbons(look), said, chains, residues);
  const several = new Set(runs.map((r) => bp.residues[r.residues[0]].chain)).size > 1;
  const ofResidues = residues.length === 1 ? residueName(bp.residues[residues[0]]) : `${residues.length} residues`;
  const ofChains = chains.length > 1 ? `${chains.length} chains` : chains[0] ? `chain ${chains[0]}` : "its chain";
  return [
    shownOrNot(`Atoms of ${ofResidues}`, now.residues, (on) => set({ residues, atoms: on })),
    ...(several
      ? [
          shownOrNot(`Atoms of ${ofChains}`, now.atoms, (on) => set({ chains, atoms: on })),
          shownOrNot(`Ribbon of ${ofChains}`, now.ribbon, (on) => set({ chains, ribbon: on })),
        ]
      : []),
  ];
}
