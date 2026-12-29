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

type Pt = { x: number; y: number };
/** How far apart two lines are at the nearest, in page px. */
const apart = (a: readonly Pt[], b: readonly Pt[]) => Math.min(...a.map((p) => Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))))) / PX;

/**
 * A step's card, the sets its exits give one under another beside it, `highs` px tall - the first `down` px below the card's top -, and the
 * lines to them as the page draws them; its questions under it, `asking`.
 */
function lines(kind: StepKind, highs: readonly number[], { asking = false, down = 0, gap = GAP / PX } = {}) {
  const s = addStep(emptyWorkspaceDocument(), kind, 0, 0).steps![0];
  const questions = asking ? frameAt(0, -CARD_H - ASKED_GAP, ASKED_W, askedHigh(3)) : undefined;
  let top = -down * PX;
  const sets = highs.map((h, k) => {
    const f = frameAt(CARD_W + gap * PX, top, 200 * PX, h * PX);
    top = f.y0 - 2 * BETWEEN;
    return { ...f, id: 10 + k, made: { step: s.id, exit: exitsOf(kind)[k].id } };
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
});
