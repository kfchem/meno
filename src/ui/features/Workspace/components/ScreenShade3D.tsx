import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { ScreenShade, screenShadeWanted } from "../utils/screenShade";
import { OVER_PAGE } from "./Molecule3DView";
import { moleculesAway, useAway } from "../presenting/talkAway";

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
  const work = () => {
    const k = gl.getPixelRatio() / 2;
    shade.update(gl, camera, Math.max(1, Math.round(size.width * k)), Math.max(1, Math.round(size.height * k)), screenShadeWanted(gl));
  };
  useFrame(work);
  // (worked out for the molecules there: again, in the same frame, as one is not in a talk, or is there again)
  const gone = useRef("");
  useAway((now) => {
    const molecules = moleculesAway(now);
    if (molecules === gone.current) return;
    gone.current = molecules;
    work();
  });
  return <primitive object={shade.sheet} />;
}
