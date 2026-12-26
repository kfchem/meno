import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument } from "../document";
import { addStep } from "./model";
import { setsOnPage, unseenSets } from "./onPage";
import { madeByRun, ranBy, shownAfterRun, untouchedSince, type PageNow } from "./runShown";
import { createWorkspaceDocument } from "../document";
import { editFromMenu, watchEditMenu, type EditCommand } from "../../../../lib/doc/editMenu";
import { actsSoFar, chosenFromMenu, heard, pressHeld, typing } from "../components/pressHeld";
import { heldByRepeats } from "./flow";
import { askedFrame, cardFrameOf } from "./place";

const view = { x0: 0, x1: 800, y0: -600, y1: 0 };

describe("what the end of Run all shows", () => {
  it("is how far the sets its steps made reach on the page: those of the steps run, none held", () => {
    const one = addStep(emptyWorkspaceDocument(), "optimise", 0, 0);
    const two = addStep(one, "optimise", 2000, -1500);
    const [a, b] = two.steps!.map((s) => s.id);
    const of = (id: number) => setsOnPage(two, (two.sets ?? []).filter((x) => x.made?.step === id));
    expect(of(a).length).toBeGreaterThan(0);
    const box = madeByRun(two, [b])!;
    for (const x of of(b)) expect([box.x0 <= x.x0, box.x1 >= x.x1, box.y0 <= x.y0, box.y1 >= x.y1]).toEqual([true, true, true, true]);
    // (the first step's sets, not run, left out: the box no further left than the second's)
    expect(box.x0).toBe(Math.min(...of(b).map((x) => x.x0)));
    // (a set held - wired on, drawn nowhere - not counted: the first's result set wired into the second, its box the first's other sets' alone, or none)
    const kept = (two.sets ?? []).find((x) => x.made?.step === a && x.made.exit === "out")!;
    const wired = { ...two, wires: [{ id: 99, from: { set: kept.id }, to: { step: b, port: "in" } }] } as typeof two;
    expect(unseenSets(wired).has(kept.id)).toBe(true);
    const rest = setsOnPage(wired, (wired.sets ?? []).filter((x) => x.made?.step === a));
    expect(rest.some((x) => x.id === kept.id)).toBe(false);
    const without = madeByRun(wired, [a]);
    expect(without === null || without.x1 <= Math.max(...rest.map((x) => x.x1))).toBe(true);
    expect(madeByRun(wired, [a])).not.toEqual(madeByRun(two, [a]));
    expect(madeByRun(two, [])).toBeNull();
  });

  it("keeps a step that still asks in sight with what the run made, where the view takes both in at its scale - else the questions, never zooming out from them", () => {
    const base = addStep(emptyWorkspaceDocument(), "stereoisomers", 0, 0);
    const id = base.steps![0].id;
    const asked = [{ key: "q", kind: "stereo" as const, row: "r", said: "", atoms: [], bonds: [], choices: ["C", "N"] }];
    const ran = { ...base, steps: base.steps!.map((s) => ({ ...s, options: { ...s.options, open: "ask" }, ran: { at: 1, asked } })) } as unknown as typeof base;
    const card = cardFrameOf(ran.steps![0]);
    const [questions] = askedFrame(ran.steps![0]);
    expect(questions).toBeDefined();
    // (the result put far below the card, as a second run puts it)
    const far = (by: number) => ({ ...ran, sets: ran.sets!.map((b) => ({ ...b, y0: b.y0 - by, y1: b.y1 - by })) }) as typeof ran;
    const made = (d: typeof ran) => madeByRun(d, [id])!;
    const seen = (w: number, h: number) => ({ x0: 0, x1: w, y0: -h, y1: 0 });
    const near = far(100);
    const both = shownAfterRun(near, [id], seen(5000, 5000), 10)!;
    expect(both).toEqual({ x0: Math.min(card.x0, questions.x0, made(near).x0), x1: Math.max(card.x1, questions.x1, made(near).x1), y0: Math.min(questions.y0, made(near).y0), y1: Math.max(card.y1, made(near).y1) });
    // (too far apart for the view: the card and its questions alone - and a view too small for those stays)
    const cardsHigh = card.y1 - questions.y0;
    const apart = far(5000);
    expect(shownAfterRun(apart, [id], seen(5000, cardsHigh + 30), 10)).toEqual({ x0: card.x0, x1: Math.max(card.x1, questions.x1), y0: questions.y0, y1: card.y1 });
    expect(shownAfterRun(apart, [id], seen(5000, cardsHigh + 10), 10)).toBeNull();
    // (a step that asks nothing, or answered: what was made, however far)
    const answered = { ...apart, steps: apart.steps!.map((s) => ({ ...s, answers: { q: { choice: "C", at: 2 } } })) } as typeof ran;
    expect(shownAfterRun(answered, [id], seen(100, 100), 10)).toEqual(made(apart));
    // (one that asks, but was not run: not this run's)
    expect(shownAfterRun(apart, [], seen(5000, 5000), 10)).toBeNull();
  });

  it("moves the view only where the chemist has done nothing on the page since the press", () => {
    const sel = { atoms: new Set<number>() };
    const began: PageNow = { view, acts: 4, selected: [sel], tab: true, held: false, typing: false };
    // (nothing done: it eases there)
    expect(untouchedSince(began, { ...began, view: { ...view } })).toBe(true);
    // (an edit, a menu, a card opened, a press anywhere: a press counted - the view stays)
    expect(untouchedSince(began, { ...began, acts: 5 })).toBe(false);
    // (a key in a text being written: counted, and the text still has the keys - the view stays)
    expect(untouchedSince(began, { ...began, acts: 6, typing: true })).toBe(false);
    expect(untouchedSince(began, { ...began, typing: true })).toBe(false);
    // (what is selected changed)
    expect(untouchedSince(began, { ...began, selected: [{ atoms: new Set([1]) }] })).toBe(false);
    // (the view moved: a wheel, a pinch, a column opened)
    expect(untouchedSince(began, { ...began, view: { ...view, x0: 40, x1: 840 } })).toBe(false);
    expect(untouchedSince(began, { ...began, view: { x0: -400, x1: 1200, y0: -1200, y1: 0 } })).toBe(false);
    // (another tab shown, or a press held as it ends)
    expect(untouchedSince(began, { ...began, tab: false })).toBe(false);
    expect(untouchedSince(began, { ...began, held: true })).toBe(false);
    expect(untouchedSince({ ...began, view: null }, began)).toBe(false);
  });

  it("counts every press and key in the window, never a let-go, and knows a text being written", () => {
    const at = actsSoFar();
    heard({ type: "pointerdown", buttons: 1 });
    expect(pressHeld()).toBe(true);
    heard({ type: "pointerup", buttons: 0 });
    heard({ type: "keydown" });
    expect(actsSoFar() - at).toBe(2);
    expect(pressHeld()).toBe(false);
    expect(typing({ tagName: "INPUT" } as Element)).toBe(true);
    expect(typing({ tagName: "TEXTAREA" } as Element)).toBe(true);
    expect(typing({ tagName: "DIV", isContentEditable: true } as unknown as Element)).toBe(true);
    expect(typing({ tagName: "CANVAS", isContentEditable: false } as unknown as Element)).toBe(false);
    expect(typing(null)).toBe(false);
  });

  it("takes in the sets of the steps a Repeat holds, as it runs them - Run all naming the Repeat alone", () => {
    const one = addStep(emptyWorkspaceDocument(), "optimise", 0, 0);
    const held = one.steps![0].id;
    const doc = { ...one, steps: [...one.steps!, { id: 900, kind: "repeat", x: -100, y: 100, by: "meno", frame: { w: 600, h: 400 }, holds: [held] }] } as typeof one;
    // (what Run all and Run from here name: the Repeat, not the step it holds - flow `heldByRepeats`)
    expect(heldByRepeats(doc, [held])).toEqual([900]);
    expect(madeByRun(doc, [900])).toBeNull();
    const ran = ranBy(doc, [900]);
    expect(ran).toContain(held);
    const sets = setsOnPage(doc, (doc.sets ?? []).filter((x) => x.made?.step === held));
    expect(sets.length).toBeGreaterThan(0);
    expect(madeByRun(doc, ran)).toEqual(madeByRun(doc, [held]));
  });

  it("is one rule for Run, Run from here and Run all: each a run of its steps and those before it it runs first", () => {
    const one = addStep(emptyWorkspaceDocument(), "optimise", 0, 0);
    const [a] = one.steps!.map((s) => s.id);
    expect(ranBy(one, [a])).toEqual([a]);
    expect(madeByRun(one, ranBy(one, [a]))).toEqual(madeByRun(one, [a]));
  });

  it("stays after an Undo or a Paste chosen from the app's own menu bar during a run, and goes where only the run edited, whatever its edits are called", () => {
    const view0 = { x0: 0, x1: 800, y0: -600, y1: 0 };
    const page = (): PageNow => ({ view: view0, acts: actsSoFar(), selected: [], tab: true, held: false, typing: false });
    const doc = createWorkspaceDocument();
    const step = (label: string) => doc.edit(label, (d) => ({ ...d, nextMolecule3dId: (d.nextMolecule3dId ?? 1) + 1 }));
    step("add text");
    // (the menu bar's Undo, by its own path: the event it sends the page, then the document's step, told as chosen - App, lib/doc/editMenu)
    let send: ((e: { payload: unknown }) => void) | undefined;
    const hear = ((_: string, h: (e: { payload: unknown }) => void) => {
      send = h;
      return Promise.resolve(() => {});
    }) as unknown as Parameters<typeof watchEditMenu>[1];
    watchEditMenu((command: EditCommand) => void editFromMenu(command, { active: null, doc, field: () => false, chosen: chosenFromMenu }), hear);
    let began = page();
    step("a pass refined");
    send!({ payload: "undo" });
    step("its results laid out");
    expect(untouchedSince(began, page())).toBe(false);
    // (the menu bar's Paste: the web view's own paste, heard by the window)
    began = page();
    heard({ type: "paste" });
    expect(untouchedSince(began, page())).toBe(false);
    // (nothing done by the chemist: the run's own edits alone, under labels of any kind - the view goes)
    began = page();
    step("a pass refined");
    step("its results laid out");
    expect(untouchedSince(began, page())).toBe(true);
  });
});
