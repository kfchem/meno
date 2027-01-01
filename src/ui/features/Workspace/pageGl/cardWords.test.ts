import { describe, expect, it } from "vitest";
import { EASE_LEAVE, eased, easeOut, evenly } from "../../../theme/motion";
import { alikeLetters, CardWords, toldApart, WAIT_MOST_MS, WORDS_MS } from "./cardWords";
import { cardLayout, clampScroll, type CardBlock } from "./conversationCard";

// A conversation's words told from what they were, frame by frame: each step a 60th of a second, letters set when the test says.

const STEP = 1000 / 60;
const VIEW = 300;
const q = (text: string): CardBlock => ({ kind: "question", text });
const r = (text: string, gap?: number): CardBlock => ({ kind: "reply", spans: [{ text }], ...(gap == null ? {} : { gap }) });
const note = (text = "Talking…"): CardBlock => ({ kind: "note", text });

/** A card of `blocks`, there at once; and what each frame of it draws. */
function card(blocks: CardBlock[]) {
  const words = new CardWords("c");
  let now = 1000;
  let layout = cardLayout(blocks);
  let offset = clampScroll(Infinity, layout.height, VIEW);
  let glide = { from: offset, to: offset, start: now };
  let set = true;
  words.to(layout, now, { atOnce: true, target: offset, view: VIEW, said: true });
  const look = () => {
    offset = glide.from + (glide.to - glide.from) * evenly((now - glide.start) / WORDS_MS);
    const w = words.window(now, offset, VIEW);
    return { ...w, of: (text: string) => w.lines.filter((l) => l.runs.map((x) => x.text).join("") === text && l.strength > 0), words: w.lines.filter((l) => l.strength > 0).map((l) => l.runs.map((x) => x.text).join("")) };
  };
  look();
  return {
    words,
    look,
    letters: (on: boolean) => void (set = on),
    say: (next: CardBlock[]) => {
      layout = cardLayout(next);
      const target = clampScroll(Infinity, layout.height, VIEW);
      words.step(now, STEP, () => set);
      const empty = words.to(layout, now, { atOnce: false, target, view: VIEW, said: true });
      glide = empty ? { from: target, to: target, start: now } : { from: offset, to: target, start: now };
      return look();
    },
    frame: () => {
      now += STEP;
      words.step(now, STEP, () => set);
      return look();
    },
  };
}
const last = <T,>(of: readonly T[]): T => of[of.length - 1];
const frames = (c: ReturnType<typeof card>, n: number) => Array.from({ length: n }, () => c.frame());
const at = (n: number) => evenly((n * STEP) / WORDS_MS);
const going = (n: number) => 1 - eased(EASE_LEAVE, (n * STEP) / WORDS_MS);

describe("what is said comes with its words, eased in", () => {
  it("draws a question's ground as strong as its words in every frame, from nothing to all in 160 ms; the ground never without them", () => {
    const c = card([]);
    c.letters(false);
    const first = c.say([q("What is this?"), note()]);
    expect([first.boxes[0].strength, first.lines.map((l) => l.strength)]).toEqual([0, [0, 0]]);
    // (its letters not set: nothing of it is drawn, however many frames go by)
    for (const f of frames(c, 3)) expect([f.boxes[0].strength, ...f.lines.map((l) => l.strength)]).toEqual([0, 0, 0]);
    c.letters(true);
    const on = frames(c, 11);
    on.forEach((f, i) => {
      expect(f.boxes[0].strength).toBeCloseTo(at(i + 1), 9);
      expect(f.of("What is this?")[0].strength).toBe(f.boxes[0].strength);
      expect(f.of("Talking…")[0].strength).toBe(f.boxes[0].strength);
    });
    expect([on[8].boxes[0].strength < 1, on[9].boxes[0].strength]).toEqual([true, 1]);
    expect(c.words.moving(1e9)).toBe(false);
  });

  it("lets a reply take the place of the word that it is on its way: one goes as the other comes, and what was said before is not touched", () => {
    const c = card([q("What is this?"), note()]);
    const [was] = c.look().of("What is this?");
    c.say([q("What is this?"), r("Ethanol, an alcohol.")]);
    for (const [i, f] of frames(c, 9).entries()) {
      expect(f.of("Ethanol, an alcohol.")[0].strength).toBeCloseTo(at(i + 1), 9);
      expect(f.of("Talking…")[0].strength).toBeCloseTo(going(i + 1), 9);
      expect(f.of("What is this?")).toEqual([was]);
    }
    expect(c.frame().words).toEqual(["What is this?", "Ethanol, an alcohol."]);
  });

  it("does not wait for ever for letters that never come", () => {
    const c = card([]);
    c.letters(false);
    c.say([q("Hi")]);
    const n = Math.ceil(WAIT_MOST_MS / STEP) + 14;
    expect(last(frames(c, n)).boxes[0].strength).toBe(1);
  });
});

describe("a reply that comes in pieces", () => {
  it("keeps the letters of a line that grows as they are drawn - the same words, in their place, whole - and the new ones come after them", () => {
    const c = card([q("Go on."), r("The first rep"), note()]);
    const [{ id: _, ...was }] = c.look().of("The first rep");
    c.say([q("Go on."), r("The first reply is"), note()]);
    for (const [i, f] of frames(c, 9).entries()) {
      expect(f.of("The first rep")).toEqual([expect.objectContaining(was)]);
      const [more] = f.of("ly is");
      expect(more.strength).toBeCloseTo(at(i + 1), 9);
      expect(more.x).toBeCloseTo(was.x + was.width, 6);
    }
    // (then the line is one again, in the frame after the last)
    const whole = c.frame();
    expect(whole.words).toEqual(["Go on.", "The first reply is", "Talking…"]);
    expect(whole.of("The first reply is")[0].x).toBe(was.x);
  });

  it("goes over from the pieces to the whole line only once that has its letters", () => {
    const c = card([r("The first rep")]);
    c.say([r("The first reply is")]);
    c.frame();
    c.letters(false);
    expect(last(frames(c, 12)).words).toEqual(["The first rep", "ly is"]);
    c.letters(true);
    expect(c.frame().words).toEqual(["The first reply is"]);
  });

  it("cuts a line whose last word goes on in the next: what stays of it stays, what stood there till its letters were set is whole till then", () => {
    const c = card([r("one two thr")]);
    c.letters(false);
    c.say([r("one two four")]);
    expect(c.frame().words).toEqual(["one two thr"]);
    c.letters(true);
    const f = c.frame();
    expect(f.of("one two ")[0].strength).toBe(1);
    expect([f.of("thr")[0].strength, f.of("four")[0].strength]).toEqual([expect.closeTo(easeOut(1 - STEP / WORDS_MS), 9), expect.closeTo(easeOut(STEP / WORDS_MS), 9)]);
    expect(last(frames(c, 12)).words).toEqual(["one two four"]);
  });

  it("holds still, in a full card, what stands at its foot, and never fades its last line for what comes under it", () => {
    const many = Array.from({ length: 30 }, (_, k) => r(`line ${k}`, 0));
    const c = card([...many, note()]);
    const [was] = c.look().of("Talking…");
    c.say([...many, r("line 30", 0), r("line 31", 0), note()]);
    for (const f of [c.look(), ...frames(c, 11)]) {
      expect(f.of("Talking…")[0].y).toBeCloseTo(was.y, 6);
      expect([f.later, f.of("line 29")[0].strength]).toEqual([false, 1]);
    }
    // (and one line fewer - the turn done: the lines above it come down a line in steps, not at once)
    const before = c.look().of("line 31")[0].y;
    c.say([...many, r("line 30", 0), r("line 31", 0)]);
    const down = [before, ...frames(c, 11).map((f) => f.of("line 31")[0].y)];
    expect(last(down) - before).toBeCloseTo(26, 6);
    down.slice(1).forEach((y, i) => expect(Math.abs(y - down[i])).toBeLessThan(0.45 * 26));
  });

  it("goes up as one where its first lines are left off for its latest", () => {
    const line = (k: number) => r(`line ${k}`, 0);
    const c = card([r("…"), ...Array.from({ length: 10 }, (_, k) => line(k)), note()]);
    const y0 = c.look().of("line 5")[0].y;
    c.say([r("…"), ...Array.from({ length: 10 }, (_, k) => line(k + 3)), note()]);
    expect(c.look().of("line 5")[0].y).toBeCloseTo(y0, 6);
    const end = last(frames(c, 11));
    expect(end.of("line 5")[0].y).toBeCloseTo(y0 - 3 * 19, 6);
    expect(end.words).not.toContain("line 0");
  });
});

describe("what is no more goes where it stood", () => {
  it("fades all of a cleared card in its place, over 160 ms, as gentle out of the start as into the end - scrolled or not", () => {
    for (const n of [2, 40]) {
      const c = card(Array.from({ length: n }, (_, k) => (k % 2 ? r(`reply ${k}`) : q(`question ${k}`))));
      const was = c.look();
      was.lines.forEach((l) => c.words.saw(l.id, 1));
      was.boxes.forEach((b) => c.words.saw(b.id, 1));
      c.say([]);
      for (const [i, f] of frames(c, 9).entries()) {
        expect(f.lines.map((l) => [l.y, l.x])).toEqual(was.lines.map((l) => [l.y, l.x]));
        f.lines.forEach((l) => expect(l.strength).toBeCloseTo(going(i + 1), 9));
        expect(f.boxes.map((b) => [b.y, b.w])).toEqual(was.boxes.map((b) => [b.y, b.w]));
        f.boxes.forEach((b) => expect(b.strength).toBeCloseTo(going(i + 1), 9));
      }
      expect([c.frame().lines, c.look().boxes]).toEqual([[], []]);
    }
  });

  it("goes on from what is drawn where more changes in the middle of it", () => {
    const c = card([q("One"), note()]);
    c.say([q("One"), r("Two")]);
    const [a, b] = [last(frames(c, 3)), c.say([])];
    expect(b.of("Two")[0].strength).toBeCloseTo(a.of("Two")[0].strength, 9);
    expect(b.of("Talking…")[0].strength).toBeCloseTo(a.of("Talking…")[0].strength, 9);
    expect(last(frames(c, 11)).words).toEqual([]);
  });

  it("the changes' chips come and go as one with their words, and take no press going", () => {
    const c = card([r("Done.")]);
    c.say([r("Done."), { kind: "changes" }]);
    const f = c.frame();
    expect(f.chips.map((k) => [k.does, k.gone, k.strength])).toEqual([["keep", undefined, expect.closeTo(at(1), 9)], ["discard", undefined, expect.closeTo(at(1), 9)]]);
    frames(c, 12);
    c.say([r("Done.")]);
    expect(c.frame().chips.map((k) => [k.does, k.gone, k.strength])).toEqual([["keep", true, expect.closeTo(going(1), 9)], ["discard", true, expect.closeTo(going(1), 9)]]);
  });
});

describe("what was told from what is", () => {
  it("finds the blocks that are the same by their ends, then by those there once, and takes the rest in turn", () => {
    const told = (a: string, b: string) => toldApart(a.length, b.length, (x, y) => a[x] === b[y], (of, i) => (of === "was" ? a : b)[i], () => true).from;
    expect(told("abc", "abc")).toEqual([0, 1, 2]);
    expect(told("abz", "abcdz")).toEqual([0, 1, -1, -1, 2]);
    expect(told("aBCDEz", "aDEFGz")).toEqual([0, 3, 4, -1, -1, 5]);
    expect(told("aXz", "aYz")).toEqual([0, 1, 2]);
    expect(told("ab", "")).toEqual([]);
  });

  it("counts the letters two lines begin with alike: by colour and face too, no character cut in two", () => {
    const run = (text: string, more = {}) => ({ text, color: "#000", ...more });
    expect(alikeLetters([run("The first rep")], [run("The first reply")])).toBe(13);
    expect(alikeLetters([run("a "), run("b", { mono: true })], [run("a b")])).toBe(2);
    expect(alikeLetters([run("\ud83d\ude00")], [run("\ud83d\ude01")])).toBe(0);
  });
});
