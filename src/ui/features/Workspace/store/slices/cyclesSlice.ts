import { gestureStep } from "../../../../../lib/doc/document";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import type { Cycle, EditorState } from "../types";

type SetState = StoreApi<EditorState>["setState"];

/**
 * Catalytic cycles on the page (lib/chem/cycle; docs/EDITOR-2D.md,
 * *Catalytic cycles*): edits to the document, so that undo takes them back
 * and Save keeps them; which are selected and which is under the pointer,
 * the view's.
 */
export function createCyclesSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState) {
  return {
    setHoveredCycle: (id: number | null) => set((prev: EditorState) => (prev.hoveredCycle === id ? prev : { ...prev, hoveredCycle: id })),
    selectCycles: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selCycles: new Set([...(add ? prev.selCycles : []), ...[...ids].filter((id) => prev.cycles.some((c) => c.id === id))]) })),
    // (added to the selection or taken out of it - Ctrl/⌘ and a click on its line - the rest of the selection kept)
    toggleCycleSel: (id: number) =>
      set((prev: EditorState) => {
        if (!prev.cycles.some((c) => c.id === id)) return prev;
        const selCycles = new Set(prev.selCycles);
        if (!selCycles.delete(id)) selCycles.add(id);
        return { ...prev, selCycles };
      }),
    addCycle: (cycle: Omit<Cycle, "id">) => {
      const id = doc.getState().nextCycleId ?? 1;
      return doc.edit("add cycle", (d) => ops.addCycle(d, cycle)) ? id : null;
    },
    // (with the words by its arrows put where they go, as it is turned round: `captions`)
    // (cycles given the same patch, one step)
    updateCycles: (ids: readonly number[], patch: ops.CyclePatch) => {
      if (ids.length) doc.edit("change cycle", (d) => ops.placeMarks(ids.reduce((acc, id) => ops.updateCycle(acc, id, patch), d)));
    },
    updateCycle: (id: number, patch: ops.CyclePatch, gesture?: string, captions?: { id: number; x: number; y: number }[]) =>
      doc.edit(
        patch.ccw !== undefined ? "turn cycle round" : patch.branches ? "change cycle's arrows" : "change cycle",
        (d) => ops.placeMarks(ops.updateCycle(d, id, patch), captions?.length ? { captions } : undefined),
        gesture ? gestureStep(`cycle:${id}:${gesture}`) : {},
      ),
    removeCycle: (id: number) => {
      if (doc.edit("delete cycle", (d) => ops.removeCycles(d, [id])))
        set((prev: EditorState) => ({ ...prev, hoveredCycle: prev.hoveredCycle === id ? null : prev.hoveredCycle }));
    },
  };
}
