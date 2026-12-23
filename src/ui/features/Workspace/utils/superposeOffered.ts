/**
 * What the right-click menu offers of superposing (docs/WORKSPACE.md, *Superposition*): *Superpose*, for the molecules in 3D selected;
 * and for a superposition, *Separate* and what its structures are told apart by.
 */
import type { Molecule3D } from "../store/types";
import { laidWith } from "./superposition3d";

/** What a right-click was on (Workspace `MenuTarget`). */
type Menu = { kind?: string | null; id?: number | null; selection?: string } | null | undefined;

/**
 * The molecules in 3D a menu is of, in the page's order: with the selection, those it holds - on one of them, or on the page beside them
 * where it is the selection's menu; else the one right-clicked.
 */
function menuMolecules(molecules: readonly Molecule3D[], sel3d: ReadonlySet<number>, menu: Menu): Molecule3D[] {
  if (menu?.kind != null && menu.kind !== "molecule3d") return [];
  const one = menu?.kind === "molecule3d" ? molecules.filter((m) => m.id === menu.id) : [];
  if (menu?.selection === "here" && (menu.kind == null || (menu.id != null && sel3d.has(menu.id)))) return molecules.filter((m) => sel3d.has(m.id));
  return one;
}

/**
 * *Superpose*: the one that stays - the one right-clicked, else the first in the page's order - and the others; none for fewer than two.
 * Offered of a superposition's own too: another of them to stay, or the atoms paired anew for the frames now shown.
 */
export function superposeOffered(molecules: readonly Molecule3D[], sel3d: ReadonlySet<number>, menu: Menu): { stays: number; ids: number[] } | null {
  const of = menuMolecules(molecules, sel3d, menu);
  if (of.length < 2) return null;
  const stays = of.find((m) => menu?.kind === "molecule3d" && m.id === menu.id) ?? of[0];
  return { stays: stays.id, ids: of.filter((m) => m !== stays).map((m) => m.id) };
}

/** *Separate* and *Told apart by*: one superposition's, where the menu is of its structures alone - one of them, or several: a structure of it, and whether they are told apart by paleness. */
export function superpositionOffered(molecules: readonly Molecule3D[], sel3d: ReadonlySet<number>, menu: Menu): { id: number; pale: boolean } | null {
  const of = menuMolecules(molecules, sel3d, menu);
  const id = of[0]?.superposed?.id;
  if (id == null || of.some((m) => m.superposed?.id !== id) || laidWith(molecules, of[0]).length < 2) return null;
  return { id: of[0].id, pale: !!of[0].superposed!.pale };
}
