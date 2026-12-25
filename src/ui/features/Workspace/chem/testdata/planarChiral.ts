// Complexes with a ring bound face-on whose two faces are unlike, by name and SMILES, and the hands their drawings show.
import type { Model } from "../../store/types";
import { stereoOf } from "../engineLayout";
import { facesDrawn } from "../facesDrawn";

/** The drawing put mirrored left to right, every bond drawn as it was: another compound where a ring has a hand. */
export const mirrored = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: -a.x })) });
export const turned = (m: Model, degrees: number): Model => {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x * c - a.y * s, y: a.x * s + a.y * c })) };
};
/** Each ring's hand - its order from its lowest atom toward the lower of the two beside it, seen from the metal, against the clock "+" - and each centre. */
export const hands = (m: Model): string => {
  const rings = facesDrawn(m).map(({ ring, sense }) => {
    const n = ring.length;
    const k = ring.indexOf(Math.min(...ring));
    const on = ring[(k + 1) % n] < ring[(k + n - 1) % n] ? 1 : -1;
    return `${ring[k]}${sense == null ? "?" : sense * on > 0 ? "+" : "-"}`;
  });
  return [...rings.sort(), ...[...stereoOf(m).centres].map(([id, c]) => `${id}:${JSON.stringify(c)}`).sort()].join(" ");
};

export const CP = "[CH]2[CH]1[CH]6[CH]7[CH]28";
export const pair = (metal: string, p = "", q = "") => `O=C[C${p}]12[CH]3[CH]4[CH]5[C${q}]1(C)[${metal}]23451678${CP}`;
const SECOND = "[CH]%21%22[CH]%23[CH]%24[CH]%25[CH]%21%26";
export const josiphos = (centre: string, plane: string) =>
  `P(C1CCCCC1)(C1CCCCC1)[C${centre}H](C)[C${plane}]%11%12[CH]%13[CH]%14[CH]%15[C${plane}]%11%16(P(c1ccccc1)c1ccccc1).[Fe]%12%13%14%15%16%22%23%24%25%26.${SECOND}`;
export const inEachRing = (p: string, q: string) =>
  `[C${p}]%11%12(C=O)[CH]%13[CH]%14[CH]%15[C${p}]%11%16(C).[Fe]%12%13%14%15%16%22%23%24%25%26.[C${q}]%21%22(C=O)[CH]%23[CH]%24[CH]%25[C${q}]%21%26(C)`;
const arene = (a: string, b: string) => `[C]%11%12(${a})[CH]%13[CH]%14[CH]%15[CH]%16[C]%11%17(${b}).[Cr]%12%13%14%15%16%17([C-]#[O+])([C-]#[O+])[C-]#[O+]`;

/** By name: the SMILES, and how many of its rings have two unlike faces. */
export const CASES: [string, string, number][] = [
  ["2-methylferrocenecarbaldehyde", pair("Fe"), 1],
  ["3-methylferrocenecarbaldehyde", `O=C[C]12[CH]3[C]4(C)[CH]5[CH]1[Fe]23451678${CP}`, 1],
  ["2-methylruthenocenecarbaldehyde", pair("Ru"), 1],
  ["(o-methylanisole)Cr(CO)3", arene("OC", "C"), 1],
  ["(o-anisaldehyde)Cr(CO)3", arene("OC", "C=O"), 1],
  ["Ugi's amine with a methyl beside it", `CN(C)[C@@H](C)[C]12[CH]3[CH]4[CH]5[C]1(C)[Fe]23451678${CP}`, 1],
  ["Josiphos", josiphos("@", "@"), 1],
  ["one hand in each ring, alike", inEachRing("@", "@"), 2],
  ["one hand in each ring, the meso one", inEachRing("@", "@@"), 2],
  ["2,2'-dimethyl-1,1''-biferrocene", `C[C]%11%12[CH]%13[CH]%14[CH]%15[C]%11%16([C]%31%32[C]%33(C)[CH]%34[CH]%35[CH]%31%36).[Fe]%12%13%14%15%16%22%23%24%25%26.${SECOND}.[Fe]%32%33%34%35%36%42%43%44%45%46.[CH]%41%42[CH]%43[CH]%44[CH]%45[CH]%41%46`, 2],
  ["a [3]ferrocenophane with a methyl", "[Fe]%13%14%15%16%17%19%20%21%22%23.[C]%12%13(CCC%11)[C]%14(C)[CH]%15[CH]%16[CH]%12%17.[C]%11%18%19[CH]%20[CH]%21[CH]%22[CH]%18%23", 1],
];
