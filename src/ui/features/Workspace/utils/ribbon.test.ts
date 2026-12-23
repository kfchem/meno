import { describe, expect, it } from "vitest";
import type { Biopolymer, ChainRun } from "../../../../lib/chem/biopolymer";
import * as THREE from "three";
import { residueOnRay, RIBBON_SIZE, ribbonBand, ribbonMesh, ribbonPoints, STRUCTURE_COLOURS } from "./ribbon";

/** Six residues along x, 3.8 Å apart, their guides (carbonyl oxygens) to +y: a helix, then a strand of three, then one more. */
const places: number[] = [];
const trace: number[] = [];
const guide: number[] = [];
for (let i = 0; i < 6; i++) {
  trace.push(places.length / 3);
  places.push(3.8 * i, 0, 0);
  guide.push(places.length / 3);
  places.push(3.8 * i, 1.2, 0);
}
const run: ChainRun = { kind: "protein", residues: [0, 1, 2, 3, 4, 5], trace, guide };
const bp: Biopolymer = {
  names: [],
  residueOf: [],
  residues: [0, 1, 2, 3, 4, 5].map((k) => ({ name: "ALA", chain: k < 6 ? "A" : "B", seq: k + 1, iCode: "", standard: true })),
  structure: ["helix", "helix", "strand", "strand", "strand", null],
};

describe("a chain's ribbon", () => {
  const line = ribbonPoints(places, run, bp, "structure", 1, 1, 4);

  it("runs through its backbone atoms, a number of points to a residue", () => {
    expect(line).toHaveLength(5 * 4 + 1);
    expect(line[0].at.x).toBeCloseTo(0, 9);
    expect(line[4].at.x).toBeCloseTo(3.8, 9);
    expect(line[line.length - 1].at.x).toBeCloseTo(19, 9);
    // its width lying towards the carbonyl oxygens, square to the chain
    expect(Math.abs(line[2].across.y)).toBeCloseTo(1, 6);
    expect(line[2].along.x).toBeCloseTo(1, 6);
  });

  it("is a flat band through a helix, an arrow at a strand's end, a tube elsewhere - coloured by structure", () => {
    expect(line[0].w).toBeCloseTo(RIBBON_SIZE.helix.w, 9);
    expect(line[0].h).toBeCloseTo(RIBBON_SIZE.helix.h, 9);
    // (from the strand's last but one residue: its arrowhead, widest first)
    expect(line[12].w).toBeCloseTo(RIBBON_SIZE.arrow, 9);
    expect(line[16].w).toBeCloseTo(RIBBON_SIZE.coil.w, 9);
    expect(line[20].w).toBeCloseTo(RIBBON_SIZE.coil.w, 9);
    expect(`#${line[0].colour.getHexString()}`).toBe(STRUCTURE_COLOURS.helix);
    expect(`#${line[10].colour.getHexString()}`).toBe(STRUCTURE_COLOURS.strand);
  });

  it("shrinks to nothing as it goes, and is as large as `k` makes an ångström", () => {
    expect(ribbonPoints(places, run, bp, "structure", 0, 1, 4).every((p) => p.w === 0 && p.h === 0)).toBe(true);
    expect(ribbonPoints(places, run, bp, "structure", 1, 2, 4)[0].w).toBeCloseTo(2 * RIBBON_SIZE.helix.w, 9);
  });

  it("is made of triangles round its points, each end closed, each corner knowing its residue", () => {
    const mesh = ribbonMesh(places, [run], bp, "chain", 1, 1);
    const points = 5 * 8 + 1;
    expect(mesh.positions.length / 3).toBe(points * 10 + 2);
    expect(mesh.indices.length / 3).toBe((points - 1) * 10 * 2 + 2 * 10);
    expect(Math.max(...mesh.indices)).toBeLessThan(mesh.positions.length / 3);
    expect(new Set(mesh.residues)).toEqual(new Set([0, 1, 2, 3, 4, 5]));
  });

  it("faces each triangle the way its corners' normals do - anticlockwise seen from outside, as a renderer takes its front", () => {
    const mesh = ribbonMesh(places, [run], bp, "chain", 1, 1);
    const at = (i: number) => new THREE.Vector3().fromArray(mesh.positions, 3 * i);
    let against = 0;
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
      const face = at(b).sub(at(a)).cross(at(c).sub(at(a)));
      if (face.lengthSq() < 1e-16) continue;
      const normal = new THREE.Vector3().fromArray(mesh.normals, 3 * a).add(new THREE.Vector3().fromArray(mesh.normals, 3 * b)).add(new THREE.Vector3().fromArray(mesh.normals, 3 * c));
      if (face.dot(normal) < 0) against++;
    }
    expect(against).toBe(0);
  });
});

describe("a ribbon under the pointer", () => {
  const mesh = ribbonMesh(places, [run], bp, "structure", 1, 1);
  const band = ribbonBand(places, [run], bp, 1);
  const ray = (x: number, y: number, z: number, dx: number, dy: number, dz: number) => new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz).normalize());

  it("is the band itself, not the room round it: 1.6 Å across a helix, met at its near face - and nothing past its edge", () => {
    // (between the first two residues, both a helix's: the band flat, 0.8 Å to each side in y, its near face 0.15 Å up)
    const on = residueOnRay(band, ray(1.5, 0.7, 50, 0, 0, -1))!;
    expect(on.residue).toBe(0);
    expect(50 - on.distance).toBeGreaterThan(0);
    expect(50 - on.distance).toBeLessThan(0.15 + 1e-6);
    expect(residueOnRay(band, ray(1.5, 0.9, 50, 0, 0, -1))).toBeNull();
    // (from its side, its edge)
    expect(50 - residueOnRay(band, ray(1.5, 50, 0, 0, -1, 0))!.distance).toBeCloseTo(0.8, 6);
  });

  it("says the residue a ray meets first: down onto each, that one; along the chain, the end it comes from; away from it or beside it, none", () => {
    for (let k = 0; k < 6; k++) expect(residueOnRay(band, ray(3.8 * k + (k < 5 ? 0.3 : -0.3), 0, 50, 0, 0, -1))?.residue).toBe(k);
    expect(residueOnRay(band, ray(-50, 0, 0, 1, 0, 0))).toMatchObject({ residue: 0 });
    expect(residueOnRay(band, ray(50, 0, 0, -1, 0, 0))).toMatchObject({ residue: 5 });
    expect(residueOnRay(band, ray(9.5, 0, 50, 0, 0, 1))).toBeNull();
    expect(residueOnRay(band, ray(9.5, 40, 50, 0, 0, -1))).toBeNull();
  });

  it("is met where three.js meets the mesh that is drawn, triangle by triangle: 2 000 rays from all round", () => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    const drawn = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    let state = 7;
    const rnd = () => (state = (state * 16807) % 2147483647) / 2147483647;
    let met = 0;
    for (let i = 0; i < 2000; i++) {
      const to = new THREE.Vector3(19 * rnd(), 2.4 * rnd() - 1.2, 0.8 * rnd() - 0.4);
      const from = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(60).add(to);
      const rc = new THREE.Raycaster(from, to.clone().sub(from).normalize());
      const [theirs] = rc.intersectObject(drawn);
      const ours = residueOnRay(band, rc.ray);
      expect(!!ours).toBe(!!theirs);
      if (!theirs) continue;
      met++;
      expect(ours!.distance).toBeCloseTo(theirs.distance, 4);
      expect(ours!.residue).toBe(mesh.residues[theirs.face!.a]);
    }
    expect(met).toBeGreaterThan(500);
  });
});
