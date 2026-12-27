import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { atOnce } from "../utils/inTurns";
import { drawnFromSmiles } from "../utils/smilesDrawn";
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
