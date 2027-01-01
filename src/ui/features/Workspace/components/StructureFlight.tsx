/**
 * A structure carried out of a PDF (./structureDrag), drawn as Meno draws it,
 * over everything - the column too. It lifts off where the structure lay on
 * the PDF's page, as large as it was there, and follows the pointer, held
 * where the pointer pressed it; over the canvas it is as large as the canvas
 * will draw it. Let go there, it is drawn over the structure put down a
 * moment and fades; let go anywhere else, it goes back to where it was, and
 * fades. Every change eased, none at once.
 */
import { useEffect, useMemo, useState } from "react";
import { useEditor, useEditorStore } from "../store";
import { canvasPxPerUnit } from "./wordsDrag";
import { BACK_MS, HANDOVER_MS } from "./structureDrag";
import { DURATION } from "../../../theme/motion";

/** How long it takes to lift off, and to grow or shrink as it goes over the canvas or off it, in ms: what comes into view, as a mark does. */
const LIFT_MS = DURATION.base * 1000;
const SIZE_MS = DURATION.base * 1000;

/** A drawing as large as the box it is put into. */
const filling = (svg: string) => svg.replace(/(<svg[^>]*?) width="[^"]*" height="[^"]*"/, '$1 width="100%" height="100%" style="display:block"');

export default function StructureFlight() {
  const store = useEditorStore();
  const f = useEditor((s) => s.pdfStructureFlight);
  const [lifted, setLifted] = useState(false);
  // (put into the page itself: shown as an image of its own it would have none of the page's typefaces, and its letters would change as it lands)
  const drawn = useMemo(() => ({ __html: f ? filling(f.svg) : "" }), [f?.svg]);
  useEffect(() => {
    if (!f) {
      setLifted(false);
      return;
    }
    const t = window.setTimeout(() => setLifted(true), 16);
    return () => window.clearTimeout(t);
  }, [f?.start]);
  if (!f) return null;
  // (as large as the canvas would draw it, over the canvas; as it lay on the PDF's page, elsewhere)
  const k = f.now.over ? canvasPxPerUnit(store, f.now.x, f.now.y) : null;
  const width = k ? f.w * k : f.from.width;
  const height = k ? f.h * k : f.from.height;
  // (held where it was pressed: the same share of it under the pointer)
  const rx = f.from.width > 0 ? (f.grab.x - f.from.left) / f.from.width : 0.5;
  const ry = f.from.height > 0 ? (f.grab.y - f.from.top) / f.from.height : 0.5;
  const back = f.now.end?.to === "back";
  const landed = f.now.end?.to === "page";
  // (going on to where it goes, where a conversation's frame has it go elsewhere)
  const by = (k && f.now.end?.by) || { x: 0, y: 0 };
  const left = back ? f.from.left : f.now.x - rx * width + by.x * (k ?? 0);
  const top = back ? f.from.top : f.now.y - ry * height - by.y * (k ?? 0);
  const shown = back ? f.from : { width, height };
  const ms = back ? BACK_MS : landed ? HANDOVER_MS : SIZE_MS;
  return (
    <div
      aria-hidden
      dangerouslySetInnerHTML={drawn}
      style={{
        position: "fixed",
        left,
        top,
        width: shown.width,
        height: shown.height,
        pointerEvents: "none",
        zIndex: 60,
        opacity: back || landed ? 0 : 1,
        transform: lifted && !back && !landed ? "scale(1.04)" : "scale(1)",
        // (lifted, the theme's shadow for what is lifted off the page - App.css --meno-lift, docs/LOOK.md - following its ink, not its box)
        filter: lifted && !back && !landed ? "drop-shadow(var(--meno-lift))" : "none",
        // (Meno's easing, and its leaving one for what goes - theme/motion, App.css)
        transition: [
          `left ${back ? BACK_MS : by.x || by.y ? HANDOVER_MS : 0}ms var(--ease-meno)`,
          `top ${back ? BACK_MS : by.x || by.y ? HANDOVER_MS : 0}ms var(--ease-meno)`,
          `width ${ms}ms var(--ease-meno)`,
          `height ${ms}ms var(--ease-meno)`,
          `opacity ${ms}ms ${back || landed ? "var(--ease-meno-leave)" : "var(--ease-meno)"}`,
          `transform ${LIFT_MS}ms var(--ease-meno)`,
          `filter ${LIFT_MS}ms var(--ease-meno)`,
        ].join(", "),
      }}
    />
  );
}
