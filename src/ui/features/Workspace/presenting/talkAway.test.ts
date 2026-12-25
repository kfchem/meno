/**
 * What of the page is away in a talk, or drawn elsewhere than it lies (docs/PRESENTING.md, *One thing becoming another*): what each
 * drawing is told of it, and where a thing's own group stands.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { EditorState } from "../store/types";
import type { Relation } from "../../../../lib/chem/relation";
import { putPlaced, relationAway, TalkAway, type AwayNow } from "./talkAway";

const atom = (id: number) => ({ id, el: "C", x: id, y: 0, r: 0.3 });
/** Two ethanes: atoms 1 and 2, and 5 and 6. */
const page = () => ({ model: { atoms: [1, 2, 5, 6].map(atom), bonds: [{ id: 3, a: 1, b: 2, order: 1 }, { id: 7, a: 5, b: 6, order: 1 }] } }) as unknown as EditorState;
const moved = (x: number) => new THREE.Matrix4().makeTranslation(x, 0, 0);
const told = () => {
  const away = new TalkAway(page);
  const heard: AwayNow[] = [];
  away.on((now) => heard.push(now));
  return { away, heard };
};

describe("what is drawn elsewhere than it lies", () => {
  it("is said by its key; what is of one structure's atoms goes with it, what is of two lies where it does", () => {
    const { away } = told();
    const at = moved(3);
    away.put([], new Map([["structure:5", at], ["caption:1", moved(1)]]));
    const now = away.now;
    expect(now.any).toBe(true);
    expect(now.placed.get("caption:1")!.elements[12]).toBe(1);
    expect(now.placedOf([6])).toBe(at);
    expect(now.placedOf([5, 6])).toBe(at);
    expect(now.placedOf([1, 6])).toBeUndefined();
    expect(now.placedOf([1])).toBeUndefined();
  });

  it("leaves what is of a structure that stands there still, though the structure is drawn otherwise", () => {
    const { away } = told();
    away.put(["structure:1", "structure:5"], undefined, new Set(["structure:1"]));
    expect([away.now.atom(2), away.now.anyOf([2]), away.now.anyOf([6]), away.now.anyOf([2, 6])]).toEqual([true, false, true, true]);
  });

  it("is told of at each drawing while anything goes, and once more after the last, though nothing else is other than it was", () => {
    const { away, heard } = told();
    away.put(["caption:2"], new Map([["caption:1", moved(1)]]));
    away.rest();
    expect(heard.map((n) => [n.placed.size, n.resting, n.keys])).toEqual([[1, false, ["caption:2"]], [0, true, ["caption:2"]]]);
    // (nothing goes any more: what was put off while it rested is done now)
    away.put(["caption:2"]);
    expect([heard.length, away.now.resting]).toEqual([3, false]);
    away.put(["caption:2"]);
    away.rest();
    expect(heard.length).toBe(3);
  });

  it("knows whether anything on the page is of a structure's atoms", () => {
    const { away } = told();
    const go = away.join(() => [6]);
    expect([away.hasJoined(["structure:5"]), away.hasJoined(["structure:1"]), away.hasJoined(["caption:5"])]).toEqual([true, false, false]);
    go();
    expect(away.hasJoined(["structure:5"])).toBe(false);
  });
});

describe("an arrow between atoms, or an orbital", () => {
  const [on, across, orbital] = [
    { id: 1, kind: "link", ends: [{ atom: 1 }, { atom: 2 }] },
    { id: 2, kind: "link", ends: [{ atom: 2 }, { atom: 5 }] },
    { id: 3, kind: "orbital", ends: [{ atom: 6 }] },
  ] as unknown as Relation[];
  const gone = (put: (away: TalkAway) => void) => {
    const { away } = told();
    put(away);
    return [on, across, orbital].map((r) => relationAway(away.now, r, page().model as never));
  };
  it("is not there while it is away itself, or a structure it is drawn on is", () => {
    expect(gone(() => {})).toEqual([false, false, false]);
    expect(gone((a) => a.put(["relation:3"]))).toEqual([false, false, true]);
    expect(gone((a) => a.put(["structure:1"]))).toEqual([true, true, false]);
  });
  it("is not there on a structure drawn between it and another, though that one's marks are: it goes with that drawing", () => {
    expect(gone((a) => a.put(["structure:1", "structure:5"], undefined, new Set(["structure:5"])))).toEqual([true, true, true]);
  });
  it("is there on its way itself, whatever its structure does; and on a structure moved whole, going with it", () => {
    expect(gone((a) => a.put(["structure:1", "structure:5"], new Map([["relation:3", moved(1)]])))).toEqual([true, true, false]);
    expect(gone((a) => a.put(["structure:5"], new Map([["structure:5", moved(1)]]), new Set(["structure:5"])))).toEqual([false, false, false]);
  });
});

describe("a thing's own group", () => {
  const where = (g: THREE.Object3D) => new THREE.Vector3(1, 0, 0).applyMatrix4((g.updateMatrixWorld(), g.matrixWorld)).toArray();
  it("stands where the thing is drawn, moved from where it lies, and lies there again after", () => {
    const g = new THREE.Group();
    g.position.set(10, 0, 0);
    // (twice as large about the page's middle: the group's own place goes with it)
    const twice = new THREE.Matrix4().makeScale(2, 2, 1);
    putPlaced(g, twice);
    expect(where(g)).toEqual([22, 0, 0]);
    putPlaced(g, twice);
    expect(where(g)).toEqual([22, 0, 0]);
    putPlaced(g, undefined);
    expect(where(g)).toEqual([11, 0, 0]);
  });

  it("that lies where it does is left alone", () => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = true;
    g.matrixWorldNeedsUpdate = false;
    putPlaced(g, undefined);
    expect(g.matrixWorldNeedsUpdate).toBe(false);
  });
});
