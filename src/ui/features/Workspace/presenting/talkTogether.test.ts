/** Starting materials that become one product together in a talk (docs/PRESENTING.md, *One thing becoming another*): how they are paired with it, by hand and at once; what the page, the list and a file have of them; and the talk, on and back. */
import { describe, expect, it, vi } from "vitest";
import { laidApart } from "../../../../test/laidApart";
import { ACS_1996 } from "../../../../lib/chem/style";
import { createWorkspaceDocument, type WorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { ArrowAtomMap, Model, Slide, SlideStep, Thing } from "../store/types";
import { atomsShared } from "../utils/atomsShared";
import { signatureOf } from "../utils/drawnLink";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { morphsNear, morphsOf, structuresOfPair, turnsAt } from "./morphs";
import { morphOffered } from "./pairs";
import { addSlideStep, slideReplaced, slideStepsRead } from "./slideSteps";
import { pairLines } from "./stepMarks";
import { boxOf } from "./slides";
import { talkFadesOf } from "./talkFades";
import type { Turning } from "./talkMotion";
import "../../../../testing/slidesThere";

vi.mock("../components/pictureTextures", () => ({ playFilm: () => {}, restartFilm: () => {}, filmPlaying: () => null }));

const the = (m: Model): Thing => ({ structure: m.atoms[0].id });
const key = (m: Model) => `structure:${Math.min(...m.atoms.map((a) => a.id))}`;
const [W, NEXT] = [80, 100];

/** A page of slides side by side, on each the structures of these SMILES, from its left; `more` of the document; `wide`, how much wider the slides are. */
function talk(on: string[][], more: (at: Model[][]) => Partial<WorkspaceDocument> = () => ({}), wide = 1) {
  const flat = laidApart(...on.flat());
  let n = 0;
  const at = on.map((of, k) => {
    const its = of.map(() => flat[n++]);
    const left = Math.min(0, ...its.slice(0, 1).flatMap((m) => m.atoms.map((a) => a.x)));
    const from = its.length ? Math.min(...its[0].atoms.map((a) => a.x)) : left;
    return its.map((m): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x - from + wide * (k * NEXT - W / 2) + 2 })) }));
  });
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const all = at.flat();
  doc.edit("page", (d) => ({
    ...d,
    model: { atoms: all.flatMap((m) => m.atoms), bonds: all.flatMap((m) => m.bonds) },
    nextId: 1 + Math.max(...all.flatMap((m) => [...m.atoms, ...m.bonds].map((x) => x.id))),
    slides: on.map((_, k): Slide => ({ id: k + 1, x: wide * k * NEXT, y: 0, w: wide * W, h: 45 })),
    nextSlideId: 9,
    ...more(at),
  }));
  const s = () => store.getState();
  const choose = (...of: Model[]) => s().setSel({ atoms: new Set(of.map((m) => m.atoms[0].id)), bonds: new Set() });
  /** *Morph into* with one alone, and the press on what it becomes. */
  const into = (one: Model, other: Model) => {
    choose(one);
    s().morphSelected(null);
    s().morphInto(the(other), null);
  };
  const pairs = () => (s().slides[1]?.change?.pairs ?? []).map((p) => [p.from, p.into]);
  const steps = () => (s().slides[0].steps ?? []).map((x) => [x.motion, x.things, x.into]);
  return { doc, store, s, at, choose, into, pairs, steps, undos: () => doc.history().undoDepth };
}
const [DIENE, ACRYLATE, ADDUCT] = ["C=CC=C", "C=CC(=O)OC", "COC(=O)C1CCC=CC1"];

describe("two starting materials sent into one product", () => {
  it("on the next slide, one after the other: both become it, one step to undo each; one taken away leaves the other", () => {
    const e = talk([[DIENE, ACRYLATE], [ADDUCT]]);
    const [[diene, acrylate], [adduct]] = e.at;
    e.into(diene, adduct);
    const was = e.undos();
    e.into(acrylate, adduct);
    expect(e.undos()).toBe(was + 1);
    expect(e.pairs()).toEqual([[the(diene), the(adduct)], [the(acrylate), the(adduct)]]);
    // (one line each on the page, and one morph of the talk)
    expect(pairLines(e.s(), ACS_1996).map((l) => l.things)).toEqual(e.pairs());
    expect(turnsAt(e.s(), 1)).toEqual([{ a: `${key(diene)}+${key(acrylate)}`, b: key(adduct) }]);
    e.doc.undo();
    expect(e.pairs()).toEqual([[the(diene), the(adduct)]]);
    e.doc.redo();
    e.s().removeSlidePair(2, 0);
    expect(e.pairs()).toEqual([[the(acrylate), the(adduct)]]);
    expect(turnsAt(e.s(), 1)).toEqual([{ a: key(acrylate), b: key(adduct) }]);
  });

  it("on their own slide, by one step of it: the second joins the first's; taken off it, the first is left; and the two are not turned round", () => {
    const e = talk([[DIENE, ACRYLATE, ADDUCT]]);
    const [[diene, acrylate, adduct]] = e.at;
    e.into(acrylate, adduct);
    e.into(diene, adduct);
    expect(e.steps()).toEqual([["morph", [the(acrylate), the(diene)], the(adduct)]]);
    expect(pairLines(e.s(), ACS_1996).map((l) => [l.key, l.things])).toEqual([["step-1", [the(acrylate), the(adduct)]], ["step-1-1", [the(diene), the(adduct)]]]);
    const was = e.undos();
    e.s().swapMorph(1);
    expect(e.undos()).toBe(was);
    e.s().leaveMorph(1, the(acrylate));
    expect(e.steps()).toEqual([["morph", [the(diene)], the(adduct)]]);
    // (the last of them goes with the step alone)
    e.s().leaveMorph(1, the(diene));
    expect(e.steps()).toHaveLength(1);
    e.doc.undo();
    expect(e.steps()[0][1]).toEqual([the(acrylate), the(diene)]);
  });

  it("only structures into a structure: words sent into the product take the place of what became it, and a structure theirs", () => {
    const words = (slide: number) => [{ id: 1, text: "adduct", x: 100 * (slide - 1), y: 15 }] as never;
    const e = talk([[DIENE], [ADDUCT]], () => ({ captions: words(1), nextCaptionId: 2 }));
    const [[diene], [adduct]] = e.at;
    e.into(diene, adduct);
    e.s().setSel({ atoms: new Set(), bonds: new Set() });
    e.s().selectCaptions([1]);
    e.s().morphSelected(null);
    e.s().morphInto(the(adduct), null);
    expect(e.pairs()).toEqual([[{ thing: "caption", id: 1 }, the(adduct)]]);
    e.s().selectCaptions([]);
    e.into(diene, adduct);
    expect(e.pairs()).toEqual([[the(diene), the(adduct)]]);
    expect(addSlideStep(e.doc.getState(), 1, { motion: "morph", things: [the(diene), { thing: "caption", id: 1 }], into: the(adduct) })).toBe(e.doc.getState());
  });
});

describe("several chosen at once", () => {
  it("two of a slide and one of the next go into it both, in one step to undo; what has no part in it is not paired", () => {
    const e = talk([[DIENE, ACRYLATE, "[Na+]"], [ADDUCT]]);
    const [[diene, acrylate, sodium], [adduct]] = e.at;
    const was = e.undos();
    e.choose(diene, acrylate, adduct);
    e.s().morphSelected(null);
    expect([e.pairs(), e.undos()]).toEqual([[[the(diene), the(adduct)], [the(acrylate), the(adduct)]], was + 1]);
    e.doc.undo();
    e.choose(diene, sodium, acrylate, adduct);
    e.s().morphSelected(null);
    expect(e.pairs()).toEqual([[the(diene), the(adduct)], [the(acrylate), the(adduct)]]);
  });

  it("two halves of a chain too long to be matched at once here go into the whole of it by their atoms", () => {
    const chain = (n: number, end: string) => `${"N[C@@H](C)C(=O)".repeat(n)}${end}`;
    const e = talk([[chain(13, "O"), chain(13, "OC")], [chain(26, "OC")]], undefined, 4);
    const [[acid, amine], [whole]] = e.at;
    e.choose(acid, amine, whole);
    e.s().morphSelected(null);
    expect(e.pairs()).toEqual([[the(acid), the(whole)], [the(amine), the(whole)]]);
  });

  it("two that make up one of several of the next slide go to it, and the rest one to one", () => {
    // (an acid and an anhydride make the ester; toluene is still itself; the acetic acid that leaves is nobody's)
    const e = talk([["Cc1ccccc1", "OC(=O)c1ccccc1O", "CC(=O)OC(C)=O"], ["CC(=O)O", "OC(=O)c1ccccc1OC(C)=O", "Cc1ccccc1"]]);
    const [[toluene, acid, anhydride], [acetic, aspirin, same]] = e.at;
    e.choose(...e.at.flat());
    e.s().morphSelected(null);
    expect(e.pairs()).toEqual([[the(acid), the(aspirin)], [the(anhydride), the(aspirin)], [the(toluene), the(same)]]);
    expect(e.pairs().some(([, into]) => JSON.stringify(into) === JSON.stringify(the(acetic)))).toBe(false);
  });

  it("two that each have their own on the next slide go one to one, though the two have the atoms of either", () => {
    const e = talk([["c1ccccc1", "CCO"], ["Cc1ccccc1", "CC=O"]]);
    const [[benzene, ethanol], [toluene, aldehyde]] = e.at;
    e.choose(...e.at.flat());
    e.s().morphSelected(null);
    expect(e.pairs()).toEqual([[the(benzene), the(toluene)], [the(ethanol), the(aldehyde)]]);
  });

  it("three on one slide, one of them the others together: they go into it, wherever it lies; three of which none is so, none", () => {
    const e = talk([[ADDUCT, DIENE, ACRYLATE]]);
    const [[adduct, diene, acrylate]] = e.at;
    e.choose(diene, adduct, acrylate);
    expect(morphOffered(e.s(), null)).toMatchObject({ pairs: [{ into: the(adduct) }, { into: the(adduct) }] });
    e.s().morphSelected(null);
    expect(e.steps()).toEqual([["morph", [the(diene), the(acrylate)], the(adduct)]]);
    const other = talk([["CCO", "CCC", "c1ccccc1"]]);
    other.choose(...other.at[0]);
    expect(morphOffered(other.s(), null)).toBeNull();
  });
});

describe("what is kept of them", () => {
  const both = () => {
    const e = talk([[DIENE, ACRYLATE, ADDUCT], [ADDUCT]]);
    const [[diene, acrylate, adduct], [next]] = e.at;
    for (const m of [diene, acrylate]) e.into(m, adduct);
    for (const m of [diene, acrylate]) e.into(m, next);
    return e;
  };

  it("a file has them all, and a talk opened from it the same", () => {
    const e = both();
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    store.getState().openWorkspace(readWorkspace(workspaceText(e.s()))!, true);
    const st = store.getState();
    expect(st.slides[0].steps).toMatchObject([{ motion: "morph", things: [{}, {}], seconds: 1 }]);
    expect(st.slides[1].change!.pairs).toHaveLength(2);
    const shape = (s: typeof st) => morphsOf(s, 0).map((m) => [1 + (m.others?.length ?? 0), structuresOfPair(s, m)!.a.each]);
    expect(shape(st)).toEqual(shape(e.s()));
    expect(shape(st).map(([n]) => n)).toEqual([2, 2]);
  });

  it("one deleted from the page leaves the others their morph; the product deleted takes it; Undo brings it back", () => {
    const e = both();
    const [[diene, acrylate, adduct]] = e.at;
    const gone = (m: Model) => {
      e.s().setSel({ atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set() });
      e.s().deleteSelection();
    };
    gone(diene);
    expect([e.steps(), e.pairs().length]).toEqual([[["morph", [the(acrylate)], the(adduct)]], 1]);
    e.doc.undo();
    gone(adduct);
    expect([e.steps(), e.pairs().length]).toEqual([[], 2]);
    e.doc.undo();
    expect([e.steps()[0][1], e.pairs().length]).toEqual([[the(diene), the(acrylate)], 2]);
  });

  it("a file's step of several things that are not all structures, or into nothing, is not read; one of its things lost, the others go on", () => {
    const atoms = new Set([1, 2, 3]);
    const read = (things: unknown[], into: unknown = { structure: 3 }) => slideStepsRead({ steps: [{ motion: "morph", things, into, start: "click", seconds: 1 }] }, atoms).steps?.map((s) => s.things.length) ?? [];
    expect(read([{ structure: 1 }])).toEqual([1]);
    expect(read([{ structure: 1 }, { structure: 2 }])).toEqual([2]);
    expect(read([{ structure: 1 }, { structure: 99 }])).toEqual([1]);
    expect(read([{ structure: 1 }, { thing: "caption", at: 0 }])).toEqual([]);
    expect(read([{ structure: 1 }, { structure: 2 }], { thing: "caption", at: 0 })).toEqual([]);
    const step: Omit<SlideStep, "id" | "things" | "into"> = { motion: "morph", start: "click", seconds: 1 };
    const slide = { x: 0, y: 0, w: 1, h: 1, steps: [{ ...step, things: [{ structure: 1 }, { structure: 2 }], into: { structure: 3 } }] } as never;
    const without = (n: number) => (slideReplaced(slide, (t) => ("structure" in t && t.structure === n ? null : t)) as { steps?: { things: unknown[] }[] }).steps?.map((s) => s.things) ?? [];
    expect([without(1), without(3)]).toEqual([[[{ structure: 2 }]], []]);
  });

  it("have the atoms an atom map of the whole reaction says, or maps of each of them by itself", () => {
    const e = talk([["OC(=O)CC", "NCC"], ["CCNC(=O)CC"]]);
    const [[acid, amine], [amide]] = e.at;
    const ids = (m: Model, ...of: number[]) => of.map((i) => m.atoms[i].id);
    const model = e.s().model;
    const map = (before: number[], after: number[]) => ({ reactant: { drawnFrom: before }, product: { drawnFrom: after }, maps: [after.map((_, i) => i)], chosen: 0, complete: true, shown: true, drawnAs: signatureOf(model, [...before, ...after]) }) as unknown as ArrowAtomMap;
    // (the acid's own O and the O of its C=O said the other way round than Meno has them)
    const [ofAcid, ofAmine] = [[ids(acid, 0, 1, 3, 4), ids(amide, 4, 3, 5, 6)], [ids(amine, 0, 1, 2), ids(amide, 2, 1, 0)]] as const;
    const said = (maps: ArrowAtomMap[], [from, ...others] = [acid, amine]) => {
      const two = structuresOfPair({ arrows: [], structureMaps: maps.map((m, i) => ({ id: i + 1, map: m })), model }, { from: the(from), others: others.map(the), into: the(amide) })!;
      return atomsShared(two.a, two.b, two.said)!.map((i) => two.a.atoms[i].id);
    };
    const both = ids(amine, 2, 1, 0).concat(ids(acid, 1, 0, 3, 4));
    expect(said([map([...ofAcid[0], ...ofAmine[0]], [...ofAcid[1], ...ofAmine[1]])])).toEqual(both);
    const each = [ofAcid, ofAmine].map((x) => map(...(x as unknown as [number[], number[]])));
    expect([said(each), said(each, [amine, acid])]).toEqual([both, both]);
    expect(said([])).toEqual(ids(amine, 2, 1, 0).concat(ids(acid, 1, 2, 3, 4)));
  });
});

/** A talk being given, what draws its morphs ready: what sets out, and how much of a thing is seen at a moment. */
function given(e: ReturnType<typeof talk>) {
  const fades = talkFadesOf(e.store);
  const out: Turning[][] = [];
  fades.turner = { ready: (a, b) => (morphsNear(e.s(), e.s().presenting!).some((m) => m.a === a && m.b === b) || morphsOf(e.s(), 0).some((m) => m.a === a && m.b === b) ? "drawn" : null), setOut: (turns) => void out.push([...turns]), view: () => ({ x: 0, y: 0, zoom: 10, black: null }) };
  const seen = (now: number, m: Model) => fades.seen(now).reduce((s, x) => s + (x.kept || x.away.includes(key(m)) ? 0 : x.share), 0);
  return { fades, out, seen };
}
describe("in the talk", () => {
  it.each([["the view's move", undefined], ["a fade", 0.5]] as const)("by %s: all go over at once, none of them seen besides, and back the same way from the middle", (_, fade) => {
    const e = talk([[DIENE, ACRYLATE], [ADDUCT]]);
    const [[diene, acrylate], [adduct]] = e.at;
    e.choose(diene, acrylate, adduct);
    e.s().morphSelected(null);
    if (fade) e.s().changeToSlide(2, { ...e.s().slides[1].change, fade });
    const g = present(e);
    e.s().presentOn();
    const pair = { a: `${key(diene)}+${key(acrylate)}`, b: key(adduct) };
    expect(g.out.pop()).toMatchObject([{ ...pair, was: 0, is: 1 }]);
    g.fades.flies(500);
    g.at(1000);
    for (const t of [1000, 1125, 1250, 1400]) {
      g.at(t);
      expect(g.fades.turned(t)).toMatchObject([{ ...pair, way: "drawn", at: (t - 1000) / 500 }]);
      expect([diene, acrylate, adduct].map((m) => g.seen(t, m))).toEqual([0, 0, 0]);
    }
    g.at(1250);
    e.s().presentBack();
    expect(g.out.pop()).toMatchObject([{ ...pair, was: 0.5, is: 0 }]);
    g.at(1250);
    expect([diene, acrylate, adduct].map((m) => g.seen(1300, m))).toEqual([0, 0, 0]);
    g.at(5000);
    expect(g.fades.turned(5000)).toEqual([]);
    expect([diene, acrylate].map((m) => g.seen(5000, m))).toEqual([1, 1]);
  });

  it("by a click of their slide, and taken back: the product is not there till then, nor the materials after", () => {
    const e = talk([[DIENE, ACRYLATE, ADDUCT]]);
    const [[diene, acrylate, adduct]] = e.at;
    e.choose(diene, acrylate, adduct);
    e.s().morphSelected(null);
    const g = present(e);
    const all = (t: number) => [diene, acrylate, adduct].map((m) => g.seen(t, m));
    expect(all(900)).toEqual([1, 1, 0]);
    e.s().presentOn();
    g.at(1000);
    expect([all(1000), all(1500)]).toEqual([[0, 0, 0], [0, 0, 0]]);
    expect(g.fades.turned(1500)).toMatchObject([{ a: `${key(diene)}+${key(acrylate)}`, b: key(adduct), way: "drawn", at: 0.5 }]);
    e.s().presentBack();
    g.at(1500);
    expect(g.fades.turned(1500)[0].at).toBe(0.5);
    expect(all(1600)).toEqual([0, 0, 0]);
    expect(all(4000)).toEqual([1, 1, 0]);
    e.s().presentOn();
    g.at(5000);
    expect(all(9000)).toEqual([0, 0, 1]);
  });

  it("one that waits, off its slide, leaves the others to go; one not there as they set out, and all fade", () => {
    const e = talk([[DIENE, ACRYLATE], [ADDUCT]]);
    const [[diene, acrylate], [adduct]] = e.at;
    e.choose(diene, acrylate, adduct);
    e.s().morphSelected(null);
    const ids = new Set(acrylate.atoms.map((a) => a.id));
    e.doc.edit("move", (d) => ({ ...d, model: { ...d.model, atoms: d.model.atoms.map((a) => (ids.has(a.id) ? { ...a, y: a.y + 90 } : a)) } }));
    expect(turnsAt(e.s(), 1)).toEqual([{ a: key(diene), b: key(adduct) }]);
    e.doc.undo();
    e.doc.edit("step", (d) => addSlideStep(d, 1, { motion: "out", things: [the(acrylate)] }));
    const g = present(e);
    e.s().presentOn();
    g.at(1000);
    g.at(3000);
    g.out.length = 0;
    e.s().presentOn();
    expect(e.s().presenting!.at).toBe(1);
    expect(g.out).toEqual([]);
  });

  /** The talk begun, and at rest. */
  function present(e: ReturnType<typeof talk>) {
    const g = given(e);
    e.s().present(0);
    const at = (t: number) => void g.fades.seen(t);
    at(0);
    at(800);
    expect(boxOf(e.s().slides[0]).x0).toBe(-W / 2);
    return { ...g, at };
  }
});
