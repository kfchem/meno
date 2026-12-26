import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { ASKED, ASKED_W } from "../workflow/askedCard";
import { PX } from "../workflow/look";
import { questionCard } from "./questionCard";
import { textWidth } from "./texts";

// (a canvas to measure by, as the app has: the heavier weight wider - with none, every weight is as wide)
beforeAll(() => {
  const c = { font: "", measureText: (t: string) => ({ width: t.length * (c.font.startsWith("500") ? 6 : 5) }) };
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => c }) });
});
afterAll(() => void vi.unstubAllGlobals());

/** The card's foot alone, what is proposed `there` as far as said, its questions with a conversation. */
const footOf = (there: number) =>
  questionCard({
    asks: "Which stereoisomer?",
    key: "asked:1",
    x: 0,
    y: 0,
    waiting: 0,
    of: 7,
    rows: [],
    count: 0,
    all: { there: 0, more: 0, out: 0, offered: { pictures: [], words: [] } },
    foot: { all: { there, n: 2 }, hand: { there: 1, handed: 1, with: "Conversation 1", more: 0, out: 0, offered: { pictures: [], words: [] } } },
    earlier: 0,
    later: 0,
    pointed: () => 0,
    opacity: 1,
  });

it("what is pressed at the card's foot ends where its rows' boxes do, as wide as it is drawn", () => {
  expect(textWidth("Keep", 11, 500)).toBeGreaterThan(textWidth("Keep", 11));
  const card = footOf(1);
  const text = (said: string) => card.texts.find((t) => t.text === said)!;
  const right = (said: string) => text(said).x / PX + textWidth(said, 11, 500);
  const edge = card.rect.x0 / PX + ASKED_W / PX - ASKED.side;
  expect(right("Discard all")).toBeCloseTo(edge);
  expect(right("Take back")).toBeCloseTo(edge);
  expect(text("Discard all").x / PX - right("Keep all")).toBeCloseTo(12);
});

it("going, what is proposed is gone from the foot before the line under it is over its words", () => {
  const seen = (there: number) => footOf(there).texts.filter((t) => ["2 answers proposed", "Keep all", "Discard all"].includes(t.text)).map((t) => t.opacity ?? 1);
  expect(seen(1)).toEqual([1, 1, 1]);
  expect(seen(0.75).every((o) => o > 0 && o < 1)).toBe(true);
  expect(seen(0.5).every((o) => o === 0)).toBe(true);
});
