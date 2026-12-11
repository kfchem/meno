import * as THREE from "three";
import { devicePx, thinLine } from "../pageGl/units";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useEditor, useEditorStore } from "../store";
import { COLORS, ALPHA } from "../../../theme/colors";
import { TAU, follow } from "../../../theme/motion";
import { RING_MOST } from "../utils/ringBySize";
import { layRing, ringLaid, ringPlanned } from "../utils/quickAddSmiles";
import { useDrawnLayout } from "./drawnLayoutContext";

/** Lines the preview has at most: a ring's sides, and the bond that joins it to an atom. */
const LINES = RING_MOST + 1;

/**
 * Where a ring's size typed in Quick Add's field will be drawn (docs/EDITOR-2D.md, *A ring by its size*): while the field
 * holds one, thin lines in the highlight's colour where Enter puts the ring - its sides, and the bond that joins it to an
 * atom - as a bond held to be drawn by one click is shown (ClickBondPreview2D), easing in, and out as the text changes to
 * something else or Quick Add closes. Worked out once for each size typed, not at each frame; a ring on its own as soon as
 * it is laid out as Clean-up lays it out (utils/quickAddSmiles `layRing`), off the drawing's thread.
 */
export default function RingPreview2D() {
  const store = useEditorStore();
  const { camera, gl, invalidate } = useThree();
  const n = useEditor((s) => s.quickRing);
  const asked = useEditor((s) => s.quickAdd);
  const docStyle = useEditor((s) => s.docStyle);
  // (a ring on its own laid out: shown then - once for each size and style)
  const [laid, setLaid] = useState(0);
  useEffect(() => {
    if (n == null || !asked || (asked.ring && !("at" in asked.ring)) || ringLaid(n, docStyle)) return;
    let live = true;
    void layRing(n, docStyle).then(() => live && setLaid((k) => k + 1));
    return () => {
      live = false;
    };
  }, [n, asked, docStyle]);
  const lineWidthWorld = useDrawnLayout().opts.lineWidthPx;
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  const seen = useRef(0);
  // (the lines last shown: they fade out where they were)
  const last = useRef<[{ x: number; y: number }, { x: number; y: number }][]>([]);
  const lines = useMemo(() => {
    if (n == null || !asked) return null;
    return ringPlanned(store.getState(), asked, n)?.lines ?? null;
    // (the drawing it is put on does not change while Quick Add is open)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- laid, docStyle: a ring on its own laid out since, in the page's style
  }, [n, asked, store, laid, docStyle]);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const z = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  // (a frame drawn as it comes or goes: the page draws only when asked)
  useEffect(() => invalidate(), [lines, invalidate]);

  useFrame((_, dt) => {
    if (lines) last.current = lines;
    const goal = lines ? 1 : 0;
    if (seen.current !== goal) {
      const next = follow(seen.current, goal, Math.min(dt || 0.016, 1 / 20), TAU.quick);
      seen.current = Math.abs(next - goal) < 0.01 ? goal : next;
      invalidate();
    }
    const zoom = (camera as THREE.OrthographicCamera).zoom || 1;
    // (as wide as the drawing's lines - thinner than a device pixel, a device pixel wide and as much fainter: pageGl/units `thinLine`)
    const drawn = thinLine(lineWidthWorld, devicePx(zoom, gl.getPixelRatio()));
    meshes.current.forEach((m, i) => {
      if (!m) return;
      const line = last.current[i];
      m.visible = seen.current > 0 && !!line;
      if (!m.visible || !line) return;
      const [from, to] = line;
      (m.material as THREE.MeshBasicMaterial).opacity = ALPHA.highlight * seen.current * drawn.ink;
      q.setFromAxisAngle(z, Math.atan2(to.y - from.y, to.x - from.x));
      m.position.set((from.x + to.x) / 2, (from.y + to.y) / 2, -0.04);
      m.quaternion.copy(q);
      m.scale.set(Math.max(Math.hypot(to.x - from.x, to.y - from.y), 1e-6), drawn.width, 1);
    });
  });

  return (
    <group>
      {Array.from({ length: LINES }, (_, i) => (
        <mesh key={i} ref={(m) => void (meshes.current[i] = m)} visible={false}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial color={COLORS.highlight} transparent opacity={0} depthWrite={false} depthTest={true} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
