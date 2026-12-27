import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { atOnce } from "../utils/inTurns";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { reactionOf } from "./atomMap";
import { cleanUp } from "./cleanUp";
import { CLEAR, clearOfEachOther, type Stood } from "./keptClear";

// Structures cleaned up together that did not touch before do not touch after: the smaller is moved aside by the least way, the rest stay.

const style = styleOf(createWorkspaceDocument().getState().style);
let next = 1;
/** A straight line of `n` bonds about (x, y), `turn` degrees round. */
function rod(n: number, x: number, y: number, turn: number, first = (next += 100)): Model {
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  return {
    atoms: Array.from({ length: n + 1 }, (_, i) => ({ id: first + i, x: x + (i - n / 2) * L * c, y: y + (i - n / 2) * L * s, r: 0.9, el: "C" })),
    bonds: Array.from({ length: n }, (_, i) => ({ id: first + 50 + i, a: first + i, b: first + i + 1, order: 1 as const })),
  };
}
/** A rod that stood upright, level now, about the same middle. */
const levelled = (n: number, x: number, y: number): Stood => {
  const was = rod(n, x, y, 90);
  return { was: [was], now: [rod(n, x, y, 0, was.atoms[0].id)] };
};
const asides = (cleaned: Stood[], others: Model[] = [], lines: [{ x: number; y: number }, { x: number; y: number }][] = []) => atOnce(clearOfEachOther(cleaned, others, lines, style));

describe("structures cleaned up together", () => {
  it("that would lie end over end are set a bond apart, the smaller moved by the least way", () => {
    // (ten bonds and eight, their middles eight bonds apart: level, they lie over each other by one bond - along the line it is two bonds
    //  to a gap of one; straight up, one)
    const [long, short] = asides([levelled(10, 0, 0), levelled(8, 8 * L, 0)]);
    expect(long).toBeNull();
    expect(Math.abs(short!.x)).toBeLessThan(1e-6);
    expect(Math.abs(short!.y)).toBeGreaterThanOrEqual(CLEAR - 1e-6);
    expect(Math.abs(short!.y)).toBeLessThan(CLEAR + 0.02 * L);
    // (a fifth of a bond higher to begin with: four fifths are enough)
    const higher = asides([levelled(10, 0, 0), levelled(8, 8 * L, 0.2 * L)])[1]!;
    expect(higher.y).toBeGreaterThanOrEqual(0.8 * L - 1e-6);
    expect(higher.y).toBeLessThan(0.82 * L);
  });

  it("clear of each other all stay", () => {
    expect(asides([levelled(6, 0, 0), levelled(6, 8 * L, 0), levelled(6, 0, 8 * L)])).toEqual([null, null, null]);
  });

  /** A rod of eight bonds level before and after, and one of six upright before and level after, `gap` bonds past its end. */
  const past = (gap: number, y = 0): Stood[] => [{ was: [rod(8, 0, 0, 0)], now: [rod(8, 0, 0, 0)] }, levelled(6, (4 + gap + 3) * L, y)];

  it("that come nearer than a bond, not touching, are set a bond apart, the smaller moved by no more than it needs", () => {
    // (three bonds and a half apart before; half a bond, end to end, after)
    const [long, short] = asides(past(0.5));
    expect(long).toBeNull();
    expect(Math.hypot(short!.x, short!.y)).toBeLessThan(0.52 * L);
    expect(short!.x).toBeGreaterThanOrEqual(0.5 * L - 1e-6);
    // (within a tenth of a bond of it, none is moved)
    expect(asides(past(0.95))).toEqual([null, null]);
  });

  it("that come nearer than a bond stay where no bond's way leaves them clear, and go neither nearer to a neighbour nor to an arrow for it", () => {
    // (rods level over and under both, and one past the short one's end: the long one goes, the other way - and with one past its end too,
    //  neither)
    const walls = [rod(24, 3 * L, 1.2 * L, 0), rod(24, 3 * L, -1.2 * L, 0), rod(3, 11.7 * L, 0, 90)];
    const [long, none] = asides(past(0.5), walls);
    expect([long!.x < -0.5 * L + 1e-6, Math.abs(long!.y) < 1e-6, none]).toEqual([true, true, null]);
    expect(asides(past(0.5), [...walls, rod(3, -5.2 * L, 0, 90)])).toEqual([null, null]);
    // (an arrow a bond and a fifth past its other end: it goes that way no further than a bond off it, and so another way)
    const from = { x: 11.7 * L, y: 0 };
    const [, short] = asides(past(0.5), [], [[from, { x: 16 * L, y: 0 }]]);
    const end = { x: 10.5 * L + short!.x, y: short!.y };
    expect(Math.hypot(from.x - end.x, from.y - end.y)).toBeGreaterThanOrEqual(L - 1e-6);
    expect(Math.hypot(4.5 * L + short!.x - 4 * L, short!.y)).toBeGreaterThanOrEqual(L - 1e-6);
  });

  it("that stood nearer than a bond come no nearer than they stood", () => {
    // (0.7 of a bond before, 0.4 after)
    const two: Stood[] = [{ was: [rod(8, 0, 0, 0)], now: [rod(8, 0, 0, 0)] }, { was: [rod(6, 7.7 * L, 0, 0)], now: [rod(6, 7.4 * L, 0, 0)] }];
    const [long, short] = asides(two);
    expect(long).toBeNull();
    expect(short!.x).toBeGreaterThanOrEqual(0.3 * L - 1e-6);
    expect(short!.x).toBeLessThan(0.32 * L);
  });

  it("one moved off what it lay on, and then off what it came near to, goes both ways together", () => {
    // (the short rod lies over the long one's end, a third six tenths of a bond above it, a short one of the page's below: it is moved
    //  along past the end first, as near to the third as it was, and down from that one next)
    const third: Stood = { was: [rod(14, 15 * L, 4 * L, 0)], now: [rod(14, 15 * L, 0.6 * L, 0)] };
    const [long, short, above] = asides([levelled(12, 0, 0), levelled(4, 7.5 * L, 0), third], [rod(2, 5.8 * L, -1.32 * L, 0)]);
    expect([long, above]).toEqual([null, null]);
    expect(short!.x).toBeGreaterThan(1.4 * L);
    expect(0.6 * L - short!.y).toBeGreaterThanOrEqual(L - 1e-6);
    expect(Math.hypot(short!.x - 0.5 * L, short!.y)).toBeGreaterThanOrEqual(L - 1e-6);
  });

  it("that lay across each other before may do so after", () => {
    const cross: Stood = { was: [rod(8, 0, 0, 90)], now: [rod(8, 0, 0, 0)] };
    expect(asides([cross, { was: [rod(8, 0, L, 0)], now: [rod(8, L, 0, 45)] }])).toEqual([null, null]);
  });

  it("that only stood near each other, touching by a label or less, do not lie across each other after: as near as they stood, no nearer", () => {
    // (a fifth of a bond between them before; level, and turned across it, after)
    const near: Stood = { was: [rod(8, 0, 0, 0)], now: [rod(8, 0, 0, 0)] };
    const over = (gap: number): Stood => ({ was: [rod(6, 0, gap, 0)], now: [rod(6, 0, gap, 60)] });
    const [stays, goes] = asides([near, over(0.2 * L)]);
    expect(stays).toBeNull();
    const far = Math.hypot(goes!.x, goes!.y);
    expect(far).toBeGreaterThan(2 * L);
    // (put there, a fifth of a bond off: what is left between them as they are moved nothing at all on)
    const put = rod(6, goes!.x, 0.2 * L + goes!.y, 60);
    const least = Math.min(...put.atoms.map((a) => (Math.abs(a.x) <= 4 * L ? Math.abs(a.y) : Math.hypot(Math.abs(a.x) - 4 * L, a.y))));
    expect(least).toBeGreaterThanOrEqual(0.2 * L - 1e-6);
    expect(least).toBeLessThan(0.25 * L);
    // (and no nearer than they stood, but not across: both stay)
    expect(asides([near, { was: [rod(6, 0, 0.2 * L, 0)], now: [rod(6, 0, 0.15 * L, 0)] }])).toEqual([null, null]);
  });

  it("whose labels alone lay over each other, their bonds not across, are set clear where their bonds would be", () => {
    // (an OH at the end of each, one letter over the other; one of them turned through the other's line)
    const ends = (m: Model): Model => ({ ...m, atoms: m.atoms.map((a, i) => (i === m.atoms.length - 1 ? { ...a, el: "O" } : a)) });
    const level = ends(rod(8, -4.05 * L, 0, 0));
    const other = ends(rod(6, 3.05 * L, 0, 180));
    const [stays, goes] = asides([{ was: [level], now: [level] }, { was: [other], now: [ends(rod(6, -2 * L, 0.3 * L, 90, other.atoms[0].id))] }]);
    expect(stays).toBeNull();
    expect(Math.hypot(goes!.x, goes!.y)).toBeGreaterThan(L);
    // (their labels over each other still, their bonds not across: both stay)
    expect(asides([{ was: [level], now: [level] }, { was: [other], now: [other] }])).toEqual([null, null]);
  });

  it("left as drawn is not moved: the one laid out goes, be it the larger", () => {
    const [stays, goes] = asides([{ ...levelled(8, 8 * L, 0), stays: true }, levelled(10, 0, 0)]);
    expect(stays).toBeNull();
    expect(goes).not.toBeNull();
  });

  it("goes neither onto another structure of the page nor onto an arrow", () => {
    // (what stands above and below the two takes the least way up and down)
    const pair = () => [levelled(10, 0, 0), levelled(8, 8 * L, 0)];
    const free = asides(pair())[1]!;
    const up = free.y > 0;
    const blocked = asides(pair(), [rod(12, 8 * L, (up ? 1 : -1) * 1.2 * L, 0)])[1]!;
    expect(Math.sign(blocked.y)).toBe(up ? -1 : 1);
    const line = (y: number): [{ x: number; y: number }, { x: number; y: number }] => [{ x: 2 * L, y }, { x: 14 * L, y }];
    const both = asides(pair(), [], [line(1.2 * L), line(-1.2 * L)])[1]!;
    expect(Math.hypot(both.x, both.y)).toBeGreaterThan(CLEAR + 0.1 * L);
    expect(Math.abs(Math.abs(both.y) - 1.2 * L)).toBeGreaterThanOrEqual(L / 3 - 1e-6);
  });

  it("shown larger is kept clear as it is shown, and moved by as much less as it is laid out smaller", () => {
    const large = (s: Stood): Stood => ({ was: s.was.map((m) => ({ ...m, atoms: m.atoms.map((a) => ({ ...a, magnified: 2 })) })), now: s.now });
    // (alone at twice its size, six bonds reach six bonds to each side, onto one that reaches from seven less three)
    expect(asides([levelled(8, 0, 0), levelled(6, 8 * L, 0)])).toEqual([null, null]);
    const [, by] = asides([levelled(8, 0, 0), large(levelled(6, 8 * L, 0))]);
    expect(2 * Math.hypot(by!.x, by!.y)).toBeGreaterThanOrEqual(CLEAR - 1e-6);
    expect(2 * Math.hypot(by!.x, by!.y)).toBeLessThan(1.3 * CLEAR);
  });
});

describe("one structure cleaned up beside others", () => {
  it("that would lie across a neighbour goes aside itself, by the least way, the neighbour staying - be it the smaller", () => {
    // (ten bonds, upright beside four that lie level on its middle's height, their ends a bond and a half off it: level, it reaches over
    //  them by three bonds and a half - straight up or down, a bond clears it)
    const [by, ...more] = asides([levelled(10, 0, 0)], [rod(4, 3.5 * L, 0, 0)]);
    expect(more).toEqual([]);
    expect(Math.abs(by!.x)).toBeLessThan(1e-6);
    expect(Math.abs(by!.y)).toBeGreaterThanOrEqual(CLEAR - 1e-6);
    expect(Math.abs(by!.y)).toBeLessThan(CLEAR + 0.02 * L);
    // (put there and cleaned up again, it stays)
    const put = rod(10, by!.x, by!.y, 0);
    expect(asides([{ was: [put], now: [put] }], [rod(4, 3.5 * L, 0, 0)])).toEqual([null]);
  });

  it("stays where it is clear of them, where it lay across them before, and where only a part of it is cleaned", () => {
    expect(asides([levelled(6, 0, 0)], [rod(4, 6.2 * L, 0, 0)])).toEqual([null]);
    expect(asides([levelled(6, 0, 0)], [rod(4, 0, 2 * L, 0)])).toEqual([null]);
    expect(asides([{ ...levelled(10, 0, 0), stays: true }], [rod(4, 3.5 * L, 0, 0)])).toEqual([null]);
  });

  it("goes onto none of the others, however many stand round, nor onto an arrow", () => {
    const others = [rod(4, 3.5 * L, 0, 0), rod(12, 0, 5.2 * L, 0), rod(12, 0, -5.2 * L, 0)];
    const [by] = asides([levelled(10, 0, 0)], others, [[{ x: -6 * L, y: -2 * L }, { x: 6 * L, y: -2 * L }]]);
    expect(by!.y).toBeGreaterThanOrEqual(CLEAR - 1e-6);
    // (its atoms from the lines of the others: a bond at the least, as all of them stood)
    for (const o of others) for (const p of o.atoms) expect(Math.min(...rod(10, by!.x, by!.y, 0).atoms.map((a) => Math.hypot(a.x - p.x, a.y - p.y)))).toBeGreaterThan(0.95 * L);
  });

  it("in a row goes along it, away from what it would lie across, and past nothing", () => {
    const inRow = { ...levelled(10, 0, 0), along: { x: 1, y: 0 } };
    // (a neighbour from four bonds off to its right: five bonds level reach a bond over it, and it stands a bond off)
    const [by] = asides([inRow], [rod(4, 6 * L, 0, 0)]);
    expect([by!.x, by!.y]).toEqual([expect.closeTo(-2 * L, 1), 0]);
    expect(by!.x).toBeLessThanOrEqual(-2 * L + 1e-6);
    // (another on its other side, in the way: it stays about its own middle; at no row, it goes up or down)
    const both = [rod(4, 6 * L, 0, 0), rod(4, -7.5 * L, 0, 90)];
    expect(asides([inRow], both)).toEqual([null]);
    expect(Math.abs(asides([levelled(10, 0, 0)], both)[0]!.y)).toBeGreaterThanOrEqual(CLEAR - 1e-6);
  });

  it("what stands inside a ring of it, or round it, is let be", () => {
    // (a ring of twenty atoms about a rod of two bonds; drawn anew, its side comes to lie on the rod)
    const ring = (x: number, first: number): Model => ({
      atoms: Array.from({ length: 20 }, (_, i) => ({ id: first + i, x: x + 3.2 * L * Math.cos((i * Math.PI) / 10), y: 3.2 * L * Math.sin((i * Math.PI) / 10), r: 0.9, el: "C" })),
      bonds: Array.from({ length: 20 }, (_, i) => ({ id: first + 50 + i, a: first + i, b: first + ((i + 1) % 20), order: 1 as const })),
    });
    const guest = rod(2, 0, 0, 0);
    expect(asides([{ was: [ring(0, 10000)], now: [ring(3 * L, 10000)] }], [guest])).toEqual([null]);
    expect(asides([{ was: [guest], now: [rod(2, 3 * L, 0, 0, guest.atoms[0].id)] }], [ring(0, 10000)])).toEqual([null]);
    // (beside each other, not one in the other: it goes)
    expect(asides([{ was: [ring(0, 10000)], now: [ring(3 * L, 10000)] }], [rod(2, 6 * L, 0, 0)])[0]).not.toBeNull();
  });
});

describe("Clean up of one chain among others", () => {
  /** A page of `n` chains of twelve carbons, upright, five bonds apart, and what else is on it; the ids of each one's atoms. */
  const pageOf = (n: number, more: object = {}) => {
    const one = drawnFromSmiles("CCCCCCCCCCCC");
    const mid = { x: one.atoms.reduce((t, a) => t + a.x, 0) / 12, y: one.atoms.reduce((t, a) => t + a.y, 0) / 12 };
    const chains = Array.from({ length: n }, (_, k) => ({
      atoms: one.atoms.map((a) => ({ ...a, x: 5 * k * L - (a.y - mid.y), y: a.x - mid.x, id: 100 * k + a.id })),
      bonds: one.bonds.map((b) => ({ ...b, id: 100 * k + b.id, a: 100 * k + b.a, b: 100 * k + b.b })),
    }));
    const doc = createWorkspaceDocument();
    doc.reset({ ...doc.getState(), model: { atoms: chains.flatMap((c) => c.atoms), bonds: chains.flatMap((c) => c.bonds) }, nextId: 1000, ...more } as never);
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const its = (k: number) => store.getState().model.atoms.filter((a) => Math.floor(a.id / 100) === k);
    const middle = (k: number) => ({ x: its(k).reduce((t, a) => t + a.x, 0) / 12, y: its(k).reduce((t, a) => t + a.y, 0) / 12 });
    /** The least any line of the `k`th is from one of another: 0 where they cross. */
    const clearOf = (k: number) => Math.min(...its(k).flatMap((a) => store.getState().model.atoms.filter((b) => Math.floor(b.id / 100) !== k).map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
    return { doc, store, its, middle, clearOf, first: (k: number) => 100 * k + one.atoms[0].id };
  };

  it.each([
    ["the key", CLEAN_UP_DEFAULTS],
    ["Shape: Wide", { ...CLEAN_UP_DEFAULTS, shape: "wide" as const }],
    ["Perspective: Flat", { ...CLEAN_UP_DEFAULTS, perspective: "flat" as const }],
  ])("by %s: it alone goes, off the others, in one step, and a second one leaves it there", async (_, options) => {
    const { doc, store, its, middle, clearOf, first } = pageOf(3);
    const before = store.getState().model;
    const depth = doc.history().undoDepth;
    await cleanUp(store, first(1), options);
    expect(doc.history().undoDepth).toBe(depth + 1);
    const [xs, ys] = [its(1).map((a) => a.x), its(1).map((a) => a.y)];
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(6.5 * L);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(3.5 * L);
    // (the others as they were, atom for atom)
    for (const k of [0, 2]) expect(its(k)).toEqual(before.atoms.filter((a) => Math.floor(a.id / 100) === k));
    expect(clearOf(1)).toBeGreaterThan(0.95 * L);
    // (by the least: just past the ends of the two beside it, five and a half zigzags up or down)
    expect(Math.hypot(middle(1).x - 5 * L, middle(1).y)).toBeLessThan(6.6 * L);
    const at = its(1);
    await cleanUp(store, first(1), options).catch(() => undefined);
    its(1).forEach((a, i) => expect(Math.hypot(a.x - at[i].x, a.y - at[i].y)).toBeLessThan(1e-3 * L));
  });

  it("at an arrow, keeps its row", async () => {
    // (two chains, an arrow of three bonds between them)
    const arrows = [{ id: 1, x: 2.5 * L, y: 0, angle: 0, length: 3 * L }];
    const { store, middle, first, its, clearOf } = pageOf(2, { arrows });
    await cleanUp(store, first(1));
    expect(Math.abs(middle(1).y)).toBeLessThan(1e-6);
    expect(middle(1).x).toBeGreaterThan(5 * L);
    expect([clearOf(1) > 0.95 * L, Math.min(...its(1).map((a) => a.x)) > Math.max(...its(0).map((a) => a.x))]).toEqual([true, true]);
    expect(reactionOf(store.getState().model, store.getState().arrows[0], [], store.getState().arrows).products.flat()).toHaveLength(12);
  });

  it("between arrows that go two ways, stays about its own middle", async () => {
    // (one arrow in from the left, one down from it)
    const arrows = [{ id: 1, x: 2.5 * L, y: 0, angle: 0, length: 3 * L }, { id: 2, x: 5 * L, y: -8 * L, angle: -Math.PI / 2, length: 3 * L }];
    const { store, middle, first } = pageOf(2, { arrows });
    await cleanUp(store, first(1));
    expect([middle(1).x - 5 * L, middle(1).y].map((v) => Math.abs(v) < 1e-6)).toEqual([true, true]);
  });

  it("by itself on the page, stays about its own middle", async () => {
    const { store, middle, first } = pageOf(1);
    await cleanUp(store, first(0));
    expect(Math.hypot(middle(0).x, middle(0).y)).toBeLessThan(1e-6);
  });
});

describe("Clean up of a page of chains at a slant", () => {
  it("lays them level, none across another, with the words of the one moved going along, in one step", async () => {
    // (three dodecanes upright, five bonds apart: level, each is some ten bonds long)
    const one = drawnFromSmiles("CCCCCCCCCCCC");
    const mid = { x: one.atoms.reduce((t, a) => t + a.x, 0) / 12, y: one.atoms.reduce((t, a) => t + a.y, 0) / 12 };
    const wide = Math.max(...one.atoms.map((a) => a.x)) - Math.min(...one.atoms.map((a) => a.x));
    const tall = Math.max(...one.atoms.map((a) => a.y)) - Math.min(...one.atoms.map((a) => a.y));
    const upright = wide > tall ? (a: { x: number; y: number }) => ({ x: -(a.y - mid.y), y: a.x - mid.x }) : (a: { x: number; y: number }) => ({ x: a.x - mid.x, y: a.y - mid.y });
    const chains = [0, 1, 2].map((n) => ({
      atoms: one.atoms.map((a) => ({ ...a, ...{ x: upright(a).x + 5 * n * L, y: upright(a).y }, id: 100 * n + a.id })),
      bonds: one.bonds.map((b) => ({ ...b, id: 100 * n + b.id, a: 100 * n + b.a, b: 100 * n + b.b })),
    }));
    const doc = createWorkspaceDocument();
    const under = (n: number) => ({ id: 900 + n, x: 5 * n * L, y: -8 * L, text: `chain ${n}`, of: { atom: 100 * n + one.atoms[0].id } });
    doc.reset({ ...doc.getState(), model: { atoms: chains.flatMap((c) => c.atoms), bonds: chains.flatMap((c) => c.bonds) }, captions: [0, 1, 2].map(under), nextId: 1000 } as never);
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const before = doc.history().undoDepth;
    await cleanUp(store, null);
    expect(doc.history().undoDepth).toBe(before + 1);
    const { model, captions } = store.getState();
    const boxes = [0, 1, 2].map((n) => {
      const its = model.atoms.filter((a) => Math.floor(a.id / 100) === n);
      const [xs, ys] = [its.map((a) => a.x), its.map((a) => a.y)];
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    });
    // (level, and no two over each other)
    for (const b of boxes) expect(b.x1 - b.x0).toBeGreaterThan(9 * L * 0.8);
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) expect(Math.max(boxes[j].x0 - boxes[i].x1, boxes[i].x0 - boxes[j].x1, boxes[j].y0 - boxes[i].y1, boxes[i].y0 - boxes[j].y1)).toBeGreaterThan(0.3 * L);
    // (one of them still about its own middle, and each one's words as far under it as any other's)
    const middles = boxes.map((b, n) => Math.hypot((b.x0 + b.x1) / 2 - 5 * n * L, (b.y0 + b.y1) / 2));
    expect(Math.min(...middles)).toBeLessThan(0.3 * L);
    const drop = captions.map((c, n) => boxes[n].y0 - c.y);
    for (const d of drop) expect(Math.abs(d - drop[0])).toBeLessThan(0.05 * L);
    for (const [n, c] of captions.entries()) expect(Math.abs(c.x - (boxes[n].x0 + boxes[n].x1) / 2)).toBeLessThan(0.5 * L);
  });
});
