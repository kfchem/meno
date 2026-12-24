import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import type { OrbitalForm } from "../../../../lib/chem/orbitals";
import { orbitalsOf } from "../../../../lib/chem/relation";
import { DOUBLE_CLICK_MS, FREE_MS } from "../constants";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import { gestureUnderWay } from "../store/gesture";
import { thingInHand } from "../utils/emptyPage";
import { orbitalFrom } from "./orbitalFrom";

// An orbital put down from Quick Add, through the press on its icon, the pointer's moves and the button (docs/EDITOR-2D.md, *Orbital
// lobes*): led by a drag from the icon, or carried with the button up until a press; caught by an atom or a bond near it, free
// elsewhere; turned by the press that puts it down, dragged on. On the screen a bond is 100 px long, and the page's y is up.

const L = NOMINAL_BOND_LENGTH;
const PX = 100 / L;
const FORMS = ["s", "p", "sp", "sp2", "sp3", "sigma", "pi"] as const;
const ON_ATOM = FORMS.slice(0, 5);
const ON_BOND = FORMS.slice(5);

type Ev = { type: string; clientX: number; clientY: number; button: number; buttons: number; pointerId: number; key?: string; swallowed: boolean; stopPropagation: () => void; preventDefault: () => void };
const listeners = new Map<string, Map<(e: Ev) => void, boolean>>();
const was = (globalThis as { window?: unknown }).window;
let button = 0;

/** The window's event: whether it was the orbital's, and went no further. */
function fire(type: string, x = 0, y = 0, more: Partial<Ev> = {}): boolean {
  const e: Ev = { type, clientX: x, clientY: y, button: 0, buttons: button, pointerId: 1, swallowed: false, stopPropagation: () => void (e.swallowed = true), preventDefault: () => undefined, ...more };
  for (const [f, once] of [...(listeners.get(type) ?? [])]) {
    if (once) listeners.get(type)!.delete(f);
    f(e);
  }
  return e.swallowed;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  button = 0;
  (globalThis as { window?: unknown }).window = {
    addEventListener: (t: string, f: (e: Ev) => void, o?: { once?: boolean } | boolean) => void (listeners.get(t) ?? listeners.set(t, new Map()).get(t)!).set(f, typeof o === "object" && !!o.once),
    removeEventListener: (t: string, f: (e: Ev) => void) => void listeners.get(t)?.delete(f),
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
  };
});
afterEach(() => {
  vi.useRealTimers();
  listeners.clear();
  (globalThis as { window?: unknown }).window = was;
});

/** A page with ethene on it, its bond level, its first carbon at the page's middle; Quick Add's icon pressed far off to the left of it, on empty page. */
function page() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  const a = st().addAtom(0, 0, "C");
  const b = st().addAtomBonded(a, L, 0);
  const bond = st().model.bonds[0].id;
  st().setBondOrder(bond, 2);
  const undo = doc.history().undoDepth;
  const move = (x: number, y: number) => fire("pointermove", x, y);
  const down = (x: number, y: number, b = 0) => {
    button = b === 2 ? 2 : 1;
    return fire("pointerdown", x, y, { button: b });
  };
  const up = (x: number, y: number) => {
    button = 0;
    return fire("pointerup", x, y);
  };
  /** The icon pressed. */
  const pressed = (form: OrbitalForm) => {
    button = 1;
    orbitalFrom(store, { pointerId: 1, clientX: -500, clientY: 0 }, form, (x, y) => (x < -900 ? null : { x: x / PX, y: -y / PX }));
  };
  /** Pressed and let go: carried from there with the button up. */
  const carried = (form: OrbitalForm) => {
    pressed(form);
    up(-500, 0);
    vi.advanceTimersByTime(DOUBLE_CLICK_MS + 1);
  };
  return { doc, st, a, b, bond, move, down, up, pressed, carried, there: () => orbitalsOf(st().relations), draft: () => st().orbitalDraft?.orbital, steps: () => doc.history().undoDepth - undo };
}

/** Both ways of putting one down: led to `x`, `y` by a drag from the icon, or carried there with the button up and pressed. */
const WAYS = {
  "a drag from the icon": (p: ReturnType<typeof page>, form: OrbitalForm, x: number, y: number) => {
    p.pressed(form);
    p.move(x / 2 - 250, y / 2);
    p.move(x, y);
    p.up(x, y);
  },
  "the button up until a press": (p: ReturnType<typeof page>, form: OrbitalForm, x: number, y: number) => {
    p.carried(form);
    p.move(x / 2 - 250, y / 2);
    p.move(x, y);
    p.down(x, y);
    p.up(x, y);
  },
};

describe.each(Object.keys(WAYS) as (keyof typeof WAYS)[])("put down by %s", (how) => {
  it.each(ON_ATOM)("%s: on the atom near the pointer, laid as Meno lays it, selected, one step", (form) => {
    const p = page();
    WAYS[how](p, form, -20, 25);
    expect(p.there()).toHaveLength(1);
    const [r] = p.there();
    expect(r).toMatchObject({ ends: [{ atom: p.a }], shape: { form } });
    expect(r.at).toBeUndefined();
    // (as the same one put there by its name)
    const q = page();
    q.st().addOrbitals(form, [{ atom: q.a }]);
    expect(r.shape).toEqual(q.there()[0].shape);
    expect([...p.st().selPushes]).toEqual([r.id]);
    expect(p.steps()).toBe(1);
    expect(p.st().orbitalDraft).toBeNull();
    p.doc.undo();
    expect(p.there()).toEqual([]);
  });

  it.each(ON_ATOM)("%s: near a bond away from its atoms, on the nearer one", (form) => {
    const p = page();
    WAYS[how](p, form, 56, -30);
    expect(p.there()[0].ends).toEqual([{ atom: p.b }]);
  });

  it.each(ON_BOND)("%s: on the bond near the pointer, and on an atom's bond over the atom", (form) => {
    for (const [x, y] of [[50, 30], [0, 0], [110, -20]]) {
      const p = page();
      WAYS[how](p, form, x, y);
      expect(p.there()).toHaveLength(1);
      expect(p.there()[0]).toMatchObject({ ends: [{ bond: p.bond }], shape: { form } });
      expect(p.steps()).toBe(1);
    }
  });

  it.each(FORMS)("%s: on empty page, free where the pointer is, selected, one step", (form) => {
    const p = page();
    WAYS[how](p, form, 300, -200);
    expect(p.there()).toHaveLength(1);
    const [r] = p.there();
    expect(r).toMatchObject({ ends: [], shape: { form } });
    expect(r.at!.x).toBeCloseTo(300 / PX, 9);
    expect(r.at!.y).toBeCloseTo(200 / PX, 9);
    expect([...p.st().selPushes]).toEqual([r.id]);
    expect(p.steps()).toBe(1);
    p.doc.undo();
    expect(p.there()).toEqual([]);
  });
});

describe("carried", () => {
  it.each(FORMS)("%s: let go by Escape, near an atom, on a bond or over empty page, nothing is put down", (form) => {
    for (const [x, y] of [[0, 0], [50, 0], [300, 0]]) {
      for (const begun of ["pressed", "carried"] as const) {
        const p = page();
        p[begun](form);
        p.move(x, y);
        expect(p.draft()).toBeDefined();
        expect(gestureUnderWay(p.st())).toBe(true);
        expect(thingInHand(p.st())).toBe(true);
        expect(fire("keydown", 0, 0, { key: "Escape" })).toBe(true);
        expect(p.draft()).toBeUndefined();
        // (and nothing comes back with the moves and the button after)
        p.move(x + 5, y);
        p.up(x, y);
        expect([p.there(), p.steps(), p.draft()]).toEqual([[], 0, undefined]);
        expect(gestureUnderWay(p.st())).toBe(false);
      }
    }
  });

  it("shows under the pointer at once as the button comes up on the icon, and follows it", () => {
    const p = page();
    p.pressed("p");
    expect(p.draft()).toBeUndefined();
    p.up(-500, 0);
    expect(p.draft()!.at!.x).toBeCloseTo(-500 / PX, 9);
    p.move(200, 100);
    expect(p.draft()).toMatchObject({ ends: [], at: { x: 200 / PX, y: -100 / PX } });
  });

  it("is caught within a bond's reach of an atom, 0.4 of a bond, stays while the pointer is near, and is let go of past it", () => {
    const p = page();
    p.carried("p");
    p.move(-41, 0);
    expect(p.draft()!.ends).toEqual([]);
    p.move(-39, 0);
    expect(p.draft()).toMatchObject({ ends: [{ atom: p.a }], shape: { way: 90 } });
    const held = p.st().orbitalDraft;
    p.move(-10, 10);
    // (nothing laid again)
    expect(p.st().orbitalDraft).toBe(held);
    // (however long the pointer rests)
    vi.advanceTimersByTime(3 * FREE_MS);
    expect(p.st().orbitalDraft).toBe(held);
    p.move(-45, 0);
    expect(p.draft()).toMatchObject({ ends: [], at: { x: -45 / PX } });
  });

  it("stays where it was as the pointer leaves the canvas", () => {
    const p = page();
    p.carried("s");
    p.move(200, 100);
    p.move(-1000, 0);
    expect(p.draft()!.at!.x).toBeCloseTo(200 / PX, 9);
  });

  it("another button lets it go", () => {
    const p = page();
    p.carried("p");
    p.move(0, 0);
    expect(p.down(0, 0, 2)).toBe(true);
    expect([p.there(), p.draft()]).toEqual([[], undefined]);
    // (and that press's menu is not the page's)
    expect(fire("contextmenu", 0, 0, { button: 2 })).toBe(true);
  });

  it("the icon double-clicked, the second press puts nothing down: it is still carried", () => {
    const p = page();
    p.pressed("p");
    p.up(-500, 0);
    vi.advanceTimersByTime(80);
    p.down(-500, 0);
    p.up(-500, 0);
    expect(p.there()).toEqual([]);
    p.move(0, 0);
    p.down(0, 0);
    p.up(0, 0);
    expect(p.there()).toHaveLength(1);
  });

  it("the page's other orbitals are drawn as they will lie with it there, and are left as they are till it is put down", () => {
    const p = page();
    // (an sp3 alone on an ether's oxygen, laid straight out: a second one moves it to one side)
    const o = p.st().addAtom(300 / PX, 0, "O");
    p.st().addAtomBonded(o, 300 / PX + L, 0);
    const [one] = p.st().addOrbitals("sp3", [{ atom: o }]);
    const way = p.there()[0].shape!.way!;
    p.carried("sp3");
    p.move(300, 0);
    const there = orbitalsOf(p.st().orbitalDraft!.relations).find((r) => r.id === one)!;
    expect(there.shape!.way).not.toBeCloseTo(way, 3);
    expect(p.there()[0].shape!.way).toBe(way);
    p.down(300, 0);
    p.up(300, 0);
    expect(p.there()[0].shape!.way).toBeCloseTo(there.shape!.way!, 9);
  });
});

describe("turned by the press that puts it down", () => {
  /** Carried to `x`, `y` and pressed there, dragged on to `to`. */
  const turned = (form: OrbitalForm, at: [number, number], to: [number, number], rest = 0) => {
    const p = page();
    p.carried(form);
    p.move(...at);
    p.down(...at);
    p.move(...to);
    vi.advanceTimersByTime(rest);
    return p;
  };
  /** The point `far` px from `x`, `y`, `angle` degrees round from the right. */
  const off = (x: number, y: number, angle: number, far = 80): [number, number] => [x + far * Math.cos((angle * Math.PI) / 180), y - far * Math.sin((angle * Math.PI) / 180)];

  it("its first lobe points to the pointer, about the atom that holds it, by steps of 15 degrees from how Meno lays it", () => {
    const p = turned("p", [10, 10], off(0, 0, 47));
    expect(p.draft()).toMatchObject({ ends: [{ atom: p.a }], shape: { way: expect.closeTo(45, 9) } });
    p.up(...off(0, 0, 47));
    expect(p.there()[0].shape!.way).toBeCloseTo(45, 9);
    expect(p.steps()).toBe(1);
  });

  it("goes freely after a pause, to where the pointer is", () => {
    const p = turned("p", [0, 0], off(0, 0, 47), FREE_MS + 1);
    expect(p.st().orbitalDraft!.free).toBe(true);
    p.up(...off(0, 0, 47));
    expect(p.there()[0].shape!.way).toBeCloseTo(47, 6);
  });

  it("free on the page, about its own middle; a pi's first phase to the pointer, across its way", () => {
    const p = turned("sp3", [300, 100], off(300, 100, 31));
    p.up(...off(300, 100, 31));
    expect(p.there()[0]).toMatchObject({ ends: [], at: { x: expect.closeTo(300 / PX, 9) }, shape: { way: expect.closeTo(30, 9) } });
    const q = turned("pi", [300, 100], off(300, 100, 31));
    q.up(...off(300, 100, 31));
    expect(q.there()[0].shape!.way).toBeCloseTo(300, 9);
  });

  it("stays as it was laid, pressed and let go within a click's wobble; and one with no way of its own, dragged on", () => {
    const p = turned("p", [0, 0], [2, 1]);
    p.up(2, 1);
    expect(p.there()[0].shape!.way).toBe(90);
    const q = turned("pi", [50, 0], [50, 200]);
    q.up(50, 200);
    expect(q.there()[0]).toMatchObject({ ends: [{ bond: q.bond }] });
    expect(q.there()[0].shape!.way).toBeUndefined();
    const r = turned("s", [0, 0], [200, 200]);
    r.up(200, 200);
    expect(r.there()[0].ends).toEqual([{ atom: r.a }]);
  });

  it("Escape lets it go with the button still held, whose coming up is not the page's", () => {
    const p = turned("p", [0, 0], off(0, 0, 47));
    fire("keydown", 0, 0, { key: "Escape" });
    expect(p.up(100, 100)).toBe(true);
    expect([p.there(), p.steps(), p.draft()]).toEqual([[], 0, undefined]);
  });
});
