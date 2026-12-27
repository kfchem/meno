// An unwedged bold bond from a stereocentre to an end group, read as the solid wedge it stands for - on the terms an unwedged hashed line
// is read as the hashed wedge it stands for (lib/chem/perception/stereo/from2d `linesRead`) - each drawing made here, its R or S worked
// out by hand from the wedge it stands for.
import { describe, expect, it } from "vitest";
import { cipLabels } from "../chem/cip";
import { identity } from "../chem/identity";
import { compared, saidOf } from "../chem/perception/stereo/compare";
import { BOLD_BETWEEN, BOLD_RING, BOLD_TWO, HASHED_RING, linesOpen } from "../chem/perception/stereo/from2d";
import { readStereo, unreadWhy, unsureStereo, type DrawnAtom, type DrawnBond } from "./drawn";
import type { IdentityInput } from "../chem/identity";
import { haworth } from "./testdata/projections";

type Look = "bold" | "hashed" | "up" | "down" | "plain";
type Group = { el: string; hs: number; at: number; look: Look; more?: { el: string; hs: number }[] };

/**
 * A cyclohexan-1-one drawn flat: its ring atoms 0..5 (0 the C=O's C at the top, 1 to its right, then on round), its O atom 6 up from atom
 * 0, and on atom 1 the groups given - each at an angle in degrees from atom 1, drawn as `look` (a wedge narrow at atom 1), its `more`
 * atoms a chain on from it.
 */
function ketone(groups: Group[], hs1 = 1): { atoms: DrawnAtom[]; bonds: DrawnBond[] } {
  const ring = [90, 30, -30, -90, -150, 150].map((d) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180) }));
  const atoms: DrawnAtom[] = ring.map((p, k) => ({ ...p, el: "C", hs: k === 0 ? 0 : k === 1 ? hs1 : 2 }));
  const bonds: DrawnBond[] = ring.map((_, k) => ({ a: k, b: (k + 1) % 6, order: 1 }));
  atoms.push({ x: 0, y: 2, el: "O", hs: 0 });
  bonds.push({ a: 0, b: 6, order: 2 });
  for (const g of groups) {
    const t = (g.at * Math.PI) / 180;
    const p = { x: atoms[1].x + Math.cos(t), y: atoms[1].y + Math.sin(t) };
    atoms.push({ ...p, el: g.el, hs: g.hs });
    const at = atoms.length - 1;
    const b: DrawnBond = { a: 1, b: at, order: 1 };
    if (g.look === "bold") b.bold = true;
    if (g.look === "hashed") b.hashed = true;
    if (g.look === "up" || g.look === "down") b.wedge = { narrow: 1, stereo: g.look };
    bonds.push(b);
    let prev = at;
    (g.more ?? []).forEach((m, k) => {
      atoms.push({ x: p.x + Math.cos(t) * (k + 1), y: p.y + Math.sin(t) * (k + 1) + (k % 2 ? 0 : 0.5), el: m.el, hs: m.hs });
      bonds.push({ a: prev, b: atoms.length - 1, order: 1 });
      prev = atoms.length - 1;
    });
  }
  return { atoms, bonds };
}

/** A drawing, its configurations as ./drawn reads them, as identity's input. */
function inputOf(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): IdentityInput {
  const stereo = readStereo(d.atoms, d.bonds);
  return {
    atoms: d.atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(stereo.tetra.get(i) ? { tetra: stereo.tetra.get(i)! } : {}) })),
    bonds: d.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  };
}

/** The R or S of atom `c` as the drawing is read (./drawn `readStereo`, the page's reading), by the CIP; none where none is read. */
function rs(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, c = 1): string | undefined {
  const input = inputOf(d);
  const r = cipLabels(input, { centres: [c], bonds: [], axes: [], cumulated: [] }).centres.get(c);
  return r && "label" in r ? r.label : undefined;
}

/** The drawing with each bold or hashed line at atom `c` made the wedge it stands for, narrow at `c`. */
const asWedges = (d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, c = 1) => ({
  atoms: d.atoms,
  bonds: d.bonds.map((b): DrawnBond => {
    if ((b.a !== c && b.b !== c) || !(b.bold || b.hashed)) return b;
    return { a: b.a, b: b.b, order: b.order, wedge: { narrow: c, stereo: b.bold ? "up" : "down" } };
  }),
});

/** No difference between what two drawings of one structure state (perception/stereo/compare `compared`). */
const sameReading = (p: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, q: { atoms: DrawnAtom[]; bonds: DrawnBond[] }) => {
  const ids = p.atoms.map((_, i) => i + 1);
  const said = (d: typeof p) => saidOf(d.atoms, d.bonds, ids, () => false, readStereo(d.atoms, d.bonds));
  return compared(said(p), said(q));
};

describe("an unwedged bold bond out of a ring carbon to an end group, read as the solid wedge it stands for", () => {
  // (2-methylcyclohexan-1-one's C2: C1 (O,O,C) > C3 (C,H,H) > CH3 > H. Seen from the front, C1 at 150 degrees, C3 at 270, the methyl at 30:
  //  C1 -> C3 -> CH3 runs anticlockwise. The methyl toward the viewer leaves the H behind: S. The methyl behind: R)
  it("a bold methyl: S, as a solid wedge to it; a hashed wedge to it: R - the two configurations", () => {
    const bold = ketone([{ el: "C", hs: 3, at: 30, look: "bold" }]);
    expect(rs(bold)).toBe("S");
    expect(rs(ketone([{ el: "C", hs: 3, at: 30, look: "up" }]))).toBe("S");
    expect(rs(ketone([{ el: "C", hs: 3, at: 30, look: "down" }]))).toBe("R");
    expect(sameReading(bold, asWedges(bold))).toEqual([]);
  });

  it("drawn on the other side of the ring atom - the same bold methyl, the mirror picture: R", () => {
    // (the ring turned over in the page: the methyl's angle mirrored about the line through C2 and the ring's middle, 30 degrees)
    const mirrored = ketone([{ el: "C", hs: 3, at: 30, look: "bold" }]);
    const flipped = { atoms: mirrored.atoms.map((a) => ({ ...a, x: -a.x })), bonds: mirrored.bonds };
    expect(rs(flipped)).toBe("R");
  });

  it("a hashed line to an OH, as before: 2-hydroxycyclohexan-1-one's C2, OH > C1 > C3, the H toward the viewer: R", () => {
    // (OH at 30, C1 at 150, C3 at 270: anticlockwise from the front, the H in front: R)
    const d = ketone([{ el: "O", hs: 1, at: 30, look: "hashed" }]);
    expect(rs(d)).toBe("R");
    expect(sameReading(d, asWedges(d))).toEqual([]);
  });

  it("a quaternary ring carbon with a bold methyl and a hashed line to its OH: both read, R", () => {
    // (2-hydroxy-2-methylcyclohexan-1-one's C2: OH > C1 > C3 > CH3. OH at 0, C1 at 150, C3 at 270: anticlockwise from the front; the
    //  methyl, lowest, toward the viewer: R)
    const d = ketone(
      [
        { el: "O", hs: 1, at: 0, look: "hashed" },
        { el: "C", hs: 3, at: 60, look: "bold" },
      ],
      0,
    );
    expect(rs(d)).toBe("R");
    expect(sameReading(d, asWedges(d))).toEqual([]);
    expect(identity(inputOf(d)).text).toBe(identity(inputOf(asWedges(d))).text);
  });
});

describe("an unwedged bold bond to an atom that is no place for a stereocentre", () => {
  it("to a phenyl: read as the solid wedge it stands for, the ipso carbon trigonal - which end it belongs to not in doubt", () => {
    // (2-phenylcyclohexan-1-one's C2, its bond to the phenyl's ipso carbon bold: the phenyl a hexagon on out at 30 degrees, Kekule)
    const d = ketone([{ el: "C", hs: 0, at: 30, look: "bold" }]);
    const ipso = 7;
    const mid = { x: d.atoms[ipso].x + Math.cos(Math.PI / 6), y: d.atoms[ipso].y + Math.sin(Math.PI / 6) };
    const ring = [210, 270, 330, 30, 90, 150].map((deg) => ({ x: mid.x + Math.cos((deg * Math.PI) / 180), y: mid.y + Math.sin((deg * Math.PI) / 180) }));
    d.atoms[ipso] = { ...d.atoms[ipso], ...ring[0] };
    ring.slice(1).forEach((p) => d.atoms.push({ ...p, el: "C", hs: 1 }));
    const at = (k: number) => (k === 0 ? ipso : ipso + k);
    for (let k = 0; k < 6; k++) d.bonds.push({ a: at(k), b: at((k + 1) % 6), order: k % 2 ? 1 : 2 });
    const wedged = { atoms: d.atoms, bonds: d.bonds.map((b) => (b.a === 1 && b.b === ipso ? { a: 1, b: ipso, order: 1, wedge: { narrow: 1, stereo: "up" as const } } : b)) };
    expect(rs(d)).toBeDefined();
    expect(rs(d)).toBe(rs(wedged));
    expect(linesOpen(d.atoms, d.bonds).get(1)).toBeUndefined();
    expect(unsureStereo(d.atoms, d.bonds).atoms).not.toContain(1);
  });
});

describe("an unwedged bold bond that states nothing: the centre open, and why", () => {

  it("between two stereocentres (2,3-butanediol's C2-C3 drawn bold): states neither, both open", () => {
    const atoms: DrawnAtom[] = [
      { x: 0, y: 0, el: "C", hs: 1 },
      { x: -0.87, y: 0.5, el: "C", hs: 3 },
      { x: 0.87, y: 0.5, el: "O", hs: 1 },
      { x: 0, y: -1, el: "C", hs: 1 },
      { x: -0.87, y: -1.5, el: "C", hs: 3 },
      { x: 0.87, y: -1.5, el: "O", hs: 1 },
    ];
    const bonds: DrawnBond[] = [
      { a: 0, b: 1, order: 1 },
      { a: 0, b: 2, order: 1 },
      { a: 0, b: 3, order: 1, bold: true },
      { a: 3, b: 4, order: 1 },
      { a: 3, b: 5, order: 1 },
    ];
    const read = readStereo(atoms, bonds);
    expect(read.tetra.get(0)).toBeUndefined();
    expect(read.tetra.get(3)).toBeUndefined();
    expect(unreadWhy(atoms, bonds, 0)).toBe(BOLD_BETWEEN);
    expect(unreadWhy(atoms, bonds, 3)).toBe(BOLD_BETWEEN);
  });

  it("two bold bonds at one atom: open, saying so", () => {
    const d = ketone(
      [
        { el: "O", hs: 1, at: 0, look: "bold" },
        { el: "C", hs: 3, at: 60, look: "bold" },
      ],
      0,
    );
    expect(rs(d)).toBeUndefined();
    expect(unreadWhy(d.atoms, d.bonds, 1)).toBe(BOLD_TWO);
  });

  it("a bold ring bond of a ring drawn flat, no depth: no wedge read, and the words a hashed ring bond has, for a bold one", () => {
    const d = ketone([{ el: "C", hs: 3, at: 30, look: "plain" }]);
    d.bonds[1] = { ...d.bonds[1], bold: true };
    expect(readStereo(d.atoms, d.bonds).tetra.get(1)).toBeUndefined();
    expect(unreadWhy(d.atoms, d.bonds, 1)).toBe(BOLD_RING);
    // (a ring's near edge drawn bold is no line out of a centre: not marked on the page for it, as a hashed ring bond is)
    expect(unsureStereo(d.atoms, d.bonds).atoms).not.toContain(1);
    const h = ketone([{ el: "C", hs: 3, at: 30, look: "plain" }]);
    h.bonds[1] = { ...h.bonds[1], hashed: true };
    expect(unreadWhy(h.atoms, h.bonds, 1)).toBe(HASHED_RING);
  });
});

describe("a bold ring bond of a ring in perspective stays its near edge (ST-3.3), never a wedge", () => {
  it("a Haworth ring with its nearest bond bold reads as it does unmarked and with its depth", () => {
    const d = haworth([true, false, true, false, true], 30);
    const bare = { atoms: d.atoms.map(({ z: _z, centre: _c, ...a }) => a), bonds: d.bonds };
    const ringBond = (b: DrawnBond) => b.a < 6 && b.b < 6;
    const near = d.bonds
      .map((b, k) => ({ k, z: (d.atoms[b.a].z ?? 0) + (d.atoms[b.b].z ?? 0), ring: ringBond(b) }))
      .filter((b) => b.ring)
      .sort((p, q) => q.z - p.z)[0].k;
    const marked = { atoms: bare.atoms, bonds: bare.bonds.map((b, k) => (k === near ? { ...b, bold: true } : b)) };
    const text = (x: { atoms: DrawnAtom[]; bonds: DrawnBond[] }) => identity(inputOf(x)).text;
    expect(text(marked)).toBe(text(d));
    expect(text(marked)).toBe(text(bare));
  });

  it("and beside it a bold line to a group, at an atom with its depth, is the second bold bond there it always was", () => {
    const d = haworth([true, false, true, false, true], 30);
    const both = { atoms: d.atoms, bonds: d.bonds.map((b) => ((b.a === 2 && b.b === 3) || (b.a === 2 && b.b > 5) ? { ...b, bold: true } : b)) };
    expect(linesOpen(both.atoms, both.bonds).get(2)).toBe(BOLD_TWO);
    const flat = { atoms: d.atoms.map(({ z: _z, centre: _c, ...a }) => a), bonds: both.bonds };
    expect(linesOpen(flat.atoms, flat.bonds).has(2)).toBe(false);
  });
});
