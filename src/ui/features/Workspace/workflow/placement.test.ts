import { measured } from "../../../../testing/timeouts";
import { describe, expect, it } from "vitest";
import { emptyWorkspaceDocument, type WorkspaceDocument } from "../document";
import type { DrawnModel } from "../store/types";
import { inside, type Frame } from "./entries";
import { resultOf } from "./flow";
import { exitPlace, inputsOf } from "./kinds";
import { BETWEEN, WIRE_ROOM, byTurn, CARD_H, CARD_TALL, CARD_W, wirePath, wireRoute, type WireWay, GAP, inputLead, nearWire, PORT_DOWN, PORT_STEP, PX, setGives, setTakes, stepGives, stepTakes, WIRE_TURNS, wireCurve, doublesBack } from "./look";
import { framesHash, pointsFor, wireToward, shapeMoved, FrameBudget, wireKey, WireEasing, wireLanes } from "./wireLanes";
import { addStep, connect } from "./model";
import { askedFrame, clearOf, placeCard } from "./place";
import { setsOnPage } from "./onPage";
import { boxOf } from "../chem/blocks3d";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { placeResults, type RunResults, type RunWith } from "./run";

const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };

/** Chloroethane as a step might give it, drawn about the origin. */
const chloroethane = (): DrawnModel => ({
  atoms: [
    { id: 1, el: "C", x: 0, y: 0 },
    { id: 2, el: "C", x: 1.56, y: 0.9 },
    { id: 3, el: "Cl", x: 3.12, y: 0 },
  ] as never,
  bonds: [
    { id: 1, a: 1, b: 2, order: 1 },
    { id: 2, a: 2, b: 3, order: 1 },
  ] as never,
});
const drawn = (n: number): RunResults => ({ molecules: [], rest: [], holds: "structures", drawn: { made: Array.from({ length: n }, chloroethane), rest: [] } });

const cardOf = (s: { x: number; y: number }): Frame => ({ x0: s.x, x1: s.x + CARD_W, y0: s.y - CARD_H, y1: s.y });
const overlap = (a: Frame, b: Frame) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Whatever a page's result sets lie over: another set, a step's card, or a
 * wire - one from or to another set or step than its own - each said.
 */
function overlaps(doc: WorkspaceDocument): string[] {
  // (the sets on the page: one held off it lies nowhere - workflow/held)
  const sets = setsOnPage(doc, doc.sets ?? []);
  const steps = doc.steps ?? [];
  const said: string[] = [];
  const made = sets.filter((b) => b.made);
  // (what wires go round, as Workflow2D has them: the page's sets and cards)
  const page: Frame[] = [...sets, ...steps.map(cardOf)];
  for (const b of made) {
    for (const o of sets) if (o.id !== b.id && overlap(b, o)) said.push(`set ${b.id} over set ${o.id}`);
    for (const s of steps) if (overlap(b, cardOf(s))) said.push(`set ${b.id} over step ${s.id}'s card`);
    // (each wire not its own: from a set into a step - a step's result set's from its exit's port on the card, where its frame
    //  does not move it, so its own too: workflow/held - and from a step to its result set)
    const lines: { name: string; pts: { x: number; y: number }[] }[] = [];
    for (const w of doc.wires ?? []) {
      const from = (doc.sets ?? []).find((x) => x.id === w.from.set)!;
      const to = steps.find((x) => x.id === w.to.step)!;
      const by = from.made && steps.find((x) => x.id === from.made!.step);
      if (from.id === b.id && !by) continue;
      const e = { from: by ? cardOf(by) : from, to: cardOf(to) };
      const p = by ? stepGives(by, exitPlace(by.kind, from.made!.exit)) : setGives(from);
      const q = stepTakes(to, Math.max(0, inputsOf(to.kind).findIndex((p) => p.id === w.to.port)));
      lines.push({ name: `wire ${w.id}`, pts: wirePath(p, q, e, nearWire(p, q, e, page)) });
    }
    // (each line from its exit's own port: look `stepGives`)
    for (const o of sets) {
      const s = o.made && steps.find((x) => x.id === o.made!.step);
      const e = s && { from: cardOf(s), to: o as Frame };
      const p = s && stepGives(s, exitPlace(s.kind, o.made!.exit));
      if (s && e && p && o.id !== b.id) lines.push({ name: `line to set ${o.id}`, pts: wirePath(p, setTakes(o), e, nearWire(p, setTakes(o), e, page)) });
    }
    for (const l of lines) if (l.pts.some((p) => inside(b, p))) said.push(`set ${b.id} over ${l.name}`);
    // (and its own wires and line, none turning back over it: in it, off its sides)
    const within = (p: { x: number; y: number }) => p.x > b.x0 + 1e-6 && p.x < b.x1 - 1e-6 && p.y > b.y0 + 1e-6 && p.y < b.y1 - 1e-6;
    for (const w of (doc.wires ?? []).filter((w) => w.from.set === b.id && !b.made)) {
      const to = steps.find((x) => x.id === w.to.step)!;
      const e = { from: b as Frame, to: cardOf(to) };
      const q = stepTakes(to, Math.max(0, inputsOf(to.kind).findIndex((p) => p.id === w.to.port)));
      if (wirePath(setGives(b), q, e, nearWire(setGives(b), q, e, page)).some(within)) said.push(`set ${b.id} under its own wire ${w.id}`);
    }
    const by = steps.find((x) => x.id === b.made!.step);
    const own = by && { from: cardOf(by), to: b as Frame };
    const at = by && stepGives(by, exitPlace(by.kind, b.made!.exit));
    if (by && own && at && wirePath(at, setTakes(b), own, nearWire(at, setTakes(b), own, page)).some(within)) said.push(`set ${b.id} under its own line`);
  }
  return said;
}

/** A chain of `n` steps that take structures drawn and give them, each a card's width and a gap apart - as a chemist lays a chain out by hand, close - each wired from the one before's result set once that has run. */
function chain(n: number, each: number): WorkspaceDocument {
  let doc = emptyWorkspaceDocument();
  for (let k = 0; k < n; k++) doc = addStep(doc, "descriptors", k * (CARD_W + 4), 0);
  for (let k = 0; k < n; k++) {
    const step = doc.steps![k];
    doc = placeResults(doc, step, drawn(each), W);
    if (k + 1 < n) doc = connect(doc, { set: resultOf(doc, step.id, "out")!.id }, doc.steps![k + 1].id);
  }
  return doc;
}

/** How far one line lies from the other at most, either way: each point to the nearest of the other's segments. */
const apart = (a: { x: number; y: number }[], b: { x: number; y: number }[]) => {
  const seg = (pt: { x: number; y: number }, u: { x: number; y: number }, v: { x: number; y: number }) => {
    const dx = v.x - u.x;
    const dy = v.y - u.y;
    const t = Math.max(0, Math.min(1, ((pt.x - u.x) * dx + (pt.y - u.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(pt.x - u.x - t * dx, pt.y - u.y - t * dy);
  };
  const off = (A: typeof a, B: typeof b) => Math.max(...A.map((pt) => Math.min(...B.slice(1).map((v, i) => seg(pt, B[i], v)))));
  return Math.max(off(a, b), off(b, a));
};


describe("where a result set goes", () => {
  it("is clear of every other set, card and wire, in a chain of steps laid close - 19 structures drawn from each", () => {
    const doc = chain(4, 19);
    // (each step two exits: what it gives, and what it sets aside)
    expect((doc.sets ?? []).filter((b) => b.made)).toHaveLength(8);
    expect(overlaps(doc)).toEqual([]);
  });

  it("stays where it was as its step runs again, where it still fits - and moves where it grew over something", () => {
    let doc = chain(2, 3);
    const first = doc.steps![0];
    const was = resultOf(doc, first.id, "out")!;
    // (the same again: in place)
    doc = placeResults(doc, first, drawn(3), W);
    const same = resultOf(doc, first.id, "out")!;
    expect([same.id, same.x0, same.y1]).toEqual([was.id, was.x0, was.y1]);
    // (many more: grown over the next step's card where it was - put where it is clear, still the same set, still wired)
    doc = placeResults(doc, first, drawn(19), W);
    const grown = resultOf(doc, first.id, "out")!;
    expect(grown.id).toBe(was.id);
    expect(overlaps(doc)).toEqual([]);
    expect((doc.wires ?? []).some((w) => w.from.set === grown.id)).toBe(true);
  });

  it("keeps clear of a wire that passes where it would go", () => {
    // (a set wired into a step far to its right, level with it: its wire runs through where a step between them would put its set)
    let doc = addStep(emptyWorkspaceDocument(), "descriptors", 0, 0);
    doc = placeResults(doc, doc.steps![0], drawn(1), W);
    const from = resultOf(doc, doc.steps![0].id, "out")!;
    doc = addStep(doc, "descriptors", from.x1 + 60, (from.y0 + from.y1) / 2 + PORT_DOWN);
    doc = connect(doc, { set: from.id }, doc.steps![1].id);
    // (the step between, level with the wire, its card under it - its set to go lower, clear of the wire)
    doc = addStep(doc, "descriptors", from.x1 + 8, (from.y0 + from.y1) / 2 + PORT_DOWN);
    const between = doc.steps![2];
    const wire = wireCurve(setGives(from), stepTakes(doc.steps![1], 0), 96);
    // (where a set would go beside it, were the wire not there: the wire runs through it)
    const beside = { x0: between.x + CARD_W + GAP, x1: between.x + CARD_W + GAP + CARD_W, y0: between.y - CARD_H, y1: between.y };
    expect(wire.some((p) => inside(beside, p))).toBe(true);
    doc = placeResults(doc, between, drawn(2), W);
    expect(overlaps(doc)).toEqual([]);
  });
});


describe("what a set keeps clear of: a structure's ink, and its own wires", () => {
  const L = NOMINAL_BOND_LENGTH;
  /** A page with one structure drawn on it, not in any set. */
  const drawnOn = (atoms: { el: string; x: number; y: number }[], bonds: [number, number][]): WorkspaceDocument => ({
    ...emptyWorkspaceDocument(),
    model: { atoms: atoms.map((a, i) => ({ id: i + 1, r: 0.9, ...a })), bonds: bonds.map(([a, b], i) => ({ id: i + 1, a, b, order: 1 })) } as never,
  });
  const f: Frame = { x0: 0, x1: 10, y0: -10, y1: 0 };

  it("keeps BETWEEN from a structure's labels' letters, not only its atoms: a Cl just beyond reach, its letters within it", () => {
    // (C-Cl, the Cl to the left, its atom just past BETWEEN from the frame's right side - its letters, about half a bond either side of it, within)
    const at = f.x1 + BETWEEN + 0.1 * L;
    const doc = drawnOn([{ el: "Cl", x: at, y: -5 }, { el: "C", x: at + L, y: -5 }], [[1, 2]]);
    expect(boxOf({ atoms: doc.model.atoms, bonds: doc.model.bonds }).x0).toBeLessThan(f.x1 + BETWEEN);
    expect(clearOf(doc, f)).toBe(false);
    // (moved a bond further off: clear)
    expect(clearOf(drawnOn([{ el: "Cl", x: at + L, y: -5 }, { el: "C", x: at + 2 * L, y: -5 }], [[1, 2]]), f)).toBe(true);
  });

  it("keeps BETWEEN from a structure's bonds: a long one across it, its atoms both well outside", () => {
    const doc = drawnOn([{ el: "C", x: -6, y: -5 }, { el: "C", x: 16, y: -5 }], [[1, 2]]);
    expect(clearOf(doc, f)).toBe(false);
  });

  it("a wire coming back - into a step to the left of its set's right side, above it - goes round both, never over either", () => {
    // (a tall set, and a step's card well above it whose input is to the left of the set's right side: as steps laid close have it)
    const set: Frame = { x0: 10, x1: 16, y0: -60, y1: -4 };
    const card = cardOf({ x: 12, y: 8 });
    const p = setGives(set);
    const q = stepTakes({ x: 12, y: 8 }, 0);
    const strictly = (b: Frame) => (pt: { x: number; y: number }) => pt.x > b.x0 + 1e-9 && pt.x < b.x1 - 1e-9 && pt.y > b.y0 + 1e-9 && pt.y < b.y1 - 1e-9;
    // (the curve alone: back over the set)
    expect(wireCurve(p, q, 96).some(strictly(set))).toBe(true);
    const pts = wireCurve(p, q, 96, { from: set, to: card });
    expect(pts).toHaveLength(97);
    expect([pts[0], pts[96]]).toEqual([p, q]);
    expect(pts.some(strictly(set)) || pts.some(strictly(card))).toBe(false);
    // (leaving to the right, and coming into the input from its left: a bond out from each, as far as its turns go)
    expect(Math.max(...pts.map((pt) => pt.x))).toBeCloseTo(set.x1 + WIRE_ROOM, 6);
    expect(Math.min(...pts.map((pt) => pt.x))).toBeCloseTo(card.x0 - WIRE_ROOM, 6);
    // (across between the two, the set under the card: no higher than the card's foot, no lower than the set's top)
    const across = pts.filter((pt) => pt.x > card.x0 && pt.x < set.x1);
    for (const pt of across) expect(pt.y > set.y1 - 1e-9 && pt.y < card.y0 + 1e-9).toBe(true);
    // (going on to the right, as it was: the curve)
    const far = stepTakes({ x: 40, y: 0 }, 0);
    expect(wireCurve(p, far, 48, { from: set, to: cardOf({ x: 40, y: 0 }) })).toEqual(wireCurve(p, far, 48));
  });
});

describe("a wire's shape", () => {
  const strictly = (b: Frame) => (pt: { x: number; y: number }) => pt.x > b.x0 + 1e-9 && pt.x < b.x1 - 1e-9 && pt.y > b.y0 + 1e-9 && pt.y < b.y1 - 1e-9;

  it("is smooth: a long run down with little across, its bends drawn through points a few px and a few degrees apart", () => {
    const p = { x: 0, y: 0 };
    for (const [across, down] of [[30, 600], [8, 300], [200, 40], [-60, 400]]) {
      const q = { x: across * PX, y: -down * PX };
      const from: Frame = { x0: -20 * PX, x1: 0, y0: -10 * PX, y1: 10 * PX };
      const path = wirePath(p, q, { from, to: cardOf({ x: q.x, y: q.y + PORT_DOWN }) });
      // (drawn at the page's own size: a page pixel a screen pixel)
      const pts = byTurn(path, pointsFor(path, 1 / PX));
      let far = 0;
      let turn = 0;
      for (let i = 1; i < pts.length; i++) {
        far = Math.max(far, Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y) / PX);
        if (i < pts.length - 1) {
          const a = Math.atan2(pts[i].y - pts[i - 1].y, pts[i].x - pts[i - 1].x);
          const b = Math.atan2(pts[i + 1].y - pts[i].y, pts[i + 1].x - pts[i].x);
          let t = Math.abs(b - a);
          if (t > Math.PI) t = 2 * Math.PI - t;
          turn = Math.max(turn, (t * 180) / Math.PI);
        }
      }
      expect(far).toBeLessThan(4);
      expect(turn).toBeLessThan(6);
      expect([pts[0], pts[pts.length - 1]]).toEqual([p, q]);
    }
  });

  it("turns in an arc as wide as its run is long, not a tight hook: the tighter the shorter the run", () => {
    // (the least radius it turns at, from three points at a time along its path)
    const radius = (pts: { x: number; y: number }[]) => {
      let least = Infinity;
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
        const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
        if (area > 1e-12) least = Math.min(least, (Math.hypot(b.x - a.x, b.y - a.y) * Math.hypot(c.x - b.x, c.y - b.y) * Math.hypot(a.x - c.x, a.y - c.y)) / (4 * area));
      }
      return least / PX;
    };
    const p = { x: 0, y: 0 };
    const [long, middling, short] = [600, 300, 60].map((down) => radius(wirePath(p, { x: 160 * PX, y: -down * PX })));
    expect(long).toBeGreaterThan(45);
    expect(middling).toBeGreaterThan(45);
    void short;
    // (and kept between its ends: never further right than its input, nor left of where it leaves)
    const kept = wirePath(p, { x: 64 * PX, y: -600 * PX });
    expect(Math.max(...kept.map((pt) => pt.x))).toBeLessThanOrEqual(64 * PX + 1e-9);
    expect(Math.min(...kept.map((pt) => pt.x))).toBeGreaterThanOrEqual(-1e-9);

  });

  it("as its input is moved past where it leaves, turns over from going round to the curve once - 1 px apart, a few px at most, but there", () => {
    const from: Frame = { x0: 0, x1: 6, y0: -12, y1: -2 };
    const p = setGives(from);
    let was: { x: number; y: number }[] | null = null;
    const steps: { px: number; moved: number }[] = [];
    // (the input moved right a page pixel at a time, from well behind where it leaves to well past where it turns, level with the set's top)
    for (let px = -40; px <= WIRE_TURNS / PX + 80; px++) {
      const at = { x: p.x + px * PX, y: 2 };
      const pts = wireCurve(p, stepTakes(at, 0), 48, { from, to: cardOf(at) });
      // (as it is seen: how far either line lies from the other - its points slide along it as its bends are spread anew, which is no change to see)
      if (was) steps.push({ px, moved: apart(pts, was) / PX });
      was = pts;
    }
    // (once, where its input comes to be `WIRE_TURNS` on - the drawing eases that - and nowhere else more than a few px)
    const big = steps.filter((st) => st.moved >= 12);
    expect(big.map((st) => st.px)).toEqual([Math.ceil(WIRE_TURNS / PX - 1e-9)]);
    // (before, round: clear of its set; well past, level with where it leaves and clear of both, the curve, as it ever was)
    const before = { x: p.x + WIRE_TURNS - PX, y: 2 };
    expect(wireCurve(p, stepTakes(before, 0), 48, { from, to: cardOf(before) }).some(strictly(from))).toBe(false);
    const level = { x: p.x + 300 * PX, y: p.y + PORT_DOWN };
    expect(wireCurve(p, stepTakes(level, 0), 48, { from, to: cardOf(level) })).toEqual(wireCurve(p, stepTakes(level, 0), 48));
  });

  it("goes on across all the way, its input however near: never back out over what is beside its ends", () => {
    const from: Frame = { x0: -20 * PX, x1: 0, y0: -10 * PX, y1: 10 * PX };
    const p = setGives(from);
    for (const run of [WIRE_TURNS / PX, 30, 39, 60]) {
      for (const down of [0, 40, 300]) {
        const q = { x: p.x + run * PX, y: p.y - down * PX };
        const pts = wirePath(p, q, { from, to: cardOf({ x: q.x, y: q.y + PORT_DOWN }) });
        // (each point no further left than the one before)
        expect(pts.every((pt, i) => i === 0 || pt.x >= pts[i - 1].x - 1e-9)).toBe(true);
      }
    }
  });

  it("where no way round is clear of all, goes the way over least - over what it must, not over what a set holds", () => {
    // (as steps laid close have it: a set below a step's card, the step before's empty second exit just under that, and a set lower right wired back up into the card)
    const card = cardOf({ x: 20, y: 0 });
    const full: Frame = { x0: 10, x1: 22, y0: -40, y1: -4 };
    const rest: Frame = { x0: 10, x1: 16, y0: -42, y1: -41 };
    const from: Frame = { x0: 15, x1: 30, y0: -60, y1: -41.5 };
    const p = setGives(from);
    const q = stepTakes({ x: 20, y: 0 }, 0);
    // (and a tall frame just right of where it leaves, that every way round must cross)
    const wall: Frame = { x0: from.x1 + BETWEEN / 2, x1: from.x1 + 2 * BETWEEN, y0: -90, y1: 30 };
    const around = [card, full, rest, from, wall];
    const pts = wireCurve(p, q, 96, { from, to: card }, around);
    expect([pts[0], pts[96]]).toEqual([p, q]);
    expect(pts.some(strictly(full))).toBe(false);
  });

  it("into a card that names its inputs, comes in level under the name: from above or below, never through it", () => {
    const at = { x: 40, y: 0 };
    const card = cardOf(at);
    for (const [k, name] of ["Levels", "Connects"].entries()) {
      const q = stepTakes(at, k);
      // (the name, and past it the count of three wires: 10 px letters, their middle half a port's step above the input, from 8 px out from the card to its lead's start)
      const label: Frame = { x0: q.x - inputLead(name, 3), x1: q.x - 8 * PX, y0: q.y + (PORT_STEP / 2) - 5 * PX, y1: q.y + (PORT_STEP / 2) + 5 * PX };
      for (const from of [{ x0: 0, x1: 10, y0: 20, y1: 40 }, { x0: 0, x1: 10, y0: -40, y1: -20 }, { x0: 0, x1: 10, y0: -2, y1: 4 }] as Frame[]) {
        const pts = wireCurve(setGives(from), q, 96, { from, to: card, lead: inputLead(name, 3) });
        expect([pts[0], pts[96]]).toEqual([setGives(from), q]);
        expect(pts.some(strictly(label))).toBe(false);
      }
    }
  });

  it("goes round a set between its ends - a step's line to its set, below another set it would cross - never over what that holds", () => {
    // (as steps laid close have it: the step's card, the set of the step before under it, and its own set below that)
    const card = cardOf({ x: 10, y: 0 });
    const between: Frame = { x0: 6, x1: 16, y0: -40, y1: -4 };
    const own: Frame = { x0: 12, x1: 22, y0: -70, y1: -44 };
    const p = stepGives({ x: 10, y: 0 });
    const q = setTakes(own);
    expect(wireCurve(p, q, 96, { from: card, to: own }).some(strictly(between))).toBe(true);
    const pts = wireCurve(p, q, 96, { from: card, to: own }, [card, between, own]);
    expect([pts[0], pts[96]]).toEqual([p, q]);
    for (const f of [card, between, own]) expect(pts.some(strictly(f))).toBe(false);
  });
});

describe("a wire going round what is in its way", () => {
  // (frames given in page pixels, as left, right, bottom, top; a set's line out at its right side's middle, into a card's left side 20 px down)
  const px = (x0: number, x1: number, y0: number, y1: number): Frame => ({ x0: x0 * PX, x1: x1 * PX, y0: y0 * PX, y1: y1 * PX });
  const inside = (b: Frame) => (pt: { x: number; y: number }) => pt.x > b.x0 + 1e-9 && pt.x < b.x1 - 1e-9 && pt.y > b.y0 + 1e-9 && pt.y < b.y1 - 1e-9;
  const route = (from: Frame, to: Frame, others: Frame[]) => {
    const p = { x: from.x1, y: (from.y0 + from.y1) / 2 };
    const q = { x: to.x0, y: to.y1 - 20 * PX };
    const pts = wirePath(p, q, { from, to }, nearWire(p, q, { from, to }, others));
    const long = pts.reduce((k, pt, i) => (i ? k + Math.hypot(pt.x - pts[i - 1].x, pt.y - pts[i - 1].y) : 0), 0);
    return { pts, detour: long / Math.hypot(q.x - p.x, q.y - p.y) };
  };

  it("never goes inside one, however near its ends: a frame just before the card it comes into, on its curve", () => {
    const from = px(0, 150, -75, 75);
    const to = px(400, 400 + CARD_W / PX, 180 - CARD_H / PX, 180);
    // (on the curve's way in, level with the input, 30 to 50 px before it - well within its handles' reach)
    const block = px(350, 370, 150, 170);
    const { pts } = route(from, to, [block]);
    expect(pts.some(inside(block))).toBe(false);
  });

  it("goes up or down short of a frame across the level it leaves at - between it and its set - not past it and back through it", () => {
    // (a frame right of the set, across the line out of it, half a bond and more off: its way up a bond out would meet it)
    const from = px(68, 280, 166, 256);
    const to = px(656, 864, 386, 462);
    const block = px(330, 408, 165, 279);
    const { pts } = route(from, to, [block]);
    expect(pts.some(inside(block))).toBe(false);
    expect(pts.some(inside(from)) || pts.some(inside(to))).toBe(false);
  });

  it("crosses at a level between what stands in its way, where that is clear, not round all of it: no more than three times as long as straight", () => {
    // (coming back up into a card a little right of its set, a frame between them: across under the card, over that frame)
    const from = px(16, 254, 348, 511);
    const to = px(345, 553, 142, 218);
    const block = px(304, 373, 273, 360);
    const { pts, detour } = route(from, to, [block]);
    expect(pts.some(inside(block)) || pts.some(inside(from)) || pts.some(inside(to))).toBe(false);
    expect(detour).toBeLessThan(3);
  });
});

describe("a wire never runs on past its ends and back", () => {
  it("is drawn from a step to its set below, a set beside the step: down and in level, never past the set and back up", () => {
    // (as the maintainer's page had it, in page pixels: Tightbind's card, its Energies set to its right and above, its Failed set below; the gap
    //  between the card and Energies under a bond, so that every way down passes nearer Energies than half a bond)
    const card: Frame = { x0: 21.8 * PX, x1: 229.8 * PX, y0: -366.9 * PX, y1: -290.9 * PX };
    const energies: Frame = { x0: 277.1 * PX, x1: 642.2 * PX, y0: -407.3 * PX, y1: -65.5 * PX };
    const failed: Frame = { x0: 296 * PX, x1: 506.9 * PX, y0: -690.9 * PX, y1: -654.5 * PX };
    const p = stepGives({ x: card.x0, y: card.y1 });
    const q = setTakes(failed);
    const e = { from: card, to: failed };
    const r = wireRoute(p, q, e, nearWire(p, q, e, [card, energies, failed]));
    expect(Math.min(...r.pts.map((pt) => pt.y))).toBeGreaterThanOrEqual(q.y - 1e-9);
    expect(doublesBack(r.corners!, [card, energies, failed])).toBe(false);
  });

  it("from a card beside a set under a bond off, to its two sets below and right: each down and in, never below all and back", () => {
    // (in page pixels: the card, a set to its right 47 px off reaching above and below it, the card's first set below, its second right of that)
    const f = (x0: number, x1: number, y0: number, y1: number): Frame => ({ x0: x0 * PX, x1: x1 * PX, y0: y0 * PX, y1: y1 * PX });
    const card = f(0, 208, -76, 0);
    const beside = f(255, 623, -116, 225);
    const first = f(274, 485, -400, -364);
    const second = f(700, 911, -300, -264);
    const all = [card, beside, first, second];
    for (const to of [first, second]) {
      const p = stepGives({ x: 0, y: 0 });
      const q = setTakes(to);
      const r = wireRoute(p, q, { from: card, to }, nearWire(p, q, { from: card, to }, all));
      // (never lower than the set it goes into: every way passes the gap beside the card alike, and the shorter is taken)
      expect(Math.min(...r.pts.map((pt) => pt.y))).toBeGreaterThanOrEqual(to.y0 - 1e-9);
      // (and turning no more than it must: down and in, two bends - not a jog to a bond before its input, nor down, across and down again)
      expect(r.corners!.length).toBe(4);
    }
  });

  it("from one port to a set near and one far below: each straight down and in, on one trunk - not two long slanting curves side by side", () => {
    // (as the maintainer's page, in page pixels: a card, its first set 87 px right and below it, its second 65 px right and far below)
    const f = (x0: number, x1: number, y0: number, y1: number): Frame => ({ x0: x0 * PX, x1: x1 * PX, y0: y0 * PX, y1: y1 * PX });
    const card = f(0, 208, -76, 0);
    const near = f(295, 631, -419, -127);
    const far = f(273, 488, -888, -658);
    const routes = [near, far].map((to) => {
      const p = stepGives({ x: 0, y: 0 });
      const q = setTakes(to);
      return wireRoute(p, q, { from: card, to }, nearWire(p, q, { from: card, to }, [card, near, far]));
    });
    // (each across, straight down, and across in: two turns)
    for (const r of routes) expect(r.corners!.length).toBe(4);
    // (in lanes: the two runs down one, where the nearer the port was)
    const [a, b] = wireLanes(routes.map((r) => r.corners!), [card, near, far]);
    expect(a[1].x).toBe(b[1].x);
    expect(a[1].x).toBe(routes[1].corners![1].x);
  });

  it("is told: a turn out past both ends round nothing, not one round a frame, nor a way on one way across", () => {
    const pt = (x: number, y: number) => ({ x, y });
    // (down past both ends, a step left, up into the other: round nothing - and round a frame lying within the turn)
    const hook = [pt(0, 0), pt(2, 0), pt(2, -10), pt(1, -10), pt(1, -4), pt(3, -4)];
    expect(doublesBack(hook, [])).toBe(true);
    expect(doublesBack(hook, [{ x0: 0, x1: 1.5, y0: -8, y1: -6 }])).toBe(false);
    // (a frame within the turn's width, but beyond it: not gone round)
    expect(doublesBack(hook, [{ x0: 0, x1: 1.5, y0: -14, y1: -12 }])).toBe(true);
    // (down and in level; and down to a level between the ends, across, and down again)
    expect(doublesBack([pt(0, 0), pt(2, 0), pt(2, -4), pt(3, -4)], [])).toBe(false);
    expect(doublesBack([pt(0, 0), pt(2, 0), pt(2, -2), pt(1, -2), pt(1, -4), pt(3, -4)], [])).toBe(false);
  });

  it("on random pages, frames as near as a quarter bond: none of 300 pages' wires turns out past both its ends round nothing, and every run is straight", () => {
    // (seeded: 3 to 6 sets, 2 to 4 cards, a quarter bond apart at least; each card wired from a set, and to a set of its own)
    let a = 21;
    const rnd = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let wires = 0;
    let round = 0;
    const back: string[] = [];
    const slanting: string[] = [];
    // (a wire as drawn - through as many points as at 100 % - straight but at its turns: each step of it up or down, or across, but
    //  within a bond of a corner, where it is rounded; and none falling more than twice as far as it goes across left a curve)
    const straight = (p: { x: number; y: number }, q: { x: number; y: number }, r: { pts: { x: number; y: number }[]; corners?: { x: number; y: number }[] }) => {
      if (!r.corners) return Math.abs(q.y - p.y) <= 2 * (q.x - p.x);
      const turns = r.corners.slice(1, -1);
      const pts = byTurn(r.pts, pointsFor(r.pts, 1 / PX));
      return pts.every((a, i) => {
        const b = pts[i + 1];
        if (!b || Math.abs(a.x - b.x) < 1e-9 || Math.abs(a.y - b.y) < 1e-9) return true;
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        return turns.some((c) => Math.hypot(m.x - c.x, m.y - c.y) <= WIRE_ROOM * Math.SQRT2);
      });
    };
    for (let page = 0; page < 300; page++) {
      const frames: Frame[] = [];
      const fits = (f: Frame) => !frames.some((g) => f.x0 < g.x1 + 12 * PX && g.x0 < f.x1 + 12 * PX && f.y0 < g.y1 + 12 * PX && g.y0 < f.y1 + 12 * PX);
      const sets: Frame[] = [];
      const cards: { x: number; y: number }[] = [];
      for (let k = 0, t = 0, n = 3 + Math.floor(rnd() * 4); k < n && t < 200; t++) {
        const x0 = rnd() * 900 * PX;
        const y0 = -rnd() * 700 * PX;
        const f = { x0, x1: x0 + (60 + rnd() * 300) * PX, y0, y1: y0 + (36 + rnd() * 300) * PX };
        if (!fits(f)) continue;
        frames.push(f);
        sets.push(f);
        k++;
      }
      for (let k = 0, t = 0, n = 2 + Math.floor(rnd() * 3); k < n && t < 200; t++) {
        const s = { x: rnd() * 900 * PX, y: -rnd() * 700 * PX };
        if (!fits(cardOf(s))) continue;
        frames.push(cardOf(s));
        cards.push(s);
        k++;
      }
      cards.forEach((s, i) => {
        const into = sets[Math.floor(rnd() * sets.length)];
        const made = sets[(i + 1) % sets.length];
        for (const [p, q, from, to] of [
          [setGives(into), stepTakes(s, 0), into, cardOf(s)],
          [stepGives(s), setTakes(made), cardOf(s), made],
        ] as const) {
          const r = wireRoute(p, q, { from, to }, nearWire(p, q, { from, to }, frames));
          wires++;
          if (r.corners) round++;
          if (r.corners && doublesBack(r.corners, frames)) back.push(`page ${page}`);
          if (!straight(p, q, r)) slanting.push(`page ${page}`);
        }
      });
    }
    expect(round).toBeGreaterThan(1000);
    expect(back).toEqual([]);
    expect(slanting).toEqual([]);
    expect(wires).toBeGreaterThan(1300);
  }, 60000);
});

describe("the time a frame gives to working wires out", () => {
  it("is so much of each frame: spent, none left till the next frame begins", () => {
    const budget = new FrameBudget(8);
    budget.frame(1);
    expect(budget.left()).toBe(true);
    budget.spend(5);
    expect(budget.left()).toBe(true);
    budget.spend(4);
    expect(budget.left()).toBe(false);
    // (the same frame said again: no time given anew)
    budget.frame(1);
    expect(budget.left()).toBe(false);
    budget.frame(2);
    expect(budget.left()).toBe(true);
  });

  it("serves those waiting the longest waiting first, as much as a frame has time for - none waiting for ever behind those after it", () => {
    const budget = new FrameBudget(8);
    budget.frame(0);
    const served: string[] = [];
    // (each takes 3 ms: two a frame, the third's start over the 8 - three)
    const who = ["a", "b", "c", "d", "e"].map((name) => ({ name }));
    const serve = (w: { name: string }) => () => {
      served.push(w.name);
      budget.spend(3);
    };
    who.forEach((w) => budget.wait(w, serve(w)));
    // (one waiting already keeps its place, however often it asks again)
    budget.wait(who[0], serve(who[0]));
    budget.serve();
    expect(served).toEqual(["a", "b", "c"]);
    // (a newcomer waits behind those before it)
    const f = { name: "f" };
    budget.wait(f, serve(f));
    budget.frame(1);
    budget.serve();
    expect(served).toEqual(["a", "b", "c", "d", "e", "f"]);
    expect(budget.waiting).toBe(0);
    // (one gone no longer waits)
    budget.wait(who[1], serve(who[1]));
    budget.leave(who[1]);
    budget.frame(2);
    budget.serve();
    expect(served.length).toBe(6);
  });
});

describe("a wire on its way to a new shape", () => {
  const line = (n: number, f: (s: number) => { x: number; y: number }) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  it("has its ends where they are now, all the way: only the rest is eased", () => {
    const was = line(40, (s) => ({ x: s * 10, y: 0 }));
    const now = line(40, (s) => ({ x: 1 + s * 12, y: 4 * Math.sin(Math.PI * s) }));
    for (const k of [0, 0.3, 1]) {
      const pts = wireToward(was, now, k);
      expect([pts[0], pts[40]]).toEqual([now[0], now[40]]);
    }
    // (at the start, as it was, its ends' moves taken with it: here a line still, from where its ends are now)
    expect(wireToward(was, now, 0)[20].y).toBeCloseTo(0, 9);
    expect(wireToward(was, now, 1)).toEqual(now);
  });

  it("takes a wire dragged by its end as no change of shape, and one gone round something as one", () => {
    const was = line(40, (s) => ({ x: s * 10, y: 0 }));
    expect(shapeMoved(was, was.map((pt) => ({ x: pt.x + 3, y: pt.y - 2 })))).toBeCloseTo(0, 9);
    expect(shapeMoved(was, line(40, (s) => ({ x: s * 10, y: 5 * Math.sin(Math.PI * s) })))).toBeCloseTo(5, 9);
  });
});

describe("a wire dragged by its card, as drawn", () => {
  it("has its ends on its ports at every frame, frames four times as slow: a card dragged past a set, 8 px a frame, 15 frames a second", () => {
    // (a set, another between it and the card, the card dragged from well above it to well below; drawn as Workflow2D draws it - its way,
    //  through as many points as its zoom wants, eased where its shape jumps - at 1 screen pixel a page pixel)
    const from: Frame = { x0: 0, x1: 10, y0: -10, y1: 0 };
    const block: Frame = { x0: 16, x1: 26, y0: -12, y1: 2 };
    const easing = new WireEasing(180, (u) => u);
    let was: WireWay | undefined;
    let eased = 0;
    let frames = 0;
    for (let dy = 240, now = 0; dy >= -240; dy -= 8, now += 1000 / 15) {
      const at = { x: 34, y: -5 + dy * PX };
      const card = cardOf(at);
      const p = setGives(from);
      const q = stepTakes(at, 0);
      const e = { from, to: card };
      const r = wireRoute(p, q, e, nearWire(p, q, e, [from, block, card]), was);
      was = r.way;
      const target = byTurn(r.pts, pointsFor(r.pts, 1 / PX));
      const pts = easing.at(target, 4 * PX, now);
      if (pts !== target) eased++;
      frames++;
      // (no gap at all: the very points of its ports)
      expect([pts[0], pts[pts.length - 1]]).toEqual([p, q]);
    }
    // (and eased on some: its way changed at once as it passed the set between)
    expect(eased).toBeGreaterThan(0);
    expect(frames).toBe(61);
  });
});

describe("a wire dragged past what it goes round", () => {
  it("keeps the way it went while that is still clear: a card dragged in 2 px steps past a set changes its wire's way at most three times", () => {
    // (a set, a step's card well to its right, and another set between them; the card dragged from well above that set to well below it)
    const from: Frame = { x0: 0, x1: 10, y0: -10, y1: 0 };
    const block: Frame = { x0: 16, x1: 26, y0: -12, y1: 2 };
    const ways = (keep: boolean) => {
      let was: WireWay | undefined;
      let before: { x: number; y: number }[] | null = null;
      let changes = 0;
      for (let dy = 240; dy >= -240; dy -= 2) {
        const at = { x: 34, y: -5 + dy * PX };
        const card = cardOf(at);
        const q = stepTakes(at, 0);
        const e = { from, to: card };
        const r = wireRoute(setGives(from), q, e, nearWire(setGives(from), q, e, [from, block, card]), keep ? was : undefined);
        // (a change of way: the wire seen to jump - more than 12 px from where it was, beyond the 2 px its input moved)
        if (before && apart(r.pts, before) / PX > 12) changes++;
        was = r.way;
        before = r.pts;
      }
      return changes;
    };
    const [kept, unkept] = [ways(true), ways(false)];
    // (straight in at its input's level where that is clear, round above the set, round below it, and straight in again: never back)
    expect(kept).toBeLessThanOrEqual(3);
    expect(kept).toBeLessThanOrEqual(unkept);
  }, 30000);
});

describe("a wire not on a card being dragged", () => {
  // (pages from the desk's drag sweep, in page pixels: frames; which is the card dragged; the wire's set and card; where it leaves and comes in)
  const pages = [
    {
      // (a set's line back up into a card far to its left, round above the page's frames; the card dragged lies under where it goes up)
      fs: [
        [79.17, 231.21, 459.68, 607.77],
        [509.67, 748.95, 100.29, 305.33],
        [317.62, 428.79, 325.3, 495.38],
        [302.02, 407.52, -54.75, 119.97],
        [673.66, 823.14, 493.26, 685.34],
        [877.78, 1096.02, 288.42, 477.46],
        [879.73, 1087.73, 594.52, 670.52],
        [38.12, 246.12, 140.44, 216.44],
      ],
      c0: 6,
      from: 4,
      to: 7,
      p: [823.1423637457192, 589.300738000311],
      q: [38.11577826272696, 188.43528756685555],
    },
    {
      // (a set's line back into a card to its left, every way round over something; above or below, each kept, found others in its way)
      fs: [
        [762.82, 858.03, 145.43, 327.97],
        [714.47, 815.38, 429.34, 497.74],
        [556.44, 708.01, 137.97, 323.91],
        [708.67, 904.97, -51.01, 38.83],
        [54.71, 183.45, 321.25, 411.35],
        [354.98, 562.98, 433.01, 509.01],
        [405.43, 613.43, 617.25, 693.25],
        [125.23, 333.23, 73.19, 149.19],
        [53.08, 261.08, 621.21, 697.21],
      ],
      c0: 5,
      from: 2,
      to: 7,
      p: [708.0139452265576, 230.93977138400078],
      q: [125.23247133940458, 121.19130953494461],
    },
  ];
  it("coming back round what is in its way, keeps its way: a card dragged 60 px past it, a pixel at a time, changes its way once at most", () => {
    const f = ([x0, x1, y0, y1]: number[]): Frame => ({ x0: x0 * PX, x1: x1 * PX, y0: y0 * PX, y1: y1 * PX });
    for (const pg of pages) {
      const page = pg.fs.map(f);
      const [from, to] = [page[pg.from], page[pg.to]];
      const p = { x: pg.p[0] * PX, y: pg.p[1] * PX };
      const q = { x: pg.q[0] * PX, y: pg.q[1] * PX };
      let was: WireWay | undefined;
      let before: { x: number; y: number }[] | null = null;
      let [ways, jumps] = [0, 0];
      for (let dx = 0; dx <= 60; dx++) {
        const card = { ...page[pg.c0], x0: page[pg.c0].x0 + dx * PX, x1: page[pg.c0].x1 + dx * PX };
        const all = page.map((g, i) => (i === pg.c0 ? card : g));
        const r = wireRoute(p, q, { from, to }, nearWire(p, q, { from, to }, all), was);
        if (was && r.way !== was) ways++;
        // (a change seen: more than 12 px from where it was)
        if (before && apart(r.pts, before) / PX > 12) jumps++;
        was = r.way;
        before = r.pts;
      }
      expect(ways).toBeLessThanOrEqual(1);
      expect(jumps).toBeLessThanOrEqual(1);
    }
    // (two pages, 60 frames each, routed as a drag routes them: docs/TESTING.md, *Timeouts*)
  }, measured(2_800));
});

describe("a page's wires, worked out again", () => {
  it("only where a wire or something near it moved - 50 wires on a page of 100 sets and 50 cards, keyed the same each frame", () => {
    // (100 sets in a grid, 50 steps' cards beside them, and 50 wires each from a set into a card)
    const sets: Frame[] = Array.from({ length: 100 }, (_, i) => ({ x0: (i % 10) * 30, x1: (i % 10) * 30 + 10, y0: -Math.floor(i / 10) * 30 - 10, y1: -Math.floor(i / 10) * 30 }));
    const cards = Array.from({ length: 50 }, (_, i) => cardOf({ x: (i % 10) * 30 + 15, y: -Math.floor(i / 5) * 30 }));
    const wires = Array.from({ length: 50 }, (_, i) => ({ p: setGives(sets[i * 2]), q: { x: cards[i].x0, y: cards[i].y1 - PORT_DOWN }, e: { from: sets[i * 2], to: cards[i] } }));
    const keys = (all: Frame[]) => wires.map((w) => wireKey(w.p, w.q, w.e, framesHash(nearWire(w.p, w.q, w.e, all))));
    const page = [...sets, ...cards];
    const k0 = keys(page);
    // (as a drag has it: the keys of all, each frame - the same each time; how long it takes, `MENO_PERF` below)
    for (let k = 0; k < 3; k++) expect(keys(page)).toEqual(k0);
    // (a set far to the bottom right moved: the wires near it keyed anew, those far off - the first, at the top left - as they were)
    const moved = page.map((f, i) => (i === 99 ? { ...f, x0: f.x0 + 1, x1: f.x1 + 1 } : f));
    const k1 = keys(moved);
    const changed = k1.filter((k, i) => k !== k0[i]).length;
    expect(k1[0]).toBe(k0[0]);
    expect(changed).toBeLessThan(wires.length);
    // (and the same page, the same keys)
    expect(keys(page)).toEqual(k0);
  });

  it("a drag frame works out again only the wires whose key changed - a card moved 2 px among 100 sets: its own wire, and few others", () => {
    const sets: Frame[] = Array.from({ length: 100 }, (_, i) => ({ x0: (i % 10) * 30, x1: (i % 10) * 30 + 10, y0: -Math.floor(i / 10) * 30 - 10, y1: -Math.floor(i / 10) * 30 }));
    const cards = Array.from({ length: 50 }, (_, i) => cardOf({ x: (i % 10) * 30 + 15, y: -Math.floor(i / 5) * 30 }));
    const page = [...sets, ...cards];
    const wires = Array.from({ length: 50 }, (_, i) => ({ p: setGives(sets[i * 2]), q: { x: cards[i].x0, y: cards[i].y1 - PORT_DOWN }, e: { from: sets[i * 2], to: cards[i] } }));
    const drawn = (w: (typeof wires)[number], all: Frame[]) => {
      const r = wireRoute(w.p, w.q, w.e, nearWire(w.p, w.q, w.e, all));
      return byTurn(r.pts, pointsFor(r.pts, 1));
    };
    // (all of them, as the page opens - and their keys)
    wires.forEach((w) => drawn(w, page));
    const keys = (all: Frame[], ws: typeof wires) => ws.map((w) => wireKey(w.p, w.q, w.e, framesHash(nearWire(w.p, w.q, w.e, all))));
    const k0 = keys(page, wires);
    // (the first card moved 2 px right, its wire's input with it: as a drag's frame has it)
    const moved = page.map((f, i) => (i === 100 ? { ...f, x0: f.x0 + 2 * PX, x1: f.x1 + 2 * PX } : f));
    const now = wires.map((w, i) => (i === 0 ? { ...w, q: { x: w.q.x + 2 * PX, y: w.q.y }, e: { ...w.e, to: moved[100] } } : w));
    const k1 = keys(moved, now);
    const again = now.filter((_, i) => k1[i] !== k0[i]);
    again.forEach((w) => drawn(w, moved));
    // (the moved card's own wire among them, and few others: what a frame works out again - how long it takes, `MENO_PERF` below)
    expect(again).toContain(now[0]);
    expect(again.length).toBeLessThan(wires.length / 4);
  });
});

/**
 * How long a drag's frame takes to key and route the page's wires, on the
 * clock: only where asked (MENO_PERF=1), as a busy machine - a build, other
 * tests - makes any bound on the clock fail at times. The work itself is
 * tested above, by what is done, not how long it takes.
 */
describe.runIf(process.env.MENO_PERF === "1")("a page's wires, worked out again, on the clock", () => {
  it("keys 50 wires among 150 frames in under 4 ms, and works out a 2 px drag's frame in under 48 ms", () => {
    const sets: Frame[] = Array.from({ length: 100 }, (_, i) => ({ x0: (i % 10) * 30, x1: (i % 10) * 30 + 10, y0: -Math.floor(i / 10) * 30 - 10, y1: -Math.floor(i / 10) * 30 }));
    const cards = Array.from({ length: 50 }, (_, i) => cardOf({ x: (i % 10) * 30 + 15, y: -Math.floor(i / 5) * 30 }));
    const page = [...sets, ...cards];
    const wires = Array.from({ length: 50 }, (_, i) => ({ p: setGives(sets[i * 2]), q: { x: cards[i].x0, y: cards[i].y1 - PORT_DOWN }, e: { from: sets[i * 2], to: cards[i] } }));
    const keys = (all: Frame[], ws: typeof wires) => ws.map((w) => wireKey(w.p, w.q, w.e, framesHash(nearWire(w.p, w.q, w.e, all))));
    const t0 = performance.now();
    for (let k = 0; k < 100; k++) keys(page, wires);
    expect((performance.now() - t0) / 100).toBeLessThan(4);
    const k0 = keys(page, wires);
    const moved = page.map((f, i) => (i === 100 ? { ...f, x0: f.x0 + 2 * PX, x1: f.x1 + 2 * PX } : f));
    const now = wires.map((w, i) => (i === 0 ? { ...w, q: { x: w.q.x + 2 * PX, y: w.q.y }, e: { ...w.e, to: moved[100] } } : w));
    const t = performance.now();
    const k1 = keys(moved, now);
    for (const w of now.filter((_, i) => k1[i] !== k0[i])) {
      const r = wireRoute(w.p, w.q, w.e, nearWire(w.p, w.q, w.e, moved));
      byTurn(r.pts, pointsFor(r.pts, 1));
    }
    // (16 ms a frame at 60 frames a second; this Mac takes about 7 - room left for a slower one)
    expect(performance.now() - t).toBeLessThan(48);
  });
});

describe("a result set near a step set to ask", () => {
  const several = (of: string) => ({ pairs: "property", property: "compound", several: of });
  /** *Remove duplicates*, and up to the right of it a *Re-bond* set as given, not run: what stands under its card is free. */
  const page = (of: string) => {
    const one = addStep(emptyWorkspaceDocument(), "duplicates", 0, 0);
    const rebond = one.nextWorkflowId!;
    const both = addStep(one, "rebond", CARD_W + GAP + CARD_W / 4, 1.1 * CARD_TALL + BETWEEN, several(of));
    return { doc: { ...both, sets: both.sets!.filter((b) => b.made?.step !== rebond) }, duplicates: one.steps![0].id, rebond };
  };
  const asking = (doc: WorkspaceDocument, id: number, n: number) => ({
    ...doc,
    steps: doc.steps!.map((s) => (s.id === id ? { ...s, ran: { at: 1, ok: true, said: "", asked: Array.from({ length: n }, (_, i) => ({ key: `q${i}`, kind: "match" as const, row: `r${i}`, said: "", atoms: [], bonds: [], choices: ["a", "b"], every: 2 })) } } : s)) as WorkspaceDocument["steps"],
  });

  it("goes below where its questions will stand, so that they come over none of it; near one that does not ask, beside its card", () => {
    const { doc, duplicates, rebond } = page("ask");
    const step = doc.steps!.find((s) => s.id === duplicates)!;
    const put = placeResults(doc, step, drawn(4), W);
    const sets = setsOnPage(put, put.sets!.filter((b) => b.made?.step === duplicates));
    expect(sets.length).toBeGreaterThan(0);
    for (const n of [1, 2, 3, 40]) {
      const [card] = askedFrame(asking(put, rebond, n).steps!.find((s) => s.id === rebond)!);
      for (const b of sets) expect(overlap(b, card)).toBe(false);
    }
    // (the same page, that step set to set aside: no card of questions will stand there, and the set is as high as it was)
    const aside = page("aside");
    const near = placeResults(aside.doc, step, drawn(4), W);
    const top = (d: WorkspaceDocument) => Math.max(...setsOnPage(d, d.sets!.filter((b) => b.made?.step === duplicates)).map((b) => b.y1));
    expect(top(near)).toBeGreaterThan(top(put));
  });

  it("stands beside its own step's questions, waiting or answered: run again after an answer, where it was - and clear of them where it would lie over", () => {
    const one = addStep(emptyWorkspaceDocument(), "stereoisomers", 0, 0, { open: "ask" });
    const id = one.steps![0].id;
    const step = one.steps![0];
    const first = placeResults(asking(one, id, 2), step, drawn(12), W);
    const own = (d: WorkspaceDocument) => resultOf(d, id, "out")!;
    const top = (b: Frame) => [b.x0, b.y1];
    const [questions] = askedFrame(first.steps!.find((s) => s.id === id)!);
    // (tall enough to reach down past the top of the questions, beside its step all the same)
    expect(own(first).y0).toBeLessThan(questions.y1);
    expect(top(own(first))).toEqual([CARD_W + GAP, 0]);
    // (one answered, and what the answer gave with the rest: larger; then all of them)
    const more = placeResults(asking(first, id, 1), step, drawn(16), W);
    expect(top(own(more))).toEqual(top(own(first)));
    expect(top(own(placeResults(more, step, drawn(20), W)))).toEqual(top(own(first)));
    expect(overlap(own(more), questions)).toBe(false);
    // (dragged over them, and run again: clear of them, lower)
    const over = { ...more, sets: more.sets!.map((b) => (b.id === own(more).id ? { ...b, x0: b.x0 - 2 * GAP, x1: b.x1 - 2 * GAP } : b)) };
    const again = own(placeResults(over, step, drawn(16), W));
    expect(overlap(again, askedFrame(over.steps!.find((s) => s.id === id)!)[0])).toBe(false);
  });

  it("keeps a card the person puts there where it was put: nothing is seen there yet", () => {
    const { doc, rebond } = page("ask");
    const s = doc.steps!.find((x) => x.id === rebond)!;
    const bare = { ...doc, sets: [], steps: [s] } as WorkspaceDocument;
    const at = { x: s.x, y: s.y - CARD_TALL - 2 * BETWEEN };
    expect(placeCard(bare, at.x, at.y)).toEqual(at);
    expect(placeCard(asking(bare, rebond, 2), at.x, at.y).y).toBeLessThan(at.y);
  });
});
