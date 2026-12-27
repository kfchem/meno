import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { emptyWorkspaceDocument } from "../document";
import { addStep } from "./model";
import { ASKED_GAP, ASKED_W } from "./askedCard";
import { BETWEEN, CARD_H, CARD_W, checkGives, GAP, portDown, PX, setGives, wireRoute } from "./look";
import { askedFrame, cardFrameOf, checkFrameOf, wiresPass } from "./place";

// A step that left questions waiting: its card, and the card of its questions under it.
const base = addStep(emptyWorkspaceDocument(), "stereoisomers", 0, 0);
const question = (key: string) => ({ key, kind: "stereo" as const, row: "r", said: "", atoms: [], bonds: [], choices: ["C", "N"] });
const asking = (n: number) => ({ ...base.steps![0], options: { ...base.steps![0].options, open: "ask" }, ran: { at: 1, asked: Array.from({ length: n }, (_, k) => question(`q${k}`)) } }) as unknown as NonNullable<typeof base.steps>[number];

type Frame = { x0: number; x1: number; y0: number; y1: number };
const over = (pts: readonly { x: number; y: number }[], f: Frame) => pts.filter((p) => p.x > f.x0 && p.x < f.x1 && p.y > f.y0 && p.y < f.y1).length;
const top = -CARD_H - ASKED_GAP;

describe("a wire past the card of a step's questions (docs/WORKFLOWS.md, *How it looks*)", () => {
  it("has it to go round, under its step's card where it is drawn, as it has the other cards and the sets", () => {
    const [s] = [asking(1)];
    const set = { x0: 500, x1: 600, y0: -10, y1: 0 };
    const [questions] = askedFrame(s, top);
    expect(questions).toMatchObject({ x0: 0, x1: ASKED_W, y1: top });
    expect(wiresPass([set], [s], new Map([[s.id, top]]))).toEqual([set, cardFrameOf(s), questions]);
    // (a step whose questions are not drawn: its card alone; and a frame to be placed goes by where they are at the lowest)
    expect(wiresPass([set], [s], new Map())).toEqual([set, cardFrameOf(s)]);
    expect(wiresPass([], [s])).toEqual([cardFrameOf(s), askedFrame(s)[0]]);
    // (the page's wires are given it)
    const layer = readFileSync(join(__dirname, "../components/Workflow2D.tsx"), "utf8");
    expect(layer).toMatch(/const around: Frame\[\] = wiresPass\(onPage, steps, new Map\(askedList\.map\(\(q\) => \[q\.step, q\.y\]\)\), onPage\.filter\(\(b\) => checks\.get\(b\.id\)\?\.waiting\.length\)\);/);
  });

  for (const n of [1, 3])
    it(`goes round it with ${n} waiting: past it from one card to another, down to a card on the right, and to a set below`, () => {
      const s = asking(n);
      const card = cardFrameOf(s);
      const pass = wiresPass([], [s], new Map([[s.id, top]]));
      const questions = pass[1];
      const p = { x: CARD_W, y: -portDown(0) };
      const far = { x0: -900 * PX, x1: -692 * PX, y0: -176 * PX, y1: -100 * PX };
      const right = { x0: CARD_W + 2 * GAP, x1: 2 * CARD_W + 2 * GAP, y0: -400 * PX, y1: -324 * PX };
      const level = { ...right, y0: -176 * PX, y1: -100 * PX };
      const below = { x0: 0, x1: 300 * PX, y0: -900 * PX, y1: -600 * PX };
      const ways = [
        { p: { x: far.x1, y: -128 * PX }, q: { x: level.x0, y: -128 * PX }, ends: { from: far, to: level } },
        { p, q: { x: right.x0, y: right.y1 - portDown(0) }, ends: { from: card, to: right } },
        { p, q: { x: below.x0, y: (below.y0 + below.y1) / 2 }, ends: { from: card, to: below } },
      ];
      for (const w of ways) expect(over(wireRoute(w.p, w.q, w.ends, pass).pts, questions)).toBe(0);
      // (behind it, before: the first and the last)
      expect([0, 2].map((k) => over(wireRoute(ways[k].p, ways[k].q, ways[k].ends, [card]).pts, questions) > 0)).toEqual([true, true]);
    });

  it("to the set its step gives beside it, goes down between the two, not round the set", () => {
    for (const n of [1, 3])
      for (const high of [300, 600]) {
        const s = asking(n);
        const set = { x0: CARD_W + GAP, x1: CARD_W + GAP + 400 * PX, y0: -high * PX, y1: 0 };
        const pass = wiresPass([set], [s], new Map([[s.id, top]]));
        const questions = pass[2];
        const [p, q] = [{ x: CARD_W, y: -portDown(0) }, { x: set.x0, y: (-high / 2) * PX }];
        const way = wireRoute(p, q, { from: cardFrameOf(s), to: set }, pass).pts;
        expect(over(way, questions)).toBe(0);
        expect(over(way, set)).toBe(0);
        // (never past the set's near side, nor up over the card)
        expect(Math.max(...way.map((pt) => pt.x))).toBeLessThanOrEqual(q.x + 1e-9);
        expect(Math.max(...way.map((pt) => pt.y))).toBeLessThanOrEqual(p.y + 1e-9);
        // (midway between them as it goes down beside the questions)
        const beside = way.filter((pt) => pt.y < questions.y1 && pt.y > Math.max(questions.y0, q.y + 24 * PX));
        expect(beside.length).toBeGreaterThan(0);
        for (const pt of beside) expect(pt.x).toBeCloseTo((questions.x1 + set.x0) / 2);
      }
  });
});

describe("a wire past the card of a set's rows to check (docs/WORKFLOWS.md, *How it looks*)", () => {
  /** A set `high` px high, the card beside its *To check* port, and all the wires go round. */
  const checked = (high: number) => {
    const set = { x0: -500 * PX, x1: 0, y0: -high * PX, y1: 0 };
    return { set, card: checkFrameOf(set), pass: wiresPass([set], [], undefined, [set]) };
  };
  /** The way from the set's port at `p` to a step's card `dx` px right of the set, its top `dy` px over the port; none where that card would lie on the other. */
  const to = ({ set, card, pass }: ReturnType<typeof checked>, p: { x: number; y: number }, dx: number, dy: number, round = pass) => {
    const step = { x0: dx * PX, x1: dx * PX + CARD_W, y0: p.y + dy * PX - CARD_H, y1: p.y + dy * PX };
    if (step.x0 < card.x1 && step.y1 > card.y0 && step.y0 < card.y1) return null;
    const q = { x: step.x0, y: step.y1 - portDown(0) };
    const pts = wireRoute(p, q, { from: set, to: step }, [...round, step]).pts;
    return { pts, over: [over(pts, set), over(pts, card), over(pts, step)], up: (Math.max(...pts.map((t) => t.y)) - Math.max(p.y, q.y)) / PX, left: Math.min(...pts.map((t) => t.x)) - p.x };
  };

  it("has it to go round, right of the set and under what its port gives, while it gives any", () => {
    const { set, card, pass } = checked(300);
    expect(pass).toEqual([set, card]);
    expect([card.x0, card.y1]).toEqual([expect.closeTo(8 * PX, 9), expect.closeTo(checkGives(set).y - 8 * PX, 9)]);
    expect(wiresPass([set], [])).toEqual([set]);
  });

  it("goes from either port of the set to a step anywhere on its right behind neither the card, the set nor the step, and never round a large set to a step a turn away", () => {
    let ways = 0;
    for (const high of [120, 300, 600])
      for (const port of [setGives, checkGives])
        for (const dx of [32, 64, 96, 200, 280, 310, 520])
          for (let dy = 300; dy >= -900; dy -= 20) {
            const c = checked(high);
            // (a step up against a small set, and nearer under the card than a wire's room, has no clear way: not looked at)
            const gap = c.card.y0 - (port(c.set).y + dy * PX);
            if (high === 120 && dx < 96 && gap > 0 && gap < 2 * BETWEEN) continue;
            const way = to(c, port(c.set), dx, dy);
            if (!way) continue;
            ways++;
            // (round the set's left, where the set is small or the step up against it: no room for a turn between the two)
            expect([way.over, high === 120 || dx < 96 || (way.up < 1 && way.left > -1e-9)], `${high} high, ${dx} right, ${dy}`).toEqual([[0, 0, 0], true]);
          }
    expect(ways).toBeGreaterThan(1500);
  });

  it("ran behind it before: to a step below, past the card or under it", () => {
    for (const port of [setGives, checkGives])
      for (const [dx, dy] of [[520, -200], [64, -200], [96, -400]]) {
        const c = checked(300);
        expect(to(c, port(c.set), dx, dy, [c.set])!.over[1]).toBeGreaterThan(10);
      }
  });
});
