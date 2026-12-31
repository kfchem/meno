/**
 * What MMFF94 does where its tables list nothing (T. A. Halgren, J. Comput. Chem. 1996, 17, 616): a bond's length and force constant, an
 * angle's size and force constant, a torsion's three numbers. By an atom's element, or by the properties of its numeric type.
 */
import { BOND_RULE } from "./tables/text/bondRule";
import { numbers, once, properties } from "./tables";

/**
 * By atomic number, the covalent radius (A) of a single bond and the electronegativity, for the elements the field has atom types with
 * bonds for. Radii: R. Blom, A. Haaland, J. Mol. Struct. 1985, 128, 21-27, but hydrogen's and carbon's, which the field has as its own (0.33
 * and 0.77, not 0.34 and 0.79; p. 625). Electronegativities: A. L. Allred, E. G. Rochow, J. Inorg. Nucl. Chem. 1958, 5, 264-268, which has no
 * row for hydrogen: 2.20 is the one listed for it on that scale, and the one all fifteen lengths of hydrides worked out in the paper of
 * the radii come out by.
 */
const ATOM: ReadonlyMap<number, { radius: number; pull: number }> = new Map(
  ([[1, 0.33, 2.2], [6, 0.77, 2.5], [7, 0.73, 3.07], [8, 0.72, 3.5], [9, 0.74, 4.1], [14, 1.15, 1.74], [15, 1.09, 2.06], [16, 1.03, 2.44], [17, 1.01, 2.83], [35, 1.15, 2.74], [53, 1.33, 2.21]] as const).map(([z, radius, pull]) => [z, { radius, pull }]),
);
/** What a difference of electronegativity takes off a length, to the power 1.4: this much for a bond to hydrogen, and for any other. */
const PULL = { hydrogen: 0.05, other: 0.085, power: 1.4 } as const;

/** How much shorter a radius is in a bond of index 2 to 5: a double and a triple bond, one between two half ones (4), between a half one and a whole one (5). */
const SHORTER = [0, 0, 0.1, 0.17, 0.075, 0.04];

const lengths = once(() => new Map(numbers(BOND_RULE).map(([p, q, length, constant]) => [`${p} ${q}`, { length, constant }])));

/** How much shorter than in a plain single bond each of two atoms' radii is, by their numeric types and the bond between them. */
export function shortened(p: number, q: number, order: number, aromatic: boolean): [number, number] {
  const [a, b] = [properties().get(p)!, properties().get(q)!];
  const [least, most] = [Math.min(a.multiple, b.multiple), Math.max(a.multiple, b.multiple)];
  const index = aromatic ? (a.piPair || b.piPair ? 5 : 4) : least === 1 && most === 1 ? 4 : least === 1 && most === 2 ? 5 : order;
  const by = (multiple: number) => (index > 1 ? SHORTER[index] : multiple === 3 ? 0.08 : multiple ? 0.03 : 0);
  return [by(a.multiple), by(b.multiple)];
}

/** The length (A) of a bond between two numeric types, `aromatic` where it is in an aromatic ring (equation 18); undefined where an element's radius is not known. */
export function lengthByRule(p: number, q: number, order: number, aromatic: boolean): number | undefined {
  const elements = [properties().get(p)!.element, properties().get(q)!.element];
  const [a, b] = elements.map((z) => ATOM.get(z));
  if (!a || !b) return undefined;
  const [first, second] = shortened(p, q, order, aromatic);
  const pulled = (elements.includes(1) ? PULL.hydrogen : PULL.other) * Math.abs(a.pull - b.pull) ** PULL.power;
  return a.radius - first + b.radius - second - pulled - 0.008;
}

/** The force constant (md/A) of a bond of `length`, by the sixth power of a known bond's between the same elements (equation 19). */
export function stretchByRule(p: number, q: number, length: number): number | undefined {
  const [a, b] = [properties().get(p)!.element, properties().get(q)!.element];
  const known = lengths().get(`${Math.min(a, b)} ${Math.max(a, b)}`);
  return known && known.constant * (known.length / length) ** 6;
}

/** The size (degrees) of an angle at a numeric type, in a ring of `ring` atoms (0 for none of three or four). */
export function angleByRule(centre: number, ring: number): number {
  const { neighbours, valence, multiple, element, linear } = properties().get(centre)!;
  if (ring === 3) return 60;
  if (ring === 4) return 90;
  if (neighbours === 4) return 109.45;
  if (neighbours === 2) return element === 8 ? 105 : element > 10 ? 95 : linear ? 180 : 120;
  if (neighbours === 3 && valence === 3 && !multiple) return element === 7 ? 107 : 92;
  return 120;
}

/** Z and C of equation 20, by atomic number. */
const Z: ReadonlyMap<number, number> = new Map([[1, 1.395], [6, 2.494], [7, 2.711], [8, 3.045], [9, 2.847], [14, 2.35], [15, 2.35], [16, 2.98], [17, 2.909], [35, 3.017], [53, 3.086]]);
const C: ReadonlyMap<number, number> = new Map([[6, 1.016], [7, 1.113], [8, 1.337], [14, 0.811], [15, 1.068], [16, 1.249], [17, 1.078]]);

/** The force constant (md A/rad2) of an angle of `size` (degrees) between bonds of two lengths, in a ring of `ring` atoms (equation 20). */
export function bendByRule(i: number, j: number, k: number, size: number, first: number, second: number, ring: number): number | undefined {
  const [z, c, y] = [Z.get(properties().get(i)!.element), C.get(properties().get(j)!.element), Z.get(properties().get(k)!.element)];
  if (z === undefined || c === undefined || y === undefined) return undefined;
  const scale = 1.75 * (ring === 3 ? 0.05 : ring === 4 ? 0.85 : 1);
  const unlike = ((first - second) / (first + second)) ** 2;
  return (scale * z * c * y * Math.exp(-2 * unlike)) / ((first + second) * (size * (Math.PI / 180)) ** 2);
}

/** U and V of equations 21 and 22, by atomic number (table X; it prints sulfur's V as 0.49, but every row the field's torsion table has from this rule is made with 0.48). */
const TWOFOLD: ReadonlyMap<number, number> = new Map([[6, 2], [7, 2], [8, 2], [14, 1.25], [15, 1.25], [16, 1.25]]);
const THREEFOLD: ReadonlyMap<number, number> = new Map([[6, 2.12], [7, 1.5], [8, 0.2], [14, 1.22], [15, 2.4], [16, 0.48]]);

/** V1 to V3 of a torsion about a bond between two numeric types (pp. 631 and 632, steps a to h); undefined for an element without numbers. */
export function torsionByRule(j: number, k: number, order: number, aromatic: boolean): readonly [number, number, number] | undefined {
  const NONE = [0, 0, 0] as const;
  const [p, q] = [properties().get(j)!, properties().get(k)!];
  if (p.linear || q.linear) return NONE;
  const twofold = (scale: number, part: number) => {
    const [u, w] = [TWOFOLD.get(p.element), TWOFOLD.get(q.element)];
    return u === undefined || w === undefined ? undefined : ([0, scale * part * Math.sqrt(u * w), 0] as const);
  };
  const threefold = () => {
    const [v, w] = [THREEFOLD.get(p.element), THREEFOLD.get(q.element)];
    return v === undefined || w === undefined ? undefined : ([0, 0, Math.sqrt(v * w) / ((p.neighbours - 1) * (q.neighbours - 1))] as const);
  };
  if (aromatic && p.aromatic && q.aromatic) return twofold((p.valence === 3 && q.valence === 4) || (p.valence === 4 && q.valence === 3) ? 3 : 6, p.piPair || q.piPair ? 0.3 : 0.5);
  if (order === 2) return twofold(6, p.multiple === 2 && q.multiple === 2 ? 1 : 0.4);
  if (p.neighbours === 4 || q.neighbours === 4) {
    const other = p.neighbours === 4 ? q : p;
    if (other.neighbours === 3 && (other.valence !== 3 || other.multiple)) return NONE;
    if (other.neighbours === 2 && (other.valence === 3 || other.multiple)) return NONE;
    return threefold();
  }
  if ((p.multiple && q.multiple) || (p.multiple && q.piPair) || (p.piPair && q.multiple)) {
    if (p.piPair && q.piPair) return NONE;
    for (const [pair, open] of [[p, q], [q, p]])
      if (pair.piPair && open.multiple) return twofold(6, pair.multiple === 1 ? 0.5 : pair.element < 10 && open.element < 10 ? 0.3 : 0.15);
    if ((p.multiple === 1 || q.multiple === 1) && (p.element !== 6 || q.element !== 6)) return twofold(6, 0.4);
    return twofold(6, 0.15);
  }
  const LONE: Record<number, number> = { 8: 2, 16: 8 };
  if (LONE[p.element] && LONE[q.element]) return [0, -Math.sqrt(LONE[p.element] * LONE[q.element]), 0];
  return threefold();
}
