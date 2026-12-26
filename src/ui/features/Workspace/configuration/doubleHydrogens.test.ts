import { afterEach, describe, expect, it, vi } from "vitest";
import { connectStoreToDocument, storeOf } from "../store";
import type { Atom, Bond, Model } from "../store/types";
import { createWorkspaceDocument } from "../document";
import { dragBond } from "../utils/dragBond";
import { selectionMover } from "../utils/dragSelection";
import { partTaken } from "../utils/partTaken";
import { readingOf } from "./changes";

// The H's drawn at a double bond that says cis or trans, as its atoms are dragged without them (docs/EDITOR-2D.md, *Selecting*). Known
// answers: E and Z by which side of the double bond each end's carbon is on, reckoned here from the places alone.

const atom = (id: number, el: string, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, el, x, y, ...more }) as Atom;
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more }) as Bond;

/** But-2-ene, C1 and C4 across from one another (E) or on one side (Z), both H's drawn. */
const butene = (form: "E" | "Z", h: Partial<Atom> = {}): Model => {
  const s = form === "E" ? -1 : 1;
  return {
    atoms: [atom(1, "C", -0.866, 0.5), atom(2, "C", 0, 0), atom(3, "C", 1, 0), atom(4, "C", 1.866, 0.5 * s), atom(5, "H", -0.4, -0.7, h), atom(6, "H", 1.4, -0.7 * s, h)],
    bonds: [bond(11, 1, 2), bond(12, 2, 3, { order: 2 }), bond(13, 3, 4), bond(14, 2, 5), bond(15, 3, 6)],
  };
};
/** Ethanimine, its N-H across from its methyl (E) or beside it (Z). */
const imine = (form: "E" | "Z"): Model => ({
  atoms: [atom(1, "C", -0.866, 0.5), atom(2, "C", 0, 0), atom(3, "N", 1, 0), atom(4, "H", 1.5, form === "E" ? -0.8 : 0.8)],
  bonds: [bond(11, 1, 2), bond(12, 2, 3, { order: 2 }), bond(13, 3, 4)],
});

afterEach(() => vi.unstubAllGlobals());

function page(model: Model) {
  const doc = createWorkspaceDocument();
  const store = storeOf(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model, nextId: 1000 }));
  return { doc, store, st: store.getState, model: () => store.getState().model };
}
type Page = ReturnType<typeof page>;
const place = (m: Model, id: number) => m.atoms.find((a) => a.id === id)!;

/** What the page reads its one double bond as, between `p` at its first end and `q` at its other: E, Z, or nothing. */
function reads(m: Model, p: number, q: number): string {
  const [said] = readingOf(m).said.doubles.values();
  if (!said) return "none";
  // (each ref that is the end's other group turns the word over)
  const turned = [p, q].filter((id) => !said.refs.includes(id)).length % 2 === 1;
  return said.cis !== turned ? "Z" : "E";
}
/** How far off the line of the double bond 2=3 `id`, on `end`, is, in degrees: its sign the side of it. */
function off(m: Model, end: number, id: number): number {
  const [a, b, e, x] = [place(m, 2), place(m, 3), place(m, end), place(m, id)];
  const [ux, uy, vx, vy] = [b.x - a.x, b.y - a.y, x.x - e.x, x.y - e.y];
  return (Math.asin((ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy))) * 180) / Math.PI;
}
/** E or Z of 2=3 by the sides C1 and C4 are on. */
const bySides = (m: Model) => (off(m, 2, 1) * off(m, 3, 4) > 0 ? "Z" : "E");
const inLine = (m: Model, pairs: [number, number][]) => pairs.some(([end, id]) => Math.abs(off(m, end, id)) < 10);
const length = (m: Model, a: number, b: number) => Math.hypot(place(m, a).x - place(m, b).x, place(m, a).y - place(m, b).y);

/** Ways one bond length long and less, all round. */
const WAYS = [0.3, 0.7, 1.1].flatMap((r) => Array.from({ length: 12 }, (_, k) => ({ x: r * Math.cos((k * Math.PI) / 6), y: r * Math.sin((k * Math.PI) / 6) })));

/** Each way an atom, a bond or a part is dragged, by the page's own functions: `ids` by `by`. */
const DRAGS: Record<string, (p: Page, ids: number[], by: { x: number; y: number }) => void> = {
  "dragged alone": (p, [id], by) => p.st().moveAtom(id, place(p.model(), id).x + by.x, place(p.model(), id).y + by.y),
  "selected and dragged": (p, ids, by) => {
    p.st().setSel({ atoms: new Set(ids), bonds: new Set() });
    const mover = selectionMover(p.store, "drag");
    // (by way of other places: each the drag passes leaves nothing behind)
    for (const k of [0.25, 0.5, 0.75, 1]) mover.to(by.x * k, by.y * k);
    mover.settle();
  },
  "moved in a conversation": (p, ids, by) => p.st().moveDrawn(new Set(ids), by),
};

describe.each(["E", "Z"] as const)("(%s)-but-2-ene, its two H's drawn", (form) => {
  it("is what it is called, before anything is dragged", () => {
    expect([reads(butene(form), 1, 4), bySides(butene(form))]).toEqual([form, form]);
    expect(reads(imine(form), 1, 4)).toBe(form);
  });

  it.each(Object.entries(DRAGS).flatMap(([name, drag]) => (name === "dragged alone" ? [[2], [3]] : [[2], [3], [2, 3], [1, 2], [2, 3, 4], [1, 2, 3, 4]]).map((ids) => [name, ids, drag] as const)))(
    "%s, atoms %j: E or Z is what the carbons say, each H across from its carbon and as far off as before, one undo step",
    (_, ids, drag) => {
      let read = 0;
      for (const by of WAYS) {
        const p = page(butene(form));
        drag(p, ids, by);
        const m = p.model();
        if (inLine(m, [[2, 1], [3, 4]])) continue;
        read++;
        expect(reads(m, 1, 4), JSON.stringify(by)).toBe(bySides(m));
        expect(off(m, 2, 5) * off(m, 2, 1), JSON.stringify(by)).toBeLessThan(0);
        expect(off(m, 3, 6) * off(m, 3, 4), JSON.stringify(by)).toBeLessThan(0);
        expect([length(m, 2, 5), length(m, 3, 6)].map((l) => +l.toFixed(6))).toEqual([length(butene(form), 2, 5), length(butene(form), 3, 6)].map((l) => +l.toFixed(6)));
        p.doc.undo();
        expect(p.model().atoms).toEqual(butene(form).atoms);
      }
      expect(read).toBeGreaterThan(WAYS.length / 2);
    },
  );

  it("a deuterium or an H with a map number goes as an H does", () => {
    for (const h of [{ isotope: 2 }, { map: 6 }] as Partial<Atom>[]) {
      const p = page(butene(form, h));
      p.st().moveAtom(2, 0, 1);
      expect(reads(p.model(), 1, 4)).toBe(bySides(p.model()));
    }
  });

  it("ethanimine keeps its E or Z wherever its C or its N is dragged: its H is what says it", () => {
    let read = 0;
    for (const drag of Object.values(DRAGS))
      for (const ids of [[2], [3]])
        for (const by of WAYS) {
          const p = page(imine(form));
          drag(p, ids, by);
          if (inLine(p.model(), [[2, 1]])) continue;
          read++;
          expect(reads(p.model(), 1, 4), JSON.stringify([ids, by])).toBe(form);
          expect(length(p.model(), 3, 4)).toBeCloseTo(length(imine(form), 3, 4), 6);
        }
    expect(read).toBeGreaterThan(150);
  });

  it("the double bond dragged by itself: its H's with it, one undo step", () => {
    const p = page(butene(form));
    vi.stubGlobal("window", Object.assign(new EventTarget(), { setTimeout, clearTimeout }));
    const at = (type: string) => Object.assign(new Event(type), { clientX: 0.5, clientY: 0.8, altKey: false, metaKey: false, shiftKey: false }) as unknown as PointerEvent;
    let done = 0;
    dragBond(p.store, (x, y) => ({ x, y }), 12, { x: 0.5, y: 0 }, at("pointermove"), () => done++);
    window.dispatchEvent(at("pointerup"));
    const m = p.model();
    expect(done).toBe(1);
    expect(Math.abs(place(m, 2).y)).toBeGreaterThan(0.3);
    expect(place(m, 3).y).toBeCloseTo(place(m, 2).y, 9);
    expect(reads(m, 1, 4)).toBe(bySides(m));
    expect(off(m, 2, 5) * off(m, 2, 1)).toBeLessThan(0);
    p.doc.undo();
    expect(p.model().atoms).toEqual(butene(form).atoms);
  });
});

/** The atoms taken with `ids`, as a part is copied. */
const taken = (m: Model, ids: number[]) => {
  const p = page(m);
  p.st().setSel({ atoms: new Set(ids), bonds: new Set() });
  return partTaken(p.st())!.part.atoms.map((a) => a.id).sort((x, y) => x - y);
};

/** The angle at `end` from its double bond, to `inner`, round to `id`, in degrees: its sign the side of the bond. */
function offLine(m: Model, end: number, inner: number, id: number): number {
  const [e, i, x] = [place(m, end), place(m, inner), place(m, id)];
  const [ux, uy, vx, vy] = [i.x - e.x, i.y - e.y, x.x - e.x, x.y - e.y];
  return (Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI;
}

/** Penta-2,3-diene, both H's drawn on plain bonds, its axis said by the wedge to the methyl on the left. */
const pentadiene = (stereo: "up" | "down"): Model => ({
  atoms: [atom(1, "C", -0.5, 0.866), atom(2, "C", 0, 0), atom(3, "C", 1, 0), atom(4, "C", 2, 0), atom(5, "C", 2.5, 0.866), atom(6, "H", -0.4, -0.7), atom(7, "H", 2.4, -0.7)],
  bonds: [bond(11, 2, 1, { stereo }), bond(12, 2, 3, { order: 2 }), bond(13, 3, 4, { order: 2 }), bond(14, 4, 5), bond(15, 2, 6), bond(16, 4, 7)],
});
const axis = (m: Model) => [...readingOf(m).said.axes];

describe("an allene whose axis is said by a wedge at an end, an H on a plain bond at each", () => {
  it("its two drawings are two hands", () => {
    const [[[at, up]], [[, down]]] = [axis(pentadiene("up")), axis(pentadiene("down"))];
    expect([at, up]).toEqual(["2,4", -down]);
  });

  it.each(Object.entries(DRAGS).flatMap(([name, drag]) => (name === "dragged alone" ? [[2], [3], [4]] : [[2], [3], [4], [1, 2], [2, 3], [4, 5], [2, 3, 4], [1, 2, 3, 4, 5]]).map((ids) => [name, ids, drag] as const)))(
    "%s, atoms %j: each H across from its carbon, as long a bond as before, the hand as the carbons say it, one undo step",
    (_, ids, drag) => {
      const was = pentadiene("up");
      let read = 0;
      for (const by of WAYS) {
        const p = page(was);
        drag(p, ids, by);
        const m = p.model();
        const line = (end: number, group: number) => Math.min(Math.abs(offLine(m, end, 3, group)), 180 - Math.abs(offLine(m, end, 3, group)));
        if (line(2, 1) < 15 || line(4, 5) < 15) continue;
        read++;
        for (const [end, group, h] of [[2, 1, 6], [4, 5, 7]]) {
          expect(offLine(m, end, 3, h) * offLine(m, end, 3, group), JSON.stringify(by)).toBeLessThan(0);
          expect(length(m, end, h)).toBeCloseTo(length(was, end, h), 6);
        }
        // (read with no H drawn, what the two carbons and the wedge say)
        const bare = (x: Model): Model => ({ atoms: x.atoms.filter((a) => a.el !== "H"), bonds: x.bonds.filter((b) => b.id < 15) });
        expect(axis(bare(was)), JSON.stringify(by)).toHaveLength(1);
        expect(axis(m), JSON.stringify(by)).toEqual(axis(bare(m)));
        p.doc.undo();
        expect(p.model().atoms).toEqual(was.atoms);
      }
      expect(read).toBeGreaterThan(WAYS.length / 2);
    },
  );

  it("an H is copied with its end; one where the drawing says no axis stays", () => {
    expect(taken(pentadiene("up"), [1, 2, 3])).toContain(6);
    const plain: Model = { ...pentadiene("up"), bonds: pentadiene("up").bonds.map((b) => ({ ...b, stereo: undefined })) };
    expect(taken(plain, [1, 2, 3])).not.toContain(6);
    const p = page(plain);
    p.st().moveAtom(2, 0, 0.4);
    expect(place(p.model(), 6)).toEqual(place(plain, 6));
  });

  it("its methyl, wedged, dragged by itself goes where it is put, and nothing else", () => {
    const p = page(pentadiene("up"));
    p.st().moveAtom(1, -0.8, 0.6);
    expect(p.model().atoms).toEqual(pentadiene("up").atoms.map((a) => (a.id === 1 ? { ...a, x: -0.8, y: 0.6 } : a)));
  });
});

describe("what goes with a double bond's atoms, and what does not", () => {
  it("an H at a double bond drawn cis or trans is copied with its end: the copy of an imine without it would say neither", () => {
    expect(taken(imine("Z"), [1, 2, 3])).toEqual([1, 2, 3, 4]);
    expect(taken(butene("E"), [1, 2, 3, 4])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("an H where the double bond says nothing stays: one drawn either, one ending in CH2, one in a ring of six", () => {
    const either: Model = { ...butene("E"), bonds: butene("E").bonds.map((b) => (b.id === 12 ? { ...b, stereo: "either" as const } : b)) };
    const propene: Model = { atoms: butene("E").atoms.filter((a) => a.id !== 4 && a.id !== 6), bonds: butene("E").bonds.filter((b) => b.id !== 13 && b.id !== 15) };
    const ring: Model = {
      atoms: [...Array.from({ length: 6 }, (_, k) => atom(k + 1, "C", Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3))), atom(7, "H", 1.7, 0)],
      bonds: [...Array.from({ length: 6 }, (_, k) => bond(11 + k, k + 1, ((k + 1) % 6) + 1, k ? {} : { order: 2 })), bond(17, 1, 7)],
    };
    for (const [m, end, h] of [[either, 2, 5], [propene, 2, 5], [ring, 1, 7]] as const) {
      const p = page(m);
      p.st().moveAtom(end, place(m, end).x, place(m, end).y + 0.4);
      expect(place(p.model(), h)).toEqual(place(m, h));
      expect(taken(m, m.atoms.filter((a) => a.id !== h).map((a) => a.id))).not.toContain(h);
    }
  });

  it("the H itself, or a methyl, dragged goes where it is put, and nothing else", () => {
    for (const id of [5, 1]) {
      const p = page(butene("E"));
      p.st().moveAtom(id, -0.6, -0.9);
      expect(p.model().atoms).toEqual(butene("E").atoms.map((a) => (a.id === id ? { ...a, x: -0.6, y: -0.9 } : a)));
    }
  });
});
