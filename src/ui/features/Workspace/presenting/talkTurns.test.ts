/** A structure on its way to being another, as the view goes from one slide to the next or stays (./talkTurns; docs/PRESENTING.md, *One thing becoming another*): where on the screen it is. */
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { TalkTurns, Turn, viewBetween, type View } from "./talkTurns";

const camera = (x: number, y: number, zoom: number) => {
  const c = new THREE.OrthographicCamera(-400, 400, 300, -300, 0.1, 2000);
  c.position.set(x, y, 1000);
  c.zoom = zoom;
  return c;
};
const at = (t: Turn): View => ({ x: t.camera.position.x, y: t.camera.position.y, zoom: t.camera.zoom });
const [from, to] = [{ x: 10, y: 20 }, { x: 110, y: -40 }];
/** Two slides, the second twice as large: seen half as near. */
const across = () => new Turn("a", "b", { from, to, view: (end) => (end ? { x: 110, y: -39, zoom: 5 } : { x: 10, y: 20.5, zoom: 10 }) });

describe("a pair within a slide", () => {
  it("is seen by the page's own view, wherever that is", () => {
    const t = new Turn("a", "b", null);
    t.setOut({ was: 0, is: 1 }, camera(3, 4, 12));
    t.seenBy(camera(5, 6, 9), 0.3);
    expect(at(t)).toEqual({ x: 5, y: 6, zoom: 9 });
  });
});

describe("a pair from a slide to the next", () => {
  it("is seen as the page is as it sets out, and as the slide come to is once there - whatever the page's view does meanwhile", () => {
    const t = across();
    t.setOut({ was: 0, is: 1 }, camera(10, 20.5, 10));
    expect(at(t)).toEqual({ x: 0, y: 0.5, zoom: expect.closeTo(10, 9) });
    t.seenBy(camera(60, 90, 2), 1);
    expect(at(t)).toEqual({ x: 0, y: 1, zoom: expect.closeTo(5, 9) });
    t.seenBy(camera(60, 90, 2), 0.5);
    expect(at(t)).toEqual({ x: 0, y: 0.75, zoom: expect.closeTo(Math.sqrt(50), 9) });
  });

  it("goes back by the way it came, and turned about on its way goes on from how it is seen", () => {
    const t = across();
    t.setOut({ was: 1, is: 0 }, camera(110, -39, 5));
    expect(at(t)).toEqual({ x: 0, y: 1, zoom: expect.closeTo(5, 9) });
    t.seenBy(camera(0, 0, 1), 0);
    expect(at(t)).toEqual({ x: 0, y: 0.5, zoom: expect.closeTo(10, 9) });
    t.seenBy(camera(0, 0, 1), 0.4);
    const was = at(t);
    t.setOut({ was: 0.4, is: 1 }, camera(77, 77, 7));
    expect(at(t)).toEqual({ x: expect.closeTo(was.x, 9), y: expect.closeTo(was.y, 9), zoom: expect.closeTo(was.zoom, 9) });
  });

  it("nears evenly to the eye", () => {
    expect(viewBetween({ x: 0, y: 0, zoom: 1 }, { x: 4, y: 2, zoom: 16 }, 0.5)).toEqual({ x: 2, y: 1, zoom: expect.closeTo(4, 9) });
  });
});

describe("those made ready", () => {
  it("are ready once their letters are set, drawn while on their way, and told how far they are", () => {
    const turns = new TalkTurns();
    const t = new Turn("a", "b", null);
    const gone = turns.add(t);
    expect([turns.ready("a", "b"), turns.ready("b", "a")]).toEqual([false, false]);
    t.isReady = true;
    expect(turns.ready("a", "b")).toBe(true);
    let told = 0;
    t.subscribe(() => void told++);
    const drawn: unknown[] = [];
    const draw = (at: number) => turns.draw([{ a: "a", b: "b", at, much: 1 }, { a: "x", b: "y", at, much: 1 }], camera(0, 0, 1), (scene) => void drawn.push(scene));
    draw(0.5);
    draw(0.5);
    expect([drawn, told, t.now(), turns.isOn("a", "b"), turns.isOn("x", "y")]).toEqual([[t.scene, t.scene], 1, expect.objectContaining({ at: 0.5, much: 1 }), true, false]);
    // (with what the page round it is, from the moment it sets out)
    const [out, on] = [{ on: [], there: () => 0 }, { on: [], there: () => 0.5 }];
    turns.setOut([{ a: "a", b: "b", from: 0, to: 1, was: 0, is: 1 }], camera(0, 0, 1), out);
    expect(t.now()).toEqual({ at: 0, much: 1, round: out });
    turns.draw([{ a: "a", b: "b", at: 0.25, much: 1 }], camera(0, 0, 1), () => {}, on);
    expect(t.now().round).toBe(on);
    turns.draw([], camera(0, 0, 1), () => {});
    expect(turns.isOn("a", "b")).toBe(false);
    gone();
    expect(turns.ready("a", "b")).toBe(false);
  });
});
