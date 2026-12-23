/** The page as a talk is clicked on (docs/PRESENTING.md, *A talk*, *Steps*; ./talkFades): what begins a motion, what ends one, and the films it stops and begins. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { SlideStep, Thing } from "../store/types";

const films = vi.hoisted(() => ({ said: [] as string[] }));
vi.mock("../components/pictureTextures", () => ({
  playFilm: (sha: string, on: boolean) => films.said.push(`${on ? "play" : "stop"} ${sha}`),
  restartFilm: (sha: string) => films.said.push(`begin ${sha}`),
  filmPlaying: () => null,
}));
import { talkFadesOf } from "./talkFades";

const plus = (id: number, x: number) => ({ id, x, y: 0 });
const the = (id: number): Thing => ({ thing: "plus", id });
const film: Thing = { thing: "picture", id: 1 };

/** Two slides, "+" 1 and 2 and a film on the first, "+" 3 on the second; `steps`, each slide's. */
function talk(...steps: Partial<SlideStep>[][]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  let id = 1;
  const slide = (k: number, x: number) => ({ id: k, x, y: 0, w: 32, h: 18, ...(steps[k - 1]?.length ? { steps: steps[k - 1].map((s) => ({ id: id++, motion: "in" as const, things: [], start: "click" as const, seconds: 0.5, ...s })) } : {}) });
  doc.edit("page", (d) => ({
    ...d,
    pluses: [plus(1, 0), plus(2, 5), plus(3, 50)],
    nextPlusId: 5,
    pictures: [{ id: 1, sha256: "f", media: "video/mp4" as const, x: -5, y: 0, w: 4, h: 3, name: "film" }] as never,
    slides: [slide(1, 0), slide(2, 50)],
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
