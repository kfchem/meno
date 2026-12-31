/**
 * The lines of a table on the page (lib/chem/tableWords), as wide as the bonds' and in the labels' colour, beside its letters: drawn in
 * one go, however many they are. As the table changes each line it still has goes over to where it is to be, one it has no longer fades
 * where it was and a new one comes where it is (TAU.quick).
 */
import * as THREE from "three";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ruleEnds, type Rule, type RuleSeen } from "../../../../lib/chem/tableWords";
import { strokeTriangles } from "../../../../lib/chem/shapes";
import { devicePx } from "../pageGl/units";
import { pairMiddles, ThinStrokes } from "./drawnInk";
import { rulesEasing } from "./rulesEasing";
import { useDrawnLayout } from "./drawnLayoutContext";
import { usePageSeen } from "./pageSeen";
import { pressHeld } from "./pressHeld";
import { NO_RAYCAST, usePartFrames } from "./partFrames";

/** Under the letters, over what lies under them. */
const ORDER = 29;

/** The lines as triangles, each vertex as strong as its line. */
function rulesGeometry(rules: readonly RuleSeen[], width: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  for (const r of rules) {
    const t = strokeTriangles(ruleEnds(r, width), false, width);
    const base = positions.length / 2;
    positions.push(...t.positions);
    for (const i of t.indices) indices.push(base + i);
    for (let k = 0; k < t.positions.length / 2; k++) colours.push(1, 1, 1, r.strength);
  }
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array((positions.length / 2) * 3);
  for (let i = 0; i < positions.length / 2; i++) {
    pos[3 * i] = positions[2 * i];
    pos[3 * i + 1] = positions[2 * i + 1];
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("middle", new THREE.BufferAttribute(pairMiddles(positions), 3));
  g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colours), 4));
  g.setIndex(indices);
  return g;
}

/** Lines as strong as they are, drawn. */
export function RulesInk({ rules }: { rules: readonly RuleSeen[] }) {
  const { opts } = useDrawnLayout();
  const width = opts.lineWidthPx;
  const geometry = useMemo(() => rulesGeometry(rules, width), [rules, width]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // (thinner than a device pixel: a device pixel wide and as much fainter, as the drawing's: components/drawnInk)
  const thin = useMemo(() => new ThinStrokes(), []);
  const dpr = useThree((st) => st.viewport.dpr);
  usePartFrames(useCallback((px: number) => thin.at(devicePx(1 / px, dpr)), [thin, dpr]));
  const material = useRef<THREE.Material | null>(null);
  const strokeRef = useCallback(
    (m: THREE.MeshBasicMaterial | null) => {
      if (material.current && material.current !== m) thin.delete(material.current);
      material.current = m;
      if (m) thin.add(m, width);
    },
    [thin, width],
  );
  return (
    <mesh geometry={geometry} renderOrder={ORDER} frustumCulled={false} raycast={NO_RAYCAST}>
      <meshBasicMaterial ref={strokeRef} color={opts.labelColor ?? "black"} vertexColors transparent depthTest={false} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** A table's lines at `rules`, eased there. `fadeIn`: they come by themselves. `strength`: how strong the table is drawn, coming or going. `at`: where on the page they are drawn about, where that moves as the table changes. */
export function TableRules2D({ rules, fadeIn = false, strength = 1, at }: { rules: readonly Rule[]; fadeIn?: boolean; strength?: number; at?: { x: number; y: number } }) {
  const invalidate = useThree((st) => st.invalidate);
  const easing = useRef<ReturnType<typeof rulesEasing> | null>(null);
  const pageSeen = usePageSeen();
  easing.current ??= rulesEasing(rules, fadeIn && pageSeen());
  const e = easing.current;
  const [seen, setSeen] = useState(e.seen);
  const [x, y] = [at?.x ?? 0, at?.y ?? 0];
  const stood = useRef({ x, y });
  useLayoutEffect(() => {
    // (seen from the new place on in this same frame: none in one frame where they would be from the old)
    if (e.to(rules, { x: stood.current.x - x, y: stood.current.y - y }, pressHeld())) setSeen(e.seen);
    stood.current = { x, y };
    invalidate();
  }, [e, rules, x, y, invalidate]);
  useFrame((_, dt) => {
    if (!e.step(dt)) return;
    setSeen(e.seen);
    invalidate();
  });
  const drawn = useMemo(() => (strength < 1 ? seen.map((r) => ({ ...r, strength: r.strength * strength })) : seen), [seen, strength]);
  return drawn.length ? <RulesInk rules={drawn} /> : null;
}
