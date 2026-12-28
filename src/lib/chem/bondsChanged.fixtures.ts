/**
 * Glycine's zwitterion as its N's H goes over to its O, places set by hand, in ångströms: as given, N-H 1.03 Å and that H 1.66 from the
 * O; and as it comes to stand, O-H 0.98 and the H 1.80 from the N. Its other atoms stay where they are.
 */
const EL = ["N", "C", "C", "O", "O", "H", "H", "H", "H", "H"];
const GIVEN = [0, 0, 0, 1.46, 0, 0, 2.0, 1.42, 0, 3.2, 1.65, 0, 1.1, 2.4, 0, 0.2, 1.01, 0, -0.34, -0.48, 0.82, -0.34, -0.48, -0.82, 1.82, -0.54, 0.88, 1.82, -0.54, -0.88];

export const ZWITTERION = {
  els: EL,
  bonds: ([[0, 1, 1], [1, 2, 1], [2, 3, 2], [2, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 1], [1, 8, 1], [1, 9, 1]] as const).map(([a1, a2, order]) => ({ a1, a2, order })),
  atoms: EL.map((el, i) => ({ el, x: GIVEN[3 * i], y: GIVEN[3 * i + 1], z: GIVEN[3 * i + 2], ...(i === 0 ? { charge: 1 } : i === 4 ? { charge: -1 } : {}) })),
  given: GIVEN,
  /** The H at the O. */
  after: GIVEN.map((v, i) => (i === 15 ? 0.35 : i === 16 ? 1.77 : v)),
};
