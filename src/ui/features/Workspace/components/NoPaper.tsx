import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import { COLORS } from "../../../theme/colors";

/** The page with no paper (../pageParts `PageGround`): cleared to nothing, in place of its white background, and told to what draws it level by level (../pageGl/levels). */
export default function NoPaper() {
  const { gl, scene, invalidate } = useThree();
  useLayoutEffect(() => {
    const was = gl.getClearAlpha();
    gl.setClearColor(COLORS.background, 0);
    scene.userData.noPaper = true;
    invalidate();
    return () => {
      gl.setClearColor(COLORS.background, was);
      delete scene.userData.noPaper;
      invalidate();
    };
  }, [gl, scene, invalidate]);
  return null;
}
