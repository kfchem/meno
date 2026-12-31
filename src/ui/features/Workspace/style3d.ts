import { useEffect, useMemo, useRef, useState } from "react";
import type { Role3D, Style3D } from "../../../lib/chem/style3d";
import { CARRIED_SCENE, mixScene3d, style3dIn } from "../../../lib/chem/workspaceStyle3d";
import { useAppSettings } from "../../../lib/settings/appSettings";
import { DURATION } from "../../theme/motion";
import { buttonHeld } from "./components/buttonHeld";
import { useEditor } from "./store";
import { shapesOf } from "./utils/memberLook";

/** A workspace's styles in 3D (./style3dOf), for a component: it draws again as the workspace's styles, or Settings', change. */
export function useStyle3D(): Style3D {
  const ws = useEditor((s) => s.docStyle3d);
  const viewer = useAppSettings((s) => s.style3d);
  return useMemo(() => style3dIn(ws, viewer), [ws, viewer]);
}

/** The names of the styles the workspace's primary and secondary look are: what a switch to either is called. */
export function useStyleNames3D(): Record<Role3D, string> {
  const ws = useEditor((s) => s.docStyle3d);
  return useMemo(() => ({ primary: ws.primary.name, secondary: ws.secondary.name }), [ws]);
}

/**
 * `style` as the canvas draws it: a change gone over to rather than jumped
 * to - its light, and the scene's colours, eased here from what they were
 * to what they are, as a change of the drawing style eases its bond
 * (docs/WORKSPACE.md, *Styles in 3D*). Its looks are the new ones at once:
 * each molecule goes over to them by itself, as it does from one of its
 * looks to the other (components/Molecule3DView), so that none is made anew
 * in each frame. With a hand on a slider the light follows the hand;
 * `atOnce`, a very large drawing's, without easing; and, where nothing was `drawn` in
 * 3D before it came - a workspace opened, its style coming with its
 * molecules - at once, in the very render it comes in (`styleGoesOver`):
 * there is nothing to go over from, and each step would make every
 * molecule again.
 */
export function useEasedStyle3D(style: Style3D, atOnce = false, drawn = true): Style3D {
  // (drawn again at each step on the way)
  const [, setShown] = useState(style);
  const now = useRef(style);
  const drawnBefore = useRef(drawn);
  if (styleGoesOver(style, now.current, drawnBefore.current) === "at once") now.current = style;
  drawnBefore.current = drawn;
  useEffect(() => {
    if (style === now.current) return;
    const was = now.current;
    // (a very large drawing: at once; under a hand, as the hand has it)
    if (atOnce || buttonHeld()) {
      now.current = style;
      setShown(style);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (performance.now() - start) / (DURATION.move * 1000 * 1.6));
      const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
      const s = t >= 1 ? style : shapesOf(mixScene3d(was, style, k), style);
      now.current = s;
      setShown(s);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [style, atOnce]);
  // (what was last drawn, on the way: a look taken at once meanwhile included)
  return now.current;
}

/**
 * How a canvas takes a style that has come (`style`) for the one it draws
 * (`was`): not at all, the same; at once, where nothing was drawn in 3D
 * before it came, or where its light is the same and its looks alone are
 * others, which the molecules go over to; else eased (`useEasedStyle3D`).
 */
export function styleGoesOver(style: Style3D, was: Style3D, drawnBefore: boolean): "same" | "at once" | "eased" {
  if (style === was) return "same";
  return drawnBefore && CARRIED_SCENE.some((k) => style[k] !== was[k]) ? "eased" : "at once";
}
