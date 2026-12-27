/**
 * Whether a metal's bonds, read from coordinates alone, are those of a neutral compound of it (docs/WORKSPACE.md, *A drawing of a molecule in
 * 3D*). Every group bonded to it by a bond of its own - a chloride, a thiolate, a methyl, a cyclopentadienyl's ring - takes an electron of
 * the metal's, a group lending it a pair none: as many as there are of the first is its oxidation state, if the whole has no charge. Four
 * thiolates on a zinc make a zinc(IV), which is not one: the file's complex has a charge, which it does not say.
 *
 * An organometallic compound's metal of groups 6 to 9 says more: with its donors' electrons it has eighteen, a flat square's of group 9
 * sixteen. Neutral, tetracarbonyldichloridomolybdenum would have sixteen and hexacarbonyliron twenty: they are a dianion and a dication. Pure.
 */

/** The oxidation states usual in a metal's compounds. A state only double bonds to oxygen hold (chromium's and manganese's highest) is not among them: six chlorides on a chromium are an ion's. */
const USUAL_STATES: Record<string, readonly number[]> = {
  Li: [1], Na: [1], K: [1], Rb: [1], Cs: [1], Fr: [1],
  Be: [2], Mg: [2], Ca: [2], Sr: [2], Ba: [2], Ra: [2],
  Al: [3], Ga: [3, 1], In: [3, 1], Tl: [3, 1], Sn: [4, 2], Pb: [4, 2], Bi: [3, 5], Po: [2, 4],
  Sc: [3], Y: [3], Lu: [3], La: [3], Ce: [3, 4], Pr: [3], Nd: [3], Pm: [3], Sm: [3, 2], Eu: [3, 2], Gd: [3], Tb: [3, 4], Dy: [3], Ho: [3], Er: [3], Tm: [3], Yb: [3, 2],
  Th: [4], Pa: [5, 4], U: [3, 4, 5, 6], Np: [3, 4, 5, 6], Pu: [3, 4, 5, 6], Am: [3], Cm: [3],
  Ti: [4, 3, 2], Zr: [4, 2], Hf: [4], V: [0, 2, 3, 4, 5], Nb: [3, 4, 5], Ta: [3, 4, 5],
  Cr: [0, 2, 3], Mo: [0, 2, 3, 4, 5, 6], W: [0, 2, 4, 5, 6], Mn: [0, 1, 2, 3], Tc: [1, 3, 4, 5, 7], Re: [1, 3, 4, 5, 7],
  Fe: [0, 2, 3], Ru: [0, 2, 3, 4], Os: [0, 2, 3, 4], Co: [0, 1, 2, 3], Rh: [1, 2, 3], Ir: [1, 3, 5],
  Ni: [0, 2], Pd: [0, 2, 4], Pt: [0, 2, 4], Cu: [1, 2], Ag: [1], Au: [1, 3], Zn: [2], Cd: [2], Hg: [1, 2],
};
/** The oxidation states usual in a metal's compounds; none for an element that is no metal. */
export const usualStates = (el: string): readonly number[] => USUAL_STATES[el] ?? [];

/**
 * The most groups of one bond each that a metal has on it in a compound without a charge, its highest halide's: three chlorides on an iron,
 * six fluorides on a platinum. More of them are a complex ion's, whose charge is not written.
 */
const MOST_BOUND: Record<string, number> = {
  Li: 1, Na: 1, K: 1, Rb: 1, Cs: 1, Fr: 1, Be: 2, Mg: 2, Ca: 2, Sr: 2, Ba: 2, Ra: 2, Al: 3, Ga: 3, In: 3, Tl: 3, Zn: 2, Cd: 2, Hg: 2,
  Sc: 3, Y: 3, La: 3, Ce: 4, Pr: 4, Nd: 3, Pm: 3, Sm: 3, Eu: 3, Gd: 3, Tb: 4, Dy: 3, Ho: 3, Er: 3, Tm: 3, Yb: 3, Lu: 3, Th: 4, Pa: 5, U: 6, Np: 6, Pu: 6,
  Ti: 4, Zr: 4, Hf: 4, V: 5, Nb: 5, Ta: 5, Cr: 5, Mo: 6, W: 6, Mn: 4, Tc: 6, Re: 7, Fe: 3, Ru: 6, Os: 6, Co: 3, Rh: 6, Ir: 6, Ni: 2, Pd: 4, Pt: 6, Cu: 2, Ag: 3, Au: 5,
};
/**
 * Numbers of chlorides, bromides, iodides, cyanides or thiocyanates, with nothing else on the metal, that only an ion of it has, where as many
 * fluorides make a compound or as many would be an unusual state: PdF4, PtF6 and AuF5 are compounds, and [PdCl4]2-, [PtCl6]2-, [AuCl4]- and
 * [Au(CN)2]- are ions.
 */
const ONLY_AN_ION: Record<string, readonly number[]> = { Pd: [3, 4], Pt: [5, 6], Ag: [2, 3], Au: [2, 4, 5], Rh: [4, 5, 6], Ir: [5, 6], Ru: [5, 6], Os: [6], Mn: [4], Cr: [5] };
/**
 * Whether `n` groups of one bond each on a metal `el` are a complex ion's, its charge left out of the formula: more than any compound of it
 * has (ZnCl4, AlF6); a number of halides or cyanides that is an ion's alone (`only` "halides": PdCl4) - or, with nothing else in the square
 * brackets of an ion (`alone`), a number that no usual compound of it has, four on palladium or platinum, whose ion of two charges is
 * written so ([PdCl4]), and on copper two of those halides or cyanides, or of groups bound by a carbon (`only` "carbons"), a cuprate(I)'s:
 * [CuCl2], [Cu(CN)2], [CuMe2]; CuCl2 with no brackets is copper(II) chloride.
 */
export const chargeLeftOut = (el: string, n: number, alone: boolean, only: "halides" | "carbons" | null = null): boolean =>
  n > (MOST_BOUND[el] ?? Infinity) ||
  (only === "halides" && !!ONLY_AN_ION[el]?.includes(n)) ||
  (alone && (!usualStates(el).includes(n) || (n === 4 && (el === "Pd" || el === "Pt")) || (n === 2 && el === "Cu" && only !== null)));

/** The metals whose compounds in this state are flat squares of four donors, so that one with fewer round it has room for its halides: rhodium(I), iridium(I), palladium(II), platinum(II). */
const SQUARE_STATE: Record<string, number> = { Rh: 1, Ir: 1, Pd: 2, Pt: 2 };
/**
 * How many of `n` halides written behind a metal `el` of `donors` neutral donors are on it, by the room it has for them: all of them in
 * [Rh(cod)]Cl and [Rh(PPh3)3]Cl, one of the two in [Pt(NH3)3]Cl2, whose platinum has no three donors alone, and none in [Rh(cod)2]Cl.
 */
export const roomForHalides = (el: string, donors: number, n: number): number => (SQUARE_STATE[el] === n && donors > 0 ? Math.max(0, Math.min(n, 4 - donors)) : 0);

/** States a metal has with few donors round it, or with many: at most, or at least, so many. A flat square's metal of four chlorides is no platinum(IV), nor an octahedron's of two a platinum(II). */
const HELD: Record<string, { state: number; least?: number; most?: number }[]> = {
  Pt: [{ state: 2, most: 5 }, { state: 4, least: 6 }], Pd: [{ state: 2, most: 5 }, { state: 4, least: 6 }],
  Au: [{ state: 1, most: 3 }, { state: 3, least: 4 }], Cu: [{ state: 1, most: 4 }],
  Co: [{ state: 1, most: 5 }], Rh: [{ state: 1, most: 5 }], Ir: [{ state: 1, most: 5 }],
};
/** Metals as usual in a complex's cation of state three, by the same groups, as in a compound of state two. */
const TWO_OR_THREE = new Set(["V", "Cr", "Mn", "Fe", "Co"]);

/** States a metal has in a neutral compound with carbon on it, and hardly without: a manganese(I) of waters and one chloride, a bismuth(V) of five chlorides, are ions'. */
const WITH_CARBON: Record<string, number> = { Mn: 1, Bi: 5 };

/**
 * Whether a metal of `state` by its bonds, `donors` atoms and rings round it, is one of a compound without a charge; `carbon`, held by a
 * carbonyl, a ring or chain through all its atoms, or a carbon - an organometallic compound, whose count of electrons keeps it neutral;
 * `square`, its four donors in a flat square, as a copper(II)'s are and no copper(I)'s.
 */
export function neutralState(el: string, state: number, donors: number, carbon: boolean, square = false): boolean {
  const usual = USUAL_STATES[el];
  if (!usual) return true;
  if (!usual.includes(state) || (square && el === "Cu" && state === 1)) return false;
  if ((HELD[el] ?? []).some((h) => h.state === state && (donors < (h.least ?? 0) || donors > (h.most ?? Infinity)))) return false;
  return carbon || !((state === 2 && TWO_OR_THREE.has(el)) || state === WITH_CARBON[el]);
}

/** The electrons a metal of groups 6 to 9 brings to its compounds. */
const BRINGS: Record<string, number> = { Cr: 6, Mo: 6, W: 6, Mn: 7, Tc: 7, Re: 7, Fe: 8, Ru: 8, Os: 8, Co: 9, Rh: 9, Ir: 9 };

/**
 * Whether a carbon-bound metal's electrons, `given` by its `donors` atoms and rings beside its own, are as many as a neutral compound of it
 * has: eighteen; sixteen with four donors in group 9 (Vaska's complex), and with five in group 8, one carbonyl among them at most
 * (a ruthenium alkylidene of two chlorides; three carbonyls and two cyanides on an iron are a dianion's). A metal of no such count - of
 * another group, or in a high state (`state`) that no carbonyl or cyanide holds (`takesBack`), hexamethyltungsten's - says nothing.
 */
export function neutralCount(el: string, state: number, given: number, donors: number, takesBack: boolean, carbonyls = 0): boolean {
  const own = BRINGS[el];
  if (own == null || (state > 3 && !takesBack)) return true;
  const all = own + given;
  return all === 18 || (all === 16 && ((own === 9 && donors === 4) || (own === 8 && donors === 5 && carbonyls < 2)));
}

/**
 * Whether a metal with a nitrosyl on it, in a line with it, and no carbon has more electrons than a compound's eighteen, `given` as above: it
 * is a cation's. Fewer say nothing: iron's nitrosyl of two dithiocarbamates has seventeen, a manganese porphyrin's sixteen.
 */
export const nitrosylCation = (el: string, given: number): boolean => BRINGS[el] != null && BRINGS[el] + given > 18;
