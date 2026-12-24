import type { Layout2D } from "../engine";
import type { LayoutInput } from "../perceive";

/** The centres given whose marks do not say what is given, by the signed volume of each one's bonds: a wedge from it up, hashes down, an H not drawn opposite the rest. Asks nothing of the layout or of Meno's reader. */
export function readFromMarks(input: LayoutInput, d: Layout2D): number[] {
  const given = input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
  return given.filter((c) => {
    const { neighbours, volume } = input.atoms[c].tetra!;
    const way = (x: number, y: number, to: number) => {
      const l = Math.hypot(x - d.x[c], y - d.y[c]);
      const stereo = d.wedges.find((w) => w.from === c && (to < 0 ? w.to < 0 : w.to === to))?.stereo;
      return [(x - d.x[c]) / l, (y - d.y[c]) / l, stereo === "up" ? 1 : stereo === "down" ? -1 : 0];
    };
    const bonds = neighbours.filter((n) => n >= 0).map((n) => way(d.x[n], d.y[n], n));
    const h = d.hydrogens.find((q) => q.on === c);
    const rest = [0, 1, 2].map((k) => -bonds.reduce((s, b) => s + b[k], 0));
    const own = neighbours.map((n) => (n >= 0 ? bonds[neighbours.filter((m) => m >= 0).indexOf(n)] : h ? way(h.at.x, h.at.y, -1) : rest));
    const [u, v, w] = [1, 2, 3].map((i) => own[i].map((q, k) => q - own[0][k]));
    const says = u[0] * (v[1] * w[2] - v[2] * w[1]) + u[1] * (v[2] * w[0] - v[0] * w[2]) + u[2] * (v[0] * w[1] - v[1] * w[0]);
    return Math.sign(says) !== -volume;
  });
}
