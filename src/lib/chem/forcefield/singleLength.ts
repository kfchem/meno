/**
 * How long a single bond is by its two elements alone, where a field has no number for it: the sum of their covalent radii less what the
 * difference of their electronegativities draws them together by (R. Blom, A. Haaland, J. Mol. Struct. 1985, 128, 21-27). The one place for
 * the rule and its radii, whichever field asks (./mmff/rules, ./uff/parameters).
 */

/** An element's covalent radius (A) and electronegativity. */
export type Sized = { radius: number; pull: number };

/**
 * By element. Radii: that paper's. Electronegativities: A. L. Allred, E. G. Rochow, J. Inorg. Nucl. Chem. 1958, 5, 264-268, which has no row
 * for hydrogen: 2.20 is the one listed for it on that scale, and the one all fifteen lengths of hydrides worked out in the paper of the radii
 * come out by. Thallium, lead and bismuth have a radius there and no electronegativity in print here, so they are not listed.
 */
export const SIZED: ReadonlyMap<string, Sized> = new Map(
  (
    [
      ["H", 0.34, 2.2],
      ["B", 0.81, 2.01], ["C", 0.79, 2.5], ["N", 0.73, 3.07], ["O", 0.72, 3.5], ["F", 0.74, 4.1],
      ["Al", 1.22, 1.47], ["Si", 1.15, 1.74], ["P", 1.09, 2.06], ["S", 1.03, 2.44], ["Cl", 1.01, 2.83],
      ["Ga", 1.19, 1.82], ["Ge", 1.2, 2.02], ["As", 1.2, 2.2], ["Se", 1.16, 2.48], ["Br", 1.15, 2.74],
      ["In", 1.46, 1.49], ["Sn", 1.4, 1.72], ["Sb", 1.41, 1.82], ["Te", 1.35, 2.01], ["I", 1.33, 2.21],
    ] as const
  ).map(([el, radius, pull]) => [el, { radius, pull }]),
);

/** What a difference of electronegativity takes off a length, to the power 1.4: this much for a bond to hydrogen, and for any other. */
const PULL = { hydrogen: 0.05, other: 0.085, power: 1.4 } as const;

/** The length (A) of a single bond between two such atoms, one of them hydrogen or neither. */
export const singleLength = (a: Sized, b: Sized, toHydrogen: boolean): number => a.radius + b.radius - (toHydrogen ? PULL.hydrogen : PULL.other) * Math.abs(a.pull - b.pull) ** PULL.power;
