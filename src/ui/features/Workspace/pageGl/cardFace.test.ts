import { afterEach, describe, expect, it, vi } from "vitest";
import { COLORS } from "../../../theme/colors";
import { cardState } from "../workflow/cardState";
import { CARD_H, CARD_TALL, CARD_W, PORT_STEP, portDown, PX } from "../workflow/look";
import { CARD, cardFace, cardLines, clamped, edgeColour, ofShares, shares, TONE, type CardFaceOf } from "./cardFace";
import { stepToward } from "./faded";
import type { Box } from "./shapes";
import { textWidth } from "./texts";
import { pagePx } from "./units";

const card = (over: Partial<CardFaceOf> = {}): CardFaceOf => ({
  key: "step:4",
  x: 2,
  y: 3,
  icon: "rings",
  who: "Tight",
  summary: "Optimise · Method: Loose",
  state: cardState("ready", undefined, undefined, 0),
  selected: false,
  inputs: [],
  ...over,
});
const words = (d: ReturnType<typeof cardFace>) => d.texts.map((t) => t.text);

describe("a step's card, shut, drawn by WebGL", () => {
  it("is as wide as its HTML, at least as tall, its top left where the step stands: white, a hairline, Meno's colour selected", () => {
    const d = cardFace(card());
    const box = d.shapes[0] as Box;
    expect(box.x1 - box.x0).toBeCloseTo(CARD_W, 9);
    expect(box.y1 - box.y0).toBeCloseTo(CARD_H + pagePx(2 * CARD.hair), 9);
    expect([box.x0, box.y1]).toEqual([2, 3]);
    expect(box).toMatchObject({ radiusPx: 12, fill: COLORS.background, line: { widthPx: 1, color: COLORS.hairline }, shadow: CARD.shadow });
    expect((cardFace(card({ selected: true })).shapes[0] as Box).line?.color).toBe(COLORS.base);
    // (it takes the pointer over its box)
    expect(d.regions).toEqual([{ key: "step:4", part: "card", rect: { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1 }, z: 0 }]);
  });

  it("says who does it in its words' colour and weight, what it does and how quietly, and its state in its tone, with their icons", () => {
    const d = cardFace(card({ state: cardState("done", "3 conformers", undefined, 0) }));
    expect(words(d)).toEqual(["Tight", "Optimise · Method: Loose", "3 conformers"]);
    expect(d.texts[0]).toMatchObject({ sizePx: 13, weight: 500, color: COLORS.ink });
    expect(d.texts[1]).toMatchObject({ sizePx: 11, color: COLORS.quiet });
    expect(d.texts[2]).toMatchObject({ sizePx: 11, color: COLORS.base });
    expect(d.icons.map((i) => i.icon)).toEqual(["rings", "done"]);
    // (the who's line first, the state's last, top to bottom)
    expect(d.texts[0].y).toBeGreaterThan(d.texts[1].y);
    expect(d.texts[1].y).toBeGreaterThan(d.texts[2].y);
  });

  it("turns its state's icon while it runs, says its log's last line in Plex Mono, and how far its jobs are in a bar", () => {
    const d = cardFace(card({ state: cardState("running", undefined, { since: 0, ended: 1, total: 4 }, 1000), said: "cycle 12", progress: 0.25 }));
    expect(d.icons.find((i) => i.key.endsWith(":state"))?.spin).toBe(0.5);
    expect(d.texts.find((t) => t.text === "cycle 12")).toMatchObject({ mono: true, sizePx: 10 });
    const [track, done] = d.shapes.slice(1) as Box[];
    expect((done.x1 - done.x0) / (track.x1 - track.x0)).toBeCloseTo(0.25, 9);
    expect(done.fill).toBe(COLORS.base);
  });

  it("grows down where what it says takes more lines, two at most each, the second cut", () => {
    const long = "Optimise, then the frequencies of each conformer found, at a level a good way higher than the first, kept apart";
    const lines = clamped(long, 11, 158, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    expect(textWidth(lines[1], 11)).toBeLessThanOrEqual(158);
    expect(cardFace(card({ summary: long, state: { text: long, tone: "attention" } })).heightPx).toBeGreaterThan(CARD.h);
  });

  it("says what a check found on the card itself once it has ended, on the room its log's line and bar had - no taller than placing keeps clear", () => {
    const text = "2 of 2 kept \u00b7 3 in 3D checked and left in the set: caffeine.xyz, an odd number of electrons (C); nothing found in 2";
    const ended = cardLines({ summary: "Check structures", state: { text, tone: "quiet" } });
    expect(ended.state).toHaveLength(4);
    expect(ended.state.join(" ")).toMatch(/caffeine\.xyz, an odd number of electrons/);
    expect(ended.height).toBeLessThanOrEqual(CARD_TALL / PX);
    // (while it runs, its log's line and its bar have theirs)
    expect(cardLines({ summary: "Check structures", state: { text, tone: "quiet" }, said: "x", progress: 0.5 }).state).toHaveLength(2);
    expect(cardLines({ summary: "Check structures", state: { text, tone: "quiet" }, said: "x" }).state).toHaveLength(3);
    // (one that two lines hold, on those)
    expect(cardLines({ summary: "Check structures", state: { text: "2 of 2 kept \u00b7 rest 1", tone: "quiet" } }).state).toHaveLength(1);
  });

  it("says that checks found nothing whole, on two lines, at every count", () => {
    for (const n of [1, 2, 10, 99, 128, 1000, 12345])
      for (const text of [`${n} of ${n} kept \u00b7 ${n} in 3D: nothing found`, `${n} of ${2 * n} kept \u00b7 ${n} in 3D: nothing found`]) {
        const { state } = cardLines({ summary: "Check structures", state: { text, tone: "quiet" } });
        expect(state.join(" ")).toBe(text);
        expect(state.length).toBeLessThanOrEqual(2);
      }
  });

  it("names its inputs left of it, half a port's step above each, where it takes more than one", () => {
    const d = cardFace(card({ inputs: ["Molecules", "Reference"] }));
    const names = d.texts.filter((t) => t.key.includes(":input:"));
    expect(names.map((t) => [t.text, t.anchor, t.x, t.y])).toEqual([
      ["Molecules", "end", 2 - pagePx(8), 3 - (portDown(0) - PORT_STEP / 2)],
      ["Reference", "end", 2 - pagePx(8), 3 - (portDown(1) - PORT_STEP / 2)],
    ]);
    // (each further out by the room its count takes, as it comes)
    const moved = cardFace(card({ inputs: ["Molecules", "Reference"], inputRooms: [0, 9] })).texts.filter((t) => t.key.includes(":input:"));
    expect(moved.map((t) => t.x)).toEqual([2 - pagePx(8), 2 - pagePx(17)]);
    expect(cardFace(card({ inputs: [] })).texts.some((t) => t.key.includes(":input:"))).toBe(false);
  });

  it("says in the page's tip, as its state is pointed at and only then, what the card has no room for and what its run named, never its own words again", () => {
    const tipOf = (text: string, more: Partial<Parameters<typeof cardFace>[0]> = {}) => {
      const c = card({ state: { icon: "done", text, tone: "base" }, ...more });
      expect(cardFace(c).tip).toBeNull();
      expect(cardFace(c, true).regions.map((r) => r.part)).toEqual(cardFace(c, true).tip ? ["card", "state"] : ["card"]);
      return cardFace(c, true).tip?.text;
    };
    // (whole on one line, and on two)
    expect(tipOf("3 of 5 made")).toBeUndefined();
    expect(tipOf("It takes a table of restraints, not molecules")).toBeUndefined();
    expect(tipOf("3 of 5 made", { named: "2 seeds made none" })).toBe("2 seeds made none");
    // (cut)
    const long = "The program stopped with an error while it read the geometry it was given, which holds two atoms at one place";
    expect(tipOf(long)).toBe(long);
    expect(tipOf(long, { named: "2 seeds made none" })).toBe(`${long}\n2 seeds made none`);
    // (its counts alone on the card)
    const counted = "0:08 \u00b7 4 conformers of 2 compounds \u00b7 12 of 30 failed (7: not converged; 5: the program stopped with an error)";
    expect(tipOf(counted)).toBe(counted);
  });

  it("is a card's least height with one line each, counts a log's line in its height, and draws its bar from its words' column, never past full", () => {
    // (one line of summary and of state: its HTML's least height, inside its hair)
    expect(cardLines({ summary: "Optimise", state: { text: "Ready", tone: "quiet" } }).height).toBe(CARD.h + 2 * CARD.hair);
    const tall = { summary: "Optimise · a method · a solvent · converged to tight, a good way", state: { text: "Running 1:02", tone: "base" as const } };
    expect(cardLines({ ...tall, said: "cycle 12" }).words - cardLines(tall).words).toBe(CARD.line);
    const d = cardFace(card({ state: cardState("running", undefined, { since: 0, ended: 0, total: 2 }, 1000), progress: 1.5 }));
    const [track, done] = d.shapes.slice(1) as Box[];
    expect(track.x0).toBeCloseTo(2 + pagePx(CARD.hair + CARD.side + CARD.icon + CARD.gap), 9);
    expect(done.x1 - done.x0).toBeCloseTo(track.x1 - track.x0, 9);
  });

  it("says its state in the colour it is given as it eases from one tone to the next, its tone's where none is given", () => {
    const d = cardFace(card({ state: cardState("done", undefined, undefined, 0), toneColour: "#123456" }));
    expect(d.texts.find((t) => t.key.endsWith(":state:0"))?.color).toBe("#123456");
    expect(cardFace(card({ state: cardState("done", undefined, undefined, 0) })).texts.find((t) => t.key.endsWith(":state:0"))?.color).toBe(COLORS.base);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("a step's card at any zoom", () => {
  it("draws the same words, icons and boxes in page pixels whatever the zoom - so on the screen in the zoom's ratio - with no name, mark or tint standing in for them", () => {
    const d = cardFace(card());
    // (nothing in it is told the zoom: one drawing, scaled by the page's camera alone)
    expect(words(d)).toEqual(["Tight", "Optimise · Method: Loose", "Ready"]);
    expect(d.texts.map((t) => t.sizePx)).toEqual([13, 11, 11]);
    expect(d.icons.map((i) => i.key.split(":").pop())).toEqual(["kind"]);
    for (const gone of ["big", "mark", "tint", "nameNamed", "nameMarked"]) expect([...d.texts, ...d.icons, ...d.shapes].some((x) => x.key.endsWith(`:${gone}`))).toBe(false);
    // (its name 13 page px: 13 screen px at a page scale of 1, 5.85 at 0.45, 2.6 at 0.2)
    for (const scale of [1, 0.45, 0.2]) expect(d.texts[0].sizePx * scale).toBeCloseTo(13 * scale, 12);
  });
});

describe("a card's colours as they ease", () => {
  it("has its edge go from the hairline to the accent through the colours between", () => {
    expect([edgeColour(0), edgeColour(0.5), edgeColour(1)]).toEqual([COLORS.hairline, "#81a8b5", COLORS.base]);
    expect((cardFace(card({ lineColour: edgeColour(0.5) })).shapes[0] as Box).line?.color).toBe("#81a8b5");
  });

  it("takes its state's colour from one tone to the next within the ease's time, not a step of one in 255 a time", () => {
    const from = shares(TONE.base);
    const to = shares(TONE.attention);
    // (frames of 20 ms of a 200 ms ease)
    let at = from;
    for (let t = 0; t < 200; t += 20) at = at.map((v, i) => stepToward(v, to[i]!, 20, 200)) as typeof at;
    expect(ofShares(...at)).toBe(TONE.attention);
  });
});
