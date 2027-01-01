/**
 * An H the page refers to stays drawn (docs/LAYOUT-2D.md, *An H the page refers to*): an H drawn as an atom on a stereocentre - the
 * centre's own, which Clean-up folds into it and draws again only where its own rules put the centre's mark on it - is drawn again,
 * the same atom, where an arrow between atoms or an electron-pushing arrow has an end on it, its bond or a gap at it. A bond long, clear
 * of the atoms and bonds round it, wedged only where its wedge is the one that shows the centre; under every option, by a part too, and
 * on Draw flat. One Undo. Nothing else changes: a structure with no H referred to is laid out as before. Known answers, measured; the
 * plugin stood in for as chem/cleanUpWith.test.ts stands in for it (testdata/flatSeed).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS, CLEAN_UP_ROWS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { compared } from "../../../../lib/chem/perception/stereo/compare";
import type { Ref } from "../../../../lib/chem/reference";
import type { Relation } from "../../../../lib/chem/relation";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { cleanUp, hydrogensReferredTo } from "./cleanUp";
import { stereoOf } from "./stereoOf";
import { nextFree } from "./pieces";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { DoesNotFold } from "./toShape";
import { chairsOn } from "../projections/onRings";
import { drawnFlatOn } from "../projections/flatBeside";
import { ringsOf } from "../utils/rings";
import { measured } from "../../../../testing/timeouts";

vi.mock("../../../../lib/roles/worker", () => ({
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const root = fileURLToPath(new URL("../../../../../", import.meta.url));
const bench = ["molecules.json", "heldout.json"].flatMap((f) => JSON.parse(readFileSync(resolve(root, "scripts/layout", f), "utf8")).molecules as { name: string; smiles?: string }[]);
const smilesOf = (name: string) => bench.find((m) => m.name === name)!.smiles!;
const style = styleOf(createWorkspaceDocument().getState().style);
const placed = async (smiles: string) => withoutStereoOpen(await structureFromSmiles(smiles, style)) as Model;

type Wedge = "up" | "down" | undefined;
const bond = (id: number, a: number, b: number, stereo?: Wedge): Bond => ({ id, a, b, order: 1, ...(stereo ? { stereo, narrow: a } : {}) });

/**
 * Butan-2-ol drawn by hand, a little awry: C2 (id 2) its centre, its H (6) drawn as an atom straight up, its OH (5) down; `wh` the
 * H's bond, `wo` the OH's. An alkoxide's O (7) beside it, for an arrow to start from.
 */
const butanol = (wh: Wedge, wo: Wedge): Model => ({
  atoms: [
    { id: 1, x: -1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 2, x: 0, y: 0, r: 0.9, el: "C" },
    { id: 3, x: 1.3, y: -0.75, r: 0.9, el: "C" },
    { id: 4, x: 2.6, y: 0, r: 0.9, el: "C" },
    { id: 5, x: 0, y: -1.5, r: 0.9, el: "O" },
    { id: 6, x: 0, y: 1.5, r: 0.9, el: "H" },
    { id: 7, x: -4, y: 2, r: 0.9, el: "O", charge: -1 },
  ],
  bonds: [bond(11, 1, 2), bond(12, 2, 3), bond(13, 3, 4), bond(14, 2, 5, wo), bond(15, 2, 6, wh)],
});

/** Hexan-2-ol: butan-2-ol's chain drawn on - atoms 8 and 9, bonds 16 and 17 - for a part of it to be cleaned up away from its centre. */
const hexanol = (wh: Wedge, wo: Wedge): Model => {
  const m = butanol(wh, wo);
  return {
    atoms: [...m.atoms, { id: 8, x: 3.9, y: -0.75, r: 0.9, el: "C" }, { id: 9, x: 5.2, y: 0, r: 0.9, el: "C" }],
    bonds: [...m.bonds, bond(16, 4, 8), bond(17, 8, 9)],
  };
};

/** `m` with an H drawn on the atom `on` (id) as an atom `id` of its own, a plain bond `id + 1` to it, in the widest gap round `on`, a bond long. */
function withH(m: Model, on: number, id: number): Model {
  const at = m.atoms.find((a) => a.id === on)!;
  const round = m.bonds.flatMap((b) => (b.a === on ? [b.b] : b.b === on ? [b.a] : [])).map((n) => m.atoms.find((a) => a.id === n)!);
  const ways = round.map((n) => Math.atan2(n.y - at.y, n.x - at.x)).sort((p, q) => p - q);
  let [gap, mid] = [-1, 0];
  ways.forEach((t, i) => {
    const next = i + 1 < ways.length ? ways[i + 1] : ways[0] + 2 * Math.PI;
    if (next - t > gap) [gap, mid] = [next - t, (t + next) / 2];
  });
  const l = Math.hypot(round[0].x - at.x, round[0].y - at.y);
  return { atoms: [...m.atoms, { id, x: at.x + l * Math.cos(mid), y: at.y + l * Math.sin(mid), r: at.r, el: "H" }], bonds: [...m.bonds, { id: id + 1, a: on, b: id, order: 1 }] };
}

/** A canvas holding `m` and the relations `relations`, as a workspace tab is put together. */
function canvas(m: Model, relations: Relation[] = []) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: nextFree(m) + 10, relations, nextRelationId: relations.length + 1 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, store };
}

const electrons = (from: Ref, to: Ref): Relation => ({ id: 1, kind: "electrons", ends: [from, to] });
const link = (a: number, b: number): Relation => ({ id: 1, kind: "link", ends: [{ atom: a }, { atom: b }] });

const at = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;
const apart = (m: Model, p: number, q: number) => Math.hypot(at(m, p).x - at(m, q).x, at(m, p).y - at(m, q).y);
const toSegment = (p: { x: number; y: number }, u: { x: number; y: number }, v: { x: number; y: number }) => {
  const [dx, dy] = [v.x - u.x, v.y - u.y];
  const t = Math.max(0, Math.min(1, ((p.x - u.x) * dx + (p.y - u.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - (u.x + t * dx), p.y - (u.y + t * dy));
};
/** The drawing's bond: the median length of its bonds. */
const bondOf = (m: Model) => {
  const ls = m.bonds.map((b) => apart(m, b.a, b.b)).sort((p, q) => p - q);
  return ls[ls.length >> 1];
};

/**
 * How the H `h` on `on` stands after: its bond's length, and its nearest other atom and nearest bond not its own, each in bonds; whether
 * its bond carries a wedge.
 */
function standing(m: Model, h: number, on: number) {
  const l = bondOf(m);
  const own = m.bonds.find((b) => (b.a === on && b.b === h) || (b.a === h && b.b === on));
  const others = m.atoms.filter((a) => a.id !== h && a.id !== on);
  const near = Math.min(...others.map((a) => apart(m, a.id, h))) / l;
  const bonds = m.bonds.filter((b) => b.a !== h && b.b !== h && b.a !== on && b.b !== on);
  const clear = Math.min(...bonds.map((b) => toSegment(at(m, h), at(m, b.a), at(m, b.b)))) / l;
  return { bonded: !!own, length: apart(m, on, h) / l, near, clear, wedged: own?.stereo === "up" || own?.stereo === "down" };
}

/** The steroid's OH, by id, and C17, the ring carbon bearing it. */
function c17Of(T: Model): { o: number; c17: number } {
  const o = T.atoms.find((a) => a.el === "O" && T.bonds.filter((b) => b.a === a.id || b.b === a.id).length === 1 && T.bonds.some((b) => (b.a === a.id || b.b === a.id) && b.order === 1))!.id;
  return { o, c17: T.bonds.flatMap((b) => (b.a === o ? [b.b] : b.b === o ? [b.a] : []))[0] };
}

describe("an H the page refers to stays drawn", () => {
  it("with nothing referring to it, a centre's H drawn plain is its centre's own: drawn again only where the centre's mark goes on it", async () => {
    // (as before: folded into its centre, the OH's wedge saying it - and so, before, an arrow to it went with it)
    const { doc, store } = canvas(butanol(undefined, "up"));
    await cleanUp(store, null);
    expect(doc.getState().model.atoms.some((a) => a.id === 6)).toBe(false);
  });

  it("an electron arrow to the H on butan-2-ol's centre: the H drawn again, the same atom on its bond, a bond long, clear; plain, the OH's wedge saying the centre; the arrow kept; one Undo", async () => {
    const before = butanol(undefined, "up");
    const arrow = electrons({ atom: 7 }, { atom: 6 });
    const { doc, store } = canvas(before, [arrow]);
    await cleanUp(store, null);
    const after = doc.getState().model;
    expect(after.atoms.filter((a) => a.el === "H").map((a) => a.id)).toEqual([6]);
    expect(after.bonds.find((b) => b.id === 15)).toMatchObject({ a: 2, b: 6 });
    expect(doc.getState().relations).toEqual([arrow]);
    const s = standing(after, 6, 2);
    // (measured: a bond long, in the middle of a gap between two of its centre's bonds - the nearest atom, and the nearest bond not
    //  its centre's, each a bond off: past 0.75 of a bond from any atom and 0.4 from any bond, clear)
    expect(s.length).toBeCloseTo(1, 6);
    expect(s.near).toBeCloseTo(1, 3);
    expect(s.clear).toBeCloseTo(1, 3);
    expect(s.wedged).toBe(false);
    expect(after.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").length).toBe(1);
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
    doc.undo();
    expect(doc.getState().model).toEqual(before);
    expect(doc.getState().relations).toEqual([arrow]);
  });

  it("the H wedged to say the centre, an arrow to it: drawn again, plain, the centre said by the mark the rules put on its OH", async () => {
    const before = butanol("down", undefined);
    const { doc, store } = canvas(before, [electrons({ atom: 7 }, { atom: 6 })]);
    await cleanUp(store, null);
    const after = doc.getState().model;
    expect(standing(after, 6, 2)).toMatchObject({ bonded: true, wedged: false });
    // (by hand: before, the H behind, C1 - O - C3 run round the centre counterclockwise from the front. After, C1 is on the right,
    //  C3 on the left, the O below and the H above, plain: C1 - H - C3 run counterclockwise from the front, the same hand with the O in front)
    const x = (id: number) => after.atoms.find((a) => a.id === id)!.x;
    expect(x(1)).toBeGreaterThan(x(2));
    expect(x(3)).toBeLessThan(x(2));
    expect(after.bonds.filter((b) => b.stereo === "up" || b.stereo === "down").map((b) => [b.id, b.stereo])).toEqual([[14, "up"]]);
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
    expect(doc.getState().relations).toHaveLength(1);
  });

  it("an electron arrow from the C-H bond to the gap at the OH, and an arrow between the H and the O: each keeps the H", async () => {
    for (const r of [electrons({ bond: 15 }, { gap: [2, 7] }), link(6, 7)]) {
      const before = butanol(undefined, "up");
      const { doc, store } = canvas(before, [r]);
      await cleanUp(store, null);
      expect(standing(doc.getState().model, 6, 2), JSON.stringify(r)).toMatchObject({ bonded: true, wedged: false });
      expect(doc.getState().relations).toEqual([r]);
      expect(compared(stereoOf(before), stereoOf(doc.getState().model))).toEqual([]);
    }
  });

  it("the H's referred to are the atom ends, and both atoms of a bond or gap end, that are H's - an atom's written H's are not", () => {
    const m = butanol(undefined, "up");
    expect([...hydrogensReferredTo([electrons({ atom: 7 }, { atom: 6 })], m)]).toEqual([6]);
    expect([...hydrogensReferredTo([electrons({ bond: 15 }, { atom: 1 })], m)]).toEqual([6]);
    expect([...hydrogensReferredTo([electrons({ gap: [6, 7] }, { atom: 1 })], m)]).toEqual([6]);
    expect([...hydrogensReferredTo([electrons({ atom: 5, h: true }, { atom: 1 }), link(1, 5)], m)]).toEqual([]);
  });

  it("a centre whose own rules draw no H - a steroid's C17, its OH wedged: every choice of every option keeps the H an arrow points to, or leaves the drawing as it is, saying so", async () => {
    const T = await placed(smilesOf("Testosterone"));
    const { o, c17 } = c17Of(T);
    const before = withH(T, c17, 900);
    const ring = T.bonds.find((b) => b.a === c17 || b.b === c17)!;
    // (each choice of each option, the key's first; a choice said of a bond, of a bond of the ring at the centre - a Hydrogens row too, once one is in the table)
    const asks: CleanUpOptions[] = CLEAN_UP_ROWS.flatMap((row) =>
      row.choices.map((c) => ({ ...CLEAN_UP_DEFAULTS, [row.field]: "bond" in c && c.bond ? { bond: ring.id, lies: c.value } : c.value }) as CleanUpOptions),
    );
    expect(asks.length).toBeGreaterThanOrEqual(13);
    const left: unknown[] = [];
    for (const options of asks) {
      const { doc, store } = canvas(before, [link(900, o)]);
      const said = await cleanUp(store, null, options).then(
        () => null,
        (e: Error) => e.message,
      );
      const after = doc.getState().model;
      // (a shape the steroid does not come nearer to is refused, and nothing moves)
      if (said != null) {
        expect(said, JSON.stringify(options)).toBe(`${new DoesNotFold().message}.`);
        expect(after, JSON.stringify(options)).toEqual(before);
        expect(doc.getState().relations, JSON.stringify(options)).toEqual([link(900, o)]);
        left.push(options.shape);
        continue;
      }
      const s = standing(after, 900, c17);
      expect(s, JSON.stringify(options)).toMatchObject({ bonded: true, wedged: false });
      // (measured under every choice: a bond long, its nearest atom and nearest bond each 0.908 of a bond off; with the skeleton as it lies
      // the OH turned aside for it, further off)
      expect(s.length, JSON.stringify(options)).toBeCloseTo(1, 6);
      if (options.skeleton === "asItLies") {
        expect(Math.min(s.near, s.clear), JSON.stringify(options)).toBeGreaterThan(0.9);
      } else {
        expect(s.near, JSON.stringify(options)).toBeCloseTo(0.908, 3);
        expect(s.clear, JSON.stringify(options)).toBeCloseTo(0.908, 3);
      }
      expect(doc.getState().relations, JSON.stringify(options)).toHaveLength(1);
      expect(compared(stereoOf(before), stereoOf(after)), JSON.stringify(options)).toEqual([]);
    }
    // (its four rings are neither folded nor turned to be as wide as high: every other choice draws it)
    expect(left).toEqual(["square"]);
  }, measured(1000));

  it("a bridgehead of a bicycle drawn in perspective: its H an arrow points to drawn there again", async () => {
    const C = await placed(smilesOf("Cocaine"));
    const n = C.atoms.find((a) => a.el === "N")!;
    const head = C.bonds.flatMap((b) => (b.a === n.id ? [b.b] : b.b === n.id ? [b.a] : [])).find((id) => C.bonds.filter((b) => b.a === id || b.b === id).length === 3)!;
    expect(C.atoms.filter((a) => a.z != null).length).toBeGreaterThan(0);
    const before = withH(C, head, 900);
    const { doc, store } = canvas(before, [link(900, n.id)]);
    await cleanUp(store, null);
    const after = doc.getState().model;
    const s = standing(after, 900, head);
    // (measured: a bond long, its nearest atom and nearest bond each 1.218 of a bond off)
    expect(s).toMatchObject({ bonded: true, wedged: false });
    expect(s.length).toBeCloseTo(1, 6);
    expect(s.near).toBeCloseTo(1.218, 3);
    expect(s.clear).toBeCloseTo(1.218, 3);
    expect(doc.getState().relations).toHaveLength(1);
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
  });

  it("by a part - the centre in it, beside it, or neither: the H an arrow points to drawn again, or left where it is", async () => {
    // (the part by two of its bonds, each drawn awry: the centre in it, bonded to it, and two bonds off it)
    for (const bonds of [[11, 12], [13, 16], [16, 17]]) {
      const ends = hexanol(undefined, "up").bonds.filter((b) => bonds.includes(b.id)).flatMap((b) => [b.a, b.b]);
      const before = { ...hexanol(undefined, "up"), atoms: hexanol(undefined, "up").atoms.map((a) => (ends.includes(a.id) ? { ...a, y: a.y + 0.4 } : a)) };
      const { doc, store } = canvas(before, [electrons({ atom: 7 }, { atom: 6 })]);
      await cleanUp(store, ends, CLEAN_UP_DEFAULTS, { part: { atoms: ends, bonds } });
      const after = doc.getState().model;
      expect(after, JSON.stringify(bonds)).not.toEqual(before);
      expect(standing(after, 6, 2), JSON.stringify(bonds)).toMatchObject({ bonded: true, wedged: false });
      // (two bonds off the part, its centre with the rest: the H with it, exactly where it was)
      if (bonds[0] === 16) expect([at(after, 6).x, at(after, 6).y]).toEqual([at(before, 6).x, at(before, 6).y]);
      expect(doc.getState().relations).toHaveLength(1);
      expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
    }
  });

  it("no H referred to: an arrow between two heavy atoms leaves the drawing exactly as with none - the centre's H drawn plain folded, as before", async () => {
    const T = await placed(smilesOf("Testosterone"));
    const os = T.atoms.filter((a) => a.el === "O").map((a) => a.id);
    const { c17 } = c17Of(T);
    const plain = canvas(withH(T, c17, 900));
    await cleanUp(plain.store, null);
    const arrowed = canvas(withH(T, c17, 900), [link(os[0], os[1])]);
    await cleanUp(arrowed.store, null);
    expect(arrowed.doc.getState().model).toEqual(plain.doc.getState().model);
    expect(plain.doc.getState().model.atoms.some((a) => a.id === 900)).toBe(false);
  });
  it("Draw flat on a chair: the H an arrow points to, on a centre of the ring, drawn again flat", async () => {
    // (2-methylcyclohexanol, its C1's H drawn and an arrow from it to the O; drawn as a chair, then flat)
    const M = await placed("C[C@@H]1CCCC[C@H]1O");
    const { o, c17: c1 } = c17Of(M);
    const before = withH(M, c1, 900);
    const { doc, store } = canvas(before, [link(900, o)]);
    const ring = ringsOf(doc.getState().model)[0].ids;
    const made = chairsOn(doc.getState().model, [ring]);
    if (!made || "refused" in made) throw new Error("no chair");
    store.getState().drawAsChair(made);
    expect(doc.getState().model.atoms.filter((a) => a.z != null).length).toBe(6);
    expect(await drawnFlatOn(store, [ring])).toBeNull();
    const after = doc.getState().model;
    expect(after.atoms.filter((a) => a.z != null)).toEqual([]);
    expect(standing(after, 900, c1)).toMatchObject({ bonded: true, wedged: false });
    expect(doc.getState().relations).toHaveLength(1);
    expect(compared(stereoOf(before), stereoOf(after))).toEqual([]);
  });
});
