import { useMemo, useState } from "react";
import { useHost } from "../../../../lib/page/host";
import { DURATION } from "../../../theme/motion";
import { lookShaped, useEasedValues, useFaded } from "../pageGl/faded";
import type { HitHandlers, PagePointer } from "../pageGl/PageHits";
import PageLayer from "../pageGl/PageLayer";
import { PAGE_GL_ORDER } from "../pageGl/PageShapes";
import { portParts, SELECTION_PORT, type PortAt } from "../pageGl/ports";
import { usePageUse } from "../pageParts";
import { selectionMadeSet } from "../parts/askedAbout";
import { toCome } from "../parts/registry";
import { useAhead } from "../parts/usePart";
import { useEditor, useEditorStore } from "../store";
import { useStyle3D } from "../style3d";
import { PX } from "../workflow/look";
import { unseenSets } from "../workflow/onPage";
import { labelReach, selectionFrame, selectionInSet } from "../workflow/selectionSet";
import { useRidingPort } from "./besideDrawing";
import { useDrawnLayout } from "./drawnLayoutContext";
import { asPress, pressKept, useWireDrawn } from "./wireDrawn";

/** Where the ports are drawn: over the molecules' chips (PAGE_GL_ORDER, their words + 1), under a chip opened over the rest (pageGl/PagePlaced RAISED_ORDER). */
export const PORTS_ORDER = PAGE_GL_ORDER + 4;

/**
 * The port on the selection's right edge that makes it an input of a workflow (docs/WORKFLOWS.md, *Sets*), while it holds whole structures
 * or molecules in 3D: on every page, one with no workflow too. Pressed, the selection is made a set, and a wire drawn out of it.
 */
export default function SelectionPort2D() {
  const store = useEditorStore();
  const host = useHost();
  const edited = usePageUse() === "edited";
  const sets = useEditor((s) => s.sets);
  const steps = useEditor((s) => s.steps);
  const wires = useEditor((s) => s.wires);
  const model = useEditor((s) => s.model);
  const molecules3d = useEditor((s) => s.molecules3d);
  const pictures = useEditor((s) => s.pictures);
  const sel = useEditor((s) => s.sel);
  const sel3d = useEditor((s) => s.sel3d);
  const selPictures = useEditor((s) => s.selPictures);
  const turns3d = useEditor((s) => s.turns3d);
  const frames3d = useEditor((s) => s.frames3d);
  const drawingWire = useEditor((s) => !!s.wireDrag);
  const style3d = useStyle3D();
  const { drawFrom } = useWireDrawn();
  const [pointed, setPointed] = useState(false);
  useAhead("workflow", pointed && edited);

  // the selection, where it holds whole structures or molecules in 3D: the frame an input set would take, round its labels as they are drawn -
  // none where any of it lies in a set on the page already: a port there is the set's, shown as the set is
  const onPage = useMemo(() => {
    const unseen = unseenSets({ sets, wires, steps });
    return unseen.size ? sets.filter((b) => !unseen.has(b.id)) : sets;
  }, [sets, wires, steps]);
  const drawing = useDrawnLayout();
  const labels = useMemo(() => labelReach(drawing.layout, drawing.atoms, drawing.opts), [drawing.layout, drawing.atoms, drawing.opts]);
  const asSet = useMemo(
    () => (selectionInSet({ model, molecules3d, pictures }, sel.atoms, sel3d, onPage) ? null : selectionFrame(model, sel.atoms, molecules3d, sel3d, style3d, turns3d, frames3d, labels)),
    [sel, sel3d, model, molecules3d, pictures, onPage, style3d, turns3d, frames3d, labels],
  );

  /** The selection made a set, an input, and a wire drawn out of it. */
  const setFromSelection = (e: PagePointer) => {
    const press = asPress(e);
    if (press.button !== 0 || !asSet) return;
    // (where what draws a workflow is still to come: done as it comes, the pointer followed from where it is by then)
    const kept = toCome("workflow") ? pressKept(host) : undefined;
    selectionMadeSet(store, asSet, (set, still) => {
      const meanwhile = kept ? kept() : [];
      if (still.selected) store.getState().clearSel();
      if (meanwhile && still.selected && still.keys) drawFrom(press, { set }, meanwhile);
    });
  };

  const port = useMemo<PortAt | null>(() => (asSet ? { key: SELECTION_PORT, x: asSet.x1, y: (asSet.y0 + asSet.y1) / 2, ofPx: (asSet.y1 - asSet.y0) / PX, label: "Set as input" } : null), [asSet]);
  // (its structures on their way into view, or out of it: with them, not on a fade of its own - ./besideDrawing)
  const rides = useRidingPort(port, !sel3d.size && !selPictures.size);
  const shown = port && !drawingWire ? [port] : [];
  // (its tone - pointed at, or at rest - eased as it changes, shaped as a frame's look is: coming with EASE, going with EASE_LEAVE)
  const goes = pointed ? 1 : 0;
  const eased = useEasedValues(new Map(shown.map((p) => [p.key, goes])), DURATION.quick * 1000).get(SELECTION_PORT);
  const tone = eased == null ? 0 : lookShaped(eased, goes);
  const faded = useFaded(shown, (p) => p.key);
  const parts =
    rides && !drawingWire
      ? [{ ...portParts(rides.port, tone, rides.strength), taken: !rides.left }]
      : rides
        ? []
        : faded.map(({ item, opacity, leaving }) => ({ ...portParts(item, tone, opacity), taken: !leaving }));
  const on: HitHandlers = {
    down: (_key, _part, e) => setFromSelection(e),
    hover: (_key, _part, over) => {
      setPointed(over);
      // (a wire is lit only while the pointer is on it)
      if (over && store.getState().hoveredWire != null) store.getState().setWorkflowView({ hoveredWire: null });
    },
  };
  return <PageLayer shapes={parts.map((p) => p.ring)} texts={NO_TEXTS} regions={parts.flatMap((p) => (p.taken && p.region ? [p.region] : []))} on={on} order={PORTS_ORDER} />;
}

const NO_TEXTS: [] = [];
