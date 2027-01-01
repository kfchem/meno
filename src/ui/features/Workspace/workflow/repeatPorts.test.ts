import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import { resultOf } from "./flow";
import { cardHighOf, exitsOf, inputAt, inputsOf } from "./kinds";
import { CARD_H, CARD_W, GAP, portDown, PX } from "./look";
import { addSet, addStep, connect, holdMembers, repeatAround } from "./model";
import { cardFrameOf, exitStart, frameAt } from "./place";
import { wiresDrawn, type Pt } from "./testdata/wiresDrawn";
import { behindNames } from "./wireRibbon";
import { inputBacks } from "./inputNames";

/** Molecules into one step or two, one after another, and what the last gives into one more: with a Repeat round all but that one, as *Repeat these steps* makes it. */
function repeated(inside: 1 | 2): { doc: WorkspaceDocument; repeat: NonNullable<WorkspaceDocument["steps"]>[number] } {
  let d = holdMembers(addSet(emptyWorkspaceDocument(), frameAt(-6 * GAP, 0, 3 * GAP, 2 * GAP)), 1, []);
  const ids: number[] = [];
  let from = d.sets![0].id;
  for (let k = 0; k <= inside; k++) {
    d = addStep(d, "optimise", k * (2 * CARD_W + 3 * GAP), 0);
    const id = d.steps![d.steps!.length - 1].id;
    d = connect(d, { set: from }, id, inputsOf("optimise")[0].id);
    from = resultOf(d, id, exitsOf("optimise")[0].id)!.id;
    ids.push(id);
  }
  const doc = repeatAround(d, ids.slice(0, -1));
  return { doc, repeat: doc.steps!.find((s) => s.kind === "repeat")! };
}

/** The wire of `doc` into `port` of step `id`, as the page draws it. */
const into = (doc: WorkspaceDocument, id: number, port: string): Pt[] => wiresDrawn(doc)[doc.wires!.findIndex((w) => w.to.step === id && w.to.port === port)];

describe("Repeat's ports for what its steps give (docs/WORKFLOWS.md, *Repeat*)", () => {
  it("take their wires on the card's right side, under what the card gives: none leaves the frame it runs in", () => {
    for (const inside of [1, 2] as const) {
      const { doc, repeat } = repeated(inside);
      const last = resultOf(doc, repeat.holds![inside - 1], exitsOf("optimise")[0].id)!.id;
      const both = connect(doc, { set: last }, repeat.id, "again");
      const frame = frameAt(repeat.x, repeat.y, repeat.frame!.w, repeat.frame!.h);
      const card = cardFrameOf(repeat);
      const outOf = (way: readonly Pt[]) => way.filter((p) => p.x < frame.x0 + PX || p.x > frame.x1 - PX || p.y < frame.y0 + PX || p.y > frame.y1 - PX).length;
      // (and This pass's own wire, back round to the first step's left side)
      expect(outOf(into(both, repeat.holds![0], inputsOf("optimise")[0].id)), `This pass, ${inside} inside`).toBe(0);
      for (const port of ["again", "done"]) {
        const way = into(both, repeat.id, port);
        expect(outOf(way), `${port}, ${inside} inside`).toBe(0);
        const [end, before] = [way[way.length - 1], way[way.length - 2]];
        expect(end.x, port).toBeCloseTo(card.x1, 9);
        expect(before.x, port).toBeGreaterThan(end.x);
        expect(before.y, port).toBeCloseTo(end.y, 6);
        expect(way.some((p) => p.x > card.x0 && p.x < card.x1 - 1e-9 && p.y > card.y0 && p.y < card.y1), port).toBe(false);
        expect(behindNames(way, inputBacks(both.steps!, () => 1)), port).toEqual([]);
      }
    }
  });

  it("stand as far apart from what the card gives as ports do, on a card tall enough for them all", () => {
    const { repeat } = repeated(1);
    const at = [...["out", "reached"].map((x) => exitStart(repeat, x)), ...["again", "done"].map((x) => inputAt(repeat, x))];
    at.forEach((p, k) => {
      expect(p.x - repeat.x).toBeCloseTo(CARD_W, 9);
      expect(repeat.y - p.y).toBeCloseTo(portDown(k), 9);
    });
    expect(inputAt(repeat, "in")).toEqual({ x: repeat.x, y: repeat.y - portDown(0) });
    expect(cardHighOf("repeat")).toBeGreaterThan(portDown(3) + 0.9 * (CARD_H - portDown(2)));
  });

  it("have lines of their own beside the card, none on another's and none through a name, This pass on the page or not", () => {
    for (const inside of [1, 2] as const)
      for (const opened of [false, true]) {
        const { doc: made, repeat } = repeated(inside);
        const last = resultOf(made, repeat.holds![inside - 1], exitsOf("optimise")[0].id)!.id;
        const wired = connect(made, { set: last }, repeat.id, "again");
        const doc = opened ? { ...wired, sets: wired.sets!.map((b) => (b.made?.step === repeat.id && b.made.exit === "out" ? { ...b, opened: true as const } : b)) } : wired;
        const ways = wiresDrawn(doc);
        const of = (find: (w: NonNullable<WorkspaceDocument["wires"]>[number]) => boolean) => ways[doc.wires!.findIndex(find)];
        const [pass, out] = ["out", "reached"].map((x) => of((w) => w.from.set === resultOf(doc, repeat.id, x)!.id));
        const [again, done] = ["again", "done"].map((x) => of((w) => w.to.step === repeat.id && w.to.port === x));
        const side = cardFrameOf(repeat).x1;
        // (how much of one runs up or down within 2 px of another: lines that cross meet at a point)
        const on = (a: readonly Pt[], b: readonly Pt[]) =>
          a.slice(1).reduce((sum, p, i) => sum + (Math.abs(p.x - a[i].x) < 0.1 * Math.abs(p.y - a[i].y) && b.slice(1).some((q, j) => Math.abs(q.x - p.x) < 2 * PX && Math.abs(q.x - b[j].x) < 0.1 * Math.abs(q.y - b[j].y) && Math.min(q.y, b[j].y) <= p.y && Math.max(q.y, b[j].y) >= p.y) ? Math.abs(p.y - a[i].y) : 0), 0) / PX;
        for (const [a, b] of [[pass, out], [pass, again], [pass, done], [out, again], [out, done]]) expect(on(a, b), `${inside}, ${opened}`).toBeLessThan(1);
        for (const way of [pass, out, again, done]) expect(behindNames(way, inputBacks([repeat], () => 1))).toEqual([]);
        // (none runs up or down over the card)
        expect(ways.flat().some((p) => p.x > repeat.x + PX && p.x < side - PX && p.y < repeat.y - PX && p.y > cardFrameOf(repeat).y0 + PX)).toBe(false);
      }
  });
});
