import { describe, expect, it } from "vitest";
import { cardBeside, cardBesideThing, EXPORT_CARD, EXPORT_CARD_W, exportCardStyle, type CardBeside } from "./cardBeside";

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

  it("is whole in view beside a thing out of it, wholly or in part, over any edge", () => {
    expect(place(300, -500, 700, -100)).toEqual({ left: 280, top: 8, maxHeight: 684 });
    expect(place(300, -300, 700, 40)).toEqual({ left: 280, top: 46, maxHeight: 646 });
    expect(place(300, 900, 700, 1200)).toEqual({ left: 280, top: 392, maxHeight: 300 });
    expect(place(-900, 200, -400, 400)).toEqual({ left: 8, top: 200, maxHeight: 492 });
    expect(place(1300, 200, 1700, 400)).toEqual({ left: 552, top: 200, maxHeight: 492 });
  });
});

/** A length of the card's style in px, in a canvas `whole` px wide or high. */
const px = (css: unknown, whole: number): number => {
  const said = String(css).replace(/100%/g, String(whole)).replace(/px|calc/g, "").replace(/\b(max|min)\(/g, "Math.$1(");
  expect(said).toMatch(/^[\d\s.+\-/(),]*(Math\.(max|min)[\d\s.+\-/(),]*)+$/);
  return Number(new Function(`return ${said};`)());
};

/** Export's card, as high as it may get, on a canvas of a size with so much of its right side under the column. */
const stands = (beside: CardBeside | undefined, width: number, height: number, cover = 0) => {
  const s = exportCardStyle(beside, cover);
  const [left, top, w, h] = [px(s.left, width), px(s.top, height), px(s.width, width), px(s.maxHeight, height)];
  return { left, top, right: left + w, bottom: top + h, w, h };
};

describe("Export's card, while it is open", () => {
  // (every place it may be opened at: beside a thing in any part of the page, in view or not; under a button low on the canvas; none of its own)
  const opened = [
    ...[-1500, -300, 100, 500, 900, 1500].flatMap((x) => [-1200, -100, 200, 600, 1100].map((y) => cardBesideThing({ left: x, top: y, right: x + 420, bottom: y + 240 }, { width: 1000, height: 700 }, EXPORT_CARD))),
    cardBeside({ right: 900, bottom: 700 }, within, EXPORT_CARD_W),
    undefined,
  ];

  it("stays where it was put as long as that is in view", () => {
    expect(stands({ left: 506, top: 200, maxHeight: 492 }, 1000, 700)).toMatchObject({ left: 506, top: 200, w: 380, h: 492 });
    expect(stands({ left: 280, top: 44, maxHeight: 420 }, 1000, 700)).toMatchObject({ left: 280, top: 44, h: 420 });
    // (none of its own: over the middle of what the column leaves in view, 12 px down)
    expect(stands(undefined, 1000, 700)).toMatchObject({ left: 310, top: 12, w: 380 });
    expect(stands(undefined, 1000, 700, 300)).toMatchObject({ left: 160, top: 12, w: 380 });
  });

  it("is whole in the window at every size it fits, however small that is made", () => {
    for (const at of opened)
      for (const [w, h] of [[1000, 700], [1600, 1000], [700, 500], [396, 436]]) {
        const card = stands(at, w, h);
        const said = `${JSON.stringify(at)} in ${w} by ${h}`;
        expect(card.left, said).toBeGreaterThanOrEqual(8);
        expect(card.top, said).toBeGreaterThanOrEqual(8);
        expect(card.right, said).toBeLessThanOrEqual(w - 8);
        expect(card.bottom, said).toBeLessThanOrEqual(h - 8);
        expect(card.w, said).toBe(380);
        expect(card.h, said).toBeGreaterThanOrEqual(420);
      }
  });

  it("fills a window smaller than itself, its title and its buttons both reached", () => {
    for (const at of opened) expect(stands(at, 300, 260)).toMatchObject({ left: 8, top: 8, w: 284, h: 244 });
  });

  it("gives way to the column at the right as far as there is room for it, and no further than the window", () => {
    for (const at of opened) {
      for (const cover of [100, 300, 600]) expect(stands(at, 1000, 700, cover).right, `${JSON.stringify(at)}, ${cover}`).toBeLessThanOrEqual(1000 - cover - 8);
      expect(stands(at, 1000, 700, 950)).toMatchObject({ left: 8, w: 380 });
    }
    // (no further than it must)
    expect(stands({ left: 300, top: 200, maxHeight: 492 }, 1000, 700, 300).left).toBe(300);
    expect(stands({ left: 300, top: 200, maxHeight: 492 }, 1000, 700, 340).left).toBe(272);
  });
});
