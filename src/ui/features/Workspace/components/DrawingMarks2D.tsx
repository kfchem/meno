import { useEffect, useMemo, useRef } from "react";
import { unsureOf, type Unsure } from "../chem/drawing";
import { useChemMarks } from "../chem/useChemMarks";
import { useEditor, useEditorStore } from "../store";
import { structureValues } from "../utils/byStructure";
import { readMarksShown } from "../utils/figureNotes";
import { readMarks } from "../utils/figures";
import ChemMarks2D from "./ChemMarks2D";

/**
 * The marks on the drawing, worked out from it here, by Meno itself, and
 * drawn (ChemMarks2D): too many bonds, R and S, E and Z, what of its
 * stereochemistry it says only by luck, and what was read from a figure
 * unsurely. Of what a gesture only carries - a structure turned or moved
 * whole - what was found is kept, and read again once it is let go: reading
 * a peptide's configurations was by far the most of a turn's frame, and a
 * turn keeps every angle.
 */
export default function DrawingMarks2D({ active }: { active: boolean }) {
  const store = useEditorStore();
  const model = useEditor((s) => s.model);
  const moving = useEditor((s) => s.panHold.active || s.moveDrag.active);
  const marks = useChemMarks(model, active);
  // (for pictures made of the drawing: R, S, E and Z as the canvas shows them)
  useEffect(() => store.getState().setShownMarks(marks), [marks, store]);
  const kept = useRef(structureValues<Unsure>());
  const unsure = useMemo(() => unsureOf(model, kept.current, moving), [model, moving]);
  // (drawn only on what is not said to be checked: utils/figureNotes)
  const read = useMemo(() => readMarksShown(model, readMarks(model)), [model]);
  return <ChemMarks2D marks={marks} unsure={unsure} read={read} />;
}
