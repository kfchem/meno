import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { OrbitalForm } from "../../../../lib/chem/orbitals";
import { orbitalsOf } from "../../../../lib/chem/relation";
import { ACS_1996, layoutOptionsFor } from "../../../../lib/chem/style";
import { FREE_MS } from "../constants";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { orbitalShapes } from "../utils/orbitals";
import { orbitalDrag, type InHand } from "./orbitalDrag";

// An orbital on the page dragged, by a lobe or by its handle (docs/EDITOR-2D.md, *Orbital lobes*): carried over the page, caught by
// an atom or a bond near it and free elsewhere; one that points its own way on an atom turned about it, till it is pulled off; turned
// and sized by its handle. On the screen a bond is 100 px long, and the page's y is up.

const L = NOMINAL_BOND_LENGTH;
const PX = 100 / L;
const OPTS = layoutOptionsFor(ACS_1996, L);
const was = (globalThis as { window?: unknown }).window;
type Key = { shiftKey?: boolean; altKey?: boolean; metaKey?: boolean };
/** The key that holds the guides off, on every machine. */
const OFF = { altKey: true, metaKey: true };
const NO_KEYS = { shiftKey: false, altKey: false, metaKey: false, ctrlKey: false };
let w: EventTarget;

beforeEach(() => {
  vi.useFakeTimers();
  w = new EventTarget();
  (globalThis as { window?: unknown }).window = w;
});
afterEach(() => {
  vi.useRealTimers();
  (globalThis as { window?: unknown }).window = was;
});

const event = (type: string, more: Record<string, unknown> = {}) => Object.assign(new Event(type, { cancelable: true }), NO_KEYS, more) as unknown as PointerEvent;

/** A page with ethene on it, its bond level, its first carbon at the page's middle. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtomBonded(a, L, 0);
  const bond = st().model.bonds[0].id;
  st().setBondOrder(bond, 2);
  const of = (id: number) => orbitalsOf(st().relations).find((r) => r.id === id)!;
  /** The orbital `id` pressed at `x`, `y` (px) - its handle, where none are given - and dragged from there. */
  const pressed = (id: number, x?: number, y?: number) => {
    // (carbons, which have no label to begin past)
    const { atoms, bonds } = st().model;
    const d = orbitalShapes(st().relations, atoms, bonds, { texts: [] }, OPTS, OPTS.fontPx, L).find((o) => o.orbital.id === id)!;
    const from = x == null ? d.lobes[0].tip : { x: x / PX, y: y! / PX };
    const told: { over: boolean; hand: InHand }[] = [];
    const undo = doc.history().undoDepth;
    const first = orbitalDrag(store, (cx, cy) => ({ x: cx / PX, y: -cy / PX }), d, from, x == null, (hand, over) => told.push({ hand, over }));
    let moved = false;
    const to = (px: number, py: number, keys: Key = {}) => {
      const e = event("pointermove", { clientX: px, clientY: -py, ...keys });
      if (moved) w.dispatchEvent(e);
      else first(e);
      moved = true;
      return of(id);
    };
    return {
      tip: { x: d.lobes[0].tip.x * PX, y: d.lobes[0].tip.y * PX },
      told,
      to,
      up: () => void w.dispatchEvent(event("pointerup")),
      key: (type: string, key: string, keys: Key = {}) => w.dispatchEvent(event(type, { key, ...keys })),
      steps: () => doc.history().undoDepth - undo,
    };
  };
  const on = (form: OrbitalForm, more: { way?: number; size?: number; swapped?: boolean } = {}, atom = a) => st().putOrbital(form, { on: form === "sigma" || form === "pi" ? { bond } : { atom }, ...more })!;
  const free = (form: OrbitalForm, x: number, y: number, more: { way?: number; size?: number } = {}) => st().putOrbital(form, { at: { x: x / PX, y: y / PX }, ...more })!;
  return { doc, st, a, b, bond, of, pressed, on, free };
}
const px = (p: { x: number; y: number } | undefined) => p && [Math.round(p.x * PX * 100) / 100, Math.round(p.y * PX * 100) / 100];

describe("an orbital free on the page, dragged by a lobe", () => {
  it("goes where the pointer does, held where it was pressed, its way and its size its own; all of it one step", () => {
    const p = page();
    const id = p.free("sp3", 37, 400, { way: 45, size: 1.3 });
    const d = p.pressed(id, 50, 410);
    d.to(300, 603);
    expect(px(p.of(id).at)).toEqual([287, 593]);
    d.to(531, 747);
    expect(px(p.of(id).at)).toEqual([518, 737]);
    expect([p.of(id).ends, p.of(id).shape!.way, p.of(id).shape!.size]).toEqual([[], 45, 1.3]);
    d.up();
    d.to(0, 0);
    expect(px(p.of(id).at)).toEqual([518, 737]);
    expect(d.steps()).toBe(1);
    p.doc.undo();
    expect(px(p.of(id).at)).toEqual([37, 400]);
  });

  it.each(["s", "p", "sp", "sp2", "sp3"] as const)("%s catches on an atom its middle comes near, laid as one put there is, and is free again past it, as it lay before", (form) => {
    const p = page();
    const id = p.free(form, 37, 400, form === "s" ? {} : { way: 37 });
    const d = p.pressed(id, 37, 420);
    d.to(-20, 40);
    const caught = p.of(id);
    expect([caught.ends, caught.at]).toEqual([[{ atom: p.a }], undefined]);
    const put = page();
    expect(caught.shape).toEqual(put.of(put.on(form)).shape);
    d.to(-120, 220);
    expect([p.of(id).ends, px(p.of(id).at)]).toEqual([[], [-120, 200]]);
    if (form !== "s") expect(p.of(id).shape!.way).toBe(37);
    d.up();
    expect([p.of(id).ends, px(p.of(id).at), d.steps()]).toEqual([[], [-120, 200], 1]);
  });

  it.each(["sigma", "pi"] as const)("%s catches on a bond its middle comes near, and lies along it", (form) => {
    const p = page();
    const id = p.free(form, 37, 400, { way: 37 });
    const d = p.pressed(id, 37, 400);
    d.to(70, 25);
    expect([p.of(id).ends, p.of(id).at]).toEqual([[{ bond: p.bond }], undefined]);
    d.to(70, 90);
    expect([p.of(id).ends, px(p.of(id).at), p.of(id).shape!.way]).toEqual([[], [70, 90], 37]);
  });

  it("with the key that holds the guides off held, catches on nothing - from the moment it is pressed or let go, the pointer still", () => {
    const p = page();
    const id = p.free("p", 37, 400);
    const d = p.pressed(id, 37, 400);
    expect(px(d.to(5, 10, OFF).at)).toEqual([5, 10]);
    d.key("keyup", "Alt");
    expect(p.of(id).ends).toEqual([{ atom: p.a }]);
    d.key("keydown", "Alt", OFF);
    expect(p.of(id).ends).toEqual([]);
    d.up();
  });

  it("lines up with what is near, as a thing placed on the page does, and with Shift keeps to one axis", () => {
    const p = page();
    const beside = p.free("p", 400, 400);
    const id = p.free("p", 700, 500);
    const d = p.pressed(id, 700, 500);
    d.to(700, 402);
    expect(px(p.of(id).at)![1]).toBeCloseTo(400, 1);
    expect(p.st().guides).not.toBeNull();
    d.to(640, 470, { shiftKey: true });
    expect(px(p.of(id).at)![1]).toBeCloseTo(500, 6);
    d.up();
    expect(p.st().guides).toBeNull();
    expect(px(p.of(beside).at)).toEqual([400, 400]);
  });

  it("let go of by Escape is back where it was, no step made", () => {
    const p = page();
    const id = p.free("p", 300, 300);
    const d = p.pressed(id, 300, 300);
    d.to(0, 0);
    expect(p.of(id).ends).toHaveLength(1);
    d.key("keydown", "Escape");
    expect([p.of(id).ends, px(p.of(id).at), d.steps()]).toEqual([[], [300, 300], 0]);
    expect(d.told.map((t) => [t.over, t.hand.dropped])).toEqual([[false, true], [true, true]]);
    d.to(500, 500);
    expect(px(p.of(id).at)).toEqual([300, 300]);
  });
});

describe("an orbital on an atom or a bond, dragged by a lobe", () => {
  it("a p turns about its atom, by steps of 15 degrees from how it is laid, and freely after a pause", () => {
    const p = page();
    const id = p.on("p");
    expect(p.of(id).shape!.way).toBe(90);
    const d = p.pressed(id, 0, 50);
    const at = (deg: number) => [50 * Math.cos((deg * Math.PI) / 180), 50 * Math.sin((deg * Math.PI) / 180)] as const;
    expect(d.to(...at(73)).shape!.way).toBeCloseTo(75, 6);
    expect(d.to(...at(50)).shape!.way).toBeCloseTo(45, 6);
    vi.advanceTimersByTime(FREE_MS + 1);
    expect(p.of(id).shape!.way).toBeCloseTo(50, 6);
    expect(d.told[0].hand.free).toBe(true);
    expect(d.to(...at(52)).shape!.way).toBeCloseTo(52, 6);
    d.up();
    expect([p.of(id).ends, d.steps()]).toEqual([[{ atom: p.a }], 1]);
  });

  it("a p stops at the way one beside it points", () => {
    const p = page();
    const beside = p.on("p", { way: 52 }, p.b);
    const id = p.on("p", { way: 90 });
    const d = p.pressed(id, 0, 50);
    const at = (deg: number) => [50 * Math.cos((deg * Math.PI) / 180), 50 * Math.sin((deg * Math.PI) / 180)] as const;
    expect(d.to(...at(54)).shape!.way).toBeCloseTo(52, 6);
    expect(p.of(beside).shape!.way).toBe(52);
  });

  it("pulled out past its tip by a bond's reach, it comes off as it was turned, and is caught again where it is brought back, as it lay", () => {
    const p = page();
    const id = p.on("p", { way: 75, swapped: true });
    const d = p.pressed(id, 0, 50);
    const reach = Math.hypot(d.tip.x, d.tip.y) + 40;
    const at = (far: number, deg: number) => [far * Math.cos((deg * Math.PI) / 180), far * Math.sin((deg * Math.PI) / 180)] as const;
    expect(d.to(...at(reach - 1, 120)).ends).toEqual([{ atom: p.a }]);
    expect(p.of(id).shape!.way).toBeCloseTo(105, 6);
    const off = d.to(...at(reach + 1, 120), OFF);
    expect(off.ends).toEqual([]);
    expect(off.shape!.way).toBeCloseTo(105, 6);
    // (the point it was pressed at, turned with it, under the pointer)
    expect(Math.hypot(off.at!.x * PX - at(reach + 1, 120)[0], off.at!.y * PX - at(reach + 1, 120)[1])).toBeCloseTo(50, 6);
    d.to(-300, 600);
    const back = d.to(0, 60);
    expect([back.ends, back.shape!.way, back.shape!.swapped]).toEqual([[{ atom: p.a }], 75, true]);
    d.to(-300, 600);
    d.up();
    expect([p.of(id).ends, d.steps()]).toEqual([[], 1]);
    p.doc.undo();
    expect([p.of(id).ends, p.of(id).shape!.way]).toEqual([[{ atom: p.a }], 75]);
  });

  it.each(["s", "sigma", "pi"] as const)("%s, which points no way of its own there, stays till it is out of reach, and is carried from there", (form) => {
    const p = page();
    const id = p.on(form);
    const [x, y] = form === "s" ? [0, 20] : [50, 20];
    const held = p.of(id).ends;
    const d = p.pressed(id, x, y);
    expect(d.to(x, y + 30).ends).toEqual(held);
    expect([d.to(x, y + 60, OFF).ends, px(p.of(id).at)]).toEqual([[], [x, y - 20 + 60]]);
    expect(d.to(x, y + 10).ends).toEqual(held);
    d.up();
  });

  it("goes from one atom to the next in one drag", () => {
    const p = page();
    const id = p.on("s");
    const d = p.pressed(id, 0, 20);
    expect(d.to(95, 25).ends).toEqual([{ atom: p.b }]);
    d.up();
    expect(d.steps()).toBe(1);
  });

  it("several selected turn as one, and none comes off", () => {
    const p = page();
    const [x, y] = [p.on("p", { way: 90 }), p.on("p", { way: 60 }, p.b)];
    p.st().selectAlone("push", x);
    p.st().togglePushSel(y);
    const d = p.pressed(x, 0, 50);
    d.to(0, 500);
    d.to(-500, 0.001);
    expect([p.of(x), p.of(y)].map((r) => [r.ends.length, Math.round(r.shape!.way!)])).toEqual([[1, 180], [1, 150]].map(([n, deg]) => [n, deg]));
  });
});

describe("an orbital dragged by its handle", () => {
  it("free on the page, turns about its middle and is sized, and catches on nothing", () => {
    const p = page();
    const id = p.free("p", 0, 100, { way: 90 });
    const d = p.pressed(id);
    const long = d.tip.y - 100;
    d.to(0, 100 - 1.5 * long);
    const r = p.of(id);
    expect([r.ends, px(r.at)]).toEqual([[], [0, 100]]);
    expect(Math.abs(((r.shape!.way! % 360) + 360) % 360)).toBeCloseTo(270, 6);
    expect(r.shape!.size).toBeCloseTo(1.5, 6);
    d.up();
    expect(d.steps()).toBe(1);
  });

  it("an s is sized only; a sigma free on the page turns, one on a bond does not", () => {
    const p = page();
    const s = p.free("s", 300, 300);
    const ds = p.pressed(s);
    ds.to(300, 300 + 2 * Math.hypot(ds.tip.x - 300, ds.tip.y - 300));
    ds.up();
    expect([p.of(s).shape!.way, p.of(s).shape!.size]).toEqual([undefined, expect.closeTo(2, 6)]);
    for (const [id, turns] of [
      [p.free("sigma", 600, 300), true],
      [p.on("sigma"), false],
    ] as const) {
      const d = p.pressed(id);
      const about = turns ? { x: 600, y: 300 } : { x: 50, y: 0 };
      const long = Math.hypot(d.tip.x - about.x, d.tip.y - about.y);
      const before = p.of(id).shape!.way;
      const ang = Math.atan2(d.tip.y - about.y, d.tip.x - about.x) + Math.PI / 4;
      d.to(about.x + long * Math.cos(ang), about.y + long * Math.sin(ang));
      d.up();
      if (turns) expect(p.of(id).shape!.way! - before!).toBeCloseTo(45, 6);
      else expect(p.of(id).shape!.way).toBe(before);
    }
  });

  it("goes by steps of size, held at the size of one beside it; any size after a pause", () => {
    const p = page();
    p.on("p", { size: 1.37 }, p.b);
    const id = p.on("p");
    const d = p.pressed(id);
    const y = d.tip.y;
    expect(d.to(0, 1.36 * y).shape!.size).toBeCloseTo(1.37, 6);
    expect(d.to(0, 1.23 * y).shape!.size).toBeCloseTo(1.25, 6);
    expect(d.to(0, 1.03 * y).shape!.size ?? 1).toBeCloseTo(1, 6);
    vi.advanceTimersByTime(FREE_MS + 1);
    expect(p.of(id).shape!.size).toBeCloseTo(1.03, 6);
    // (however far: a handle never takes it off its atom)
    expect(d.to(0, 5 * y).ends).toEqual([{ atom: p.a }]);
    d.up();
  });
});
