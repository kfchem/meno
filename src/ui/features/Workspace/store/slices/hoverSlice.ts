import { EditorState } from "../types";
import { StoreApi } from "zustand";

type SetState = StoreApi<EditorState>["setState"];

/**
 * The state with the atom and the bond under the pointer as given - the
 * same state where they are as they were: a pointer moving over a drawing
 * says so at every move, and a new state each time drew everything that
 * reads the editor's state again.
 */
function hovering(prev: EditorState, atomId: number | null, bondId: number | null): EditorState {
  return prev.hovered.atomId === atomId && prev.hovered.bondId === bondId ? prev : { ...prev, hovered: { atomId, bondId } };
}

export function createHoverSlice(set: SetState) {
  return {
    setHoveredFromId: (id: number) =>
      set((prev: EditorState) => {
        if (!id) return hovering(prev, null, null);
        // Suppress hover on the moving atom and bonds directly connected to it
        // (a bond dragged: both its atoms, and their bonds; a projection's group: all of it)
        const movingId = prev.moveDrag.active ? prev.moveDrag.atomId : null;
        const withId = prev.moveDrag.active ? (prev.moveDrag.bond?.with ?? null) : null;
        if (movingId != null) {
          const moves = (atom: number) => atom === movingId || atom === withId || !!prev.moveDrag.carried?.ids.includes(atom);
          if (moves(id) && prev.model.atoms.some((a) => a.id === id)) return prev;
          const isMovingBond = prev.model.bonds.some(
            (b) => b.id === id && (moves(b.a) || moves(b.b)),
          );
          if (isMovingBond) return prev;
        }
        const isAtom = prev.model.atoms.some((a) => a.id === id);
        const isBond = !isAtom && prev.model.bonds.some((b) => b.id === id);
        return hovering(prev, isAtom ? id : null, isBond ? id : null);
      }),

    clearHovered: () => set((prev: EditorState) => hovering(prev, null, null)),

    setHoveredArrow: (id: number | null, head: number | null = null) =>
      set((prev: EditorState) =>
        prev.hoveredArrow === id && prev.hoveredHead === head ? prev : { ...prev, hoveredArrow: id, hoveredHead: head },
      ),

    setHoveredPlus: (id: number | null) =>
      set((prev: EditorState) =>
        prev.hoveredPlus === id ? prev : { ...prev, hoveredPlus: id },
      ),

    setHoveredMark: (mark: EditorState["hoveredMark"]) =>
      set((prev: EditorState) =>
        JSON.stringify(prev.hoveredMark) === JSON.stringify(mark) ? prev : { ...prev, hoveredMark: mark },
      ),

    clearAtomHover: () => set((prev: EditorState) => hovering(prev, null, prev.hovered.bondId)),

    clearBondHover: () => set((prev: EditorState) => hovering(prev, prev.hovered.atomId, null)),

    triggerHoverPulse: (bondId: number) =>
      set((prev: EditorState) => ({
        ...prev,
        hoverPulse: {
          id: bondId,
          nonce: prev.hoverPulse.nonce + 1,
          until:
            (typeof performance !== "undefined"
              ? performance.now()
              : Date.now()) + 140,
        },
      })),
    pulseAtom: (id: number) =>
      set((prev: EditorState) => ({ ...prev, atomPulse: { id, nonce: prev.atomPulse.nonce + 1 } })),
  };
}
