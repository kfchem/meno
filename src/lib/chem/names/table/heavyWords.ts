/**
 * Words of isotopes that stand in names in general use. The isotopes of hydrogen have names of their own, and their anions are deuteride and tritide as that of
 * hydrogen is hydride (P-81.3): "deuterium chloride" is hydrogen chloride and "lithium aluminium deuteride" is lithium aluminium hydride with the isotope.
 */
export const HEAVY_HYDROGEN: Readonly<Record<string, number>> = { deuterium: 2, tritium: 3, deuteride: 2, tritide: 3, deuterido: 2, tritido: 3 };
/** Hydrogen or an isotope of it and what it is bound to: the compound has that isotope for all its hydrogen. */
export const HEAVY_ACID = /^(deuterium|tritium) (peroxide|fluoride|chloride|bromide|iodide|sulfide|selenide|cyanide|azide)$/;
/** One atom of each of two isotopes: "hydrogen deuteride", "deuterium hydride". */
export const TWO_HYDROGENS = /^(hydrogen|deuterium|tritium) (hydride|deuteride|tritide)$/;
/** Where "hydride" and "hydrido" stand in the name without isotopes. */
export const HEAVY_HYDRIDE = /(deuter|trit)(?:ide$|ido(?=[a-z]))/;
/** The ion of heavy water, and the word of the rule (P-82.2.1). */
export const HEAVY_HYDROXIDE = [/(?<=^|[a-z)] )(?:deuteri?oxide|deuteri?ohydroxide)$/, "(2H)hydroxide"] as const;
/** Water with names of its own, by how many of its hydrogens are the isotope. */
export const HEAVY_WATERS: Readonly<Record<string, { mass: number; n: number }>> = { "heavy water": { mass: 2, n: 2 }, "semiheavy water": { mass: 2, n: 1 } };
/** The first word of a compound of two elements, whose isotopes are before it, those of the other element before the second word (P-82.2.4): "hydrogen (36Cl)chloride". */
export const FIRST_ELEMENT: Readonly<Record<string, string>> = { hydrogen: "H", carbon: "C", nitrogen: "N", dinitrogen: "N", sulfur: "S", phosphorus: "P" };
