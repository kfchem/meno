/** The page as a talk is clicked on (docs/PRESENTING.md, *A talk*, *Steps*; ./talkFades): what begins a motion, what ends one, and the films it stops and begins. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { SlideChange, SlideStep, Thing } from "../store/types";

const films = vi.hoisted(() => ({ said: [] as string[] }));
vi.mock("../components/pictureTextures", () => ({
  playFilm: (sha: string, on: boolean) => films.said.push(`${on ? "play" : "stop"} ${sha}`),
  restartFilm: (sha: string) => films.said.push(`begin ${sha}`),
  filmPlaying: () => null,
}));
import { talkFadesOf } from "./talkFades";
import "../../../../testing/slidesThere";

const plus = (id: number, x: number) => ({ id, x, y: 0 });
const the = (id: number): Thing => ({ thing: "plus", id });
const film: Thing = { thing: "picture", id: 1 };

/** Two slides, "+" 1 and 2 and a film on the first, "+" 3 on the second, and three structures of one atom each; `steps`, each slide's. */
function talk(...steps: Partial<SlideStep>[][]) {
  return talkWith({}, ...steps);
}
/** The same, with how the talk comes to the slides, by their ids. */
function talkWith(changes: Record<number, SlideChange>, ...steps: Partial<SlideStep>[][]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  let id = 1;
  const slide = (k: number, x: number) => ({ id: k, x, y: 0, w: 32, h: 18, ...(changes[k] ? { change: changes[k] } : {}), ...(steps[k - 1]?.length ? { steps: steps[k - 1].map((s) => ({ id: id++, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...s })) } : {}) });
  doc.edit("page", (d) => ({
    ...d,
    model: { ...d.model, atoms: [5, 10, 50].map((x, i) => ({ id: i + 1, el: "C", x, y: 0 })) as never },
    pluses: [plus(1, 0), plus(2, 5), plus(3, 50)],
    nextPlusId: 5,
    pictures: [{ id: 1, sha256: "f", media: "video/mp4" as const, x: -5, y: 0, w: 4, h: 3, name: "film" }] as never,
    slides: [slide(1, 0), slide(2, 50), ...(steps.length > 2 ? [slide(3, 100)] : [])],
    nextSlideId: 5,
  }));
  const fades = talkFadesOf(store);
  const seen = (now: number, n: number) => fades.seen(now).reduce((s, x) => s + (x.away.includes(`plus:${n}`) ? 0 : x.share), 0);
  return { fades, seen, s: () => store.getState() };
}

beforeEach(() => void (films.said = []));

describe("the page of a talk", () => {
  it("is drawn as ever with no talk, and in one with no step", () => {
    const e = talk([]);
    expect(e.fades.active).toBe(false);
    e.s().present(0);
    expect(e.fades.active).toBe(false);
    e.s().presentOn();
    expect(e.s().presenting?.at).toBe(1);
    expect(e.fades.active).toBe(false);
  });

  it("goes over to what is there as the talk begins, brings a step by a click, and is whole again after it", () => {
    const e = talk([{ things: [the(1)] }]);
    e.s().present(0);
    expect(e.fades.active).toBe(true);
    expect([e.seen(0, 1), e.seen(125, 1), e.seen(250, 1)]).toEqual([1, expect.closeTo(0.5, 6), 0]);
    expect(e.fades.moving).toBe(false);
    e.s().presentOn();
    expect([e.seen(1000, 1), e.seen(1250, 1), e.seen(1500, 1)]).toEqual([0, expect.closeTo(0.5, 6), 1]);
    e.s().presentBack();
    expect([e.seen(2000, 1), e.seen(2250, 1)]).toEqual([1, 0]);
    e.s().endPresenting();
    expect(e.fades.active).toBe(true);
    expect([e.seen(3000, 1), e.seen(3220, 1)]).toEqual([0, 1]);
    expect(e.fades.active).toBe(false);
  });

  it("has a step under way ended by a click, in a moment, and the click goes no further", () => {
    const e = talk([{ things: [the(1)], seconds: 5 }, { things: [the(2)] }]);
    e.s().present(0);
    e.seen(0, 1);
    e.seen(300, 1);
    expect(e.fades.hurried(300)).toBe(false);
    e.s().presentOn();
    e.seen(1000, 1);
    expect(e.seen(2000, 1)).toBeLessThan(0.1);
    expect(e.fades.hurried(2000)).toBe(true);
    // (a second one, as it is ended, goes on)
    expect(e.fades.hurried(2010)).toBe(false);
    e.seen(2016, 1);
    expect(e.seen(2116, 1)).toBe(1);
    expect(e.s().presenting).toEqual({ at: 0, done: { 1: 1 } });
    expect(e.seen(2116, 2)).toBe(0);
  });

  it("goes on by a click: the next step, or the one under way ended; and what comes by itself, asked for early, there at once", () => {
    const e = talk([{ things: [the(1)], seconds: 5 }], [{ things: [the(3)], start: "come", seconds: 5 }]);
    e.s().present(0);
    e.seen(0, 1);
    e.seen(300, 1);
    e.fades.goOn(1000);
    expect(e.s().presenting).toEqual({ at: 0, done: { 1: 1 } });
    e.seen(1000, 1);
    // (in mid-motion: ended, and no further)
    e.fades.goOn(1500);
    expect(e.s().presenting).toEqual({ at: 0, done: { 1: 1 } });
    e.seen(1500, 1);
    expect(e.seen(1600, 1)).toBe(1);
    e.fades.goOn(2000);
    expect(e.s().presenting?.at).toBe(1);
    e.seen(2000, 3);
    expect(e.seen(2300, 3)).toBe(0);
    // (its slide on its way there: a click brings it, whole in a moment and not in its five seconds)
    e.fades.goOn(2400);
    e.seen(2400, 3);
    expect(e.seen(2500, 3)).toBe(1);
  });

  it("brings what comes by itself once the slide has come", () => {
    const e = talk([], [{ things: [the(3)], start: "come" }]);
    e.s().present(0);
    e.seen(0, 3);
    expect(e.seen(300, 3)).toBe(0);
    e.s().presentOn();
    expect(e.seen(400, 3)).toBe(0);
    e.s().presentCome();
    expect([e.seen(1000, 3), e.seen(1250, 3), e.seen(1500, 3)]).toEqual([0, expect.closeTo(0.5, 6), 1]);
  });

  it("takes no time over a click that changes nothing to be seen", () => {
    const e = talk([{ things: [the(1)], motion: "out" }, { things: [the(1)], motion: "out", seconds: 9 }, { things: [the(2)] }]);
    e.s().present(0);
    e.seen(0, 1);
    e.seen(300, 1);
    e.s().presentOn();
    e.seen(1000, 1);
    e.seen(1600, 1);
    e.s().presentOn();
    expect(e.fades.moving).toBe(false);
    expect(e.fades.hurried(1700)).toBe(false);
  });

  it("comes to a slide by a fade over what was seen before, as long as the slide says; and goes back over it in a moment", () => {
    const e = talkWith({ 2: { fade: 2 } }, [], []);
    const kept: string[] = [];
    e.fades.keeper = () => void kept.push(`at ${e.s().presenting?.at}, ${e.fades.keeps ? "over another" : "at rest"}`);
    const before = (now: number) => e.fades.seen(now).reduce((s, x) => s + (x.kept ? x.share : 0), 0);
    e.s().present(0);
    // (a talk with no step is drawn so all the same: it has a fade)
    expect(e.fades.active).toBe(true);
    expect(before(0)).toBe(0);
    e.s().presentOn();
    // (asked for a picture as it was, before anything else is heard of)
    expect(kept).toEqual(["at 1, at rest"]);
    expect(e.fades.keeps).toBe(true);
    expect([before(1000), before(2000), before(2999)]).toEqual([1, expect.closeTo(0.5, 6), 0]);
    expect(e.fades.keeps).toBe(true);
    before(3000);
    expect(e.fades.keeps).toBe(false);
    e.s().presentBack();
    expect(kept).toHaveLength(2);
    expect([before(4000), before(4125), before(4250)]).toEqual([1, expect.closeTo(0.5, 6), 0]);
    expect(e.fades.moving).toBe(false);
  });

  it("goes by the view's move to a slide that says nothing, or gone to by its number from one not beside it", () => {
    const e = talkWith({ 3: { fade: 1 } }, [], [{ things: [the(1)] }], []);
    e.fades.keeper = () => expect.unreachable();
    e.s().present(0);
    e.seen(0, 1);
    e.s().presentOn();
    expect(e.fades.keeps).toBe(false);
    e.s().presentAt(0);
    e.s().presentAt(2);
    expect(e.fades.keeps).toBe(false);
    // (to the one beside it, by its number: as that one comes)
    let asked = 0;
    e.fades.keeper = () => void asked++;
    e.s().presentAt(1);
    expect([e.fades.keeps, asked]).toEqual([true, 1]);
  });

  it("has a fade from one slide to the next ended by a click, in a moment, and the click goes no further", () => {
    const e = talkWith({ 2: { fade: 5 } }, [], [{ things: [the(3)] }]);
    e.s().present(0);
    e.seen(0, 3);
    e.seen(300, 3);
    e.s().presentOn();
    e.seen(1000, 3);
    e.fades.goOn(2000);
    expect(e.s().presenting).toEqual({ at: 1 });
    e.seen(2000, 3);
    expect(e.fades.keeps).toBe(true);
    e.seen(2100, 3);
    expect(e.fades.keeps).toBe(false);
    e.fades.goOn(2200);
    expect(e.s().presenting).toEqual({ at: 1, done: { 2: 1 } });
  });

  it("is whole again, over what was seen, as the talk ends in the middle of such a fade", () => {
    const e = talkWith({ 2: { fade: 5 } }, [{ things: [the(1)] }], []);
    let asked = 0;
    e.fades.keeper = () => void asked++;
    e.s().present(0);
    e.seen(0, 1);
    e.seen(300, 1);
    e.s().presentAt(1);
    e.seen(1000, 1);
    e.s().endPresenting();
    expect(asked).toBe(2);
    e.fades.seen(2000);
    expect(e.fades.seen(2110).map((x) => [!!x.kept, x.away])).toEqual([
      [true, []],
      [false, []],
    ]);
    expect(e.fades.seen(2220)).toEqual([{ away: [], share: 1 }]);
    expect(e.fades.active).toBe(false);
  });

  it("has one structure become another by a click, back by a step back, and across a change of slide, by a fade or as the view goes there", () => {
    const [one, two, three] = [1, 2, 3].map((atom): Thing => ({ structure: atom }));
    const k = (n: number) => `structure:${n}`;
    const held = { x: 0, y: 0, zoom: 1, black: null };
    const set = (fade?: number) => {
      const e = talkWith({ 2: { ...(fade ? { fade } : {}), pairs: [{ from: two, into: three }] } }, [{ motion: "morph", things: [one], into: two, seconds: 2 }], []);
      const out: unknown[] = [];
      e.fades.turner = { ready: () => "drawn", setOut: (t) => void out.push(t.map((x) => [x.a, x.b, x.was, x.is])), view: () => held };
      e.fades.keeper = () => expect.unreachable();
      const at = (now: number) => (e.fades.seen(now), e.fades.turned(now).map((x) => [x.a, x.b, Math.round(x.at * 1e6) / 1e6]));
      return { ...e, out, at };
    };
    const e = set(2);
    e.s().present(0);
    e.at(0);
    e.at(300);
    e.s().presentOn();
    expect([e.at(1000), e.at(2000), e.at(3000)]).toEqual([[[k(1), k(2), 0]], [[k(1), k(2), 0.5]], []]);
    e.s().presentBack();
    expect([e.at(4000), e.at(4125), e.at(4250)]).toEqual([[[k(1), k(2), 1]], [[k(1), k(2), 0.5]], []]);
    e.s().presentOn();
    e.at(5000);
    // (ended by a click: the rest in a moment)
    e.at(5500);
    expect(e.fades.hurried(5500)).toBe(true);
    expect([e.at(5500), e.at(5550), e.at(5600)]).toEqual([[[k(1), k(2), 0.25]], [[k(1), k(2), 0.625]], []]);
    e.s().presentOn();
    expect([e.at(6000), e.at(7000)]).toEqual([[[k(2), k(3), 0]], [[k(2), k(3), 0.5]]]);
    // (over the page drawn on as it was seen: neither there on the slide left, nor on the one that comes)
    expect(e.fades.seen(7000).map((x) => [x.held, x.away.filter((y) => y === k(2) || y === k(3))])).toEqual([[held, [k(2), k(3)]], [undefined, [k(2), k(3)]]]);
    e.at(8000);
    e.s().presentBack();
    expect([e.at(9000), e.at(9125), e.at(9250)]).toEqual([[[k(2), k(3), 1]], [[k(2), k(3), 0.5]], []]);
    expect(e.out).toEqual([[[k(1), k(2), 0, 1]], [[k(1), k(2), 1, 0]], [[k(1), k(2), 0, 1]], [[k(1), k(2), 0.25, 1]], [[k(2), k(3), 0, 1]], [[k(2), k(3), 1, 0]]]);

    // (as the view goes there: as long as it takes; and let go of on the way, there in a moment)
    const m = set();
    m.s().presentAt(0);
    m.s().present(0);
    m.at(0);
    m.at(300);
    m.s().presentOn();
    m.at(1000);
    m.at(3000);
    m.s().presentOn();
    m.fades.flies(800);
    expect(m.fades.keeps).toBe(false);
    expect([m.at(4000), m.at(4400)]).toEqual([[[k(2), k(3), 0]], [[k(2), k(3), 0.5]]]);
    m.fades.landed(4400);
    expect([m.at(4400), m.at(4500)]).toEqual([[[k(2), k(3), 0.5]], []]);

    // (one that cannot be drawn so: the one goes as the other comes)
    const f = set();
    f.fades.turner = { ready: () => null, setOut: () => {}, view: () => held };
    f.s().present(0);
    f.at(0);
    f.at(300);
    f.s().presentOn();
    expect([f.at(1000), f.at(2000)]).toEqual([[], []]);
    expect(f.fades.seen(2000)).toHaveLength(2);
  });

  it("comes to a slide with steps of its own by a fade or by the view's move, and back: what its steps bring waits for them, and is no part of the change", () => {
    const k = (n: number) => `structure:${n}`;
    const [two, three] = [2, 3].map((atom): Thing => ({ structure: atom }));
    const set = (change: SlideChange, ...own: Partial<SlideStep>[]) => {
      const e = talkWith({ 2: change }, [], own);
      e.fades.turner = { ready: () => "drawn", setOut: () => {}, view: () => ({ x: 0, y: 0, zoom: 1, black: null }) };
      const turned = (now: number) => (e.fades.seen(now), e.fades.turned(now).map((x) => [x.a, x.b, Math.round(x.at * 1e6) / 1e6]));
      e.s().present(0);
      e.fades.seen(0);
      e.fades.seen(300);
      return { ...e, turned };
    };
    const pairs = [{ from: two, into: three }];
    const itself = { things: [the(3)], start: "come" as const, seconds: 1 };
    // by a fade: the pair goes over in as long as the fade, and what comes by itself begins once it is done
    const f = set({ fade: 2, pairs }, itself);
    f.s().presentOn();
    expect([f.turned(1000), f.turned(2000)]).toEqual([[[k(2), k(3), 0]], [[k(2), k(3), 0.5]]]);
    // (the slide left is drawn on, and what comes by itself is in neither)
    expect([f.seen(2000, 3), f.seen(2999, 3)]).toEqual([0, 0]);
    expect([f.turned(3000), f.fades.keeps]).toEqual([[], false]);
    f.s().presentCome();
    expect([f.seen(4000, 3), f.seen(4500, 3), f.seen(5000, 3)]).toEqual([0, expect.closeTo(0.5, 6), 1]);
    // (back from it, with what came by itself: the change alone, in a moment)
    f.s().presentBack();
    expect(f.s().presenting?.at).toBe(0);
    expect([f.turned(6000), f.turned(6125), f.turned(6250)]).toEqual([[[k(2), k(3), 1]], [[k(2), k(3), 0.5]], []]);
    // (a click in the middle of the fade ends it, and goes no further; in the middle of the view's move, it brings the slide's next)
    f.s().presentOn();
    f.fades.seen(7000);
    f.fades.goOn(7500);
    expect([f.s().presenting, f.turned(7500), f.turned(7600)]).toEqual([{ at: 1 }, [[k(2), k(3), 0.25]], []]);
    const m = set({ pairs }, itself);
    m.s().presentOn();
    m.fades.flies(800);
    expect([m.turned(1000), m.turned(1400)]).toEqual([[[k(2), k(3), 0]], [[k(2), k(3), 0.5]]]);
    m.fades.goOn(1400);
    expect(m.s().presenting).toEqual({ at: 1, done: { 2: 0 } });
    // (back by the view's move: as long as that takes)
    m.fades.seen(2000);
    m.fades.seen(3000);
    m.s().presentBack();
    m.fades.flies(800);
    expect([m.turned(4000), m.turned(4400), m.turned(4800)]).toEqual([[[k(2), k(3), 1]], [[k(2), k(3), 0.5]], []]);
    // (the second brought by a step of the slide come to: no pair goes over at the change, there or back)
    const w = set({ fade: 2, pairs }, { things: [three] });
    w.s().presentOn();
    expect([w.turned(1000), w.turned(2000)]).toEqual([[], []]);
    w.fades.seen(3000);
    w.s().presentOn();
    w.fades.seen(4000);
    w.fades.seen(5000);
    w.s().presentBack();
    w.fades.seen(6000);
    w.fades.seen(7000);
    w.s().presentBack();
    expect([w.s().presenting?.at, w.turned(8000), w.turned(8100)]).toEqual([0, [], []]);
  });

  it("stops a film gone from it, and begins one that comes from its start", () => {
    const e = talk([{ things: [film] }, { things: [film], motion: "out" }]);
    e.s().present(0);
    e.fades.seen(0);
    e.fades.seen(100);
    expect(films.said).toEqual([]);
    e.fades.seen(250);
    expect(films.said).toEqual(["stop f"]);
    e.s().presentOn();
    e.fades.seen(1000);
    e.fades.seen(1100);
    e.fades.seen(1500);
    expect(films.said).toEqual(["stop f", "begin f"]);
    e.s().presentOn();
    e.fades.seen(2000);
    e.fades.seen(2500);
    e.s().endPresenting();
    e.fades.seen(3000);
    e.fades.seen(3300);
    expect(films.said).toEqual(["stop f", "begin f", "stop f", "begin f"]);
  });
});
