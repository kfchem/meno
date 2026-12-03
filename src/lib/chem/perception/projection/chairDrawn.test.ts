import { describe, expect, it } from "vitest";
import { CHAIR_PLACE_TOLERANCE, chairPictureOf, type ChairPicture, type ChairPoint } from "./chairDrawn";
import { chair, flipped } from "./solids";
import { drawn } from "./views";

// Known answers from the solid's own geometry (./solids) and the convention that a drawing in perspective is seen from above: a ring is drawn
// as a chair where its places lie on a chair's level picture and its near and far are in the picture's order - the numbers of its depths
// are not compared.

/** The picture of the chair (or its flip) in form `form`, its middle at `at`, each bond `length` long, depths as the picture has them. */
function picture(form: 0 | 1, flip: boolean, at = { x: 0, y: 0 }, length = 1): ChairPoint[] {
  const atoms = drawn(flip ? flipped(chair()) : chair(), form)!.atoms.slice(0, 6);
  const m = { x: atoms.reduce((s, p) => s + p.x, 0) / 6, y: atoms.reduce((s, p) => s + p.y, 0) / 6 };
  return atoms.map((p) => ({ x: at.x + (p.x - m.x) * length, y: at.y + (p.y - m.y) * length, z: p.z * length }));
}

/**
 * How far a ring lies from the picture it was found on, in bonds, its depths too: 0 where it is that picture. (The chair in form 1 is the
 * flipped chair in form 0 begun from its fourth atom: the first that fits, form 0, is the answer for both, as the tools have it.)
 */
function offPicture(ring: readonly ChairPoint[], found: ChairPicture): number {
  const p = picture(found.form, found.flip, found.at, found.scale);
  return Math.max(...ring.map((q, i) => {
    const on = p[(found.turn + found.way * i + 6) % 6];
    return Math.hypot(q.x - on.x, q.y - on.y, q.z! - on.z!) / found.scale;
  }));
}

const FOUR = [
  [0, false],
  [0, true],
  [1, false],
  [1, true],
] as const;

describe("a ring drawn as a chair", () => {
  it.each(FOUR)("finds the picture of form %i (flipped: %s) as it is, also shifted and drawn 1.7 bonds long, from any of its atoms and either way round", (form, flip) => {
    for (const p of [picture(form, flip), picture(form, flip, { x: 12.5, y: -3 }, 1.7)]) {
      for (let turn = 0; turn < 6; turn++) {
        for (const way of [1, -1]) {
          const ring = p.map((_, i) => p[(turn + way * i + 6) % 6]);
          const found = chairPictureOf(ring);
          expect(found).not.toBeNull();
          expect(offPicture(ring, found!)).toBeLessThan(1e-9);
        }
      }
    }
    expect(chairPictureOf(picture(form, flip, { x: 12.5, y: -3 }, 1.7))!.scale).toBeCloseTo(1.7, 9);
  });

  it("answers the form a picture was drawn in, or the form 0 picture that is the same drawing", () => {
    expect(chairPictureOf(picture(0, false))).toMatchObject({ form: 0, flip: false, turn: 0, way: 1 });
    expect(chairPictureOf(picture(0, true))).toMatchObject({ form: 0, flip: true, turn: 0, way: 1 });
    expect(chairPictureOf(picture(1, false))).toMatchObject({ form: 0, flip: true, turn: 3, way: 1 });
    expect(chairPictureOf(picture(1, true))).toMatchObject({ form: 0, flip: false, turn: 3, way: 1 });
  });

  it.each(FOUR)("goes by the order of near and far, not the numbers: form %i (flipped: %s) with every depth tripled, or each replaced by its rank", (form, flip) => {
    const p = picture(form, flip);
    const same = chairPictureOf(p);
    expect(chairPictureOf(p.map((q) => ({ ...q, z: q.z! * 3 })))).toEqual(same);
    const ranks = p.map((q) => ({ ...q, z: 1 + p.filter((r) => r.z! < q.z!).length }));
    expect(chairPictureOf(ranks)).toEqual(same);
  });

  it.each(FOUR)("is none for form %i (flipped: %s) with one depth missing, or the near and far of two atoms exchanged", (form, flip) => {
    const p = picture(form, flip);
    for (let i = 0; i < 6; i++) expect(chairPictureOf(p.map((q, j) => (j === i ? { x: q.x, y: q.y } : q)))).toBeNull();
    for (let i = 0; i < 6; i++) {
      for (let j = i + 1; j < 6; j++) {
        if (Math.abs(p[i].z! - p[j].z!) < 1e-6) continue;
        const swapped = p.map((q, k) => (k === i ? { ...q, z: p[j].z } : k === j ? { ...q, z: p[i].z } : q));
        expect(chairPictureOf(swapped), `${i} and ${j}`).toBeNull();
      }
    }
  });

  it.each(FOUR)("holds each place to a part in ten thousand of a bond: form %i (flipped: %s), one place moved by 2e-4 of a bond is none, by 2e-5 found", (form, flip) => {
    const p = picture(form, flip);
    expect(CHAIR_PLACE_TOLERANCE).toBe(1e-4);
    // (atom 3: the first bond, which sets the scale, is not changed)
    const moved = (by: number) => p.map((q, k) => (k === 3 ? { ...q, x: q.x + by } : q));
    expect(chairPictureOf(moved(2e-4))).toBeNull();
    expect(chairPictureOf(moved(2e-5))).not.toBeNull();
  });

  it.each(FOUR)("is none for form %i (flipped: %s) turned 10 degrees in the plane", (form, flip) => {
    const t = (10 * Math.PI) / 180;
    const turned = picture(form, flip).map((q) => ({ x: q.x * Math.cos(t) - q.y * Math.sin(t), y: q.x * Math.sin(t) + q.y * Math.cos(t), z: q.z }));
    expect(chairPictureOf(turned)).toBeNull();
  });

  it("is none for a flat regular hexagon with depths, and for a ring that is not of six", () => {
    const hexagon = Array.from({ length: 6 }, (_, k) => ({ x: Math.cos((k * Math.PI) / 3), y: Math.sin((k * Math.PI) / 3), z: k % 2 ? 0.2 : -0.2 }));
    expect(chairPictureOf(hexagon)).toBeNull();
    expect(chairPictureOf(picture(0, false).slice(0, 5))).toBeNull();
  });
});
