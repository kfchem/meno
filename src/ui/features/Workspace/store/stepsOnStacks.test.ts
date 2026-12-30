/**
 * A step on something that stands in a stack (docs/PRESENTING.md, *Steps*; presenting/stepsOnStacks): molecules in 3D, or records
 * drawn flat, one of them shown at a time. The step is on the stack, whichever it shows.
 */
import { describe, expect, it } from "vitest";
import { connectStoreToDocument, createEditorStore } from ".";
import { ACS_1996 } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { thingsNamed } from "../presenting/slideSteps";
import { morphsNear, morphsOf, turnsAt } from "../presenting/morphs";
import { marksOf, pairLines } from "../presenting/stepMarks";
import { seenFor, stepsOnStacks } from "../presenting/stepsOnStacks";
import { pairsLit, stepsLit } from "../presenting/stepThings";
import { thereNow, thingsAway } from "../presenting/talk";
import { talkFadesOf } from "../presenting/talkFades";
import type { Atom, Molecule3D, SlideChange, SlideStep, Thing } from "./types";
import "../../../../testing/slidesThere";

const mol = (id: number): Thing => ({ thing: "molecule", id });
const solid = (id: number, x: number, stack?: number, spread?: true): Molecule3D =>
  ({ id, at: { x, y: 0 }, name: `m${id}`, atoms: [{ el: "C", x: 0, y: 0, z: 0 }, { el: "O", x: 1.2, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 1 }], ...(stack ? { stack: { id: stack, ...(spread ? { spread } : {}) } } : {}) }) as Molecule3D;
const atom = (id: number, x: number, record?: number, y = 0): Atom => ({ id, el: "C", x, y, r: 0.3, ...(record === undefined ? {} : { stack: { id: 7, record } }) });

/**
 * Two slides side by side: on the first molecules 1, 2 and 3 in one stack, 4 by itself, and a stack of drawings - record 0 of two
 * structures (atoms 11-12 and 13), 1 of one (21-22) and 2 of one (31); on the second nothing.
 */
function page(steps: Partial<SlideStep>[], spread?: true) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 as const });
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: [atom(11, 5, 0), atom(12, 6, 0), atom(13, 8, 0), atom(21, 6, 1), atom(22, 7, 1), atom(31, 6.5, 2)], bonds: [bond(41, 11, 12), bond(42, 21, 22)] },
    nextId: 100,
    molecules3d: [solid(1, 0, 5, spread), solid(2, 0, 5, spread), solid(3, 0, 5, spread), solid(4, -8)],
    nextMoleculeId: 5,
    slides: [
      { id: 1, x: 0, y: 0, w: 32, h: 18, steps: steps.map((s, k) => ({ id: k + 1, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...s })) },
      { id: 2, x: 50, y: 0, w: 32, h: 18 },
    ],
    nextSlideId: 3,
  }));
  const state = () => store.getState();
  const isThere = (key: string) => thereNow(state())(key);
  const named = () => (state().slides[0].steps ?? []).map((s) => s.things);
  return { doc, store, state, isThere, named };
}
const onStack = (e: ReturnType<typeof page>) => [1, 2, 3].filter((id) => e.isThere(`molecule:${id}`));
/** The structures there of the record the stack of drawings shows. */
const drawnThere = (e: ReturnType<typeof page>) => e.state().model.atoms.filter((a) => a.id !== 12 && a.id !== 22 && e.isThere(`structure:${a.id}`)).map((a) => a.id);

describe("a step on a stack of molecules in 3D", () => {
  it("brings what the stack shows at its click, and nothing of the stack before it - flipped before the talk, or in it", () => {
    const e = page([{ things: [mol(1)] }]);
    e.state().showInStack(5, 2);
    e.state().present(0);
    expect(onStack(e)).toEqual([]);
    e.state().showInStack(5, 3);
    expect(onStack(e)).toEqual([]);
    e.state().presentOn();
    expect(onStack(e)).toEqual([1, 2, 3]);
    e.state().presentBack();
    expect(onStack(e)).toEqual([]);
    expect(e.isThere("molecule:4")).toBe(true);
  });

  it("takes it away so too; and goes over to it as to one thing, the step's own length", () => {
    const e = page([{ things: [mol(1), mol(4)], motion: "out", seconds: 2 }]);
    e.state().showInStack(5, 2);
    const fades = talkFadesOf(e.store);
    e.state().present(0);
    fades.seen(0);
    fades.seen(10_000);
    expect(onStack(e)).toEqual([1, 2, 3]);
    e.state().presentOn();
    fades.seen(20_000);
    const half = fades.seen(21_000);
    // (half way of 2 s: the page with the stack, and the page with nothing of it)
    expect(half.map((m) => m.away)).toEqual([[], ["molecule:1", "molecule:2", "molecule:3", "molecule:4"]]);
    expect(half[0].share).toBeCloseTo(0.5, 6);
    expect(fades.seen(22_000)).toEqual([{ away: ["molecule:1", "molecule:2", "molecule:3", "molecule:4"], share: 1 }]);
    // (flipped then, nothing of it is seen on the way)
    e.state().showInStack(5, 3);
    expect(fades.moving).toBe(false);
  });

  it("is on the stack where another slide is shown, as any thing is", () => {
    const e = page([{ things: [mol(1)] }]);
    e.state().showInStack(5, 2);
    e.state().present(1);
    expect(thingsAway(e.state(), e.state().presenting!)).toEqual(["molecule:1", "molecule:2", "molecule:3"]);
  });

  it("makes what the stack shows another thing, and another thing what it shows", () => {
    const e = page([]);
    e.state().showInStack(5, 2);
    const step = (from: Thing, into: Thing): SlideStep => ({ id: 1, motion: "morph", things: [from], into, start: "click", seconds: 1 });
    expect(stepsOnStacks(e.state())([step(mol(1), mol(4)), step(mol(4), mol(3))])).toEqual([step(mol(2), mol(4)), step(mol(4), mol(2))]);
  });

  it("laid out as a grid, each is itself", () => {
    const e = page([{ things: [mol(1)] }], true);
    e.state().present(0);
    expect(onStack(e)).toEqual([2, 3]);
  });

  it("is lit by what the stack shows selected, selects that, and has one number, by it", () => {
    const e = page([{ things: [mol(1)] }]);
    e.state().showInStack(5, 2);
    expect(seenFor(e.state())(mol(1))).toEqual([mol(2)]);
    expect(seenFor(e.state())(mol(4))).toEqual([mol(4)]);
    e.state().selectThings(thingsNamed(e.state().slides[0].steps![0]));
    expect([...e.state().sel3d]).toEqual([2]);
    expect(stepsLit(e.state())).toEqual([1]);
    expect(marksOf(e.state(), ACS_1996, () => 1, () => 1).map((m) => m.key)).toEqual(["1-molecule:2"]);
  });

  it("stays on the stack as the one it names is deleted, and goes with the last of it, each undone at once", () => {
    const e = page([{ things: [mol(1), mol(4)] }, { things: [mol(1)], motion: "out" }]);
    e.state().deleteDrawn({ atoms: [], bonds: [] }, [1]);
    expect(e.named()).toEqual([[mol(2), mol(4)], [mol(2)]]);
    e.state().deleteDrawn({ atoms: [], bonds: [] }, [2, 3]);
    expect(e.named()).toEqual([[mol(4)]]);
    e.doc.undo();
    e.doc.undo();
    expect(e.named()).toEqual([[mol(1), mol(4)], [mol(1)]]);
  });
});

describe("a step on a stack of drawings", () => {
  it("brings the record shown, whole, whichever it is", () => {
    const e = page([{ things: [{ structure: 11 }] }]);
    e.state().showRecord(7, 1);
    e.state().present(0);
    expect(drawnThere(e)).toEqual([]);
    e.state().presentOn();
    expect(drawnThere(e)).toEqual([21]);
    e.state().presentBack();
    // (flipped in the talk)
    e.state().showRecord(7, 2);
    expect(drawnThere(e)).toEqual([]);
    e.state().presentOn();
    expect(drawnThere(e)).toEqual([31]);
  });

  it("of a record of two structures, shown, is on the one it names; of one out of sight, on both of the record shown", () => {
    const e = page([{ things: [{ structure: 11 }] }, { things: [{ structure: 13 }] }]);
    e.state().present(0);
    expect(drawnThere(e)).toEqual([]);
    e.state().presentOn();
    expect(drawnThere(e)).toEqual([11]);
    e.state().presentOn();
    expect(drawnThere(e)).toEqual([11, 13]);
    const f = page([{ things: [{ structure: 21 }] }]);
    f.state().present(0);
    expect(drawnThere(f)).toEqual([]);
    f.state().presentOn();
    expect(drawnThere(f)).toEqual([11, 13]);
    f.state().endPresenting();
    f.state().selectThings(thingsNamed(f.state().slides[0].steps![0]));
    expect([...f.state().sel.atoms].sort((a, b) => a - b)).toEqual([11, 12, 13]);
    expect(stepsLit(f.state())).toEqual([1]);
  });

  it("is there on the slide the stack lies on, whichever record is turned up, before a later slide's step brings it", () => {
    const e = page([]);
    const steps: SlideStep[] = [{ id: 1, motion: "in", things: [{ structure: 21 }], start: "click", seconds: 0.5 }];
    e.doc.edit("steps", (d) => ({ ...d, slides: d.slides!.map((s) => (s.id === 2 ? { ...s, steps } : s)) }));
    e.state().showRecord(7, 1);
    e.state().present(0);
    expect(drawnThere(e)).toEqual([21]);
    // (nor is any of those out of sight away: turning to another changes nothing of what is there)
    expect(thingsAway(e.state(), e.state().presenting!)).toEqual([]);
    e.state().showRecord(7, 2);
    expect(drawnThere(e)).toEqual([31]);
    e.state().presentAt(1);
    expect(drawnThere(e)).toEqual([]);
  });

  it("stays on the stack as its record is deleted", () => {
    const e = page([{ things: [{ structure: 11 }] }]);
    const gone = new Set([11, 12, 13]);
    e.state().deleteDrawn({ atoms: e.state().model.atoms.filter((a) => gone.has(a.id)), bonds: e.state().model.bonds.filter((b) => gone.has(b.a)) });
    expect(e.named()).toEqual([[{ structure: 21 }]]);
    e.doc.undo();
    expect(e.named()).toEqual([[{ structure: 11 }]]);
  });
});

describe("a drawing of a stack that becomes another", () => {
  const the = (structure: number): Thing => ({ structure });
  /** The page, with a structure of one atom (51) on the second slide, and how the talk comes to that slide, or a step of the first. */
  const with51 = ({ change, steps }: { change?: SlideChange; steps?: SlideStep[] }) => {
    const e = page([]);
    e.doc.edit("page", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, atom(51, 50), atom(61, -5)] }, slides: d.slides!.map((s) => (s.id === 2 ? { ...s, ...(change ? { change } : {}) } : { ...s, ...(steps ? { steps } : {}) })) }));
    return e;
  };

  it("does so as what the stack shows, whichever that is as the talk goes to the next slide", () => {
    const e = with51({ change: { pairs: [{ from: the(11), into: the(51) }] } });
    for (const [record, shown] of [[1, 21], [2, 31]] as const) {
      e.state().showRecord(7, record);
      expect(turnsAt(e.state(), 1)).toEqual([{ a: `structure:${shown}`, b: "structure:51" }]);
      expect(morphsNear(e.state(), { at: 0 }).map((m) => [m.from, m.into])).toEqual([[the(shown), the(51)]]);
      expect(pairLines(e.state(), ACS_1996).map((l) => l.things)).toEqual([[the(shown), the(51)]]);
      e.state().setSel({ atoms: new Set([shown]), bonds: new Set() });
      expect(pairsLit(e.state())).toEqual(["2-0"]);
    }
  });

  it("does so within a slide too, by a click and back, and its row and its line are of what is shown", () => {
    const e = with51({ steps: [{ id: 1, motion: "morph", things: [the(11)], into: the(61), start: "click", seconds: 1 }] });
    e.state().showRecord(7, 1);
    const set: unknown[] = [];
    const fades = talkFadesOf(e.store);
    fades.turner = { ready: () => "drawn", view: () => ({ x: 0, y: 0, zoom: 1, black: null }), setOut: (t) => void set.push(...t.map((x) => [x.a, x.b, x.is])) };
    for (const all of [morphsOf(e.state(), 0), morphsNear(e.state(), { at: 0 })]) expect(all.map((m) => [m.from, m.into])).toEqual([[the(21), the(61)]]);
    expect(pairLines(e.state(), ACS_1996).map((l) => l.things)).toEqual([[the(21), the(61)]]);
    e.state().present(0);
    fades.seen(0);
    fades.seen(1000);
    e.state().presentOn();
    fades.seen(2000);
    fades.seen(4000);
    e.state().presentBack();
    expect(set).toEqual([["structure:21", "structure:61", 1], ["structure:21", "structure:61", 0]]);
  });

  it("is paired once: paired as another record is shown, what the stack was paired with there is let go of", () => {
    const e = with51({ change: { fade: 2, pairs: [{ from: the(11), into: the(51) }] } });
    e.doc.edit("page", (d) => ({ ...d, model: { ...d.model, atoms: [...d.model.atoms, atom(52, 55)] } }));
    e.state().showRecord(7, 1);
    e.state().setSel({ atoms: new Set([21, 52]), bonds: new Set() });
    e.state().morphSelected(null);
    expect(e.state().slides[1].change).toEqual({ fade: 2, pairs: [{ from: the(21), into: the(52) }] });
  });

  it("goes over to the slide after from a copy put between, though another record of the stack was named", () => {
    const e = with51({ change: { pairs: [{ from: the(11), into: the(51) }] } });
    e.state().showRecord(7, 1);
    e.state().duplicateSlide(1);
    const [, copy, next] = e.state().slides;
    const into = copy.change!.pairs!.find((p) => "structure" in p.from && p.from.structure === 21)!.into;
    expect(next.change!.pairs).toEqual([{ from: into, into: the(51) }]);
    expect(turnsAt(e.state(), 2)).toHaveLength(1);
  });

  it("is what the slide's steps have made of the stack by then: brought by one, it goes first; taken away by one, it is on no copy", () => {
    const fade = (motion: "in" | "out"): SlideStep => ({ id: 1, motion, things: [the(11)], start: "click", seconds: 1 });
    const e = with51({ steps: [fade("in")] });
    e.state().showRecord(7, 1);
    e.state().setSel({ atoms: new Set([61, 21]), bonds: new Set() });
    e.state().morphSelected(null);
    expect(e.state().slides[0].steps![1]).toMatchObject({ motion: "morph", things: [the(21)], into: the(61) });
    const gone = with51({ steps: [fade("out")] });
    gone.state().showRecord(7, 1);
    gone.state().duplicateSlide(1);
    expect(gone.state().slides[1].change!.pairs!.map((p) => p.from)).toEqual([the(61), { thing: "molecule", id: 4 }]);
  });
});
