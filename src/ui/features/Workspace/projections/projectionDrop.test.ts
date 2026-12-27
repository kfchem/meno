import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { cipMarksOf } from "../chem/cipMarks";
import type { Atom, Bond, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing, seenPlaces } from "./chair";
import { haworthDrawing } from "./haworth";
import { newmanDrawing } from "./newman";

/** R and S asked for on every atom, as *Show R/S* on the whole structure asks: no tool shows them by itself. */
const asked = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, stereoShown: true as const })) });

// Angles in degrees, counter-clockwise from the page's right, y up (as the model stores it). A drop is asked of utils/dropOutcome, as the page asks.
const rad = (deg: number) => (deg * Math.PI) / 180;
const angle = (from: { x: number; y: number }, to: { x: number; y: number }) => (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
const same = (p: number, q: number) => Math.abs((((p - q) % 360) + 540) % 360 - 180) < 1e-6;
const toward = (at: { x: number; y: number }, deg: number, r = 1.5 * L) => ({ x: at.x + r * Math.cos(rad(deg)), y: at.y + r * Math.sin(rad(deg)) });

/** A drawing with groups added: each a carbon on `on`, at `deg` and `length` from it; ids from 50. */
function withGroups(base: { atoms: Atom[]; bonds: Bond[] }, groups: { on: number; deg: number; length?: number }[]): Model {
  const atoms = [...base.atoms];
  const bonds = [...base.bonds];
  groups.forEach((g, i) => {
    const on = atoms.find((a) => a.id === g.on)!;
    const p = toward(on, g.deg, g.length ?? L);
    atoms.push({ id: 50 + i, el: "C", r: 0.9, x: p.x, y: p.y });
    bonds.push({ id: 150 + i, a: g.on, b: 50 + i, order: 1 });
  });
  return { atoms, bonds } as Model;
}

const drop = (model: Model, moving: number, pointer: { x: number; y: number }, free = false) => dropOutcome(model, moving, pointer, { x: 0, y: 0 }, free);
const movedTo = (out: ReturnType<typeof drop>) => {
  if (!("move" in out)) throw new Error(`no move: ${JSON.stringify(out)}`);
  return out.move;
};

describe("a group of a chair dragged round its ring atom", () => {
  // (the tool's chair, form 1; atom 0 - the left end, id 1 - has its axial position at 90 and its equatorial at -165, each a bond long)
  const chair = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
  const c0 = chair.atoms[0];
  it("rests at the equatorial position (-165) when let go toward -150, and at the axial (90) toward 60; held still, where the pointer is", () => {
    const m = withGroups(chair, [{ on: 1, deg: 90 }]);
    const eq = movedTo(drop(m, 50, toward(c0, -150)));
    expect(same(angle(c0, eq), -165)).toBe(true);
    expect(Math.hypot(eq.x - c0.x, eq.y - c0.y)).toBeCloseTo(L, 6);
    const ax = movedTo(drop(m, 50, toward(c0, 60)));
    expect(same(angle(c0, ax), 90)).toBe(true);
    // (and nowhere between: toward 180, where a 30-degree step would put it, the equatorial)
    expect(same(angle(c0, movedTo(drop(m, 50, toward(c0, 180)))), -165)).toBe(true);
    // (held still: exactly the pointer, between the two or not)
    for (const deg of [-150, 60, 180]) expect(movedTo(drop(m, 50, toward(c0, deg), true))).toEqual(toward(c0, deg));
  });

  it("changes places with the group at the other position, that group carried whole and turned with its bond", () => {
    // (a methyl axial, an ethyl equatorial: the methyl let go toward the equatorial)
    const m = withGroups(chair, [{ on: 1, deg: 90 }, { on: 1, deg: -165 }]);
    const eq = seenPlaces(chair, 0).find((p) => p.free.kind === "equatorial")!.place;
    m.atoms.push({ id: 60, el: "C", r: 0.9, x: eq.x - L, y: eq.y });
    m.bonds.push({ id: 160, a: 51, b: 60, order: 1 });
    const out = drop(m, 50, toward(c0, -150));
    if (!("swap" in out)) throw new Error(JSON.stringify(out));
    const at = new Map(out.swap.map((p) => [p.id, p]));
    expect(same(angle(c0, at.get(50)!), -165)).toBe(true);
    expect(same(angle(c0, at.get(51)!), 90)).toBe(true);
    expect(Math.hypot(at.get(51)!.x - c0.x, at.get(51)!.y - c0.y)).toBeCloseTo(L, 6);
    // (the ethyl's second atom turned with its first, as the dragged group's is: as far from it, and at the angle to its bond it was drawn at)
    const was51 = m.atoms.find((a) => a.id === 51)!;
    const was60 = m.atoms.find((a) => a.id === 60)!;
    expect(Math.hypot(at.get(60)!.x - at.get(51)!.x, at.get(60)!.y - at.get(51)!.y)).toBeCloseTo(Math.hypot(was60.x - was51.x, was60.y - was51.y), 6);
    expect(same(angle(at.get(51)!, at.get(60)!) - angle(c0, at.get(51)!), angle(was51, was60) - angle(c0, was51))).toBe(true);
    // (let go toward its own position: it stays there)
    expect(same(angle(c0, movedTo(drop(m, 50, toward(c0, 70)))), 90)).toBe(true);
  });

  it("takes a group drawn off both positions to the nearer free one, and leaves it to the general rule where both are held", () => {
    // (off both by more than a group turned clear of a label stands off its place: 145, the places -165 and 90)
    const m = withGroups(chair, [{ on: 1, deg: 145 }]);
    expect(same(angle(c0, movedTo(drop(m, 50, toward(c0, -150)))), -165)).toBe(true);
    expect(same(angle(c0, movedTo(drop(m, 50, toward(c0, 100)))), 90)).toBe(true);
    const full = withGroups(chair, [{ on: 1, deg: 145 }, { on: 1, deg: 90 }, { on: 1, deg: -165 }]);
    // (the 30-degree rule: 150, a place neither position is)
    expect(same(angle(c0, movedTo(drop(full, 50, toward(c0, 150)))), 150)).toBe(true);
  });
});

describe("a projection's group dragged and held still", () => {
  const chair = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
  const c0 = chair.atoms[0];
  it("a chair's equatorial methyl let go toward 120: the axial position as ever, held still the pointer itself", () => {
    const m = withGroups(chair, [{ on: 1, deg: -165 }]);
    expect(same(angle(c0, movedTo(drop(m, 50, toward(c0, 120)))), 90)).toBe(true);
    expect(movedTo(drop(m, 50, toward(c0, 120), true))).toEqual(toward(c0, 120));
  });

  it("changes places with no group when held still: it goes to the pointer, the other stays", () => {
    // (a methyl axial, a methyl equatorial: the axial one let go toward -120, nearer the equatorial)
    const m = withGroups(chair, [{ on: 1, deg: 90 }, { on: 1, deg: -165 }]);
    const p = toward(c0, -120, 1.2 * L);
    expect("swap" in drop(m, 50, p)).toBe(true);
    expect(drop(m, 50, p, true)).toEqual({ move: p });
  });

  it("let go with the pointer on another atom, held still or not, it does the same", () => {
    const m = withGroups(chair, [{ on: 1, deg: 90 }, { on: 1, deg: -165 }]);
    const other = m.atoms.find((a) => a.id === 51)!;
    const ring = m.atoms.find((a) => a.id === 2)!;
    for (const p of [{ x: other.x, y: other.y }, { x: ring.x, y: ring.y }]) expect(drop(m, 50, p, true)).toEqual(drop(m, 50, p, false));
  });

  it("a Haworth ring's group and a Newman pair's front group, held still: the pointer itself", () => {
    const h = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 1 });
    const up = seenPlaces(h, 1).find((p) => p.free.kind === "up")!;
    const c1 = h.atoms[1];
    const hm = withGroups(h, [{ on: 2, deg: 90, length: Math.hypot(up.place.x - c1.x, up.place.y - c1.y) }]);
    expect(same(angle(c1, movedTo(drop(hm, 50, toward(c1, -45)))), -90)).toBe(true);
    expect(movedTo(drop(hm, 50, toward(c1, -45), true))).toEqual(toward(c1, -45));
    const pair = newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
    const front = withGroups(pair, [{ on: 1, deg: 90 }, { on: 1, deg: 60 }]);
    const centre = { x: 0, y: 0 };
    expect(same(angle(centre, movedTo(drop(front, 51, toward(centre, 200)))), 210)).toBe(true);
    expect(movedTo(drop(front, 51, toward(centre, 200), true))).toEqual(toward(centre, 200));
  });

  it("a chair's methyl moved 10 degrees off its equatorial position: R and S of the ring read as before", () => {
    // (trans-1,2-dimethyl: both methyls equatorial, on the left end and the atom after it)
    const k1 = seenPlaces(chair, 1).find((p) => p.free.kind === "equatorial")!;
    const c1 = chair.atoms[1];
    const m = withGroups(chair, [{ on: 1, deg: -165 }, { on: c1.id, deg: angle(c1, k1.place), length: Math.hypot(k1.place.x - c1.x, k1.place.y - c1.y) }]);
    const marks = cipMarksOf(asked(m)).centres;
    expect(marks.get(c0.id)).toMatch(/^[RS]$/);
    expect(marks.get(c1.id)).toMatch(/^[RS]$/);
    for (const deg of [-155, -175]) {
      const to = movedTo(drop(m, 50, toward(c0, deg, L), true));
      const moved = { ...m, atoms: m.atoms.map((a) => (a.id === 50 ? { ...a, ...to } : a)) };
      const now = cipMarksOf(asked(moved)).centres;
      expect(now.get(c0.id), `${deg}`).toBe(marks.get(c0.id));
      expect(now.get(c1.id), `${deg}`).toBe(marks.get(c1.id));
    }
  });
});

describe("a group of a Haworth ring dragged round its ring atom", () => {
  it("rests straight down (-90) at the drawn length when let go toward -45, and straight up toward 135", () => {
    const h = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 1 });
    // (C-1, id 2: its up group at the drawn length)
    const k = 1;
    const up = seenPlaces(h, k).find((p) => p.free.kind === "up")!;
    const down = seenPlaces(h, k).find((p) => p.free.kind === "down")!;
    const c1 = h.atoms[k];
    const m = withGroups(h, [{ on: 2, deg: 90, length: Math.hypot(up.place.x - c1.x, up.place.y - c1.y) }]);
    const to = movedTo(drop(m, 50, toward(c1, -45)));
    expect(same(angle(c1, to), -90)).toBe(true);
    expect(Math.hypot(to.x - c1.x, to.y - c1.y)).toBeCloseTo(Math.hypot(down.place.x - c1.x, down.place.y - c1.y), 6);
    expect(same(angle(c1, movedTo(drop(m, 50, toward(c1, 135)))), 90)).toBe(true);
  });

  it("goes from up to down and from down to up at every atom, every other place of the ring held", () => {
    for (const size of [5, 6] as const) {
      const h = haworthDrawing({ at: { x: 0, y: 0 }, size, firstId: 1, firstBondId: 1 });
      const places = h.atoms.flatMap((a, k) => seenPlaces(h, k).map((p) => ({ on: a, deg: angle(a, p.place), length: Math.hypot(p.place.x - a.x, p.place.y - a.y) })));
      for (const [i, from] of places.entries()) {
        const j = places.findIndex((p, n) => n !== i && p.on === from.on);
        if (j < 0) continue;
        const m = withGroups(h, places.filter((_, n) => n !== i && n !== j).concat(from).map((p) => ({ ...p, on: p.on.id })));
        const moving = m.atoms[m.atoms.length - 1].id;
        const to = movedTo(drop(m, moving, toward(from.on, places[j].deg, places[j].length)));
        expect(same(angle(from.on, to), places[j].deg), `${size}-ring, place ${i}`).toBe(true);
      }
    }
  });
});

describe("a group of a Newman pair off every spoke of its atom's set", () => {
  const pair = newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
  const centre = { x: 0, y: 0 };
  it("rests at the nearest free spoke of its own set, a bond length from the centre", () => {
    // (a back group at 0, alone: the back's default set 30, 150, 270; let go toward 20, it rests at 30)
    const back = withGroups(pair, [{ on: 2, deg: 0 }]);
    const b = movedTo(drop(back, 50, toward(centre, 20)));
    expect(same(angle(centre, b), 30)).toBe(true);
    expect(Math.hypot(b.x, b.y)).toBeCloseTo(L, 6);
    // (a front group at 60 beside one at 90: the front's set 90, 210, 330, 90 held; toward 200, 210)
    const front = withGroups(pair, [{ on: 1, deg: 90 }, { on: 1, deg: 60 }]);
    expect(same(angle(centre, movedTo(drop(front, 51, toward(centre, 200)))), 210)).toBe(true);
    // (toward 100, where 90 is held: the nearest free one, 210 or 330 - never 90)
    const near = angle(centre, movedTo(drop(front, 51, toward(centre, 100))));
    expect(same(near, 210) || same(near, 330)).toBe(true);
  });

  it("rests at a free spoke of an eclipsed pair too, the back's group beside it 12 degrees on", () => {
    const m = withGroups(pair, [{ on: 1, deg: 90 }, { on: 1, deg: 60 }, { on: 2, deg: 102 }, { on: 2, deg: 222 }, { on: 2, deg: 342 }]);
    expect(same(angle(centre, movedTo(drop(m, 51, toward(centre, 205)))), 210)).toBe(true);
    // (not onto an atom drawn by hand on it)
    const held = { ...m, atoms: [...m.atoms, { id: 90, el: "N", r: 0.9, ...toward(centre, 210, L) }] } as Model;
    expect(drop(held, 51, toward(centre, 205))).toEqual({ stay: true });
  });
});
