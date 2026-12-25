import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import { ScreenShade, screenShadeWanted } from "../utils/screenShade";
import { OVER_PAGE } from "./Molecule3DView";
import { moleculesAway, useAway, useTalkAway } from "../presenting/talkAway";

/**
 * Hollows shaded on the screen, for the molecules on this canvas whose look
 * shades them so (utils/screenShade): worked out each frame any of them is
 * shaded there, at half the canvas's resolution - drawn over them at its
 * own, the shade being soft - and laid over them just after they are
 * drawn. Nothing at all while none is.
 */
export default function ScreenShade3D() {
  const { gl, scene, camera, size } = useThree();
  // (after the molecules, before what is drawn over them: their outlines' light, their measurements, their surfaces)
  const shade = useMemo(() => new ScreenShade(scene, OVER_PAGE + 0.5), [scene]);
  useEffect(() => () => shade.dispose(), [shade]);
  const work = (by: THREE.Camera = camera) => {
    const k = gl.getPixelRatio() / 2;
    shade.update(gl, by, Math.max(1, Math.round(size.width * k)), Math.max(1, Math.round(size.height * k)), screenShadeWanted(gl));
  };
  const away = useTalkAway();
  const gone = useRef("");
  useFrame(() => {
    work();
    gone.current = away ? moleculesAway(away.now) : "";
  });
  // (worked out for the molecules there: again, in the same frame, as one is not in a talk, or is there again, or on its way, or as
  //  the slide left is drawn on, as it was seen)
  useAway((now) => {
    const molecules = moleculesAway(now);
    if (now.resting || molecules === gone.current) return;
    gone.current = molecules;
    work(now.by ?? camera);
  });
  return <primitive object={shade.sheet} />;
}
