import { useMemo } from "react";
import {
  styleOf,
  type DrawingStyle,
  type StyleChoice,
} from "../../../lib/chem/style";
import type { LayoutOptions } from "../../../lib/chem/layout2d";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { useEditor, useEditorStoreIfAny } from "./store";
import { editorLayoutOptions } from "./layoutOptions";

/** The style choice this canvas is drawn in: its workspace's, the one it was made in or given since. */
export function useStyleChoice(): StyleChoice {
  return useEditor((s) => s.docStyle);
}

/** The drawing style this canvas is drawn in. */
export function useDrawingStyle(): DrawingStyle {
  const choice = useStyleChoice();
  return useMemo(() => styleOf(choice), [choice]);
}

/** Whether a charge of one is drawn in a circle here, for a label the interface sets in a line of its own (abbreviations/FormulaText): by this canvas's style, or, outside one, the application's. */
export function useChargesCircled(): boolean {
  const store = useEditorStoreIfAny();
  const chosen = useAppSettings((s) => s.drawingStyle);
  return styleOf(store?.getState().docStyle ?? chosen).chargeCircles !== "none";
}

/**
 * The layout's options as the drawing style alone makes them - its type,
 * its ink, a point's size on the page - for layers drawn by the style and
 * not by the drawing: those that take them from the drawing's layout
 * (components/DrawnLayout) are drawn again at every frame of a zoom, which
 * it carries too.
 */
export function useStyleOptions(): LayoutOptions {
  const style = useDrawingStyle();
  return useMemo(() => editorLayoutOptions(style), [style]);
}
