/**
 * The layout engine in a worker of its own: a large structure takes it up
 * to a second, which the drawing is not to wait on. One layout a message,
 * answered by its id - or in parts, where it is laid out again without its
 * ring systems drawn by their forms, the two ways of that made at once on
 * two workers (layOut.ts `layOut`) - or, for many at once
 * (layOut.ts `layOutMany`), a batch, each laid out and read back against
 * itself (lib/layout/many `laidOutChecked`).
 */
import { laidOutWithoutForms, layout2D, layout2DAfterForms, layout2DFirst, type LayoutInput, type WithoutForms } from "../../../../lib/layout/engine";
import { laidOutChecked } from "../../../../lib/layout/many";
import { layoutAround, type FixedDrawing } from "../../../../lib/layout/around";
import { foldedToward, type ShapeAsked } from "../../../../lib/layout/foldToward";

// (the app is typed against the DOM's window, not a worker's scope)
type Layout2DOf = WithoutForms["laid"];

const scope = self as unknown as {
  onmessage: (
    e: MessageEvent<
      | { id: number; input: LayoutInput }
      | { id: number; apart: LayoutInput }
      | { id: number; without: { input: LayoutInput; rulesOn: boolean } }
      | { id: number; after: { input: LayoutInput; fresh: WithoutForms; today: Layout2DOf | null } }
      | { id: number; batch: LayoutInput[] }
      | { id: number; around: { input: LayoutInput; part: number[]; fixed: FixedDrawing } }
      | { id: number; toward: { input: LayoutInput; laid: Layout2DOf; shape: ShapeAsked } }
    >,
  ) => void;
  postMessage: (message: unknown) => void;
};

scope.onmessage = (e) => {
  const { id } = e.data;
  if ("batch" in e.data) {
    // (each its own: one the engine cannot lay out says so, and the rest go on)
    scope.postMessage({ id, ok: true, laid: e.data.batch.map(laidOutChecked) });
    return;
  }
  if ("around" in e.data) {
    // (a part drawn between the rest's atoms: its drawing, or why not)
    const { input, part, fixed } = e.data.around;
    try {
      scope.postMessage({ id, ok: true, around: layoutAround(input, part, fixed) });
    } catch (err) {
      scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return;
  }
  try {
    if ("toward" in e.data) scope.postMessage({ id, ok: true, folded: foldedToward(e.data.toward.input, e.data.toward.laid, e.data.toward.shape) });
    else if ("apart" in e.data) {
      // (laid out with its ring systems drawn by their forms; where that made a fault, said at once - so that the layout by today's
      //  choices is begun on another worker - and laid out by the rules here: the drawing, or, where the rules took part, that layout)
      const input = e.data.apart;
      const first = layout2DFirst(input);
      if (first) return scope.postMessage({ id, ok: true, layout: first });
      scope.postMessage({ id, faulted: true });
      const fresh = laidOutWithoutForms(input, true);
      scope.postMessage(fresh.engaged ? { id, ok: true, without: fresh } : { id, ok: true, layout: layout2DAfterForms(input, fresh, null) });
    } else if ("without" in e.data) scope.postMessage({ id, ok: true, without: laidOutWithoutForms(e.data.without.input, e.data.without.rulesOn) });
    else if ("after" in e.data) scope.postMessage({ id, ok: true, layout: layout2DAfterForms(e.data.after.input, e.data.after.fresh, e.data.after.today) });
    else scope.postMessage({ id, ok: true, layout: layout2D(e.data.input) });
  } catch (err) {
    scope.postMessage({ id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
