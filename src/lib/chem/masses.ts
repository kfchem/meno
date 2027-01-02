/**
 * A compound's numbers as a paper gives them, from what it is made of: its
 * formula, molecular weight, exact mass, elemental analysis and the m/z of
 * its ions (docs/WORKSPACE.md, *Formula and masses*). Counted in whole
 * numbers of 1e-15 u, so that no sum is rounded before it is written, and
 * written once, half away from zero.
 */
import { isotopeMass } from "./isotopes";
import { isMetal } from "../layout/perceive";

/** So many atoms of an element, of one nuclide where `isotope` names it (D and T are H of 2 and 3). */
export type Counted = { el: string; isotope?: number; n: number };
export type Composition = { atoms: readonly Counted[]; charge: number };

/** A number written, and its value in 1e-15 u; or why there is none. */
export type Quantity = { text: string; value: bigint } | { why: string };
/** An ion's m/z: `of`, the formula of the part M is, where the compound has several. */
export type IonRow = { ion: string; mz: string; of?: string };
export type Masses = {
  formula: string;
  /** The formula's entries in its order, for who sets its digits low. */
  entries: readonly Counted[];
  charge: number;
  weight: Quantity;
  exactMass: Quantity;
  analysis: { text: string; shares: readonly { symbol: string; percent: string }[] } | { why: string };
  ions: readonly IonRow[];
};

/**
 * Standard atomic weights, one value an element, as printed: IUPAC Commission on Isotopic Abundances and Atomic Weights, *Standard Atomic
 * Weights 2021* with the changes of 2024, https://www.ciaaw.org/atomic-weights.htm; the 14 elements given there as intervals (H, Li, B,
 * C, N, O, Mg, Si, S, Cl, Ar, Br, Tl, Pb) by the one value of its *Abridged Standard Atomic Weights*,
 * https://www.ciaaw.org/abridged-atomic-weights.htm. An element not here has none. (./isotopes `standardWeight` has the middle of an
 * interval, C 12.0106: what a centre of mass is taken with, and no paper's.)
 */
const WEIGHTS = [
  "H 1.0080 He 4.002602 Li 6.94 Be 9.0121831 B 10.81 C 12.011 N 14.007 O 15.999 F 18.998403162 Ne 20.1797 Na 22.98976928 Mg 24.305",
  "Al 26.9815384 Si 28.085 P 30.973761998 S 32.06 Cl 35.45 Ar 39.95 K 39.0983 Ca 40.078 Sc 44.955907 Ti 47.867 V 50.9415 Cr 51.9961",
  "Mn 54.938043 Fe 55.845 Co 58.933194 Ni 58.6934 Cu 63.546 Zn 65.38 Ga 69.723 Ge 72.630 As 74.921595 Se 78.971 Br 79.904 Kr 83.798",
  "Rb 85.4678 Sr 87.62 Y 88.905838 Zr 91.222 Nb 92.90637 Mo 95.95 Ru 101.07 Rh 102.90549 Pd 106.42 Ag 107.8682 Cd 112.414 In 114.818",
  "Sn 118.710 Sb 121.760 Te 127.60 I 126.90447 Xe 131.293 Cs 132.90545196 Ba 137.327 La 138.90547 Ce 140.116 Pr 140.90766 Nd 144.242 Sm 150.36",
  "Eu 151.964 Gd 157.249 Tb 158.925354 Dy 162.500 Ho 164.930329 Er 167.259 Tm 168.934219 Yb 173.045 Lu 174.96669 Hf 178.486 Ta 180.94788 W 183.84",
  "Re 186.207 Os 190.23 Ir 192.217 Pt 195.084 Au 196.966570 Hg 200.592 Tl 204.38 Pb 207.2 Bi 208.98040 Th 232.0377 Pa 231.03588 U 238.02891",
];

/**
 * The mass number of each element's most abundant isotope: the same commission's *Isotopic Compositions of the Elements 2024*,
 * https://www.ciaaw.org/isotopic-abundances.htm. Not the lightest: 11B, 80Se, 120Sn, 195Pt. An element not here has none.
 */
const MOST_ABUNDANT = [
  "H 1 He 4 Li 7 Be 9 B 11 C 12 N 14 O 16 F 19 Ne 20 Na 23 Mg 24",
  "Al 27 Si 28 P 31 S 32 Cl 35 Ar 40 K 39 Ca 40 Sc 45 Ti 48 V 51 Cr 52",
  "Mn 55 Fe 56 Co 59 Ni 58 Cu 63 Zn 64 Ga 69 Ge 74 As 75 Se 80 Br 79 Kr 84",
  "Rb 85 Sr 88 Y 89 Zr 90 Nb 93 Mo 98 Ru 102 Rh 103 Pd 106 Ag 107 Cd 114 In 115",
  "Sn 120 Sb 121 Te 130 I 127 Xe 132 Cs 133 Ba 138 La 139 Ce 140 Pr 141 Nd 142 Sm 152",
  "Eu 153 Gd 158 Tb 159 Dy 164 Ho 165 Er 166 Tm 169 Yb 174 Lu 175 Hf 180 Ta 181 W 184",
  "Re 187 Os 192 Ir 193 Pt 195 Au 197 Hg 202 Tl 205 Pb 208 Bi 209 Th 232 Pa 231 U 238",
];

const PLACES = 15;
/** A decimal as printed, in 1e-15 u. */
const units = (decimal: string): bigint => {
  const [whole, part = ""] = decimal.split(".");
  return BigInt(whole + part.padEnd(PLACES, "0"));
};
const table = (rows: readonly string[]): ReadonlyMap<string, string> => {
  const words = rows.join(" ").split(" ");
  return new Map(words.flatMap((w, i) => (i % 2 ? [] : [[w, words[i + 1]] as const])));
};
const weights = table(WEIGHTS);
const abundant = table(MOST_ABUNDANT);

/** The elements with a most abundant isotope, and its mass number. */
export const mostAbundant = (): ReadonlyMap<string, number> => new Map([...abundant].map(([el, a]) => [el, Number(a)]));
/** An element's weight as printed above. */
export const weightPrinted = (el: string): string | undefined => weights.get(el);

/** The electron's mass, 5.48579909065(16)e-4 u: CODATA recommended values 2018 (E. Tiesinga, P. J. Mohr, D. B. Newell, B. N. Taylor, Rev. Mod. Phys. 2021, 93, 025010; https://physics.nist.gov/cuu/Constants). */
const ELECTRON = units("0.000548579909065");

/** A nuclide's mass (./isotopes, which gives at most 11 decimals). */
const nuclide = (el: string, a: number): bigint | null => {
  const m = isotopeMass(el, a);
  return m == null ? null : units(m.toFixed(11));
};

/** `value` (in 1e-15 u) over `over`, to `places` decimals, half away from zero: rounded once, from the whole value. */
export function written(value: bigint, places: number, over = BigInt(1)): string {
  const two = BigInt(2);
  const step = over * BigInt(10) ** BigInt(PLACES - places);
  const abs = value < 0 ? -value : value;
  const digits = ((abs * two + step) / (step * two)).toString().padStart(places + 1, "0");
  return `${value < 0 && /[1-9]/.test(digits) ? "-" : ""}${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

/** An entry's symbol: D and T, another nuclide named in brackets before its element, [13C]. */
export const symbolOf = (c: Pick<Counted, "el" | "isotope">): string => (c.isotope == null ? c.el : c.el === "H" && c.isotope === 2 ? "D" : c.el === "H" && c.isotope === 3 ? "T" : `[${c.isotope}${c.el}]`);

const byText = (p: string, q: string) => (p < q ? -1 : p > q ? 1 : 0);

/** The entries in Hill's order - C, H, then the rest by the alphabet; with no C, all by the alphabet -, a nuclide named after its element's others, the lightest first: C5[13C]H12O6, CDCl3. */
function inHillOrder(atoms: readonly Counted[]): Counted[] {
  const each = new Map<string, Counted>();
  for (const a of atoms) {
    const plain = a.el === "D" ? { ...a, el: "H", isotope: 2 } : a.el === "T" ? { ...a, el: "H", isotope: 3 } : a;
    const key = symbolOf(plain);
    if (plain.n) each.set(key, { ...plain, n: plain.n + (each.get(key)?.n ?? 0) });
  }
  const carbon = [...each.values()].some((c) => c.el === "C");
  const rank = (el: string) => (!carbon ? 2 : el === "C" ? 0 : el === "H" ? 1 : 2);
  return [...each.values()].sort((p, q) => rank(p.el) - rank(q.el) || byText(p.el, q.el) || (p.isotope ?? 0) - (q.isotope ?? 0));
}

const chargeWritten = (z: number) => (z ? `${z > 0 ? "+" : "-"}${Math.abs(z) > 1 ? Math.abs(z) : ""}` : "");
const formulaText = (entries: readonly Counted[], charge: number) => entries.map((c) => symbolOf(c) + (c.n > 1 ? c.n : "")).join("") + chargeWritten(charge);

/** The sum of the atoms, each at what `massOf` says; or why one has nothing. */
function summed(atoms: readonly Counted[], massOf: (c: Counted) => bigint | string): bigint | string {
  let sum = BigInt(0);
  for (const c of atoms) {
    const m = massOf(c);
    if (typeof m === "string") return m;
    sum += m * BigInt(c.n);
  }
  return sum;
}
const ofNuclide = (c: Counted): bigint | string => nuclide(c.el, c.isotope!) ?? `The mass of ${c.isotope}${c.el} is not known`;
const weightOfAtom = (c: Counted): bigint | string => {
  if (c.isotope != null) return ofNuclide(c);
  const w = weights.get(c.el);
  return w == null ? `${c.el} has no standard atomic weight` : units(w);
};
const exactOfAtom = (c: Counted): bigint | string => {
  const a = c.isotope ?? Number(abundant.get(c.el) ?? 0);
  return a ? ofNuclide({ ...c, isotope: a }) : `${c.el} has no most abundant isotope`;
};
/** The exact mass of a molecule or an ion: its nuclides', less an electron's for each positive charge, and one more for each negative. */
const exactOf = (c: Composition): bigint | string => {
  const sum = summed(c.atoms, exactOfAtom);
  return typeof sum === "string" ? sum : sum - BigInt(c.charge) * ELECTRON;
};
const quantity = (v: bigint | string, places: number): Quantity => (typeof v === "string" ? { why: v } : { text: written(v, places), value: v });

/** Each element's share of the weight in per cent: C, H, D, T, N, then the rest by the alphabet. Another nuclide named is its element's. */
function analysisOf(atoms: readonly Counted[], weight: bigint | string): Masses["analysis"] {
  if (typeof weight === "string") return { why: weight };
  const share = new Map<string, bigint>();
  for (const c of atoms) {
    const symbol = c.el === "H" && c.isotope !== 1 ? symbolOf(c) : c.el;
    share.set(symbol, (share.get(symbol) ?? BigInt(0)) + (weightOfAtom(c) as bigint) * BigInt(c.n));
  }
  const first = ["C", "H", "D", "T", "N"];
  const rank = (s: string) => (first.includes(s) ? first.indexOf(s) : first.length);
  const shares = [...share].sort(([p], [q]) => rank(p) - rank(q) || byText(p, q)).map(([symbol, m]) => ({ symbol, percent: written(m * BigInt(100) * units("1"), 2, weight) }));
  return { text: shares.map((s) => `${s.symbol}, ${s.percent}`).join("; "), shares };
}

const PROTIUM = units("1.00782503223");
const SODIUM = units("22.9897692820");
/** The metals whose ions stand in salts beside others that are seen by themselves. */
const IN_SALTS: ReadonlySet<string> = new Set(["Li", "Na", "K", "Rb", "Cs", "Mg", "Ca", "Sr", "Ba"]);

/**
 * The ions a mass spectrum shows. A molecule: [M+H]+, [M+Na]+ and, where it has an H to lose, [M-H]-. An ion: itself, its mass over its
 * charge. A salt drawn as ions: each ion of more than one atom. Neutral partners, a hydrochloride's or a solvate's: M is the heaviest with
 * carbon; none has any, no row. A zwitterion is a molecule. A part with no exact mass has no row. Beside the ion of a metal that may hold
 * the others in a complex, no row: what flies is the complex, and the drawing does not say which.
 */
function ionsOf(parts: readonly Composition[]): IonRow[] {
  if (parts.length > 1 && parts.some((p) => p.charge > 0 && p.atoms.length === 1 && isMetal(p.atoms[0].el) && !IN_SALTS.has(p.atoms[0].el))) return [];
  const each = [...new Map(parts.map((p) => [formulaText(p.atoms, p.charge), p]))].map(([formula, p]) => ({ formula, p, mass: exactOf(p) }));
  const row = (ion: string, value: bigint, z: number, formula: string): IonRow => ({ ion, mz: written(value, 4, BigInt(z)), ...(parts.length > 1 ? { of: formula } : {}) });
  const ions = each.filter(({ p }) => p.charge && (parts.length === 1 || p.atoms.reduce((n, a) => n + a.n, 0) > 1));
  if (ions.length)
    return ions.flatMap(({ formula, p, mass }) => {
      const z = Math.abs(p.charge);
      return typeof mass === "string" ? [] : [row(`M${z > 1 ? z : ""}${p.charge > 0 ? "+" : "-"}`, mass, z, formula)];
    });
  const neutral = each.filter(({ p }) => !p.charge && (parts.length === 1 || p.atoms.some((a) => a.el === "C")));
  if (!neutral.length || neutral.some((x) => typeof x.mass === "string")) return [];
  const { p, mass, formula } = neutral.reduce((best, x) => ((x.mass as bigint) > (best.mass as bigint) ? x : best));
  const M = mass as bigint;
  const hydrogen = p.atoms.some((a) => a.el === "H" && (a.isotope ?? 1) === 1);
  return [row("[M+H]+", M + PROTIUM - ELECTRON, 1, formula), row("[M+Na]+", M + SODIUM - ELECTRON, 1, formula), ...(hydrogen ? [row("[M-H]-", M - PROTIUM + ELECTRON, 1, formula)] : [])];
}

/** The numbers of a compound: `parts`, the molecules and ions it is made of (itself, where it is one). */
export function massesOf(whole: Composition, parts: readonly Composition[] = [whole]): Masses {
  const entries = inHillOrder(whole.atoms);
  // (the electrons are not counted in the weight: the weights themselves are not known so well)
  const weight = summed(entries, weightOfAtom);
  return {
    formula: formulaText(entries, whole.charge),
    entries,
    charge: whole.charge,
    weight: quantity(weight, 2),
    exactMass: quantity(exactOf({ atoms: entries, charge: whole.charge }), 4),
    analysis: analysisOf(entries, weight),
    ions: ionsOf(parts.map((p) => ({ atoms: inHillOrder(p.atoms), charge: p.charge }))),
  };
}
