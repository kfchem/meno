import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Poly } from "../../../../lib/chem/layout2d";
import { polyTriangles } from "./polyTriangles";
import { useDrawnLayout } from "./drawnLayoutContext";
import { drawnInk, inkOnce } from "./drawnInk";
import { lettersOf } from "../utils/appear";

/**
 * The drawing's filled shapes, from the shared layout: wedges, bold bonds,
 * hashes cut as trapezoids, arrowheads, and the mitres where lines meet. All
 * of them in one mesh, rebuilt when the layout changes - which is every frame
 * of a drag - with the old geometry let go each time.
 *
 * Drawn with the see-through layers, in their order, though it is opaque:
 * the highlights under the pointer (HoverOverlay2D, AtomsHoverRings2D) are
 * see-through and come before it, so they sit behind these shapes as they
 * sit behind the lines, which hide them by depth. Drawn with the opaque
 * layers, before every see-through one, it would have them on top.
 */
export default function Wedges2D() {
  const { layout, opts, atoms, growing, leaving } = useDrawnLayout();
  // (each shape's triangles, kept while the layout keeps the shape: a
  // structure not laid out again - lib/chem/layoutStructures - is not cut
  // into triangles again either)
  const triangles = useRef(new WeakMap<Poly, Float32Array>());
  const geometry = useMemo(() => {
    const kept = triangles.current;
    const shapes: Float32Array[] = [];
    let n = 0;
    for (const p of layout.polys) {
      if (p.points.length < 3) continue;
      let t = kept.get(p);
      if (!t) {
        const at = polyTriangles(p.points);
        t = new Float32Array(at.length * 3);
        at.forEach((i, k) => {
          t![3 * k] = p.points[i].x;
          t![3 * k + 1] = p.points[i].y;
        });
        kept.set(p, t);
      }
      shapes.push(t);
      n += t.length;
    }
    const positions = new Float32Array(n);
    // (each shape in its own colour, where it has one - and as strong as its atom's letters, a charge's circle: held back as its
    //  structure comes in, gone ahead as it goes, utils/appear)
    const colors = new Float32Array((n / 3) * 4);
    const base = new THREE.Color(opts.bondColor ?? "black");
    const c = new THREE.Color();
    let k = 0;
    let s = 0;
    for (const p of layout.polys) {
      if (p.points.length < 3) continue;
      const t = shapes[s++];
      const col = p.color ? c.set(p.color) : base;
      const strength = p.label == null ? 1 : lettersOf(atoms[p.label]?.id ?? NaN, growing, leaving);
      positions.set(t, k);
      for (let j = (k / 3) * 4; j < ((k + t.length) / 3) * 4; j += 4) {
        colors[j] = col.r;
        colors[j + 1] = col.g;
        colors[j + 2] = col.b;
        colors[j + 3] = strength;
      }
      k += t.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 4));
    return g;
  }, [layout, opts.bondColor, atoms, growing, leaving]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // (as faint as the bonds, and painted once with them: components/drawnInk)
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ camera, viewport }) => {
    if (material.current) inkOnce(material.current, drawnInk(opts, (camera as THREE.OrthographicCamera).zoom || 1, viewport.dpr).ink);
  });

  return (
    <mesh
      geometry={geometry}
      renderOrder={20}
      frustumCulled={false}
      // Let BondsPick2D handle pointer events instead of this mesh
      raycast={() => {}}
    >
      <meshBasicMaterial
        ref={material}
        color="#ffffff"
        vertexColors
        toneMapped={false}
        depthTest={false}
        depthWrite={false}
        transparent
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
