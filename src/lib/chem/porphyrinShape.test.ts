import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readComponent } from "./ccd";
import type { GeoAtom } from "./ordersFromGeometry";
import { porphyrinsIn } from "./porphyrinShape";

/** The haem of the CCD, its heavy atoms without its iron, by their names. */
function haem() {
  const c = readComponent(readFileSync(new URL("./testdata/ccd/HEM.cif", import.meta.url), "utf8"))!;
  const kept = c.atoms.filter((a) => a.element !== "H" && a.name !== "FE");
  const at = new Map<string, GeoAtom>(kept.map((a) => [a.name, { el: a.element, ...a.at! }]));
  const bonds = c.bonds.filter((b) => at.has(b.a) && at.has(b.b)).map((b): [string, string] => [b.a, b.b]);
  return { at, bonds };
}
type Haem = ReturnType<typeof haem>;
const PYRROLES = [..."ABCD"].map((p) => [`N${p}`, `C1${p}`, `C2${p}`, `C3${p}`, `C4${p}`]);
/** The porphyrins found in it as it stands, by the names of their N. */
function found({ at, bonds }: Haem) {
  const names = [...at.keys()];
  const near = names.map((n) => bonds.flatMap(([a, b]) => (a === n ? [names.indexOf(b)] : b === n ? [names.indexOf(a)] : [])).filter((i) => i >= 0));
  return porphyrinsIn([...at.values()], near, PYRROLES.map((r) => r.map((n) => names.indexOf(n)))).map((p) => ({ ns: p.ns.map((i) => names[i]), size: p.ring.size }));
}
const plus = (p: GeoAtom, q: { x: number; y: number; z: number }, k = 1): GeoAtom => ({ ...p, x: p.x + k * q.x, y: p.y + k * q.y, z: p.z + k * q.z });
const way = (p: GeoAtom, q: GeoAtom) => { const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z); return { x: (q.x - p.x) / d, y: (q.y - p.y) / d, z: (q.z - p.z) / d }; };
/** `name` set `far` from `from`, on the way it stands. */
const drawnTo = (h: Haem, name: string, from: string, far: number) => h.at.set(name, plus({ ...h.at.get(from)!, el: h.at.get(name)!.el }, way(h.at.get(from)!, h.at.get(name)!), far));
/** Square to the ring's plane. */
const up = ({ at }: Haem) => {
  const [m, p, q] = ["NA", "NB", "NC"].map((n) => at.get(n)!);
  const [u, v] = [way(m, p), way(m, q)];
  const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const d = Math.hypot(n.x, n.y, n.z);
  return { x: n.x / d, y: n.y / d, z: n.z / d };
};
/** `name`, on `from`, tilted out of the plane by `deg`. */
function tilted(h: Haem, name: string, from: string, deg: number) {
  const [n, u] = [up(h), way(h.at.get(from)!, h.at.get(name)!)];
  const t = (deg * Math.PI) / 180;
  h.at.set(name, plus({ ...h.at.get(from)!, el: "C" }, { x: Math.cos(t) * u.x + Math.sin(t) * n.x, y: Math.cos(t) * u.y + Math.sin(t) * n.y, z: Math.cos(t) * u.z + Math.sin(t) * n.z }, 1.52));
}
const without = (h: Haem, names: string[]) => { names.forEach((n) => h.at.delete(n)); h.bonds = h.bonds.filter(([a, b]) => h.at.has(a) && h.at.has(b)); return h; };
const changed = (change: (h: Haem) => void) => { const h = haem(); change(h); return found(h); };

describe("a porphyrin told by its places", () => {
  const ONE = [{ ns: ["NA", "NB", "NC", "ND"], size: 24 }];

  it("is the haem of the CCD, in its places and each atom moved by 0.1 A", () => {
    expect(found(haem())).toEqual(ONE);
    for (let run = 0; run < 20; run++) {
      const h = haem();
      [...h.at].forEach(([n, a], i) => {
        const [t, z] = [2.399963 * (i * 7 + run * 13 + 1), ((i * 37 + run * 53) % 100) / 50 - 0.99];
        const s = Math.sqrt(1 - z * z);
        h.at.set(n, plus(a, { x: s * Math.cos(t), y: s * Math.sin(t), z }, 0.1));
      });
      expect(found(h), `${run}`).toEqual(ONE);
    }
  });

  it("is one with nothing on a pyrrole, and with a group on a linking carbon", () => {
    expect(changed((h) => without(h, ["CMB", "CAB", "CBB"]))).toEqual(ONE);
    expect(changed((h) => { h.at.set("CX", plus(h.at.get("CHA")!, way(h.at.get("NC")!, h.at.get("CHA")!), 1.5)); h.bonds.push(["CHA", "CX"]); })).toEqual(ONE);
  });

  it("is none with a saturated carbon in the ring: a chlorin's groups out of their pyrrole's plane, a chlorin's CH2-CH2, a phlorin's CH2", () => {
    expect(changed((h) => { tilted(h, "CMD", "C2D", 20); tilted(h, "CAD", "C3D", -20); })).toEqual(ONE);
    expect(changed((h) => { tilted(h, "CMD", "C2D", 50); tilted(h, "CAD", "C3D", -50); })).toEqual([]);
    expect(changed((h) => tilted(h, "CMD", "C2D", -50))).toEqual([]);
    const longer = (h: Haem) => { without(h, ["CMB", "CAB", "CBB"]); for (const c of ["C2B", "C3B"]) h.at.set(c, plus(h.at.get(c)!, way(h.at.get("NB")!, h.at.get(c)!), 0.13)); };
    expect(changed(longer)).toEqual([]);
    // (drawn out from the ring: its two bonds 1.5 A and longer, its angle under 115 degrees)
    const out = (by: number) => (h: Haem) => { const [p, q, l] = ["C1A", "C4D", "CHA"].map((n) => h.at.get(n)!); h.at.set("CHA", plus(l, way({ ...p, x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: (p.z + q.z) / 2 }, l), by)); };
    expect(changed(out(0.05))).toEqual(ONE);
    expect(changed(out(0.25))).toEqual([]);
  });

  it("is none with an atom of four neighbours, an O or an N at an end on it, a linking N, an N of three neighbours, or a ring not closed", () => {
    const on = (name: string, el: string) => (h: Haem) => { h.at.set("X1", { ...plus(h.at.get(name)!, up(h), 1.4), el }); h.bonds.push([name, "X1"]); };
    expect(changed(on("C2A", "C"))).toEqual([]);
    expect(changed(on("CHB", "O"))).toEqual([]);
    expect(changed(on("NA", "C"))).toEqual([]);
    // (a linking carbon with two methyls)
    expect(changed((h) => { on("CHB", "C")(h); h.at.set("X2", plus(h.at.get("CHB")!, up(h), -1.4)); h.bonds.push(["CHB", "X2"]); })).toEqual([]);
    expect(changed((h) => h.at.set("CMA", { ...h.at.get("CMA")!, el: "O" }))).toEqual([]);
    expect(changed((h) => h.at.set("CHA", { ...h.at.get("CHA")!, el: "N" }))).toEqual([]);
    expect(changed((h) => { h.bonds = h.bonds.filter(([a, b]) => !(a === "CHA" && b === "C4D") && !(b === "CHA" && a === "C4D")); })).toEqual([]);
  });

  it("is one of four pyrroles joined in a ring by carbons, and none of three or of five", () => {
    const crown = (n: number) => {
      // (each pyrrole a pentagon of sides 1.39 A, its N toward the middle, so far out that a carbon 1.39 A from both joins each two)
      const r = 1.39 / (2 * Math.sin(Math.PI / 5));
      const at = (out: number, k: number, j: number): [number, number] => { const [t, u] = [(k * 2 * Math.PI) / n, (k * 2 * Math.PI) / n + Math.PI + (j * 2 * Math.PI) / 5]; return [out * Math.cos(t) + r * Math.cos(u), out * Math.sin(t) + r * Math.sin(u)]; };
      const gap = (out: number) => { const [p, q] = [at(out, 0, 4), at(out, 1, 1)]; return Math.hypot(p[0] - q[0], p[1] - q[1]); };
      const between = (out: number) => { const [p, q] = [at(out, 0, 1), at(out, 1, 4)]; return Math.min(gap(out), Math.hypot(p[0] - q[0], p[1] - q[1])); };
      let out = 1;
      while (between(out) < 2.45) out += 0.01;
      const outward = at(out, 0, 1)[1] > 0 ? 1 : 4;
      const atoms: GeoAtom[] = [];
      const bonds: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        for (let j = 0; j < 5; j++) { const [x, y] = at(out, k, j); atoms.push({ el: j ? "C" : "N", x, y, z: 0 }); bonds.push([6 * k + j, 6 * k + ((j + 1) % 5)]); }
        const [p, q] = [at(out, k, outward), at(out, k + 1, 5 - outward)];
        const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        const by = Math.sqrt(1.39 ** 2 - (Math.hypot(p[0] - q[0], p[1] - q[1]) / 2) ** 2) / Math.hypot(mx, my);
        atoms.push({ el: "C", x: mx * (1 + by), y: my * (1 + by), z: 0 });
        bonds.push([6 * k + outward, 6 * k + 5], [6 * ((k + 1) % n) + 5 - outward, 6 * k + 5]);
      }
      const near = atoms.map((_, i) => bonds.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : [])));
      return porphyrinsIn(atoms, near, Array.from({ length: n }, (_, k) => [0, 1, 2, 3, 4].map((j) => 6 * k + j))).map((p) => [p.ring.size, p.ns.length]);
    };
    expect([3, 4, 5].map(crown)).toEqual([[], [[24, 4]], []]);
  });

  it("is none with two CH2= on one pyrrole, by their lengths; two short bonds there with the ring's own between them are misplaced", () => {
    const two = (between: number) => (h: Haem) => {
      const [p, q] = [h.at.get("C2D")!, h.at.get("C3D")!];
      const more = (between - Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z)) / 2;
      const u = way(p, q);
      h.at.set("C2D", plus(p, u, -more));
      h.at.set("C3D", plus(q, u, more));
      drawnTo(h, "CMD", "C2D", 1.34);
      drawnTo(h, "CAD", "C3D", 1.34);
    };
    expect(changed(two(1.48))).toEqual([]);
    expect(changed(two(1.36))).toEqual(ONE);
  });
});
