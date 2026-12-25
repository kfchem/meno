import { gestureStep } from "../../../../../lib/doc/document";
import type { StoreApi } from "zustand";
import type { DocumentStore } from "../../../../../lib/doc";
import * as ops from "../../document";
import type { WorkspaceDocument } from "../../document";
import { orderedThings, type ChosenThings } from "../../utils/pageOrder";
import type { EditorState, Shape, ShapePatch } from "../types";

type SetState = StoreApi<EditorState>["setState"];

/**
 * Shapes on the page (docs/PRESENTING.md, *Shapes*): edits to the document,
 * so that undo takes them back and Save keeps them; which are selected,
 * which is under the pointer and one being drawn, the view's.
 */
export function createShapesSlice(doc: DocumentStore<WorkspaceDocument>, set: SetState) {
  return {
    setHoveredShape: (id: number | null) => set((prev: EditorState) => (prev.hoveredShape === id ? prev : { ...prev, hoveredShape: id })),
    setShapeDraft: (draft: EditorState["shapeDraft"]) => set({ shapeDraft: draft }),
    setBracketTyping: (at: EditorState["bracketTyping"]) => set({ bracketTyping: at }),
    // (a repeat unit's brackets, which are marks on its atoms: docs/EDITOR-2D.md, *Brackets round a repeat unit*)
    bracketUnit: (ids: Iterable<number>) => {
      const id = doc.getState().nextId;
      return doc.edit("put brackets", (d) => ops.bracketUnit(d, new Set(ids))) ? id : null;
    },
    updateUnit: (id: number, patch: { count?: string; round?: boolean }) => doc.edit(patch.count === undefined ? "change brackets" : "write count", (d) => ops.updateUnit(d, id, patch)),
    setOrbitalDraft: (draft: EditorState["orbitalDraft"]) => set({ orbitalDraft: draft }),
    setArrowDraft: (draft: EditorState["arrowDraft"]) => set({ arrowDraft: draft }),
    // (only those on the page, as pictures)
    selectShapes: (ids: Iterable<number>, add = false) =>
      set((prev: EditorState) => ({ ...prev, selShapes: new Set([...(add ? prev.selShapes : []), ...[...ids].filter((id) => prev.shapes.some((x) => x.id === id))]) })),
    toggleShapeSel: (id: number) =>
      set((prev: EditorState) => {
        const selShapes = new Set(prev.selShapes);
        if (!selShapes.delete(id)) selShapes.add(id);
        return { ...prev, selShapes };
      }),
    addShape: (shape: Omit<Shape, "id">) => {
      const id = doc.getState().nextShapeId ?? 1;
      return doc.edit(shape.kind === "brackets" ? "put brackets" : "add shape", (d) => ops.addShape(d, shape)) ? id : null;
    },
    updateShape: (id: number, patch: ShapePatch, gesture?: string) =>
      doc.edit(
        patch.word !== undefined ? "write at brackets" : patch.radius !== undefined ? "round shape's corners" : patch.x0 !== undefined || patch.x1 !== undefined || patch.y0 !== undefined || patch.y1 !== undefined ? "resize shape" : "change shape",
        (d) => ops.updateShape(d, id, patch),
        gesture ? gestureStep(`shape:${id}:${gesture}`) : {},
      ),
    dropShapeChange: (id: number, gesture: string) => {
      doc.drop(`shape:${id}:${gesture}`);
    },
    styleShapes: (ids: readonly number[], patch: Pick<ShapePatch, "width" | "dash" | "round">) => doc.edit(patch.round === undefined ? "change shapes' lines" : "change brackets", (d) => ops.restyleShapes(d, ids, patch)),
    colourShapes: (ids: readonly number[], which: "stroke" | "fill", color: string | null, gesture?: string) =>
      doc.edit(which === "fill" ? "fill shapes" : "colour shapes' lines", (d) => ops.restyleShapes(d, ids, { [which]: color }), gesture ? gestureStep(`colour-shapes:${gesture}`) : undefined),
    orderThings: (things: ChosenThings, front: boolean) => doc.edit(front ? "bring to front" : "send to back", (d) => orderedThings(d, things, front)),
    removeShape: (id: number) => {
      if (doc.edit("delete shape", (d) => ops.removeShapes(d, [id])))
        set((prev: EditorState) => ({ ...prev, hoveredShape: prev.hoveredShape === id ? null : prev.hoveredShape }));
    },
  };
}
