/** A charge written at a symbol is never on a line of a bond: a minus crossed by one reads as a plus. */
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as L } from "./acs";
import { labelSetOf, layoutMolecule, markCircle, placeLabel, type Atom, type Bond } from "./layout2d";

const ZOOM = 40;

/** Two metals alike, each charged, their bond `deg` from level, chlorides on each, a pair at each of `offs` from the way on from the bond: the atoms, the charges' places, in the metals' order, and the bonds' lines. */
function twoMetals(el: string, charge: number, bond: Partial<Bond>, long: number, deg: number, offs: readonly number[]) {
  const at = (x: number, y: number, a: number, r: number) => ({ x: x + r * Math.cos((a * Math.PI) / 180), y: y + r * Math.sin((a * Math.PI) / 180) });
  const p = at(0, 0, deg, L * long);
  const atoms: Atom[] = [{ id: 0, x: 0, y: 0, el, charge }, { id: 1, ...p, el, charge }];
  const bonds = [{ a1: 0, a2: 1, order: 1, ...bond }] as Bond[];
  for (const off of offs) for (const s of [-1, 1]) for (const [i, o, way] of [[0, { x: 0, y: 0 }, deg + 180], [1, p, deg]] as const) {
    atoms.push({ id: atoms.length, ...at(o.x, o.y, way + s * off, L), el: "Cl" });
    bonds.push({ a1: i, a2: atoms.length - 1, order: 1 } as Bond);
  }
  const opts = acsWorldOptions(atoms, bonds, { units: "world", minLinePx: 0, joinStyle: "round" });
  const { lines, texts } = layoutMolecule(atoms, bonds, opts, ZOOM);
  // (a charge of one a sign in a circle, of more its number and sign: the middle of the two)
  const marks = texts.flatMap((t) => {
    const runs = placeLabel(t, opts.fontPx, labelSetOf(opts)).filter((run) => run.mark || /^\d[+\u2212]$/.test(run.text));
    return runs.map((run) => ({ of: t.markOf ?? t.atom!, beside: t.markOf != null, ...(run.mark ? markCircle(run) : { c: { x: run.x + run.size * 0.6, y: run.y + run.size * 0.35 }, r: run.size * 0.5 }) }));
  }).sort((p, q) => p.of - q.of);
  expect(marks).toHaveLength(2);
  // (the bonds' lines: not the minus signs in the circles)
  const ofBonds = lines.filter((l) => !marks.some(({ c, r }) => Math.max(Math.hypot(l.x1 - c.x, l.y1 - c.y), Math.hypot(l.x2 - c.x, l.y2 - c.y)) < r));
  return { atoms, bonds, marks, ofBonds };
}

/** The least gap between a charge's circle and any bond's ink, of two metals so (`twoMetals`). */
function gapOf(...of: Parameters<typeof twoMetals>): number {
  const { marks, ofBonds } = twoMetals(...of);
  let gap = Infinity;
  for (const { c, r } of marks) for (const l of ofBonds) {
    const d = { x: l.x2 - l.x1, y: l.y2 - l.y1 };
    const u = Math.min(1, Math.max(0, ((c.x - l.x1) * d.x + (c.y - l.y1) * d.y) / (d.x * d.x + d.y * d.y)));
    gap = Math.min(gap, Math.hypot(c.x - l.x1 - u * d.x, c.y - l.y1 - u * d.y) - r - l.widthPx / ZOOM / 2);
  }
  return gap;
}

describe("a charge at a metal's symbol", () => {
  // (octachlorodirhenate(2-) and its like: the bond between them, and the chlorides each way round)
  it.each([["four", { order: 3, quadruple: true }], ["three", { order: 3 }], ["two", { order: 2 }], ["one", { order: 1 }]] as const)("is on no line of a bond, the metals joined by %s, at any turn", (_, bond) => {
    for (const offs of [[], [45], [60], [36, 108], [50, 100], [30, 75]])
      for (let deg = 0; deg < 360; deg += 15) expect(gapOf("Re", -1, bond, 1.08, deg, offs), `${offs} at ${deg}`).toBeGreaterThan(0);
  });

  // ([Re2Cl8]2-, [Mo2Cl8]4-: each metal has its own charge, and its own four chlorides)
  it.each([["Re", -1], ["Mo", -2]] as const)("is on its own metal's side of the two, by none of the other's ligands: %s, %i on each, at any turn", (el, charge) => {
    for (const bond of [{ order: 3, quadruple: true }, { order: 1 }] as const)
      for (let deg = 0; deg < 360; deg += 15) {
        const { atoms, bonds, marks } = twoMetals(el, charge, bond, 1.33, deg, [36, 108]);
        const to = (c: { x: number; y: number }, i: number) => Math.hypot(atoms[i].x - c.x, atoms[i].y - c.y) / L;
        marks.forEach(({ of, c }) => {
          const said = `${el}${of}, ${bond.order} at ${deg}`;
          // (no nearer the other metal than straight across from the bond)
          const [o, p] = [atoms[of], atoms[1 - of]];
          expect(((c.x - o.x) * (p.x - o.x) + (c.y - o.y) * (p.y - o.y)) / L / L, said).toBeLessThan(0.05);
          const chlorides = atoms.flatMap((a, i) => (a.el === "Cl" ? [i] : [])).sort((p, q) => to(c, p) - to(c, q));
          expect(bonds.some((b) => b.a1 === of && b.a2 === chlorides[0]), said).toBe(true);
        });
      }
  });

  it("stays where it is written, at the symbol's end, where no line comes near it", () => {
    const metals = ["Re", -1, { order: 3, quadruple: true }, 1.08, 0, []] as const;
    expect(gapOf(...metals)).toBeGreaterThan(0.24 * L);
    // (the right one's; the left one's, whose symbol ends toward the other metal, beside it)
    expect(twoMetals(...metals).marks.map((k) => k.beside)).toEqual([true, false]);
  });
});
