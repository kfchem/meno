/**
 * A page as version 0.1.37 wrote it (a workspace's form 5) with 2-methylferrocenecarbaldehyde and (o-methylanisole)Cr(CO)3 on it, each by its own
 * ids: as they were pasted, or turned over once there. That version's *Turn over left to right* mirrored each place and turned each
 * depth (`z`) the other way, and left the bold edge of a ring on the bonds it was on.
 *
 * As pasted: each ring lies above its metal, seen a little from above, and nearer the reader at its lower edge, drawn bold.
 */
type Place = [id: number, el: string, x: number, y: number, z?: number, charge?: number];

/** 2-methylferrocenecarbaldehyde: the CHO on C3 at the back of the upper ring, the methyl on C7 to its right. */
const FERROCENE: Place[] = [
  [1, "O", -1.56, 11.03], [2, "C", 0, 10.13], [3, "C", 0, 9.41, -1.53], [4, "C", -1.46, 8.99, -0.47], [5, "C", -0.9, 8.3, 1.24], [6, "C", 0.9, 8.3, 1.24], [7, "C", 1.46, 8.99, -0.47], [8, "C", 3.17, 9.21],
  [9, "Fe", 0, 7, 0], [10, "C", -0.9, 4.7, 1.24], [11, "C", 0.9, 4.7, 1.24], [12, "C", 1.46, 5.39, -0.47], [13, "C", 0, 5.81, -1.53], [14, "C", -1.46, 5.39, -0.47], [15, "*", 0, 8.8], [16, "*", 0, 5.2],
];
/** (o-methylanisole)Cr(CO)3: the OMe on C34 at the right end of the ring, the methyl on C39 behind it. */
const CHROMIUM: Place[] = [
  [32, "C", 4.5, -5.04], [33, "O", 3.6, -3.48], [34, "C", 1.8, -3.48, 0], [35, "C", 0.9, -4.1, 1.56], [36, "C", -0.9, -4.1, 1.56], [37, "C", -1.8, -3.48, 0], [38, "C", -0.9, -2.85, -1.56], [39, "C", 0.9, -2.85, -1.56],
  [40, "C", 1.8, -2.23], [41, "Cr", 0, -5.28, 0], [42, "C", 1.26, -7.46, undefined, -1], [43, "O", 2.16, -9.02, undefined, 1], [44, "C", -1.26, -7.46, undefined, -1], [45, "O", -2.16, -9.02, undefined, 1],
  [46, "C", -2.52, -5.28, undefined, -1], [47, "O", -4.32, -5.28, undefined, 1], [48, "*", 0, -3.48],
];
const bold = { display: "bold" };
/** A bond of a ring's edge, wedge-shaped, narrow at the atom further off. */
const toward = (narrow: number) => ({ narrow, display: "wedge" });
const bound = (endpoints: number[]) => ({ coordination: true, stereo: "none", endpoints, attach: "all" });
const BONDS: [id: number, a: number, b: number, order: number, more?: object][] = [
  [17, 1, 2, 2], [18, 2, 3, 1], [19, 3, 4, 1], [20, 4, 5, 1, toward(4)], [21, 5, 6, 1, bold], [22, 6, 7, 1, toward(7)], [23, 3, 7, 1], [24, 7, 8, 1],
  [25, 10, 11, 1, bold], [26, 11, 12, 1, toward(12)], [27, 12, 13, 1], [28, 13, 14, 1], [29, 10, 14, 1, toward(14)], [30, 9, 15, 1, bound([7, 3, 4, 5, 6])], [31, 9, 16, 1, bound([10, 11, 12, 13, 14])],
  [49, 32, 33, 1], [50, 33, 34, 1], [51, 34, 35, 1, toward(34)], [52, 35, 36, 1, bold], [53, 36, 37, 1, toward(37)], [54, 37, 38, 1], [55, 38, 39, 1], [56, 34, 39, 1], [57, 39, 40, 1],
  [58, 41, 42, 1], [59, 42, 43, 3], [60, 41, 44, 1], [61, 44, 45, 3], [62, 41, 46, 1], [63, 46, 47, 3], [64, 41, 48, 1, bound([39, 34, 35, 36, 37, 38])],
];

/** The page's file, as that version wrote it. */
export function sandwichPage(as: "pasted" | "turned over"): string {
  const way = as === "pasted" ? 1 : -1;
  return JSON.stringify({
    format: "meno-workspace",
    version: 5,
    nextId: 65,
    atoms: [...FERROCENE, ...CHROMIUM].map(([id, el, x, y, z, charge]) => ({ id, el, x: way * x, y, r: 0.9, ...(z == null ? {} : { z: way * z }), ...(charge ? { charge } : {}) })),
    bonds: BONDS.map(([id, a, b, order, more]) => ({ id, a, b, order, ...more })),
    arrows: [],
    pluses: [],
    captions: [],
    molecules3d: [],
    style: { preset: "meno", changes: {} },
  });
}
