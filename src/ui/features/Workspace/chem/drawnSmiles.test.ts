import { describe, expect, it } from "vitest";
import type { Atom, Bond, Model } from "../store/types";
import { drawnSmiles, drawnStereo, drawnWritten, oxygenOnMetals } from "./drawnSmiles";
import { identityInputOf, lentFormDrawn } from "./identityOf";
import { undrawnHydrogens } from "./drawing";
import { readSmiles } from "../../../../lib/chem/smiles";
import { identity } from "../../../../lib/chem/identity";
import { measured } from "../../../../testing/timeouts";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { namedArriving } from "../utils/quickAddSmiles";
import { implicitHydrogens } from "../../../../lib/chem/molecule";

// Drawings in a structure's own coordinates, y up, bonds about 1.5 long.
const at = (id: number, el: string, x: number, y: number, extra: Partial<Atom> = {}): Atom => ({ id, el, x, y, r: 0.9, ...extra }) as Atom;
const bond = (id: number, a: number, b: number, order: 1 | 2 | 3 = 1, extra: Partial<Bond> = {}): Bond => ({ id, a, b, order, ...extra });

/** CH3-CH2- with `label` typed on the atom after them. */
const ethylWith = (label: string): Model => ({
  atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, label, 2.6, 0)],
  bonds: [bond(4, 1, 2), bond(5, 2, 3)],
});

describe("a structure drawn, as Meno writes it as SMILES (drawnWritten)", () => {
  it("writes a label that stands for a group as the group's atoms, as the drawing's identity reads it", () => {
    // (ethanol, ethylbenzene, nitroethane - its nitro charge-separated, N+ and O- - tert-butyl propanoate and propanenitrile:
    //  the group a label names, bonded by the atom its bond comes into; Kekulé form, as every ring is written here)
    expect(drawnSmiles(ethylWith("OH"))).toBe("CCO");
    expect(drawnSmiles(ethylWith("Ph"))).toBe("CCC1=CC=CC=C1");
    expect(drawnSmiles(ethylWith("NO2"))).toBe("CC[N+](=O)[O-]");
    expect(drawnSmiles(ethylWith("Boc"))).toBe("CCC(=O)OC(C)(C)C");
    expect(drawnSmiles(ethylWith("CN"))).toBe("CCC#N");
  });

  it("writes a label that names no group - an R group, any other text - as *", () => {
    expect(drawnSmiles(ethylWith("R"))).toBe("CC*");
    expect(drawnSmiles(ethylWith("Xyz"))).toBe("CC*");
  });

  it("writes a cage in perspective the same with another structure beside it as alone", () => {
    // (gelsemine, its ring drawn in depth, one ring atom dragged nearly onto the next: which of the solids it could be drawn from it is read
    //  by is a matter of the cage alone. Glycine beside it)
    const deep = (z: number): Partial<Atom> => ({ z });
    const centre = (z: number): Partial<Atom> => ({ z, stereoCentre: true });
    const atoms = [
      at(1, "C", -3.47, 3.67, deep(1.91)), at(2, "N", -2.85, 1.98, deep(1.91)), at(3, "C", -4.18, 0.76, deep(0.72)), at(4, "C", -2.75, -0.32, centre(-0.18)),
      at(5, "C", -1.85, 1.24, centre(-1.29)), at(6, "C", -0.11, 0.77, deep(-2.14)), at(7, "C", 1.63, 1.24, centre(-0.96)), at(8, "C", 0.73, -0.32, deep(0.54)),
      at(9, "C", -1.01, 0.14, centre(1.13)), at(10, "C", -1.23, 0.25, centre(1.47)), at(11, "C", -1.85, 3.11, centre(-0.19)), at(12, "C", -0.1, 3.55, deep(-0.51)),
      at(13, "O", 1.63, 3.04, deep(-0.62)), at(14, "C", 2.48, -0.74, deep(0.54)), at(15, "C", 3.96, 0.28, deep(0.54)), at(16, "C", 5.59, -0.5, deep(0.54)),
      at(17, "C", 5.73, -2.29, deep(0.54)), at(18, "C", 4.24, -3.31, deep(0.54)), at(19, "C", 2.62, -2.54, deep(0.54)), at(20, "N", 0.96, -3.23, deep(0.54)),
      at(21, "C", -0.21, -1.86, deep(0.54)), at(22, "O", -2.01, -2, deep(0.54)), at(23, "C", -3.21, -2.06, deep(-0.18)), at(24, "C", -4.95, -2.53),
    ];
    const pairs: [number, number, 2?][] = [
      [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [4, 9], [9, 10], [2, 10], [10, 11], [5, 11], [11, 12],
      [12, 13], [7, 13], [8, 14], [14, 15, 2], [15, 16], [16, 17, 2], [17, 18], [18, 19, 2], [14, 19], [19, 20], [20, 21], [8, 21], [21, 22, 2], [4, 23],
      [23, 24, 2],
    ];
    const wedged = new Map<string, Partial<Bond>>([["8-14", { stereo: "up", narrow: 8 }], ["8-21", { stereo: "down", narrow: 8 }]]);
    const cage: Model = { atoms, bonds: pairs.map(([p, q, order], k) => bond(100 + k, p, q, order ?? 1, wedged.get(`${p}-${q}`) ?? {})) };
    const glycine: Model = {
      atoms: [at(201, "N", 58.4, 0.9), at(202, "C", 60, 0), at(203, "C", 61.6, 0.9), at(204, "O", 61.6, 2.7), at(205, "O", 63.1, 0)],
      bonds: [bond(301, 201, 202), bond(302, 202, 203), bond(303, 203, 204, 2), bond(304, 203, 205)],
    };
    const gelsemine = "CN1C[C@]2([C@@H]3C[C@@H]4[C@]5([C@H]2[C@H]1[C@H]3CO4)C1=CC=CC=C1NC5=O)C=C";
    expect(drawnSmiles(cage)).toBe(gelsemine);
    expect(drawnSmiles({ atoms: [...cage.atoms, ...glycine.atoms], bonds: [...cage.bonds, ...glycine.bonds] })!.split(".")).toEqual([gelsemine, drawnSmiles(glycine)]);
    expect(drawnSmiles({ atoms: [...glycine.atoms, ...cage.atoms], bonds: [...glycine.bonds, ...cage.bonds] })!.split(".")).toContain(gelsemine);
  }, measured(300));

  it("writes an atom mapped to a reaction's atom with its map number in its bracket, with its hydrogens", () => {
    // (ethanol, its CH3 mapped 1 and its OH 2: [CH3:1] and [OH:2], the CH2 between plain)
    const ethanol: Model = { atoms: [at(1, "C", 0, 0, { map: 1 }), at(2, "C", 1.3, 0.75), at(3, "O", 2.6, 0, { map: 2 })], bonds: [bond(4, 1, 2), bond(5, 2, 3)] };
    expect(drawnSmiles(ethanol)).toBe("[CH3:1]C[OH:2]");
  });

  it("leaves a hydrogen bond out: two waters drawn with one between them are two molecules", () => {
    // (H2O, its H drawn, bonded to that H by a hydrogen bond, then H2O: the hydrogen bond is no bond of either molecule - the
    //  first O keeps its two H, one drawn and one not, and the H drawn has one bond, to its own O)
    const dimer: Model = {
      atoms: [at(1, "O", 0, 0), at(2, "H", 1, 0), at(3, "O", 2.5, 0)],
      bonds: [bond(4, 1, 2), bond(5, 2, 3, 1, { hydrogen: true })],
    };
    expect(drawnSmiles(dimer)).toBe("O[H].O");
  });

  it("writes no configuration where the drawing's wedge states none, and says it is drawn", () => {
    // (a protonated amine, its N carrying an H and three groups, one wedged: the proton comes off and the N turns over - no
    //  configuration; nor at a plain amine's N with a wedge)
    const nitrogen = (charge: number): Model => ({
      atoms: [at(1, "N", 0, 0, charge ? { charge } : {}), at(2, "C", 0, 1.5), at(3, "C", 1.3, -0.75), at(4, "C", -1.3, -0.75), at(5, "C", 2.6, 0), at(6, "C", -2.6, 0), at(7, "C", -3.9, -0.75)],
      bonds: [bond(10, 1, 2, 1, { stereo: "up" }), bond(11, 1, 3), bond(12, 1, 4), bond(13, 3, 5), bond(14, 4, 6), bond(15, 6, 7)],
    });
    expect(drawnWritten(nitrogen(1))).toMatchObject({ smiles: "[NH+](C)(CC)CCC", left: true });
    expect(drawnWritten(nitrogen(0))).toMatchObject({ smiles: "N(C)(CC)CCC", left: true });
  });

  it("keeps a lone pair's centre that holds its configuration: a sulfoxide's S, an oxaziridine's N", () => {
    // (ethyl methyl sulfoxide, O up, CH3 lower right wedged toward the viewer, ethyl lower left: the lone pair behind. Seen from
    //  the O, written first, the lone pair, CH3 and ethyl go clockwise - @@; the CH3 hashed, its mirror image, @)
    const sulfoxide = (stereo: "up" | "down"): Model => ({
      atoms: [at(1, "S", 0, 0), at(2, "O", 0, 1.5), at(3, "C", 1.3, -0.75), at(4, "C", -1.3, -0.75), at(5, "C", -2.6, 0)],
      bonds: [bond(10, 1, 2, 2), bond(11, 1, 3, 1, { stereo }), bond(12, 1, 4), bond(13, 4, 5)],
    });
    expect(drawnWritten(sulfoxide("up"))).toMatchObject({ smiles: "O=[S@@](C)CC", left: false });
    expect(drawnSmiles(sulfoxide("down"))).toBe("O=[S@](C)CC");
    // (2,3,3-trimethyloxaziridine, the N's methyl wedged: the ring holds the N from turning over - kept; its mirror image the other mark)
    const oxaziridine = (stereo: "up" | "down"): Model => ({
      atoms: [at(1, "N", 0, 0), at(2, "O", 0.75, 1.3), at(3, "C", 1.5, 0), at(4, "C", -1.4, -0.5), at(5, "C", 2.9, 0.5), at(6, "C", 1.5, -1.5)],
      bonds: [bond(10, 1, 2), bond(11, 2, 3), bond(12, 3, 1), bond(13, 1, 4, 1, { stereo }), bond(14, 3, 5), bond(15, 3, 6)],
    });
    expect(drawnWritten(oxaziridine("up"))).toMatchObject({ smiles: "O1[N@@](C1(C)C)C", left: false });
    expect(drawnSmiles(oxaziridine("down"))).toBe("O1[N@](C1(C)C)C");
  });

  it("reads a hashed wedge between two centres at its narrow end, and a hashed plain line as stating nothing", () => {
    // (2-chloro-3-fluorobutane, the C2-C3 bond hashed, narrow at C2: it says C2's configuration - C3 is behind it - and nothing
    //  of C3, which has no mark of its own; drawn as a hashed line with no narrow end, it states neither)
    const butane = (extra: Partial<Bond>): Model => ({
      atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "C", 2.6, 0), at(4, "C", 3.9, 0.75), at(5, "Cl", 1.3, 2.25), at(6, "F", 2.6, -1.5)],
      bonds: [bond(7, 1, 2), bond(8, 2, 3, 1, extra), bond(9, 3, 4), bond(10, 2, 5), bond(11, 3, 6)],
    });
    expect(drawnSmiles(butane({ stereo: "down", narrow: 2 }))).toBe("C[C@@H](C(C)F)Cl");
    expect(drawnSmiles(butane({ stereo: "up", narrow: 2 }))).toBe("C[C@H](C(C)F)Cl");
    expect(drawnSmiles(butane({ display: "hashed" }))).toBe("CC(C(C)F)Cl");
    expect(drawnStereo(butane({ display: "hashed" }))).toBe(false);
  });
});

describe("a structure's atoms in the order its SMILES writes them, and what it does not write (drawnWritten)", () => {
  it("gives the atoms by id in the order written - each atom a label stands for by the label's own, once for each", () => {
    // (OMe: its O the label's atom, its methyl drawn out of the label; Ph: six carbons, all the label's)
    expect(drawnWritten(ethylWith("OMe"))).toMatchObject({ smiles: "CCOC", order: [1, 2, 3, 3] });
    expect(drawnWritten(ethylWith("Ph"))).toMatchObject({ smiles: "CCC1=CC=CC=C1", order: [1, 2, 3, 3, 3, 3, 3, 3] });
  });

  it("names what the drawing states and the text does not write: a centre in an AND group, a wedge that states nothing - and an allene's axis, which it writes", () => {
    // ((R)-butan-2-ol, its O wedged at C2 (1): written - and drawn in an AND group, the SMILES would state one of the two, so not)
    const L = 1.5;
    const p = (deg: number) => ({ x: L * Math.cos((deg * Math.PI) / 180), y: L * Math.sin((deg * Math.PI) / 180) });
    const butanol = (extra: Partial<Atom> = {}): Model => ({
      atoms: [at(1, "C", 0, 0, extra), at(2, "C", p(210).x, p(210).y), at(3, "C", p(330).x, p(330).y), at(4, "O", p(90).x, p(90).y), at(5, "C", p(330).x + 1.3, p(330).y + 0.75)],
      bonds: [bond(10, 1, 2), bond(11, 1, 3), bond(12, 1, 4, 1, { stereo: "up", narrow: 1 }), bond(13, 3, 5)],
    });
    expect(drawnWritten(butanol())).toMatchObject({ smiles: "[C@@H](C)(CC)O", left: false, order: [1, 2, 3, 5, 4], unwritten: { atoms: [], bonds: [] } });
    expect(drawnWritten(butanol({ stereoGroup: { kind: "and", n: 1 } }))).toMatchObject({ smiles: "C(C)(CC)O", left: true, unwritten: { atoms: [1], bonds: [] } });
    // (a protonated amine's N wedged: no configuration it keeps - the wedge said, not written)
    const amine: Model = {
      atoms: [at(1, "N", 0, 0, { charge: 1 }), at(2, "C", 0, 1.5), at(3, "C", 1.3, -0.75), at(4, "C", -1.3, -0.75), at(5, "C", 2.6, 0), at(6, "C", -2.6, 0), at(7, "C", -3.9, -0.75)],
      bonds: [bond(10, 1, 2, 1, { stereo: "up" }), bond(11, 1, 3), bond(12, 1, 4), bond(13, 3, 5), bond(14, 4, 6), bond(15, 6, 7)],
    };
    expect(drawnWritten(amine)).toMatchObject({ smiles: "[NH+](C)(CC)CCC", order: [1, 2, 3, 5, 4, 6, 7], unwritten: { atoms: [1], bonds: [] } });
    // (4-methylhexa-2,3-diene, its end wedged: seen from the first methyl its H, the methyl toward the reader and the ethyl go round clockwise - and in an AND group, named by its two double bonds)
    const allene: Model = {
      atoms: [at(1, "C", 0, 0), at(2, "C", 1.3, 0.75), at(3, "C", 2.6, 0.75), at(4, "C", 3.9, 0.75), at(5, "C", 5.2, 0), at(6, "C", 5.2, 1.5), at(7, "C", 6.5, 2.25)],
      bonds: [bond(10, 1, 2), bond(11, 2, 3, 2), bond(12, 3, 4, 2), bond(13, 4, 5, 1, { stereo: "up" }), bond(14, 4, 6), bond(15, 6, 7)],
    };
    expect(drawnWritten(allene)).toMatchObject({ smiles: "CC=[C@@]=C(C)CC", left: false, unwritten: { atoms: [], bonds: [] } });
    const grouped = { ...allene, atoms: allene.atoms.map((a) => (a.id === 4 ? { ...a, stereoGroup: { kind: "and" as const, n: 1 } } : a)) };
    expect(drawnWritten(grouped)).toMatchObject({ smiles: "CC=C=C(C)CC", left: true, unwritten: { atoms: [], bonds: [11, 12] } });
  });
});

describe("a lent bond as Meno writes it from the drawing (drawnWritten)", () => {
  const D = { dative: true };
  // (trimethylamine oxide, N lending to O: drawn with its arrow alone, or with its charges as well)
  const amineOxide = (n = 0, o = 0): Model => ({
    atoms: [at(1, "C", 0, 1.5), at(2, "N", 0, 0, n ? { charge: n } : {}), at(3, "C", -1.3, -0.75), at(4, "C", 1.3, -0.75), at(5, "O", 1.5, 0, o ? { charge: o } : {})],
    bonds: [bond(10, 2, 1), bond(11, 2, 3), bond(12, 2, 4), bond(13, 2, 5, 1, D)],
  });
  // (a carbonyl on a nickel, the C lending: Ni<-C#O, drawn with an arrow or a plain coordination line, with or without C- and O+)
  const carbonyl = (lent: Partial<Bond>, c = 0, o = 0): Model => ({
    atoms: [at(1, "Ni", 0, 0), at(2, "C", 1.5, 0, c ? { charge: c } : {}), at(3, "O", 3, 0, o ? { charge: o } : {})],
    bonds: [bond(10, 2, 1, 1, lent), bond(11, 2, 3, 3)],
  });
  // (PtCl2 with two donors, each lending to the Pt: two phosphines, or one ethylenediamine closing a ring through the metal)
  const platinum = (lent: Partial<Bond>): Model => ({
    atoms: [at(1, "Pt", 0, 0), at(2, "Cl", -1.5, 0), at(3, "Cl", 0, -1.5), at(4, "P", 1.5, 0), at(5, "P", 0, 1.5)],
    bonds: [bond(10, 1, 2), bond(11, 1, 3), bond(12, 4, 1, 1, lent), bond(13, 5, 1, 1, lent)],
  });
  const chelate: Model = {
    atoms: [at(1, "Pt", 0, 0), at(2, "Cl", -1.5, 0), at(3, "Cl", -1.5, -1.5), at(4, "N", 1.0, 1.0), at(5, "C", 2.3, 0.6), at(6, "C", 2.3, -0.8), at(7, "N", 1.0, -1.1)],
    bonds: [bond(10, 1, 2), bond(11, 1, 3), bond(12, 4, 1, 1, D), bond(13, 4, 5), bond(14, 5, 6), bond(15, 6, 7), bond(16, 7, 1, 1, D)],
  };
  const sulfur = (oxygens: number): Model => ({
    atoms: [at(1, "C", 0, 0), at(2, "S", 1.3, 0.75), at(3, "C", 2.6, 0), ...Array.from({ length: oxygens }, (_, k) => at(4 + k, "O", 1.3 - k, 2.25 - k * 0.4))],
    bonds: [bond(10, 1, 2), bond(11, 2, 3), ...Array.from({ length: oxygens }, (_, k) => bond(12 + k, 2, 4 + k, 1, D))],
  });

  it("writes a lent bond between two main-group atoms with its charges, on a single bond", () => {
    // (the arrow lends the N's pair to the O: N+ of four bonds and no H, O- of one and no H - the text of the drawing with charges)
    expect(drawnWritten(amineOxide())).toMatchObject({ smiles: "C[N+](C)(C)[O-]", left: false });
    // (the arrow drawn with both charges as well says one thing twice: written once)
    expect(drawnSmiles(amineOxide(1, -1))).toBe("C[N+](C)(C)[O-]");
    // (nitromethane, its second O drawn on an arrow; H3N->BH3; Me2S->O; Me2S with two arrows, the sulfone's charges S 2+ and two O-)
    const nitro: Model = { atoms: [at(1, "C", 0, 0), at(2, "N", 1.3, 0.75), at(3, "O", 2.6, 0), at(4, "O", 1.3, 2.25)], bonds: [bond(10, 1, 2), bond(11, 2, 3, 2), bond(12, 2, 4, 1, D)] };
    expect(drawnSmiles(nitro)).toBe("C[N+](=O)[O-]");
    expect(drawnSmiles({ atoms: [at(1, "N", 0, 0), at(2, "B", 1.5, 0)], bonds: [bond(10, 1, 2, 1, D)] })).toBe("[NH3+][BH3-]");
    expect(drawnSmiles(sulfur(1))).toBe("C[S+](C)[O-]");
    expect(drawnSmiles(sulfur(2))).toBe("C[S+2](C)([O-])[O-]");
  });

  it("writes a lent bond to a metal as ->, its arrow at the metal, both atoms in brackets with their hydrogens", () => {
    // (the carbonyl as drawn: no charge on C or O, none written; C has none of its own H - lending its pair and triply bonded)
    expect(drawnWritten(carbonyl(D))).toMatchObject({ smiles: "[Ni]<-[C]#O", left: false });
    expect(drawnSmiles(carbonyl(D, -1, 1))).toBe("[Ni]<-[C-]#[O+]");
    // (a plain coordination line between them gives the arrow's text: the C, which takes no pair, is the one that lends)
    expect(drawnSmiles(carbonyl({ coordination: true }))).toBe("[Ni]<-[C]#O");
    // (cis-PtCl2(PH3)2, the Pt first: each P lends, three H on each; its two P side by side, the four the way round they are written: @SP1)
    expect(drawnWritten(platinum(D))).toMatchObject({ smiles: "[Pt@SP1](<-[PH3])(<-[PH3])(Cl)Cl", left: false });
    // (PtCl2(en): the chelate's ring closes on its own C-N bond, not on a metal's)
    expect(drawnSmiles(chelate)).toBe("[Pt](<-[NH2]CC1)(<-[NH2]1)(Cl)Cl");
    // (Me2O->AlCl3, the C first: the O lends; aluminium takes a pair as a metal does, so ->; a platinum lending to a gold and to a BH3)
    const etherate: Model = {
      atoms: [at(1, "C", 0, 0), at(2, "O", 1.3, 0.75), at(3, "C", 2.6, 0), at(4, "Al", 1.3, 2.25), at(5, "Cl", 0, 3), at(6, "Cl", 2.6, 3), at(7, "Cl", 1.3, 3.75)],
      bonds: [bond(10, 1, 2), bond(11, 2, 3), bond(12, 2, 4, 1, D), bond(13, 4, 5), bond(14, 4, 6), bond(15, 4, 7)],
    };
    expect(drawnSmiles(etherate)).toBe("C[O](->[Al](Cl)(Cl)Cl)C");
    expect(drawnSmiles({ atoms: [at(1, "Pt", 0, 0), at(2, "Au", 1.5, 0)], bonds: [bond(10, 1, 2, 1, D)] })).toBe("[Pt]->[Au]");
    expect(drawnSmiles({ atoms: [at(1, "Pt", 0, 0), at(2, "B", 1.5, 0)], bonds: [bond(10, 1, 2, 1, D)] })).toBe("[Pt]->[BH3]");
  });

  it("writes a text that, read back, is the drawing's compound - the same identity", () => {
    // (each text read by Meno's reader, each atom's hydrogens as stated or, written plainly, by its valence, and its identity taken:
    //  the same as the drawing's own - read as the writer reads its own text back: a CO drawn with its O uncharged has an O of more
    //  bonds than the page lets it take, and a typed SMILES of one is refused)
    const identityOfText = (text: string): string => {
      const read = readSmiles(text, { overBonded: "read" });
      const sum = (i: number) => read.bonds.reduce((s, b) => s + (b.a1 === i || b.a2 === i ? b.order : 0), 0);
      return identity({
        atoms: read.atoms.map((a, i) => ({ el: a.el, ...(a.charge ? { charge: a.charge } : {}), hs: a.hs ?? implicitHydrogens(a.el, sum(i), a.charge ?? 0) })),
        bonds: read.bonds.map((b) => ({ a: b.a1, b: b.a2, order: b.order })),
      }).text;
    };
    for (const drawn of [amineOxide(), amineOxide(1, -1), carbonyl(D), carbonyl(D, -1, 1), platinum(D), chelate, sulfur(1), sulfur(2)]) {
      const { input } = identityInputOf(drawn);
      const { arrangements: _across, ...plain } = input;
      expect(identityOfText(drawnSmiles(drawn))).toBe(identity(plain).text);
    }
  });

  it("counts at an atom written with its charges the hydrogens the page counts there", () => {
    // (the form's count at the N and the O of an amine oxide, the N and B of an amine-borane: the page's own)
    const borane: Model = { atoms: [at(1, "N", 0, 0), at(2, "B", 1.5, 0)], bonds: [bond(10, 1, 2, 1, D)] };
    for (const drawn of [amineOxide(), borane, sulfur(1)]) {
      const form = lentFormDrawn(drawn);
      expect(drawn.atoms.map((a) => undrawnHydrogens(form).get(a.id))).toEqual(drawn.atoms.map((a) => undrawnHydrogens(drawn).get(a.id)));
    }
  });
});

describe("a carbonyl whose O a metal is bound to", () => {
  it("has no cis or trans: none is said to be left out - bridging acetates of a palladacycle's dimer, an amide on a metal", async () => {
    for (const name of ["[Pd(OAc)(ppy)]2", "[Pd(OAc)(allyl)]2"]) {
      const m = await namedArriving(name, styleOf(DEFAULT_STYLE_CHOICE), new AbortController().signal);
      const written = drawnWritten({ atoms: m.atoms as Atom[], bonds: m.bonds as Bond[] });
      expect(written.smiles, name).toMatch(/Pd.*Pd/);
      expect([written.left, written.unwritten], name).toEqual([false, { atoms: [], bonds: [] }]);
    }
    // (N-methylformamide's O on a palladium: drawn with an arrow, and as a plain line)
    const at = (id: number, x: number, y: number, el: string, charge?: number): Atom => ({ id, x, y, el, ...(charge ? { charge } : {}) }) as Atom;
    const amide = (metalBond: object, o?: number, pd?: number): Model => ({
      atoms: [at(1, 0, 0, "C"), at(2, 1.3, 0.75, "O", o), at(3, -1.3, 0.75, "N"), at(4, 2.6, 0, "Pd", pd), at(5, -2.6, 0, "C"), at(6, 3.9, 0.75, "Cl"), at(7, 2.6, -1.5, "Cl")],
      bonds: [{ id: 1, a: 1, b: 2, order: 2 }, { id: 2, a: 1, b: 3, order: 1 }, { id: 3, a: 2, b: 4, order: 1, ...metalBond }, { id: 4, a: 3, b: 5, order: 1 }, { id: 5, a: 4, b: 6, order: 1 }, { id: 6, a: 4, b: 7, order: 1 }] as Bond[],
    });
    for (const m of [amide({ dative: true }), amide({}, 1, -1)]) expect(drawnStereo(m)).toBe(false);
  });

  it("is one whose O holds nothing but metals beside its C=O: not a methyl oxocarbenium's, nor an imine's N", () => {
    const [C, O, Pd, N] = ["C", "O", "Pd", "N"];
    const of = (els: string[], bonds: [number, number, number][]) => oxygenOnMetals(1, bonds.map(([a1, a2, order]) => ({ a1, a2, order })), (i) => els[i]);
    expect(of([C, O, Pd], [[0, 1, 2], [1, 2, 1]])).toBe(true);
    expect(of([C, O, Pd, Pd], [[0, 1, 2], [2, 1, 1], [1, 3, 1]])).toBe(true);
    expect(of([C, O, C], [[0, 1, 2], [1, 2, 1]])).toBe(false);
    expect(of([C, N, Pd], [[0, 1, 2], [1, 2, 1]])).toBe(false);
  });
});
