/** A thing on its way to being another, as the view goes from one slide to the next or stays (./talkTurns; docs/PRESENTING.md, *One thing becoming another*): where on the page it is put, to be where it should on the screen. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import type { Place } from "./placing";
import { TalkAway } from "./talkAway";
import type { WayOfTwo } from "./moleculesBetween";
import type { Turned } from "./talkMotion";
import { TalkTurns, Turn, viewBetween, type View } from "./talkTurns";
import { easeInOut } from "./zoomPath";

const camera = (x: number, y: number, zoom: number) => {
  const c = new THREE.OrthographicCamera(-400, 400, 300, -300, 0.1, 2000);
  c.position.set(x, y, 1000);
  c.zoom = zoom;
  return c;
};
const about = (x: number, y: number, zoom: number) => ({ x: expect.closeTo(x, 9), y: expect.closeTo(y, 9), zoom: expect.closeTo(zoom, 9) });
const [from, to] = [{ x: 10, y: 20 }, { x: 110, y: -40 }];
/** Two slides, the second twice as large: seen half as near. */
const between = { from, to, view: (end: 0 | 1): View => (end ? { x: 110, y: -39, zoom: 5 } : { x: 10, y: 20.5, zoom: 10 }) };
const nowhere = () => null;
/** Where on the screen, from its middle, a point is that a matrix has put on the page. */
const onScreen = (m: THREE.Matrix4, p: { x: number; y: number }, c: THREE.OrthographicCamera) => {
  const q = new THREE.Vector3(p.x, p.y, 0).applyMatrix4(m);
  return { x: (q.x - c.position.x) * c.zoom, y: (q.y - c.position.y) * c.zoom };
};
const near = (x: number, y: number) => ({ x: expect.closeTo(x, 6), y: expect.closeTo(y, 6) });

describe("a pair within a slide", () => {
  it("lies on the page, wherever that is seen from", () => {
    const t = new Turn("a", "b", "one", nowhere, null);
    t.setOut({ was: 0, is: 1 }, camera(3, 4, 12));
    expect([t.viewAt(0.3), t.seenBy(camera(5, 6, 9), 0.3)]).toEqual([null, { x: 0, y: 0, k: 1 }]);
  });
});

describe("a pair from a slide to the next", () => {
  const across = () => new Turn("a", "b", "one", nowhere, between);

  it("is seen as the page is as it sets out, and as the slide come to is once there - whatever the page's view does meanwhile", () => {
    const t = across();
    t.setOut({ was: 0, is: 1 }, camera(10, 20.5, 10));
    expect([0, 0.5, 1].map((at) => t.viewAt(at))).toEqual([about(0, 0.5, 10), about(0, 0.75, Math.sqrt(50)), about(0, 1, 5)]);
    // (put on the page as the view then has it: a point 4 to the right of the middle of the slide left, 40 pixels from the screen's)
    for (const c of [camera(10, 20.5, 10), camera(60, 90, 2), camera(110, -39, 5)]) {
      const s = t.seenBy(c, 0);
      expect({ x: (s.x + 4 * s.k - c.position.x) * c.zoom, y: (s.y - c.position.y) * c.zoom }).toEqual(near(40, -5));
    }
  });

  it("goes back by the way it came, and turned about on its way goes on from how it is seen", () => {
    const t = across();
    t.setOut({ was: 1, is: 0 }, camera(110, -39, 5));
    expect([1, 0].map((at) => t.viewAt(at))).toEqual([about(0, 1, 5), about(0, 0.5, 10)]);
    t.seenBy(camera(0, 0, 1), 0.4);
    const was = t.viewAt(0.4)!;
    t.setOut({ was: 0.4, is: 1 }, camera(77, 77, 7));
    expect(t.viewAt(0.4)).toEqual(about(was.x, was.y, was.zoom));
  });

  it("nears evenly to the eye", () => {
    expect(viewBetween({ x: 0, y: 0, zoom: 1 }, { x: 4, y: 2, zoom: 16 }, 0.5)).toEqual({ x: 2, y: 1, zoom: expect.closeTo(4, 9) });
  });
});

describe("a pair of the two themselves, the one going as the other comes", () => {
  const place = (x: number, y: number, w: number, h: number): Place => ({ x, y, w, h, turn: 0, fills: true });
  const model = { atoms: [], bonds: [] } as never;
  const away = () => new TalkAway(() => ({ model }));
  const turned = (at: number, side: 0 | 1, way: Turned["way"] = "mixed"): Turned => ({ a: "picture:1", b: "picture:2", way, at, side });
  const set = (b: Place, slides = true) => {
    const turns = new TalkTurns();
    const t = new Turn("picture:1", "picture:2", "moved", () => ({ a: place(12, 21, 8, 4), b }), slides ? between : null);
    t.isReady = true;
    turns.add(t);
    return { turns, t, page: away() };
  };

  it("has both in one place on the screen at every moment, from the one's own to the other's", () => {
    const { turns, page } = set(place(105, -44, 4, 6));
    turns.setOut([{ ...turned(0, 0), from: 0, to: 1, was: 0, is: 1 }], camera(10, 20.5, 10));
    const c = camera(64, 3, 4);
    // (the corner at the right and the top of each: from the middle of its slide (6, 3) going to (-3, -1))
    for (const at of [0, 0.25, 0.5, 1]) {
      const [u, v] = [easeInOut(at), viewBetween({ x: 0, y: 0.5, zoom: 10 }, { x: 0, y: 1, zoom: 5 }, easeInOut(at))];
      const corner = near((6 - 9 * u - v.x) * v.zoom, (3 - 4 * u - v.y) * v.zoom);
      turns.put({ away: ["picture:2"], turned: [turned(at, 0)] }, c, page);
      expect([page.now.has("picture:1"), page.now.has("picture:2"), page.now.placed.has("picture:2")]).toEqual([false, true, false]);
      expect(onScreen(page.now.placed.get("picture:1")!, { x: 16, y: 23 }, c)).toEqual(corner);
      turns.put({ away: ["picture:1"], turned: [turned(at, 1)] }, c, page);
      expect(onScreen(page.now.placed.get("picture:2")!, { x: 107, y: -41 }, c)).toEqual(corner);
    }
    turns.show([turned(1, 1)]);
    turns.rest(page);
    expect([page.now.placed.size, page.now.keys]).toEqual([0, ["picture:1"]]);
  });

  it("leaves each where it lies at its own end of the way, to the last digit", () => {
    const { turns, page } = set(place(30, 20, 5, 5), false);
    turns.setOut([{ ...turned(0, 0), from: 0, to: 1, was: 0, is: 1 }], camera(0, 0, 1));
    const c = camera(0, 0, 7);
    turns.put({ away: ["picture:2"], turned: [turned(0, 0)] }, c, page);
    expect(page.now.placed.get("picture:1")!.elements.map((v) => v + 0)).toEqual(new THREE.Matrix4().elements);
    turns.put({ away: ["picture:1"], turned: [turned(1, 1)] }, c, page);
    expect(page.now.placed.get("picture:2")!.elements.map((v) => v + 0)).toEqual(new THREE.Matrix4().elements);
  });

  it("has a structure stood for, its own ink not there and what is joined to it going with it", () => {
    const model = { atoms: [1, 2, 3, 4].map((id) => ({ id })), bonds: [{ id: 1, a: 1, b: 2 }, { id: 2, a: 3, b: 4 }] } as never;
    const page = new TalkAway(() => ({ model }));
    const turns = new TalkTurns();
    const t = new Turn("structure:1", "picture:2", "moved", () => ({ a: place(0, 0, 4, 4), b: place(10, 0, 8, 8) }), null);
    t.stand[0] = new THREE.Group();
    t.isReady = true;
    turns.add(t);
    const x = { a: "structure:1", b: "picture:2", way: "mixed" as const, at: 0.5 };
    turns.setOut([{ ...x, from: 0, to: 1, was: 0, is: 1 }], camera(0, 0, 1));
    turns.put({ away: ["picture:2"], turned: [{ ...x, side: 0 }] }, camera(0, 0, 1), page);
    expect([page.now.has("structure:1"), page.now.atom(2), page.now.anyOf([2]), t.stand[0].visible]).toEqual([true, true, false, true]);
    expect(new THREE.Vector3(1, 0, 0).applyMatrix4(page.now.placedOf([1, 2])!).toArray()).toEqual([6.5, 0, 0]);
    expect(t.stand[0].matrix).toEqual(page.now.placedOf([1]));
    // (what is of another structure besides stays where it is)
    expect([page.now.placedOf([1, 3]), page.now.placedOf([3])]).toEqual([undefined, undefined]);
    // (in a picture with the other: not there at all)
    turns.put({ away: ["structure:1"], turned: [{ ...x, side: 1 }] }, camera(0, 0, 1), page);
    expect([page.now.anyOf([2]), t.stand[0].visible]).toEqual([true, false]);
  });
});

describe("a pair drawn by one drawing for each of the two, or atom for atom", () => {
  const x = { a: "arrow:1", b: "arrow:2", way: "mixed" as const, at: 0.5 };
  const page = () => new TalkAway(() => ({ model: { atoms: [], bonds: [] } as never }));
  const out = { ...x, from: 0, to: 1, was: 0, is: 1 };

  it("has each side's own drawing there in its own picture only, and neither of the two themselves", () => {
    const turns = new TalkTurns();
    const t = new Turn(x.a, x.b, "sides", nowhere, null);
    t.stand[0] = new THREE.Group();
    t.stand[1] = new THREE.Group();
    t.isReady = true;
    turns.add(t);
    expect(turns.ready(x.a, x.b, { hasJoined: () => true })).toBe("mixed");
    turns.setOut([out], camera(0, 0, 1));
    const away = page();
    for (const side of [0, 1] as const) {
      turns.put({ away: [side ? x.a : x.b], turned: [{ ...x, side }] }, camera(0, 0, 1), away);
      expect([t.stand[side]!.visible, t.stand[1 - side]!.visible, away.now.has(x.a), away.now.has(x.b), away.now.placed.size]).toEqual([true, false, true, true, 0]);
    }
  });

  const places = (v: number) => new Float32Array([v, 0, 0]);
  const way = (v: number): WayOfTwo[0] => ({ places: places(v), at: [{ x: 0, y: 0, z: 1 }, { x: 8, y: 0, z: 1 }], turn: [new THREE.Quaternion(), new THREE.Quaternion()], size: [1, 1], fill: [0, 1] });

  it("has two molecules' atoms go by themselves, as they lie when they set out, and each there where it is", () => {
    const turns = new TalkTurns();
    let asked = 0;
    const t = new Turn("molecule:1", "molecule:2", "atoms", nowhere, null, () => (asked++, [way(5), way(6)]));
    t.isReady = true;
    turns.add(t);
    const y = { ...x, a: "molecule:1", b: "molecule:2" };
    expect([turns.byFrames, turns.onItsWay("molecule:1")]).toEqual([false, null]);
    turns.setOut([{ ...out, ...y }], camera(0, 0, 1));
    turns.show([{ ...y, at: 0.25 }]);
    expect([turns.byFrames, asked]).toEqual([true, 1]);
    const u = easeInOut(0.25);
    expect(turns.onItsWay("molecule:1")).toMatchObject({ places: places(5), off: expect.closeTo(u, 9), at: { x: expect.closeTo(8 * u, 9) }, fill: expect.closeTo(u, 9) });
    expect(turns.onItsWay("molecule:2")).toMatchObject({ places: places(6), off: expect.closeTo(1 - u, 9), at: { x: expect.closeTo(8 * u, 9) } });
    expect(turns.onItsWay("molecule:3")).toBeNull();
    const away = page();
    turns.put({ away: ["molecule:2"], turned: [{ ...y, side: 0 }] }, camera(0, 0, 1), away);
    expect([away.now.has("molecule:1"), away.now.has("molecule:2"), away.now.placed.size]).toEqual([false, true, 0]);
    turns.show([]);
    expect([turns.byFrames, turns.onItsWay("molecule:1")]).toEqual([false, null]);
  });

  it("puts two molecules of two slides where the view of the one going to the next has them, as deep as wide", () => {
    const turns = new TalkTurns();
    const t = new Turn("molecule:1", "molecule:2", "atoms", nowhere, between, () => [way(5), way(6)]);
    t.isReady = true;
    turns.add(t);
    const y = { ...x, a: "molecule:1", b: "molecule:2" };
    turns.setOut([{ ...out, ...y }], camera(10, 20.5, 10));
    const [away, c] = [page(), camera(64, 3, 4)];
    turns.put({ away: ["molecule:2"], turned: [{ ...y, at: 0, side: 0 }] }, c, away);
    const m = away.now.placed.get("molecule:1")!;
    expect(onScreen(m, { x: 4, y: 0 }, c)).toEqual(near(40, -5));
    expect(new THREE.Vector3(0, 0, 1).applyMatrix4(m).z).toBeCloseTo(2.5, 9);
  });
});

describe("a page drawn by the view the slide left was seen by", () => {
  it("is told so, and that it rests between one drawing of it and the next", () => {
    const away = new TalkAway(() => ({ model: { atoms: [], bonds: [] } as never }));
    const heard: [boolean, boolean][] = [];
    away.on((now) => void heard.push([now.by !== null, now.resting]));
    const turns = new TalkTurns();
    turns.put({ away: [] }, camera(1, 2, 3), away, true);
    turns.put({ away: [] }, camera(1, 2, 3), away);
    turns.put({ away: [] }, camera(1, 2, 3), away);
    turns.put({ away: [] }, camera(1, 2, 3), away, true);
    turns.rest(away);
    turns.rest(away);
    expect(heard).toEqual([[true, false], [false, false], [true, false], [false, true]]);
  });
});

describe("those made ready", () => {
  const none = { hasJoined: () => false };

  it("are ready once their letters are set, seen only while on their way, and told how far they are", () => {
    const turns = new TalkTurns();
    const t = new Turn("a", "b", "one", nowhere, null);
    t.drawn = new THREE.Group();
    const gone = turns.add(t);
    expect([turns.ready("a", "b", none), turns.ready("b", "a", none)]).toEqual([null, null]);
    t.isReady = true;
    expect(turns.ready("a", "b", none)).toBe("drawn");
    // (something joined to either: that goes as the other's comes)
    expect(turns.ready("a", "b", { hasJoined: (keys) => keys.includes("b") })).toBe("both");
    let told = 0;
    t.subscribe(() => void told++);
    const on = (at: number) => turns.show([{ a: "a", b: "b", at }, { a: "x", b: "y", at }]);
    on(0.5);
    on(0.5);
    expect([told, t.now(), turns.isOn("a", "b"), turns.isOn("x", "y")]).toEqual([1, 0.5, true, false]);
    // (with what the page round it is, from the moment it sets out)
    const [out, by] = [{ on: [], there: () => 0 }, { on: [], there: () => 0.5 }];
    turns.setOut([{ a: "a", b: "b", way: "drawn", from: 0, to: 1, was: 0, is: 1 }], camera(0, 0, 1), out);
    expect([t.now(), t.round]).toEqual([0, out]);
    turns.show([{ a: "a", b: "b", at: 0.25 }], by);
    expect([t.now(), t.round]).toEqual([0.25, by]);
    const page = new TalkAway(() => ({ model: { atoms: [], bonds: [] } as never }));
    turns.put({ away: ["a", "b"], turned: [{ a: "a", b: "b", way: "drawn", at: 0.5 }] }, camera(0, 0, 1), page);
    expect(t.drawn.visible).toBe(true);
    turns.put({ away: ["b"] }, camera(0, 0, 1), page);
    expect(t.drawn.visible).toBe(false);
    turns.show([]);
    expect(turns.isOn("a", "b")).toBe(false);
    gone();
    expect(turns.ready("a", "b", none)).toBeNull();
  });

  it("of several that become one together: something joined to any of them, and they go as the product comes, each of them standing", () => {
    const turns = new TalkTurns();
    const t = new Turn("a+x", "b", "one", nowhere, null);
    t.drawn = new THREE.Group();
    t.isReady = true;
    turns.add(t);
    expect(turns.ready("a+x", "b", none)).toBe("drawn");
    for (const joined of ["a", "x", "b"]) expect(turns.ready("a+x", "b", { hasJoined: (keys) => keys.includes(joined) })).toBe("both");
    const page = new TalkAway(() => ({ model: { atoms: [], bonds: [] } as never }));
    turns.show([{ a: "a+x", b: "b", at: 0.5 }]);
    turns.put({ away: ["b"], turned: [{ a: "a+x", b: "b", way: "both", at: 0.5, side: 0 }] }, camera(0, 0, 1), page);
    expect([...(page as unknown as { stand: Set<string> }).stand].sort()).toEqual(["a", "x"]);
  });
});
