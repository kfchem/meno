import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument } from "../document";
import { ASKED_GAP, ASKED_W, askedHigh } from "./askedCard";
import type { WorkflowStep } from "../store/types";
import { inputBacks, intoNamed } from "./inputNames";
import { exitsOf, inputsOf, type StepKind } from "./kinds";
import { BETWEEN, CARD_H, CARD_W, GAP, PORT_PAGE_PX, PX, setTakes, type Side, stepGives, stepTakes, wireRoute } from "./look";
import { addStep } from "./model";
import { cardFrameOf, exitLane, exitStart, frameAt, wiresPass, withinRepeat } from "./place";
import { goneRound, roundedWay, wireLanes } from "./wireLanes";
import { behindNames } from "./wireRibbon";
import { measured } from "../../../../testing/timeouts";

type Pt = { x: number; y: number };
/** How far apart two lines are at the nearest, in page px. */
const apart = (a: readonly Pt[], b: readonly Pt[]) => Math.min(...a.map((p) => Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))))) / PX;

/**
 * A step's card, the sets its exits give one under another beside it, `highs` px tall - the first `down` px below the card's top, each `aside` further right and `raised` by so much -, and the
 * lines to them as the page draws them; its questions under it, `asking`.
 */
function lines(kind: StepKind, highs: readonly number[], { asking = false, down = 0, gap = GAP / PX, aside = [] as readonly number[], raised = [] as readonly number[] } = {}) {
  const s = addStep(emptyWorkspaceDocument(), kind, 0, 0).steps![0];
  const questions = asking ? frameAt(0, -CARD_H - ASKED_GAP, ASKED_W, askedHigh(3)) : undefined;
  let top = -down * PX;
  const sets = highs.map((h, k) => {
    const f = frameAt(CARD_W + gap * PX, top, 200 * PX, h * PX);
    top = f.y0 - 2 * BETWEEN;
    const [x, y] = [(aside[k] ?? 0) * PX, (raised[k] ?? 0) * PX];
    return { ...f, x0: f.x0 + x, x1: f.x1 + x, y0: f.y0 + y, y1: f.y1 + y, id: 10 + k, made: { step: s.id, exit: exitsOf(kind)[k].id } };
  });
  const around = [...wiresPass(sets, [s]), ...(questions ? [questions] : [])];
  const routes = sets.map((b) => {
    const [p, q, ends] = [exitStart(s, b.made.exit), setTakes(b), { from: cardFrameOf(s), to: b as Side, ...exitLane(sets, s, b, around) }];
    return wireRoute(p, q, ends, goneRound<Side>(p, q, ends, around, b));
  });
  const round = routes.filter((r) => r.corners);
  const laned = wireLanes(round.map((r) => r.corners!), around);
  return { sets, questions, pts: routes.map((r) => (r.corners ? roundedWay(laned[round.indexOf(r)]) : r.pts)) };
}

/** How many times two lines cross. */
function crossings(a: readonly Pt[], b: readonly Pt[]): number {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  let n = 0;
  for (let i = 1; i < a.length; i++)
    for (let j = 1; j < b.length; j++) if (side(a[i - 1], a[i], b[j - 1]) * side(a[i - 1], a[i], b[j]) < 0 && side(b[j - 1], b[j], a[i - 1]) * side(b[j - 1], b[j], a[i]) < 0) n++;
  return n;
}

describe("the lines from a step's exits to the sets it gives beside it (docs/WORKFLOWS.md, *A lane of its own*)", () => {
  const HIGHS = [[90, 90], [160, 120], [300, 90], [400, 160], [700, 100]];

  it("run apart, none on another and none through where another ends, however tall the sets", () => {
    for (const highs of HIGHS) {
      const { pts, sets } = lines("check-structures", highs);
      expect(apart(pts[0], pts[1]), String(highs)).toBeGreaterThan(9);
      expect(apart(pts[1], [setTakes(sets[0])]), String(highs)).toBeGreaterThan(PORT_PAGE_PX);
    }
  });

  it("so too down beside the card of its questions, which stands half a bond short of the sets", () => {
    expect((CARD_W + GAP - ASKED_W) / PX).toBeCloseTo(BETWEEN / PX);
    for (const highs of HIGHS) {
      const { pts, sets, questions } = lines("check-structures", highs, { asking: true });
      expect(apart(pts[0], pts[1]), String(highs)).toBeGreaterThan(7.9);
      expect(apart(pts[1], [setTakes(sets[0])]), String(highs)).toBeGreaterThan(PORT_PAGE_PX);
      for (const pt of pts.flat()) expect(pt.x > questions!.x0 && pt.x < questions!.x1 && pt.y > questions!.y0 && pt.y < questions!.y1).toBe(false);
    }
  });

  it("three of them, sets further off, and sets above their exits too", () => {
    for (const highs of [[90, 90, 90], [300, 120, 200]])
      for (const asking of [false, true]) {
        const { pts } = lines("atom-map", highs, { asking });
        for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) expect(apart(pts[a], pts[b]), `${highs} ${asking}`).toBeGreaterThan(5.9);
      }
    for (const down of [-900, -300, 200]) for (const gap of [64, 200]) expect(apart(lines("check-structures", [160, 120], { down, gap }).pts[0], lines("check-structures", [160, 120], { down, gap }).pts[1]), `${down} ${gap}`).toBeGreaterThan(9);
  });

  it("never cross, wherever a lower set stands aside of the upper", () => {
    const wrong: string[] = [];
    for (let high = 120; high <= 400; high += 40)
      for (let x = 0; x <= 200; x += 8)
        for (const [highs, aside] of [[[high, 120], [0, x]], [[high, 120, 120], [0, x, 0]], [[high, 120, 120], [0, 0, x]], [[high, 120, 120], [0, x, x]], [[high, 120, 120], [0, x, 2 * x]]] as const) {
          const { pts } = lines(highs.length === 2 ? "check-structures" : "atom-map", highs, { aside });
          for (const [a, b] of [[0, 1], [0, 2], [1, 2]]) if (pts[b] && (crossings(pts[a], pts[b]) || apart(pts[a], pts[b]) < 5.9)) wrong.push(`${highs} aside ${aside}: ${a} and ${b}`);
        }
    expect(wrong).toEqual([]);
  }, measured(6_250));

  it("stay where they are while another set is dragged past the level of its exit, or move once to another lane and stay there", () => {
    for (const held of [0, 1])
      for (const down of [-600, 0]) {
        const turns: number[] = [];
        for (let y = 700; y >= -700; y -= 2) {
          const raised = held ? [y, 0] : [0, y];
          // (where the line held turns up or down)
          const line = lines("check-structures", [160, 120], { down, raised }).pts[held];
          const x = Math.round(line[Math.floor(line.length / 2)].x / PX);
          if (x !== turns[turns.length - 1]) turns.push(x);
        }
        expect(turns.length, `${held} held, ${down}: ${turns}`).toBeLessThanOrEqual(2);
      }
  }, measured(1_250));

  it("one alone turns midway, as it did", () => {
    const s = { id: 1, kind: "check-structures" as const, x: 0, y: 0 };
    const set = { ...frameAt(CARD_W + GAP, 0, 200 * PX, 400 * PX), id: 2, made: { step: 1, exit: exitsOf(s.kind)[0].id } };
    expect(exitLane([set], s, set, [])).toEqual({});
  });
});

describe("the wires inside a Repeat (docs/WORKFLOWS.md, *Repeat*)", () => {
  it("stay inside its frame where both ends are in it, short of the names of the input they go into", () => {
    for (const kind of ["conformers", "optimise", "filter"] as const) {
      const step = { id: 2, kind, x: GAP, y: -CARD_H - 2 * GAP };
      const repeat = { id: 1, kind: "repeat" as const, x: 0, y: 0, frame: { w: CARD_W + 2 * GAP, h: 2 * CARD_H + 4 * GAP }, holds: [2] };
      const steps = [repeat, step] as unknown as WorkflowStep[];
      const frame = frameAt(0, 0, repeat.frame.w, repeat.frame.h);
      const [port] = inputsOf(kind);
      const ends = { from: cardFrameOf(repeat), to: cardFrameOf(step), ...intoNamed(step, port.id, () => 1) };
      const [p, q, around] = [stepGives(repeat), stepTakes(step, 0), steps.map(cardFrameOf)];
      const out = (pts: readonly Pt[]) => pts.filter((pt) => pt.x < frame.x0 + PX || pt.x > frame.x1 - PX || pt.y < frame.y0 || pt.y > frame.y1).length;
      const way = wireRoute(p, q, { ...ends, ...withinRepeat(steps, 1, 2) }, around).pts;
      expect(out(way), kind).toBe(0);
      expect(behindNames(way, inputBacks([step], () => 1)), kind).toEqual([]);
      if (kind !== "filter") expect(out(wireRoute(p, q, ends, around).pts), kind).toBeGreaterThan(0);
      // (one that comes from outside is not held in)
      expect(withinRepeat(steps, undefined, 2)).toEqual({});
      expect(withinRepeat(steps, 1, 1)).toEqual({});
    }
  });

  it("go through no card for being kept inside it: where they cannot be moved in clear, they run as they did", () => {
    const through: string[] = [];
    let [kept, asBefore] = [0, 0];
    const crossed = (pts: readonly Pt[], f: Side) => pts.some((pt) => pt.x > f.x0 + 1e-6 && pt.x < f.x1 - 1e-6 && pt.y > f.y0 + 1e-6 && pt.y < f.y1 - 1e-6);
    for (let x = 64; x <= 240; x += 32)
      for (let y = 24; y <= 200; y += 16)
        for (let ox = 24; ox <= 264; ox += 48)
          for (let oy = 24; oy <= 240; oy += 36) {
            const at = (id: number, kind: StepKind, x: number, y: number) => ({ id, kind, x: x * PX, y: -CARD_H - y * PX });
            const repeat = { id: 1, kind: "repeat" as const, x: 0, y: 0, frame: { w: CARD_W + 400 * PX, h: 2 * CARD_H + 400 * PX }, holds: [2, 3] };
            const [step, other] = [at(2, "optimise", x, y), at(3, "filter", ox, oy)];
            const cards = [repeat, step, other].map(cardFrameOf);
            const lap = (a: Side, b: Side) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
            if (lap(cards[1], cards[2]) || lap(cards[0], cards[1]) || lap(cards[0], cards[2])) continue;
            const ends = { from: cards[0], to: cards[1], ...intoNamed(step, inputsOf("optimise")[0].id, () => 1) };
            const [p, q] = [stepGives(repeat), stepTakes(step, 0)];
            const free = wireRoute(p, q, ends, cards).pts;
            const way = wireRoute(p, q, { ...ends, ...withinRepeat([repeat, step, other] as unknown as WorkflowStep[], 1, 2) }, cards).pts;
            if (way.length === free.length && way.every((pt, i) => Math.hypot(pt.x - free[i].x, pt.y - free[i].y) < 1e-9)) asBefore++;
            else {
              kept++;
              cards.forEach((c, i) => void (crossed(way, c) && through.push(`${["the Repeat", "its step", "another"][i]}: ${x},${y} beside ${ox},${oy}`)));
            }
          }
    expect(kept).toBeGreaterThan(100);
    expect(asBefore).toBeGreaterThan(100);
    expect([through.length, through.slice(0, 4)]).toEqual([0, []]);
  });
});
