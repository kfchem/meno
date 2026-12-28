import { describe, expect, it } from "vitest";
import type { Biopolymer, ChainRun } from "../../../../lib/chem/biopolymer";
import * as THREE from "three";
import { fillStretches, residueOnRay, RIBBON_SIZE, ribbonBand, ribbonMesh, ribbonPoints, ribbonsBy, stretchesOf, STRUCTURE_COLOURS } from "./ribbon";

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

  it("goes through a residue's own atom where it is to, wherever that stands off its smooth line - and past the others as it would", () => {
    // (a zigzag, each atom 1.5 A up or down of the line: the smooth band stays within a third of that)
    const zig: number[] = [];
    run.trace.forEach((_, i) => zig.push(3.8 * i, i % 2 ? 1.5 : -1.5, 0, 3.8 * i, i % 2 ? 2.7 : -0.3, 0));
    const at = (through: number[] | null, i: number) => ribbonPoints(zig, run, bp, "structure", 1, 1, 4, undefined, through)[4 * i].at;
    const atom = (i: number) => new THREE.Vector3(3.8 * i, i % 2 ? 1.5 : -1.5, 0);
    const smooth = [0, 1, 2, 3, 4, 5].map((i) => at(null, i).distanceTo(atom(i)));
    // (its ends on their atoms; each other passed at (y0 + 4 y + y1) / 6: 0.5 where the atom is at 1.5)
    expect(smooth.map((d) => +d.toFixed(6))).toEqual([0, 1, 1, 1, 1, 0]);
    expect(at([0, 0, 0, 0, 0, 0], 2)).toEqual(at(null, 2));
    expect(at([0, 0, 1, 0, 0, 0], 2).distanceTo(atom(2))).toBeCloseTo(0, 9);
    expect(at([0, 0, 1, 0, 0, 0], 4).distanceTo(atom(4))).toBeCloseTo(1, 1);
    for (let i = 0; i < 6; i++) expect(at([1, 1, 1, 1, 1, 1], i).distanceTo(atom(i))).toBeCloseTo(0, 9);
    // (half way there, on its way)
    const half = at([0, 0, 0.5, 0, 0, 0], 2).distanceTo(atom(2));
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.8);
  });

  it("is in the colour its chain is given, whatever the style colours ribbons by; another chain's as the style has it", () => {
    const two: Biopolymer = { ...bp, residues: bp.residues.map((r, k) => ({ ...r, chain: k < 3 ? "A" : "B" })) };
    const part = (from: number): ChainRun => ({ kind: "protein", residues: [from, from + 1, from + 2], trace: trace.slice(from, from + 3), guide: guide.slice(from, from + 3) });
    const colours = (by: "structure" | "chain" | "sequence" | "#4f7cc4", run: ChainRun, said?: Parameters<typeof ribbonsBy>[1]) => [...new Set(ribbonPoints(places, run, two, ribbonsBy(by, said), 1, 1, 4).map((p) => p.colour.getHexString()))];
    const said = { chains: [{ chain: "A", colour: "#d55e00" }, { chain: "B", ribbon: true }] };
    for (const by of ["structure", "chain", "sequence", "#4f7cc4"] as const) {
      expect(colours(by, part(0), said), by).toEqual(["d55e00"]);
      expect(colours(by, part(3), said), by).toEqual(colours(by, part(3)));
    }
    // (none given: the style's way itself)
    expect(ribbonsBy("chain", { chains: [{ chain: "B", ribbon: true }] })).toBe("chain");
    expect(ribbonsBy("chain", undefined)).toBe("chain");
  });

  it("is made for each run at its own size, none of one at no size", () => {
    const other: ChainRun = { kind: "protein", residues: [3, 4, 5], trace: trace.slice(3), guide: guide.slice(3) };
    const first: ChainRun = { kind: "protein", residues: [0, 1, 2], trace: trace.slice(0, 3), guide: guide.slice(0, 3) };
    const of = (sizes: number[]) => ribbonMesh(places, [first, other], bp, "structure", sizes, 1);
    expect(of([1, 1])).toEqual(ribbonMesh(places, [first, other], bp, "structure", 1, 1));
    expect(of([0, 1])).toEqual(ribbonMesh(places, [other], bp, "structure", 1, 1));
    expect(of([0.5, 0]).positions).toEqual(ribbonMesh(places, [first], bp, "structure", 0.5, 1).positions);
  });

  it("is lit at some of its residues along their own stretch of it, no farther", () => {
    const mesh = ribbonMesh(places, [run], bp, "structure", 1, 1);
    const lit = stretchesOf(mesh, [2]);
    const xs = [...lit.indices].map((i) => mesh.positions[3 * lit.corners[i]]);
    // (the third residue's, half way to the one before it and to the one after)
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(1.5 * 3.8 - 1e-6);
    expect(Math.max(...xs)).toBeLessThanOrEqual(2.5 * 3.8 + 1e-6);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.7 * 3.8);
    // (its own corners and no others, each once)
    expect(new Set([...lit.corners].map((i) => mesh.residues[i]))).toEqual(new Set([2]));
    expect(new Set(lit.corners).size).toBe(lit.corners.length);
    expect(new Set(lit.indices).size).toBe(lit.corners.length);
    expect(stretchesOf(mesh, []).indices).toHaveLength(0);
    // (at every residue, the ribbon's own triangles, in its order)
    const all = stretchesOf(mesh, [0, 1, 2, 3, 4, 5]);
    expect([...all.indices].map((i) => all.corners[i])).toEqual([...mesh.indices]);
  });

  it("lights up where it is lit already without being found anew: only how much each corner is grown is written", () => {
    const mesh = ribbonMesh(places, [run], bp, "structure", 1, 1);
    const g = new THREE.BufferGeometry();
    let letGo = 0;
    g.addEventListener("dispose", () => letGo++);
    const grown = () => new Set(Array.from(g.getAttribute("grown").array, (x) => Math.round(1000 * x) / 1000));
    expect(fillStretches(g, mesh, new Map([[2, 0.25]]))).toBe(true);
    const [position, index] = [g.getAttribute("position"), g.getIndex()];
    expect(position.count).toBe(stretchesOf(mesh, [2]).corners.length);
    expect(grown()).toEqual(new Set([0.25]));
    const version = (g.getAttribute("grown") as THREE.BufferAttribute).version;
    letGo = 0;
    expect(fillStretches(g, mesh, new Map([[2, 0.75]]))).toBe(true);
    expect(g.getAttribute("position")).toBe(position);
    expect(g.getIndex()).toBe(index);
    expect(grown()).toEqual(new Set([0.75]));
    expect((g.getAttribute("grown") as THREE.BufferAttribute).version).toBeGreaterThan(version);
    expect(letGo).toBe(0);
    // (another residue, as many of them: its own stretch, and what was held of the last let go)
    fillStretches(g, mesh, new Map([[3, 0.75]]));
    expect(letGo).toBe(1);
    const xs = Array.from({ length: g.getAttribute("position").count }, (_, i) => g.getAttribute("position").getX(i));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(2.5 * 3.8 - 1e-6);
    expect(Math.max(...xs)).toBeLessThanOrEqual(3.5 * 3.8 + 1e-6);
    // (the ribbon made afresh, its atoms moved: where it is now)
    const moved = ribbonMesh(places.map((x, i) => (i % 3 === 2 ? x + 5 : x)), [run], bp, "structure", 1, 1);
    fillStretches(g, moved, new Map([[3, 0.75]]));
    expect(g.getAttribute("position").getZ(0)).toBeGreaterThan(3);
    expect(fillStretches(g, moved, new Map())).toBe(false);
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
