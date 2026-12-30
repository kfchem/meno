// A molecule in 3D holds still as its atoms and bonds change (docs/LOOK.md, *Motion*): what stays of it is drawn where it was in every frame
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { DURATION } from "../../../theme/motion";
import { STYLE_3D } from "../../../../lib/chem/style3d";
import { besides, carried, comeTo, comings, comingStep, linesFrom, linesParting, middleGoes, middleMoved, partsOver, reindexed, solidWith, sticksOf, type Coming, type Parts } from "./heldStill";
import { bondLines, heldAs, magnifiedOf, solidOf } from "./molecule3d";
import { withoutParts } from "./partOf3d";
import type { Molecule3D, Turn3D } from "../store/types";

// ethanol of round numbers, made up here
const at: [string, number, number, number][] = [["C", -1.2, 0, 0], ["C", 0.2, 0.5, 0], ["O", 1.2, -0.5, 0], ["H", -1.3, -0.6, 0.9], ["H", -1.3, -0.6, -0.9], ["H", -1.9, 0.8, 0], ["H", 0.3, 1.1, 0.9], ["H", 0.3, 1.1, -0.9], ["H", 2.1, -0.1, 0]];
const pairs = [[0, 1], [1, 2], [0, 3], [0, 4], [0, 5], [1, 6], [1, 7], [2, 8]];
const ethanol = { id: 1, atoms: at.map(([el, x, y, z]) => ({ el, x, y, z })), bonds: pairs.map(([a1, a2]) => ({ a1, a2, order: 1 })), at: { x: 3, y: -2 } } as unknown as Molecule3D;
const TURN: Turn3D = [0.5, -0.5, 0.5, 0.5];
const FRAME = 1 / 60;
const without = (m: Molecule3D, atoms: number[], bonds: number[] = [], turn?: Turn3D) => ({ ...withoutParts(m, { atoms, bonds }, () => false, turn)!, id: m.id }) as Molecule3D;
const as = (m: Molecule3D): Parts => partsOver(null, m, true);

/** Where each atom kept of a change is drawn, frame by frame, as the page draws it: carried over, then its middle eased to where the document has it. */
function strays(was: Molecule3D, now: Molecule3D, turn?: Turn3D): number {
  const [from, to] = [solidOf(was, STYLE_3D).frames[0], solidOf(now, STYLE_3D).frames[0]];
  const parts = partsOver(as(was), now, true);
  const q = new THREE.Quaternion(...(turn ?? [0, 0, 0, 1]));
  const k = magnifiedOf(was);
  const kept = [...parts.from!.atoms].slice(0, parts.own.atoms).flatMap((old, i) => (old >= 0 ? [[old, i]] : []));
  const seen = (places: ArrayLike<number>, i: number, middle: THREE.Vector3) => new THREE.Vector3(places[3 * i], places[3 * i + 1], places[3 * i + 2]).multiplyScalar(k).applyQuaternion(q).add(middle);
  const middle = new THREE.Vector3(was.at.x, was.at.y, 0);
  const first = kept.map(([old]) => seen(from, old, middle));
  const by = middleMoved({ atoms: was.atoms, places: from }, { atoms: now.atoms, places: to }, parts.from!.atoms);
  middleGoes(middle, q, k, by);
  let most = 0;
  for (let f = 0; f < 60; f++) {
    kept.forEach(([, i], j) => {
      const d = seen(to, i, middle).sub(first[j]);
      most = Math.max(most, Math.hypot(d.x, d.y));
    });
    middle.lerp(new THREE.Vector3(now.at.x, now.at.y, middle.z), 0.2);
  }
  return most;
}

describe("a molecule whose atoms change", () => {
  it("keeps every atom it keeps where it was, in every frame: one deleted, several, all but one, a bond cut", () => {
    for (const turn of [undefined, TURN])
      for (const magnified of [undefined, 1.5]) {
        const m = { ...ethanol, ...(magnified ? { magnified } : {}) };
        for (const [atoms, bonds] of [[[8], []], [[0], []], [[0, 3, 4, 5], []], [[1, 2, 3, 4, 5, 6, 7, 8], []], [[], [0]]] as [number[], number[]][]) {
          const left = without(m, atoms, bonds, turn);
          expect(strays(m, left, turn)).toBeLessThan(1e-5);
          // (and its undo)
          expect(strays(left, m, turn)).toBeLessThan(1e-5);
        }
      }
  });

  it("keeps them so as atoms are added", () => {
    const added = [...ethanol.atoms, { el: "H", x: 1.2, y: -1.5, z: 0 }, { el: "H", x: 4, y: 0, z: 2 }];
    const more = { ...ethanol, atoms: added, at: heldAs(ethanol, added, TURN) } as Molecule3D;
    expect(strays(ethanol, more, TURN)).toBeLessThan(1e-5);
  });

  it("would kick aside by the middle's whole move, were its places alone told anew", () => {
    // (the fault this is for: 0.287 A of middle, 20.7 px at 60 px to a unit)
    const left = without(ethanol, [8]);
    const by = middleMoved({ atoms: ethanol.atoms, places: solidOf(ethanol, STYLE_3D).frames[0] }, { atoms: left.atoms, places: solidOf(left, STYLE_3D).frames[0] }, partsOver(as(ethanol), left, true).from!.atoms);
    expect(by.length() * 60).toBeCloseTo(20.66, 1);
    expect(left.at.x - ethanol.at.x).toBeCloseTo(-by.x, 6);
  });

  it("tells an atom by itself, then by its place, then, as many as before, by its number; another molecule is none of it", () => {
    const from = (now: Molecule3D["atoms"]) => partsOver(as(ethanol), { atoms: now, bonds: [] }, false).from && [...partsOver(as(ethanol), { atoms: now, bonds: [] }, false).from!.atoms];
    const [a, b, c] = ethanol.atoms;
    expect(from([c, a])).toEqual([2, 0]);
    expect(from([{ ...c, el: "N" }, { ...a }])).toEqual([2, 0]);
    expect(from(ethanol.atoms.map((x, i) => (i === 8 ? { ...x, x: 9 } : x)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(from([a, b, { el: "H", x: 9, y: 9, z: 9 }])).toEqual([0, 1, -1]);
    // (a file opened in its place, its molecule under the same number)
    expect(from(ethanol.atoms.map((x) => ({ ...x, x: x.x + 7 })).slice(0, 8))).toBeNull();
    expect(from([a, ...ethanol.atoms.slice(1, 8).map((x) => ({ ...x, z: x.z + 7 }))])).toBeNull();
  });
});

describe("what comes and goes of a molecule", () => {
  it("is drawn after its own atoms, each hanging on the nearest that stays, and lies where it was till it goes", () => {
    // (a methyl deleted: its carbon and its hydrogens all go into the carbon it was on)
    const left = without(ethanol, [0, 3, 4, 5]);
    const parts = partsOver(as(ethanol), left, true);
    expect(parts.own).toEqual({ atoms: 5, bonds: 4 });
    expect(parts.atoms.slice(0, 5)).toEqual(left.atoms);
    expect(parts.atoms.slice(5)).toEqual([0, 3, 4, 5].map((i) => ethanol.atoms[i]));
    expect([...parts.into]).toEqual([-1, -1, -1, -1, -1, 0, 0, 0, 0]);
    expect(parts.bonds.slice(4).map((b) => [b.a1, b.a2])).toEqual([[5, 0], [5, 6], [5, 7], [5, 8]]);
    expect(besides(parts)).toBe(true);
    const solid = solidWith(solidOf(left, STYLE_3D), solidOf(ethanol, STYLE_3D), parts, ethanol.atoms, left.atoms);
    const gap = (p: ArrayLike<number>, i: number, k: number) => Math.hypot(...[0, 1, 2].map((x) => p[3 * i + x] - p[3 * k + x]));
    expect(gap(solid.frames[0], 5, 0)).toBeCloseTo(gap(solidOf(ethanol, STYLE_3D).frames[0], 0, 1), 5);
    // (as large as it was; no part of the molecule's reach or its shade)
    expect(solid.sizes.primary[5]).toBe(solidOf(ethanol, STYLE_3D).sizes.primary[0]);
    expect([...solid.radii.primary.slice(5), ...solid.extent.primary.slice(5)]).toEqual(new Array(8).fill(0));
    expect(solid.reach).toEqual(solidOf(left, STYLE_3D).reach);
  });

  it("comes and goes where it is, hanging on none or on two as near", () => {
    expect([...partsOver(as(ethanol), without(ethanol, [1]), true).into].at(-1)).toBe(-1);
    const salt = { ...ethanol, atoms: [...ethanol.atoms, { el: "Na", x: 5, y: 5, z: 5 }] } as Molecule3D;
    expect([...partsOver(as(salt), without(salt, [9]), true).into].at(-1)).toBe(-1);
  });

  it("is let go of once it has gone, and the molecule is drawn as it is: the same lists", () => {
    const left = without(ethanol, [8]);
    const going = partsOver(as(ethanol), left, true);
    const after = partsOver(going, left, false);
    expect(besides(after)).toBe(false);
    expect(after.atoms).toBe(left.atoms);
    expect(after.bonds).toBe(left.bonds);
    expect([...after.from!.atoms]).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // (its atoms' own numbers stay theirs, one before them gone)
    const first = as(ethanol);
    expect(partsOver(first, without(ethanol, [0]), true).ids).toEqual([...first.ids.slice(1), first.ids[0]]);
  });

  it("takes `base`, from the frame of the change on, and turns back from where it is drawn", () => {
    const left = without(ethanol, [8]);
    const going = partsOver(as(ethanol), left, true);
    let list = comings(new Map(), going.from!.atoms, going.own.atoms);
    expect([...list.keys()]).toEqual([8]);
    expect(comeTo(list.get(8)!)).toBe(1);
    let frames = 0;
    // (a frame slow to come counts as one on time)
    const seen = [1];
    while (comingStep(list, frames ? FRAME : 0.5)) {
      frames++;
      seen.push(comeTo(list.get(8)!));
    }
    expect(frames).toBe(Math.ceil(DURATION.base * 60) - 1);
    seen.forEach((v, k) => k && expect(v).toBeLessThan(seen[k - 1]));
    // (undone in the middle: the same atom, from what is drawn then)
    list = comings(new Map(), going.from!.atoms, going.own.atoms);
    for (let k = 0; k < 5; k++) comingStep(list, FRAME);
    const drawn = comeTo(list.get(8)!);
    expect(drawn).toBeGreaterThan(0.1);
    expect(drawn).toBeLessThan(0.9);
    const back = partsOver(going, ethanol, true);
    expect([...back.from!.atoms]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const again = comings(list, back.from!.atoms, back.own.atoms);
    expect(comeTo(again.get(8)!)).toBeCloseTo(drawn, 9);
    while (comingStep(again, FRAME));
    expect(again.size).toBe(0);
    // (another change meanwhile leaves one on its way as far as it is)
    const kept: Coming = { from: 0, to: 1, ms: 40 };
    expect(comings(new Map([[2, kept]]), Int32Array.from([0, 2]), 2).get(1)).toBe(kept);
  });

  it("has what is told by index told by the indices as they are now", () => {
    const from = Int32Array.from([0, 2, 3, -1]);
    expect([...carried([1, 2, 3, 4], from, 1, () => 9)]).toEqual([1, 3, 4, 9]);
    expect([...carried([1, 10, 2, 20, 3, 30, 4, 40], from, 2, (k) => k)]).toEqual([1, 10, 3, 30, 4, 40, 6, 7]);
    const map = new Map([[1, "gone"], [2, "kept"]]);
    reindexed(map, from);
    expect([...map]).toEqual([[1, "kept"]]);
    // (a bond of two sticks after one of one: the second from the one there was; one that has come, from none)
    expect([...linesFrom([0, 1, 1, 2], [0, 0, 1, 2, 2, 3], Int32Array.from([0, 2, 1, -1]))]).toEqual([0, 0, 3, 1, 2, -1]);
  });
});

describe("a bond of another order", () => {
  const ordered = (order: number) => ({ ...ethanol, bonds: ethanol.bonds.map((b, i) => (i === 1 ? { ...b, order } : b)) }) as Molecule3D;
  const places = solidOf(ethanol, STYLE_3D).frames[0];
  const linesOf = (m: Molecule3D) => bondLines(m, places, 0.1);
  const at = (l: { a: THREE.Vector3; r: number }) => [...l.a.toArray(), l.r];
  const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

  it("is drawn with the more of the two's sticks, which start on the one there was and end where the other has them", () => {
    for (const [was, now, count] of [[1, 2, 2], [1, 3, 3], [2, 1, 2], [3, 2, 3], [2, 3, 3]] as const) {
      const parts = partsOver(as(ordered(was)), ordered(now), true);
      expect(parts.bonds[1].order).toBe(count);
      expect([...parts.orders]).toEqual([[1, was]]);
      const drawn = (s: [number, number, number]) => linesParting(parts.bonds, new Map([[1, s]]), (bonds) => linesOf({ ...ethanol, bonds }));
      for (const [order, m] of [[was, ordered(was)], [now, ordered(now)]] as const) {
        // (every stick of any thickness lies on one the order has, and each of those has one on it)
        const sticks = drawn(sticksOf(order)).slice(1, 1 + count).filter((l) => l.r > 0).map(at);
        const own = linesOf(m).slice(1, 1 + order).map(at);
        for (const s of sticks) expect(own.some((o) => o.every((v, i) => Math.abs(v - s[i]) < 1e-6))).toBe(true);
        for (const o of own) expect(sticks.some((s) => o.every((v, i) => Math.abs(v - s[i]) < 1e-6))).toBe(true);
      }
      // (half over, each stick is half way)
      const [a, b, half] = [drawn(sticksOf(was)), drawn(sticksOf(now)), drawn(sticksOf(was).map((v, k) => (v + sticksOf(now)[k]) / 2) as [number, number, number])];
      half.forEach((l, k) => near(at(l), at(a[k]).map((v, i) => (v + at(b[k])[i]) / 2)));
    }
  });

  it("goes over again from what is drawn, and is let go of once there; one of as many sticks is as it is at once", () => {
    const one = partsOver(as(ordered(1)), ordered(2), true);
    const two = partsOver(one, ordered(1), true);
    expect(two.bonds[1].order).toBe(2);
    expect(two.orders.has(1)).toBe(true);
    // (an atom deleted meanwhile leaves its sticks on their way)
    const less = without(ordered(2), [8]);
    expect([...partsOver(one, less, true).orders]).toEqual([[1, 2]]);
    expect(partsOver(two, ordered(1), false).bonds).toEqual(ordered(1).bonds);
    expect(besides(partsOver(as(ordered(1)), ordered(4), true))).toBe(false);
  });
});
