/**
 * Where a workflow's wire takes the pointer (docs/WORKFLOWS.md, *Wires*): within half its band - as wide on the screen at any zoom -
 * of its line. Its ribbon has no width until it is widened in its shader (Workflow2D `widened`), so the pointer is worked out here, on
 * the line, not on the ribbon's triangles.
 */
import * as THREE from "three";

type Pt = { x: number; y: number };

/** Whether `at` is within `half` (page units) of the line through `pts`. */
export function onWireLine(pts: readonly Pt[], at: Pt, half: number): boolean {
  if (!(half > 0)) return false;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / len2)) : 0;
    if (Math.hypot(at.x - (a.x + t * dx), at.y - (a.y + t * dy)) <= half) return true;
  }
  return false;
}

/**
 * A wire's band's raycast: the ray met where the band lies (its plane, facing the camera), taken where that is on the line through
 * `pts` (the band's own units) within `half.value` - read as the ray is cast, the band's half width at the zoom then.
 */
export function wireRaycast(pts: readonly Pt[], half: { value: number }) {
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const at = new THREE.Vector3();
  const local = new THREE.Vector3();
  return function (this: THREE.Object3D, raycaster: THREE.Raycaster, intersects: THREE.Intersection[]) {
    this.getWorldPosition(at);
    plane.constant = -at.z;
    if (!raycaster.ray.intersectPlane(plane, at) || !onWireLine(pts, this.worldToLocal(local.copy(at)), half.value)) return;
    intersects.push({ distance: raycaster.ray.origin.distanceTo(at), point: at.clone(), object: this });
  };
}
