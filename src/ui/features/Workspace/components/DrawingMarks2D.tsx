import { useEffect, useMemo, useRef } from "react";
import { useAppSettings } from "../../../../lib/settings/appSettings";
import { unsureAhead, unsureOf, type Unsure } from "../chem/drawing";
import { useChemMarks, valenceIn, type ValenceAhead } from "../chem/useChemMarks";
import { documentOf, useEditor, useEditorStore } from "../store";
import { onlyMoved, structureValues, type StructureValues } from "../utils/byStructure";
import { drawsAhead } from "../utils/drawnAhead";
import { readMarks, readMarksShown } from "../utils/readMarks";
import ChemMarks2D from "./ChemMarks2D";

/**
 * The marks on the drawing, worked out from it here, by Meno itself, and
 * drawn (ChemMarks2D): too many bonds, R and S, E and Z, what of its
 * stereochemistry it says only by luck, and what was read from a figure
 * unsurely. Of what a gesture only carries - a structure turned or moved
 * whole - what was found is kept, and read again once it is let go: reading
 * a peptide's configurations was by far the most of a turn's frame, and a
 * turn keeps every angle. Of a drawing about to be put on the page - a
 * Clean-up's - they are read before it is, a structure a step
 * (utils/drawnAhead), so that the page does not stand still as it is.
 */
export default function DrawingMarks2D({ active }: { active: boolean }) {
  const store = useEditorStore();
  const model = useEditor((s) => s.model);
  const moving = useEditor((s) => s.panHold.active || s.moveDrag.active);
  const ahead = useRef<(ValenceAhead & { unsure: StructureValues<Unsure> }) | null>(null);
  const marks = useChemMarks(model, active, ahead);
  // (for pictures made of the drawing: R, S, E and Z as the canvas shows them)
  useEffect(() => store.getState().setShownMarks(marks), [marks, store]);
  const kept = useRef(structureValues<Unsure>());
  const unsure = useMemo(() => {
    if (ahead.current?.model === model) kept.current = ahead.current.unsure;
    return unsureOf(model, kept.current, moving);
  }, [model, moving]);
  useEffect(() => {
    // (what was read ahead, taken by now: let go of)
    ahead.current = null;
  }, [model]);
  useEffect(() => {
    const doc = documentOf(store);
    if (!doc) return;
    return drawsAhead(doc, function* (next) {
      const unsure = yield* unsureAhead(next, kept.current);
      const now = store.getState().model;
      // (none read where none is shown, or where the bonds stay as they are: ../chem/useChemMarks)
      const valence = active && useAppSettings.getState().chemistry.valenceWarnings && !onlyMoved(now, next) ? valenceIn(next) : null;
      ahead.current = { model: next, unsure, valence };
    });
  }, [store, active]);
  // (drawn only on what is not said to be checked: utils/figureNotes)
  const read = useMemo(() => readMarksShown(model, readMarks(model)), [model]);
  return <ChemMarks2D marks={marks} unsure={unsure} read={read} />;
}
