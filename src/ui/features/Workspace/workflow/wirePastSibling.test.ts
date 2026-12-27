import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { exitNames, exitWords, gapPast } from "./exitNames";
import { exitsOf, KINDS, type StepKind } from "./kinds";
import { BETWEEN, CARD_W, lineCrosses, PX, setTakes, stepGives, stepTakes, wireRoute } from "./look";
import { cardFrameOf, frameAt, givenAbove } from "./place";

/** A step at the page's corner, its first exit's set `high` px tall beside it, its last exit held and wired to a card `dx` px right of that set and `dy` px up: the line to the set, and that wire. */
function wires(kind: StepKind, high: number, dx: number, dy: number) {
  const s = { id: 1, kind, x: 0, y: 0 };
  const exits = exitsOf(kind);
  const words = exitWords(exitNames([s], (_, exit) => (exit === exits[0].id ? null : exits.find((x) => x.id === exit)!.name))).get(1);
  const own = { ...frameAt(CARD_W + gapPast(kind), 0, 250 * PX, high * PX), made: { step: 1, exit: exits[0].id } };
  const next = { x: own.x1 + dx * PX, y: dy * PX, kind: "duplicates" as const };
  const [card, to] = [cardFrameOf(s), cardFrameOf(next)];
  const around = [card, own, to];
  const last = exits[exits.length - 1].id;
  return {
    own,
    words: words!,
    upper: wireRoute(stepGives(s), setTakes(own), { from: card, to: own, words }, around).pts,
    lower: wireRoute(stepGives(s, exits.length - 1), stepTakes(next, 0), { from: card, to, words, above: givenAbove([own], s, last) }, around).pts,
  };
}

describe("the wire out of an exit under one whose set stands beside the card", () => {
  const kinds = KINDS.map((k) => k.kind).filter((kind) => exitsOf(kind).length > 1);

  it("goes on to a card past that set under it, never up on the end of its line, however tall the set and wherever the card", () => {
    expect(kinds).toContain("check-structures");
    for (const kind of kinds)
      for (const high of [120, 160, 600])
        for (const [dx, dy] of [[60, 0], [300, 0], [60, 80], [300, 150], [300, -150]]) {
          const { own, words, upper, lower } = wires(kind, high, dx, dy);
          const said = `${kind}, ${high} px tall, the card ${dx} px on and ${dy} px up`;
          expect(words.filter((w) => lineCrosses(lower, w)), said).toEqual([]);
          // (how far it runs on the line above it, within 2 px: nowhere - or, past a name so short that the line turns down where the wire
          //  would, across it once)
          const on = lower.reduce((sum, a, i) => (i && upper.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 2 * PX) ? sum + Math.hypot(a.x - lower[i - 1].x, a.y - lower[i - 1].y) : sum), 0);
          const under = lower.every((pt) => pt.x <= own.x0 || pt.x >= own.x1 || pt.y <= own.y0 - BETWEEN + 1e-9);
          expect(on, said).toBeLessThanOrEqual(under ? 0 : 8 * PX);
          if (kind !== "repeat") expect(under, said).toBe(true);
        }
  }, measured(800));

  it("goes as it would without where the card lies over that set, or is no further on than it", () => {
    const { own, words } = wires("check-structures", 160, 60, 0);
    const from = cardFrameOf({ x: 0, y: 0, kind: "check-structures" });
    for (const next of [{ x: own.x0 + 20 * PX, y: 200 * PX }, { x: own.x0, y: -400 * PX }]) {
      const to = cardFrameOf({ ...next, kind: "duplicates" });
      const [p, q] = [stepGives({ x: 0, y: 0 }, 1), stepTakes(next, 0)];
      expect(wireRoute(p, q, { from, to, words, above: [own] }, [from, own, to]).pts).toEqual(wireRoute(p, q, { from, to, words }, [from, own, to]).pts);
    }
  });

  it("is told of those sets as the page draws it: of the exits above its own alone", () => {
    const made = (exit: string) => ({ ...frameAt(0, 0, 1, 1), made: { step: 1, exit } });
    const [first, last] = [made("structures"), made("rest")].map((b, i) => ({ ...b, made: { step: 1, exit: exitsOf("check-structures")[i].id } }));
    expect(givenAbove([first, last], { id: 1, kind: "check-structures" }, last.made.exit)).toEqual([first]);
    expect(givenAbove([first, last], { id: 1, kind: "check-structures" }, first.made.exit)).toEqual([]);
    expect(givenAbove([first, last], { id: 2, kind: "check-structures" }, last.made.exit)).toEqual([]);
    const page = readFileSync(new URL("../components/Workflow2D.tsx", import.meta.url), "utf8");
    expect(page).toMatch(/above: givenAbove\(onPage, by, from!\.made!\.exit\)/);
    expect(page).toMatch(/above: it\.ends\.above/);
  });
});
