import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { onWireLine, wireRaycast } from "./wireTaken";

// An L-shaped wire: across from (0, 0) to (10, 0), then up to (10, 6).
const L = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 6 },
];

describe("onWireLine", () => {
  it("takes a point within half its band of either leg, and none further", () => {
    expect(onWireLine(L, { x: 5, y: 0.4 }, 0.5)).toBe(true);
    expect(onWireLine(L, { x: 5, y: 0.6 }, 0.5)).toBe(false);
    expect(onWireLine(L, { x: 10.5, y: 3 }, 0.5)).toBe(true);
    expect(onWireLine(L, { x: 9.4, y: 3 }, 0.5)).toBe(false);
  });

  it("goes no further than its ends: past (0, 0) by 0.6 along its line is off it", () => {
    expect(onWireLine(L, { x: -0.4, y: 0 }, 0.5)).toBe(true);
    expect(onWireLine(L, { x: -0.6, y: 0 }, 0.5)).toBe(false);
    expect(onWireLine(L, { x: 10, y: 6.6 }, 0.5)).toBe(false);
  });

  it("takes nothing with no width yet (before the band is first drawn) or no line", () => {
    expect(onWireLine(L, { x: 5, y: 0 }, 0)).toBe(false);
    expect(onWireLine([{ x: 0, y: 0 }], { x: 0, y: 0 }, 1)).toBe(false);
  });
});

describe("wireRaycast", () => {
  const cast = (mesh: THREE.Object3D, x: number, y: number) => {
    const r = new THREE.Raycaster(new THREE.Vector3(x, y, 50), new THREE.Vector3(0, 0, -1));
    return r.intersectObject(mesh, false);
  };
  const band = (half: { value: number }, at: [number, number, number] = [0, 0, 0.012]) => {
    const group = new THREE.Group();
    group.position.set(...at);
    // (a ribbon of no width on the CPU, as Workflow2D's is: its own triangles are never hit)
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    mesh.raycast = wireRaycast(L, half);
    group.add(mesh);
    group.updateMatrixWorld(true);
    return mesh;
  };

  it("meets a ray looking down onto the page where it is on the line, at the band's plane", () => {
    const mesh = band({ value: 0.5 });
    const hit = cast(mesh, 5, 0.3);
    expect(hit).toHaveLength(1);
    expect(hit[0].object).toBe(mesh);
    expect(hit[0].point.x).toBeCloseTo(5, 9);
    expect(hit[0].point.y).toBeCloseTo(0.3, 9);
    expect(hit[0].point.z).toBeCloseTo(0.012, 9);
    expect(hit[0].distance).toBeCloseTo(50 - 0.012, 9);
    expect(cast(mesh, 5, 0.7)).toHaveLength(0);
  });

  it("reads the half width as it is cast (a zoom changes it, not the geometry)", () => {
    const half = { value: 0.5 };
    const mesh = band(half);
    expect(cast(mesh, 5, 0.7)).toHaveLength(0);
    half.value = 1;
    expect(cast(mesh, 5, 0.7)).toHaveLength(1);
  });

  it("works in the band's own units where its group is moved", () => {
    const mesh = band({ value: 0.5 }, [100, 20, 0.012]);
    expect(cast(mesh, 105, 20.2)).toHaveLength(1);
    expect(cast(mesh, 5, 0.2)).toHaveLength(0);
  });
});
