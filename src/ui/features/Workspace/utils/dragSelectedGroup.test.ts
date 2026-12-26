import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { FREE_MS } from "../constants";
import { createWorkspaceDocument } from "../document";
import { chairDrawing, seenPlaces } from "../projections/chair";
import { haworthDrawing } from "../projections/haworth";
import { newmanDrawing, spokeAngles } from "../projections/newman";
import { connectStoreToDocument, storeOf } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { dragSelection } from "./dragSelection";

// A group of a chair, a Haworth ring or a Newman pair selected whole and dragged, from whichever of it is pressed (docs/EDITOR-2D.md,
// *Projections*): it goes as its first atom dragged does - to the axial or the equatorial place, and nowhere between - whole. The known
// answers, by hand: its first atom exactly on the place a group of one atom would take there, every bond of it as long as it was, and the angle
// at its first atom the one it had. A screen point is a page point here.

type P = { x: number; y: number };
const atom = (id: number, at: P, el = "C") => ({ id, el, r: 0.9, x: at.x, y: at.y }) as Atom;
const bond = (id: number, a: number, b: number) => ({ id, a, b, order: 1 }) as Bond;
const bent = (from: P, to: P, by: number, r = L): P => {
  const a = Math.atan2(to.y - from.y, to.x - from.x) + (by * Math.PI) / 180;
  return { x: to.x + r * Math.cos(a), y: to.y + r * Math.sin(a) };
};
const apart = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
/** The angle at `b` from `a` round to `c`, in degrees, -180 to 180: its sign the side the group is bent to. */
const angle = (a: P, b: P, c: P) => {
  const t = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(a.y - b.y, a.x - b.x);
  return (Math.atan2(Math.sin(t), Math.cos(t)) * 180) / Math.PI;
};
const place = (d: Parameters<typeof seenPlaces>[0], k: number, kind: string): P => seenPlaces(d, k).find((p) => p.free.kind === kind)!.place;

type Listener = (e: object) => void;
const listeners = new Map<string, Set<Listener>>();
const fire = (type: string, e: object) => [...(listeners.get(type) ?? [])].forEach((f) => f(e));
const NONE = { altKey: false, shiftKey: false, metaKey: false, ctrlKey: false };
/** The keys of a Mac: Option the copy key, Cmd the one that holds the guides off. */
const [OPTION, CMD] = [{ ...NONE, altKey: true }, { ...NONE, metaKey: true }];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  vi.stubGlobal("window", {
    addEventListener: (t: string, f: Listener) => void (listeners.get(t) ?? listeners.set(t, new Set()).get(t)!).add(f),
    removeEventListener: (t: string, f: Listener) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms?: number) => setTimeout(f, ms),
    clearTimeout: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
    requestAnimationFrame: (f: (t: number) => void) => setTimeout(() => f(performance.now()), 16),
    cancelAnimationFrame: (id?: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
});
afterEach(() => {
  listeners.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** `m` on a page with the atoms and bonds given selected, and a drag of the selection pressed at `from` and led to `to`. */
function page(m: Model, sel: { atoms?: number[]; bonds?: number[] }) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: m, nextId: 5000 });
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  store.setState({ sel: { atoms: new Set(sel.atoms), bonds: new Set(sel.bonds) } });
  const get = (id: number): P => {
    const a = st().model.atoms.find((x) => x.id === id)!;
    return { x: a.x, y: a.y };
  };
  const event = (p: P, keys: object) => ({ clientX: p.x * 100, clientY: p.y * 100, pointerId: 1, ...NONE, ...keys });
  let at: P = { x: 0, y: 0 };
  let ended = 0;
  const press = (from: P, by: P, keys: object = {}) => {
    const half = { x: from.x + by.x / 2, y: from.y + by.y / 2 };
    at = { x: from.x + by.x, y: from.y + by.y };
    dragSelection(store, (x, y) => ({ x: x / 100, y: y / 100 }), { x: from.x * 100, y: from.y * 100 }, () => void ended++, { first: event(half, keys) as PointerEvent }, true);
    fire("pointermove", event(at, keys));
    vi.advanceTimersByTime(20);
  };
  const letGo = (keys: object = {}) => {
    fire("pointerup", event(at, keys));
    vi.advanceTimersByTime(600);
  };
  const key = (type: "keydown" | "keyup", keys: object, name = "") => {
    fire(type, { type, key: name, preventDefault: () => undefined, stopPropagation: () => undefined, ...NONE, ...keys });
    vi.advanceTimersByTime(20);
  };
  return { doc, store, st, get, press, letGo, key, ended: () => ended, steps: () => doc.history().undoDepth };
}

const chair = chairDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 100 });
/** The chair with an ethyl on ring atom `k` at `kind`: its CH2 atom 50, its CH3 atom 51, bent 60 degrees off the bond's line. */
const withEthyl = (k: number, kind: string): Model => {
  const root = chair.atoms[k];
  const at = place(chair, k, kind);
  return { atoms: [...chair.atoms, atom(50, at), atom(51, bent(root, at, 60))], bonds: [...chair.bonds, bond(150, root.id, 50), bond(151, 50, 51)] };
};
const minus = (p: P, q: P) => ({ x: p.x - q.x, y: p.y - q.y });

describe("an ethyl on a chair, selected whole and dragged", () => {
  const other = { equatorial: "axial", axial: "equatorial" } as const;
  it.each([
    ["its CH2", { atoms: [50, 51] }, (p: { get: (id: number) => P }) => p.get(50)],
    ["its CH3", { atoms: [50, 51] }, (p: { get: (id: number) => P }) => p.get(51)],
    ["the bond between them, selected alone", { bonds: [151] }, (p: { get: (id: number) => P }) => ({ x: (p.get(50).x + p.get(51).x) / 2, y: (p.get(50).y + p.get(51).y) / 2 })],
  ] as const)("by %s: from either place of every ring atom, whole to the other, one step, selected still", (_, sel, from) => {
    for (let k = 0; k < 6; k++)
      for (const kind of ["equatorial", "axial"] as const) {
        const p = page(withEthyl(k, kind), { atoms: "atoms" in sel ? [...sel.atoms] : [], bonds: "bonds" in sel ? [...sel.bonds] : [] });
        const root = p.get(chair.atoms[k].id);
        const goal = place(chair, k, other[kind]);
        const was = { ch2: p.get(50), ch3: p.get(51), sel: p.st().sel, steps: p.steps() };
        // (as far as its CH2 has to go, and a little more: no hand lands on the place)
        const way = minus(goal, was.ch2);
        p.press(from(p), { x: way.x + 0.1 * L, y: way.y - 0.08 * L });
        expect(p.st().moveDrag).toMatchObject({ active: true, atomId: 50 });
        p.letGo();
        const said = `atom ${k + 1}, ${kind}`;
        expect(apart(p.get(50), goal), said).toBeLessThan(1e-9);
        expect(apart(p.get(50), p.get(51)), said).toBeCloseTo(L, 9);
        expect(angle(root, p.get(50), p.get(51)), said).toBeCloseTo(angle(root, was.ch2, was.ch3), 6);
        for (const a of chair.atoms) expect(p.get(a.id)).toEqual({ x: a.x, y: a.y });
        expect(p.steps(), said).toBe(was.steps + 1);
        expect(p.st().sel).toEqual(was.sel);
        expect(p.ended()).toBe(1);
        p.doc.undo();
        expect(apart(p.get(50), was.ch2) + apart(p.get(51), was.ch3), said).toBeLessThan(1e-9);
      }
  });

  it("lands where a methyl dragged by itself lands, wherever it is let go round its ring atom", () => {
    const root = chair.atoms[2];
    for (let deg = 0; deg < 360; deg += 24) {
      const to = { x: root.x + 1.3 * L * Math.cos((deg * Math.PI) / 180), y: root.y + 1.3 * L * Math.sin((deg * Math.PI) / 180) };
      const whole = page(withEthyl(2, "equatorial"), { atoms: [50, 51] });
      whole.press(whole.get(50), minus(to, whole.get(50)));
      whole.letGo();
      const places = [place(chair, 2, "equatorial"), place(chair, 2, "axial")];
      // (by hand: of the two places, the one whose direction from the ring atom is nearer the pointer's)
      const off = (q: P) => Math.abs(angle(q, root, to));
      const goal = off(places[0]) <= off(places[1]) ? places[0] : places[1];
      expect(apart(whole.get(50), goal), `${deg} degrees`).toBeLessThan(1e-9);
    }
  });

  it("moved a little and let go it is where it was, and no step is made; Escape puts it back too", () => {
    for (const end of ["let go", "Escape"]) {
      const p = page(withEthyl(0, "equatorial"), { atoms: [50, 51] });
      const [ch2, ch3, steps] = [p.get(50), p.get(51), p.steps()];
      p.press(ch3, end === "Escape" ? minus(place(chair, 0, "axial"), ch2) : { x: 0.1 * L, y: 0.1 * L });
      if (end === "Escape") p.key("keydown", {}, "Escape");
      p.letGo();
      expect(apart(p.get(50), ch2) + apart(p.get(51), ch3)).toBeLessThan(1e-9);
      expect(p.steps(), end).toBe(steps);
      expect(p.st().moveDrag.active).toBe(false);
      expect(p.ended()).toBe(1);
    }
  });

  it("with the key that holds the guides off held, or after a pause, its CH2 goes as far as the pointer went, whole", () => {
    for (const by of ["key", "pause"]) {
      const p = page(withEthyl(0, "equatorial"), { atoms: [50, 51] });
      const [root, ch2, ch3] = [p.get(chair.atoms[0].id), p.get(50), p.get(51)];
      const way = { x: 0.6 * L, y: 0.7 * L };
      p.press(ch3, way, by === "key" ? CMD : {});
      if (by === "pause") vi.advanceTimersByTime(FREE_MS + 20);
      p.letGo(by === "key" ? CMD : {});
      expect(apart(p.get(50), { x: ch2.x + way.x, y: ch2.y + way.y }), by).toBeLessThan(1e-9);
      expect(apart(p.get(50), p.get(51)), by).toBeCloseTo(L, 9);
      expect(angle(root, p.get(50), p.get(51)), by).toBeCloseTo(angle(root, ch2, ch3), 6);
    }
  });

  it("the copy key pressed during it: a copy goes on under the pointer, and the group is where it was", () => {
    const p = page(withEthyl(0, "equatorial"), { atoms: [50, 51] });
    const [ch2, ch3, steps] = [p.get(50), p.get(51), p.steps()];
    const way = { x: 1.1 * L, y: 0.9 * L };
    p.press(ch3, way);
    p.key("keydown", OPTION, "Alt");
    p.letGo(OPTION);
    expect(p.st().moveDrag.active).toBe(false);
    expect(p.st().model.atoms).toHaveLength(6 + 2 + 2);
    expect(apart(p.get(50), ch2) + apart(p.get(51), ch3)).toBeLessThan(1e-9);
    const copy = p.st().model.atoms.filter((a) => a.id > 51);
    expect(Math.min(...copy.map((a) => apart(a, { x: ch2.x + way.x, y: ch2.y + way.y })))).toBeLessThan(0.2 * L);
    expect(p.steps()).toBe(steps + 1);
    expect(p.ended()).toBe(1);
  });

  it("selected with anything more - its ring atom, words - goes as any selection, by as much as the pointer", () => {
    for (const more of ["ring atom", "words"]) {
      const p = page(withEthyl(0, "equatorial"), { atoms: more === "ring atom" ? [chair.atoms[0].id, 50, 51] : [50, 51] });
      if (more === "words") p.store.setState({ selCaptions: new Set([p.st().addCaption("words", 9 * L, 9 * L)!]) });
      const [ch2, ch3] = [p.get(50), p.get(51)];
      p.press(ch3, { x: 0.6 * L, y: 0.7 * L }, CMD);
      p.letGo(CMD);
      expect(apart(p.get(50), { x: ch2.x + 0.6 * L, y: ch2.y + 0.7 * L }), more).toBeLessThan(1e-9);
      expect(apart(p.get(51), { x: ch3.x + 0.6 * L, y: ch3.y + 0.7 * L }), more).toBeLessThan(1e-9);
    }
  });
});

it("a Haworth ring's CH2OH, selected whole and dragged by its O: from up to down, whole", () => {
  const h = haworthDrawing({ at: { x: 0, y: 0 }, size: 6, firstId: 1, firstBondId: 100 });
  const [up, down] = [place(h, 1, "up"), place(h, 1, "down")];
  const p = page({ atoms: [...h.atoms, atom(50, up), atom(51, bent(h.atoms[1], up, 60), "O")], bonds: [...h.bonds, bond(150, h.atoms[1].id, 50), bond(151, 50, 51)] }, { atoms: [50, 51] });
  p.press(p.get(51), { x: 0.1 * L, y: down.y - up.y });
  p.letGo();
  expect(apart(p.get(50), down)).toBeLessThan(1e-9);
  expect(apart(p.get(51), bent(h.atoms[1], down, 60))).toBeLessThan(1e-9);
});

describe("an ethyl of a Newman pair", () => {
  const d = newmanDrawing({ at: { x: 0, y: 0 }, firstId: 1, firstBondId: 1 });
  const at = (deg: number): P => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
  const [a0, a1, a2] = spokeAngles("A", false, false);
  /** The front atom with an ethyl at `deg` and an F at its second spoke. */
  const withPair = (deg: number): Model => ({
    atoms: [...d.atoms, atom(50, at(deg)), atom(51, bent({ x: 0, y: 0 }, at(deg), 60)), atom(60, at(a1), "F")],
    bonds: [...d.bonds, bond(150, 1, 50), bond(151, 50, 51), bond(160, 1, 60)],
  });

  it("on a spoke, selected whole and dragged by its CH3 a third of the way round: turned there whole, its atom's other group with it", () => {
    const p = page(withPair(a0), { atoms: [50, 51] });
    p.press(p.get(51), minus(at(a2), at(a0)));
    p.letGo();
    expect(apart(p.get(50), at(a2))).toBeLessThan(1e-9);
    expect(apart(p.get(51), bent({ x: 0, y: 0 }, at(a2), 60))).toBeLessThan(1e-9);
    expect(apart(p.get(60), at(a0))).toBeLessThan(1e-9);
  });

  it("off every spoke, selected whole or dragged by its CH2: whole to the nearest free spoke, a bond length from the centre", () => {
    const p = page(withPair(a0 + 17), { atoms: [50, 51] });
    p.press(p.get(51), minus(at(a2 + 9), at(a0 + 17)));
    p.letGo();
    expect(apart(p.get(50), at(a2))).toBeLessThan(1e-9);
    expect(apart(p.get(51), bent({ x: 0, y: 0 }, at(a2), 60))).toBeLessThan(1e-9);
    expect(apart(p.get(60), at(a1))).toBeLessThan(1e-9);
  });
});
