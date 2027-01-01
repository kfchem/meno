import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { identityInputOf, identityOfDrawn } from "../chem/identityOf";
import { blockOf } from "../chem/blocks3d";
import { blocksRead } from "../chem/menoIsomers";
import { marksOnly as marksOnlyOf } from "../configuration/kept";
import type { Atom, Bond, Model } from "../store/types";
import { dropOutcome } from "../utils/dropOutcome";
import { chairDrawing, FIRST_FORM, flipFound, seenPlaces, type FoundChair } from "./chair";
import { groupBend } from "./extend";
import { fusedOn, type FuseHow } from "./fuse";
import { junctionAfter, junctionChanged, pairAt } from "./junction";
import { projectionsIn } from "./rings";
import { measured } from "../../../../testing/timeouts";

// The junction of a pair of chairs the tool fused, changed by dragging the group at a ring-fusion atom onto the place the other ring's bond
// holds (docs/EDITOR-2D.md, *Projections*), asked of utils/dropOutcome as the page asks it and applied as the page applies it. The known
// answer, from what the change is: the group and the ring bond at that atom change places, so that centre reads the other configuration;
// every other centre keeps its own; nothing reads as drawn without one; and the drawing is again a pair of the tool's, the one the compound
// has: trans becomes cis on the face the group stood on, cis becomes trans. Read as the page reads the drawing (chem/identityOf) and as the
// step to 3D reads it (chem/make3d `blockOf`, read back by chem/menoIsomers `blocksRead`).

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

/** The pair the tool draws of picture `p` fused `how` on its solid's bond `bond`. */
const pairOf = (p: { form: 0 | 1; flip: boolean }, bond: number, how: FuseHow) => {
  const d = pictured(p);
  return fuse({ atoms: d.atoms, bonds: d.bonds }, 100 + bond, how);
};

/**
 * The pair the tool draws, fused `how` on its solid's bond `bond`, of the chair `found` on a page describes - its picture, each page atom at
 * its place in the solid - its atoms with the page's ids.
 */
function freshPair(found: FoundChair, bond: number, how: FuseHow): Model {
  const d = chairDrawing({ at: found.at, form: found.form, flip: found.flip, firstId: 1, firstBondId: 100 });
  const idOf = new Map([...found.index].map(([id, k]) => [1 + k, id]));
  const bonds = d.bonds.map((b) => ({ ...b, a: idOf.get(b.a)!, b: idOf.get(b.b)! }));
  const [p, q] = d.solid.bonds[bond].map((k) => idOf.get(1 + k)!);
  const fused = bonds.find((b) => (b.a === p && b.b === q) || (b.a === q && b.b === p))!;
  return fuse({ atoms: d.atoms.map((a) => ({ ...a, id: idOf.get(a.id)! })), bonds }, fused.id, how);
}

/** Every pair the tool draws: each picture of the first ring, fused each way on each bond. */
const PAIRS = PICTURES.flatMap((p) =>
  [0, 1, 2, 3, 4, 5].flatMap((bond) => WAYS.map((how) => ({ said: `form ${p.form}${p.flip ? " flipped" : ""}, fused ${named(how)} on bond ${bond}`, p, bond, how, m: pairOf(p, bond, how) }))),
);

/** The places of atom `id` as the page draws them, with their faces. */
function placesOf(m: Model, id: number) {
  const found = projectionsIn(m).find((p) => p.ring.includes(id));
  if (!found) return [];
  const k = found.index.get(id)!;
  const here = m.atoms.find((a) => a.id === id)!;
  return seenPlaces(found.drawing, k).map((p) => ({ kind: p.free.kind, face: p.free.face, at: { x: here.x + p.place.x - found.drawing.atoms[k].x, y: here.y + p.place.y - found.drawing.atoms[k].y } }));
}

/** A group asked for: on ring atom `on`, at the place of face `face`, its first atom `el`, `long` atoms in all. */
type Group = { on: number; face: 1 | -1; el: string; long: number };

/** `m` with the groups `groups`, each led out as the page leads it, its first atom's id `first + n` for the n-th. */
function withGroups(m: Model, groups: readonly Group[], first = 2000): { m: Model; ids: number[] } {
  let next = first + 100;
  const ids: number[] = [];
  let out = m;
  groups.forEach((g, n) => {
    const at = placesOf(out, g.on).find((p) => p.face === g.face);
    if (!at) throw new Error(`no place of face ${g.face} at ${g.on}`);
    const id = first + n;
    ids.push(id);
    out = { atoms: [...out.atoms, { id, el: g.el, r: 0.9, ...at.at } as Atom], bonds: [...out.bonds, { id: next++, a: g.on, b: id, order: 1 } as Bond] };
    const root = out.atoms.find((a) => a.id === g.on)!;
    let tip = id;
    for (let k = 1; k < g.long; k++) {
      const here = out.atoms.find((a) => a.id === tip)!;
      const bend = groupBend(out, tip, { x: here.x + 2 * (here.x - root.x), y: here.y + 2 * (here.y - root.y) }, L);
      const end = bend ? bend.end : { x: here.x + (here.x - root.x), y: here.y + (here.y - root.y) };
      const atom = next++;
      out = { atoms: [...out.atoms, { id: atom, el: "C", r: 0.9, ...end } as Atom], bonds: [...out.bonds, { id: next++, a: tip, b: atom, order: 1 } as Bond] };
      tip = atom;
    }
  });
  return { m: out, ids };
}

/** The two ring-fusion atoms of a pair, and for each the atom of the second ring its bond there leads to. */
function fusionAtoms(m: Model): { at: number; across: number }[] {
  return m.atoms
    .filter((a) => a.id < 500)
    .flatMap((a) => {
      const across = m.bonds.map((b) => (b.a === a.id ? b.b : b.b === a.id ? b.a : null)).find((x) => x != null && x >= 500 && x < 600);
      return across != null ? [{ at: a.id, across }] : [];
    });
}

/** Group `moving` let go at `pointer`: the drawing after, as the page makes it, and what the drop was. */
function dropped(m: Model, moving: number, pointer: { x: number; y: number }) {
  const out = dropOutcome(m, moving, pointer, { x: 0, y: 0 }, false);
  const moves = "junction" in out ? out.junction : "swap" in out ? out.swap : "move" in out ? [{ id: moving, ...out.move }] : [];
  const to = new Map(moves.map((p) => [p.id, p]));
  return { m: { atoms: m.atoms.map((a) => (to.has(a.id) ? { ...a, ...to.get(a.id)! } : a)), bonds: m.bonds }, out };
}

/** Each atom's configuration as the page reads it, and as the step to 3D does: the sense of its neighbours, 0 for none; and what is unread. */
function senses(m: Model) {
  const page = identityInputOf(m);
  const read = blocksRead([blockOf(m as never).molblock])!;
  return {
    unread: page.unread,
    page: new Map(m.atoms.map((a, i) => [a.id, page.input.atoms[i].tetra?.volume ?? 0])),
    made: new Map(m.atoms.map((a, i) => [a.id, read.input.atoms[i].tetra?.volume ?? 0])),
  };
}

/** What is wrong after the change at `at`: that centre not turned, another not kept, a centre read as none, an atom unread. */
function wrongAfter(before: Model, after: Model, at: number): string[] {
  const [was, now] = [senses(before), senses(after)];
  const out: string[] = now.unread.filter((id) => !was.unread.includes(id)).map((id) => `atom ${id} unread`);
  for (const a of before.atoms) {
    const want = a.id === at ? -1 : 1;
    for (const how of ["page", "made"] as const) {
      const [p, q] = [was[how].get(a.id)!, now[how].get(a.id)!];
      if (p === 0 && q === 0 && a.id !== at) continue;
      if (p === 0 || q !== want * p) out.push(`centre ${a.id} read for the ${how === "page" ? "page" : "3D step"}: ${p} then ${q}`);
    }
  }
  return out;
}

/**
 * The known answer for one drop: the drop changes the junction; the centre at `at` turned and no other; the drawing a pair of the tool's
 * fused the way the rule gives; and the compound the one the tool draws fresh that way, on the first ring flipped where the rule flips it,
 * with the same groups on the same faces but the dropped one, which is on the other.
 */
function checked(c: (typeof PAIRS)[number], groups: readonly Group[], at: number, across: number) {
  const { m, ids } = withGroups(c.m, groups);
  const g = groups.findIndex((x) => x.on === at);
  const before = pairAt(m, at)!;
  const place = placesOf(m, at)[0];
  const after = dropped(m, ids[g], m.atoms.find((a) => a.id === across)!);
  const said = `${c.said}, atom ${at}`;
  expect("junction" in after.out, `${said}: ${JSON.stringify(after.out)}`).toBe(true);
  expect(wrongAfter(m, after.m, at), said).toEqual([]);
  const rule = junctionAfter(before.second.how, place);
  expect(pairAt(after.m, at)?.second.how, said).toEqual(rule.how);
  const picture = rule.flip ? flipFound(before.found) : before.found;
  const fresh = withGroups(freshPair(picture, before.second.bond, rule.how), groups.map((x) => (x.on === at ? { ...x, face: -x.face as 1 | -1 } : x)));
  expect(identityOfDrawn(after.m).text, said).toBe(identityOfDrawn(fresh.m).text);
  expect(identityOfDrawn(after.m).complete, said).toBe(true);
  return { m, after: after.m, ids, g, flipped: rule.flip };
}

describe("a group at a ring-fusion atom of a pair of chairs, let go on the place the other ring's bond holds: the junction changes", () => {
  it("for every pair the tool draws and both ring-fusion atoms, a methyl there: that centre alone turned, the pair redrawn the way the compound has", () => {
    let tried = 0;
    let flips = 0;
    for (const c of PAIRS) {
      for (const { at, across } of fusionAtoms(c.m)) {
        const face = placesOf(c.m, at)[0].face;
        flips += checked(c, [{ on: at, face, el: "C", long: 1 }], at, across).flipped ? 1 : 0;
        tried++;
      }
    }
    expect(tried).toBe(144);
    // (cis with the group axial in the first ring: one of the two ring-fusion atoms of each of the 48 cis pairs)
    expect(flips).toBe(48);
  }, 300_000);

  it("with a group on each ring on either face, a group at the other ring-fusion atom, chains of 2 and 4 among them: every group keeps its face", () => {
    let tried = 0;
    for (const c of PAIRS) {
      const fusion = fusionAtoms(c.m);
      // (an atom of the first ring away from the junction, and one of the second ring's own)
      const ringA = c.m.atoms.find((a) => a.id < 500 && !fusion.some((f) => f.at === a.id) && !c.m.bonds.some((b) => fusion.some((f) => (b.a === f.at && b.b === a.id) || (b.b === f.at && b.a === a.id))))!.id;
      const ringB = c.m.atoms.find((a) => a.id >= 500 && a.id < 600 && !fusion.some((f) => f.across === a.id))!.id;
      for (const [n, { at, across }] of fusion.entries()) {
        const other = fusion[1 - n].at;
        for (const [fa, fb] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
          const long = 1 + ((tried % 3) === 0 ? 0 : (tried % 3) === 1 ? 1 : 3);
          const groups: Group[] = [
            { on: at, face: placesOf(c.m, at)[0].face, el: "C", long: 1 },
            { on: other, face: placesOf(c.m, other)[0].face, el: "O", long: 1 },
            { on: ringA, face: fa, el: "C", long },
            { on: ringB, face: fb, el: "C", long: long === 1 ? 2 : long },
          ];
          checked(c, groups, at, across);
          tried++;
        }
      }
    }
    expect(tried).toBe(144 * 4);
  }, measured(38_000));

  it("turns a chain of 2 and of 4 atoms at the ring-fusion atom with its place: every centre in it reads as before", () => {
    for (const c of PAIRS.filter((_, n) => n % 5 === 0)) {
      for (const { at } of fusionAtoms(c.m)) {
        for (const long of [2, 4]) {
          const { m, ids } = withGroups(c.m, [{ on: at, face: placesOf(c.m, at)[0].face, el: "C", long }]);
          const change = junctionChanged(m, at, ids[0]);
          expect(change && "moves" in change, `${c.said}, atom ${at}, a chain of ${long}`).toBe(true);
          const to = new Map((change as { moves: { id: number; x: number; y: number; z?: number }[] }).moves.map((p) => [p.id, p]));
          const after: Model = { atoms: m.atoms.map((a) => (to.has(a.id) ? { ...a, ...to.get(a.id)! } : a)), bonds: m.bonds };
          expect(wrongAfter(m, after, at), `${c.said}, atom ${at}, a chain of ${long}`).toEqual([]);
          // (the chain's bonds as long as before: carried whole, turned, never stretched)
          for (const b of m.bonds.filter((b) => b.a >= 2000 && b.b >= 2000)) {
            const [[p, q], [r, s]] = [m, after].map((x) => [b.a, b.b].map((id) => x.atoms.find((a) => a.id === id)!));
            expect(Math.hypot(r.x - s.x, r.y - s.y)).toBeCloseTo(Math.hypot(p.x - q.x, p.y - q.y), 9);
          }
        }
      }
    }
  }, 300_000);

  it("dropped back at the same atom gives the first compound again - and, where the first ring never moved, the first drawing", () => {
    let same = 0;
    for (const c of PAIRS) {
      for (const { at, across } of fusionAtoms(c.m)) {
        const once = checked(c, [{ on: at, face: placesOf(c.m, at)[0].face, el: "C", long: 1 }], at, across);
        const back = pairAt(once.after, at)!;
        const nowAcross = back.second.ring.find((id) => id === across) ?? across;
        const second = dropped(once.after, once.ids[once.g], once.after.atoms.find((a) => a.id === nowAcross)!);
        expect("junction" in second.out, c.said).toBe(true);
        expect(identityOfDrawn(second.m).text, c.said).toBe(identityOfDrawn(once.m).text);
        const flippedAgain = junctionAfter(back.second.how, placesOf(once.after, at)[0]).flip;
        if (!once.flipped && !flippedAgain) {
          for (const a of once.m.atoms) {
            const b = second.m.atoms.find((x) => x.id === a.id)!;
            expect(Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0)), `${c.said}, atom ${a.id}`).toBeLessThan(1e-9);
          }
          same++;
        }
      }
    }
    // (trans to cis and back, and cis with the group equatorial to trans and back: all but the 48 that flip)
    expect(same).toBe(144 - 48);
  }, 300_000);
});

describe("a junction that cannot be redrawn: nothing moves, and it is said", () => {
  const c = PAIRS[0];
  const [{ at, across }] = fusionAtoms(c.m);
  // (an atom of the second ring's own, its bonds to its own ring alone)
  const ringB = c.m.atoms.find((a) => a.id >= 500 && a.id < 600 && !fusionAtoms(c.m).some((f) => f.across === a.id))!.id;
  const methyl = (m: Model) => withGroups(m, [{ on: at, face: placesOf(m, at)[0].face, el: "C", long: 1 }], 3000);

  it("a group of the second ring drawn off its places by hand", () => {
    const { m, ids } = methyl(c.m);
    const on = m.atoms.find((a) => a.id === ringB)!;
    const hand: Model = { atoms: [...m.atoms, { id: 4000, el: "C", r: 0.9, x: on.x + 0.3 * L, y: on.y + 0.9 * L } as Atom], bonds: [...m.bonds, { id: 4001, a: ringB, b: 4000, order: 1 } as Bond] };
    const out = dropped(hand, ids[0], hand.atoms.find((a) => a.id === across)!);
    expect(out.out).toEqual({ refused: "A group on the rings is drawn off its atom's places, so the rings were not redrawn." });
    expect(out.m).toEqual(hand);
  });

  it("a chain from the second ring closed back onto it", () => {
    const { m, ids } = methyl(c.m);
    const place = placesOf(m, ringB)[0].at;
    const next = m.bonds.map((b) => (b.a === ringB ? b.b : b.b === ringB ? b.a : null)).find((x) => x != null && x >= 500 && x !== across)!;
    const closed: Model = {
      atoms: [...m.atoms, { id: 4000, el: "C", r: 0.9, ...place } as Atom],
      bonds: [...m.bonds, { id: 4001, a: ringB, b: 4000, order: 1 } as Bond, { id: 4002, a: 4000, b: next, order: 1 } as Bond],
    };
    const out = dropped(closed, ids[0], closed.atoms.find((a) => a.id === across)!);
    expect(out.out).toEqual({ refused: "Something more than single groups is joined to the rings, so they were not redrawn." });
  });

  it("another atom where the redrawn ring would go", () => {
    const { m, ids } = methyl(c.m);
    const change = junctionChanged(m, at, ids[0]) as { moves: { id: number; x: number; y: number; z?: number }[] };
    const goes = change.moves.find((p) => p.id >= 500 && p.id < 600 && Math.hypot(p.x - m.atoms.find((a) => a.id === p.id)!.x, p.y - m.atoms.find((a) => a.id === p.id)!.y) > 0.1)!;
    const crowded: Model = { atoms: [...m.atoms, { id: 4000, el: "O", r: 0.9, x: goes.x, y: goes.y, z: goes.z } as Atom], bonds: m.bonds };
    const out = dropped(crowded, ids[0], crowded.atoms.find((a) => a.id === across)!);
    expect(out.out).toEqual({ refused: "Another atom stands where the redrawn ring would go." });
    expect(out.m).toEqual(crowded);
  });
});

describe("a drop that is no change of junction", () => {
  it("let go toward the group's own place, a ring-fusion atom's group rests there and nothing else moves", () => {
    for (const c of PAIRS) {
      for (const { at } of fusionAtoms(c.m)) {
        const { m, ids } = withGroups(c.m, [{ on: at, face: placesOf(c.m, at)[0].face, el: "C", long: 1 }]);
        const own = m.atoms.find((a) => a.id === ids[0])!;
        const root = m.atoms.find((a) => a.id === at)!;
        // (near its place, and far out along its line)
        for (const far of [1, 6]) {
          const out = dropOutcome(m, ids[0], { x: root.x + far * (own.x - root.x), y: root.y + far * (own.y - root.y) }, { x: 0, y: 0 }, false);
          expect(out, c.said).toEqual({ move: { x: own.x, y: own.y } });
        }
      }
    }
  }, 120_000);

  it("a ring drawn by hand on a chair's lines: the group let go toward its bond rests at its own place, nothing moved", () => {
    for (const c of PAIRS) {
      const hand: Model = { atoms: c.m.atoms.map((a) => (a.id >= 500 ? ({ id: a.id, el: a.el, r: a.r, x: a.x, y: a.y } as Atom) : a)), bonds: c.m.bonds };
      for (const { at, across } of fusionAtoms(c.m)) {
        const held = placesOf(hand, at).find((p) => Math.hypot(p.at.x - hand.atoms.find((a) => a.id === across)!.x, p.at.y - hand.atoms.find((a) => a.id === across)!.y) < 1e-9)!;
        const free = placesOf(hand, at).find((p) => p !== held)!;
        const { m, ids } = withGroups(hand, [{ on: at, face: free.face, el: "O", long: 1 }]);
        const out = dropped(m, ids[0], held.at);
        expect("junction" in out.out || "swap" in out.out, c.said).toBe(false);
        expect(out.m.atoms, c.said).toEqual(m.atoms);
      }
    }
  }, 120_000);
});

describe("a junction changed on a page", () => {
  it("is one undo step, which puts back every atom exactly", async () => {
    const { connectStoreToDocument, createEditorStore } = await import("../store");
    const { createWorkspaceDocument } = await import("../document");
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const st = () => store.getState();
    st().putChair({ x: 0, y: 0 });
    const chair = doc.getState().model;
    const made = fusedOn(chair, new Set(chair.atoms.map((a) => a.id)), chair.bonds[0].id, "trans");
    if (!made || "refused" in made) throw new Error("not fused");
    st().addSolid(made.atoms, made.bonds, "fuse chair");
    const pair = doc.getState().model;
    const at = chair.bonds[0].a;
    const place = placesOf(pair, at)[0];
    const group = st().bondOut(at, place.at);
    expect(group).not.toBeNull();
    const was = doc.getState().model;
    const across = was.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((x) => x != null && !chair.atoms.some((a) => a.id === x))!;
    const out = dropOutcome(was, group!, was.atoms.find((a) => a.id === across)!, { x: 0, y: 0 }, false);
    if (!("junction" in out)) throw new Error(JSON.stringify(out));
    const depth = doc.history().undoDepth;
    st().placeSolid(out.junction, "change ring junction");
    expect(doc.history().undoDepth).toBe(depth + 1);
    expect(doc.getState().model).not.toEqual(was);
    doc.undo();
    expect(doc.getState().model).toEqual(was);
  });
});

describe("the chemist's own route: a chair drawn from a flat cyclohexane, a chair fused on it trans, a methyl and two OH added on the page", () => {
  /**
   * The page as the chemist makes it, each step by the function the page calls, with the step after each change running as on the page
   * (configuration/watch): what the drawing states kept on its atoms after every change, as every reader of the page takes it.
   */
  async function made() {
    const { connectStoreToDocument, createEditorStore } = await import("../store");
    const { createWorkspaceDocument } = await import("../document");
    const { watchConfiguration } = await import("../configuration/watch");
    const { drawnFromSmiles } = await import("../utils/smilesDrawn");
    const { centredAt } = await import("../utils/copyPaste");
    const { chairFromFlat } = await import("./fromFlat");
    const { projectionOffered } = await import("./ringMenu");
    const { fragmentOf } = await import("../chem/pieces");
    const doc = createWorkspaceDocument();
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const stop = watchConfiguration(store, doc, async () => ({ centres: new Map(), doubleBonds: new Map() }) as never);
    const st = () => store.getState();
    const settle = () => vi.runAllTimersAsync();
    // (cyclohexane from its SMILES, put on the page; Draw as chair on it)
    st().pasteModel(centredAt(drawnFromSmiles("C1CCCCC1"), { x: 4.2, y: -1.3 }));
    await settle();
    const chair = chairFromFlat(st().model, st().model.atoms[0].id);
    if (!chair || "refused" in chair) throw new Error("Draw as chair not offered");
    expect(st().drawAsChair(chair)).toBeNull();
    await settle();
    // (Fuse a chair, trans, on a ring bond the menu offers it on)
    const m0 = st().model;
    const bond = m0.bonds.find((b) => projectionOffered(m0, { kind: "bond", id: b.id, at: b.a })?.fuseOn === b.id)!;
    const fused = fusedOn(m0, fragmentOf(m0, bond.a), bond.id, "trans");
    if (!fused || "refused" in fused) throw new Error("not fused");
    st().addSolid(fused.atoms, fused.bonds, "fuse chair");
    await settle();
    // (a double-click on a ring-fusion atom: a methyl at its one place)
    const at = bond.a;
    const here = st().model.atoms.find((a) => a.id === at)!;
    const methyl = st().bondOut(at, { x: here.x, y: here.y })!;
    await settle();
    // (on the carbon of each ring next to it: a double-click, then O typed over the new atom and Enter)
    const pair = pairAt(st().model, at)!;
    const shared = (id: number) => pair.first.includes(id) && pair.second.ring.includes(id);
    for (const ring of [pair.first, pair.second.ring]) {
      const c = st().model.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((v) => v != null && ring.includes(v) && !shared(v))!;
      const atC = st().model.atoms.find((a) => a.id === c)!;
      const o = st().bondOut(c, { x: atC.x, y: atC.y })!;
      st().beginLabelEdit(o, "O");
      st().commitLabelEdit("O", true);
      await settle();
    }
    const m = st().model;
    const across = m.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((v) => v != null && pair.second.ring.includes(v) && !shared(v))!;
    return { doc, st, settle, stop, at, methyl, across };
  }

  /** The offered place on the bond from `at` into the other ring, as `projectionDrop` gives it for a pointer on that bond's atom. */
  const onBond = (m: Model, at: number, across: number, along: number) => {
    const [p, q] = [m.atoms.find((a) => a.id === at)!, m.atoms.find((a) => a.id === across)!];
    return { x: p.x + (q.x - p.x) * along, y: p.y + (q.y - p.y) * along };
  };

  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("let go on the bond into the other ring: trans becomes cis, again trans; each one undo step", async () => {
    const { doc, st, settle, stop, at, methyl, across } = await made();
    const first = doc.getState().model;
    // (what the page keeps of the configuration is on its atoms, as in the app: every reader of the page takes it)
    expect(first.atoms.some((a) => a.config != null)).toBe(true);
    expect(pairAt(first, at)!.second.how).toBe("trans");
    const was = identityOfDrawn(first).text;
    for (const pointer of [onBond(first, at, across, 1), onBond(first, at, across, 0.6)]) {
      const out = dropOutcome(first, methyl, pointer, { x: 0, y: 0 }, false);
      expect("junction" in out, JSON.stringify(out)).toBe(true);
    }
    const out = dropOutcome(first, methyl, onBond(first, at, across, 0.6), { x: 0, y: 0 }, false);
    if (!("junction" in out)) throw new Error(JSON.stringify(out));
    const depth = doc.history().undoDepth;
    st().placeSolid(out.junction, "change ring junction");
    await settle();
    expect(doc.history().undoDepth).toBe(depth + 1);
    const cis = doc.getState().model;
    expect(pairAt(cis, at)!.second.how).not.toBe("trans");
    expect(identityOfDrawn(cis).text).not.toBe(was);
    expect(wrongAfter(marksOnlyOf(first), marksOnlyOf(cis), at)).toEqual([]);
    // (again, on the bond into the other ring as it now stands: back to trans, the first compound)
    const pair = pairAt(cis, at)!;
    const nowAcross = cis.bonds.map((b) => (b.a === at ? b.b : b.b === at ? b.a : null)).find((v) => v != null && pair.second.ring.includes(v) && !pair.first.includes(v))!;
    const back = dropOutcome(cis, methyl, onBond(cis, at, nowAcross, 1), { x: 0, y: 0 }, false);
    if (!("junction" in back)) throw new Error(JSON.stringify(back));
    st().placeSolid(back.junction, "change ring junction");
    await settle();
    expect(pairAt(doc.getState().model, at)!.second.how).toBe("trans");
    expect(identityOfDrawn(doc.getState().model).text).toBe(was);
    doc.undo();
    expect(doc.getState().model).toEqual(cis);
    doc.undo();
    expect(doc.getState().model).toEqual(first);
    stop();
  }, 60_000);

  it("let go anywhere but on that bond: as before the change, never a junction changed and never a refusal", async () => {
    const { doc, stop, at, methyl, across } = await made();
    const m = doc.getState().model;
    const p = m.atoms.find((a) => a.id === at)!;
    const q = m.atoms.find((a) => a.id === across)!;
    const toward = Math.atan2(q.y - p.y, q.x - p.x);
    let tried = 0;
    // (round the ring-fusion atom, near and far, every way but along that bond)
    for (let turn = 0; turn < 24; turn++) {
      const angle = toward + ((turn + 0.5) * 2 * Math.PI) / 24;
      if (Math.abs(Math.atan2(Math.sin(angle - toward), Math.cos(angle - toward))) < 0.5) continue;
      for (const r of [0.8, 1.5, 3, 6]) {
        const pointer = { x: p.x + r * L * Math.cos(angle), y: p.y + r * L * Math.sin(angle) };
        for (const free of [false, true]) {
          const out = dropOutcome(m, methyl, pointer, { x: 0, y: 0 }, free);
          expect("junction" in out || "refused" in out, `${turn} ${r} ${free}: ${JSON.stringify(out)}`).toBe(false);
          tried++;
        }
      }
    }
    expect(tried).toBeGreaterThan(100);
    stop();
  }, 60_000);

  it("the methyl turned a little off its place, as a group turned clear of a label stands on it still: let go on the bond, the junction changes", async () => {
    const { doc, stop, at, methyl, across } = await made();
    const m = doc.getState().model;
    const p = m.atoms.find((a) => a.id === at)!;
    const g = m.atoms.find((a) => a.id === methyl)!;
    for (const turn of [-12, 12]) {
      const t = (turn * Math.PI) / 180;
      const [dx, dy] = [g.x - p.x, g.y - p.y];
      const turned: Model = { ...m, atoms: m.atoms.map((a) => (a.id === methyl ? { ...a, x: p.x + dx * Math.cos(t) - dy * Math.sin(t), y: p.y + dx * Math.sin(t) + dy * Math.cos(t) } : a)) };
      const out = dropOutcome(turned, methyl, turned.atoms.find((a) => a.id === across)!, { x: 0, y: 0 }, false);
      expect("junction" in out, `${turn}: ${JSON.stringify(out)}`).toBe(true);
    }
    stop();
  }, 60_000);
});
