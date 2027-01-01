/**
 * Structures in 3D for tests, written by hand by the lengths of their bonds: "C1.53 ..." has no angles, so that the points are found for
 * them. What a test says of a structure so written is of its elements, its bonds and its lengths alone.
 */

/** Points with these distances between those bonded, the rest kept apart: found from where they are set down, the same each time. */
export function placed(n: number, lengths: readonly { a: number; b: number; d: number }[]): { x: number; y: number; z: number }[] {
  const p = Array.from({ length: n }, (_, i) => [Math.cos(i * 2.4) * (1 + i * 0.35), Math.sin(i * 2.4) * (1 + i * 0.35), Math.sin(i * 1.7)]);
  const bonded = new Set(lengths.flatMap(({ a, b }) => [a * n + b, b * n + a]));
  const move = (i: number, j: number, to: number, by: number) => {
    const v = p[i].map((x, k) => x - p[j][k]);
    const d = Math.hypot(...v) || 1e-6;
    v.forEach((x, k) => {
      const step = (by * (to - d) * x) / d;
      p[i][k] += step;
      p[j][k] -= step;
    });
  };
  for (let round = 0; round < 700; round++) {
    if (round < 400) for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (!bonded.has(i * n + j) && Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1], p[i][2] - p[j][2]) < 2.3) move(i, j, 2.3, 0.08);
    for (const { a, b, d } of lengths) move(a, b, d, 0.45);
  }
  return p.map(([x, y, z]) => ({ x, y, z }));
}

/**
 * A structure as a file of coordinates gives it, its bonds by distance, each single: its atoms by their elements, "C C O", and its bonds by
 * its atoms' numbers, counted from 1, with their lengths in angstroms: "1-2:1.52 2-3:1.43".
 */
export function byLengths(atoms: string, bonds: string): { atoms: { el: string; x: number; y: number; z: number }[]; bonds: { a1: number; a2: number; order: number }[] } {
  const el = atoms.split(" ");
  const all = bonds.split(" ").filter(Boolean).map((t) => {
    const [, a, b, d] = /^(\d+)-(\d+):([\d.]+)$/.exec(t)!;
    return { a: Number(a) - 1, b: Number(b) - 1, d: Number(d) };
  });
  const xyz = placed(el.length, all);
  return { atoms: el.map((e, i) => ({ el: e, ...xyz[i] })), bonds: all.map(({ a, b }) => ({ a1: a, a2: b, order: 1 })) };
}
