/** The page of the talks in tests: on its first slide two structures, words, a "+", an arrow and a picture; words alone on its second. */
import type { SlideStep } from "../store/types";

export type PageOf<T> = Partial<T>;

export function talkWithPage(steps: Partial<SlideStep>[][]): object {
  let id = 1;
  const slide = (k: number, x: number) => ({
    id: k,
    x,
    y: 0,
    w: 32,
    h: 18,
    ...(steps[k - 1]?.length ? { steps: steps[k - 1].map((s) => ({ id: id++, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...s })) } : {}),
  });
  const said = (k: number, text: string, x: number, y: number) => ({ id: k, text, x, y });
  return {
    model: {
      atoms: [
        { id: 1, el: "C", x: -9, y: 0 },
        { id: 2, el: "C", x: -7.5, y: 0 },
        { id: 3, el: "C", x: 7.5, y: 0 },
        { id: 4, el: "C", x: 9, y: 0 },
      ],
      bonds: [
        { id: 1, a: 1, b: 2, order: 1 },
        { id: 2, a: 3, b: 4, order: 1 },
      ],
      nextAtomId: 5,
      nextBondId: 3,
    },
    relations: [{ id: 1, kind: "link", ends: [{ atom: 2 }, { atom: 3 }] }],
    pluses: [{ id: 1, x: 0, y: 0 }],
    arrows: [{ id: 1, x: 0, y: -4, angle: 0, length: 5 }],
    captions: [said(1, "one", -6, 5), said(2, "two", 0, 5), said(3, "always", 6, 5), said(4, "there", 60, 0)],
    pictures: [{ id: 1, sha256: "a", media: "image/png", name: "a", x: 0, y: -6, w: 3, h: 2, px: [30, 20] }],
    slides: [slide(1, 0), ...(steps.length > 1 ? [slide(2, 60)] : [])],
    nextSlideId: 5,
  };
}
