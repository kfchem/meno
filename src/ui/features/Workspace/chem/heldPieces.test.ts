// The conformers of a complex whose rings were held over its metal (./heldPieces): each piece the metal holds compared by itself, for the
// model has nothing between them - a free ring turned any way about the metal is no conformer of its own.
import { describe, expect, it } from "vitest";
import { RoundsSeen } from "./conformerRounds";
import { heldPieces, toldApart } from "./heldPieces";
import { asThePageShows } from "./pageConformers";

type P = [number, number, number];
/**
 * A ferrocene by hand, 1.65 A from the iron to each ring's middle, its upper ring with an aldehyde whose C=O is turned `cho` degrees out of
 * the ring's plane, its lower ring turned `turn` degrees about the axis and leaning by `lean`.
 */
function ferrocene(cho: number, turn: number, lean = 0) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const ring = (z: number, r: number, from: number): P[] => [0, 1, 2, 3, 4].map((k) => [r * Math.cos(rad(72 * k + from)), r * Math.sin(rad(72 * k + from)), z]);
  const leaning = ([x, y, z]: P): P => [x * Math.cos(rad(lean)) + z * Math.sin(rad(lean)), y, -x * Math.sin(rad(lean)) + z * Math.cos(rad(lean))];
  const c: P = [1.21 + 1.46, 0, 1.65];
  const at: P[] = [
    [0, 0, 0],
    [0, 0, 1.65],
    ...ring(1.65, 1.21, 0),
    ...ring(1.65, 2.29, 0).slice(1),
    c,
    [c[0] + 0.61, 1.05 * Math.cos(rad(cho)), c[2] + 1.05 * Math.sin(rad(cho))],
    [c[0] + 0.55, -0.95 * Math.cos(rad(cho)), c[2] - 0.95 * Math.sin(rad(cho))],
    leaning([0, 0, -1.65]),
    ...ring(-1.65, 1.21, turn).map(leaning),
    ...ring(-1.65, 2.29, turn).map(leaning),
  ];
  return at.flat();
}
const ATOMS = ["Fe", "*", "C", "C", "C", "C", "C", "H", "H", "H", "H", "C", "O", "H", "*", "C", "C", "C", "C", "C", "H", "H", "H", "H", "H"].map((el) => ({ el, charge: 0 }));
const ringBonds = (i: number) => [0, 1, 2, 3, 4].map((k) => ({ a1: i + k, a2: i + ((k + 1) % 5), order: k === 1 || k === 3 ? 2 : 1 }));
const BONDS = [
  { a1: 0, a2: 1, order: 1 },
  { a1: 0, a2: 14, order: 1 },
  ...ringBonds(2),
  ...[7, 8, 9, 10].map((h, k) => ({ a1: 3 + k, a2: h, order: 1 })),
  { a1: 2, a2: 11, order: 1 },
  { a1: 11, a2: 12, order: 2 },
  { a1: 11, a2: 13, order: 1 },
  ...ringBonds(15),
  ...[20, 21, 22, 23, 24].map((h, k) => ({ a1: 15 + k, a2: h, order: 1 })),
];
/** `n` tries, the lower ring turned and leaning otherwise in each, the aldehyde one of two ways. */
const tries = (n: number, from = 0) => Array.from({ length: n }, (_, k) => ferrocene(k % 2 ? 0 : 25, (from + k) * 7.3, ((from + k) % 5) * 1.5));
const made = (frames: number[][]) => ({ atoms: ATOMS, bonds: BONDS, frames, modelEnergies: frames.map(() => 0.1), how: [] }) as unknown as Parameters<typeof asThePageShows>[0];

describe("conformers of a complex with its rings held over a metal", () => {
  it("has each ring with its groups, and the metal, as a piece of its own", () => {
    const pieces = heldPieces(ATOMS, BONDS, ferrocene(0, 0));
    expect(pieces.map((p) => p.length).sort((a, b) => a - b)).toEqual([1, 11, 13]);
    expect(pieces.filter((p) => p.length > 1).every((p) => p.includes(0) && !p.includes(1) && !p.includes(14))).toBe(true);
  });

  it("forty tries, the free ring turned another way in each: the two its aldehyde gives, said so", () => {
    const shown = asThePageShows(made(tries(40)));
    expect(shown.frames).toHaveLength(2);
    const said = Object.fromEntries(shown.how!.map((h) => [h.label, h.text]));
    expect(said["The same"]).toBe("38 set aside, each the same as one kept");
    expect(said["The same within"]).toContain("each piece on the metal by itself");
  });

  it("a search's second round brings no new one, and ends it", () => {
    const seen = new RoundsSeen(ATOMS, BONDS, 5);
    expect([seen.add(tries(20), Array(20).fill(0)), seen.add(tries(20, 20), Array(20).fill(0))]).toEqual([2, 0]);
  });

  it("rings joined past the metal are one piece, compared whole; and so is a molecule on no metal", () => {
    const joined = [...BONDS, { a1: 5, a2: 17, order: 1 }];
    const [a, b] = [ferrocene(0, 0), ferrocene(0, 20)];
    expect([toldApart(ATOMS, BONDS, a).same(a, b), toldApart(ATOMS, joined, a).same(a, b)]).toEqual([true, false]);
    expect(heldPieces(ATOMS.slice(2, 14), [], a.slice(6, 42))).toEqual([]);
  });

  it("tells apart what differs within a piece, however little the rest does", () => {
    const [a, b] = [ferrocene(0, 0), ferrocene(4, 0)];
    const t = toldApart(ATOMS, BONDS, a);
    expect([t.same(a, a), t.same(a, b)]).toEqual([true, false]);
    // (the quick bound never says two that are one lie apart)
    expect(t.bound(t.signature(a), t.signature(ferrocene(0, 33, 3)))).toBeLessThan(1e-6);
  });
});
