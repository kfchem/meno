/**
 * Both groups of a double bond's end drawn on one side of its line: the drawing says neither cis nor trans, whichever group is listed first, and
 * the page marks the bond; with one of the two about on the line - within 20 degrees of it - and the other clearly off it, the other is read. So
 * a group led round the end never takes the bond straight from one isomer to the other. The known answers, by hand: 1-bromo-2-chloroprop-1-ene
 * with Br and Cl on opposite sides is (E), on one side (Z) - Cl before CH3 and Br before H - and with only its CH3 a little over the line, Cl
 * where it was, it is still what it was.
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

  it("a group about on the line leaves the other to say it, in every order of the bonds: the methyl past the line by less than 20 degrees, Cl where it was", () => {
    for (const turn of [0, 77]) for (const past of [0, 5, 9.97, 10.03, 13, 19.9]) {
      const near = past > 0 && past < 12 ? ", marked" : "";
      expect(inEveryOrder(propene(180 + past, 290, 60, turn)), `${past} past, turned ${turn}`).toEqual([`E${near}`]);
      expect(inEveryOrder(propene(180 - past, 70, 60, turn)), `${past} past the other way, turned ${turn}`).toEqual([`Z${near}`]);
      // (and Cl the one past the line, the methyl where it was: Cl is across the line from it)
      expect(inEveryOrder(propene(70, 180 - past, 60, turn)), `Cl ${past} past, turned ${turn}`).toEqual([`E${near}`]);
      // (the line runs on both ways: the methyl as near the bond itself, on Cl's side of it)
      expect(inEveryOrder(propene(360 - past, 290, 60, turn)), `${past} from the bond, turned ${turn}`).toEqual([past < 12 ? "E, marked" : "E"]);
    }
  }, measured(1000));

  it("says neither where both groups are off the line on one side of it, and the page marks the bond", () => {
    // (the methyl from 20 degrees past the line on, wherever it goes on that side)
    for (const past of [20.1, 30, 55, 90, 125, 159.9]) for (const [m, c] of [[180 + past, 290], [290, 180 + past], [180 - past, 70], [70, 180 - past]]) expect(inEveryOrder(propene(m, c, 60)), `${m} ${c}`).toEqual(["open, marked"]);
    // (on top of each other; both about on the line, one of them back along the bond; one near the line and the other no more than 10 degrees further)
    for (const [methyl, chlorine] of [[240, 240], [185, 195], [185, 355], [198, 207]])
      for (const [m, c] of [[methyl, chlorine], [chlorine, methyl], [360 - methyl, 360 - chlorine]]) expect(inEveryOrder(propene(m, c, 60)), `${m} ${c}`).toEqual(["open, marked"]);
    expect(inEveryOrder(propene(198, 209, 60))).toEqual(["E"]);
    // (the methyl exactly straight on, on neither side: the chlorine, off the line, is read however the page is turned)
    for (const turn of [0, 77, 130]) expect(inEveryOrder(propene(180, 195, 60, turn))).toEqual(["E"]);
  });

  it("a group led all the way round never takes the bond from one isomer to the other but through neither, marked", () => {
    const answers = (drawn: (deg: number) => ReturnType<typeof propene>) => Array.from({ length: 121 }, (_, k) => said(drawn(3 * k + 0.3)));
    // (every neither is 10 degrees wide or more, so steps of three pass none over)
    const seen: string[] = [];
    for (const other of [185, 201, 255, 290, 345]) for (const led of [answers((deg) => propene(deg, other, 60)), answers((deg) => propene(other, deg, 60))]) {
      const kinds = led.map((x) => x.replace(", marked", ""));
      kinds.forEach((k, i) => i && expect([k, kinds[i - 1]].sort().join(), `${other}, ${i}`).not.toBe("E,Z"));
      for (const x of led) if (x.startsWith("open")) expect(x).toBe("open, marked");
      seen.push(...kinds);
    }
    expect(new Set(seen)).toEqual(new Set(["E", "Z", "open"]));
    // (the only group of its end, the bromine: neither where it lies on the line, straight on or back along the bond)
    const bromine = answers((deg) => propene(120, 240, deg));
    expect(bromine.map((x) => x[0]).join("").replace(/(.)\1+/g, "$1")).toBe("oEoZo");
    expect(bromine.filter((x) => x === "open")).toEqual([]);
  }, measured(2000));

  it("an end in a ring keeps its ring's word: of its two ring bonds on one side the further from the line is read, as a cage is seen", () => {
    // (1-(bromomethylidene)-2-chlorocyclobutane: the methyl's and the chlorine's places now C4 and C2 of the ring)
    const ring = (c4: number, c2: number) => {
      const { atoms, bonds } = propene(c4, c2, 60);
      const far = { x: atoms[2].x + atoms[3].x, y: atoms[2].y + atoms[3].y, el: "C", hs: 2 };
      return {
        atoms: [...atoms.map((a, i) => (i === 2 ? { ...a, hs: 2 } : i === 3 ? { ...a, el: "C", hs: 1 } : a)), far, { x: atoms[3].x, y: atoms[3].y - 1, el: "Cl", hs: 0 }],
        bonds: [...bonds, { a: 2, b: 5, order: 1 }, { a: 3, b: 5, order: 1 }, { a: 3, b: 6, order: 1 }],
      };
    };
    const [flat, seen, neither] = [ring(120, 240), ring(210, 240), ring(235, 240)].map(({ atoms, bonds }) => [said({ atoms, bonds }), said({ atoms, bonds: [...bonds].reverse() })]);
    expect(flat).toEqual(["E", "E"]);
    expect(seen).toEqual(flat);
    expect(neither).toEqual(["open, marked", "open, marked"]);
    // (the same two bonds in no ring)
    expect(inEveryOrder(propene(210, 240, 60))).toEqual(["open, marked"]);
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
    expect(inEveryOrder(inSpace(120, 187))).toEqual(["E"]);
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
  it("one about on the line leaves the other to say it, whichever is listed first; both off it on one side, neither is said", () => {
    expect(sides(triene(120, 240))).toEqual(["E", "E"]);
    expect(sides(triene(240, 120))).toEqual(["Z", "Z"]);
    for (const past of [5, 9.97, 10.03, 19.9]) expect(sides(triene(180 + past, 290)), `${past}`).toEqual(["E", "E"]);
    for (const past of [5, 9.97, 10.03, 19.9]) expect(sides(triene(180 - past, 70)), `${past}`).toEqual(["Z", "Z"]);
    for (const [m, c] of [[240, 245], [240, 300], [200.1, 290], [225, 290]]) expect(sides(triene(m, c)), `${m} ${c}`).toEqual(["open", "open"]);
  });

  it("the page marks the end's own double bond wherever neither is said, and none that is sure", () => {
    const marks = (m: number, c: number) => {
      const { atoms, bonds } = triene(m, c);
      return unsureStereo(atoms, bonds).bonds;
    };
    for (const [m, c] of [[240, 245], [240, 300], [225, 290], [184, 188]]) expect(marks(m, c), `${m} ${c}`).toEqual([0]);
    expect(marks(120, 240)).toEqual([]);
    expect(marks(195, 290)).toEqual([]);
    // (its other end: the last double bond)
    const { atoms, bonds } = triene(120, 240);
    const over = atoms.map((a, i) => (i === 7 ? { ...a, y: -a.y, x: a.x + 0.3 } : a));
    expect(unsureStereo(over, bonds).bonds).toEqual([2]);
    // (an end of two methyls has no cis or trans to show)
    const alike = triene(240, 300);
    expect(unsureStereo(alike.atoms.map((a, i) => (i === 5 ? { ...a, el: "C", hs: 3 } : a)), alike.bonds).bonds).toEqual([]);
  });
});
