import { describe, expect, it } from "vitest";
import { LABEL_CLEARANCE, LANDS_WITHIN, labelsCrossed, labelsLanding, labelsLandingNear, type ReadAtom, type ReadBond } from "./labelsRead";

// Where labels land, read from the drawing as the page draws it: each glyph of a label - its symbol, its H, the H's count - on a
// bond or on another label's glyph. Bond length 1; the page's y runs up.

describe("where a drawing's labels land", () => {
  // (an NH2 on a bond in from the left, read to the right: its 2 below the line, about 0.8 to 1 right of the N)
  const amine = (at: number): { atoms: ReadAtom[]; bonds: ReadBond[] } => ({
    atoms: [
      { x: 0, y: 0, el: "N", hs: 2 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: at, y: -1.2, el: "C", hs: 3 },
      { x: at, y: -0.3, el: "C", hs: 3 },
    ],
    bonds: [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ],
  });

  it("finds an H's count on a bond that passes under it, and nothing where the bond passes clear of it", () => {
    const { atoms, bonds } = amine(0.9);
    expect([...labelsLanding(atoms, bonds)]).toEqual(["0/2-3"]);
    const clear = amine(1.3);
    expect([...labelsLanding(clear.atoms, clear.bonds)]).toEqual([]);
  });

  it("finds a label written into another, and nothing where the two stand apart", () => {
    // (an OH read to the right, an HO read to the left, each at the end of a bond out to the side)
    const facing = (gap: number): ReadAtom[] => [
      { x: 0, y: 0, el: "O", hs: 1 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: gap, y: 0, el: "O", hs: 1 },
      { x: gap + 1, y: 0, el: "C", hs: 3 },
    ];
    const bonds: ReadBond[] = [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ];
    expect([...labelsLanding(facing(1.2), bonds)]).toEqual(["0~2"]);
    expect([...labelsLanding(facing(2.5), bonds)]).toEqual([]);
  });

  it("finds a bond run through a label's room - nearer than the page keeps its own bonds - where it does not yet touch a glyph", () => {
    expect(LABEL_CLEARANCE).toBeGreaterThan(LANDS_WITHIN);
    // (the same NH2, laid out: its atoms and bonds as the engine gives them, each atom's place apart)
    const crossed = (at: number) => {
      const { atoms, bonds } = amine(at);
      return labelsCrossed(atoms.map((a) => ({ el: a.el, hs: a.hs })), bonds, (i) => atoms[i], { wedges: [], hydrogens: [] });
    };
    expect([...labelsLanding(amine(1.1).atoms, amine(1.1).bonds)]).toEqual([]);
    expect(crossed(1.1)).toEqual(["0/2-3"]);
    expect(crossed(0.9)).toEqual(["0/2-3"]);
    expect(crossed(1.3)).toEqual([]);
  });

  it("reads only the labels of the atoms asked for, and only on bonds, every atom still drawn as it is", () => {
    const { atoms, bonds } = amine(0.9);
    expect([...labelsLanding(atoms, bonds, String, LANDS_WITHIN, new Set([0]))]).toEqual(["0/2-3"]);
    expect([...labelsLanding(atoms, bonds, String, LANDS_WITHIN, new Set([2, 3]))]).toEqual([]);
    // (two labels written into each other: not read where only some labels are asked for)
    const facing: ReadAtom[] = [
      { x: 0, y: 0, el: "O", hs: 1 },
      { x: -1, y: 0, el: "C", hs: 3 },
      { x: 1.2, y: 0, el: "O", hs: 1 },
      { x: 2.2, y: 0, el: "C", hs: 3 },
    ];
    const apart: ReadBond[] = [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 3, order: 1 },
    ];
    expect([...labelsLanding(facing, apart)]).toEqual(["0~2"]);
    expect([...labelsLanding(facing, apart, String, LANDS_WITHIN, new Set([0, 2]))]).toEqual([]);
  });

  it("reads a label from the part of the drawing round it as from the whole", () => {
    // (a ring of sixteen drawn round, its double bond 1=2 sided by the whole ring; an OH out of atom 0, and a methyl out of atom 1
    // turned across the OH's H - then clear of it)
    const n = 16;
    const r = 1 / (2 * Math.sin(Math.PI / n));
    const ring: ReadAtom[] = Array.from({ length: n }, (_, i) => ({ x: r * Math.cos((2 * Math.PI * i) / n), y: r * Math.sin((2 * Math.PI * i) / n), el: "C", hs: 2 }));
    const bonds: ReadBond[] = ring.map((_, i) => ({ a: i, b: (i + 1) % n, order: i === 1 ? 2 : 1 }));
    const oh = { x: ring[0].x + 1, y: ring[0].y };
    const atoms: ReadAtom[] = [...ring, { ...oh, el: "O", hs: 1 }, { x: 0, y: 0, el: "C", hs: 3 }];
    bonds.push({ a: 0, b: n, order: 1 }, { a: 1, b: n + 1, order: 1 });
    const of = new Set([n]);
    const read = (dx: number, dy: number, within: number) => {
      atoms[n + 1] = { ...atoms[n + 1], x: oh.x + dx, y: oh.y + dy };
      const near = [...labelsLandingNear(atoms, bonds, of, String, within)].sort();
      expect(near).toEqual([...labelsLanding(atoms, bonds, String, within, of)].sort());
      return near;
    };
    expect(read(0.5, 0.25, LABEL_CLEARANCE)).toEqual([`${n}/1-${n + 1}`]);
    expect(read(1.4, 1.4, LABEL_CLEARANCE)).toEqual([]);
    read(0.5, 0.25, LANDS_WITHIN);
    const { atoms: amine9, bonds: amineBonds } = amine(0.9);
    expect([...labelsLandingNear(amine9, amineBonds, new Set([0]))]).toEqual(["0/2-3"]);
  });

  it("takes no bond of a label's own atom for one it lands on: the drawing trims it to the label", () => {
    expect([...labelsLanding([{ x: 0, y: 0, el: "O", hs: 1 }, { x: 1, y: 0, el: "C", hs: 3 }], [{ a: 0, b: 1, order: 1 }])]).toEqual([]);
  });
});
