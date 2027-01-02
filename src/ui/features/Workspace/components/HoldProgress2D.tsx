import type * as THREE from "three";
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor } from "../store";
import { ALPHA, COLORS } from "../../../theme/colors";
import { levelStep, restingAt, type Level } from "./ringTiming";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { heldSpread } from "./held";
import { settling } from "./holdSpread";

/** How quickly the ring goes once it has opened, in seconds. */
const FADE_S = 0.14;

/**
 * A press held still until it is a long press (`longPress`), on empty space
 * or on an arrow and the like: a ring opening where it is from that moment,
 * as the box begins there or the thing is taken hold of, and going again.
 * Before then nothing shows. (On an atom or a bond, the selection's shade
 * spreads: SelectionShade2D.)
 */
export default function HoldProgress2D() {
  const press = useEditor((s) => s.longPress);
  const { invalidate } = useThree();
  // (the ring opening or going, and since when: the first frame drawn of it - none of a press long done as the page is mounted)
  const shown = useRef<{ press: typeof press; began?: number; fade: Level; over: boolean }>({ press, fade: restingAt(0), over: true });
  const ring = useRef<THREE.Mesh>(null!);
  if (shown.current.press !== press) shown.current = { press, fade: restingAt(1), over: !press?.at };

  useFrame((_, dt) => {
    const s = shown.current;
    if (!ring.current) return;
    const at = s.press?.at;
    if (s.over || !at) {
      ring.current.visible = false;
      return;
    }
    const now = performance.now();
    s.began ??= now;
    const u = heldSpread(s.began, now);
    if (u >= 1) levelStep(s.fade, 0, dt, FADE_S);
    ring.current.visible = true;
    ring.current.position.set(at.x, at.y, 0.5);
    ring.current.scale.setScalar(Math.max(1e-3, 0.4 * NOMINAL_BOND_LENGTH * settling(u)));
    (ring.current.material as THREE.MeshBasicMaterial).opacity = ALPHA.highlight * u * s.fade.at;
    if (s.fade.at <= 0) s.over = true;
    invalidate();
  });

  return (
    <mesh ref={ring} visible={false} renderOrder={40}>
      <ringGeometry args={[0.82, 1, 48]} />
      <meshBasicMaterial color={COLORS.highlight} transparent opacity={0} depthTest={false} toneMapped={false} />
    </mesh>
  );
}
