import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { BLUE_MARK, markDepth, markStrength } from "./blueMark";
import { easeOutCubic, lightStep, unlit, type Light } from "./ringTiming";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { ATOM_HOVER_RING_RADIUS_RATIO } from "../constants";
import { startAlone } from "../utils/stroke";
import { bandStep, type BandClock } from "./hoverBand";

/**
 * Where a stroke begun on empty space starts - Quick Add's Chain, a chain from empty space - while it has no bond yet: a quiet disc in the
 * look a hovered atom's ring has, eased in, and eased out once the first bond is there (the maintainer, 2026-11-17). The start's atom is
 * drawn as a bare vertex till then, no CH4 (components/DrawnLayout): the mark keeps it from being lost.
 */
export default function StrokeStart2D() {
  const start = useEditor((s) => (s.extend.active ? startAlone(s.extend.stroke, s.extend.preview) : null));
  const invalidate = useThree((s) => s.invalidate);
  const mark = useRef<{ light: Light; x: number; y: number; clock: BandClock }>({ light: unlit(), x: 0, y: 0, clock: { last: null } });
  const [, setFrame] = useState(0);
  if (start) {
    mark.current.x = start.x;
    mark.current.y = start.y;
  }
  // (a frame asked for as the start comes or goes: with the pointer held still nothing else would draw one, and the mark would wait)
  const shown = !!start;
  useEffect(() => invalidate(), [shown, invalidate]);
  useFrame(() => {
    const m = mark.current;
    const inward = !!start;
    const d = bandStep(m.clock, performance.now(), inward ? m.light.u < 1 : m.light.u > 0);
    lightStep(m.light, inward, d);
    if (m.clock.last != null) {
      setFrame((f) => f + 1);
      invalidate();
    }
  });
  const m = mark.current;
  const s = ATOM_HOVER_RING_RADIUS_RATIO * NOMINAL_BOND_LENGTH * easeOutCubic(m.light.u);
  if (s <= 1e-5) return null;
  const strength = markStrength(m.light.s);
  return (
    <mesh position={[m.x, m.y, markDepth(strength)]} scale={[s, s, 1]}>
      <circleGeometry args={[1, 64]} />
      <meshBasicMaterial {...BLUE_MARK} opacity={strength} />
    </mesh>
  );
}
