/** What tells the presenter of a talk where it is (docs/PRESENTING.md, *The presenter's view*; ./talkPresenter): at once where it is, its pictures only while nothing moves. */
import { describe, expect, it, vi } from "vitest";
import type { Told } from "../../../presenter/talk";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { SlideStep } from "../store/types";
import { talkWithPage } from "./talkPictures.fixture";
import { REST_MS, TalkPresenter } from "./talkPresenter";
import "../../../../testing/slidesThere";

const words = (id: number) => ({ thing: "caption" as const, id });
const HERE = { is: "here" } as const;

/** A talk of two slides being given - a click bringing words on the first - and its presenter, on a clock of the test's own. */
function talk(lacks: string[] = [], steps: Partial<SlideStep>[][] = [[{ things: [words(1)] }], []]) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("page", (d) => ({ ...d, ...talkWithPage(steps), slides: (talkWithPage(steps) as typeof d).slides!.map((s) => ({ ...s, notes: `notes ${s.id}` })) }));
  store.getState().present(0);
  let now = 0;
  const waiting: { at: number; f: () => void }[] = [];
  const sent: Told[] = [];
  const drawn: string[] = [];
  const looked: boolean[] = [];
  const the = { still: true, seen: "data:seen" as string | null, onPicture: null as (() => void) | null };
  const host = new TalkPresenter({
    state: () => store.getState(),
    picture: async (_, scene) => (drawn.push(scene.key), the.onPicture?.(), { svg: `<svg>${scene.key}</svg>`, lacks: scene.slide.id === 1 ? lacks : [] }),
    seen: async (whole) => (looked.push(whole), the.seen),
    still: () => the.still,
    send: (t) => sent.push(t),
    now: () => now,
    wait: (f, ms) => {
      const w = { at: now + ms, f };
      waiting.push(w);
      return () => void (waiting.includes(w) && waiting.splice(waiting.indexOf(w), 1));
    },
  });
  /** `ms` gone by, what was waited for done as its time comes. */
  const pass = async (ms: number) => {
    const to = now + ms;
    for (;;) {
      const next = waiting.sort((a, b) => a.at - b.at)[0];
      if (!next || next.at > to) break;
      waiting.shift();
      now = Math.max(now, next.at);
      next.f();
      for (let i = 0; i < 8; i++) await Promise.resolve();
    }
    now = to;
  };
  const last = () => sent.flatMap((t) => (t.is === "now" ? [t.now] : [])).slice(-1)[0];
  return { s: () => store.getState(), doc, host, sent, drawn, looked, the, pass, last };
}

describe("where the talk is", () => {
  it("is told as it is: the slide, its clicks done, its notes, and which pictures are of now and of the next click", () => {
    const e = talk();
    e.host.say();
    expect(e.last()).toMatchObject({ slide: [1, 2], step: [0, 1], notes: "notes 1", now: "1 caption:1", next: "1 ", screen: null });
    e.s().presentOn();
    e.host.say();
    expect(e.last()).toMatchObject({ slide: [1, 2], step: [1, 1], now: "1 ", next: "2 " });
    e.s().presentOn();
    e.host.say();
    expect(e.last()).toMatchObject({ slide: [2, 2], step: [0, 0], notes: "notes 2", now: "2 ", next: null });
    e.host.screened("black");
    expect(e.last().screen).toBe("black");
  });
});

describe("the pictures", () => {
  it("are none until the presenter's view is there: with one screen a talk is given as it was", async () => {
    const e = talk();
    e.host.say();
    await e.pass(5000);
    expect(e.drawn).toEqual([]);
  });

  it("are made once nothing has moved for a moment: now, next, and the one after, each once", async () => {
    const e = talk();
    e.host.heard(HERE);
    await e.pass(REST_MS - 1);
    expect(e.drawn).toEqual([]);
    await e.pass(2000);
    expect(e.drawn).toEqual(["1 caption:1", "1 ", "2 "]);
    e.s().presentOn();
    e.host.say();
    await e.pass(2000);
    expect(e.drawn).toHaveLength(3);
  });

  it("wait while anything on the audience's screen moves, and as long again after a click", async () => {
    const e = talk();
    e.the.still = false;
    e.host.heard(HERE);
    await e.pass(3000);
    expect(e.drawn).toEqual([]);
    e.s().presentOn();
    e.host.say();
    e.the.still = true;
    await e.pass(REST_MS - 1);
    expect(e.drawn).toEqual([]);
    await e.pass(1);
    expect(e.drawn).toEqual(["1 "]);
  });

  it("wait as long after a click that comes while one is made", async () => {
    const e = talk();
    e.host.heard(HERE);
    await e.pass(REST_MS - 1);
    // (clicked in the moment the first is asked for, before it is there)
    e.the.onPicture = () => {
      e.the.onPicture = null;
      e.s().presentOn();
      e.host.say();
    };
    await e.pass(1);
    expect(e.drawn).toEqual(["1 caption:1"]);
    await e.pass(REST_MS - 1);
    expect(e.drawn).toHaveLength(1);
    await e.pass(1);
    expect(e.drawn).toEqual(["1 caption:1", "1 "]);
  });

  it("are made anew where the page is other than it was", async () => {
    const e = talk();
    e.host.heard(HERE);
    await e.pass(2000);
    e.doc.edit("moved", (d) => ({ ...d, captions: d.captions!.map((c) => ({ ...c, x: c.x + 1 })) }));
    e.host.say();
    await e.pass(2000);
    expect(e.drawn).toEqual(["1 caption:1", "1 ", "2 ", "1 caption:1", "1 ", "2 "]);
  });

  it("of what a drawing does not show are the audience's own screen", async () => {
    const e = talk(["a text"]);
    e.host.heard(HERE);
    await e.pass(3000);
    expect(e.looked).toEqual([false]);
    expect(e.host.view.getState().pictures["1 caption:1"]).toEqual({ img: "data:seen", lacks: [] });
    // (the next one is not on the screen: it says what it lacks)
    expect(e.host.view.getState().pictures["1 "]!.lacks).toEqual(["a text"]);
  });

  it("of a view moved freely are the audience's own screen, again as it moves on, until it is at the slide", async () => {
    const e = talk();
    e.host.heard(HERE);
    await e.pass(2000);
    e.host.moved(true);
    // (until there is one, the slide's own)
    expect(e.last().now).toBe("1 caption:1");
    await e.pass(1000);
    expect([e.last().now, e.looked]).toEqual(["free", [true]]);
    e.host.moved(true);
    await e.pass(1000);
    expect(e.looked).toEqual([true, true]);
    e.host.moved(false);
    expect(e.last().now).toBe("1 caption:1");
    await e.pass(1000);
    expect(e.looked).toHaveLength(2);
    // (one that could not be had: the slide's own stays)
    e.the.seen = null;
    e.host.moved(true);
    await e.pass(3000);
    expect([e.last().now, e.looked.length]).toEqual(["1 caption:1", 3]);
  });

  it("are all told again to a presenter's view that comes, or comes anew", async () => {
    const e = talk();
    e.host.heard(HERE);
    await e.pass(2000);
    e.sent.length = 0;
    e.host.heard(HERE);
    expect(e.sent.map((t) => (t.is === "picture" ? t.key : t.is))).toEqual(["1 caption:1", "1 ", "2 ", "now"]);
  });
});

describe("the notes held over the slide", () => {
  it("are there while the key is held, with what comes next, and not where the presenter has a view of their own", async () => {
    const e = talk();
    e.host.given(false);
    e.host.hold(true);
    expect(e.host.view.getState()).toMatchObject({ held: true, now: { notes: "notes 1", next: "1 " } });
    await e.pass(100);
    // (what comes next alone, and at once: it is waited for)
    expect(e.drawn).toEqual(["1 "]);
    e.host.hold(false);
    expect(e.host.view.getState().held).toBe(false);
    e.host.hold(true);
    e.host.end();
    expect(e.host.view.getState().held).toBe(false);
    const f = talk();
    f.host.heard(HERE);
    f.host.hold(true);
    expect(f.host.view.getState().held).toBe(false);
  });

  it("are never on the audience's screen: not before it is known whose the slide's is, nor while the presenter's view is not there yet, or where it never comes", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const e = talk();
    const shown = () => {
      e.host.hold(true);
      return e.host.view.getState().held;
    };
    expect([shown(), e.host.missing]).toEqual([false, false]);
    e.host.given(true);
    expect([shown(), e.host.missing]).toEqual([false, false]);
    vi.setSystemTime(Date.now() + 5001);
    expect([shown(), e.host.missing]).toEqual([false, true]);
    e.host.heard(HERE);
    expect([shown(), e.host.missing]).toEqual([false, false]);
    // (with one screen there is none to miss)
    const f = talk();
    f.host.given(false);
    vi.setSystemTime(Date.now() + 5001);
    expect(f.host.missing).toBe(false);
    vi.useRealTimers();
  });
});

describe("a talk that is over", () => {
  it("says and does nothing more", async () => {
    const e = talk();
    e.host.heard(HERE);
    e.host.end();
    e.sent.length = 0;
    e.host.say();
    await e.pass(3000);
    expect([e.sent, e.drawn, e.host.heard({ is: "act", talk: e.host.view.getState().talk!, n: 1, act: { go: "next" } })]).toEqual([[], [], null]);
  });
});
