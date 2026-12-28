import { describe, expect, it } from "vitest";
import type { MotionDecl } from "../../../../lib/plugins/manifest";
import { changesAfter, entrySteps, firstList, movedStop, shortestSteps, shownBy, stepMotions, stepsAmiss, stepsOf, stepsOffered, withStop, type FilmList, type StepMotion } from "./filmSteps";
import { asChosen, askOf, filmLength, fixedChosen, lengthNote, motionEntry, renderOptions, tooShort } from "./renderOptions";
import { asTaken, handOff, presetOffer, presetOptionsShown, withPresets, type PresetOffer } from "./presets";
import type { Offered } from "../../../../lib/calc/catalog";

// (made-up motions, as a plugin's manifest declares them)
const motion = (id: string, label: string, starts: StepMotion["starts"], ends: StepMotion["ends"], shortest: MotionDecl["shortest"], from = "made-up"): StepMotion => ({ id, label, starts, ends, shortest, file: `${id}.py`, from });
const arrive = motion("arrive", "Arrive: from all sides", "empty", "whole", { film: 5, loop: 7 });
const dawn = motion("dawn", "Dawn: light comes up", "dark", "whole", { film: 4 });
const shimmer = motion("shimmer", "Shimmer", "whole", "whole", { film: 3 });
const depart = motion("depart", "Depart: to all sides", "whole", "empty", { film: 4 });
const swap = motion("swap", "Swap: the one for the other", "whole", "whole", { change: 3 });
const twist = motion("twist", "Twist", "whole", "whole", { change: 2.5 }, "another");
const alone = { id: "wobble", label: "Wobble", shortest: { film: 3 }, file: "wobble.py", from: "made-up" };
const motions = [dawn, arrive, shimmer, depart, swap, twist];
const offered = stepsOffered(motions);
const list = (patch: Partial<FilmList> = {}, molecules = 3): FilmList => ({ ...firstList(molecules, offered), ...patch });
const said = (l: FilmList, loop = false) => stepsOf(l, motions, offered, loop).map((s) => `${s.motion.id} ${s.molecule}${s.next === undefined ? "" : `>${s.next}`}`);

describe("the motions that can be one of several in a film", () => {
  it("are those that say what they begin and end with, with a file for the renderer", () => {
    expect(stepMotions([...motions, alone, { id: "own", label: "The renderer's own", starts: "whole", ends: "whole" }])).toEqual(motions);
  });

  it("are none for a renderer whose interface is of a version that takes no such film: each motion is a film's own there, as before", () => {
    const plugins = [{ from: { id: "made-up" }, presets: { interface: "styling", looks: [], studios: [], motions: [arrive, swap], options: [] } }] as unknown as Offered[];
    const withInterface = (version: string) => presetOffer(asTaken(plugins, [{ id: "styling", version }])).motions;
    for (const taken of ["1.1.0", "1.12.0", "2.0.0"]) expect(stepMotions(withInterface(taken)).map((m) => m.id)).toEqual(["arrive", "swap"]);
    expect(stepMotions(withInterface("1.0.9"))).toEqual([]);
    expect(withInterface("1.0.9").map((m) => [m.id, m.label, m.file, m.shortest])).toEqual([arrive, swap].map((m) => [m.id, m.label, m.file, m.shortest]));
  });

  it("are offered where they fit: to open with, to show a molecule by, to change by, to close with - each by its label's first words", () => {
    expect(offered.opens).toEqual([{ id: "dawn", label: "Dawn" }, { id: "arrive", label: "Arrive" }]);
    expect(offered.shows).toEqual([{ id: "shimmer", label: "Shimmer" }]);
    expect(offered.closes).toEqual([{ id: "depart", label: "Depart" }]);
    // (one going and the next coming is a change too - not one that comes out of the dark, a film's beginning alone)
    expect(offered.changes).toEqual([{ id: "swap", label: "Swap" }, { id: "twist", label: "Twist" }, { id: "depart>arrive", label: "Depart, then Arrive" }]);
  });

  it("make Several a choice of Moving, after Meno's own and before theirs, only where there are some - and it can loop", () => {
    const moving = (declared: MotionDecl[]) => renderOptions("film", ["turn"], false, undefined, declared).find((o) => o.id === "motion");
    const m = moving([...motions, alone]);
    expect(m?.type === "choice" && m.choices.slice(0, 3)).toEqual([{ value: "turn", label: "Turning once round" }, { value: "several", label: "Several, one after another" }, { value: "dawn", label: "Dawn: light comes up" }]);
    const without = moving([alone]);
    expect(without?.type === "choice" && without.choices.map((c) => c.value)).toEqual(["turn", "wobble"]);
    expect(renderOptions("film", ["turn"], false, undefined, motions).find((o) => o.id === "mode")?.when?.in).toContain("several");
  });
});

describe("the list of a film's motions", () => {
  it("is first each molecule once, in order, opening and changing by the first that can - or as the last film did, where that is still offered", () => {
    expect(firstList(2, offered)).toEqual({ stops: [{ key: 0, molecule: 0, shows: "" }, { key: 1, molecule: 1, shows: "" }], opens: "dawn", change: "swap", closes: "" });
    expect(firstList(1, offered, { change: "twist", opens: "", closes: "depart" })).toMatchObject({ change: "twist", opens: "", closes: "depart" });
    expect(firstList(1, offered, { change: "gone", opens: "gone", closes: "gone" })).toMatchObject({ change: "swap", opens: "dawn", closes: "" });
  });

  it("is handed on as its motions in order: opening, each molecule shown, each change, closing", () => {
    const l = list({ closes: "depart" });
    l.stops[1].shows = "shimmer";
    expect(said(l)).toEqual(["dawn 0", "swap 0>1", "shimmer 1", "swap 1>2", "depart 2"]);
    expect(stepsOf(l, motions, offered, false)[1]).toEqual({ from: "made-up", motion: { id: "swap", file: "swap.py" }, molecule: 0, next: 1, seconds: 3 });
  });

  it("looped, opens and closes with nothing, and the last molecule becomes the first", () => {
    expect(said(list({ closes: "depart" }), true)).toEqual(["swap 0>1", "swap 1>2", "swap 2>0"]);
  });

  it("changes as every other change does, unless one says otherwise - and one molecule may go before the next comes", () => {
    const l = list({ opens: "" });
    l.stops[0].by = "twist";
    l.stops[1].by = "depart>arrive";
    expect(said(l)).toEqual(["twist 0>1", "depart 1", "arrive 2"]);
    expect(said({ ...l, change: "depart>arrive" }, true).slice(-2)).toEqual(["depart 2", "arrive 0"]);
  });

  it("holds a molecule more than once - twice running, with no change between: two motions of the one", () => {
    const l = withStop(list({ opens: "" }, 2), 1);
    expect(l.stops.map((s) => [s.key, s.molecule])).toEqual([[0, 0], [1, 1], [2, 1]]);
    l.stops[1].shows = "shimmer";
    l.stops[2].shows = "shimmer";
    expect(l.stops.map((_, i) => changesAfter(l, i, false))).toEqual([true, false, false]);
    expect(said(l)).toEqual(["swap 0>1", "shimmer 1", "shimmer 1"]);
    expect(said(l, true)).toEqual(["swap 0>1", "shimmer 1", "shimmer 1", "swap 1>0"]);
  });

  it("shows a molecule alone in a loop by the first motion there is, where none was chosen: something moves", () => {
    const l = list({}, 1);
    expect(shownBy(l, 0, false, offered)).toBe("");
    expect(shownBy(l, 0, true, offered)).toBe("shimmer");
    expect(said(l, true)).toEqual(["shimmer 0"]);
    expect(said({ ...l, opens: "" })).toEqual([]);
  });

  it("is put in another order, each molecule taking its own choices with it", () => {
    const l = list();
    l.stops[2].shows = "shimmer";
    expect(movedStop(l, 2, 0).stops.map((s) => [s.molecule, s.shows])).toEqual([[2, "shimmer"], [0, ""], [1, ""]]);
    expect(movedStop(l, 0, -1)).toBe(l);
    expect(movedStop(l, 2, 3)).toBe(l);
  });
});

describe("a film of several motions, asked for", () => {
  const l = list({ closes: "depart" }, 2);
  const steps = stepsOf(l, motions, offered, false);

  it("is as long as its motions need, together: the card's Length is bounded and raised, and a shorter ask is refused", () => {
    // (4 s, 3 s and 4 s)
    expect(shortestSteps(steps, motions)).toBe(11);
    const { length, values } = filmLength("film", { motion: "several", seconds: 8 }, motions, 2, steps);
    expect(values.seconds).toBe(11);
    expect(lengthNote(length)).toBe("Raised to 11 s, the shortest for its 3 motions");
    expect(lengthNote({ ...length, raised: false })).toBe("At least 11 s for its 3 motions");
    // (as the plugin declares its motions, whatever the ask says of them)
    const short = steps.map((s) => ({ ...s, seconds: 0.1 }));
    expect(tooShort({ kind: "film", motion: "several", seconds: 10, steps: short }, motions, 2)).toBe("This film needs at least 11 s for its 3 motions");
    expect(tooShort({ kind: "film", motion: "several", seconds: 11, steps }, motions, 2)).toBeUndefined();
    expect(tooShort({ kind: "film", motion: "several", seconds: 60 }, motions, 2)).toBe("Nothing moves in this film yet");
  });

  it("keeps the length that was chosen while a longer film raises it: shorter again, the film is no longer than was asked", () => {
    const picked = { motion: "several", mode: "once", seconds: 8 };
    const { values } = filmLength("film", picked, motions, 2, steps);
    // (looped at 11 s, raised: 8 s are still what was chosen)
    expect(asChosen({ ...values, mode: "loop" }, picked, values)).toEqual({ motion: "several", mode: "loop", seconds: 8 });
    // (a length typed is chosen; one never raised is as it was)
    expect(asChosen({ ...values, seconds: 20 }, picked, values).seconds).toBe(20);
    expect(asChosen({ ...picked, seconds: 9 }, picked, picked).seconds).toBe(9);
  });

  it("is refused with more frames than a film may have, never played faster than its motions can be read", () => {
    const many = Array.from({ length: 21 }, () => steps[1]);
    expect(shortestSteps(many, motions)).toBe(63);
    expect(stepsAmiss(many, 63, 60)).toBe("At 60 frames a second a film is 60 s at most");
    expect(stepsAmiss(many, 63, 30)).toBeUndefined();
    expect(tooShort({ kind: "film", motion: "several", seconds: 63, fps: 60, steps: many }, motions, 2)).toBe("At 60 frames a second a film is 60 s at most");
    expect(tooShort({ kind: "film", motion: "several", seconds: 63, fps: 24, steps: many }, motions, 2)).toBeUndefined();
  });

  it("shares its frames among them by what each needs: every frame one's, none left over", () => {
    expect(entrySteps(steps, 330).map((s) => s.frames)).toEqual([120, 90, 120]);
    for (const frames of [331, 400, 1799, 3600]) expect(entrySteps(steps, frames).reduce((n, s) => n + s.frames, 0)).toBe(frames);
    expect(entrySteps(steps, 330)[1]).toEqual({ from: "made-up", motion: { id: "swap", file: "swap.py" }, molecule: 0, next: 1, frames: 90 });
  });

  it("is said to the renderer as its steps and Once or Loop, never as a motion of that name; a film of one motion as before", () => {
    const ask = { ...askOf("film", { width: 1920, shape: "16:9", motion: "several", mode: "once", seconds: 11, fps: "30" }), steps };
    expect(motionEntry(ask, 330)).toEqual({ mode: "once", steps: entrySteps(steps, 330) });
    expect(motionEntry({ kind: "film", motion: "swap", mode: "loop" }, 330)).toEqual({ motion: "swap", mode: "loop" });
    expect(motionEntry({ kind: "film", motion: "turn", mode: "loop" }, 330)).toEqual({});
  });

  it("hands on every plugin its motions are of, its options shown and their values with it, and what each motion fixes is fixed", () => {
    const dust = { id: "dust", label: "Dust", type: "switch" as const, default: false, when: { id: "motion", in: ["swap"] } };
    const mist = { id: "mist", label: "Mist", type: "switch" as const, default: false, when: { id: "motion", in: ["wobble"] } };
    const from = (id: string, options: object[]) => ({ from: { id }, presets: { interface: "styling", options } }) as unknown as Offered;
    const plugins = [from("made-up", [dust, mist]), from("another", []), from("unused", [])];
    const offer: PresetOffer = { looks: [], studios: [], motions };
    const chosen = { motion: "several", motions: ["dawn", "swap", "twist"] };
    expect(presetOptionsShown(plugins, offer, chosen, {}, { motion: "several" }).map((t) => [t.from.id, t.options.map((o) => o.id)])).toEqual([["made-up", ["dust"]]]);
    const handed = handOff(plugins, offer, chosen, { "made-up": { dust: true } });
    expect(handed).toEqual([{ interface: "styling", from: "made-up", values: { dust: true } }, { interface: "styling", from: "another", values: {} }]);
    expect(withPresets({ look: "meno", mode: "once", steps: [] }, handed, "meno")).toEqual({ look: "meno", mode: "once", steps: [], presets: handed });
    const fixed = [{ id: "engine", value: "traced", why: "Light traced" }];
    expect(fixedChosen("film", { motion: "several" }, [{ ...swap, fixed }, shimmer], [], ["shimmer", "swap"])).toEqual(fixed);
    expect(fixedChosen("film", { motion: "several" }, [{ ...swap, fixed }, shimmer], [], ["shimmer"])).toBeUndefined();
  });
});
