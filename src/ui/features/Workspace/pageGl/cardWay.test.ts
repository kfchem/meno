import { describe, expect, it } from "vitest";
import { cardState } from "../workflow/cardState";
import { cardFace, cardLines, type CardFaceOf } from "./cardFace";
import { CardWay, stateTopOf } from "./cardWay";

const card = (over: Partial<CardFaceOf> = {}): CardFaceOf => ({ key: "step:4", x: 2, y: 3, icon: "tag", who: "Meno", summary: "Tag", state: cardState("ready", undefined, undefined, 0), selected: false, inputs: [], ...over });
const FAR = "start: 15 entries tagged, start 1 to start 5, and the others after them, each named";
const [ready, done] = [card(), card({ state: cardState("done", FAR, undefined, 0) })];
/** Each frame of a card that says `to` after `from`, till it is there: how it is drawn. */
const frames = (from: CardFaceOf, to: CardFaceOf, share = 0.1) => {
  const way = new CardWay(from);
  const out = [cardFace({ ...to, way: way.step(to, 0) ?? undefined })];
  for (let k = 0; k < 40; k++) {
    const on = way.step(to, share);
    out.push(cardFace({ ...to, way: on ?? undefined }));
    if (!on) break;
  }
  return out;
};
const strengthOf = (d: ReturnType<typeof cardFace>, words: string) => d.texts.filter((t) => t.text === words).reduce((s, t) => s + (t.opacity ?? 1), 0);

describe("a step's card that says something else", () => {
  it("is drawn as it was in the frame of the change, and as it is to be at the end", () => {
    const f = frames(ready, done);
    const [was, is] = [cardFace(ready), cardFace(done)];
    expect(f[0].heightPx).toBe(was.heightPx);
    expect(strengthOf(f[0], "Ready")).toBe(1);
    for (const l of cardLines(done).state) expect(strengthOf(f[0], l)).toBe(0);
    const plain = (d: typeof is) => ({ ...d, texts: d.texts.map((t) => ({ ...t, key: "" })), icons: d.icons.map((i) => ({ ...i, key: "" })) });
    expect(plain(f[f.length - 1])).toEqual(plain(is));
  });

  it("has its words go over and its height go with them, the same share in every frame", () => {
    const f = frames(ready, done);
    const [h0, h1] = [cardFace(ready).heightPx, cardFace(done).heightPx];
    expect(h1).toBeGreaterThan(h0);
    const [line] = cardLines(done).state;
    for (let k = 0; k <= 10; k++) {
      expect(f[k].heightPx).toBeCloseTo(h0 + ((h1 - h0) * k) / 10, 6);
      expect(strengthOf(f[k], line)).toBeCloseTo(k / 10, 6);
      expect(strengthOf(f[k], "Ready")).toBeCloseTo(1 - k / 10, 6);
      expect(f[k].icons.filter((i) => i.icon === "done").reduce((s, i) => s + (i.opacity ?? 1), 0)).toBeCloseTo(k / 10, 6);
    }
  });

  it("keeps what goes under the key it had, so that it is not drawn a second time while the new words' letters are set", () => {
    const f = frames(ready, done);
    const keyOf = (d: ReturnType<typeof cardFace>, words: string) => d.texts.find((t) => t.text === words)?.key;
    expect(keyOf(f[0], "Ready")).toBe(keyOf(cardFace(ready), "Ready"));
    expect(keyOf(f[0], cardLines(done).state[0])).toBe(keyOf(f[f.length - 1], cardLines(done).state[0]));
    for (const d of f) expect(new Set(d.texts.map((t) => t.key)).size).toBe(d.texts.length);
  });

  it("moves its state down as its setting takes a line more, and leaves a line that stays as it is", () => {
    const long = card({ summary: "Tag \u00b7 a name so long that it has a line of its own \u00b7 start" });
    const [n0, n1] = [cardLines(ready).summary.length, cardLines(long).summary.length];
    expect(n1).toBeGreaterThan(n0);
    const f = frames(ready, long);
    const yOf = (d: ReturnType<typeof cardFace>) => d.texts.find((t) => t.text === "Ready")!.y;
    const step = (yOf(f[10]) - yOf(f[0])) / 10;
    expect(step).toBeLessThan(0);
    for (let k = 1; k <= 10; k++) {
      expect(yOf(f[k]) - yOf(f[k - 1])).toBeCloseTo(step, 6);
      expect(strengthOf(f[k], "Ready")).toBe(1);
    }
    expect(stateTopOf(n1)).toBeGreaterThan(stateTopOf(n0));
  });

  it("changed again on its way, and back, it goes on from what is drawn", () => {
    const way = new CardWay(ready);
    way.step(done, 0);
    const mid = way.step(done, 0.4)!;
    const back = way.step(ready, 0)!;
    expect(back.height).toBeCloseTo(mid.height!, 9);
    expect(back.state.now).toBeCloseTo(0.6, 9);
    expect(back.state.was.map((w) => [w.of.state.text, w.strength])).toEqual([[done.state.text, 0.4]]);
    const failed = way.step(card({ state: cardState("failed", "no", undefined, 0) }), 0)!;
    expect(failed.state.now).toBe(0);
    expect(failed.state.was.map((w) => +w.strength.toFixed(6))).toEqual([0.4, 0.6]);
  });

  it("counts on at once, while it runs: its seconds, and how many of its jobs have ended", () => {
    const run = (ended: number) => card({ state: cardState("running", undefined, { ended, total: 12 }, 0) });
    expect(new CardWay(run(3)).step(run(4), 0.1)).toBeNull();
    const since = (now: number) => card({ state: cardState("running", undefined, { ended: 0, total: 1, since: 0 }, now) });
    expect(new CardWay(since(1000)).step(since(5000), 0.1)).toBeNull();
    expect(new CardWay(run(3)).step(done, 0.1)).not.toBeNull();
  });
});
