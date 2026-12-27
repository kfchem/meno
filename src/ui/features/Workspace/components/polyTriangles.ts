import * as THREE from "three";
import type { Poly, Vec2 } from "../../../../lib/chem/layout2d";

/**
 * Triangle indices for a simple polygon. Wedge outlines are no longer
 * triangles: the wide end is cut, can be dented inwards where two bonds carry
 * on from it, and the corners are rounded.
 */
export function polyTriangles(points: Vec2[]): number[] {
  if (points.length < 3) return [];
  if (points.length === 3) return [0, 1, 2];
  const contour = points.map((p) => new THREE.Vector2(p.x, p.y));
  // indices into the contour, three per triangle
  return THREE.ShapeUtils.triangulateShape(contour, []).flat();
}

const kept = new WeakMap<Poly, Float32Array>();

/**
 * The corners of a shape's triangles, x, y and 0 each, kept while the layout
 * keeps the shape: a structure not laid out again
 * (lib/chem/layoutStructures) is not cut into triangles again either.
 */
export function trianglesOf(p: Poly): Float32Array {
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
  return t;
}
