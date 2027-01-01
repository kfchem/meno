import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { cipMarksOf } from "../chem/cipMarks";
import { identityOfStructure } from "../chem/identityOf";
import { createWorkspaceDocument } from "../document";
import { storeOf } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing, flipChairMoves, seenPlaces } from "./chair";
import { carriedWith } from "./extend";
import { haworthDrawing } from "./haworth";
import { projectionsIn } from "./rings";

// A group of more than one atom dragged by its first round its ring atom (docs/EDITOR-2D.md, *Projections*), asked of utils/dropOutcome as the
// page asks it. The known answers: the whole group keeps its shape - every distance in it, and from it to its ring atom - and its own centres,
// and it comes to lie as *Flip chair* lays a group, turned with its bond.

type P = { x: number; y: number };
const atom = (id: number, at: P, el = "C") => ({ id, el, r: 0.9, x: at.x, y: at.y }) as Atom;
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}) => ({ id, a, b, order: 1, ...more }) as Bond;
const turned = (from: P, to: P, by: number, r = L): P => {
  const a = Math.atan2(to.y - from.y, to.x - from.x) + (by * Math.PI) / 180;
  return { x: to.x + r * Math.cos(a), y: to.y + r * Math.sin(a) };
};
const apart = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
const get = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const place = (d: Parameters<typeof seenPlaces>[0], k: number, kind: string) => seenPlaces(d, k).find((p) => p.free.kind === kind)!.place;

/** The drawing after `moving` is let go at `pointer`, through the page's own store, and what the drop was. */
function dropped(m: Model, moving: number, pointer: P, free = false) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
  const st = storeOf(doc).getState();
  const out = dropOutcome(m, moving, pointer, { x: 0, y: 0 }, free);
  const before = doc.history().undoDepth;
  if ("move" in out) st.moveAtom(moving, out.move.x, out.move.y, out.along);
  else if ("swap" in out) st.placeSolid(out.swap, "swap groups");
  return { m: doc.getState().model, out, steps: doc.history().undoDepth - before };
}

const chair = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
/** The chair with an ethyl on ring atom `k` at `kind`, its CH3 bent `by` degrees from the bond's own line: atoms 50, 51. */
function withEthyl(k: number, kind: string, by: number): Model {
  const root = chair.atoms[k];
  const at = place(chair, k, kind);
  return { atoms: [...chair.atoms, atom(50, at), atom(51, turned(root, at, by))], bonds: [...chair.bonds, bond(150, root.id, 50), bond(151, 50, 51)] };
}

describe("a longer group of a chair dragged by its first atom", () => {
  it("an ethyl goes whole to the other place, and lies as Flip chair would lay it: at every atom, from either place, bent either way", () => {
    for (let k = 0; k < 6; k++) {
      for (const [from, to] of [["equatorial", "axial"], ["axial", "equatorial"]]) {
        for (const by of [60, -60]) {
          const m = withEthyl(k, from, by);
          const root = chair.atoms[k];
          const goal = place(chair, k, to);
          const { m: now, out, steps } = dropped(m, 50, goal);
          const said = `atom ${k}, ${from} to ${to}, ${by}`;
          expect("move" in out, said).toBe(true);
          expect(steps, said).toBe(1);
          expect(apart(get(now, 50), goal), said).toBeLessThan(1e-9);
          expect(apart(get(now, 51), turned(root, goal, by)), said).toBeLessThan(1e-9);
          expect(apart(get(now, 51), root), said).toBeCloseTo(Math.sqrt(3) * L, 6);
          for (const a of chair.atoms) expect(get(now, a.id)).toEqual(get(m, a.id));
        }
      }
    }
  });

  it("turns as Flip chair turns it: the angle at its CH2 the same by either way", () => {
    const m = withEthyl(0, "equatorial", 60);
    const flip = flipChairMoves(m, chair.ring);
    const byDrag = dropped(m, 50, place(chair, 0, "axial")).m;
    const [f, r] = [new Map([...flip!]), chair.atoms[0].id];
    const angleAt = (p: P, q: P, s: P) => Math.atan2((p.x - q.x) * (s.y - q.y) - (p.y - q.y) * (s.x - q.x), (p.x - q.x) * (s.x - q.x) + (p.y - q.y) * (s.y - q.y));
    expect(angleAt(get(byDrag, r), get(byDrag, 50), get(byDrag, 51))).toBeCloseTo(angleAt(f.get(r)!, f.get(50)!, f.get(51)!), 9);
  });

  it("let go toward its own place it stays there, its own CH3 under the pointer or not", () => {
    const m = withEthyl(0, "equatorial", 60);
    for (const p of [get(m, 50), get(m, 51)]) {
      const now = dropped(m, 50, p).m;
      for (const a of m.atoms) expect(apart(get(now, a.id), a)).toBeLessThan(1e-9);
    }
  });

  it("held still it goes whole to exactly where the pointer is, merged into nothing", () => {
    const m = withEthyl(0, "equatorial", 60);
    const p = { x: chair.atoms[0].x - 1.2 * L, y: chair.atoms[0].y + 0.9 * L };
    const { m: now, steps } = dropped(m, 50, p, true);
    expect(steps).toBe(1);
    expect(get(now, 50)).toMatchObject(p);
    expect(apart(get(now, 51), p)).toBeCloseTo(L, 9);
    expect(now.atoms).toHaveLength(m.atoms.length);
    // (and to where its own CH3 was: that goes with it, and is not in its way)
    const own = get(m, 51);
    expect(get(dropped(m, 50, own, true).m, 50)).toMatchObject({ x: own.x, y: own.y });
  });

  it("changes places with the group at the other place, both whole, as one step", () => {
    const m = withEthyl(0, "equatorial", 60);
    const root = chair.atoms[0];
    const ax = place(chair, 0, "axial");
    m.atoms.push(atom(60, ax, "O"), atom(61, turned(root, ax, 60)));
    m.bonds.push(bond(160, root.id, 60), bond(161, 60, 61));
    const { m: now, out, steps } = dropped(m, 50, ax);
    expect("swap" in out).toBe(true);
    expect(steps).toBe(1);
    expect(apart(get(now, 50), ax)).toBeLessThan(1e-9);
    expect(apart(get(now, 60), get(m, 50))).toBeLessThan(1e-9);
    for (const [p, q] of [[50, 51], [60, 61]]) expect(apart(get(now, p), get(now, q))).toBeCloseTo(L, 9);
  });

  it("the group not dragged is turned with its bond, as the dragged one is: at every atom, from either place, bent either way", () => {
    for (let k = 0; k < 6; k++)
      for (const [mine, theirs] of [["equatorial", "axial"], ["axial", "equatorial"]])
        for (const by of [60, -60]) {
          const [root, from, to] = [chair.atoms[k], place(chair, k, theirs), place(chair, k, mine)];
          const m = withEthyl(k, theirs, by);
          m.atoms.push(atom(60, to, "O"));
          m.bonds.push(bond(160, root.id, 60));
          const { m: now, out } = dropped(m, 60, from);
          const said = `atom ${k}, ${theirs} to ${mine}, ${by}`;
          expect("swap" in out, said).toBe(true);
          expect(apart(get(now, 50), to), said).toBeLessThan(1e-9);
          expect(apart(get(now, 51), turned(root, to, by)), said).toBeLessThan(1e-9);
          // (no nearer the ring atom they hang from than it was: moved without a turn, a quarter of a bond from it at half of these)
          expect(apart(get(now, 51), root), said).toBeCloseTo(apart(get(m, 51), root), 6);
        }
  });

  it("the group not dragged keeps what it says: a wedged centre in it its hand, a label between two atoms its end on each", () => {
    // (a 1-hydroxyethyl; and an ester written on one label)
    const m = withEthyl(0, "axial", 60);
    const root = chair.atoms[0];
    m.atoms.push(atom(52, turned(root, get(m, 50), -60), "O"), atom(60, place(chair, 0, "equatorial"), "O"));
    m.bonds.push(bond(152, 50, 52, { stereo: "up" } as Partial<Bond>), bond(160, root.id, 60));
    m.atoms = m.atoms.map((a) => ({ ...a, stereoShown: true as const }));
    const was = cipMarksOf(m).centres;
    expect(was.get(50)).toMatch(/^[RS]$/);
    expect(cipMarksOf(dropped(m, 60, place(chair, 0, "axial")).m).centres.get(50)).toBe(was.get(50));

    // (from an equatorial place, along whose bond it is read; an axial one is upright)
    for (let k = 0; k < 6; k++) {
      const from = place(chair, k, "equatorial");
      const e = withEthyl(k, "equatorial", 0);
      e.atoms = e.atoms.map((a) => (a.id === 50 ? { ...a, el: "C(O)O" } : a));
      e.atoms.push(atom(60, place(chair, k, "axial"), "F"));
      e.bonds.push(bond(160, chair.atoms[k].id, 60));
      const said = identityOfStructure(e);
      const { m: now, out } = dropped(e, 60, from);
      expect("swap" in out).toBe(true);
      expect(said.unread, `atom ${k}`).toEqual([]);
      expect(identityOfStructure(now), `atom ${k}`).toEqual(said);
    }
  });

  it("a second chair in the group not dragged is moved, never turned", () => {
    const at = place(chair, 0, "equatorial");
    const two = chairDrawing({ at: { x: -5 * L, y: 0 }, firstId: 20, firstBondId: 200 });
    const from = two.atoms[3];
    const p = place(two, 3, "equatorial");
    const o = { x: at.x - L, y: at.y };
    const m: Model = {
      atoms: [...chair.atoms, atom(50, at), atom(51, o, "O"), ...two.atoms.map((a) => ({ ...a, x: a.x + o.x - p.x, y: a.y + o.y - p.y })), atom(60, place(chair, 0, "axial"), "F")],
      bonds: [...chair.bonds, ...two.bonds, bond(150, chair.atoms[0].id, 50), bond(152, 50, 51), bond(153, 51, from.id), bond(160, chair.atoms[0].id, 60)],
    };
    const { m: now, out } = dropped(m, 60, at);
    expect("swap" in out).toBe(true);
    expect(projectionsIn(now)).toHaveLength(2);
    for (const a of [51, ...two.atoms.map((x) => x.id)]) for (const axis of ["x", "y"] as const) expect(get(now, a)[axis] - get(m, a)[axis]).toBeCloseTo(get(now, 50)[axis] - get(m, 50)[axis], 9);
  });

  it("keeps the configuration of a centre in it, and turns its ring atom's, as a group of one atom does", () => {
    // (a 1-hydroxyethyl, its OH wedged, beside a methyl on the next atom)
    const m = withEthyl(0, "equatorial", 60);
    const ch3 = place(chair, 1, "equatorial");
    m.atoms.push(atom(52, turned(chair.atoms[0], get(m, 50), -60), "O"), atom(70, ch3));
    m.bonds.push(bond(152, 50, 52, { stereo: "up" } as Partial<Bond>), bond(170, chair.atoms[1].id, 70));
    m.atoms = m.atoms.map((a) => ({ ...a, stereoShown: true as const }));
    const was = cipMarksOf(m).centres;
    const now = cipMarksOf(dropped(m, 50, place(chair, 0, "axial")).m).centres;
    const [ring, next] = [chair.atoms[0].id, chair.atoms[1].id];
    for (const id of [ring, next, 50]) expect(was.get(id), `atom ${id}`).toMatch(/^[RS]$/);
    expect(now.get(50)).toBe(was.get(50));
    expect(now.get(next)).toBe(was.get(next));
    expect(now.get(ring)).toBe(was.get(ring) === "R" ? "S" : "R");
  });

  it("a phenyl goes whole, a Haworth ring's CH2OH too", () => {
    const root = chair.atoms[0];
    const at = place(chair, 0, "equatorial");
    const out = { x: (at.x - root.x) / L, y: (at.y - root.y) / L };
    const mid = { x: at.x + out.x * L, y: at.y + out.y * L };
    const ph = Array.from({ length: 6 }, (_, i) => atom(50 + i, turned(mid, { x: mid.x, y: mid.y }, 0, 0)));
    ph.forEach((a, i) => {
      const w = Math.atan2(-out.y, -out.x) + (i * Math.PI) / 3;
      Object.assign(a, { x: mid.x + L * Math.cos(w), y: mid.y + L * Math.sin(w) });
    });
    const m: Model = { atoms: [...chair.atoms, ...ph], bonds: [...chair.bonds, bond(150, root.id, 50), ...ph.map((_, i) => bond(151 + i, 50 + i, 50 + ((i + 1) % 6), { order: i % 2 ? 1 : 2 }))] };
    const now = dropped(m, 50, place(chair, 0, "axial")).m;
    for (const p of ph) for (const q of ph) expect(apart(get(now, p.id), get(now, q.id))).toBeCloseTo(apart(p, q), 9);
    expect(get(now, 53).x).toBeCloseTo(root.x, 9);

    const h = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 100 });
    const [up, down] = ["up", "down"].map((kind) => place(h, 1, kind));
    const hm: Model = { atoms: [...h.atoms, atom(50, up), atom(51, turned(h.atoms[1], up, 60), "O")], bonds: [...h.bonds, bond(150, h.atoms[1].id, 50), bond(151, 50, 51)] };
    const after = dropped(hm, 50, down).m;
    expect(apart(get(after, 50), down)).toBeLessThan(1e-9);
    expect(apart(get(after, 51), turned(h.atoms[1], down, 60))).toBeLessThan(1e-9);
  });

  it("a second chair in the group is moved, never turned: it is still a chair", () => {
    // (cyclohexylmethyl: the second chair on the CH2, by its own atom's place)
    const at = place(chair, 0, "equatorial");
    const two = chairDrawing({ at: { x: -4 * L, y: 0 }, firstId: 20, firstBondId: 200 });
    const from = two.atoms[3];
    const p = place(two, 3, "equatorial");
    const shift = { x: at.x - p.x, y: at.y - p.y };
    const m: Model = {
      atoms: [...chair.atoms, atom(50, at), ...two.atoms.map((a) => ({ ...a, x: a.x + shift.x, y: a.y + shift.y }))],
      bonds: [...chair.bonds, ...two.bonds, bond(150, chair.atoms[0].id, 50), bond(151, 50, from.id)],
    };
    expect(projectionsIn(m)).toHaveLength(2);
    // (the CH2 hangs from both chairs: neither of them is the one that stays, and it goes as any atom)
    expect(carriedWith(m, 50)).toBeNull();
    // (an O between: the first O hangs from one chair alone)
    const o = { x: at.x - L, y: at.y };
    const far = { x: o.x - at.x, y: o.y - at.y };
    const m2: Model = {
      atoms: [...m.atoms.map((a) => (a.id >= 20 && a.id < 50 ? { ...a, x: a.x + far.x, y: a.y + far.y } : a)), atom(51, o, "O")],
      bonds: [...m.bonds.filter((b) => b.id !== 151), bond(152, 50, 51), bond(153, 51, from.id)],
    };
    const now = dropped(m2, 50, place(chair, 0, "axial")).m;
    expect(apart(get(now, 50), place(chair, 0, "axial"))).toBeLessThan(1e-9);
    expect(projectionsIn(now)).toHaveLength(2);
    for (const a of [51, ...two.atoms.map((x) => x.id)]) for (const axis of ["x", "y"] as const) expect(get(now, a)[axis] - get(m2, a)[axis]).toBeCloseTo(get(now, 50)[axis] - get(m2, 50)[axis], 9);
  });

  it("what is no such group goes as any atom, alone: a ring drawn back onto the chair, a chain's atom farther out, a flat ring's group", () => {
    const m = withEthyl(0, "equatorial", 60);
    expect(carriedWith(m, 50)).toMatchObject({ stem: chair.atoms[0].id, ids: [51] });
    expect(carriedWith(m, 51)).toBeNull();
    expect(carriedWith({ ...m, bonds: [...m.bonds, bond(152, 51, chair.atoms[1].id)] }, 50)).toBeNull();
    const flat = { atoms: m.atoms.map((a) => ({ ...a, z: undefined })) as Atom[], bonds: m.bonds };
    expect(carriedWith(flat, 50)).toBeNull();
  });
});
