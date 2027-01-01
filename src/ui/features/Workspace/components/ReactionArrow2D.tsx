import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { resolveStyle } from "../../../../lib/chem/style";
import {
  arrowMeasures,
  arrowPieces,
  type ArrowForm,
  type ArrowHalves,
  type ArrowLook,
  type ArrowMeasures,
} from "../../../../lib/chem/reactionArrow";
import { useDrawingStyle } from "../useDrawingStyle";
import { useDrawnLayout, useDrawnZoom } from "./drawnLayoutContext";
import { inkOnce } from "./drawnInk";
import { devicePx, thinLine } from "../pageGl/units";

/**
 * An arrow from (x1, y1) to its point at (x2, y2): its lines, heads and
 * cross as its form makes them (lib/chem/reactionArrow `arrowPieces`) - its
 * kind, heads, dashes, weight and corners - measured as the drawing style
 * has them, over which `look` sets what this arrow sets for itself; in the
 * bonds' colour unless told otherwise. Its head may be drawn smaller, while
 * it comes or goes (`headScale`, a share of its size), and an equilibrium's
 * lines each as long as it has got to (`halves`), while they go over to what
 * its form says. `measures`, those it is drawn by whatever the style and its
 * look have: one on its way to being another (presenting/drawnBetween).
 * `strength`: how strong it is drawn, 0 to 1 (./ArrowsLeaving2D).
 */
export default function ReactionArrow2D({
  x1,
  y1,
  x2,
  y2,
  look,
  measures: own,
  form,
  color,
  headScale = 1,
  halves,
  z = 0,
  strength = 1,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  look?: ArrowLook;
  measures?: ArrowMeasures;
  form?: ArrowForm;
  color?: string;
  headScale?: number;
  halves?: ArrowHalves;
  z?: number;
  strength?: number;
}) {
  const style = useDrawingStyle();
  const { opts } = useDrawnLayout();
  const fill = color ?? opts.bondColor ?? "black";
  // (its form by what it says, not by which object says it: drawn again only when it changes)
  const formKey = JSON.stringify(form ?? {});
  const measures = useMemo(() => own ?? arrowMeasures(resolveStyle(style, look), NOMINAL_BOND_LENGTH), [own, style, look]);
  // thinner than a device pixel, a device pixel wide and as much fainter,
  // painted once (pageGl/units `thinLine`, components/drawnInk): a zoom
  // changes its shape only once the view is out far enough for that
  const dpr = useThree((st) => st.viewport.dpr);
  const thin = useDrawnZoom((z) => thinLine(measures.thickness, devicePx(z, dpr)).ink);
  const thickness = measures.thickness / thin;
  // (its material at its strength as it is drawn)
  const ink = (m: THREE.MeshBasicMaterial | null) => void (m && inkOnce(m, thin * strength));
  const [ahead, back] = halves ?? [];
  const geometry = useMemo(() => {
    const pieces = arrowPieces(
      { x: x1, y: y1 },
      { x: x2, y: y2 },
      JSON.parse(formKey) as ArrowForm,
      { ...measures, thickness, headLength: measures.headLength * headScale, headWidth: measures.headWidth * headScale },
      ahead != null && back != null ? [ahead, back] : undefined,
    );
    return new THREE.ShapeGeometry(
      pieces.map((o) => new THREE.Shape(o.map((p) => new THREE.Vector2(p.x, p.y)))),
    );
  }, [measures, formKey, thickness, headScale, ahead, back, x1, y1, x2, y2]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry} position={[0, 0, z]}>
      <meshBasicMaterial
        ref={ink}
        color={fill}
        toneMapped={false}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}
