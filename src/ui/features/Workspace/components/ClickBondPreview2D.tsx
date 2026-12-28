import { devicePx, thinLine } from "../pageGl/units";
import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditorStore } from "../store";
import { useDragLines, type DragLine } from "./dragLines";
import { pageAt } from "../utils/page";
import { newBondFrom } from "../utils/geometry";
import { bondLengthFrom } from "../utils/magnified";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useHost } from "../../../../lib/page/host";

/**
 * Where a click with Option (Alt) held would draw its bond (docs/EDITOR-2D.md, *A bond by one click*): while the key is
 * held and the pointer is on an atom, a thin line from the atom to where the bond would end, a small dot at each end -
 * the line a bond drawn out of an atom is led by (components/dragLines) - easing in, and out as the key is let go or the
 * pointer leaves the atom. Not while a label is typed, a button is held or a bond is being drawn.
 */
export default function ClickBondPreview2D() {
  const host = useHost();
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  const lineWidthWorld = useDrawnLayout().opts.lineWidthPx;
  const marks = useDragLines();
  // (the key, the buttons and the pointer, as the window has them)
  const held = useRef({ alt: false, buttons: 0, x: 0, y: 0 });

  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      held.current.alt = e.altKey;
      invalidate();
    };
    const pointer = (e: PointerEvent) => {
      held.current.alt = e.altKey;
      held.current.buttons = e.buttons;
      held.current.x = e.clientX;
      held.current.y = e.clientY;
      if (e.altKey || marks.object.visible) invalidate();
    };
    const blur = () => {
      held.current.alt = false;
      invalidate();
    };
    host.addEventListener("keydown", keys, true);
    host.addEventListener("keyup", keys, true);
    window.addEventListener("pointermove", pointer, true);
    window.addEventListener("pointerdown", pointer, true);
    window.addEventListener("pointerup", pointer, true);
    host.addEventListener("blur", blur);
    return () => {
      host.removeEventListener("keydown", keys, true);
      host.removeEventListener("keyup", keys, true);
      window.removeEventListener("pointermove", pointer, true);
      window.removeEventListener("pointerdown", pointer, true);
      window.removeEventListener("pointerup", pointer, true);
      host.removeEventListener("blur", blur);
    };
  }, [invalidate, marks, host]);

  useFrame((_, dt) => {
    const st = store.getState();
    const h = held.current;
    const id = st.hovered.atomId;
    let shown: DragLine | null = null;
    if (h.alt && !h.buttons && id != null && !st.labelEdit.active && !st.extend.active) {
      const rect = gl.domElement.getBoundingClientRect();
      const toward = pageAt(((h.x - rect.left) / rect.width) * 2 - 1, -(((h.y - rect.top) / rect.height) * 2 - 1), camera);
      const from = st.model.atoms.find((a) => a.id === id);
      const to = from ? newBondFrom(st.model.atoms, st.model.bonds, id, toward, bondLengthFrom(st.model.atoms, id)) : null;
      if (from && to) shown = [from, to];
    }
    // (as wide as the drawing's lines - thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
    const pen = thinLine(lineWidthWorld, devicePx((camera as { zoom?: number }).zoom || 1, gl.getPixelRatio()));
    if (marks.frame(shown ? [shown] : null, pen, dt)) invalidate();
  });

  return <primitive object={marks.object} />;
}
