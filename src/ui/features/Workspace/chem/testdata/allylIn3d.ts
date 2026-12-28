/** An allyl(chloro)(phosphine)palladium in 3D by hand: the three carbons flat across z, the palladium under them; `groups` stand on the ends, syn or anti, each in place of that hydrogen. No calculation's geometry. */
type Side = "syn" | "anti";
type Row = [el: string, x: number, y: number, z: number];

export function allylIn3d(groups: readonly (readonly [end: 0 | 1, side: Side])[]) {
  const atoms: Row[] = [];
  const pairs: [number, number][] = [];
  const put = (el: string, at: readonly number[], on?: number) => {
    atoms.push([el, at[0], at[1], at[2]]);
    if (on != null) pairs.push([on, atoms.length - 1]);
    return atoms.length - 1;
  };
  const from = (p: readonly number[], way: readonly number[], d: number) => {
    const l = Math.hypot(...way);
    return p.map((x, k) => x + (way[k] / l) * d);
  };
  /** Three hydrogens on the atom `on`, away from `way`'s other end. */
  const three = (on: number, way: readonly number[], d: number) => {
    const l = Math.hypot(...way);
    const u = way.map((x) => x / l);
    const p = Math.abs(u[2]) < 0.9 ? [u[1], -u[0], 0] : [0, u[2], -u[1]];
    const n = Math.hypot(...p);
    const v = p.map((x) => x / n);
    const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const t of [0, 1, 2].map((k) => (2 * Math.PI * k) / 3)) put("H", from(atoms[on].slice(1) as number[], u.map((x, k) => 0.34 * x + 0.94 * (v[k] * Math.cos(t) + w[k] * Math.sin(t))), d), on);
  };
  const c = [put("C", [-1.2, 0, 0]), put("C", [0, 0.7, 0]), put("C", [1.2, 0, 0])];
  pairs.push([c[0], c[1]], [c[1], c[2]]);
  put("H", [0, 1.78, 0], c[1]);
  for (const [end, s] of [[0, -1], [1, 1]] as const)
    for (const [side, way] of [["syn", [s * 0.866, 0.5, 0]], ["anti", [0, -1, 0]]] as const) {
      const here = atoms[c[2 * end]].slice(1) as number[];
      if (!groups.some(([e, x]) => e === end && x === side)) put("H", from(here, way, 1.08), c[2 * end]);
      else three(put("C", from(here, way, 1.5), c[2 * end]), way, 1.09);
    }
  const pd = put("Pd", [0, -0.1, -1.85]);
  for (const i of c) pairs.push([pd, i]);
  put("Cl", from([0, -0.1, -1.85], [1.2, -0.1, -1.85], 2.35), pd);
  const way = [-1.2, -0.1, -1.85];
  three(put("P", from([0, -0.1, -1.85], way, 2.3), pd), way, 1.42);
  return { atoms: atoms.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })) };
}
