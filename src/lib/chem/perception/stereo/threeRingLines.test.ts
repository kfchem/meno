/**
 * A three-membered ring whose two bonds from its hetero atom to its two carbons are both drawn as hashed lines (or both as bold lines):
 * the hetero atom read as behind both carbons (in front of both), each carbon a centre read as from a hashed (solid) wedge narrow at it
 * along its bond to the hetero atom (`linesRead`). Every drawing is made here, y running up as `readStereo` takes it; each R or S is
 * worked out by hand from the wedges the lines stand for.
 */
import { describe, expect, it } from "vitest";
import { cipLabels } from "../../cip";
import { layout2D } from "../../../layout/engine";
import {
  BOLD_RING,
  HASHED_RING,
  HASHED_TWO,
  lineOpenSaid,
  linesOpen,
  readStereo,
  sameConfiguration,
  threeRingPairs,
  unreadWhy,
  unsureStereo,
  wedgesRead,
  type DrawnAtom,
  type DrawnBond,
} from "./from2d";

type Look = "hashed" | "bold" | "plain";
const looked = (a: number, b: number, look: Look): DrawnBond => ({ a, b, order: 1, ...(look === "hashed" ? { hashed: true } : look === "bold" ? { bold: true } : {}) });

/** The R or S of each centre the drawing is read to have, by index. */
function labels(atoms: readonly DrawnAtom[], bonds: readonly DrawnBond[]): Record<number, string> {
  const read = readStereo(atoms, bonds);
  const got = cipLabels({
    atoms: atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(a.charge ? { charge: a.charge } : {}), ...(read.tetra.has(i) ? { tetra: read.tetra.get(i)! } : {}) })),
    bonds: bonds.map(({ a, b, order }) => ({ a, b, order })),
  }).centres;
  return Object.fromEntries([...got].flatMap(([i, r]) => ("label" in r ? [[i, r.label]] : [])));
}

/**
 * Frame F: the ring C0 (0,0), C1 (1,0), X2 (0.5,0.866) on both; a methyl 3 on C0 down-left and a methyl 4 on C1 down-right (or C1 a CH2
 * with no methyl). Each carbon a CH. The bonds X-C0 and X-C1 drawn as `look`; any `more` bonds after.
 */
function frameF(x: { el: string; hs: number }, look: [Look, Look], opts: { methyl4?: boolean; more?: (atoms: DrawnAtom[]) => DrawnBond[] } = {}) {
  const methyl4 = opts.methyl4 ?? true;
  const atoms: DrawnAtom[] = [
    { x: 0, y: 0, el: "C", hs: 1 },
    { x: 1, y: 0, el: "C", hs: methyl4 ? 1 : 2 },
    { x: 0.5, y: 0.866, ...x },
    { x: -0.5, y: -0.866, el: "C", hs: 3 },
  ];
  const bonds: DrawnBond[] = [{ a: 0, b: 1, order: 1 }, looked(0, 2, look[0]), looked(1, 2, look[1]), { a: 0, b: 3, order: 1 }];
  if (methyl4) {
    atoms.push({ x: 1.5, y: -0.866, el: "C", hs: 3 });
    bonds.push({ a: 1, b: 4, order: 1 });
  }
  bonds.push(...(opts.more?.(atoms) ?? []));
  return { atoms, bonds };
}

/** Frame H: cyclohexene oxide - the ring atoms 0-5 on the unit hexagon at 30, 90, ... 330 degrees, 0 and 1 CH, O6 at (0.866, 1.5) on both. */
function frameH(look: [Look, Look]) {
  const atoms: DrawnAtom[] = [30, 90, 150, 210, 270, 330].map((d, k) => ({ x: Math.cos((d * Math.PI) / 180), y: Math.sin((d * Math.PI) / 180), el: "C", hs: k < 2 ? 1 : 2 }));
  atoms.push({ x: 0.866, y: 1.5, el: "O", hs: 0 });
  const bonds: DrawnBond[] = [...atoms.slice(0, 6).map((_, k): DrawnBond => ({ a: k, b: (k + 1) % 6, order: 1 })), looked(0, 6, look[0]), looked(1, 6, look[1])];
  return { atoms, bonds };
}

/** The same drawing with each line of the pair as the wedge it stands for, narrow at its carbon. */
function asWedges(d: { atoms: DrawnAtom[]; bonds: DrawnBond[] }, apex: number) {
  return {
    atoms: d.atoms,
    bonds: d.bonds.map((b): DrawnBond => {
      if (!(b.hashed || b.bold) || (b.a !== apex && b.b !== apex)) return b;
      const narrow = b.a === apex ? b.b : b.a;
      return { a: b.a, b: b.b, order: 1, wedge: { narrow, stereo: b.hashed ? "down" : "up" } };
    }),
  };
}

describe("a three-membered ring's two bonds to its hetero atom, both hashed or both bold: read at both carbons", () => {
  it("cyclohexene oxide, both C-O hashed: the O behind, C1 R and C2 S (meso); both bold: the O in front, the same compound", () => {
    // (hashed: at C0 the O behind, C1 and its ring CH2 in the page, its H in front; O > C1 (O,C,H) > CH2 (C,H,H) runs anticlockwise as
    //  seen, the H toward the viewer: R; C1 its mirror image: S)
    const hashed = frameH(["hashed", "hashed"]);
    expect(labels(hashed.atoms, hashed.bonds)).toEqual({ 0: "R", 1: "S" });
    const bold = frameH(["bold", "bold"]);
    expect(labels(bold.atoms, bold.bonds)).toEqual({ 0: "S", 1: "R" });
    // (nothing open, nothing marked: both read)
    for (const d of [hashed, bold]) {
      expect(linesOpen(d.atoms, d.bonds).size).toBe(0);
      expect(unsureStereo(d.atoms, d.bonds).atoms).toEqual([]);
    }
  });

  it("each line comes back as the wedge it states, narrow at its carbon, and reads as those wedges drawn", () => {
    for (const look of ["hashed", "bold"] as const) {
      const d = frameH([look, look]);
      const w = asWedges(d, 6);
      expect(readStereo(d.atoms, d.bonds).tetra, look).toEqual(readStereo(w.atoms, w.bonds).tetra);
      const stereo = look === "hashed" ? "down" : "up";
      expect([...wedgesRead(d.atoms, d.bonds)]).toEqual([
        [6, { narrow: 0, stereo }],
        [7, { narrow: 1, stereo }],
      ]);
    }
  });

  it("2,3-dimethyloxirane drawn with both C-O hashed is the cis isomer, C2 S and C3 R", () => {
    // (at C0: O behind, H in front; O > C1 (O,C,H) > CH3 runs clockwise as seen, the H toward the viewer: S; C1 its mirror image: R)
    const d = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "S", 1: "R" });
  });

  it("the same with the methyl on C3 on a solid wedge (or a bold line): that carbon read from it, the trans isomer, S and S", () => {
    const wedge = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    wedge.bonds[4] = { a: 1, b: 4, order: 1, wedge: { narrow: 1, stereo: "up" } };
    expect(labels(wedge.atoms, wedge.bonds)).toEqual({ 0: "S", 1: "S" });
    const bold = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    bold.bonds[4] = { a: 1, b: 4, order: 1, bold: true };
    expect(labels(bold.atoms, bold.bonds)).toEqual({ 0: "S", 1: "S" });
    // (nothing said where the wedge has the say)
    expect(linesOpen(wedge.atoms, wedge.bonds).size).toBe(0);
    expect(linesOpen(bold.atoms, bold.bonds).size).toBe(0);
  });

  it("an aziridine (N-H), both hashed: S and R, the N no centre; a thiirane, both bold: R and S", () => {
    const n = frameF({ el: "N", hs: 1 }, ["hashed", "hashed"]);
    expect(labels(n.atoms, n.bonds)).toEqual({ 0: "S", 1: "R" });
    expect(readStereo(n.atoms, n.bonds).tetra.has(2)).toBe(false);
    const s = frameF({ el: "S", hs: 0 }, ["bold", "bold"]);
    expect(labels(s.atoms, s.bonds)).toEqual({ 0: "R", 1: "S" });
  });

  it("a ring CH2 (methyloxirane's) is no centre: nothing read or said there, the other carbon read - S hashed, R bold", () => {
    const hashed = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"], { methyl4: false });
    expect(labels(hashed.atoms, hashed.bonds)).toEqual({ 0: "S" });
    const bold = frameF({ el: "O", hs: 0 }, ["bold", "bold"], { methyl4: false });
    expect(labels(bold.atoms, bold.bonds)).toEqual({ 0: "R" });
    for (const d of [hashed, bold]) expect(linesOpen(d.atoms, d.bonds).size).toBe(0);
  });

  it("an epoxide fused on a larger ring system: only the ring of three is looked at", () => {
    // (a decalin's ring-fusion carbon 0 with a methyl on a solid wedge, an epoxide on 2-3 of one ring; O behind both, or in front of both)
    const p: [number, number][] = [[0, 0.5], [0, -0.5], [-0.866, 1], [-1.732, 0.5], [-1.732, -0.5], [-0.866, -1], [0.866, 1], [1.732, 0.5], [1.732, -0.5], [0.866, -1], [-1.732, 1.5], [0, 1.5]];
    const hs = [0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 0, 3];
    const atoms: DrawnAtom[] = p.map(([x, y], i) => ({ x, y, el: i === 10 ? "O" : "C", hs: hs[i] }));
    const ring = (r: number[]) => r.map((a, k): DrawnBond => ({ a, b: r[(k + 1) % r.length], order: 1 }));
    const drawn = (look: Look): DrawnBond[] => [
      ...ring([0, 2, 3, 4, 5, 1]),
      ...ring([0, 6, 7, 8, 9]).slice(0, 4),
      { a: 9, b: 1, order: 1 },
      looked(2, 10, look),
      looked(3, 10, look),
      { a: 0, b: 11, order: 1, wedge: { narrow: 0, stereo: "up" } },
    ];
    expect(labels(atoms, drawn("hashed"))).toEqual({ 0: "R", 2: "R", 3: "S" });
    expect(labels(atoms, drawn("bold"))).toEqual({ 0: "R", 2: "S", 3: "R" });
  });

  it("an N-chloroaziridine: the carbon read, the N not from its ring's lines - from its own solid wedge, as with plain ring bonds", () => {
    const cl = (wedge: boolean) => (atoms: DrawnAtom[]): DrawnBond[] => {
      atoms.push({ x: 0.5, y: 1.866, el: "Cl", hs: 0 });
      return [{ a: 2, b: atoms.length - 1, order: 1, ...(wedge ? { wedge: { narrow: 2, stereo: "up" as const } } : {}) }];
    };
    const lines = frameF({ el: "N", hs: 0 }, ["hashed", "hashed"], { methyl4: false, more: cl(false) });
    expect(labels(lines.atoms, lines.bonds)).toEqual({ 0: "S" });
    expect(linesOpen(lines.atoms, lines.bonds).has(2)).toBe(false);
    expect(unsureStereo(lines.atoms, lines.bonds).atoms).not.toContain(2);
    const wedged = frameF({ el: "N", hs: 0 }, ["hashed", "hashed"], { methyl4: false, more: cl(true) });
    expect(labels(wedged.atoms, wedged.bonds)).toEqual({ 0: "S", 2: "S" });
    const plain = frameF({ el: "N", hs: 0 }, ["plain", "plain"], { methyl4: false, more: cl(true) });
    expect(labels(plain.atoms, plain.bonds)[2]).toBe("S");
  });
});

describe("a three-membered ring's lines that state nothing: open, and marked", () => {
  it("one hashed and one bold: behind and in front at once, so neither carbon is read; both marked, each in its own bond's words", () => {
    const d = frameH(["hashed", "bold"]);
    expect(readStereo(d.atoms, d.bonds).tetra.size).toBe(0);
    expect(unreadWhy(d.atoms, d.bonds, 0)).toBe(HASHED_RING);
    expect(unreadWhy(d.atoms, d.bonds, 1)).toBe(BOLD_RING);
    const marked = unsureStereo(d.atoms, d.bonds);
    expect(marked.atoms.sort()).toEqual([0, 1]);
    expect(marked.said.get(0)).toBe(lineOpenSaid(HASHED_RING));
    expect(marked.said.get(1)).toBe(lineOpenSaid(BOLD_RING));
  });

  it("only one of the two a line: no pair - its carbon open and marked, a bold one too; the other carbon, plain, nothing said", () => {
    for (const look of ["hashed", "bold"] as const) {
      const d = frameH([look, "plain"]);
      expect(readStereo(d.atoms, d.bonds).tetra.size, look).toBe(0);
      expect(unreadWhy(d.atoms, d.bonds, 0), look).toBe(look === "hashed" ? HASHED_RING : BOLD_RING);
      expect(unsureStereo(d.atoms, d.bonds).atoms, look).toEqual([0]);
    }
  });

  it("a hashed pair and a hashed line to the methyl at C3: that carbon open, 'two hashed lines at one atom'; the other still read, S", () => {
    const d = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    d.bonds[4] = { a: 1, b: 4, order: 1, hashed: true };
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "S" });
    expect(unreadWhy(d.atoms, d.bonds, 1)).toBe(HASHED_TWO);
    expect(unsureStereo(d.atoms, d.bonds).atoms).toEqual([1]);
  });

  it("the methyl at C3 on a hashed wedge instead: that carbon read from the wedge, the cis isomer still, S and R", () => {
    const d = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    d.bonds[4] = { a: 1, b: 4, order: 1, wedge: { narrow: 1, stereo: "down" } };
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "S", 1: "R" });
  });

  it("all three bonds of a cyclopropane hashed: no apex, nothing read, both carbons open in the ring's words and marked", () => {
    const d = frameF({ el: "C", hs: 2 }, ["hashed", "hashed"]);
    d.bonds[0] = { ...d.bonds[0], hashed: true };
    expect(readStereo(d.atoms, d.bonds).tetra.size).toBe(0);
    expect(unreadWhy(d.atoms, d.bonds, 0)).toBe(HASHED_RING);
    expect(unreadWhy(d.atoms, d.bonds, 1)).toBe(HASHED_RING);
    expect(unsureStereo(d.atoms, d.bonds).atoms.sort()).toEqual([0, 1]);
  });

  it("a cyclopropane with one bond to its CH2 bold, the other plain: no pair, that carbon open and marked", () => {
    const d = frameF({ el: "C", hs: 2 }, ["bold", "plain"]);
    expect(readStereo(d.atoms, d.bonds).tetra.size).toBe(0);
    expect(unreadWhy(d.atoms, d.bonds, 0)).toBe(BOLD_RING);
    expect(unsureStereo(d.atoms, d.bonds).atoms).toEqual([0]);
  });

  it("an epoxide with its C-C bond hashed as well: no pair, as before - nothing read", () => {
    const d = frameF({ el: "O", hs: 0 }, ["hashed", "hashed"]);
    d.bonds[0] = { ...d.bonds[0], hashed: true };
    expect(readStereo(d.atoms, d.bonds).tetra.size).toBe(0);
  });
});

/** Frame H with a carbon for the O: bicyclo[4.1.0]heptane, its apex 6 a CH2 or a CMe2 (the methyls up-left and up-right of it). */
function fusedCyclopropane(look: [Look, Look], dimethyl: boolean) {
  const d = frameH(look);
  d.atoms[6] = { ...d.atoms[6], el: "C", hs: dimethyl ? 0 : 2 };
  if (dimethyl) {
    d.atoms.push({ x: 0.366, y: 2.366, el: "C", hs: 3 }, { x: 1.366, y: 2.366, el: "C", hs: 3 });
    d.bonds.push({ a: 6, b: 7, order: 1 }, { a: 6, b: 8, order: 1 });
  }
  return d;
}

describe("a cyclopropane's two bonds to one carbon, both hashed or both bold: that carbon, the apex, read behind (in front)", () => {
  it("a CMe2 apex on a six-ring: the two ring-fusion carbons read, opposite ways - hashed R and S, bold S and R", () => {
    // (at C0: the CMe2 (C,C,C) > C1 (C,C,H) > the ring CH2 (C,H,H); hashed, the apex behind and the H in front: they run anticlockwise as
    //  seen, so R; C1 its mirror image, S)
    const hashed = fusedCyclopropane(["hashed", "hashed"], true);
    expect(labels(hashed.atoms, hashed.bonds)).toEqual({ 0: "R", 1: "S" });
    const bold = fusedCyclopropane(["bold", "bold"], true);
    expect(labels(bold.atoms, bold.bonds)).toEqual({ 0: "S", 1: "R" });
    for (const d of [hashed, bold]) expect(unsureStereo(d.atoms, d.bonds).atoms).toEqual([]);
  });

  it("a CH2 apex on a six-ring: hashed S and R, bold R and S", () => {
    // (at C0 now C1 (C,C,H) > the apex CH2 (C,H,H; on to C1) > the ring CH2 (C,H,H; on to a CH2): seen with the H in front, clockwise: S)
    const hashed = fusedCyclopropane(["hashed", "hashed"], false);
    expect(labels(hashed.atoms, hashed.bonds)).toEqual({ 0: "S", 1: "R" });
    const bold = fusedCyclopropane(["bold", "bold"], false);
    expect(labels(bold.atoms, bold.bonds)).toEqual({ 0: "R", 1: "S" });
  });

  it("1,2-dimethylcyclopropane, both bonds to the CH2 hashed: the cis isomer, R and S", () => {
    // (at C0: C1 (C,C,H) > the apex (C,H,H) > CH3; C1 at 0, the apex at 60, the CH3 at 240 degrees run anticlockwise, H in front: R)
    const d = frameF({ el: "C", hs: 2 }, ["hashed", "hashed"]);
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "R", 1: "S" });
    expect(linesOpen(d.atoms, d.bonds).size).toBe(0);
  });

  it("the same with the methyl on C2 on a solid wedge: C2 read from its wedge, R - the trans isomer; C1 still read from the pair, R", () => {
    // (at C1 the CH3 in front, its H behind: C0 at 180, the apex at 120, the CH3 at 300 degrees run clockwise as seen: R)
    const d = frameF({ el: "C", hs: 2 }, ["hashed", "hashed"]);
    d.bonds[4] = { a: 1, b: 4, order: 1, wedge: { narrow: 1, stereo: "up" } };
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "R", 1: "R" });
    const wedgeOnly = frameF({ el: "C", hs: 2 }, ["hashed", "plain"]);
    wedgeOnly.bonds[4] = d.bonds[4];
    expect(readStereo(d.atoms, d.bonds).tetra.get(1)).toEqual(readStereo(wedgeOnly.atoms, wedgeOnly.bonds).tetra.get(1));
    expect(linesOpen(d.atoms, d.bonds).size).toBe(0);
  });

  it("an apex with two different groups (a CHCl): the apex not read from the pair, nothing said there; the two carbons read, S and R", () => {
    // (at C0: the apex (Cl,C,H) > C1 (C,C,H) > CH3; the apex at 60, C1 at 0, the CH3 at 240 degrees run clockwise, H in front: S)
    const d = frameF({ el: "C", hs: 1 }, ["hashed", "hashed"], { more: (atoms) => (atoms.push({ x: 0.5, y: 1.866, el: "Cl", hs: 0 }), [{ a: 2, b: 5, order: 1 }]) });
    expect(labels(d.atoms, d.bonds)).toEqual({ 0: "S", 1: "R" });
    expect(readStereo(d.atoms, d.bonds).tetra.has(2)).toBe(false);
    expect(linesOpen(d.atoms, d.bonds).has(2)).toBe(false);
    expect(unsureStereo(d.atoms, d.bonds).atoms).not.toContain(2);
  });
});

describe("a three-membered ring's pair is no near edge, and survives a Clean-up", () => {
  it("the pair's bonds are told apart (for the reading in perspective); a lone line, or one of each, is no pair", () => {
    const pair = frameH(["bold", "bold"]);
    expect(threeRingPairs(pair.atoms, pair.bonds)).toEqual([
      [0, 6],
      [1, 6],
    ]);
    const mixed = frameH(["hashed", "bold"]);
    expect(threeRingPairs(mixed.atoms, mixed.bonds)).toEqual([]);
  });

  it("what Clean-up lays out from the pair's reading reads back the same configuration at both carbons", () => {
    for (const look of ["hashed", "bold"] as const) {
      const d = frameF({ el: "O", hs: 0 }, [look, look]);
      const read = readStereo(d.atoms, d.bonds).tetra;
      expect(read.size, look).toBe(2);
      const input = {
        atoms: d.atoms.map((a, i) => ({ el: a.el ?? "C", hs: a.hs, ...(read.has(i) ? { tetra: read.get(i)! } : {}) })),
        bonds: d.bonds.map(({ a, b, order }) => ({ a, b, order })),
      };
      const out = layout2D(input);
      const atoms: DrawnAtom[] = input.atoms.map((a, i) => ({ x: out.x[i], y: out.y[i], el: a.el, hs: a.hs }));
      const bonds: DrawnBond[] = input.bonds.map(({ a, b, order }) => ({ a, b, order }));
      const hydrogen = new Map<number, number>();
      for (const h of out.hydrogens) {
        atoms.push({ ...h.at, el: "H", hs: 0 });
        atoms[h.on] = { ...atoms[h.on], hs: atoms[h.on].hs - 1 };
        bonds.push({ a: h.on, b: atoms.length - 1, order: 1 });
        hydrogen.set(atoms.length - 1, h.on);
      }
      for (const w of out.wedges) {
        const to = w.to === -1 ? [...hydrogen].find(([, on]) => on === w.from)![0] : w.to;
        const bond = bonds.find((b) => (b.a === w.from && b.b === to) || (b.b === w.from && b.a === to))!;
        bond.wedge = { narrow: w.from, stereo: w.stereo };
      }
      const back = readStereo(atoms, bonds).tetra;
      for (const [c, t] of read) {
        expect(back.has(c), `${look} ${c}`).toBe(true);
        expect(sameConfiguration(t, back.get(c)!, (n) => (hydrogen.has(n) ? -1 : n)), `${look} ${c}`).toBe(true);
      }
    }
  });
});
