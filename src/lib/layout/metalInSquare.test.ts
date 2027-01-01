import { describe, expect, it } from "vitest";
import { measured } from "../../testing/timeouts";
import { layout2D, type Layout2D } from "./engine";
import { segmentsCross } from "./geometry";
import { pointToSegment } from "./metrics";
import { partInput } from "./partInput";
import { perceive, type LayoutInput } from "./perceive";
import { fromSmiles } from "./testdata/fromSmiles";
import { metalOfTetrapyrrole } from "./tetrapyrrole";

/**
 * A metal bound to the four N of a tetrapyrrole (docs/LAYOUT-2D.md, *Rings of rings*): the square its free ring is, the metal at its
 * middle, and what else it holds inside the square or on a long bond out of it. The known answers are worked out by hand from the
 * square's construction (./tetrapyrrole.test): each N 1.511 bonds from the middle on a diagonal, each link 2.466 straight up, down, left or
 * right of it.
 */

/** How a metal's bonds to the N are written: each plain with the N+ and the metal's charge, each plain and nothing charged, each an arrow, two of each, and two alone. */
type Way = "charged" | "plain" | "arrows" | "mixed" | "two";
/** A metal's porphyrin: `metal` as SMILES has it, its ring's closures at `*`; a group on each link. */
function porphyrin(metal: string, { way = "mixed", links = "" }: { way?: Way; links?: string } = {}): string {
  const [a, b, c, d] = {
    charged: ["N3%10", "[N+]4%12", "N5%11", "[N+]2%13"],
    plain: ["N3%10", "N4%12", "N5%11", "N2%13"],
    arrows: ["[N-]3->%10", "N4->%12", "[N-]5->%11", "N2->%13"],
    mixed: ["N3%10", "N4->%12", "N5%11", "N2->%13"],
    two: ["N3%10", "N4", "N5%11", "N2"],
  }[way];
  const on = links && `(${links})`;
  return `C1=CC2=C${on}C3=CC=C(${a})C${on}=C4C=CC(=${b})C${on}=C5C=CC(${c})=C${on}C1=${d}.${metal.replace("*", way === "two" ? "%10%11" : "%10%11%12%13")}`;
}
const PHENYL = "c9ccccc9";

type Drawn = { input: LayoutInput; out: Layout2D; metal: number; ns: number[]; links: number[]; at: (a: number) => { x: number; y: number }; way: (a: number) => number; far: (a: number) => number };
/** Laid out, each atom told from the metal: the way to it in degrees, 0 to 360, and how far it is. */
function laid(smiles: string): Drawn {
  const input = fromSmiles(smiles);
  const { metal, ns, links } = metalOfTetrapyrrole(input)!;
  const out = layout2D(input);
  const at = (a: number) => ({ x: out.x[a] - out.x[metal], y: out.y[a] - out.y[metal] });
  const way = (a: number) => ((Math.atan2(at(a).y, at(a).x) * 180) / Math.PI + 360) % 360;
  return { input, out, metal, ns, links, at, way, far: (a) => Math.hypot(at(a).x, at(a).y) };
}
const sorted = (v: readonly number[]) => [...v].sort((p, q) => p - q);
/** Whether the ring is the square, upright, the metal at its middle. */
function expectSquare({ ns, links, way, far }: Drawn, of: string) {
  sorted(ns.map(way)).forEach((t, i) => expect(t, of).toBeCloseTo([45, 135, 225, 315][i], 1));
  for (const n of ns) expect(far(n), of).toBeCloseTo(1.511, 2);
  sorted(links.map((a) => (way(a) + 1) % 360)).forEach((t, i) => expect(t - 1, of).toBeCloseTo([0, 90, 180, 270][i], 1));
  for (const a of links) expect(far(a), of).toBeCloseTo(2.466, 2);
}
const donorsOf = ({ input, metal, ns }: Drawn) => input.bonds.flatMap((b) => (b.a === metal ? [b.b] : b.b === metal ? [b.a] : [])).filter((a) => !ns.includes(a));
const elOf = (d: Drawn) => (a: number) => d.input.atoms[a].el;

describe("a tetrapyrrole bound to a metal", () => {
  it("is the square its free ring is, the metal at its middle, however its bonds are drawn", () => {
    const free = laid(porphyrin("[Zn]*", { way: "plain" }));
    for (const way of ["charged", "plain", "arrows", "mixed", "two"] as const) {
      const d = laid(porphyrin(way === "charged" ? "[Zn-2]*" : way === "arrows" ? "[Zn+2]*" : "[Zn]*", { way }));
      expectSquare(d, way);
      // (the ring's own atoms the same places, one way as another)
      const places = (e: Drawn) => sorted(e.out.x.flatMap((_, a) => (a === e.metal ? [] : [e.far(a)])));
      places(d).forEach((r, i) => expect(r, way).toBeCloseTo(places(free)[i], 3));
    }
  });

  it("is so for metals of the d block, of the main groups, and for a silicon bound to all four N", () => {
    for (const metal of ["[Mg]*", "[Ni]*", "[Cu]*", "[Pd]*", "[Pt]*", "[Co]*", "Cl[In]*", "F[Si]*F"]) expectSquare(laid(porphyrin(metal)), metal);
    expect(metalOfTetrapyrrole(fromSmiles(porphyrin("[Si]*", { way: "two" })))).toBeNull();
    // (nor a metal bound to an atom of the ring that is not one of its N)
    const zinc = fromSmiles(porphyrin("[Zn]*"));
    const { metal, links } = metalOfTetrapyrrole(zinc)!;
    expect(metalOfTetrapyrrole({ ...zinc, bonds: [...zinc.bonds, { a: metal, b: links[0], order: 1 }] })).toBeNull();
  });

  it("is so with links of N, benzene rings on its pyrroles, and a pyrrole reduced: copper phthalocyanine, a magnesium chlorin", () => {
    const pc = laid("[Cu]369n1c%12c2c(c1nc4n3c(c5c4cccc5)nc7n6c(c8c7cccc8)nc%10n9c(c%11c%10cccc%11)n%12)cccc2");
    expectSquare(pc, "phthalocyanine");
    expect(pc.links.map(elOf(pc))).toEqual(["N", "N", "N", "N"]);
    expectSquare(laid("C1CC2=CC3=CC=C(N3%10)C=C4C=CC(=N4->%12)C=C5C=CC(N5%11)=CC1=N2->%13.[Mg]%10%11%12%13"), "chlorin");
  });

  it("is not one where the metal is bound to two such rings, and no other ring is: a salen, cyclam, an N-methylporphyrin", () => {
    const two = `${porphyrin("[Ce]*%14%15%16%17", { way: "plain" })}.C1=CC2=CC3=CC=C(N3%14)C=C4C=CC(=N4%15)C=C5C=CC(N5%16)=CC1=N2%17`;
    expect(metalOfTetrapyrrole(fromSmiles(two))).toBeNull();
    for (const smiles of ["Cl[Mn]123<-N(=Cc4ccccc4O1)CCN->2=Cc1ccccc1O3", "Cl[Co+3]1234Cl.[NH]15CC[NH]2CCC[NH]3CC[NH]4CCC5", "C1=CC2=CC3=CC=C(N3C)C=C4C=CC(=N4)C=C5C=CC(N5)=CC1=N2"]) expect(metalOfTetrapyrrole(fromSmiles(smiles)), smiles).toBeNull();
  });

  it("keeps the configuration of its groups, told by the ring's own places: chlorophyll a's five centres have their wedges", () => {
    const d = laid("CCC1=C(C)C2=CC3=C(C=C)C(C)=C4C=C5[C@@H](C)[C@H](CCC(=O)OC/C=C(\\C)CCC[C@H](C)CCC[C@H](C)CCCC(C)C)C6=[N]5->[Mg]5(<-[N]2=C1C=C1C(C)=C2C(=O)[C@H](C(=O)OC)C6=C2N15)N34");
    expectSquare(d, "chlorophyll a");
    const centres = d.input.atoms.flatMap((a, i) => (a.tetra ? [i] : []));
    expect(centres).toHaveLength(5);
    expect(sorted([...new Set(d.out.wedges.map((w) => w.from))])).toEqual(centres);
  });
});

describe("what else the metal of a tetrapyrrole holds", () => {
  it("is inside the square where it has room: one straight up on a metal's bond, a second straight down", () => {
    for (const [metal, ways] of [["Cl[Fe]*", [90]], ["O=[V]*", [90]], ["O[Fe]*", [90]], ["C[Rh]*", [90]], ["Cl[Sn]*Cl", [90, 270]], ["O=[Os]*=O", [90, 270]]] as const) {
      const d = laid(porphyrin(metal, { links: PHENYL }));
      expectSquare(d, metal);
      const donors = donorsOf(d);
      sorted(donors.map(d.way)).forEach((t, i) => expect(t, metal).toBeCloseTo(ways[i], 3));
      for (const a of donors) expect(d.far(a), metal).toBeCloseTo(1.4, 3);
    }
  });

  /** What is so of every ligand on a long bond: it lies on nothing, and its bond crosses the ring once and passes no atom near. */
  const expectClear = (d: Drawn, of: string) => {
    const { input, metal, at } = d;
    const near = perceive(input).neighbours;
    for (const donor of donorsOf(d).filter((a) => d.far(a) > 2)) {
      const mine = new Set([donor]);
      for (const a of mine) for (const b of near[a]) if (b !== metal) mine.add(b);
      const others = input.atoms.flatMap((_, a) => (a === metal || mine.has(a) ? [] : [a]));
      for (const a of mine) for (const b of others) expect(Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y), `${of}: ${a} and ${b}`).toBeGreaterThan(1.09);
      const o = { x: 0, y: 0 };
      for (const b of others) expect(pointToSegment(at(b).x, at(b).y, 0, 0, at(donor).x, at(donor).y), `${of}: ${b} by the bond`).toBeGreaterThan(0.3);
      expect(input.bonds.filter((b) => others.includes(b.a) && others.includes(b.b) && segmentsCross(o, at(donor), at(b.a), at(b.b))), of).toHaveLength(1);
    }
  };

  it("is else outside it, on a bond that crosses the ring once, clear of everything: pyridine, an acetate, methoxide, O2, NO, an ethyl, water and ammonia, whose letters would lie at an N, by a phenyl on each link and by none", () => {
    for (const metal of ["[Zn]*<-n8ccccc8", "CC(=O)O[Mn]*", "CO[Al]*", "O=O->[Fe]*", "O=N[Fe]*", "CC[Co]*", "[OH2]->[Mg]*", "[NH3]->[Ru]*", "[SeH][Fe]*"]) {
      for (const links of ["", PHENYL]) {
        const d = laid(porphyrin(metal, { links }));
        expectSquare(d, metal);
        const [donor] = donorsOf(d);
        expect(d.far(donor), metal).toBeGreaterThan(3);
        // (out by the square's upper side)
        expect(Math.abs(d.way(donor) - 90), metal).toBeLessThan(20);
        expectClear(d, `${metal} ${links}`);
      }
    }
  }, measured(420));

  it("is across the metal from the other: the lighter up, the other down, on one line where both are outside", () => {
    const co = laid(porphyrin("[O+]#[C-]->[Ru]*<-n8ccccc8", { links: PHENYL }));
    const [c, n] = [..."CN"].map((el) => donorsOf(co).find((a) => elOf(co)(a) === el)!);
    expect(co.at(c).y).toBeGreaterThan(3);
    expect(Math.abs(co.way(n) - co.way(c))).toBeCloseTo(180, 3);
    expectClear(co, "Ru(CO)(py)");
    // (whichever is written first)
    for (const metal of ["CC[Co]*OC(C)C", "CC(C)O[Co]*CC"]) {
      const d = laid(porphyrin(metal, { links: PHENYL }));
      expect(d.at(donorsOf(d).find((a) => elOf(d)(a) === "C")!).y, metal).toBeGreaterThan(3);
      expect(d.at(donorsOf(d).find((a) => elOf(d)(a) === "O")!).y, metal).toBeLessThan(-3);
    }
    // (one with the room inside above one without)
    for (const [metal, up, down] of [["[OH2]->[Mn]*Cl", "Cl", "O"], ["S[Mg]*<-[NH3]", "S", "N"], ["[NH3]->[Mg]*S", "S", "N"]] as const) {
      const d = laid(porphyrin(metal));
      expect(d.way(donorsOf(d).find((a) => elOf(d)(a) === up)!), metal).toBeCloseTo(90, 3);
      expect(d.at(donorsOf(d).find((a) => elOf(d)(a) === down)!).y, metal).toBeLessThan(-3);
    }
    // (one inside, straight up; the other out by the side below)
    const me = laid(porphyrin("C[Co]*<-n8c[nH]c7cc(C)c(C)cc78", { links: PHENYL }));
    const [methyl, base] = [..."CN"].map((el) => donorsOf(me).find((a) => elOf(me)(a) === el)!);
    expect(me.way(methyl)).toBeCloseTo(90, 3);
    expect(me.far(methyl)).toBeCloseTo(1.4, 3);
    expect(Math.abs(me.way(base) - 270)).toBeLessThan(20);
    expectClear(me, "Co(CH3)(base)");
  }, measured(290));

  it("has the phenyl on the link its bond passes turned two degrees aside, and no other", () => {
    const off = (d: Drawn, link: number) => {
      const near = perceive(d.input).neighbours;
      const on = near[link].find((a) => !near[a].some((v) => d.ns.includes(v)))!;
      const [p, q] = [d.at(link), d.at(on)];
      const t = (Math.atan2(q.y - p.y, q.x - p.x) * 180) / Math.PI - d.way(link);
      return Math.abs(t - 360 * Math.round(t / 360));
    };
    const one = laid(porphyrin("[Zn]*<-n8ccccc8", { links: PHENYL }));
    expect(sorted(one.links.map((a) => off(one, a))).map((t) => Math.round(t * 100) / 100)).toEqual([0, 0, 0, 2]);
    const none = laid(porphyrin("Cl[Fe]*", { links: PHENYL }));
    for (const a of none.links) expect(off(none, a)).toBeCloseTo(0, 3);
  });

  it("goes straight on from its bond where it is straight, and upright as it does alone where it has a square of its own: a CO, an oxide between two irons", () => {
    const co = laid(porphyrin("[O+]#[C-]->[Ru]*"));
    const [c] = donorsOf(co);
    const o = co.input.atoms.findIndex((a) => a.el === "O");
    expect(co.way(o)).toBeCloseTo(co.way(c), 3);
    const half = porphyrin("O7[Fe]*");
    const d = laid(`${half}.${porphyrin("[Fe]7*").replace(/%1/g, "%2")}`);
    expectSquare(d, "one iron");
    const other = d.input.atoms.findIndex((a, i) => a.el === "Fe" && i !== d.metal);
    const ways = d.input.bonds.flatMap((b) => (b.a === other ? [b.b] : b.b === other ? [b.a] : [])).filter((a) => d.input.atoms[a].el === "N").map((a) => ((Math.atan2(d.out.y[a] - d.out.y[other], d.out.x[a] - d.out.x[other]) * 180) / Math.PI + 360) % 360);
    sorted(ways).forEach((t, i) => expect(t).toBeCloseTo([45, 135, 225, 315][i], 1));
    expectClear(d, "Fe-O-Fe");
  });

  it("leaves a compound beside it room: a toluene in the same text stands as clear of a pyridine on its long bond, or of a chain that reaches out past the ring, as of the ring alone", () => {
    const gapBy = (metal: string) => {
      const d = laid(`${porphyrin(metal)}.Cc1ccccc1`);
      const [mine, other] = perceive(d.input).pieces.sort((p, q) => q.length - p.length);
      const mid = (v: readonly number[]) => (Math.min(...v) + Math.max(...v)) / 2;
      expect(mid(mine.map((a) => d.out.y[a])), metal).toBeCloseTo(mid(other.map((a) => d.out.y[a])), 3);
      return Math.min(...other.map((a) => d.out.x[a])) - Math.max(...mine.map((a) => d.out.x[a]));
    };
    const alone = gapBy("[Zn]*");
    expect(alone).toBeGreaterThan(1);
    for (const metal of ["[Zn]*<-n8ccccc8", "CCCCCCCCCCO[Al]*"]) expect(gapBy(metal), metal).toBeCloseTo(alone, 3);
  });
});

/**
 * A corrole's and a corrin's metal (docs/LAYOUT-2D.md, *Rings of rings*; ./tetrapyrrole.test): the ring as it is free, the short side at the left or on
 * top, the metal 1.37 from each N. The way through the middle of the short side meets no link, and the two links beside it stand 95.93 degrees off it.
 */
describe("a metal in a ring with a short side", () => {
  /** Its links' groups: beside the short side, and across from it. */
  const corrole = (metal: string, links = "") => {
    const on = links && `(${links})`;
    return `C1=CC2=C${on}C3=CC=C(N3%10)C4=CC=C(N4%11)C${on}=C5C=CC(=N5->%12)C${on}=C1N2%13.${metal.replace("*", "%10%11%12%13")}`;
  };
  const corrin = (metal: string) => `C1CC2=N->%11C1C3CCC(=N3->%12)C=C4CCC(=N4->%13)C=C5CCC(=C2)N5%10.${metal.replace("*", "%10%11%12%13")}`;

  it("is at the middle, its bonds to the N along their pyrroles, the ring as it is free: gallium, copper, cobalt and iron, a corrin's cobalt", () => {
    for (const [smiles, turn] of [[corrole("[Ga]*"), 0], [corrole("[Cu]*"), 0], [corrole("[Co]*", PHENYL), -90], [corrole("[Fe]*", PHENYL), -90], [corrin("[Co+]*"), 0]] as const) {
      const d = laid(smiles);
      sorted(d.ns.map((a) => (d.way(a) - turn + 360) % 360)).forEach((t, i) => expect(t, smiles).toBeCloseTo([47.96, 143.89, 216.11, 312.04][i], 1));
      for (const n of d.ns) expect(d.far(n), smiles).toBeCloseTo(1.37, 3);
      expect(d.links, smiles).toHaveLength(3);
      for (const a of d.links) expect(d.far(a), smiles).toBeCloseTo(2.322, 2);
    }
  });

  it("holds a Cl or an oxide's O straight up inside, square to the short side, not by the link that leans off it", () => {
    for (const smiles of [corrole("Cl[Fe]*"), corrole("O=[Mn]*"), corrin("Cl[Co+]*"), corrole("Cl[Fe]*", PHENYL)]) {
      const d = laid(smiles);
      const [cl] = donorsOf(d);
      expect(d.way(cl), smiles).toBeCloseTo(90, 2);
      expect(d.far(cl), smiles).toBeCloseTo(1.4, 3);
    }
  });

  /** Its long bonds cross the ring once, and pass no atom nearer than 0.3. */
  const expectCrossesOnce = (d: Drawn, of: string) => {
    const near = perceive(d.input).neighbours;
    for (const donor of donorsOf(d)) {
      const mine = new Set([donor]);
      for (const a of mine) for (const b of near[a]) if (b !== d.metal) mine.add(b);
      const others = d.input.atoms.flatMap((_, a) => (a === d.metal || mine.has(a) ? [] : [a]));
      for (const b of others) expect(pointToSegment(d.at(b).x, d.at(b).y, 0, 0, d.at(donor).x, d.at(donor).y), `${of}: ${b} by the bond`).toBeGreaterThan(0.3);
      expect(d.input.bonds.filter((b) => others.includes(b.a) && others.includes(b.b) && segmentsCross({ x: 0, y: 0 }, d.at(donor), d.at(b.a), d.at(b.b))), of).toHaveLength(1);
    }
  };

  it("holds a pyridine out over the middle of the short side where that is above, straight up", () => {
    const d = laid(corrole("[Ga]*<-n8ccccc8", PHENYL));
    const [n] = donorsOf(d);
    expect(d.way(n)).toBeCloseTo(90, 3);
    expect(d.far(n)).toBeGreaterThan(2.5);
    expectCrossesOnce(d, "Ga(TPC)(py)");
  });

  it("holds two cyanides above and below where the short side is at the left, 4 degrees off one line", () => {
    const d = laid(corrin("N#C[Co]*C#N"));
    const [p, q] = sorted(donorsOf(d).map(d.way));
    // (each 8 degrees off its link, on the side away from the short one: 95.93 - 8 and 264.07 + 8)
    expect(p).toBeCloseTo(87.93, 1);
    expect(q).toBeCloseTo(272.07, 1);
    expectCrossesOnce(d, "Co(corrin)(CN)2");
  });
});

describe("partInput", () => {
  it("takes each atom, bond and configuration by its new place, and leaves out what an atom left out tells", () => {
    const input = fromSmiles("C[C@H](F)/C=C/Cl");
    const el = (i: LayoutInput) => i.atoms.map((a) => a.el);
    const order = [4, 3, 2, 1, 0, 5].map((k) => k);
    const part = partInput(input, order);
    expect(el(part)).toEqual(order.map((a) => input.atoms[a].el));
    const back = (a: number) => (a < 0 ? a : order[a]);
    const centre = part.atoms.findIndex((a) => a.tetra);
    expect(order[centre]).toBe(1);
    expect(part.atoms[centre].tetra!.neighbours.map(back)).toEqual(input.atoms[1].tetra!.neighbours);
    const double = part.bonds.find((b) => b.order === 2)!;
    expect(double.stereo!.refs.map(back)).toEqual(input.bonds.find((b) => b.order === 2)!.stereo!.refs);
    // (without its F, and without its Cl)
    expect(partInput(input, [0, 1, 3, 4, 5]).atoms.some((a) => a.tetra)).toBe(false);
    expect(partInput(input, [0, 1, 2, 3, 4]).bonds.some((b) => b.stereo)).toBe(false);
    expect(partInput({ ...input, ringsFlat: true }, order).ringsFlat).toBe(true);
  });
});
