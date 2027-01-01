import { describe, expect, it } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from ".";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { newBondFrom } from "../utils/geometry";

function drawing() {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return { doc, st: () => store.getState() };
}

describe("one bond out of an atom, where there is room (a click with Option or Alt held, a double-click)", () => {
  it("goes toward the pointer from a lone atom, a bond long, as one undo step", () => {
    const { doc, st } = drawing();
    const a = st().addAtom(0, 0, "C");
    const before = doc.history().undoDepth;
    const b = st().bondOut(a, { x: 0, y: 5 })!;
    const atom = st().model.atoms.find((x) => x.id === b)!;
    expect(atom.x).toBeCloseTo(0, 6);
    expect(atom.y).toBeCloseTo(NOMINAL_BOND_LENGTH, 6);
    expect(st().model.bonds).toHaveLength(1);
    // (a carbon, by a single bond)
    expect(atom.el).toBe("C");
    expect(st().model.bonds[0]).toMatchObject({ order: 1 });
    expect(doc.history().undoDepth).toBe(before + 1);
    doc.undo();
    expect(st().model.atoms).toHaveLength(1);
  });

  it("draws the bond of the order asked, new atom or closing onto one", () => {
    const { st } = drawing();
    const a = st().addAtom(0, 0, "C");
    const b = st().bondOut(a, { x: 0, y: 5 }, 2)!;
    expect(st().model.bonds[0]).toMatchObject({ order: 2 });
    // (and out of that atom, a chain: the next bond a triple one)
    st().bondOut(b, { x: 0, y: 50 }, 3);
    expect(st().model.bonds).toHaveLength(2);
    expect(st().model.bonds[1]).toMatchObject({ order: 3 });
  });

  it("closes onto an atom near its end with the order asked", () => {
    const { st } = drawing();
    const a = st().addAtom(0, 0, "C");
    const there = st().addAtom(0.1 * NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH, "N");
    expect(st().bondOut(a, { x: 0, y: 5 }, 3)).toBe(there);
    expect(st().model.bonds[0]).toMatchObject({ order: 3 });
  });

  it("closes onto an atom standing near where it would end - the bond alone, one undo step, that atom's id - and is nothing for an atom not there", () => {
    const { doc, st } = drawing();
    const a = st().addAtom(0, 0, "C");
    // (a tenth of a bond off its end: too far to be steered around, near enough to close onto)
    const there = st().addAtom(0.1 * NOMINAL_BOND_LENGTH, NOMINAL_BOND_LENGTH, "N");
    const before = doc.history().undoDepth;
    expect(st().bondOut(a, { x: 0, y: 5 })).toBe(there);
    expect(st().model.atoms).toHaveLength(2);
    expect(st().model.bonds).toHaveLength(1);
    expect(st().model.bonds[0]).toMatchObject({ order: 1 });
    expect([st().model.bonds[0].a, st().model.bonds[0].b].sort()).toEqual([a, there].sort());
    expect(doc.history().undoDepth).toBe(before + 1);
    expect(st().bondOut(9999, { x: 0, y: 5 })).toBeNull();
    expect(doc.history().undoDepth).toBe(before + 1);
  });

  it("goes on a chain at 120 degrees from the bond before it, wherever the pointer is", () => {
    const atoms = [
      { id: 1, x: 0, y: 0 },
      { id: 2, x: NOMINAL_BOND_LENGTH, y: 0 },
    ];
    const end = newBondFrom(atoms, [{ a: 1, b: 2 }], 2, { x: -10, y: -10 }, NOMINAL_BOND_LENGTH)!;
    const angle = (Math.atan2(end.y - 0, end.x - NOMINAL_BOND_LENGTH) * 180) / Math.PI;
    expect(Math.abs(Math.abs(angle) - 60)).toBeLessThan(1e-6);
    expect(Math.hypot(end.x - NOMINAL_BOND_LENGTH, end.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 6);
  });

  it("goes straight on from an atom drawn straight through once it has it, and round the corner from any other", () => {
    // (the end atom, its charge and its bond; the new bond's order; the angle between the two - sulfur dioxide's S keeps a lone pair)
    const ends: [string, number, 1 | 2 | 3, 1 | 2 | 3, number][] = [
      ["C", 0, 3, 1, 180], ["N", 1, 3, 1, 180], ["C", 0, 1, 3, 180], ["C", 0, 2, 2, 180], ["N", 1, 2, 2, 180], ["Au", 0, 1, 1, 180],
      ["C", 0, 1, 1, 120], ["C", 0, 2, 1, 120], ["C", 0, 1, 2, 120], ["S", 0, 2, 2, 120], ["N", 0, 2, 1, 120],
    ];
    for (const [el, charge, has, order, corner] of ends) {
      for (const turn of [0, 25, 210]) {
        const { st } = drawing();
        const t = (turn * Math.PI) / 180;
        const [a, b] = [st().addAtom(0, 0, "C"), st().addAtom(NOMINAL_BOND_LENGTH * Math.cos(t), NOMINAL_BOND_LENGTH * Math.sin(t), el)];
        st().addBond(a, b, has);
        if (charge) st().stepCharge(b, charge as 1 | -1);
        const [from, base, end] = [a, b, st().bondOut(b, { x: 3, y: 4 }, order)!].map((id) => st().model.atoms.find((x) => x.id === id)!);
        const between = (Math.atan2(from.y - base.y, from.x - base.x) - Math.atan2(end.y - base.y, end.x - base.x)) * (180 / Math.PI);
        expect(Math.abs(((between + 540) % 360) - 180), `${has} ${el} ${order}, turned ${turn}`).toBeCloseTo(corner, 6);
        expect(Math.hypot(end.x - base.x, end.y - base.y)).toBeCloseTo(NOMINAL_BOND_LENGTH, 6);
      }
    }
  });

  it("out of an atom of a ring, goes into the room outside the rings, on its bisector, wherever the pointer is", () => {
    const { st } = drawing();
    const L = NOMINAL_BOND_LENGTH;
    // a regular eight-ring turned 13 degrees, and a three-ring fused on its bond 0-1, outside
    const r = L / (2 * Math.sin(Math.PI / 8));
    const ids = Array.from({ length: 8 }, (_, k) => {
      const t = ((13 + 45 * k) * Math.PI) / 180;
      return st().addAtom(r * Math.cos(t), r * Math.sin(t), "C");
    });
    ids.forEach((id, k) => st().addBond(id, ids[(k + 1) % 8]));
    const at = (id: number) => st().model.atoms.find((a) => a.id === id)!;
    const [a, x] = [at(ids[0]), at(ids[1])];
    const m = { x: (a.x + x.x) / 2, y: (a.y + x.y) / 2 };
    const out = Math.atan2(m.y, m.x);
    const n = st().addAtom(m.x + ((Math.sqrt(3) / 2) * L * Math.cos(out)), m.y + ((Math.sqrt(3) / 2) * L * Math.sin(out)), "N");
    st().addBond(ids[0], n);
    st().addBond(ids[1], n);
    const dir = (p: { x: number; y: number }, q: { x: number; y: number }) => (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI;
    const off = (p: number, q: number) => Math.abs(((((p - q) % 360) + 540) % 360) - 180);
    // (at the ring's atom: the bisector of the room between its bond round the eight-ring and its bond to N - 165 degrees wide)
    const h = at(st().bondOut(ids[0], { x: 0, y: 0 })!);
    const toN = dir(a, at(n));
    const to8 = dir(a, at(ids[7]));
    const room = (((toN - to8) % 360) + 360) % 360;
    expect(room).toBeCloseTo(165, 6);
    expect(off(dir(a, h), to8 + room / 2)).toBeLessThan(1e-6);
    expect(Math.hypot(h.x - a.x, h.y - a.y)).toBeCloseTo(L, 6);
    // (at N: straight out from the fused bond)
    const g = at(st().bondOut(n, { x: 0, y: 0 })!);
    expect(off(dir(at(n), g), (out * 180) / Math.PI)).toBeLessThan(1e-6);
  });

  it("puts a group on an atom of a ring outside it, never into it, the pointer inside", () => {
    const { st } = drawing();
    const L = NOMINAL_BOND_LENGTH;
    const ids = Array.from({ length: 6 }, (_, k) => st().addAtom(L * Math.cos((k * Math.PI) / 3), L * Math.sin((k * Math.PI) / 3), "C"));
    ids.forEach((id, k) => st().addBond(id, ids[(k + 1) % 6]));
    const id = st().bondOut(ids[0], { x: 0, y: 0 })!;
    const b = st().model.atoms.find((a) => a.id === id)!;
    expect(b.x).toBeCloseTo(2 * L, 6);
    expect(b.y).toBeCloseTo(0, 6);
  });

  it("steers clear of an atom standing where it would end, as a double-click's bond does", () => {
    const { st } = drawing();
    const a = st().addAtom(0, 0, "C");
    const there = st().addAtom(0, NOMINAL_BOND_LENGTH, "O");
    const b = st().bondOut(a, { x: 0, y: 5 })!;
    expect(b).not.toBe(there);
    const atom = st().model.atoms.find((x) => x.id === b)!;
    expect(Math.hypot(atom.x, atom.y - NOMINAL_BOND_LENGTH)).toBeGreaterThan(NOMINAL_BOND_LENGTH * 0.3);
  });
});
