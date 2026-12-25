import * as THREE from "three";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Poly } from "../../../../lib/chem/layout2d";
import { polyTriangles } from "./polyTriangles";
import { useDrawnLayout } from "./drawnLayoutContext";
import OnEachLevel from "./OnEachLevel";
import { drawnInk, inkOnce } from "./drawnInk";
import { awayStrengths, useInkAway } from "./inkAway";
import { inkOnceWhileFaint, partStrengths } from "./structureStrength";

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
function LevelWedges() {
  const { layout, opts, atoms, growing, held } = useDrawnLayout();
  // (any of the drawing fainter than whole: painted once with the bonds - components/structureStrength)
  const faint = useRef(false);
  faint.current = !!(growing?.size || held?.size);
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
    // (each shape in its own colour, where it has one - and as strong as its structure, coming into view or leaving: utils/appear
    //  `strengthOf`)
    const colors = new Float32Array((n / 3) * 4);
    const strengths = partStrengths(layout, "polys", layout.polys.length, atoms, growing, held);
    const base = new THREE.Color(opts.bondColor ?? "black");
    const c = new THREE.Color();
    let k = 0;
    let s = 0;
    for (let i = 0; i < layout.polys.length; i++) {
      const p = layout.polys[i];
      if (p.points.length < 3) continue;
      const t = shapes[s++];
      const strength = strengths ? strengths[i] : 1;
      const col = p.color ? c.set(p.color) : base;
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
  }, [layout, opts.bondColor, atoms, growing, held]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  // (none of a structure not there in a talk)
  useInkAway((ink) => {
    const strengths = awayStrengths(partStrengths(layout, "polys", layout.polys.length, atoms, growing, held), ink?.owners.polys ?? [], ink);
    const colors = geometry.getAttribute("color") as THREE.BufferAttribute;
    let v = 0;
    layout.polys.forEach((p, i) => {
      const end = v + (triangles.current.get(p)?.length ?? 0) / 3;
      for (; v < end; v++) colors.setW(v, strengths ? strengths[i] : 1);
    });
    colors.needsUpdate = true;
  });

  // (as faint as the bonds, and painted once with them: components/drawnInk)
  const material = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ camera, viewport }) => {
    if (!material.current) return;
    inkOnce(material.current, drawnInk(opts, (camera as THREE.OrthographicCamera).zoom || 1, viewport.dpr).ink);
    inkOnceWhileFaint(material.current, faint.current);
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
        // (one at no strength not drawn at all: it takes no pixel from the ink painted once - components/structureStrength)
        alphaTest={0.001}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

export default function Wedges2D() {
  return <OnEachLevel part={LevelWedges} />;
}
