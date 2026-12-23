/**
 * Both groups of a double bond's end drawn on one side of its line: the one further from the line decides, whichever is listed first, and where
 * neither is further the drawing says neither. The known answers, by hand: 1-bromo-2-chloroprop-1-ene with Br and Cl on opposite sides is (E),
 * on one side (Z) - Cl before CH3 and Br before H - and with only its CH3 strayed over the line, Cl where it was, it is still what it was.
 */
import { describe, expect, it } from "vitest";
import { measured } from "../../../../testing/timeouts";
import { cipOf, cipSaid } from "../../cip/testdata/cipFrom";
import { readStereo, unsureStereo, type DrawnAtom, type DrawnBond } from "./from2d";

const RAD = Math.PI / 180;
/** Every order of a list. */
const orders = <T,>(list: readonly T[]): T[][] => (list.length < 2 ? [[...list]] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

/** 1-Bromo-2-chloroprop-1-ene, C2=C1 along x from C2: its CH3 and Cl at C2 and its Br at C1 at these angles of the page, turned by `turn`. */
function propene(methyl: number, chlorine: number, bromine: number, turn = 0) {
  const at = (deg: number, x = 0) => ({ x: x * Math.cos(turn * RAD) + Math.cos((deg + turn) * RAD), y: x * Math.sin(turn * RAD) + Math.sin((deg + turn) * RAD) });
  const atoms: DrawnAtom[] = [
    { x: 0, y: 0, el: "C", hs: 0 },
    { x: Math.cos(turn * RAD), y: Math.sin(turn * RAD), el: "C", hs: 1 },
    { ...at(methyl), el: "C", hs: 3 },
    { ...at(chlorine), el: "Cl", hs: 0 },
    { ...at(bromine, 1), el: "Br", hs: 0 },
  ];
  const bonds: DrawnBond[] = [
    { a: 0, b: 1, order: 2 },
    { a: 0, b: 2, order: 1 },
    { a: 0, b: 3, order: 1 },
    { a: 1, b: 4, order: 1 },
  ];
  return { atoms, bonds };
}
/** E or Z as the drawing is read, or "open" - "open, marked" where the page marks the bond as one that can be read either way. */
function said({ atoms, bonds }: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): string {
  const { cisTrans } = readStereo(atoms, bonds);
  const marked = unsureStereo(atoms, bonds).bonds.length ? ", marked" : "";
  if (!cisTrans.size) return `open${marked}`;
  const read = cipSaid({ atoms: atoms.map((a) => ({ el: a.el!, hs: a.hs })), bonds: bonds.map((b, i) => ({ a: b.a, b: b.b, order: b.order, ...(cisTrans.has(i) ? { stereo: cisTrans.get(i)! } : {}) })) });
  return read[0].split(":")[1] + marked;
}
/** What is said of a drawing with its bonds in each order, every other time with each bond's ends the other way round: each answer once. */
function inEveryOrder(drawn: { atoms: DrawnAtom[]; bonds: DrawnBond[] }): string[] {
  const all = orders(drawn.bonds).map((bonds, i) => (i % 2 ? bonds.map((b) => ({ ...b, a: b.b, b: b.a })) : bonds));
  return [...new Set(all.map((bonds) => said({ atoms: drawn.atoms, bonds })))];
}

describe("both groups of a double bond's end on one side of its line", () => {
  it("the names: Br and Cl across from each other are (E), on one side (Z)", () => {
    expect(cipOf("C/C(Cl)=C/Br")).toEqual(["C1=C3:Z"]);
    expect(cipOf("C/C(Cl)=C\\Br")).toEqual(["C1=C3:E"]);
    expect(inEveryOrder(propene(120, 240, 60))).toEqual(["E"]);
    expect(inEveryOrder(propene(240, 120, 60))).toEqual(["Z"]);
  });

  it("the group further from the line decides, in every order of the bonds: the methyl past the line by up to 55 degrees, Cl where it was", () => {
    for (const turn of [0, 77]) for (const past of [0, 5, 9.97, 10.03, 13, 30, 55]) {
      const near = past > 0 && past < 12 ? ", marked" : "";
      expect(inEveryOrder(propene(180 + past, 290, 60, turn)), `${past} past, turned ${turn}`).toEqual([`E${near}`]);
      expect(inEveryOrder(propene(180 - past, 70, 60, turn)), `${past} past the other way, turned ${turn}`).toEqual([`Z${near}`]);
      // (and Cl the one past the line, the methyl where it was: Cl is across the line from it)
      expect(inEveryOrder(propene(70, 180 - past, 60, turn)), `Cl ${past} past, turned ${turn}`).toEqual([`E${near}`]);
    }
  }, measured(1000));

  it("says neither where neither group is further from the line, and the page marks the bond", () => {
    // (on top of each other; 60 degrees from the line each, one of them drawn back along the bond; one further round, but nearer the bond)
    for (const [methyl, chlorine] of [[240, 240], [240, 245], [240, 300], [240, 295], [230, 340], [200, 350]])
      for (const [m, c] of [[methyl, chlorine], [chlorine, methyl], [360 - methyl, 360 - chlorine]]) expect(inEveryOrder(propene(m, c, 60)), `${m} ${c}`).toEqual(["open, marked"]);
    // (and with a group drawn on the double bond itself)
    expect(inEveryOrder(propene(0, 240, 60))).toEqual(["open, marked"]);
    expect(inEveryOrder(propene(240, 360, 60))).toEqual(["open, marked"]);
  });

  it("marks one read by less than the 12 degrees a page is sure by", () => {
    // (62 and 73 degrees from the line; 62 and 77)
    expect(inEveryOrder(propene(242, 253, 60))).toEqual(["E, marked"]);
    expect(inEveryOrder(propene(242, 257, 60))).toEqual(["E"]);
  });

  it("marks it at an end drawn in space too, as a cage's", () => {
    const inSpace = (methyl: number, chlorine: number) => {
      const { atoms, bonds } = propene(methyl, chlorine, 60);
      return { atoms: atoms.map((a, i) => (i === 0 || i === 2 || i === 3 ? { ...a, z: 0.2 * i } : a)), bonds };
    };
    expect(inEveryOrder(inSpace(240, 245))).toEqual(["open, marked"]);
    expect(inEveryOrder(inSpace(240, 300))).toEqual(["open, marked"]);
    // (its two groups on either side: read, and no mark, however near the line one of them is seen)
    expect(inEveryOrder(inSpace(120, 240))).toEqual(["E"]);
    expect(inEveryOrder(inSpace(120, 349))).toEqual(["E"]);
  });

  it("marks none that has no cis or trans to show: an end of two methyls", () => {
    const { atoms, bonds } = propene(240, 245, 60);
    const methylbutene = { atoms: atoms.map((a, i) => (i === 3 ? { ...a, el: "C", hs: 3 } : a)), bonds };
    expect(inEveryOrder(methylbutene)).toEqual(["open"]);
  });

  it("two groups on either side of the line are read as they are drawn, wherever each stands", () => {
    for (const one of [15, 90, 120, 165]) for (const other of [195, 240, 345]) {
      expect(inEveryOrder(propene(one, other, 60)), `${one} ${other}`).toEqual(["E"]);
      expect(inEveryOrder(propene(other, one, 60)), `${other} ${one}`).toEqual(["Z"]);
    }
  });
});

describe("a butatriene's end with both groups on one side of the line through it", () => {
  /** 2-Chloro-5-bromohexa-2,3,4-triene's run along x: at its first atom CH3 and Cl at these angles, at its last Br up and CH3 down. */
  function triene(methyl: number, chlorine: number) {
    const at = (x: number, deg: number) => ({ x: x + Math.cos(deg * RAD), y: Math.sin(deg * RAD) });
    const atoms: DrawnAtom[] = [
      ...[0, 1, 2, 3].map((x) => ({ x, y: 0, el: "C", hs: 0 })),
      { ...at(0, methyl), el: "C", hs: 3 },
      { ...at(0, chlorine), el: "Cl", hs: 0 },
      { ...at(3, 60), el: "Br", hs: 0 },
      { ...at(3, 300), el: "C", hs: 3 },
    ];
    const bonds: DrawnBond[] = [[0, 1, 2], [1, 2, 2], [2, 3, 2], [0, 4, 1], [0, 5, 1], [3, 6, 1], [3, 7, 1]].map(([a, b, order]) => ({ a, b, order }));
    return { atoms, bonds };
  }
  /** Whether Cl and Br are on one side ("Z") or across ("E"), by the cis or trans read, with the first end's bonds in both orders. */
  const sides = ({ atoms, bonds }: ReturnType<typeof triene>) => {
    const swapped = [...bonds.slice(0, 3), bonds[4], bonds[3], ...bonds.slice(5)];
    return [bonds, swapped].map((its) => {
      const [run] = readStereo(atoms, its).cumulated;
      if (!run) return "open";
      const flips = (run.refs.includes(5) ? 0 : 1) + (run.refs.includes(6) ? 0 : 1);
      return run.cis === (flips % 2 === 0) ? "Z" : "E";
    });
  };
  it("the further one decides, whichever is listed first; neither further, neither said", () => {
    expect(sides(triene(120, 240))).toEqual(["E", "E"]);
    expect(sides(triene(240, 120))).toEqual(["Z", "Z"]);
    for (const past of [5, 9.97, 10.03, 20, 40]) expect(sides(triene(180 + past, 290)), `${past}`).toEqual(["E", "E"]);
    for (const past of [5, 9.97, 10.03, 20, 40]) expect(sides(triene(180 - past, 70)), `${past}`).toEqual(["Z", "Z"]);
    expect(sides(triene(240, 245))).toEqual(["open", "open"]);
    expect(sides(triene(240, 300))).toEqual(["open", "open"]);
  });
});
