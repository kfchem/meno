import * as THREE from "three";
import { useEffect, useMemo } from "react";
import { polyTriangles } from "./polyTriangles";
import { useDrawnLayout } from "./drawnLayoutContext";
import { useInkAway } from "./inkAway";

/**
 * What lies behind the drawing, from the shared layout: rings filled with a
 * colour, then parts highlighted in one (docs/EDITOR-2D.md, *Colour*) -
 * each in its colour exactly, flat and opaque, so that pieces of one colour run
 * together into one shape with a sharp edge, as on the page. Under the
 * selection's shade, which shows over them what is selected.
 */
export default function Fills2D() {
  const { layout } = useDrawnLayout();
  const geometry = useMemo(() => {
    const under = layout.under ?? [];
    if (!under.length) return null;
    const positions: number[] = [];
    const colors: number[] = [];
    const c = new THREE.Color();
    // (whose place in `under` each corner is of)
    const of: number[] = [];
    for (const [k, u] of under.entries()) {
      if (u.points.length < 3) continue;
      c.set(u.color);
      for (const i of polyTriangles(u.points)) {
        positions.push(u.points[i].x, u.points[i].y, 0);
        colors.push(c.r, c.g, c.b);
        of.push(k);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.userData.of = of;
    return g;
  }, [layout]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  // (none of a structure not there in a talk: only the triangles of the rest drawn)
  useInkAway((ink) => {
    const of = geometry?.userData.of as number[] | undefined;
    if (!geometry || !of || (!ink && !geometry.index)) return;
    if (!geometry.index) geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(of.length), 1));
    const index = geometry.index!;
    let n = 0;
    of.forEach((k, v) => {
      if (!ink?.gone(ink.owners.under[k])) index.setX(n++, v);
    });
    index.needsUpdate = true;
    geometry.setDrawRange(0, n);
  });
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} position={[0, 0, -0.05]} renderOrder={-3} frustumCulled={false} raycast={() => {}}>
      <meshBasicMaterial color="#ffffff" vertexColors toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
    </mesh>
  );
}
