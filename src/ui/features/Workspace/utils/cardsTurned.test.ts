// What lies the other way over in the structure one becomes turns over as a card, about the bond it hangs by: its atoms' places on the way
// worked out by hand, in the frame of that bond - along it from its far atom, and across it -, in bonds of the drawing. A card turned by
// an angle is seen as wide as the angle's cosine: whole at 0, 0.7071 at a quarter of the way, on its edge at half, the other way over then.
import { describe, expect, it } from "vitest";
import { acsWorldOptions, NOMINAL_BOND_LENGTH as BOND } from "../../../../lib/chem/acs";
import { fitted, morphAt } from "../../../../lib/layout/morph";
import { laidApart } from "../../../../test/laidApart";
import { atRest, goOver, seenAt, stepping, turnedAt, turnsTo, type Motion } from "../presenting/talkMotion";
import { easeInOut } from "../presenting/zoomPath";
import type { Model, SlideStep } from "../store/types";
import { together, type Part } from "./atomsShared";
import { becomingOf, drawnAt, inkAt, standsAt, type Becoming } from "./becoming";
import { drawnFromSmiles } from "./smilesDrawn";

type P = { x: number; y: number };
const OPTS = acsWorldOptions([], [], { units: "world" });
const MOMENTS = [0, 0.25, 0.5, 0.75, 1];
const [HALF, WIDE, COS] = [0.5, Math.sqrt(3) / 2, [1, Math.SQRT1_2, 0, -Math.SQRT1_2, -1]];
const between = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k);

const far = (p: P, q: P) => Math.hypot(p.x - q.x, p.y - q.y);
/** Where `p` is by the line from `from` to `at`: along it from `at`, and to its left. */
const by = (from: P, at: P, p: P): P => {
  const l = far(from, at);
  const [ex, ey] = [(at.x - from.x) / l, (at.y - from.y) / l];
  return { x: (p.x - at.x) * ex + (p.y - at.y) * ey, y: (p.y - at.y) * ex - (p.x - at.x) * ey };
};
/** `m` with the atoms `its`, by their places in its list, mirrored in the line of two others. */
const over = (m: Model, from: number, at: number, its: readonly number[]): Model => {
  const [p, q] = [m.atoms[from], m.atoms[at]];
  const l = far(p, q);
  const [ex, ey] = [(q.x - p.x) / l, (q.y - p.y) / l];
  return { ...m, atoms: m.atoms.map((v, i) => (its.includes(i) ? (({ x, y }) => ({ ...v, x: q.x + x * ex + y * ey, y: q.y + x * ey - y * ex }))(by(p, q, v)) : v)) };
};
/** `m` turned in the plane by 37 degrees and put elsewhere, as another slide may have it. */
const elsewhere = (m: Model): Model => {
  const [c, s] = [Math.cos(0.6458), Math.sin(0.6458)];
  return { ...m, atoms: m.atoms.map((p) => ({ ...p, x: 7 + c * p.x - s * p.y, y: c * p.y + s * p.x - 3 })) };
};
const becoming = (a: Part, b: Part) => becomingOf(a, b, OPTS, 40);
/** Where each atom of the second is, `u` of the way. */
const places = (w: Becoming, b: Part, u: number): P[] => {
  const at = standsAt(w, "b", u);
  return b.atoms.map((p) => at([p.id], p)!.at);
};
/** The atoms of the second on each card, and which card it hangs on (-1: on none). */
const cards = (w: Becoming) => (w.cards?.list ?? []).map((c, k) => ({ on: c.on, its: w.cards!.b.flatMap((x, j) => (x === k ? [j] : [])) }));

/** Each atom of `its` by the bond from `from` to `at`, in bonds, at each moment: across as `cos` of its way. */
const expectCard = (w: Becoming, b: Part, from: number, at: number, its: Record<number, readonly [along: number, across: number]>) => {
  // (which side of the bond the first of them begins on: how the drawing lies is not what is asked)
  const side = Math.sign(by(places(w, b, 0)[from], places(w, b, 0)[at], places(w, b, 0)[Number(Object.keys(its)[0])]).y) * Math.sign(Object.values(its)[0][1]);
  MOMENTS.forEach((u, k) => {
    const p = places(w, b, u);
    expect(far(p[from], p[at]) / BOND).toBeCloseTo(1, 6);
    for (const [j, [along, across]] of Object.entries(its)) {
      const is = by(p[from], p[at], p[Number(j)]);
      expect([u, j, is.x / BOND, is.y / BOND].map((v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 + 0 : v))).toEqual([u, j, along, side * across * COS[k]].map((v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 + 0 : v)));
    }
  });
};

const DIELS_ALDER = () => {
  const [product, diene, acrylate] = laidApart("C1C=CCCC1C(=O)OC", "C=CC=C", "C=CC(=O)OC");
  return { a: together([diene, acrylate]), product };
};

describe("a group whose ends change sides turns over about the bond it hangs by", () => {
  it("butadiene and methyl acrylate: the ester's =O and OMe, 0.5 along and 0.87 to either side of its C, meet the line at half way and never the C", () => {
    const { a, product } = DIELS_ALDER();
    for (const b of [product, elsewhere(product)]) {
      const w = becoming(a, b);
      expect(cards(w)).toEqual([{ on: -1, its: [6, 7, 8, 9] }]);
      expectCard(w, b, 5, 6, { 7: [HALF, WIDE], 8: [HALF, -WIDE], 9: [3 * HALF, -WIDE] });
      // (its bonds as they are seen so: 1, then the root of 0.25 + 0.375, then 0.5)
      const long = (u: number, i: number, j: number) => ((p) => far(p[i], p[j]) / BOND)(places(w, b, u));
      expect(MOMENTS.map((u) => long(u, 6, 7).toFixed(4))).toEqual(["1.0000", "0.7906", "0.5000", "0.7906", "1.0000"]);
      expect(MOMENTS.map((u) => long(u, 8, 9).toFixed(4))).toEqual(["1.0000", "1.0000", "1.0000", "1.0000", "1.0000"]);
      expect(Math.min(...between(0, 40).map((k) => long(k / 40, 6, 7)))).toBeCloseTo(HALF, 9);
    }
  });

  it("the same with the ester as it lies in the acrylate: nothing turns over, and each atom goes as the whole does, to the last digit", () => {
    const { a, product } = DIELS_ALDER();
    const b = over(product, 5, 6, [7, 8, 9]);
    const w = becoming(a, b);
    expect(w.cards).toBeNull();
    for (const u of MOMENTS) places(w, b, u).forEach((p, j) => {
      const [i, fit] = [w.of![j], w.fits[w.goesBy.b[j]]];
      const { x, y } = morphAt(fit, i >= 0 ? w.a.atoms[i] : fitted(fit, b.atoms[j]), b.atoms[j], u);
      expect(p).toEqual({ x, y });
    });
  });

  it("a biaryl: the ring with the methyl turns over about the bond between the two, a ring all the way", () => {
    const a = drawnFromSmiles("Cc1ccccc1-c1ccccc1");
    const b = elsewhere(over(a, 7, 6, between(0, 5)));
    const w = becoming(a, b);
    expect(cards(w)).toEqual([{ on: -1, its: between(0, 6) }]);
    // (the ring's middle one bond along; the methyl straight out from its C)
    expectCard(w, b, 7, 6, { 0: [0, 2 * WIDE], 1: [HALF, WIDE], 2: [3 * HALF, WIDE], 3: [2, 0], 4: [3 * HALF, -WIDE], 5: [HALF, -WIDE] });
  });

  it("an oxime: turned over as a whole about the bond to its ring; its OH to the other side of its C=N turns about nothing", () => {
    const a = drawnFromSmiles("CC(=NO)c1ccccc1");
    const whole = elsewhere(over(a, 4, 1, [0, 2, 3]));
    const w = becoming(a, whole);
    expect(cards(w)).toEqual([{ on: -1, its: between(0, 3) }]);
    expectCard(w, whole, 4, 1, { 0: [HALF, WIDE], 2: [HALF, -WIDE], 3: [3 * HALF, -WIDE] });
    const other = over(a, 1, 2, [3]);
    expect(becoming(a, other).cards).toBeNull();
  });

  it("an amide: as a whole about the bond to its ring; its N-methyl alone, to the other side of the C-N bond, about that", () => {
    const a = drawnFromSmiles("CNC(=O)c1ccccc1");
    const whole = over(a, 4, 2, [0, 1, 3]);
    const w = becoming(a, whole);
    expect(cards(w)).toEqual([{ on: -1, its: between(0, 3) }]);
    expectCard(w, whole, 4, 2, { 1: [HALF, WIDE], 3: [HALF, -WIDE], 0: [3 * HALF, WIDE] });
    const methyl = elsewhere(over(a, 2, 1, [0]));
    const v = becoming(a, methyl);
    expect(cards(v)).toEqual([{ on: -1, its: [0, 1] }]);
    expectCard(v, methyl, 2, 1, { 0: [HALF, WIDE] });
  });

  it("ibuprofen's CO2H, and a side chain of ten carbons about the first bond of it", () => {
    const a = drawnFromSmiles("CC(C)Cc1ccc(cc1)C(C)C(=O)O");
    const b = elsewhere(over(a, 10, 12, [13, 14]));
    const w = becoming(a, b);
    expect(cards(w)).toEqual([{ on: -1, its: [12, 13, 14] }]);
    expectCard(w, b, 10, 12, { 13: [HALF, WIDE], 14: [HALF, -WIDE] });
    const decyl = drawnFromSmiles("CCCCCCCCCCc1ccccc1");
    const flipped = over(decyl, 10, 9, between(0, 8));
    const v = becoming(decyl, flipped);
    expect(cards(v)).toEqual([{ on: -1, its: between(0, 9) }]);
    // (a zigzag from the first bond: each second bond along that, those between 60 degrees off it)
    expectCard(v, flipped, 10, 9, Object.fromEntries(between(0, 8).map((i) => [i, [[HALF, 3 * HALF][(8 - i) % 2] + 3 * HALF * Math.floor((8 - i) / 2), WIDE * (1 + Math.floor((8 - i) / 2))] as const])));
  });

  it("a Boc group turns over as one piece about the bond to its N", () => {
    const a = drawnFromSmiles("CC(C)(C)OC(=O)NCc1ccccc1");
    const b = over(a, 7, 5, [0, 1, 2, 3, 4, 6]);
    const w = becoming(a, b);
    expect(cards(w)).toEqual([{ on: -1, its: between(0, 6) }]);
    expectCard(w, b, 7, 5, { 4: [HALF, WIDE], 6: [HALF, -WIDE], 1: [3 * HALF, WIDE] });
  });

  it("two groups on one ring, each about its own bond", () => {
    const a = drawnFromSmiles("COC(=O)c1ccc(cc1)C(C)=O");
    const b = elsewhere(over(over(a, 4, 2, [0, 1, 3]), 7, 10, [11, 12]));
    const w = becoming(a, b);
    expect(cards(w).sort((x, y) => x.its[0] - y.its[0])).toEqual([{ on: -1, its: between(0, 3) }, { on: -1, its: [10, 11, 12] }]);
    expectCard(w, b, 4, 2, { 1: [HALF, WIDE], 3: [HALF, -WIDE] });
    expectCard(w, b, 7, 10, { 11: [HALF, WIDE], 12: [HALF, -WIDE] });
  });

  it("a group within a group: the ring turns about the biaryl's bond, and its ester, which lies in the page as it did, back about its own", () => {
    const a = drawnFromSmiles("COC(=O)c1cccc(c1)-c1ccccc1");
    const ring = over(a, 10, 8, [...between(0, 7), 9]);
    const b = over(ring, 4, 2, [0, 1, 3]);
    const w = becoming(a, b);
    expect(cards(w)).toEqual([{ on: -1, its: between(4, 9) }, { on: 0, its: between(0, 3) }]);
    expectCard(w, b, 10, 8, { 4: [3 * HALF, WIDE], 9: [HALF, WIDE], 7: [HALF, -WIDE], 2: [2, 2 * WIDE] });
    // (the ring's plane at an angle: a point y across the bond is at y cos, and y sin above. The ester's own line runs 60 degrees off the
    // bond, (0.5, 0.87) in that plane; across it, turned back by as much, (-0.87 cos, 0.5 cos cos + sin sin): at half way (0, 1), so its
    // two O, 0.87 to either side, are seen as far apart as they are, and 0.25 along the bond from its C)
    const start = places(w, b, 0);
    const up = Math.sign(by(start[10], start[8], start[4]).y);
    const side = Math.sign(by(start[4], start[2], start[3]).y) * up;
    MOMENTS.forEach((u, k) => {
      const [cos, sin] = [COS[k], Math.sin(Math.PI * u)];
      const p = places(w, b, u);
      const at = (along: number, across: number): P => ({ x: 2 + along * HALF - across * WIDE * cos, y: up * (2 * WIDE * cos + along * WIDE * cos + across * (HALF * cos * cos + sin * sin)) });
      for (const [j, along, across] of [[3, HALF, side * WIDE], [1, HALF, -side * WIDE], [0, 3 * HALF, -side * WIDE]] as const) {
        const [is, hand] = [by(p[10], p[8], p[j]), at(along, across)];
        expect([is.x / BOND, is.y / BOND].map((v) => v.toFixed(4).replace(/^-(0\.0000)$/, "$1"))).toEqual([hand.x, hand.y].map((v) => v.toFixed(4).replace(/^-(0\.0000)$/, "$1")));
      }
    });
    const mid = places(w, b, 0.5);
    expect([far(mid[1], mid[3]) / BOND, by(mid[10], mid[8], mid[3]).x / BOND]).toEqual([expect.closeTo(2 * WIDE, 6), expect.closeTo(2.25, 6)]);
  });

  it("a group past an alkyne turns about their one line; the ester that becomes its acid turns with what is left of it, the methyl gone with it", () => {
    const a = drawnFromSmiles("Cc1ccccc1C#Cc1ccccc1");
    const b = over(a, 9, 8, between(0, 7));
    expect(cards(becoming(a, b))).toEqual([{ on: -1, its: between(0, 6) }]);
    const ester = drawnFromSmiles("COC(=O)c1ccccc1");
    const acid = over({ atoms: ester.atoms.slice(1), bonds: ester.bonds.filter((x) => x.a !== ester.atoms[0].id && x.b !== ester.atoms[0].id) }, 3, 1, [0, 2]);
    const w = becoming(ester, acid);
    expect(w.cards!.a.map((c, i) => (c < 0 ? -1 : i)).filter((i) => i >= 0)).toEqual([0, 1, 2, 3]);
    const at = standsAt(w, "a", 0.5);
    const [from, c, methyl] = [4, 2, 0].map((i) => at([ester.atoms[i].id], ester.atoms[i])!.at);
    expect([by(from, c, methyl).x / BOND, by(from, c, methyl).y / BOND]).toEqual([expect.closeTo(1.5, 6), expect.closeTo(0, 6)]);
  });
});

describe("a structure that lies mirrored as a whole", () => {
  const mirrored = (m: Model, level = false): Model => ({ ...m, atoms: m.atoms.map((p) => (level ? { ...p, y: -p.y } : { ...p, x: -p.x })) });

  it("ibuprofen turns over about its own long line: its atoms on that line at half way, and each two as far apart as the card is seen wide till then", () => {
    const a = drawnFromSmiles("CC(C)Cc1ccc(cc1)C(C)C(=O)O");
    for (const b of [mirrored(a), mirrored(a, true), elsewhere(mirrored(a))]) {
      const w = becoming(a, b);
      expect(cards(w)).toEqual([{ on: -1, its: a.atoms.map((_, i) => i) }]);
      // (the line, by the atoms' own places: through their middle, along which they are farthest apart in all)
      const n = a.atoms.length;
      const mid = { x: a.atoms.reduce((s, p) => s + p.x, 0) / n, y: a.atoms.reduce((s, p) => s + p.y, 0) / n };
      const spread = (t: number) => a.atoms.reduce((s, p) => s + ((p.x - mid.x) * Math.cos(t) + (p.y - mid.y) * Math.sin(t)) ** 2, 0);
      const { along } = w.cards!.list[0].a;
      const angle = Math.atan2(along.y, along.x);
      for (const off of [-0.3, -0.01, 0.01, 0.3, 1.57]) expect(spread(angle)).toBeGreaterThan(spread(angle + off));
      const off = a.atoms.map((p) => by({ x: mid.x - along.x, y: mid.y - along.y }, mid, p));
      MOMENTS.forEach((u, k) => {
        const p = places(w, b, u);
        for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) expect(far(p[w.of!.indexOf(i)], p[w.of!.indexOf(j)])).toBeCloseTo(Math.hypot(off[i].x - off[j].x, COS[k] * (off[i].y - off[j].y)), 6);
      });
    }
  });

  it("one as wide as it is long turns over about the line that leaves it unturned in the page", () => {
    const a = drawnFromSmiles("Fc1cc(Cl)cc(Br)c1");
    const ring = a.atoms.slice(1).filter((p) => p.el === "C");
    const mid = { x: ring.reduce((s, p) => s + p.x, 0) / 6, y: ring.reduce((s, p) => s + p.y, 0) / 6 };
    const w = becoming(a, { ...a, atoms: a.atoms.map((p) => ({ ...p, x: 2 * mid.x - p.x })) });
    expect(w.cards!.list).toHaveLength(1);
    expect([w.fits[0].cos, Math.abs(w.cards!.list[0].a.along.y)]).toEqual([expect.closeTo(1, 6), expect.closeTo(1, 6)]);
  });

  it("all but its ester: what lies mirrored turns over about the ester's bond, by one card and not two", () => {
    const a = drawnFromSmiles("COC(=O)c1ccc2cc(OC)ccc2c1");
    const b = over(mirrored(a), 4, 2, [0, 1, 3]);
    expect(cards(becoming(a, b))).toEqual([{ on: -1, its: between(4, a.atoms.length - 1) }]);
  });

  it("a group that looks the same turned over - a phenyl, an isopropyl, a CF3 - does not turn, whichever of its atoms are said to be which", () => {
    for (const [smiles, from, at, its] of [
      ["OC(=O)CCc1ccccc1", 4, 5, between(6, 10)],
      ["CC(C)c1ccc2ccccc2c1", 3, 1, [0, 2]],
      ["FC(F)(F)c1ccc2ccccc2c1", 4, 1, [0, 2, 3]],
    ] as const) {
      const a = drawnFromSmiles(smiles);
      // (each said to be the one that lies where it would, turned over)
      const turned = over(a, from, at, its);
      const like = (i: number) => (its.some((j) => j === i) ? a.atoms.findIndex((p) => far(p, turned.atoms[i]) < 1e-6) : i);
      const said = new Map(a.atoms.map((p, i) => [p.id, a.atoms[like(i)].id]));
      const w = becomingOf(a, a, OPTS, 40, said);
      expect([smiles, w.cards, w.still]).toEqual([smiles, null, true]);
      for (const u of MOMENTS) for (const j of its) expect(far(places(w, a, u)[j], a.atoms[j])).toBeLessThan(1e-9);
      // (one of them coloured, they are not alike: it is seen to turn over)
      const red = its.find((i) => like(i) !== i)!;
      const one = { ...a, atoms: a.atoms.map((p, i) => (i === red ? { ...p, color: "#cc0000" } : p)) };
      for (const [p, q] of [[one, one], [a, one], [one, a]]) expect(cards(becomingOf(p, q, OPTS, 40, said))).toEqual([{ on: -1, its: [at, ...its].sort((x, y) => x - y) }]);
    }
  });
});

describe("a ring stays a ring, and a wedge says one thing at a time", () => {
  const LAID: ((p: P) => P)[] = [(p) => p, ({ x, y }) => ({ x: -x, y }), ({ x, y }) => ({ x: -y, y: x })];
  it.each<[string[], string]>([
    [["OC(=O)c1ccccc1O"], "OC(=O)c1ccccc1OC(C)=O"],
    [["CC(=O)c1ccccc1"], "CC(C)(O)c1ccccc1"],
    [["NCc1ccccc1"], "CC(C)(C)OC(=O)NCc1ccccc1"],
    [["CC=Cc1ccccc1"], "CCCc1ccccc1"],
    [["C=CC=C", "C=CC(=O)OC"], "COC(=O)C1CCC=CC1"],
    [["Brc1ccc(OC)cc1", "OB(O)c1ccccc1"], "COc1ccc(cc1)-c1ccccc1"],
    [["COC(=O)CC(=O)OC"], "COC(=O)C(CCC(C)=O)C(=O)OC"],
    [["CC=CCOc1ccccc1"], "C=CC(C)c1ccccc1O"],
  ])("%s into %s: nothing turns about a bond of a ring, or a double bond, in either", (from, to) => {
    for (const lay of LAID) {
      const [b0, ...ms] = laidApart(to, ...from);
      const b = { ...b0, atoms: b0.atoms.map((p) => ({ ...p, ...lay(p) })) };
      const w = becoming(ms.length > 1 ? together(ms) : ms[0], b);
      for (const side of ["a", "b"] as const) {
        const { bonds, near } = w[side];
        for (const { a1, a2, order } of bonds) {
          const apart = [a1];
          for (const i of apart) for (const j of near[i]) if (!apart.includes(j) && !(i === a1 && j === a2)) apart.push(j);
          // (a bond that comes between two materials is of neither)
          const both = [a1, a2].every((i) => side === "a" || w.of![i] >= 0) && (side === "a" || w.a.near[w.of![a1]].includes(w.of![a2]));
          if (w.cards && both && (order > 1 || apart.includes(a2))) expect(w.cards[side][a1]).toBe(w.cards[side][a2]);
        }
      }
    }
  });

  // sec-butylbenzene, its butyl turned over and its hashed bond a wedge: the same centre, seen from its other side
  const a = drawnFromSmiles("CC[C@H](C)c1ccccc1");
  const b: Model = (({ atoms, bonds }) => ({ atoms, bonds: bonds.map((x) => (x.stereo === "down" ? { ...x, stereo: "up" as const } : x)) }))(over(a, 4, 2, [0, 1, 3]));
  const w = becoming(a, b);
  const wedge = a.bonds.findIndex((x) => x.stereo === "down");
  const seen = (u: number) => drawnAt(w, u, u).filter((d) => d.strength > 0 && [d.a, d.b].some((o) => o && "bond" in o && o.bond === wedge));

  it("sec-butylbenzene turned over: the hashed bond up to half way, the wedge from there on, and the centre the same at every moment", () => {
    expect(cards(w)).toEqual([{ on: -1, its: between(0, 3) }]);
    // (which way round ring, ethyl and methyl go about the C, and whether the methyl is toward the reader or away: the one times the other)
    const hand = (u: number, up: boolean) => {
      const p = places(w, b, u);
      const [r, e, m] = [4, 1, 3].map((j) => Math.atan2(p[j].y - p[2].y, p[j].x - p[2].x));
      const round = (x: number) => (x - r + 4 * Math.PI) % (2 * Math.PI);
      return (round(e) < round(m) ? 1 : -1) * (up ? 1 : -1);
    };
    const is = hand(0, false);
    for (const k of between(0, 40)) {
      const its = seen(k / 40);
      const sides = new Set(its.map((d) => (d.a && d.b ? "both" : d.a ? "first" : "second")));
      expect([k, [...sides], its.every((d) => d.strength === 1)]).toEqual([k, [k < 20 ? "first" : "second"], true]);
      if (k !== 20) expect([k, hand(k / 40, k > 20)]).toEqual([k, is]);
    }
  });

  it("and it is no wider than a line as it goes from the one to the other", () => {
    const line = OPTS.lineWidthPx;
    const wide = (u: number) => {
      const p = places(w, b, u);
      const off = seen(u).flatMap(({ ink }) => ("poly" in ink ? ink.poly.points : "line" in ink ? [{ x: ink.line.x1, y: ink.line.y1 }, { x: ink.line.x2, y: ink.line.y2 }] : [])).map((q) => by(p[2], p[3], q).y);
      return Math.max(...off) - Math.min(...off);
    };
    expect([wide(0.4999), wide(0.5)]).toEqual([expect.closeTo(line, 3), expect.closeTo(line, 3)]);
    expect(wide(0)).toBeGreaterThan(4 * line);
    expect(wide(0.25)).toBeCloseTo(Math.SQRT1_2 * wide(0), 6);
    expect(wide(1)).toBeGreaterThan(4 * line);
  });

  it("letters stay upright, each where it is drawn beside its atom in the one or in the other: an NH's H", () => {
    const amide = drawnFromSmiles("CNC(=O)c1ccccc1");
    const second = over(amide, 4, 2, [0, 1, 3]);
    const v = becoming(amide, second);
    const beside = (u: number) => {
      const at = places(v, second, u)[1];
      const { texts, strengths } = inkAt(v, u, u, "#ffffff");
      return texts.flatMap((x, i) => (strengths[i] > 0 && x.text === "H" ? [{ x: x.x - at.x, y: x.y - at.y }] : []));
    };
    const [[first], [last]] = [beside(0), beside(1)];
    expect(Math.min(Math.hypot(first.x, first.y), Math.hypot(last.x, last.y), far(first, last))).toBeGreaterThan(0.2 * BOND);
    for (const u of [0.1, 0.25, 0.4, 0.45, 0.55, 0.6, 0.75, 0.9]) {
      const its = beside(u);
      expect([u, its.length > 0]).toEqual([u, true]);
      for (const h of its) expect(Math.min(far(h, first), far(h, last))).toBeLessThan(1e-6);
    }
  });

  it("a group whose bond leaves its atom at another angle in the second turns that much as it turns over, and ends as the second has it", () => {
    const ester = drawnFromSmiles("CC(=O)c1ccc2ccccc2c1");
    const bent = (m: Model, by: number): Model => ({ ...m, atoms: m.atoms.map((p, i) => (i < 3 ? (({ x, y }) => ({ ...p, x: m.atoms[3].x + Math.cos(by) * x - Math.sin(by) * y, y: m.atoms[3].y + Math.sin(by) * x + Math.cos(by) * y }))({ x: p.x - m.atoms[3].x, y: p.y - m.atoms[3].y }) : p)) });
    const second = bent(over(ester, 3, 1, [0, 2]), Math.PI / 9);
    const v = becoming(ester, second);
    expect(cards(v)).toEqual([{ on: -1, its: [0, 1, 2] }]);
    places(v, second, 1).forEach((p, j) => expect(far(p, second.atoms[j])).toBeLessThan(1e-9));
    places(v, second, 0).forEach((p, j) => expect(far(p, ester.atoms[j])).toBeLessThan(1e-9));
    // (at half way on its edge, along its bond then: 20 degrees between the two, by the fit of all, 10)
    const way = (u: number) => ((p) => Math.atan2(p[1].y - p[3].y, p[1].x - p[3].x) - Math.atan2(p[4].y - p[3].y, p[4].x - p[3].x))(places(v, second, u));
    const turned = (u: number) => ((way(u) - way(0) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
    expect([Math.abs(turned(1) - Math.PI / 9), Math.abs(turned(0.5) - Math.PI / 18)].map((x) => x < 0.02)).toEqual([true, true]);
    const p = places(v, second, 0.5);
    expect([0, 2].map((j) => Math.abs(by(p[3], p[1], p[j]).y) / BOND).every((y) => y < 0.02)).toBe(true);
  });

  it("no moment jumps from the one before it: a thousand steps, each atom by less than a hundredth of the way there and back", () => {
    const { a: from, product } = DIELS_ALDER();
    for (const v of [w, becoming(from, product)]) {
      const second = v === w ? b : product;
      let was = places(v, second, 0);
      for (const k of between(1, 1000)) {
        const now = places(v, second, k / 1000);
        now.forEach((p, j) => expect(far(p, was[j])).toBeLessThan(0.03 * BOND));
        was = now;
      }
    }
  });
});

describe("in a talk", () => {
  // (the one a thing of the page and the other, a morph's step of a second: which two is all the motion asks)
  const steps = [{ id: 1, motion: "morph", things: [{ thing: "plus", id: 1 }], into: { thing: "plus", id: 2 }, start: "click", seconds: 1 }] as unknown as SlideStep[];
  const [before, after] = [["plus:2"], ["plus:1"]];
  const going = seenAt(stepping(atRest(before), 0, steps, 1, before, after, (t) => ("thing" in t ? `${t.thing}:${t.id}` : ""), () => "drawn"), 0);
  const to = (m: Motion, now: number, is: 0 | 1) => seenAt(goOver(m, is ? after : before, 250, turnsTo(m, now, [{ a: "plus:1", b: "plus:2", way: "drawn", is }], 250)), now);

  it("broken off in the middle and taken back, then sent on again: no atom jumps, and it is back on the way it came", () => {
    const { a, product } = DIELS_ALDER();
    const w = becoming(a, product);
    const at = (m: Motion, now: number) => places(w, product, easeInOut(turnedAt(m, now)[0].at));
    const back = to(going, 520, 0);
    const on = to(back, 560, 1);
    const seen = [...between(0, 520).map((t) => at(going, t)), ...between(520, 560).map((t) => at(back, t)), ...between(560, 640).map((t) => at(on, t))];
    // (at a millisecond's step of the shortest of the three, a quarter of a second for the whole way: under a twelfth of a bond)
    seen.slice(1).forEach((now, k) => now.forEach((p, j) => expect(far(p, seen[k][j])).toBeLessThan(BOND / 12)));
    // (taken back from 0.52 in 250 ms: a tenth of that later it is where it was at 0.468)
    expect(turnedAt(back, 545)[0].at).toBeCloseTo(0.468, 9);
    at(back, 545).forEach((p, j) => expect(far(p, at(going, 468)[j])).toBeLessThan(1e-9));
  });
});
