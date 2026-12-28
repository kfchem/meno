/** Where a card that asks about a molecule in 3D, or about a part of it, stands over the canvas: beside it, not on it (docs/WORKSPACE.md, *How it is protonated*). */
import { cardBesideThing, type CardBeside } from "../components/cardBeside";
import type { EditorState } from "../store/types";
import type { Protonation } from "../chem/protonate";
import { style3dOf } from "../style3dOf";
import type { MenuAnchor } from "../useMenuAt";
import { lookOf, poseOf, seenBounds, solidOf } from "./molecule3d";

/** How large the card of a molecule's or a ligand's hydrogens is with so many sites, as it opens (ProtonationCard). */
export const protonationCardSize = (p: Protonation) => ({ width: 440, height: 158 + 36 * p.sites.length + (p.others.length ? 32 : 0) });
/** How large the card of an entry's chains' hydrogens may get, its rows opened (ChainHydrogensCard). */
export const CHAINS_CARD = { width: 360, height: Infinity };

/**
 * A card `card` large beside the atoms `atoms` of the molecule `id` - all of it, where none are said -, as it is turned and shown now, on
 * the canvas `anchor` tells of. None where the canvas is not drawn or the molecule is gone: the card stands where it does by itself.
 */
export function besideMolecule(st: Pick<EditorState, "molecules3d" | "turns3d" | "frames3d" | "docStyle3d">, id: number, atoms: readonly number[] | null, anchor: Pick<MenuAnchor, "project" | "room">, card: { width: number; height: number }): CardBeside | undefined {
  const m = st.molecules3d.find((x) => x.id === id);
  const room = anchor.room();
  if (!m || !room) return undefined;
  const b = seenBounds(poseOf(m, solidOf(m, style3dOf(st)), lookOf(m), st.turns3d[id], st.frames3d[id]), undefined, atoms ? new Set(atoms) : undefined);
  const [from, to] = [anchor.project({ x: b.minX, y: b.maxY }), anchor.project({ x: b.maxX, y: b.minY })];
  if (!from || !to || !Number.isFinite(from.x + from.y + to.x + to.y)) return undefined;
  return cardBesideThing({ left: from.x, top: from.y, right: to.x, bottom: to.y }, { width: room.width - room.cover, height: room.height }, card);
}
