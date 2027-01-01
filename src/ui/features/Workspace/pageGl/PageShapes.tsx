import { useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo } from "react";
import type * as THREE from "three";
import { ShapeLayer } from "./shapeLayer";
import type { Shape } from "./shapes";

/**
 * Where the page's WebGL is drawn among the rest: after the drawing, the
 * marks' boxes (`MarkBoxes2D`, 40) and the molecules in 3D (components/
 * Molecule3DView `OVER_PAGE`, 100, and their joints after them) - over
 * them all, as the page's HTML lay over the canvas. Drawn without its depth
 * tested, it is not hidden by a molecule drawn before it.
 */
export const PAGE_GL_ORDER = 110;

/**
 * Boxes and rings on the page (`shapes`), drawn by WebGL as one instanced
 * mesh over the drawing (./shapeLayer): in the page's units, their lines in
 * page pixels (one thinner than a device pixel a device pixel wide and
 * fainter), a control as large as a hand needs it - the zoom told to the
 * shader each frame, nothing packed again for it.
 */
export default memo(function PageShapes({ items, order = PAGE_GL_ORDER }: { items: readonly Shape[]; order?: number }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const layer = useMemo(() => new ShapeLayer(order), [order]);
  useEffect(() => () => layer.dispose(), [layer]);
  useEffect(() => {
    layer.set(items);
    invalidate();
  }, [items, layer, invalidate]);
  useFrame(() => layer.view((camera as THREE.OrthographicCamera).zoom || 1, gl.getPixelRatio()));
  return <primitive object={layer.mesh} />;
});
