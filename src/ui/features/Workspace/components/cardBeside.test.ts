import { describe, expect, it } from "vitest";
import { cardBeside, cardBesideThing } from "./cardBeside";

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

describe("a card beside what it asks about", () => {
  // (a canvas 1000 by 700, a card 440 by 300; 6 px of gap, 8 px kept at the edges: every answer worked by hand)
  const place = (left: number, top: number, right: number, bottom: number) => cardBesideThing({ left, top, right, bottom }, { width: 1000, height: 700 }, { width: 440, height: 300 });

  it("stands at its right, its top level with it; else at its left; else under it; else over it", () => {
    expect(place(100, 200, 500, 400)).toEqual({ left: 506, top: 200, maxHeight: 492 });
    expect(place(500, 200, 900, 400)).toEqual({ left: 54, top: 200, maxHeight: 492 });
    expect(place(300, 50, 700, 300)).toEqual({ left: 280, top: 306, maxHeight: 386 });
    expect(place(300, 350, 700, 650)).toEqual({ left: 280, top: 44, maxHeight: 300 });
  });

  it("is whole in view beside a thing low on the canvas", () => {
    expect(place(100, 600, 500, 680)).toEqual({ left: 506, top: 392, maxHeight: 300 });
  });

  it("stands at the canvas's side with more room beside a thing that leaves none", () => {
    expect(place(100, 50, 800, 650).left).toBe(552);
    expect(place(200, 50, 950, 650).left).toBe(8);
    expect(place(-300, -200, 1400, 900)).toEqual({ left: 8, top: 8, maxHeight: 684 });
  });
});
