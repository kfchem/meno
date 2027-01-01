/** Where the chips of superposed structures stand (./chipsPlace), by places worked out by hand; and that all who ask for their room get the same. */
import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as B } from "../../../../lib/chem/acs";
import { BETWEEN, CHIP, CHIP_ROW } from "../workflow/look";
import { chipsBox, chipsPlace, drawnIn } from "./chipsPlace";

// structures 20 wide and 10 high about the origin, the first's middle at 1; their chips 8 wide and 4 high
const SEEN = { x0: -10, x1: 10, y0: -5, y1: 5 };
const SIZE = { wide: 8, high: 4 };
const under = { x: 1, y: -5 };
const right = { x: 10 + BETWEEN + 4, y: 2 };
const left = { x: -10 - BETWEEN - 4, y: 2 };
const over = { x: 1, y: 5 + (CHIP - CHIP_ROW) + 4 };
const atom = (id: number, x: number, y: number) => ({ id, x, y });
const place = (atoms: ReturnType<typeof atom>[], bonds: { a: number; b: number }[] = [], labels: { x0: number; x1: number; y0: number; y1: number }[] = []) =>
  chipsPlace(SEEN, 1, SIZE, drawnIn({ atoms, bonds }, labels));

describe("the chips of superposed structures", () => {
  it("hang under them, and stay there with a drawing elsewhere", () => {
    expect(place([])).toEqual(under);
    // (their box: from -3 to 5 across, from -9 to -5)
    expect(chipsBox(under, SIZE)).toEqual({ x0: -3, x1: 5, y0: -9, y1: -5 });
    // (a quarter of a bond clear of it)
    expect(place([atom(1, 1, -9 - B / 4 - 0.01), atom(2, 5 + B / 4 + 0.01, -7)])).toEqual(under);
  });

  it("stand right of them where an atom lies under them, a bond goes across there, or a label's letters reach there", () => {
    expect(place([atom(1, 1, -7)])).toEqual(right);
    expect(place([atom(1, 1, -9 - B / 4 + 0.01)])).toEqual(right);
    expect(place([atom(1, -9, -7), atom(2, 9, -7)], [{ a: 1, b: 2 }])).toEqual(right);
    expect(place([atom(1, -9, -7), atom(2, 9, -7)])).toEqual(under);
    expect(place([atom(1, -9, -7)], [], [{ x0: -9.5, x1: -3, y0: -7.5, y1: -6.5 }])).toEqual(right);
  });

  it("stand left of them where a drawing lies right of them too, then over them; and under them where one lies on every side", () => {
    const [a, b, c, d] = [under, right, left, over].map((p, i) => atom(i + 1, p.x, p.y - 2));
    expect(place([a, b])).toEqual(left);
    expect(place([a, b, c])).toEqual(over);
    expect(place([a, b, c, d])).toEqual(under);
    // (each of the four clear of the structures themselves)
    for (const p of [under, right, left, over]) {
      const box = chipsBox(p, SIZE);
      expect(box.x1 <= SEEN.x0 || box.x0 >= SEEN.x1 || box.y1 <= SEEN.y0 || box.y0 >= SEEN.y1).toBe(true);
    }
  });
});
