/**
 * A wavefunction as Gaussian primitives - Meno's general form of one
 * (docs/PLUGINS.md, *Gives a wavefunction whole*) - which a reader gives
 * where its program writes its orbitals otherwise (a promise's value,
 * `{expansion}`), converting its program's own basis and coefficients and
 * working out no values itself:
 * - the nuclei, in bohr;
 * - the primitives: each one's centre (a nucleus, from 0), its powers of x,
 *   y and z (their sum at most 5) and its exponent, unnormalised -
 *   x^l y^m z^n e^(-a r^2) from its centre;
 * - the basis functions: each one's primitives, by their places, and its
 *   coefficient of each;
 * - the orbitals: each one's coefficients of the basis functions, in the
 *   order its reader gives the orbitals.
 * The orbitals are over the functions, not over the primitives at once, so
 * that what is sent is no larger than the program's own file holds: an
 * orbital has as many coefficients as there are functions, where the
 * primitives are several times as many.
 *
 * Before any of its orbitals is drawn, Meno checks that the orbitals a list
 * offers - of one spin: an unrestricted calculation's alpha and beta
 * orbitals are not orthogonal to each other, and Meno lists each spin's
 * apart - are as orbitals are: orthonormal (`blockStraying`), their overlaps
 * worked out from the primitives themselves; where they are not, none is
 * drawn. A conversion of a program's basis gone wrong - an order, a
 * normalisation, a sign - is so caught in a molecule, where the atoms'
 * functions overlap, but not always: a sign turned on every function of
 * one l and m of a lone atom leaves C S Cᵀ as it was. What shows a
 * reader's conversion right is its comparison with its program's own
 * expansion of the same orbitals, where it writes one.
 */

export type BasisFunction = { primitives: number[]; coefficients: number[] };
export type Expansion = {
  nuclei: number[];
  centres: number[];
  powers: [number, number, number][];
  exponents: number[];
  functions: BasisFunction[];
  orbitals: number[][];
};

/** How many primitives, functions and orbitals a wavefunction may have. */
const PRIMITIVES_MOST = 100_000;
const FUNCTIONS_MOST = 20_000;
const ORBITALS_MOST = 40_000;
/** The highest a primitive's powers may sum to: h (5), as far as Meno works them out. */
const POWER_MOST = 5;

const nums = (x: unknown): number[] | undefined => (Array.isArray(x) && x.every((n) => typeof n === "number" && Number.isFinite(n)) ? (x as number[]) : undefined);
const places = (x: number[], n: number) => x.every((i) => Number.isInteger(i) && i >= 0 && i < n);

/** A wavefunction's primitives, functions and orbitals as given - a promise's value `{expansion}` - where they read as the form says; otherwise none. */
export function expansionOf(v: unknown): Expansion | undefined {
  const e = (v as { expansion?: Record<string, unknown> } | null)?.expansion;
  if (!e || typeof e !== "object") return undefined;
  const nuclei = nums(e.nuclei);
  const centres = nums(e.centres);
  const exponents = nums(e.exponents);
  const powers = Array.isArray(e.powers) ? e.powers.map(nums) : undefined;
  if (!nuclei || !centres || !exponents || !powers || !nuclei.length || nuclei.length % 3) return undefined;
  const n = centres.length;
  if (!n || n > PRIMITIVES_MOST || exponents.length !== n || powers.length !== n || !places(centres, nuclei.length / 3) || exponents.some((a) => !(a > 0))) return undefined;
  if (powers.some((p) => !p || p.length !== 3 || !places(p, POWER_MOST + 1) || p[0] + p[1] + p[2] > POWER_MOST)) return undefined;
  if (!Array.isArray(e.functions) || !e.functions.length || e.functions.length > FUNCTIONS_MOST) return undefined;
  const functions: BasisFunction[] = [];
  for (const f of e.functions as { primitives?: unknown; coefficients?: unknown }[]) {
    const p = nums(f?.primitives);
    const c = nums(f?.coefficients);
    if (!p || !c || !p.length || p.length !== c.length || !places(p, n)) return undefined;
    functions.push({ primitives: p, coefficients: c });
  }
  const orbitals = Array.isArray(e.orbitals) && e.orbitals.length && e.orbitals.length <= ORBITALS_MOST ? e.orbitals.map(nums) : undefined;
  if (!orbitals || orbitals.some((o) => !o || o.length !== functions.length)) return undefined;
  return { nuclei, centres, powers: powers as [number, number, number][], exponents, functions, orbitals: orbitals as number[][] };
}
