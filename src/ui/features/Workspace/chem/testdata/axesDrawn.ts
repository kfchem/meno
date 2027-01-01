/**
 * Structures drawn flat with a wedge, as MOL blocks (V2000, y up, a bond's
 * length 1): for the axes a drawing states (chem/menoIsomers `axesSent`) and
 * what goes beside a structure to the plugin that makes it in 3D.
 */

type Atom = [string, number, number];
/** A bond: its two atoms by index, its order, and its wedge (1 a wedge, 6 hashes), narrow at its first atom. */
type Bond = [number, number, number, number?];

function molblock(name: string, atoms: readonly Atom[], bonds: readonly Bond[]): string {
  const n = (v: number, w: number) => String(v).padStart(w);
  const x = (v: number) => v.toFixed(4).padStart(10);
  return [
    name,
    "  hand-drawn",
    "",
    `${n(atoms.length, 3)}${n(bonds.length, 3)}  0  0  0  0  0  0  0  0999 V2000`,
    ...atoms.map(([el, ax, ay]) => `${x(ax)}${x(ay)}${x(0)} ${el.padEnd(3)} 0  0  0  0  0  0  0  0  0  0  0  0`),
    ...bonds.map(([a, b, order, wedge]) => `${n(a + 1, 3)}${n(b + 1, 3)}${n(order, 3)}${n(wedge ?? 0, 3)}`),
    "M  END",
  ].join("\n");
}

/**
 * 6,6'-Dichloro-2,2'-dimethylbiphenyl drawn flat, its biaryl bond C1-C1'
 * (atoms 0 and 6) across the page, each ring's C2 (atoms 1 and 7, each
 * with its methyl) above it and C6 (atoms 5 and 11, each with its Cl)
 * below: wedged (`wedge` 1) or hashed (6) from C1 to C2, narrow at C1. A
 * wedge stands C2 out of the page, the other ring in it, so that looking
 * along C1 to C1' its C2 lies turned off the far C2' anticlockwise: the
 * torsion C2-C1-C1'-C2' is negative (hand-derived: with C2 at
 * (-0.5, 0.75, 0.43), the torsion from (1.5, 0.87, 0) is -30 degrees). Its
 * axis as Meno reads it: atoms 0 and 6, refs 1 and 7 (the lower-numbered
 * at each end), sense -1; hashed, +1.
 */
export function biarylWedged(wedge: 1 | 6): string {
  const atoms: Atom[] = [
    ["C", 0, 0],
    ["C", -0.5, 0.866],
    ["C", -1.5, 0.866],
    ["C", -2, 0],
    ["C", -1.5, -0.866],
    ["C", -0.5, -0.866],
    ["C", 1, 0],
    ["C", 1.5, 0.866],
    ["C", 2.5, 0.866],
    ["C", 3, 0],
    ["C", 2.5, -0.866],
    ["C", 1.5, -0.866],
    ["C", 0, 1.732],
    ["Cl", 0, -1.732],
    ["C", 1, 1.732],
    ["Cl", 1, -1.732],
  ];
  const bonds: Bond[] = [
    [0, 1, 1, wedge],
    [1, 2, 2],
    [2, 3, 1],
    [3, 4, 2],
    [4, 5, 1],
    [5, 0, 2],
    [6, 7, 1],
    [7, 8, 2],
    [8, 9, 1],
    [9, 10, 2],
    [10, 11, 1],
    [11, 6, 2],
    [0, 6, 1],
    [1, 12, 1],
    [5, 13, 1],
    [7, 14, 1],
    [11, 15, 1],
  ];
  return molblock("biaryl", atoms, bonds);
}

/**
 * Benzyl 9-azahomocubane-9-carboxylate (N-Cbz-9-azahomocubane) drawn by hand
 * as a chemist draws it: the cube as two offset squares, the N above its
 * front top-left corner, bridging it and the back top-left one (their edge
 * left out), wedged from the N to the front corner, narrow at the N (`wedge`
 * true), and the Cbz on the N to its upper left. Atoms: the cube's corners
 * 0-7, the N 8, the carbamate's C 9, its C=O O 10. The wedge at the N is
 * about the cage; the N-C(=O) bond's axis is not drawn.
 */
export function azahomocubaneCbz(wedge: boolean): string {
  const corners: Atom[] = [
    ["C", 0, 0],
    ["C", 1, 0],
    ["C", 0, -1.04],
    ["C", 1, -1.04],
    ["C", 0.48, 0.46],
    ["C", 1.5, 0.46],
    ["C", 0.49, -0.58],
    ["C", 1.5, -0.58],
  ];
  // (the cube's edges but the front top-left to back top-left one, 0-4, which the N is put into)
  const edges: Bond[] = [
    [0, 1, 1],
    [1, 3, 1],
    [3, 2, 1],
    [2, 0, 1],
    [4, 5, 1],
    [5, 7, 1],
    [7, 6, 1],
    [6, 4, 1],
    [1, 5, 1],
    [2, 6, 1],
    [3, 7, 1],
  ];
  const [nx, ny] = [-0.5, 0.83];
  const at = (dx: number, dy: number): [number, number] => [nx + dx, ny + dy];
  const ring: [number, number][] = [
    [0, 0],
    [-0.87, 0.5],
    [-1.73, 0],
    [-1.73, -1],
    [-0.87, -1.5],
    [0, -1],
  ];
  const atoms: Atom[] = [
    ...corners,
    ["N", nx, ny],
    ["C", ...at(-0.87, 0.5)],
    ["O", ...at(-0.87, 1.5)],
    ["O", ...at(-1.73, 0)],
    ["C", ...at(-2.6, 0.5)],
    ...ring.map(([dx, dy]): Atom => ["C", ...at(-3.46 + dx, dy)]),
  ];
  const bonds: Bond[] = [
    ...edges,
    [8, 0, 1, wedge ? 1 : 0],
    [8, 4, 1],
    [8, 9, 1],
    [9, 10, 2],
    [9, 11, 1],
    [11, 12, 1],
    [12, 13, 1],
    ...ring.map((_, k): Bond => [13 + k, 13 + ((k + 1) % 6), k % 2 === 0 ? 2 : 1]),
  ];
  return molblock("azahomocubane", atoms, bonds);
}
