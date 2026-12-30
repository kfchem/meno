import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { cipMarksOf } from "../chem/cipMarks";
import { identityInputOf } from "../chem/identityOf";
import { blockOf } from "../chem/blocks3d";
import { blocksRead } from "../chem/menoIsomers";
import type { Atom, Bond, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing, FIRST_FORM, seenPlaces } from "./chair";
import { groupBend } from "./extend";
import { fusedOn, SHORT_PLACE, SHORTER_PLACE, type FuseHow } from "./fuse";
import { projectionsIn } from "./rings";
import { measured } from "../../../../testing/timeouts";

// Two groups of a chair's atom exchanged by dragging one onto the place the other holds (docs/EDITOR-2D.md, *Projections*), asked of
// utils/dropOutcome as the page asks it and applied as the page applies it. The known answer, from what an exchange is: the two groups of a
// stereocentre changing places give it the other configuration; every other centre keeps its own; nothing reads as drawn without one. Read
// as the page reads the drawing for R and S (chem/identityOf, chem/cipMarks) and as the step to 3D reads it (chem/make3d `blockOf`, the
// molblock read back by chem/menoIsomers `blocksRead`).

/** R and S asked for on every atom, as *Show R/S* on the whole structure asks: no tool shows them by itself. */
const asked = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, stereoShown: true as const })) });
const PICTURES: { form: 0 | 1; flip: boolean }[] = [
  { form: FIRST_FORM, flip: false },
  { form: FIRST_FORM, flip: true },
  { form: 0, flip: false },
  { form: 0, flip: true },
];
const WAYS: FuseHow[] = ["trans", { cis: 1 }, { cis: -1 }];
const named = (how: FuseHow) => (how === "trans" ? "trans" : how.cis === 1 ? "cis, upper face" : "cis, lower face");
const pictured = (p: { form: 0 | 1; flip: boolean }) => chairDrawing({ at: { x: 0, y: 0 }, form: p.form, flip: p.flip, firstId: 1, firstBondId: 100 });

/** `m` with a chair fused by the tool on bond `bond`, its new atoms 500 on. */
function fuse(m: Model, bond: number, how: FuseHow): Model {
  const f = fusedOn(m, new Set(m.atoms.map((a) => a.id)), bond, how);
  if (!f || "refused" in f) throw new Error(f ? f.refused : "none");
  const ids = f.atoms.map((_, n) => 500 + n);
  const end = (e: { id: number } | { new: number }) => ("id" in e ? e.id : ids[e.new]);
  return {
    atoms: [...m.atoms, ...f.atoms.map((a, n) => ({ ...a, id: ids[n] }))],
    bonds: [...m.bonds, ...f.bonds.map((b, n) => ({ id: 600 + n, a: end(b.a), b: end(b.b), order: 1 as const }))],
  };
}

/** Every drawing the tool makes of a chair or a fused pair: each picture alone, and fused each way on each bond. */
const DRAWINGS: { said: string; m: Model }[] = PICTURES.flatMap((p) => {
  const d = pictured(p);
  const said = `form ${p.form}${p.flip ? " flipped" : ""}`;
  return [
    { said: `${said}, alone`, m: { atoms: d.atoms, bonds: d.bonds } },
    ...[0, 1, 2, 3, 4, 5].flatMap((k) => WAYS.map((how) => ({ said: `${said}, fused ${named(how)} on bond ${k}`, m: fuse({ atoms: d.atoms, bonds: d.bonds }, 100 + k, how) }))),
  ];
});

/** The places of atom `id` as the page draws them, where it is an atom of a chair the tool drew. */
function placesOf(m: Model, id: number) {
  const found = projectionsIn(m).find((p) => p.ring.includes(id));
  if (!found) return [];
  const k = found.index.get(id)!;
  const here = m.atoms.find((a) => a.id === id)!;
  return seenPlaces(found.drawing, k).map((p) => ({ kind: p.free.kind, at: { x: here.x + p.place.x - found.drawing.atoms[k].x, y: here.y + p.place.y - found.drawing.atoms[k].y } }));
}

let nextId = 2000;
/** `m` with a group on `on` at `at`: its first atom `el`, then carbons to `long` atoms in all, each bent from the last as the page bends them. */
function withGroup(m: Model, on: number, at: { x: number; y: number }, el: string, long = 1): { m: Model; id: number } {
  const id = nextId++;
  let out: Model = { atoms: [...m.atoms, { id, el, r: 0.9, ...at } as Atom], bonds: [...m.bonds, { id: nextId++, a: on, b: id, order: 1 } as Bond] };
  let tip = id;
  const root = m.atoms.find((a) => a.id === on)!;
  for (let n = 1; n < long; n++) {
    const here = out.atoms.find((a) => a.id === tip)!;
    // (bent away from the ring atom's side, as a chemist leads it outwards)
    const bend = groupBend(out, tip, { x: here.x + 2 * (here.x - root.x), y: here.y + 2 * (here.y - root.y) }, L);
    const end = bend ? bend.end : { x: here.x + (here.x - root.x), y: here.y + (here.y - root.y) };
    const next = nextId++;
    out = { atoms: [...out.atoms, { id: next, el: "C", r: 0.9, ...end } as Atom], bonds: [...out.bonds, { id: nextId++, a: tip, b: next, order: 1 } as Bond] };
    tip = next;
  }
  return { m: out, id };
}

/** Group `moving` let go at `pointer`: the drawing after, as the page makes it - and whether the groups changed places. */
function dropped(m: Model, moving: number, pointer: { x: number; y: number }): { m: Model; exchanged: boolean } {
  const out = dropOutcome(m, moving, pointer, { x: 0, y: 0 }, false);
  const to = new Map<number, { x: number; y: number }>("swap" in out ? out.swap.map((p) => [p.id, p]) : "move" in out ? [[moving, out.move]] : []);
  const atoms = m.atoms.map((a) => (to.has(a.id) ? { ...a, x: to.get(a.id)!.x, y: to.get(a.id)!.y } : a));
  return { m: { atoms, bonds: m.bonds }, exchanged: "swap" in out };
}

/** Each atom's configuration as the page reads it, and as the step to 3D does: the sense of its neighbours, 0 for none. */
function senses(m: Model): { page: Map<number, number>; made: Map<number, number> } {
  const page = identityInputOf(m).input;
  const read = blocksRead([blockOf(m as never).molblock])!;
  return {
    page: new Map(m.atoms.map((a, i) => [a.id, page.atoms[i].tetra?.volume ?? 0])),
    made: new Map(m.atoms.map((a, i) => [a.id, read.input.atoms[i].tetra?.volume ?? 0])),
  };
}

/** What is wrong after an exchange at `at`: the exchanged centre not turned, another centre not kept, a centre read as none. */
type Senses = ReturnType<typeof senses>;
function wrongAfter(before: Model | Senses, after: Model | Senses, at: number, centres: readonly number[]): string[] {
  const [was, now] = [before, after].map((x) => ("page" in x ? x : senses(x)));
  const out: string[] = [];
  for (const id of centres) {
    const want = id === at ? -1 : 1;
    for (const how of ["page", "made"] as const) {
      const [p, q] = [was[how].get(id)!, now[how].get(id)!];
      if (p === 0 && q === 0 && id !== at) continue;
      if (p === 0 || q !== want * p) out.push(`centre ${id} read for the ${how === "page" ? "page" : "3D step"}: ${p} then ${q}`);
    }
  }
  return out;
}

const ringAtoms = (m: Model) => m.atoms.filter((a) => a.z != null).map((a) => a.id);

describe("a chair's two groups exchanged: the exchanged centre reads the other configuration, every other its own", () => {
  it("on a lone chair, an OH and a methyl beside a methylated ring atom: R and S of the exchanged centre turn, its neighbour's stay", () => {
    for (const p of PICTURES) {
      const d = pictured(p);
      let m: Model = { atoms: d.atoms, bonds: d.bonds };
      const [eq, ax] = ["equatorial", "axial"].map((kind) => placesOf(m, d.ring[0]).find((q) => q.kind === kind)!.at);
      const oh = withGroup(m, d.ring[0], eq, "O");
      m = withGroup(oh.m, d.ring[0], ax, "C").m;
      m = withGroup(m, d.ring[1], placesOf(m, d.ring[1]).find((q) => q.kind === "equatorial")!.at, "C").m;
      const marks = cipMarksOf(asked(m)).centres;
      const after = dropped(m, oh.id, ax);
      expect(after.exchanged).toBe(true);
      const now = cipMarksOf(asked(after.m)).centres;
      const other = (x: string | undefined) => (x === "R" ? "S" : x === "S" ? "R" : x);
      expect(marks.get(d.ring[0]), `form ${p.form}`).toMatch(/^[RS]$/);
      expect(now.get(d.ring[0]), `form ${p.form}`).toBe(other(marks.get(d.ring[0])));
      expect(now.get(d.ring[1]), `form ${p.form}`).toBe(marks.get(d.ring[1]));
      expect(wrongAfter(m, after.m, d.ring[0], d.ring)).toEqual([]);
    }
  });

  it("with groups of different length - an OH against a methyl, an ethyl, a butyl - at every place of every chair and fused pair, short places too, and back again by a second exchange", () => {
    let exchanged = 0;
    let short = 0;
    for (const { said, m: m0 } of DRAWINGS) {
      for (const at of ringAtoms(m0)) {
        const places = placesOf(m0, at);
        if (places.length !== 2) continue;
        const here = m0.atoms.find((a) => a.id === at)!;
        if (places.some((q) => [SHORT_PLACE, SHORTER_PLACE].some((s) => Math.abs(Math.hypot(q.at.x - here.x, q.at.y - here.y) / L - s) < 1e-9))) short++;
        for (const long of [1, 2, 4]) {
          const oh = withGroup(m0, at, places[0].at, "O");
          const m = withGroup(oh.m, at, places[1].at, "C", long).m;
          const first = senses(m);
          const once = dropped(m, oh.id, places[1].at);
          expect(once.exchanged, `${said}, atom ${at}`).toBe(true);
          const then = senses(once.m);
          expect(wrongAfter(first, then, at, ringAtoms(m0)), `${said}, atom ${at}, a chain of ${long}`).toEqual([]);
          const twice = dropped(once.m, oh.id, places[0].at);
          expect(twice.exchanged).toBe(true);
          expect(wrongAfter(then, senses(twice.m), at, ringAtoms(m0)), `${said}, atom ${at}, a chain of ${long}, back`).toEqual([]);
          exchanged++;
        }
      }
    }
    // (600 atoms with two places in the 76 drawings, some with a place drawn short; three chains at each)
    expect(exchanged).toBe(600 * 3);
    expect(short).toBeGreaterThan(0);
  }, measured(47_000));

  it("on a fused pair with a group at every place - a ring-fusion atom's one group among them - each exchange turns its own centre alone", () => {
    for (const { said, m: m0 } of DRAWINGS.filter((d) => d.said.includes("fused"))) {
      let m = m0;
      const pairs = new Map<number, number>();
      for (const at of ringAtoms(m0)) {
        const places = placesOf(m, at);
        const oh = withGroup(m, at, places[0].at, "O");
        m = oh.m;
        if (places.length === 2) {
          m = withGroup(m, at, places[1].at, "C", 1 + (at % 3)).m;
          pairs.set(at, oh.id);
        }
      }
      for (const [at, id] of pairs) {
        const other = placesOf(m, at).find((q) => Math.hypot(q.at.x - m.atoms.find((a) => a.id === id)!.x, q.at.y - m.atoms.find((a) => a.id === id)!.y) > 1e-9)!;
        const after = dropped(m, id, other.at);
        expect(after.exchanged).toBe(true);
        expect(wrongAfter(m, after.m, at, ringAtoms(m0)), `${said}, atom ${at}`).toEqual([]);
      }
    }
  }, measured(22_000));
});

describe("a chair's group let go toward its atom's other place, open: it goes there, however near the drawing's own atoms and places are", () => {
  /** `m` with an OH at place `i` of ring atom `at` let go at its other place: the drawing before and after, and where it was to go. */
  const crossed = (m: Model, at: number, i: 0 | 1) => {
    const places = placesOf(m, at);
    const oh = withGroup(m, at, places[i].at, "O");
    return { before: oh.m, after: dropped(oh.m, oh.id, places[1 - i].at), id: oh.id, to: places[1 - i].at };
  };
  const put = (m: Model, id: number, to: { x: number; y: number }) => {
    const a = m.atoms.find((x) => x.id === id)!;
    return Math.hypot(a.x - to.x, a.y - to.y) < 1e-9;
  };

  it("at every atom with two places of the 76 drawings, both ways, places drawn short too: its centre reads the other configuration, every other its own", () => {
    let gone = 0;
    const short = new Set<string>();
    for (const { said, m: m0 } of DRAWINGS) {
      for (const at of ringAtoms(m0)) {
        if (placesOf(m0, at).length !== 2) continue;
        for (const i of [0, 1] as const) {
          const { before, after, id, to } = crossed(m0, at, i);
          expect(after.exchanged).toBe(false);
          expect(put(after.m, id, to), `${said}, atom ${at}`).toBe(true);
          expect(wrongAfter(before, after.m, at, ringAtoms(m0)), `${said}, atom ${at}`).toEqual([]);
          const here = m0.atoms.find((a) => a.id === at)!;
          if (Math.hypot(to.x - here.x, to.y - here.y) < 0.99 * L) short.add(said);
          gone++;
        }
      }
    }
    // (600 atoms with two places, each both ways; 56 of the 72 fused pairs have a place drawn short)
    expect(gone).toBe(1200);
    expect(short.size).toBe(56);
  }, measured(17_000));

  it("with a group at every other place of the drawing", () => {
    let gone = 0;
    let read = 0;
    for (const [n, { said, m: m0 }] of DRAWINGS.entries()) {
      // (every one is let go and lands; the centres, slow to read on a drawing this full, are read at one atom of each drawing, the next one along
      //  in the next drawing)
      const two = ringAtoms(m0).filter((at) => placesOf(m0, at).length === 2);
      const readAt = two[n % two.length];
      let full = m0;
      const held = new Map<number, number[]>();
      for (const at of ringAtoms(m0)) {
        for (const p of placesOf(m0, at)) {
          const g = withGroup(full, at, p.at, "C");
          full = g.m;
          held.set(at, [...(held.get(at) ?? []), g.id]);
        }
      }
      for (const at of ringAtoms(m0)) {
        const places = placesOf(m0, at);
        if (places.length !== 2) continue;
        for (const i of [0, 1] as const) {
          // (that atom's other group taken away: its place open)
          const [stays, goes] = [held.get(at)![i], held.get(at)![1 - i]];
          const m: Model = { atoms: full.atoms.filter((a) => a.id !== goes), bonds: full.bonds.filter((b) => b.a !== goes && b.b !== goes) };
          const after = dropped(m, stays, places[1 - i].at);
          expect(put(after.m, stays, places[1 - i].at), `${said}, atom ${at}`).toBe(true);
          gone++;
          if (at !== readAt) continue;
          expect(wrongAfter(m, after.m, at, ringAtoms(m0)), `${said}, atom ${at}`).toEqual([]);
          read++;
        }
      }
    }
    expect([gone, read]).toEqual([1200, 152]);
  }, measured(24_000));

  it("but not onto an atom drawn by hand on that place: the group stays where it was", () => {
    for (const p of PICTURES) {
      const d = pictured(p);
      const m0: Model = { atoms: d.atoms, bonds: d.bonds };
      const places = placesOf(m0, d.ring[0]);
      const oh = withGroup(m0, d.ring[0], places[0].at, "O");
      const m: Model = { atoms: [...oh.m.atoms, { id: 9000, el: "N", r: 0.9, x: places[1].at.x + 0.1 * L, y: places[1].at.y } as Atom], bonds: oh.m.bonds };
      expect(dropOutcome(m, oh.id, places[1].at, { x: 0, y: 0 }, false)).toEqual({ stay: true });
    }
  });
});

describe("a ring drawn by hand on a chair's lines: its bond at a ring-fusion atom is no group to exchange with", () => {
  // (the tool's fused pair with its new ring's depth taken off: a six-ring drawn on the chair by hand, each bond on the chair's lines)
  const handDrawn = DRAWINGS.filter((d) => d.said.includes("fused")).map(({ said, m }) => ({
    said,
    m: { atoms: m.atoms.map((a) => (a.id >= 500 ? ({ id: a.id, el: a.el, r: a.r, x: a.x, y: a.y } as Atom) : a)), bonds: m.bonds },
  }));

  it("leaves a group dragged toward the place the ring's bond holds at its own place: nothing else moves, every centre reads as before", () => {
    let tried = 0;
    for (const { said, m: m0 } of handDrawn) {
      const chair = ringAtoms(m0);
      const fusion = chair.filter((id) => m0.bonds.some((b) => (b.a === id && b.b >= 500) || (b.b === id && b.a >= 500)));
      for (const at of fusion) {
        const places = placesOf(m0, at);
        const ring = m0.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((x) => x != null && x >= 500)!;
        const r = m0.atoms.find((a) => a.id === ring)!;
        const held = places.find((q) => Math.hypot(q.at.x - r.x, q.at.y - r.y) < 1e-9)!;
        const free = places.find((q) => q !== held)!;
        const oh = withGroup(m0, at, free.at, "O");
        const after = dropped(oh.m, oh.id, held.at);
        expect(after.exchanged, `${said}, atom ${at}`).toBe(false);
        expect(after.m.atoms, `${said}, atom ${at}`).toEqual(oh.m.atoms);
        const was = senses(oh.m);
        expect(fusion.every((id) => was.page.get(id) !== 0 && was.made.get(id) !== 0), `${said}, atom ${at}`).toBe(true);
        tried++;
      }
    }
    expect(tried).toBe(144);
  }, 180_000);

  it("still exchanges two groups at the chair's other atoms, the hand-drawn ring standing where it was", () => {
    for (const { said, m: m0 } of handDrawn) {
      for (const at of ringAtoms(m0)) {
        if (m0.bonds.some((b) => (b.a === at && b.b >= 500) || (b.b === at && b.a >= 500))) continue;
        const places = placesOf(m0, at);
        const oh = withGroup(m0, at, places[0].at, "O");
        const m = withGroup(oh.m, at, places[1].at, "C", 2).m;
        const after = dropped(m, oh.id, places[1].at);
        expect(after.exchanged, `${said}, atom ${at}`).toBe(true);
        expect(after.m.atoms.filter((a) => a.id >= 500 && a.id < 600), `${said}, atom ${at}`).toEqual(m.atoms.filter((a) => a.id >= 500 && a.id < 600));
        expect(wrongAfter(m, after.m, at, ringAtoms(m0)), `${said}, atom ${at}`).toEqual([]);
      }
    }
  }, 180_000);
});
