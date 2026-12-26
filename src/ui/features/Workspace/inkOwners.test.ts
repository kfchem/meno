import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inkOwners, type Owner } from "../../../lib/chem/inkOwners";
import { layoutMolecule, type Atom as LAtom, type Bond as LBond, type Layout } from "../../../lib/chem/layout2d";
import { clustersOf, layoutByStructure, structureLayouts } from "../../../lib/chem/layoutStructures";
import { ACS_1996 } from "../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../utils/importers";
import { editorLayoutOptions, layoutAtomOf, layoutBonds } from "./layoutOptions";
import type { Atom, Bond } from "./store/types";

type M = { atoms: Atom[]; bonds: Bond[] };
const ZOOM = 40;
const opts = editorLayoutOptions(ACS_1996);
const L = 1.65;
const at = (id: number, x: number, y: number, more: Partial<Atom> = {}): Atom => ({ id, x: x * L, y: y * L, el: "C", ...more }) as Atom;
const bond = (id: number, a: number, b: number, more: Partial<Bond> = {}): Bond => ({ id, a, b, order: 1, ...more }) as Bond;

function laid(m: M): { atoms: LAtom[]; bonds: LBond[] } {
  const atoms = m.atoms.map((a) => layoutAtomOf(a));
  return { atoms, bonds: layoutBonds(m.bonds, new Map(atoms.map((a, i) => [a.id, i]))) };
}

/** Two ethanols near enough to be laid out together, the second on level 1: each level's part of the drawing, and whose each piece of it is. */
function onLevels() {
  const ethanol = (id: number, x: number) => [at(id, x, 0), at(id + 1, x + 0.87, 0.5), at(id + 2, x + 1.73, 0, { el: "O" })];
  const m: M = { atoms: [...ethanol(1, 0), ...ethanol(11, 1.9)], bonds: [bond(21, 1, 2), bond(22, 2, 3), bond(23, 11, 12), bond(24, 12, 13)] };
  const { atoms, bonds } = laid(m);
  const named = (id: number) => (id > 10 ? 11 : 1);
  const layout = layoutByStructure(atoms, bonds, opts, ZOOM, structureLayouts(), [], false, new Map([[11, 1], [12, 1], [13, 1]]));
  return [layout, ...layout.byLevel!.values()].map((l) => {
    const { lines, texts } = inkOwners(l, atoms, bonds, opts, named);
    return { lines: [...new Set(lines)], told: lines.length === l.lines.length && lines.length > 0, texts: [...new Set(texts.values())] };
  });
}

/** A drawing on the page and whose each piece of it is, each structure named by its lowest atom. */
function owners(m: M, over: Partial<typeof opts> = {}, whole = false) {
  const { atoms, bonds } = laid(m);
  const name = new Map(m.atoms.map((a) => [a.id, a.id]));
  for (let again = true; again; ) {
    again = false;
    for (const b of m.bonds) {
      const n = Math.min(name.get(b.a)!, name.get(b.b)!);
      if (b.hydrogen || (name.get(b.a) === n && name.get(b.b) === n)) continue;
      name.set(b.a, n);
      name.set(b.b, n);
      again = true;
    }
  }
  const using = { ...opts, ...over };
  // (`whole`: laid out as one piece, no parts of it said)
  const layout: Layout = whole ? layoutMolecule(atoms, bonds, using, ZOOM) : layoutByStructure(atoms, bonds, using, ZOOM, structureLayouts());
  return { atoms, bonds, layout, of: inkOwners(layout, atoms, bonds, using, (id) => name.get(id)!) };
}

/** The pieces of one owner, as text, in an order of their own. */
const taken = (xs: readonly unknown[], of: readonly Owner[], who: number) => xs.filter((_, i) => of[i] === who).map((x) => JSON.stringify(x)).sort();
const all = (xs: readonly unknown[]) => xs.map((x) => JSON.stringify(x)).sort();

const cholesterol = moleculesToEditorModel(readMoleculesFromText(readFileSync("src/samples/cholesterol.sdf", "utf8"), "sdf")).model;

/** Structures one after another in a row, each with ids of its own, `gap` apart. */
function row(parts: M[], gap: number): M {
  const out: M = { atoms: [], bonds: [] };
  let id = 1;
  let x = 0;
  for (const p of parts) {
    const xs = p.atoms.map((a) => a.x);
    const ids = new Map<number, number>();
    for (const a of p.atoms) {
      ids.set(a.id, id);
      out.atoms.push({ ...a, id: id++, x: a.x - Math.min(...xs) + x });
    }
    for (const b of p.bonds) out.bonds.push({ ...b, id: id++, a: ids.get(b.a)!, b: ids.get(b.b)! });
    x += Math.max(...xs) - Math.min(...xs) + gap;
  }
  return out;
}

describe("whose each piece of a drawing is", () => {
  it("is told of each level of the page by itself: a structure brought over another is its own there", () => {
    const [whole, under, over] = onLevels();
    expect(whole.lines).toEqual([1, 11]);
    expect(under).toMatchObject({ lines: [1], texts: [1] });
    expect(over).toMatchObject({ lines: [11], texts: [11] });
    for (const l of [whole, under, over]) expect(l.told).toBe(true);
  });

  it("is the structure it is drawn for, each laid out by itself or together with those beside it", () => {
    // (a name on the first, whose letters reach across: they are laid out together)
    const named = { ...cholesterol, atoms: cholesterol.atoms.map((a) => (a.el === "O" ? { ...a, el: "OTBS" } : a)) };
    for (const [m, together] of [
      [row([cholesterol, cholesterol], 6), 2],
      [row([cholesterol, named], 0.4), 1],
    ] as const) {
      const { atoms, bonds, layout, of } = owners(m);
      expect(clustersOf(atoms, bonds)).toHaveLength(together);
      const n = cholesterol.atoms.length;
      const second = atoms[n].id;
      for (const [who, from] of [[atoms[0].id, 0], [second, n]] as const) {
        const its = atoms.slice(from, from + n);
        const theirs = bonds.filter((b) => b.a1 >= from && b.a1 < from + n).map((b) => ({ ...b, a1: b.a1 - from, a2: b.a2 - from }));
        const alone = layoutMolecule(its, theirs, opts, ZOOM);
        expect(taken(layout.lines, of.lines, who)).toEqual(all(alone.lines));
        expect(taken(layout.polys, of.polys, who)).toEqual(all(alone.polys));
        expect(taken(layout.fills, of.fills, who)).toEqual(all(alone.fills));
        expect(layout.texts.filter((t) => of.texts.get(t) === who).map((t) => t.text).sort()).toEqual(alone.texts.map((t) => t.text).sort());
      }
    }
  });

  it("is told of two structures that cross, one broken where it passes behind the other", () => {
    // (the first from the lower left to the upper right, the second across it, behind)
    const m: M = { atoms: [at(1, 0, 0, { z: 1 }), at(2, 1, 1, { z: 1 }), at(3, 0, 1, { z: -1 }), at(4, 1, 0, { z: -1 })], bonds: [bond(10, 1, 2), bond(11, 3, 4)] };
    const { layout, of } = owners(m);
    const rising = (p: readonly { x: number; y: number }[]) => {
      const [a, b] = [p.reduce((s, q) => (q.x < s.x ? q : s)), p.reduce((s, q) => (q.x > s.x ? q : s))];
      return b.y > a.y;
    };
    const drawn = [
      ...layout.lines.map((l, i) => ({ up: rising([{ x: l.x1, y: l.y1 }, { x: l.x2, y: l.y2 }]), who: of.lines[i] })),
      ...layout.polys.map((p, i) => ({ up: rising(p.points), who: of.polys[i] })),
    ];
    expect(drawn.length).toBeGreaterThanOrEqual(3);
    for (const d of drawn) expect(d.who).toBe(d.up ? 1 : 3);
  });

  it("is both structures' for a hydrogen bond from one to another, and a filled ring's or a highlight's the one it lies behind", () => {
    const ring = [0, 1, 2, 3, 4, 5].map((k) => at(k + 1, Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)));
    const m: M = {
      atoms: [...ring, at(7, 2, 0, { el: "O" }), at(8, 3, 0, { el: "O", highlight: "#ffe08a" })],
      bonds: [...ring.map((_, k) => bond(20 + k, k + 1, ((k + 1) % 6) + 1)), bond(30, 1, 7), bond(31, 7, 8, { hydrogen: true })],
    };
    const { layout, of } = owners(m, { ringFills: { "1-2-3-4-5-6": "#cde" } });
    const joining = [...layout.lines.flatMap((_, i) => (Array.isArray(of.lines[i]) ? [of.lines[i]] : [])), ...layout.polys.flatMap((_, i) => (Array.isArray(of.polys[i]) ? [of.polys[i]] : []))];
    expect(joining.length).toBeGreaterThan(0);
    for (const o of joining) expect([...(o as [number, number])].sort()).toEqual([1, 8]);
    expect(layout.under).toHaveLength(2);
    expect(of.under).toEqual([1, 8]);
  });

  it.each([0, 1])("is told in a drawing laid out whole, for a bracket round a part of one of its two structures (%i)", (which) => {
    const m = row([cholesterol, cholesterol], 6);
    const k = 3 + which * cholesterol.atoms.length;
    m.atoms[k] = { ...m.atoms[k], sgroups: [{ id: 1, kind: "generic", label: "" }] } as unknown as Atom;
    const { atoms, layout, of } = owners(m, {}, true);
    expect(layout.parts).toBeUndefined();
    const n = cholesterol.atoms.length;
    const middle = (Math.max(...atoms.slice(0, n).map((a) => a.x)) + Math.min(...atoms.slice(n).map((a) => a.x))) / 2;
    layout.lines.forEach((l, i) => expect(of.lines[i]).toBe((l.x1 + l.x2) / 2 < middle ? atoms[0].id : atoms[n].id));
    layout.polys.forEach((p, i) => expect(of.polys[i]).toBe(p.points[0].x < middle ? atoms[0].id : atoms[n].id));
    expect(of.lines).toHaveLength((layout as Layout).lines.length);
  });

  it("is told of two structures laid out as one part, a bracket round a part of each", () => {
    const m = row([cholesterol, cholesterol], 6);
    const n = cholesterol.atoms.length;
    for (const k of [3, 3 + n]) m.atoms[k] = { ...m.atoms[k], sgroups: [{ id: k, kind: "generic", label: "" }] } as unknown as Atom;
    const { atoms, layout, of } = owners(m);
    expect(layout.parts).toHaveLength(1);
    const middle = (Math.max(...atoms.slice(0, n).map((a) => a.x)) + Math.min(...atoms.slice(n).map((a) => a.x))) / 2;
    layout.lines.forEach((l, i) => expect(of.lines[i]).toBe((l.x1 + l.x2) / 2 < middle ? atoms[0].id : atoms[n].id));
    layout.polys.forEach((p, i) => expect(of.polys[i]).toBe(p.points[0].x < middle ? atoms[0].id : atoms[n].id));
    expect([of.lines.length, of.polys.length]).toEqual([layout.lines.length, layout.polys.length]);
  });
});
