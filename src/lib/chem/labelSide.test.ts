// Held beside layout2d.test.ts: the side an atom's label runs to, set by the chemist (`Atom.labelSide`) - left (HO, MeO) or right
// (OH, OMe), or its H on a line above or below its symbol - over the side its bonds would give it; unset, as the bonds give it.
import { describe, expect, it } from "vitest";
import { buildTextLabels, groupSides, labelHulls, labelSetOf, labelSidesFree, placeLabel, type Atom, type Bond } from "./layout2d";
import { acsWorldOptions } from "./acs";
import { hydrogenSpot, nameBox, namesLaid } from "../layout/names";
import { inkBoxes } from "../layout/metrics";
import { ABBREVIATIONS } from "./abbreviations";
import { labelRead } from "./abbreviationPlace";
import { readsFromFirst } from "./labelOnBonds";

const L = 1.5;
const opts = () => acsWorldOptions([], [], { units: "world" });
const label = (atoms: Atom[], bonds: Bond[], i = 0) => {
  const t = buildTextLabels(atoms, opts(), bonds).find((l) => l.atom === i && !l.beside)!;
  return { text: t.text, atom: t.runs?.[t.anchorRun ?? 0]?.text, stack: t.stack, ...(t.runs?.[t.runs.length - 1]?.sup || t.runs?.[t.runs.length - 1]?.mark ? { raised: true } : {}), ...(t.runs?.[0]?.sup || t.runs?.[0]?.mark ? { raisedFirst: true } : {}) };
};

/** Methanol's O, its one bond to the C going right (`way` 1) or left (-1), its label's side set or not. */
const methanol = (way: 1 | -1, labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el: "O", ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: way * L, y: 0, el: "C" },
    ],
    [{ a1: 0, a2: 1, order: 1 }],
  );

/** A label at the end of a chain, its bond coming in from the right (a left end) - as at a ring's left - its side set or not. */
const leftEnd = (el: string, labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el, ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: L, y: 0, el: "C" },
      { id: 3, x: 2 * L, y: L / 2, el: "C" },
    ],
    [
      { a1: 0, a2: 1, order: 1 },
      { a1: 1, a2: 2, order: 1 },
    ],
  );

/** An NH in a zigzag chain, its bonds on both sides falling to it, its side set or not. */
const chainNH = (labelSide?: Atom["labelSide"]) =>
  label(
    [
      { id: 1, x: 0, y: 0, el: "N", ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: -L * 0.866, y: L / 2, el: "C" },
      { id: 3, x: L * 0.866, y: L / 2, el: "C" },
    ],
    [
      { a1: 0, a2: 1, order: 1 },
      { a1: 0, a2: 2, order: 1 },
    ],
  );

/** An atom on a bond straight down to a carbon: either side of it free. */
const onBondDown = (el: string, labelSide?: Atom["labelSide"], more: Partial<Atom> = {}) =>
  label(
    [
      { id: 1, x: 0, y: 0, el, ...more, ...(labelSide ? { labelSide } : {}) },
      { id: 2, x: 0, y: -L, el: "C" },
    ],
    [{ a1: 0, a2: 1, order: 1 }],
  );

describe("a label's bond ends at the atom it is of, on either side of it", () => {
  /** A label on a ring's bond, the ring on its right (`way` 1) or its left. */
  const onRing = (el: string, way: 1 | -1, charge?: number) =>
    label(
      [
        { id: 1, x: 0, y: 0, el, charge },
        { id: 2, x: way * L * 0.866, y: -L / 2, el: "C" },
      ],
      [{ a1: 0, a2: 1, order: 1 }],
    );

  it.each([
    ["CO2Ag", "AgO2C", "C"],
    ["PPh3Br", "BrPh3P", "P"],
    ["CH2PPh3Br", "BrPh3PH2C", "C"],
    ["CO2H", "HO2C", "C"],
    ["SO3Na", "NaO3S", "S"],
    ["OPO3H2", "H2O3PO", "O"],
  ])("%s right of its bond is %s left of it, the bond at its %s", (el, turned, atom) => {
    expect(onRing(el, -1)).toMatchObject({ text: el, atom });
    expect(onRing(el, 1)).toMatchObject({ text: turned, atom });
    // (one compound, as it is typed and as it is drawn there)
    const right = [{ x: 0.866, y: -0.5 }];
    expect(labelRead(turned, right)).toEqual(labelRead(el, right));
  });

  it.each([
    ["NMe3+", "Me3N+", "N"],
    ["NEt3+", "Et3N+", "N"],
    ["NH3+", "H3N+", "N"],
    ["N(CH3)3+", "(H3C)3N+", "N"],
    ["PPh3+", "Ph3P+", "P"],
    ["SMe2+", "Me2S+", "S"],
    ["BF3-", "F3B\u2212", "B"],
    ["B(OH)3-", "(HO)3B\u2212", "B"],
  ])("an ion's label %s is %s left of its bond, the bond at its %s and its charge last, raised", (el, turned, atom) => {
    expect(onRing(el, -1)).toMatchObject({ text: el.replace("-", "\u2212"), atom });
    expect(onRing(el, 1)).toMatchObject({ text: turned, atom, raised: true });
  });

  it.each([
    ["NMe3", 1, "Me3N+", "N"],
    ["BF3", -1, "F3B\u2212", "B"],
  ])("so is %s with a charge of %i set at it: %s, the bond at its %s", (el, charge, turned, atom) => {
    expect(onRing(el, 1, charge)).toMatchObject({ text: turned, atom });
    expect(onRing(el, -1, charge).atom).toBe(atom);
  });

  it("the minus of a CO2 at a left end is before its O, and where a hand put it, there", () => {
    const at = (chargeAt?: { x: number; y: number }) => {
      const atoms: Atom[] = [{ id: 1, x: 0, y: 0, el: "CO2", charge: -1, ...(chargeAt ? { chargeAt } : {}) }, { id: 2, x: L, y: 0, el: "C" }];
      const o = opts();
      return { em: o.fontPx, items: buildTextLabels(atoms, o, [{ a1: 0, a2: 1, order: 1 }]) };
    };
    expect(at().items.filter((t) => t.atom === 0).map((t) => t.text)).toEqual(["\u2212O2C"]);
    for (const put of [{ x: 0.9, y: 0.9 }, { x: -2, y: 0.4 }]) {
      const { em, items } = at(put);
      const [label, sign] = [items.find((t) => t.atom === 0 && !t.beside)!, items.find((t) => t.beside)!];
      expect(label.text).toBe("O2C");
      expect(sign.text).toBe("\u2212");
      expect([sign.x / em, sign.y / em].map((v) => Math.round(v * 100) / 100)).toEqual([put.x, put.y]);
    }
  });

  it("SO3, SO2 and CO2 with no charge are as typed", () => {
    for (const el of ["SO3", "SO2", "CO2"]) expect(onRing(el, 1).text).toBe(el);
  });

  it.each([
    ["BF3K", "BF3K", "KF3B", "B"],
    ["BF3Cs", "BF3Cs", "CsF3B", "B"],
    ["PF5-", "PF5\u2212", "F5P\u2212", "P"],
    ["CH2NMe3+", "CH2NMe3+", "Me3N+H2C", "C"],
    ["CH2PPh3+", "CH2PPh3+", "Ph3P+H2C", "C"],
    ["CH2NH3+", "CH2NH3+", "H3N+H2C", "C"],
    ["CH2NHMe2+", "CH2NHMe2+", "Me2HN+H2C", "C"],
    ["CH(OH)NMe3+", "CH(OH)NMe3+", "Me3N+(HO)HC", "C"],
    ["CH2N2+", "CH2N2+", "N2+H2C", "C"],
    ["CH2SMe2+", "CH2SMe2+", "Me2S+H2C", "C"],
  ])("%s, an ion, is %s right of its bond and %s left of it, the bond at its %s, an onium's charge at the onium", (el, right, left, atom) => {
    expect(onRing(el, -1)).toMatchObject({ text: right, atom });
    expect(onRing(el, 1)).toMatchObject({ text: left, atom });
    // (one compound on either side, or none on both: BF3K and PF5- are drawn as written and read as no structure)
    expect(labelRead(el, [{ x: 0.866, y: -0.5 }])).toEqual(labelRead(el, [{ x: -0.866, y: -0.5 }]));
  });

  it.each([
    ["CH2NMe3", "Me3N+H2C"],
    ["CH2PPh3", "Ph3P+H2C"],
    ["CH2CH2NEt3", "Et3N+H2CH2C"],
  ])("%s with a + set at it is %s left of its bond, as with it written last: the charge at the onium, none on the C at the bond", (el, turned) => {
    expect(onRing(el, 1, 1)).toMatchObject({ text: turned, atom: "C" });
    expect(onRing(el, 1, 1)).toEqual(onRing(`${el}+`, 1));
    expect(onRing(el, -1, 1)).toMatchObject({ text: `${el}+`, atom: "C" });
  });

  it.each([
    // (an acid at the bond itself: its minus is its O's or its S's, not the C's, the S's or the P's the bond is on)
    ["CO2-", -1, "\u2212O2C", "C"],
    ["COO-", -1, "\u2212OOC", "C"],
    ["CS2-", -1, "\u2212S2C", "C"],
    ["SO3-", -1, "\u2212O3S", "S"],
    ["SO2-", -1, "\u2212O2S", "S"],
    ["SSO3-", -1, "\u2212O3SS", "S"],
    ["PO3H-", -1, "\u2212HO3P", "P"],
    ["PO2H-", -1, "\u2212HO2P", "P"],
    ["PO3(2-)", -2, "(2\u2212)O3P", "P"],
    ["CH2SO3-", -1, "\u2212O3SH2C", "C"],
    ["CH2CO2-", -1, "\u2212O2CH2C", "C"],
    ["CH2OSO3-", -1, "\u2212O3SOH2C", "C"],
    ["CH2PO3H-", -1, "\u2212HO3PH2C", "C"],
    ["CH2CH2SO3-", -1, "\u2212O3SH2CH2C", "C"],
    ["CH2PO3(2-)", -2, "(2\u2212)O3PH2C", "C"],
    // (whatever the acid is on: a sulfate, a phosphate, a carbonate, a sulfamate, a glycolate's and a glycinate's end, a fluorinated acid, an alkoxide)
    ["OSO3-", -1, "\u2212O3SO", "O"],
    ["OPO3H-", -1, "\u2212HO3PO", "O"],
    ["OPO3(2-)", -2, "(2\u2212)O3PO", "O"],
    ["OCO2-", -1, "\u2212O2CO", "O"],
    ["NHSO3-", -1, "\u2212O3SHN", "N"],
    ["CH2NHSO3-", -1, "\u2212O3SHNH2C", "C"],
    ["OCH2CO2-", -1, "\u2212O2CH2CO", "O"],
    ["NHCH2CO2-", -1, "\u2212O2CH2CHN", "N"],
    ["CF2CO2-", -1, "\u2212O2CF2C", "C"],
    ["CH2CH2O-", -1, "\u2212OH2CH2C", "C"],
    ["CH2S-", -1, "\u2212SH2C", "C"],
    ["CH(OH)CO2-", -1, "\u2212O2C(HO)HC", "C"],
    ["CH(OH)PO3(2-)", -2, "(2\u2212)O3P(HO)HC", "C"],
    ["CH(OH)OSO3-", -1, "\u2212O3SO(HO)HC", "C"],
    ["CH2BF3-", -1, "\u2212F3BH2C", "C"],
  ])("%s, an acid at the bond or beyond the atom there, with its minus written last or set at it (%i), is %s right to left: the minus at the acid, raised, none on the %s at the bond", (el, charge, turned, atom) => {
    const bare = el.replace(/\(2-\)$|-$/, "");
    const written = onRing(el, 1);
    const set = onRing(bare, 1, charge);
    expect(written).toMatchObject({ text: turned, atom, raisedFirst: true });
    expect(set).toMatchObject({ text: turned.replace("(2\u2212)", "2\u2212"), atom, raisedFirst: true });
    // (right of its bond the acid is last, and its minus with it)
    expect(onRing(el, -1)).toMatchObject({ text: el.replace("-", "\u2212"), atom });
    // (one compound, typed on either side and as it is drawn; and typed either way)
    const right = [{ x: 0.866, y: -0.5 }];
    expect(labelRead(el, right)).not.toBeNull();
    expect(labelRead(el, right)).toEqual(labelRead(el, [{ x: -0.866, y: -0.5 }]));
    expect(labelRead({ el: bare, charge }, right)).toEqual(labelRead(el, right));
  });

  it("a trifluoroborate, a PF5- or an onium at a chain's end between two bonds, or a chain's end with a =O on its N, is drawn as typed", () => {
    expect(readsFromFirst("BF3K", 2)).toBe(false);
    expect(readsFromFirst("PF5-", 2)).toBe(false);
    expect(readsFromFirst("CH2NMe3+", 2)).toBe(false);
    expect(readsFromFirst("CH2NMe2O+", 1)).toBe(false);
    expect(readsFromFirst("PF5", 1)).toBe(false);
  });

  it("a label Meno does not read, or one written to its atom, is drawn as typed with its charge: xyz+, Ph3P+", () => {
    expect(["xyz+", "Ph3P+"].map((el) => onRing(el, 1).text)).toEqual(["xyz+", "Ph3P+"]);
    expect(onRing("Ph3P+", 1).atom).toBe("P");
  });

  it("an atom with what it carries, SiMe2, both its bonds on its right, has them at its Si; on one, or words, it is drawn as typed", () => {
    const both = (el: string) =>
      label(
        [
          { id: 1, x: 0, y: 0, el },
          { id: 2, x: L * 0.866, y: -L / 2, el: "C" },
          { id: 3, x: L * 0.866, y: L / 2, el: "C" },
        ],
        [
          { a1: 0, a2: 1, order: 1 },
          { a1: 0, a2: 2, order: 1 },
        ],
      );
    expect(both("SiMe2")).toMatchObject({ text: "Me2Si", atom: "Si" });
    expect(onRing("SiMe2", 1).text).toBe("SiMe2");
    expect(onRing("xyz", 1).text).toBe("xyz");
  });
});

describe("an element's label set to a side", () => {
  it("methanol's O, its bond going right: HO by its bonds, and set left; set right - on its bond - drawn as its bonds give it", () => {
    expect(methanol(1)).toMatchObject({ text: "HO", atom: "O" });
    expect(methanol(1, "left")).toMatchObject({ text: "HO", atom: "O" });
    expect(methanol(1, "right")).toMatchObject({ text: "HO", atom: "O" });
  });

  it("methanol's O, its bond going left: OH by its bonds; set above or below, the H over or under the O", () => {
    expect(methanol(-1)).toMatchObject({ text: "OH", atom: "O" });
    expect(methanol(-1, "left")).toMatchObject({ text: "OH" });
    expect(methanol(-1, "above")).toMatchObject({ text: "OH", stack: "above" });
    expect(methanol(-1, "below")).toMatchObject({ text: "OH", stack: "below" });
  });

  it("an O on a bond straight down: OH by its bonds; HO set left; set below - on its bond - as its bonds give it", () => {
    expect(onBondDown("O")).toMatchObject({ text: "OH", atom: "O" });
    expect(onBondDown("O", "left")).toMatchObject({ text: "HO", atom: "O" });
    expect(onBondDown("O", "below")).toMatchObject({ text: "OH", stack: undefined });
  });

  it("an NH between two bonds rising to it: on a line of its own by its bonds; above or below as set; left or right - on its bonds - as its bonds give it", () => {
    const auto = chainNH();
    expect(auto.stack).toBeDefined();
    expect(chainNH("above")).toMatchObject({ text: "NH", atom: "N", stack: "above" });
    expect(chainNH("below")).toMatchObject({ text: "NH", atom: "N", stack: "below" });
    expect(chainNH("right")).toEqual(auto);
    expect(chainNH("left")).toEqual(auto);
  });

  it("a charged and an isotopic label set to a side: H3N+ and NH3+, H18O and 18OH", () => {
    expect(onBondDown("N", "left", { charge: 1 }).text).toBe("H3N+");
    expect(onBondDown("N", "right", { charge: 1 }).text).toBe("NH3+");
    expect(onBondDown("O", "left", { isotope: 18 }).text).toBe("H18O");
    expect(onBondDown("O", "right", { isotope: 18 }).text).toBe("18OH");
  });

  it("a side set over the way a Haworth ring's label is put to read: the chemist's", () => {
    const upright = (labelSide?: Atom["labelSide"]) =>
      label(
        [
          { id: 1, x: 0, y: 0, el: "O", reads: "left", ...(labelSide ? { labelSide } : {}) },
          { id: 2, x: 0, y: -L, el: "C" },
        ],
        [{ a1: 0, a2: 1, order: 1 }],
      );
    expect(upright().text).toBe("HO");
    expect(upright("right").text).toBe("OH");
  });

  it("a ring NH put to read on a side its bonds leave free: on the row there, NH or HN; on a side a bond takes, as its bonds give it", () => {
    // (an N on two bonds, at `d1` and `d2` degrees, y up)
    const ringNH = (d1: number, d2: number, reads?: Atom["reads"]) => {
      const to = (d: number) => ({ x: L * Math.cos((d * Math.PI) / 180), y: L * Math.sin((d * Math.PI) / 180) });
      return label(
        [{ id: 1, x: 0, y: 0, el: "N", ...(reads ? { reads } : {}) }, { id: 2, ...to(d1), el: "C" }, { id: 3, ...to(d2), el: "C" }],
        [
          { a1: 0, a2: 1, order: 1 },
          { a1: 0, a2: 2, order: 1 },
        ],
      );
    };
    expect(ringNH(80, 200)).toMatchObject({ text: "NH", stack: "below" });
    expect(ringNH(80, 200, "right")).toEqual({ text: "NH", atom: "N", stack: undefined });
    expect(ringNH(80, 200, "left")).toEqual(ringNH(80, 200));
    expect(ringNH(100, 250, "left")).toMatchObject({ text: "HN", atom: "N" });
  });

  it("a label with nothing to place - Cl - is drawn as it is whatever the side", () => {
    const cl = label(
      [
        { id: 1, x: 0, y: 0, el: "Cl", labelSide: "left" },
        { id: 2, x: L, y: 0, el: "C" },
      ],
      [{ a1: 0, a2: 1, order: 1 }],
    );
    expect(cl.text).toBe("Cl");
  });
});

describe("a group's label set to a side", () => {
  it("an OMe at a left end: MeO by its bond; set right - its bond would come out of the Me - drawn as its bond gives it", () => {
    expect(leftEnd("OMe")).toMatchObject({ text: "MeO", atom: "O" });
    expect(leftEnd("OMe", "right")).toMatchObject({ text: "MeO", atom: "O" });
  });

  it("an OMe, a PPh3 and a CO2Et on a bond straight down: MeO, Ph3P set left, turned as at a left end; OMe, PPh3 set right", () => {
    expect(onBondDown("OMe", "left")).toMatchObject({ text: "MeO", atom: "O" });
    expect(onBondDown("OMe", "right")).toMatchObject({ text: "OMe", atom: "O" });
    expect(onBondDown("PPh3", "left")).toMatchObject({ text: "Ph3P", atom: "P" });
    expect(onBondDown("PPh3", "right")).toMatchObject({ text: "PPh3", atom: "P" });
    expect(onBondDown("CO2Et", "left").text).toBe(leftEnd("CO2Et").text);
    expect(onBondDown("CO2Et", "right").text).toBe("CO2Et");
  });
});

/** An atom labelled `el` at the origin on carbons at `ways` (degrees, y up), a bond long each, `more` of the atom; and past them, `beyond`: a carbon on the k-th of them, where it stands. */
const onWays = (el: string, ways: readonly number[], more: Partial<Atom> = {}, beyond: readonly [number, number, number][] = []): { atoms: Atom[]; bonds: Bond[] } => ({
  atoms: [
    { id: 1, x: 0, y: 0, el, ...more },
    ...ways.map((d, k) => ({ id: k + 2, x: L * Math.cos((d * Math.PI) / 180), y: L * Math.sin((d * Math.PI) / 180), el: "C" })),
    ...beyond.map(([, x, y], k) => ({ id: 20 + k, x, y, el: "C" })),
  ],
  bonds: [...ways.map((_, k): Bond => ({ a1: 0, a2: k + 1, order: 1 })), ...beyond.map(([from], k): Bond => ({ a1: from + 1, a2: ways.length + 1 + k, order: 1 }))],
});
const sidesOn = (el: string, ways: readonly number[]) => {
  const { atoms, bonds } = onWays(el, ways);
  return labelSidesFree(atoms, bonds, opts(), [0]).get(0);
};
const drawnOn = (el: string, ways: readonly number[], labelSide?: Atom["labelSide"]) => {
  const { atoms, bonds } = onWays(el, ways, labelSide ? { labelSide } : {});
  return label(atoms, bonds);
};

describe("an atom written with the group it carries, NMOM, set to have it on a line above or below", () => {
  // A regular five-ring's angle is 108 degrees, so an N at its top has its bonds 54 either side of straight down: at 270 - 54 = 216 and
  // 270 + 54 = 324 degrees. Off the four ways: above (90) 126 from both, below (270) 54 from both, left (180) 36 from the one at 216,
  // right (0) 36 from the one at 324. Nearer than 45 is closed: above and below are free, left and right are not.
  const TOP = [216, 324];

  it("an imidazole's N-MOM at the ring's top: above and below free; above, the MOM a line over the N, its first letter over it", () => {
    expect(sidesOn("NMOM", TOP)).toEqual(["above", "below"]);
    expect(drawnOn("NMOM", TOP, "above")).toEqual({ text: "NMOM", atom: "N", stack: "above" });
    const { atoms, bonds } = onWays("NMOM", TOP, { labelSide: "above" });
    const t = buildTextLabels(atoms, opts(), bonds)[0];
    const set = labelSetOf(opts());
    const [n, mom] = placeLabel(t, 1, set);
    expect([n.text, mom.text]).toEqual(["N", "MOM"]);
    expect(mom.y - n.y).toBeCloseTo(set.stackSpacing, 9);
    // (the N's ink about the atom, all of the MOM's over it: an N is its capital's height, 0.7 of its size, centred on the atom)
    const ink = labelHulls(t, 1, set);
    const spans = ink.map((hull) => [Math.min(...hull.map((p) => p.y)), Math.max(...hull.map((p) => p.y))]);
    expect(spans.filter(([lo, hi]) => lo < 0 && hi > 0)).toHaveLength(1);
    expect(spans.filter(([lo]) => lo > 0.4)).toHaveLength(3);
  });

  it("the same with a third bond straight up: above not offered, and set there drawn as its bonds give it", () => {
    expect(sidesOn("NMOM", [...TOP, 90])).toEqual(["below"]);
    expect(drawnOn("NMOM", [...TOP, 90], "above")).toEqual(drawnOn("NMOM", [...TOP, 90]));
  });

  it("N-MOM at a pyrrolidine's foot, its bonds at 36 and 144 degrees, set below: the MOM under the N", () => {
    // (turned over: 90 - 54 and 90 + 54; below 126 from both, above 54)
    expect(sidesOn("NMOM", [36, 144])).toEqual(["above", "below"]);
    expect(drawnOn("NMOM", [36, 144], "below")).toEqual({ text: "NMOM", atom: "N", stack: "below" });
  });

  it("an N with both its bonds on its right, read leftward by them (MeN): set above, the N on its atom still and the Me over it", () => {
    // (an aziridine's: 60 degrees between them, at 330 and 30; above 60 from the nearer)
    expect(sidesOn("NMe", [330, 30])).toEqual(["left", "above", "below"]);
    expect(drawnOn("NMe", [330, 30])).toMatchObject({ text: "MeN", atom: "N", stack: undefined });
    expect(drawnOn("NMe", [330, 30], "above")).toEqual({ text: "NMe", atom: "N", stack: "above" });
  });

  it("set where the drawing puts it by itself: the same label, run for run", () => {
    // (the N at a chain's peak, a carbon beyond the right one straight up from it, across the row of NMOM: at 1.3, from -0.75 to 0.75)
    const beyond: [number, number, number][] = [[1, L * Math.cos(Math.PI / 6), L / 2]];
    const by = onWays("NMOM", [210, 330], {}, beyond);
    const set = onWays("NMOM", [210, 330], { labelSide: "above" }, beyond);
    const own = buildTextLabels(by.atoms, opts(), by.bonds)[0];
    expect(own.stack).toBe("above");
    expect(buildTextLabels(set.atoms, opts(), set.bonds)[0]).toEqual(own);
  });

  it("with a charge set at it, NMe2 and a +: the charge with it, and drawn once", () => {
    const { atoms, bonds } = onWays("NMe2", TOP, { labelSide: "above", charge: 1 });
    const texts = buildTextLabels(atoms, opts(), bonds);
    expect(texts[0]).toMatchObject({ stack: "above" });
    expect(texts.flatMap((t) => t.runs ?? []).filter((r) => r.mark === "charge")).toHaveLength(1);
  });

  it("not a group on one bond (OMe, CO2Et, NMe on a C=N), a name of its own (Boc, R), one written to its atom (Ph3P), or a chain's piece (OCH2O): left and right alone, set above drawn as their bonds give it", () => {
    // (one bond straight down: left, right and above clear of it)
    for (const el of ["OMe", "CO2Et", "NMe", "NMOM", "Boc", "Ph3P"]) {
      expect([el, sidesOn(el, [270])]).toEqual([el, ["left", "right"]]);
      expect(drawnOn(el, [270], "above")).toEqual(drawnOn(el, [270]));
    }
    expect(sidesOn("R", [270])).toBeUndefined();
    // (two bonds straight up and down: left and right clear of both)
    for (const el of ["Boc", "OCH2O"]) expect([el, sidesOn(el, [90, 270])]).toEqual([el, ["left", "right"]]);
    for (const el of ["Boc", "OCH2O"]) {
      expect(sidesOn(el, TOP)).toBeUndefined();
      expect(drawnOn(el, TOP, "above")).toEqual(drawnOn(el, TOP));
    }
  });

  it("every label of the dictionary, on two bonds: on two lines set by hand where it takes a line above, and nowhere else; and by itself only where it takes one", () => {
    const beyond: [number, number, number][] = [[1, L * Math.cos(Math.PI / 6), L / 2]];
    let taking = 0;
    for (const { label: el } of ABBREVIATIONS) {
      const plain = onWays(el, [210, 330], {}, beyond);
      const takes = !!groupSides(plain.atoms, plain.bonds, [0]).get(0)?.includes("above");
      if (takes) taking++;
      const set = onWays(el, [210, 330], { labelSide: "above" }, beyond);
      expect([el, buildTextLabels(set.atoms, opts(), set.bonds)[0].stack]).toEqual([el, takes ? "above" : undefined]);
      if (buildTextLabels(plain.atoms, opts(), plain.bonds)[0].stack) expect([el, takes]).toEqual([el, true]);
    }
    expect(taking).toBeGreaterThan(0);
  });
});

describe("the sides a label can be set to", () => {
  const atoms = (el: string, more: Partial<Atom> = {}): Atom[] => [
    { id: 1, x: 0, y: 0, el, ...more },
    { id: 2, x: L, y: 0, el: "C" },
  ];
  const one: Bond[] = [{ a1: 0, a2: 1, order: 1 }];
  it("of those its label takes, the ones no bond leaves toward (within 45 degrees): an O whose bond goes right, every side but right", () => {
    expect(labelSidesFree(atoms("O"), one, opts()).get(0)).toEqual(["left", "above", "below"]);
    expect(labelSidesFree(atoms("OMe"), one, opts()).get(0)).toEqual(["left"]);
    expect(labelSidesFree(atoms("Cl"), one, opts()).get(0)).toBeUndefined();
  });

  it("a bond at 45 degrees closes both sides it lies between", () => {
    const at45: Atom[] = [{ id: 1, x: 0, y: 0, el: "O" }, { id: 2, x: L, y: L, el: "C" }];
    expect(labelSidesFree(at45, one, opts()).get(0)).toEqual(["left", "below"]);
  });
});

describe("Clean-up's reckoning of a label set to a side", () => {
  it("an H's spot: where the side says, whatever the bonds", () => {
    const right = [{ x: 1, y: 0 }];
    expect(hydrogenSpot(right)).toEqual({ x: -0.5, y: 0 });
    expect(hydrogenSpot(right, "right")).toEqual({ x: 0.5, y: 0 });
    expect(hydrogenSpot(right, "above")).toEqual({ x: 0, y: 0.6 });
    expect(hydrogenSpot(right, "below")).toEqual({ x: 0, y: -0.6 });
  });

  it("a name's box: on the side set, not turned to where it runs into less", () => {
    const g = { x: [0, 1], y: [0, 0], edges: [[0, 1] as const], elements: ["OMe", "C"] };
    expect(namesLaid(g, 1).get(0)?.left).toBe(true);
    expect(namesLaid({ ...g, sides: ["right", undefined] }, 1).get(0)?.left).toBe(false);
  });

  it("a name on two lines: its box over its atom, the line's height more, and no further to the side than its group; its ink the N, and the group over it", () => {
    // (NMOM on its row: half a letter and three of 0.42, 0.25 + 1.26 = 1.51 to the right. Over the N the MOM begins half a letter to the
    //  N's left: 1.26 - 0.17 = 1.09. The line is 0.6 up, each 0.3 either way: from -0.3 to 0.9)
    const near = (b: { x0: number; x1: number; y0: number; y1: number }) => [b.x0, b.x1, b.y0, b.y1].map((v) => Math.round(v * 100) / 100);
    expect(near(nameBox("NMOM", false))).toEqual([-0.25, 1.51, -0.3, 0.3]);
    expect(near(nameBox("NMOM", false, "above"))).toEqual([-0.25, 1.09, -0.3, 0.9]);
    expect(near(nameBox("NMOM", false, "below"))).toEqual([-0.25, 1.09, -0.9, 0.3]);
    const g = { x: [0, -0.8, 0.8], y: [0, -0.6, -0.6], edges: [[0, 1], [0, 2]] as const, elements: ["NMOM", "C", "C"] };
    expect(near(namesLaid({ ...g, sides: ["above", undefined, undefined] }, 1).get(0)!.box)).toEqual([-0.25, 1.09, -0.3, 0.9]);
    expect(inkBoxes("NMOM", 0, [], "above").map(near)).toEqual([[-0.25, 0.25, -0.3, 0.3], [-0.25, 1.09, 0.3, 0.9]]);
  });
});
