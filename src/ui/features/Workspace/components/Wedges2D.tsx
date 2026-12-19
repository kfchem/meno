import * as THREE from "three";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { Poly } from "../../../../lib/chem/layout2d";
import { polyTriangles } from "./polyTriangles";
import { useDrawnLayout } from "./drawnLayoutContext";
import { drawnInk, inkOnce } from "./drawnInk";
import { markStrength } from "../utils/appear";

/** A mark of a label's among the shapes - a charge's circle: the atom it is of, by its place, and its vertices, `from` to `to`. */
type Mark = { label: number; from: number; to: number };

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
  const { layout, opts, atoms, growing, leaving, letters } = useDrawnLayout();
  const invalidate = useThree((st) => st.invalidate);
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
    // (each shape in its own colour, where it has one - and a mark of a label's, a charge's circle, as strong as its atom's letters:
    //  `marks`, below)
    const colors = new Float32Array((n / 3) * 4);
    const marks: Mark[] = [];
    const base = new THREE.Color(opts.bondColor ?? "black");
    const c = new THREE.Color();
    let k = 0;
    let s = 0;
    for (const p of layout.polys) {
      if (p.points.length < 3) continue;
      const t = shapes[s++];
      const col = p.color ? c.set(p.color) : base;
      positions.set(t, k);
      for (let j = (k / 3) * 4; j < ((k + t.length) / 3) * 4; j += 4) {
        colors[j] = col.r;
        colors[j + 1] = col.g;
        colors[j + 2] = col.b;
        colors[j + 3] = 1;
      }
      if (p.label != null) marks.push({ label: p.label, from: k / 3, to: (k + t.length) / 3 });
      k += t.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 4));
    g.userData.marks = marks;
    return g;
  }, [layout, opts.bondColor]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  // (a mark of a label's - a charge's circle - as strong as its atom's letters, and not before they are drawn: held back as its
  //  structure comes in, gone ahead as it goes (utils/appear `markStrength`); set in the commit that brings the layout, and again at
  //  once as the letters it waits for are drawn - drawnLayoutContext `LettersWaiting`)
  const now = useRef({ geometry, atoms, growing, leaving });
  const write = useRef(() => {});
  write.current = () => {
    const { geometry: g, atoms, growing, leaving } = now.current;
    const marks = g.userData.marks as Mark[];
    if (!marks.length) return;
    const color = g.getAttribute("color") as THREE.BufferAttribute;
    const a = color.array as Float32Array;
    const waiting = letters?.get();
    let changed = false;
    for (const m of marks) {
      const v = markStrength(atoms[m.label]?.id ?? NaN, growing, leaving, waiting);
      if (a[m.from * 4 + 3] === v) continue;
      for (let j = m.from; j < m.to; j++) a[j * 4 + 3] = v;
      changed = true;
    }
    if (changed) color.needsUpdate = true;
  };
  useLayoutEffect(() => {
    now.current = { geometry, atoms, growing, leaving };
    write.current();
  }, [geometry, atoms, growing, leaving]);
  useLayoutEffect(
    () =>
      letters?.hear(() => {
        write.current();
        invalidate();
      }),
    [letters, invalidate],
  );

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
