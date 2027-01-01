import { describe, expect, it } from "vitest";
import { BETWEEN_IONS as I, BETWEEN_STRUCTURES as S, setInRow, type RowPiece } from "./saltRow";

/** The row of pieces given as [charge, size]: each one's place in the text, and the gap before it. */
const row = (...of: ([number, number] | RowPiece)[]) => setInRow(of.map((p) => (Array.isArray(p) ? { charge: p[0], size: p[1] } : p))).map(({ piece, gap }) => [piece, gap]);

describe("structures set side by side", () => {
  it("sets a salt's cation before its anion, whichever the text has first and whichever is larger", () => {
    // sodium azide either way round; ethylammonium propionate either way round
    expect(row([-1, 3], [1, 1])).toEqual([[1, 0], [0, I]]);
    expect(row([1, 1], [-1, 3])).toEqual([[0, 0], [1, I]]);
    expect(row([1, 3], [-1, 5])).toEqual([[0, 0], [1, I]]);
    expect(row([-1, 5], [1, 3])).toEqual([[1, 0], [0, I]]);
  });

  it("sets several ions of one sign as they come, all of the cations first", () => {
    // Na2SO4, as Na+ SO4(2-) Na+ and with its sodiums last; CaCl2, its calcium in the middle
    expect(row([1, 1], [-2, 5], [1, 1])).toEqual([[0, 0], [2, I], [1, I]]);
    expect(row([-2, 5], [1, 1], [1, 1])).toEqual([[1, 0], [2, I], [0, I]]);
    expect(row([-1, 1], [2, 1], [-1, 1])).toEqual([[1, 0], [0, I], [2, I]]);
  });

  it("keeps a molecule that is no ion as far off as ever, and the largest first", () => {
    // an amine hydrochloride with a solvent between its ions in the text; a larger molecule before a salt
    expect(row([1, 3], [0, 2], [-1, 1])).toEqual([[0, 0], [2, I], [1, S]]);
    expect(row([-1, 3], [0, 9], [1, 1])).toEqual([[1, 0], [2, S], [0, I]]);
  });

  it("reads two salts in a row as two, each ion with the one beside it", () => {
    expect(row([1, 1], [-1, 1], [1, 1], [-1, 1])).toEqual([[0, 0], [1, I], [2, S], [3, I]]);
  });

  it("leaves ions that do not cancel, and a zwitterion, as they were: by size, each a structure's gap apart", () => {
    expect(row([1, 1], [-2, 5])).toEqual([[1, 0], [0, S]]);
    expect(row([-1, 3])).toEqual([[0, 0]]);
    expect(row([0, 5], [0, 2])).toEqual([[0, 0], [1, S]]);
    // (two sodiums and one chloride: the one beside it is its salt's)
    expect(row([1, 1], [-1, 1], [1, 1])).toEqual([[0, 0], [1, I], [2, S]]);
  });

  it("sets a salt of a complex in order too, its ions as far apart as structures", () => {
    // K3[Fe(CN)6], its anion first in the text; [Co(NH3)6]Cl3
    const complex = (charge: number, size: number) => ({ charge, size, complex: true });
    expect(row(complex(-3, 13), [1, 1], [1, 1], [1, 1])).toEqual([[1, 0], [2, S], [3, S], [0, S]]);
    expect(row([-1, 1], [-1, 1], [-1, 1], complex(3, 7))).toEqual([[3, 0], [0, S], [1, S], [2, S]]);
  });

  it("leaves a piece set apart, and the ions that would cancel it, as they were", () => {
    expect(row([-1, 1], { charge: 1, size: 9, apart: true })).toEqual([[1, 0], [0, S]]);
  });
});
