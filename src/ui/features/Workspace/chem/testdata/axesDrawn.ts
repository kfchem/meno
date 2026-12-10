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
