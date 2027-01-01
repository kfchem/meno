import * as THREE from "three";
import type { BondLine } from "../utils/molecule3d";
import { commitInstanceMatrices } from "./instances";

/**
 * Where a molecule's balls and sticks are put, instance by instance: for
 * what is drawn (Molecule3DView) and for what the pointer is found on
 * (./frontPart) alike, so that the two stand in the same places.
 */

const UP = new THREE.Vector3(0, 1, 0);
const mtx = new THREE.Matrix4();
const q = new THREE.Quaternion();
const scale = new THREE.Vector3();
const mid = new THREE.Vector3();
const dir = new THREE.Vector3();

/** Each atom's ball where it is, as large as `radius` says, and `extra` larger all round - none for an atom its look leaves out. */
export function placeAtoms(mesh: THREE.InstancedMesh, places: Float32Array, radius: (i: number) => number, extra: number | ((i: number) => number)) {
  const n = places.length / 3;
  for (let i = 0; i < n; i++) {
    const own = radius(i);
    const r = own > 0 ? own + (typeof extra === "number" ? extra : extra(i)) : 0;
    mtx.makeScale(r, r, r).setPosition(places[3 * i], places[3 * i + 1], places[3 * i + 2]);
    mesh.setMatrixAt(i, mtx);
  }
  // (its sphere read off the matrices, not each ball's taken into it: a protein's tens of thousands at every frame it moves)
  commitInstanceMatrices(mesh);
}

/** Each bond's lines, cylinders from end to end, `extra` thicker all round (by line, if it is a function). */
export function placeBonds(mesh: THREE.InstancedMesh, lines: BondLine[], extra: number | ((k: number) => number)) {
  lines.forEach((line, k) => placePiece(mesh, k, line.a, line.b, line.r + (line.r > 0 ? (typeof extra === "number" ? extra : extra(k)) : 0)));
  commitInstanceMatrices(mesh);
}

/** A cylinder of radius `r` from `a` to `b`, as instance `k`. */
export function placePiece(mesh: THREE.InstancedMesh, k: number, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  dir.subVectors(b, a);
  const length = dir.length();
  q.setFromUnitVectors(UP, length > 1e-9 ? dir.divideScalar(length) : UP);
  mtx.compose(mid.addVectors(a, b).multiplyScalar(0.5), q, scale.set(r, length, r));
  mesh.setMatrixAt(k, mtx);
}
