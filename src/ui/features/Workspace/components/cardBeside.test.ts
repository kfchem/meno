import { describe, expect, it } from "vitest";
import { cardBeside } from "./cardBeside";

// (what holds both 1000 by 700, its top left at 40, 50 on the screen; every answer worked by hand)
const within = { left: 40, top: 50, width: 1000, height: 700 };

describe("a card beside the button that opens it", () => {
  it("stands under it, their right edges in line, and no lower than what holds it", () => {
    // (the button's right at 900 on the screen is 860 within; its foot at 130 is 80 within, and 6 of gap; 700 - 86 - 8 left below)
    expect(cardBeside({ right: 900, bottom: 130 }, within, 380)).toEqual({ left: 480, top: 86, maxHeight: 606 });
  });

  it("is kept in from the edges, whichever the button is near", () => {
    expect(cardBeside({ right: 140, bottom: 130 }, within, 380).left).toBe(8);
    expect(cardBeside({ right: 1038, bottom: 130 }, within, 380).left).toBe(612);
  });
});
