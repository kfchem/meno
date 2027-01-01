import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layoutByStructure, structureLayouts } from "../../../../lib/chem/layoutStructures";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import type { Atom, Bond } from "../../../../lib/chem/layout2d";
import { editorLayoutOptions } from "../layoutOptions";
import { FEW, RUNS_AHEAD, setAhead } from "./lettersAhead";
import { heard } from "./pressHeld";

// The letters of a chemist's labels are set before any label asks for them: a few at a time, only while the page is idle.

const letters = vi.hoisted(() => ({ asked: [] as { font: string; text: string }[][], done: [] as (() => void)[], known: new Set<string>() }));
vi.mock("./setLetters", () => ({
  isAtHand: (_: string, text: string) => letters.known.has(text),
  askLetters: (runs: { font: string; text: string }[], done: () => void) => (letters.asked.push(runs), letters.done.push(done)),
}));

let idle: { f: (left: { timeRemaining(): number }) => void; id: number }[] = [];
let ids = 0;
/** The page idle, `ms` left before its next frame. */
const idles = (ms: number) => idle.splice(0).forEach((w) => w.f({ timeRemaining: () => ms }));
const set = () => letters.done.splice(0).forEach((f) => f());
beforeEach(() => {
  idle = [];
  letters.asked = [];
  letters.done = [];
  letters.known.clear();
  vi.stubGlobal("requestIdleCallback", (f: (left: { timeRemaining(): number }) => void) => (idle.push({ f, id: ++ids }), ids));
  vi.stubGlobal("cancelIdleCallback", (id: number) => void (idle = idle.filter((w) => w.id !== id)));
});
afterEach(() => {
  heard({ type: "pointerup", buttons: 0 });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const opts = editorLayoutOptions(styleOf(DEFAULT_STYLE_CHOICE));
/** The runs `el` is drawn by at the right end of a bond, and at its left. */
const runsAt = (el: string, charge: number, x: number): string[] =>
  layoutByStructure([{ id: 1, el: "C", x: 0, y: 0 }, { id: 2, el, x, y: 0, charge }] as Atom[], [{ id: 1, a1: 0, a2: 1, order: 1, stereo: "none" }] as Bond[], opts, 40, structureLayouts(), [], false, new Map())
    .texts.flatMap((t) => (t.runs ?? [{ text: t.text }]).flatMap((r) => (r.mark ? [] : [r.text])));

describe("the letters set ahead", () => {
  it("are those the usual labels are drawn by, on either side of a bond", () => {
    for (const [el, charge] of [["O", 0], ["N", 0], ["N", 1], ["O", -1], ["S", 0], ["Cl", 0], ["F", 0], ["N", 2], ["OMe", 0], ["OTBS", 0], ["Ph", 0], ["Ac", 0], ["CF3", 0], ["SiMe3", 0], ["NMe2", 0]] as const)
      for (const x of [1.3, -1.3]) expect([el, x, runsAt(el, charge, x).filter((r) => !RUNS_AHEAD.includes(r))]).toEqual([el, x, []]);
    expect(runsAt("N", 1, 1.3)).toEqual(["N", "H", "3"]);
  });

  it("are asked for a few at a time, the next only once those are set and the page is idle again, each once, those at hand not at all", () => {
    letters.known.add("C");
    setAhead("a.woff", "Arial");
    expect(letters.asked).toHaveLength(0);
    idles(20);
    expect(letters.asked[0].map((r) => r.text)).toEqual(RUNS_AHEAD.slice(1, 1 + FEW));
    expect(letters.asked[0][0].font).toBe("a.woff");
    idles(20);
    expect(letters.asked).toHaveLength(1);
    set();
    expect(letters.asked).toHaveLength(1);
    for (let i = 0; i < RUNS_AHEAD.length; i++) {
      idles(20);
      set();
    }
    expect(letters.asked.flat().map((r) => r.text)).toEqual(RUNS_AHEAD.slice(1));
    expect(idle).toHaveLength(0);
  });

  it("wait where the page is busy: little left before its next frame, or a button held", () => {
    setAhead("a.woff", "Arial");
    idles(4);
    expect(letters.asked).toHaveLength(0);
    heard({ type: "pointerdown", buttons: 1 });
    idles(20);
    expect(letters.asked).toHaveLength(0);
    heard({ type: "pointerup", buttons: 0 });
    idles(20);
    expect(letters.asked).toHaveLength(1);
  });

  it("are not gone on with once stopped", () => {
    const stop = setAhead("a.woff", "Arial");
    idles(20);
    stop();
    set();
    idles(20);
    expect(letters.asked).toHaveLength(1);
    setAhead("a.woff", "Arial")();
    expect(idle).toHaveLength(0);
  });

  it("go by a timer where the browser tells no idle time: one that comes late says the page is busy", () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let now = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
    setAhead("a.woff", "Arial");
    now = 100;
    vi.advanceTimersByTime(60);
    expect(letters.asked).toHaveLength(0);
    now = 160;
    vi.advanceTimersByTime(60);
    expect(letters.asked).toHaveLength(1);
    clock.mockRestore();
  });
});
