import { describe, expect, it } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { inPieces, roomFor, selectedParts, selectionShadeOf, type ShadedPart } from "./selectionParts";
import { BAND_OF_DISC, DISC_OF_BOND, END_OF_DISC } from "./selectionShade";

const propane = {
  atoms: [
    { id: 1, x: -1.3, y: -0.4, el: "C" },
    { id: 2, x: 0, y: 0.35, el: "C" },
    { id: 3, x: 1.3, y: -0.4, el: "C" },
  ],
  bonds: [
    { id: 4, a: 1, b: 2, order: 1 },
    { id: 5, a: 2, b: 3, order: 1 },
  ],
} as unknown as Parameters<typeof selectedParts>[0];

describe("the selection's shading", () => {
  it("is a disc under each atom selected and a band under each bond, where they stand", () => {
    const parts = selectedParts(propane, new Set([1, 2]), new Set([4]));
    expect([...parts.keys()]).toEqual(["a1", "a2", "b4"]);
    expect(parts.get("a2")).toEqual({ atom: { x: 0, y: 0.35 } });
    expect(parts.get("b4")).toEqual({ bond: { p: { x: -1.3, y: -0.4 }, q: { x: 0, y: 0.35 } } });
    // (an atom or a bond the drawing no longer has: nothing)
    expect([...selectedParts(propane, new Set([9]), new Set([8])).keys()]).toEqual([]);
  });

  // (an η3-allyl on a metal, its chain bent by `bend` at its middle carbon, 0 straight; its bond to the metal selected)
  const allyl = (bend: number, length = L) => {
    const at = (way: number) => ({ x: length * Math.cos(way), y: length * Math.sin(way) });
    const model = {
      atoms: [
        { id: 1, ...at(Math.PI / 2 - bend / 2), el: "C" },
        { id: 2, x: 0, y: 0, el: "C" },
        { id: 3, ...at(-Math.PI / 2 + bend / 2), el: "C" },
        { id: 4, x: 2 * L, y: 0, el: "Pd" },
        { id: 5, x: 0.3, y: 0, el: "*" },
      ],
      bonds: [
        { id: 6, a: 1, b: 2, order: 1 },
        { id: 7, a: 2, b: 3, order: 1 },
        { id: 8, a: 4, b: 5, order: 1, endpoints: [1, 2, 3], attach: "all" },
      ],
    } as unknown as Parameters<typeof selectedParts>[0];
    return [...selectedParts(model, new Set(), new Set([8]))].flatMap(([k, p]) => (k.startsWith("b8~") ? [p.bond!] : []));
  };

  it("lies along an allyl's curve in four pieces end to end, however its chain is bent", () => {
    for (const bend of [Math.PI / 3, Math.PI / 6, 0.01]) {
      const pieces = allyl(bend);
      expect(pieces).toHaveLength(4);
      for (let k = 1; k < 4; k++) expect(pieces[k].p).toEqual(pieces[k - 1].q);
    }
  });

  it("and along one drawn straight, its curve two pieces, or with its three atoms at one place, one: each between two points there are", () => {
    for (const [pieces, count] of [[allyl(0), 2], [allyl(0, 0), 1]] as const) {
      expect(pieces).toHaveLength(count);
      for (const { p, q } of pieces) for (const v of [p.x, p.y, q.x, q.y]) expect(Number.isFinite(v)).toBe(true);
    }
    expect(allyl(0)[0].p.y).toBeCloseTo(-allyl(0)[1].q.y, 9);
  });

  it("takes a curve's pieces from its own points, never between two of them", () => {
    const points = (n: number) => Array.from({ length: n }, (_, i) => i);
    expect(inPieces(points(17), 4)).toEqual([[1, [0, 4]], [2, [4, 8]], [3, [8, 12]], [4, [12, 16]]]);
    for (let n = 0; n < 20; n++) {
      const pieces = inPieces(points(n), 4).map(([, piece]) => piece);
      expect(pieces.flat().every((i) => points(n).includes(i)), `${n} points`).toBe(true);
      // (end to end, from the first to the last)
      if (n > 1) expect([pieces[0][0], pieces[pieces.length - 1][1]]).toEqual([0, n - 1]);
      for (let k = 1; k < pieces.length; k++) expect(pieces[k][0]).toBe(pieces[k - 1][1]);
    }
  });

  it("is drawn as instances of two meshes, made again only as a selection outgrows them", () => {
    expect(roomFor(0)).toBe(64);
    expect(roomFor(64)).toBe(64);
    expect(roomFor(65)).toBe(128);
    // (a thousand records of cholesterol selected whole: its 28 000 atoms and 31 000 bonds in two meshes)
    expect(roomFor(28_000)).toBe(32_768);
    expect(roomFor(31_000)).toBe(32_768);
  });
});

type P = { x: number; y: number };
/** The disc under an atom, the band under a bond, and a bond's round end, as SelectionShade2D draws them: their sizes. */
const R = DISC_OF_BOND * L;
const BAND = R * BAND_OF_DISC;
const END = R * END_OF_DISC;

/** Whether `v` is under the band from `p` to `q`: along it, from atom to atom, and no further than half its width off it. */
function underBand(v: P, p: P, q: P): boolean {
  const len = Math.hypot(q.x - p.x, q.y - p.y);
  const s = ((v.x - p.x) * (q.x - p.x) + (v.y - p.y) * (q.y - p.y)) / len;
  const n = Math.abs(-(v.x - p.x) * (q.y - p.y) + (v.y - p.y) * (q.x - p.x)) / len;
  return s >= 0 && s <= len && n <= BAND / 2;
}
/** Whether `v` is under any of `parts`, as drawn. */
function under(v: P, parts: Map<string, ShadedPart>): boolean {
  for (const e of parts.values()) {
    if (e.atom && Math.hypot(v.x - e.atom.x, v.y - e.atom.y) <= R) return true;
    if (e.end && Math.hypot(v.x - e.end.x, v.y - e.end.y) <= END) return true;
    if (e.bond && underBand(v, e.bond.p, e.bond.q)) return true;
  }
  return false;
}

describe("a bond selected without its atoms", () => {
  it("is shaded by the band any bond has, ending round at each atom not selected: one end where several such bonds meet", () => {
    expect([...selectedParts(propane, new Set(), new Set([4])).entries()]).toEqual([
      ["b4", { bond: { p: { x: -1.3, y: -0.4 }, q: { x: 0, y: 0.35 } } }],
      ["e1", { end: { x: -1.3, y: -0.4 } }],
      ["e2", { end: { x: 0, y: 0.35 } }],
    ]);
    expect([...selectedParts(propane, new Set(), new Set([4, 5])).keys()]).toEqual(["b4", "e1", "e2", "b5", "e3"]);
    // (with one of its atoms: that one's disc, the other end round; with both, as it always was)
    expect([...selectedParts(propane, new Set([1]), new Set([4])).keys()]).toEqual(["a1", "b4", "e2"]);
    expect([...selectedParts(propane, new Set([1, 2]), new Set([4])).keys()]).toEqual(["a1", "a2", "b4"]);
    // (its end a disc as wide as its band)
    expect(2 * END).toBeCloseTo(BAND, 12);
  });

  it("is shaded where the band alone is - as wide, as long - but past each end, where it is round, not square", () => {
    const parts = selectedParts(propane, new Set(), new Set([4]));
    const band = new Map([...parts].filter(([k]) => k.startsWith("b")));
    const p = { x: -1.3, y: -0.4 };
    const q = { x: 0, y: 0.35 };
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    const u = { x: (q.x - p.x) / len, y: (q.y - p.y) / len };
    const n = { x: -u.y, y: u.x };
    const at = (s: number, off: number) => ({ x: p.x + u.x * s + n.x * off, y: p.y + u.y * s + n.y * off });
    // (from end to end, across and a little beyond: under it exactly where under the band, away from its two ends)
    for (let s = -BAND; s <= len + BAND; s += len / 40) {
      for (let off = -BAND; off <= BAND; off += BAND / 20) {
        const v = at(s, off);
        const nearEnd = Math.hypot(v.x - p.x, v.y - p.y) <= END + 1e-9 || Math.hypot(v.x - q.x, v.y - q.y) <= END + 1e-9;
        if (!nearEnd) expect(under(v, parts)).toBe(underBand(v, p, q));
        else expect(under(v, parts)).toBe(true);
      }
    }
    // (its width the band's)
    expect(under(at(len / 2, BAND / 2 - 1e-6), parts) && !under(at(len / 2, BAND / 2 + 1e-6), parts)).toBe(true);
    // (past its end: on its line, shaded; where the band's corner would be, not)
    expect(under(at(-0.9 * END, 0), parts)).toBe(true);
    expect(under(at(-0.9 * END, 0), band)).toBe(false);
    expect(under(at(-0.75 * END, 0.75 * END), parts)).toBe(false);
    expect(under(at(len + 0.75 * END, -0.75 * END), parts)).toBe(false);
  });

  it("over a wedge, is shaded as over any bond: the one width all along it, as before", () => {
    const wedged = { ...propane, bonds: [{ id: 4, a: 1, b: 2, order: 1, stereo: "up" }, propane.bonds[1]] } as unknown as Parameters<typeof selectedParts>[0];
    expect(selectedParts(wedged, new Set(), new Set([4]))).toEqual(selectedParts(propane, new Set(), new Set([4])));
    expect(selectedParts(wedged, new Set([1, 2]), new Set([4]))).toEqual(selectedParts(propane, new Set([1, 2]), new Set([4])));
  });
});

describe("the shading of a structure on its way out of the page", () => {
  it("is each part as small as its atom is drawn (a share of its size), and whole where the atom is at its size", () => {
    const parts = selectedParts(propane, new Set([1, 2]), new Set([4, 5]), new Map([[1, 0.5], [2, 0.5], [3, 0.5]]));
    expect(parts.get("a1")).toMatchObject({ k: 0.5 });
    expect(parts.get("b4")).toMatchObject({ k: 0.5 });
    // (the round end of a bond at an atom not selected is as small as its atom)
    expect(parts.get("e3")).toMatchObject({ end: { x: 1.3, y: -0.4 }, k: 0.5 });
    const whole = selectedParts(propane, new Set([1, 2]), new Set([4]), new Map([[1, 1]]));
    expect(whole.get("a1")).toEqual({ atom: { x: -1.3, y: -0.4 } });
    expect(selectedParts(propane, new Set([1]), new Set())).toEqual(selectedParts(propane, new Set([1]), new Set(), new Map()));
  });
});

describe("the shading of a structure on its way into view", () => {
  it("is each part as small as its atom is drawn, from the first frame: none of it at its whole size around a small structure", () => {
    const parts = selectedParts(propane, new Set([1, 2, 3]), new Set([4, 5]), new Map([[1, 0.05], [2, 0.05], [3, 0.05]]));
    for (const key of ["a1", "a2", "a3", "b4", "b5"]) expect(parts.get(key)).toMatchObject({ k: 0.05 });
    // (and not one that has left the page: it fades when let go, as any part does)
    for (const p of parts.values()) expect(p.left).toBeUndefined();
  });
  it("marks the parts of a structure that has left the page, and only those: gone with it when it is", () => {
    const parts = selectedParts(propane, new Set([1, 2, 3]), new Set([4]), new Map([[1, 0.4], [2, 0.4], [3, 0.6]]), new Set([1, 2]));
    expect(parts.get("a1")).toMatchObject({ k: 0.4, left: true });
    expect(parts.get("b4")).toMatchObject({ k: 0.4, left: true });
    expect(parts.get("a3")).toEqual({ atom: { x: 1.3, y: -0.4 }, k: 0.6, strength: Math.sqrt(0.6) });
  });
  it("is each part as strong as its structure is drawn: by its size, the one rule for all of it - none while it is held for its letters", () => {
    const parts = selectedParts(propane, new Set([1, 2, 3]), new Set([4, 5]), new Map([[1, 0.25], [2, 0.25], [3, 0.25]]));
    for (const key of ["a1", "a2", "a3", "b4", "b5"]) expect(parts.get(key)).toMatchObject({ k: 0.25, strength: 0.5 });
    const held = selectedParts(propane, new Set([1, 2, 3]), new Set([4, 5]), new Map([[1, 0.05], [2, 0.05], [3, 0.05]]), undefined, new Set([1, 2, 3]));
    for (const key of ["a1", "a2", "a3", "b4", "b5"]) expect(held.get(key)).toMatchObject({ k: 0.05, strength: 0 });
    // (at its size: as it always was)
    for (const p of selectedParts(propane, new Set([1, 2, 3]), new Set([4, 5])).values()) expect(p.strength).toBeUndefined();
  });
});

describe("what the selection's shading is drawn of, while a structure comes into view or leaves", () => {
  const sel = { atoms: new Set([1, 2, 3]), bonds: new Set([4, 5]) };
  const drawnAt = propane.atoms.map((a) => ({ id: a.id, x: a.x * 0.05, y: a.y * 0.05 }));
  it("gives the shading the size each atom of a structure coming into view is drawn at, from its first frame", () => {
    const growing = new Map([[1, 0.05], [2, 0.05], [3, 0.05]]);
    const out = selectionShadeOf(propane, sel, { atoms: drawnAt, growing, leaving: new Set() }, []);
    expect(out.sizes).toBe(growing);
    expect(out.gone).toBeUndefined();
    expect(selectedParts(out.shown, out.atoms, out.bonds, out.sizes, out.gone).get("a1")).toMatchObject({ k: 0.05 });
  });
  it("gives none where nothing is on its way: the shading as it always was", () => {
    const out = selectionShadeOf(propane, sel, { atoms: drawnAt, growing: new Map(), leaving: new Set() }, []);
    expect(out).toEqual({ shown: propane, atoms: sel.atoms, bonds: sel.bonds, sizes: undefined, gone: undefined });
  });
  it("takes in what was selected of a structure that left, where it is drawn, its parts marked as gone with it", () => {
    const left = { atoms: [{ id: 8, x: 5, y: 0 }, { id: 9, x: 6.3, y: 0.75 }], bonds: [{ id: 7, a: 8, b: 9, order: 1 }], at: 0, from: 1, selected: { atoms: [8, 9], bonds: [7] } } as never;
    const drawn = { atoms: [...drawnAt, { id: 8, x: 5.5, y: 0.3 }, { id: 9, x: 5.8, y: 0.45 }], growing: new Map([[8, 0.4], [9, 0.4]]), leaving: new Set([8, 9]) };
    const out = selectionShadeOf({ atoms: [], bonds: [] } as never, { atoms: new Set(), bonds: new Set() }, drawn, [left]);
    expect([...out.atoms]).toEqual([8, 9]);
    expect(out.shown.atoms.map((a) => [a.id, a.x])).toEqual([[8, 5.5], [9, 5.8]]);
    const parts = selectedParts(out.shown, out.atoms, out.bonds, out.sizes, out.gone);
    expect(parts.get("a8")).toMatchObject({ k: 0.4, left: true });
    expect(parts.get("b7")).toMatchObject({ k: 0.4, left: true });
  });
});
