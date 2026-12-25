import { describe, expect, it } from "vitest";
import { inventedChain, type InventedResidue } from "../../testing/inventedChain";
import { bareOf, chainHydrogens, chainHydrogensInTurns, chainsSurvey, chainsTotal, FORMS, type ChainMolecule, type Chosen, type SiteKind } from "./chainHydrogens";
import { RESIDUES } from "./chainResidues";
import { chainResidues } from "./residueBonds";
import { opposite, torsionOf, type Point } from "./placeHydrogens";

/** The chains' hydrogens with each site as it stands at first, a histidine's on its delta nitrogen - or by kind. */
function put(m: ChainMolecule, by: Partial<Record<SiteKind, string>> = {}) {
  const survey = chainsSurvey(m);
  const chosen: Chosen = survey.sites.map((s) => by[s.kind] ?? s.start ?? "delta");
  const r = chainHydrogens(m, chosen)!;
  expect(chainsTotal(m, chosen)).toEqual({ hydrogens: r.hydrogens.length, charge: [...r.charges.values()].reduce((a, b) => a + b, 0) });
  const bp = m.biopolymer;
  /** A residue's hydrogens, by name, as the entry's order has them. */
  const of = (seq: number, chain = "A") => r.hydrogens.filter((h) => bp.residues[bp.residueOf[h.on]].seq === seq && bp.residues[bp.residueOf[h.on]].chain === chain);
  const charge = (seq: number) => [...r.charges].reduce((s, [i, c]) => (bp.residues[bp.residueOf[i]].seq === seq ? s + c : s), 0);
  return { ...r, survey, of, charge, names: (seq: number, chain?: string) => of(seq, chain).map((h) => h.name).sort() };
}
const at = (m: ChainMolecule, seq: number, name: string) => m.atoms[m.atoms.findIndex((_, i) => m.biopolymer.names[i] === name && m.biopolymer.residues[m.biopolymer.residueOf[i]].seq === seq)];
/** The same, where a test has an `at` of its own. */
const atOf = at;
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const angle = (a: Point, b: Point, c: Point) => {
  const [u, v] = [a, c].map((p) => ({ x: p.x - b.x, y: p.y - b.y, z: p.z - b.z }));
  return (Math.acos((u.x * v.x + u.y * v.y + u.z * v.z) / (Math.hypot(u.x, u.y, u.z) * Math.hypot(v.x, v.y, v.z))) * 180) / Math.PI;
};
const three = (name: string): InventedResidue[] => [{ name: "GLY" }, { name }, { name: "GLY", end: true }];

describe("the hydrogens of a protein's residues", () => {
  // (each within a chain, as at pH 7: its formula's hydrogens, and its charge)
  const WITHIN: Record<string, [number, number, string]> = {
    ALA: [5, 0, "H HA HB1 HB2 HB3"],
    ARG: [13, 1, "H HA HB2 HB3 HD2 HD3 HE HG2 HG3 HH11 HH12 HH21 HH22"],
    ASN: [6, 0, "H HA HB2 HB3 HD21 HD22"],
    ASP: [4, -1, "H HA HB2 HB3"],
    CYS: [5, 0, "H HA HB2 HB3 HG"],
    GLN: [8, 0, "H HA HB2 HB3 HE21 HE22 HG2 HG3"],
    GLU: [6, -1, "H HA HB2 HB3 HG2 HG3"],
    GLY: [3, 0, "H HA2 HA3"],
    HIS: [7, 0, "H HA HB2 HB3 HD1 HD2 HE1"],
    ILE: [11, 0, "H HA HB HD11 HD12 HD13 HG12 HG13 HG21 HG22 HG23"],
    LEU: [11, 0, "H HA HB2 HB3 HD11 HD12 HD13 HD21 HD22 HD23 HG"],
    LYS: [13, 1, "H HA HB2 HB3 HD2 HD3 HE2 HE3 HG2 HG3 HZ1 HZ2 HZ3"],
    MET: [9, 0, "H HA HB2 HB3 HE1 HE2 HE3 HG2 HG3"],
    MSE: [9, 0, "H HA HB2 HB3 HE1 HE2 HE3 HG2 HG3"],
    PHE: [9, 0, "H HA HB2 HB3 HD1 HD2 HE1 HE2 HZ"],
    PRO: [7, 0, "HA HB2 HB3 HD2 HD3 HG2 HG3"],
    SER: [5, 0, "H HA HB2 HB3 HG"],
    THR: [7, 0, "H HA HB HG1 HG21 HG22 HG23"],
    TRP: [10, 0, "H HA HB2 HB3 HD1 HE1 HE3 HH2 HZ2 HZ3"],
    TYR: [9, 0, "H HA HB2 HB3 HD1 HD2 HE1 HE2 HH"],
    VAL: [9, 0, "H HA HB HG11 HG12 HG13 HG21 HG22 HG23"],
  };
  it.each(Object.entries(WITHIN))("gives %s its own, by name", (name, [n, charge, names]) => {
    const m = inventedChain(three(name));
    const r = put(m);
    expect(r.survey.left).toEqual([]);
    expect(r.names(2)).toEqual(names.split(" "));
    expect([r.names(2).length, r.charge(2)]).toEqual([n, charge]);
    // (its ends: an ammonium and a carboxylate)
    expect([r.names(1), r.charge(1)]).toEqual([["H1", "H2", "H3", "HA2", "HA3"], 1]);
    expect([r.names(3), r.charge(3)]).toEqual([["H", "HA2", "HA3"], -1]);
  });
  it("covers every amino acid of its table", () => {
    expect(Object.keys(WITHIN).sort()).toEqual([...RESIDUES].flatMap(([n, k]) => (k.type === "protein" ? [n] : [])).sort());
  });
});

describe("what is asked", () => {
  it("asks of a histidine, its place not chosen; the rest stand as they are at pH 7", () => {
    const m = inventedChain([{ name: "ASP" }, { name: "HIS" }, { name: "LYS" }, { name: "CYS", end: true }]);
    const { sites } = chainsSurvey(m);
    expect(sites.map((s) => [m.biopolymer.residues[s.residue].seq, s.kind, s.start])).toEqual([
      [1, "start", "charged"],
      [1, "asp", "charged"],
      [2, "his", null],
      [3, "lys", "charged"],
      [4, "end", "charged"],
      [4, "cys", "thiol"],
    ]);
    expect(chainHydrogens(m, sites.map((s) => s.start))).toBeNull();
    expect(chainsTotal(m, sites.map((s) => s.start))).toBeNull();
  });
  // (each way: its hydrogens beside the others of its residue, and its charge)
  const WAYS: [string, SiteKind, string, string, string, number][] = [
    ["HIS", "his", "delta", "ND1 NE2", "HD1", 0],
    ["HIS", "his", "epsilon", "ND1 NE2", "HE2", 0],
    ["HIS", "his", "both", "ND1 NE2", "HD1 HE2", 1],
    ["ASP", "asp", "charged", "OD1 OD2", "", -1],
    ["ASP", "asp", "first", "OD1 OD2", "HD1", 0],
    ["ASP", "asp", "second", "OD1 OD2", "HD2", 0],
    ["GLU", "glu", "charged", "OE1 OE2", "", -1],
    ["GLU", "glu", "first", "OE1 OE2", "HE1", 0],
    ["GLU", "glu", "second", "OE1 OE2", "HE2", 0],
    ["LYS", "lys", "charged", "NZ", "HZ1 HZ2 HZ3", 1],
    ["LYS", "lys", "neutral", "NZ", "HZ1 HZ2", 0],
    ["ARG", "arg", "charged", "NE NH1 NH2", "HE HH11 HH12 HH21 HH22", 1],
    ["ARG", "arg", "ne", "NE NH1 NH2", "HH11 HH12 HH21 HH22", 0],
    ["ARG", "arg", "nh1", "NE NH1 NH2", "HE HH11 HH21 HH22", 0],
    ["ARG", "arg", "nh2", "NE NH1 NH2", "HE HH11 HH12 HH21", 0],
    ["CYS", "cys", "thiol", "SG", "HG", 0],
    ["CYS", "cys", "thiolate", "SG", "", -1],
  ];
  it.each(WAYS)("%s, %s %s", (name, kind, key, on, names, charge) => {
    const m = inventedChain(three(name));
    const r = put(m, { [kind]: key });
    const atoms = on.split(" ").map((n) => at(m, 2, n));
    expect(r.of(2).filter((h) => atoms.includes(m.atoms[h.on])).map((h) => h.name)).toEqual(names ? names.split(" ") : []);
    expect(r.charge(2)).toBe(charge);
    expect(FORMS[kind].find((f) => f.key === key)!.charge).toBe(charge);
    // (every atom's bonds and hydrogens fill its valence, at its charge)
    const valence: Record<string, number> = { C: 4, N: 3, O: 2, S: 2 };
    m.atoms.forEach((a, i) => {
      const bonds = m.bonds.reduce((s, b, k) => s + (b.a1 === i || b.a2 === i ? (r.orders.get(k) ?? 1) : 0), 0);
      expect(bonds + r.hydrogens.filter((h) => h.on === i).length).toBe(valence[a.el] + r.charges.get(i)!);
    });
  });
  it("gives a chain's ends the other way too, and a proline that starts one two", () => {
    const m = inventedChain(three("ALA"));
    const r = put(m, { start: "neutral", end: "neutral" });
    expect([r.names(1), r.charge(1)]).toEqual([["H1", "H2", "HA2", "HA3"], 0]);
    expect([r.names(3), r.charge(3)]).toEqual([["H", "HA2", "HA3", "HXT"], 0]);
    const pro = inventedChain([{ name: "PRO" }, { name: "GLY", end: true }]);
    expect(put(pro).names(1)).toEqual(["H2", "H3", "HA", "HB2", "HB3", "HD2", "HD3", "HG2", "HG3"]);
    expect(put(pro).charge(1)).toBe(1);
    expect(put(pro, { start: "neutral" }).names(1)).toEqual(["H", "HA", "HB2", "HB3", "HD2", "HD3", "HG2", "HG3"]);
  });
});

describe("what follows from a residue's bonds", () => {
  it("puts no hydrogen on a disulfide's sulfurs, and does not ask of them", () => {
    const m = inventedChain([{ name: "CYS" }, { name: "GLY" }, { name: "GLY" }, { name: "CYS", end: true }], { links: [[0, "SG", 3, "SG"]] });
    const r = put(m);
    expect(r.survey.disulfides).toEqual([[0, 3]]);
    expect(r.survey.sites.map((s) => s.kind)).toEqual(["start", "end"]);
    expect(r.names(1)).toEqual(["H1", "H2", "H3", "HA", "HB2", "HB3"]);
    expect(r.names(4)).toEqual(["H", "HA", "HB2", "HB3"]);
    expect(r.charge(1) + r.charge(4)).toBe(0);
  });
  it("leaves a cysteine's sulfur and a histidine's nitrogen on a metal to it: a thiolate, and the other nitrogen's hydrogen", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "CYS" }, { name: "HIS" }, { name: "GLY" }, { name: "HIS" }, { name: "ASP", end: true }], {
      metals: [{ el: "Zn", to: [[1, "SG"], [2, "ND1"], [4, "NE2"], [5, "OD1"]] }],
    });
    const r = put(m);
    expect(r.survey.left).toEqual([]);
    expect(r.survey.sites.map((s) => s.kind)).toEqual(["start", "end"]);
    expect(r.survey.onMetal).toEqual([1, 2, 4, 5]);
    expect([r.names(2), r.charge(2)]).toEqual([["H", "HA", "HB2", "HB3"], -1]);
    expect([r.names(3), r.charge(3)]).toEqual([["H", "HA", "HB2", "HB3", "HD2", "HE1", "HE2"], 0]);
    expect([r.names(5), r.charge(5)]).toEqual([["H", "HA", "HB2", "HB3", "HD1", "HD2", "HE1"], 0]);
    // (its side chain's carboxylate, and its chain's end's)
    expect(r.charge(6)).toBe(-2);
    // (nothing put on the metal, no charge)
    const zn = m.atoms.findIndex((a) => a.el === "Zn");
    expect([r.hydrogens.some((h) => h.on === zn), r.charges.has(zn)]).toEqual([false, false]);
  });
  it("draws a histidine between two metals as an imidazolate, a lysine on one as an amine, and asks of a hydroxyl on one", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "GLY" }, { name: "LYS" }, { name: "GLY" }, { name: "SER" }, { name: "TYR", end: true }], {
      metals: [
        { el: "Zn", to: [[1, "ND1"], [3, "NZ"]] },
        { el: "Cu", to: [[1, "NE2"]] },
        { el: "Mg", to: [[5, "OG"]] },
        { el: "Fe", to: [[6, "OH"]] },
      ],
    });
    const r = put(m);
    expect(r.survey.left).toEqual([]);
    expect([r.names(2), r.charge(2)]).toEqual([["H", "HA", "HB2", "HB3", "HD2", "HE1"], -1]);
    expect(r.names(4).filter((n) => n.startsWith("HZ"))).toEqual(["HZ1", "HZ2"]);
    expect(r.survey.sites.filter((s) => s.kind === "hydroxyl").map((s) => s.start)).toEqual(["oh", "o"]);
    expect([r.names(6).includes("HG"), r.names(7).includes("HH"), r.charge(7)]).toEqual([true, false, -2]);
  });
  it("gives a bond to another residue the place of a hydrogen", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "ASN" }, { name: "SER" }, { name: "GLY", end: true }, { name: "ALA", chain: "B", end: true }], { links: [[1, "ND2", 4, "CB"], [2, "OG", 4, "CB"]] });
    const r = put(m);
    expect(r.names(2).filter((n) => n.startsWith("HD"))).toEqual(["HD21"]);
    expect(r.names(3)).toEqual(["H", "HA", "HB2", "HB3"]);
    expect(r.names(5, "B")).toEqual(["H1", "H2", "H3", "HA", "HB"]);
    expect(r.survey.linked).toEqual([[1, 4], [2, 4]]);
  });
  it("gives a lysine bonded to a carbonyl an amide's one hydrogen, and leaves one bonded to another carbon", () => {
    const amide = inventedChain([{ name: "GLY" }, { name: "LYS" }, { name: "GLY", end: true }, { name: "GLY", chain: "B" }], { links: [[1, "NZ", 3, "C"]] });
    expect(put(amide).names(2).filter((n) => n.startsWith("HZ"))).toEqual(["HZ1"]);
    const other = inventedChain([{ name: "GLY" }, { name: "LYS" }, { name: "GLY", end: true }, { name: "ALA", chain: "B", end: true }], { links: [[1, "NZ", 3, "CB"]] });
    expect(chainsSurvey(other).left).toEqual([{ residue: 1, why: "bonds", names: ["NZ"] }]);
  });
});

describe("water beside a chain", () => {
  const CHAIN: InventedResidue[] = [{ name: "GLY" }, { name: "ASP" }, { name: "SER" }, { name: "GLY", end: true }];
  /** The bonds an older Meno found by distance alone put back: each water to the atom it is near. */
  const older = (m: ReturnType<typeof inventedChain>) => {
    const wet = m.atoms.flatMap((_, i) => (m.biopolymer.residues[m.biopolymer.residueOf[i]].name === "HOH" ? [i] : []));
    const more = wet.flatMap((i) => m.atoms.flatMap((a, k) => (k !== i && apart(a, m.atoms[i]) < 1.45 ? [{ a1: k, a2: i, order: 1 }] : [])));
    expect(more.length).toBe(wet.length);
    return { ...m, bonds: [...m.bonds, ...more] };
  };
  it("is bonded to none of its atoms, however near: an acid is asked of, an OH and a CH2 keep their hydrogens", () => {
    const dry = put(inventedChain(CHAIN));
    const wet = inventedChain(CHAIN, { waters: [[1, "OD2", 1.25], [2, "OG", 1.4], [1, "CB", 1.4]] });
    // (opened now, and as a molecule saved before has it)
    for (const m of [wet, older(wet)]) {
      const r = put(m);
      expect([r.survey.left, r.survey.linked]).toEqual([[], []]);
      expect(r.survey.sites.map((s) => [s.kind, s.start])).toEqual([["start", "charged"], ["asp", "charged"], ["end", "charged"]]);
      expect([r.names(2), r.charge(2)]).toEqual([["H", "HA", "HB2", "HB3"], -1]);
      expect([r.names(3), r.charge(3)]).toEqual([["H", "HA", "HB2", "HB3", "HG"], 0]);
      expect(r.hydrogens.length).toBe(dry.hydrogens.length);
      // (such a bond is none, and goes)
      expect([...r.none]).toEqual(m.bonds.flatMap((_, k) => (k >= wet.bonds.length ? [k] : [])));
    }
  });
  it("on a metal is the metal's, and takes nothing from the residue that holds it", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "GLY", end: true }], { metals: [{ el: "Zn", to: [[1, "NE2"]] }], waters: [[1, "ND1", 6]] });
    const [zn, o] = [m.atoms.findIndex((a) => a.el === "Zn"), m.biopolymer.names.length - 1];
    const r = put({ ...m, bonds: [...m.bonds, { a1: zn, a2: o, order: 1 }] });
    expect([r.none.size, r.survey.onMetal, r.names(2)]).toEqual([0, [1], ["H", "HA", "HB2", "HB3", "HD1", "HD2", "HE1"]]);
  });
});

describe("a cap on a protein's chain", () => {
  // (each cap with what it closes: its hydrogens by name; and the residue it is on, an end no more)
  it.each([
    ["ACE", ["H1", "H2", "H3"]],
    ["FOR", ["H1"]],
    ["NH2", ["HN1", "HN2"]],
    ["NME", ["H1", "H2", "H3", "HN2"]],
  ] as const)("%s is given its own", (name, names) => {
    const first = name === "ACE" || name === "FOR";
    const m = inventedChain(first ? [{ name }, { name: "ALA" }, { name: "GLY", end: true }] : [{ name: "GLY" }, { name: "ALA" }, { name }]);
    const cap = first ? 1 : 3;
    const r = put(m);
    expect([r.survey.left, r.survey.open, r.survey.linked, r.survey.given]).toEqual([[], [], [], [0, 1, 2]]);
    expect([r.names(cap), r.charge(cap)]).toEqual([[...names], 0]);
    expect(r.names(2)).toEqual(["H", "HA", "HB1", "HB2", "HB3"]);
    expect(r.survey.sites.map((s) => s.kind)).toEqual([first ? "end" : "start"]);
    // (every atom's bonds and hydrogens fill its valence)
    const valence: Record<string, number> = { C: 4, N: 3, O: 2 };
    m.atoms.forEach((a, i) => {
      const bonds = m.bonds.reduce((s, b, k) => s + (b.a1 === i || b.a2 === i ? (r.orders.get(k) ?? 1) : 0), 0);
      expect(bonds + r.hydrogens.filter((h) => h.on === i).length).toBe(valence[a.el] + r.charges.get(i)!);
    });
  });
  it("puts an amide's two in the plane of its carbonyl, 120 degrees from its bond, and an acetyl's first over its C=O", () => {
    const amide = inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "NH2" }]);
    const [h1, h2] = ["HN1", "HN2"].map((n) => put(amide).of(3).find((h) => h.name === n)!);
    const [ca, c, n] = [at(amide, 2, "CA"), at(amide, 2, "C"), at(amide, 3, "N")];
    expect([torsionOf(ca, c, n, h1), Math.abs(torsionOf(ca, c, n, h2)), angle(c, n, h1), apart(n, h2)].map((v) => Math.round(v * 100) / 100 + 0)).toEqual([0, 180, 120, 1.01]);
    const acetyl = inventedChain([{ name: "ACE" }, { name: "GLY", end: true }]);
    const first = put(acetyl).of(1).find((h) => h.name === "H1")!;
    expect(Math.abs(torsionOf(at(acetyl, 2, "N"), at(acetyl, 1, "C"), at(acetyl, 1, "CH3"), first))).toBeCloseTo(180, 3);
  });
  it("keeps the hydrogens it has already, and is not said to be left", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "NH2" }]);
    const n = m.atoms.indexOf(at(m, 3, "N"));
    const hs = put(m).of(3);
    const had = {
      atoms: [...m.atoms, ...hs.map((h) => ({ el: "H", x: h.x, y: h.y, z: h.z }))],
      bonds: [...m.bonds, ...hs.map((_, k) => ({ a1: n, a2: m.atoms.length + k, order: 1 }))],
      biopolymer: { ...m.biopolymer, names: [...m.biopolymer.names, "HN1", "HN2"], residueOf: [...m.biopolymer.residueOf, 2, 2] },
    };
    const r = chainHydrogens(had, chainsSurvey(had).sites.map((s) => s.start))!;
    expect([chainsSurvey(had).left, chainsSurvey(had).open, chainsSurvey(had).given]).toEqual([[], [], [0, 1]]);
    expect(r.hydrogens.length).toBe(put(m).hydrogens.length - 2);
  });
  it("is left and named with an atom missing, and is nothing's where it is on no chain", () => {
    const part = inventedChain([{ name: "ACE", without: ["O", "CH3"] }, { name: "GLY" }, { name: "GLY", end: true }]);
    expect(chainsSurvey(part).left).toEqual([{ residue: 0, why: "missing", names: ["O", "CH3"] }]);
    expect(put(part).names(2)).toEqual(["H", "HA2", "HA3"]);
    const loose = inventedChain([{ name: "GLY" }, { name: "GLY", end: true }, { name: "NH2", gap: true }]);
    expect(chainResidues(loose)).toEqual([0, 1]);
  });
});

describe("a residue after two found at one place", () => {
  it.each([[undefined], [true as const]])("has its own hydrogens, bonded once whichever of them is there", (inTurn) => {
    const m = inventedChain([{ name: "GLY" }, { name: "ASP" }, { name: "SER" }, { name: "GLY" }, { name: "GLY", end: true }], { either: { at: 2, name: "ALA", ...(inTurn ? { inTurn } : {}) } });
    const r = put(m);
    // (either said once, however the entry lists their atoms)
    expect(r.survey.left.map((l) => [l.why, m.biopolymer.residues[l.residue].name])).toEqual([["twice", "SER"], ["twice", "ALA"]]);
    expect([r.names(2), r.names(3), r.names(4), r.names(5)]).toEqual([["H", "HA", "HB2", "HB3"], [], ["H", "HA2", "HA3"], ["H", "HA2", "HA3"]]);
    expect([r.survey.open, r.survey.linked]).toEqual([[], []]);
    const h = r.of(4).find((x) => x.name === "H")!;
    expect(angle(at(m, 3, "C"), at(m, 4, "N"), h)).toBeCloseTo(angle(at(m, 4, "CA"), at(m, 4, "N"), h), 3);
  });
});

/** A chain with its hydrogens put, as the entry then holds them. */
function added(m: ReturnType<typeof inventedChain>, r = put(m)) {
  const bp = m.biopolymer;
  return {
    atoms: [...m.atoms, ...r.hydrogens.map((h) => ({ el: "H", x: h.x, y: h.y, z: h.z }))],
    bonds: [...m.bonds, ...r.hydrogens.map((h, k) => ({ a1: h.on, a2: m.atoms.length + k, order: 1 }))],
    biopolymer: { ...bp, names: [...bp.names, ...r.hydrogens.map((h) => h.name)], residueOf: [...bp.residueOf, ...r.hydrogens.map((h) => bp.residueOf[h.on])] },
  };
}

describe("what an entry is still without", () => {
  const WHOLE: InventedResidue[] = [{ name: "GLY" }, { name: "PRO" }, { name: "SER" }, { name: "GLY", end: true }];
  const none = { residues: 0, ends: 0, waters: 0, others: 0 };
  it("is nothing of a chain whose every residue has them, at its ends too", () => {
    expect(bareOf(added(inventedChain(WHOLE)))).toEqual(none);
    expect(bareOf(added(inventedChain([{ name: "ACE" }, { name: "ALA" }, { name: "NH2" }])))).toEqual(none);
    expect(bareOf(added(inventedChain([{ name: "DA", end: true }, { name: "DT" }, { name: "G" }])))).toEqual(none);
    // (a metal's, and its chloride's, none to have)
    expect(bareOf(added(inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "GLY", end: true }], { metals: [{ el: "Zn", to: [[1, "NE2"]] }] })))).toEqual(none);
  });
  it("is a residue whose carbons have none, those on its nitrogen and oxygen given; one bonded to another at that carbon has its own", () => {
    const m = added(inventedChain(WHOLE));
    const polar = m.atoms.map((a, i) => a.el !== "H" || m.bonds.some((b) => (b.a2 === i && m.atoms[b.a1].el !== "C") || (b.a1 === i && m.atoms[b.a2].el !== "C")));
    const place = polar.map((k, i) => (k ? polar.slice(0, i).filter(Boolean).length : -1));
    const only = {
      atoms: m.atoms.filter((_, i) => polar[i]),
      bonds: m.bonds.flatMap((b) => (polar[b.a1] && polar[b.a2] ? [{ ...b, a1: place[b.a1], a2: place[b.a2] }] : [])),
      biopolymer: { ...m.biopolymer, names: m.biopolymer.names.filter((_, i) => polar[i]), residueOf: m.biopolymer.residueOf.filter((_, i) => polar[i]) },
    };
    expect(bareOf(only)).toEqual({ ...none, residues: 4 });
    const bound = inventedChain([{ name: "GLY" }, { name: "SER" }, { name: "GLY", end: true }, { name: "ALA", chain: "B", end: true }], { links: [[1, "OG", 3, "CB"]] });
    expect(bareOf(added(bound))).toEqual(none);
  });
  it("is a water, a residue left, a chain cut either side of a gap or at its end, and a lone nitrogen", () => {
    expect(bareOf(added(inventedChain(WHOLE, { water: true })))).toEqual({ ...none, waters: 1 });
    expect(bareOf(added(inventedChain([{ name: "GLY" }, { name: "LYS", without: ["NZ"] }, { name: "GLY", end: true }])))).toEqual({ ...none, residues: 1 });
    expect(bareOf(added(inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "PRO", gap: true, seq: 9 }, { name: "GLY", seq: 10, end: true }])))).toEqual({ ...none, ends: 2 });
    expect(bareOf(added(inventedChain([{ name: "GLY" }, { name: "ALA" }])))).toEqual({ ...none, ends: 1 });
    expect(bareOf(added(inventedChain([{ name: "A" }, { name: "G", gap: true, seq: 5 }])))).toEqual({ ...none, ends: 2 });
    expect(bareOf(added(inventedChain([{ name: "GLY" }, { name: "ASP" }, { name: "SER" }, { name: "GLY", end: true }], { either: { at: 2, name: "ALA", inTurn: true } })))).toEqual({ ...none, residues: 1 });
    const m = added(inventedChain(WHOLE, { water: true }));
    const as = (name: string, el: string, charge?: number) => {
      const o = m.biopolymer.residues.findIndex((r) => r.name === "HOH");
      return { ...m, atoms: m.atoms.map((a, i) => (m.biopolymer.residueOf[i] === o ? { ...a, el, ...(charge ? { charge } : {}) } : a)), biopolymer: { ...m.biopolymer, residues: m.biopolymer.residues.map((r, i) => (i === o ? { ...r, name } : r)) } };
    };
    expect([bareOf(as("NH4", "N", 1)), bareOf(as("CL", "Cl")), bareOf(as("O", "O", -2)), bareOf(as("OXO", "O", -2)), bareOf(as("O", "O")), bareOf(as("OXO", "O"))]).toEqual([{ ...none, others: 1 }, none, none, none, none, { ...none, others: 1 }]);
  });
});

describe("what is not in the entry", () => {
  it("puts nothing on a first nitrogen, or a last O3', where the entry says its chain has more beyond it", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "GLY", end: true }]);
    const first = { ...m, biopolymer: { ...m.biopolymer, residues: m.biopolymer.residues.map((r, i) => (i ? r : { ...r, unseen: "before" as const })) } };
    const r = put(first);
    expect([r.survey.sites.map((s) => s.kind), r.survey.open, r.names(1), r.charge(1)]).toEqual([["end"], [0], ["HA2", "HA3"], 0]);
    const rna = inventedChain([{ name: "A", end: true }, { name: "G" }]);
    const last = { ...rna, biopolymer: { ...rna.biopolymer, residues: rna.biopolymer.residues.map((r, i) => (i ? { ...r, unseen: "after" as const } : r)) } };
    expect([put(rna).names(2).includes("HO3'"), put(last).names(2).includes("HO3'"), put(last).survey.open]).toEqual([true, false, [1]]);
  });
  it("leaves a residue with atoms missing as it is, and names them", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "LYS", without: ["CE", "NZ"] }, { name: "ALA", end: true }]);
    const r = put(m);
    expect(r.survey.left).toEqual([{ residue: 1, why: "missing", names: ["CE", "NZ"] }]);
    expect(r.names(2)).toEqual([]);
    expect(m.atoms.some((_, i) => m.biopolymer.residueOf[i] === 1 && (r.charges.has(i) || r.orders.has(i)))).toBe(false);
    // (the residue after it is whole, and has all of its own)
    expect(r.names(3)).toEqual(["H", "HA", "HB1", "HB2", "HB3"]);
  });
  it("puts nothing on a nitrogen after a gap, nor on an end whose last atom is not there", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "ALA", gap: true, seq: 9 }, { name: "GLY", seq: 10 }]);
    const r = put(m);
    expect(r.survey.open).toEqual([1, 2, 3]);
    expect(r.survey.sites.map((s) => s.kind)).toEqual(["start"]);
    expect(r.names(9)).toEqual(["HA", "HB1", "HB2", "HB3"]);
    expect(r.names(10)).toEqual(["H", "HA2", "HA3"]);
    expect(r.charge(2) + r.charge(9) + r.charge(10)).toBe(0);
  });
  it("leaves a residue that is not its table's, one Meno does not know, and two in one place", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "SER" }, { name: "ALA" }, { name: "VAL" }, { name: "GLY", end: true }]);
    const bp = m.biopolymer;
    const as = (r: number, change: object) => ({ ...m, biopolymer: { ...bp, residues: bp.residues.map((x, k) => (k === r ? { ...x, ...change } : x)) } });
    expect(chainsSurvey(as(1, { name: "SEP" })).left).toEqual([{ residue: 1, why: "unknown", names: [] }]);
    expect(chainsSurvey(as(2, { name: "GLY" })).left).toEqual([{ residue: 2, why: "bonds", names: ["CB"] }]);
    expect(chainsSurvey(as(2, { seq: 2 })).left).toEqual([
      { residue: 1, why: "twice", names: [] },
      { residue: 2, why: "twice", names: [] },
    ]);
    // (a bond too many within it: its atoms do not stand as its own)
    const i = m.atoms.findIndex((_, k) => bp.residueOf[k] === 3 && bp.names[k] === "CG1");
    const j = m.atoms.findIndex((_, k) => bp.residueOf[k] === 3 && bp.names[k] === "CG2");
    expect(chainsSurvey({ ...m, bonds: [...m.bonds, { a1: i, a2: j, order: 1 }] }).left).toEqual([{ residue: 3, why: "bonds", names: ["CG1", "CG2"] }]);
  });
  it("takes a residue's bond as its kind has it where its atoms stand too far apart for one to be found, and not further than 3 angstroms", () => {
    const m = inventedChain(three("LYS"));
    const nz = m.atoms.indexOf(at(m, 2, "NZ"));
    const ce = at(m, 2, "CE");
    // (its nitrogen drawn out along its bond, as an old entry's may be: found no bond)
    const out = (d: number) => {
      const n = m.atoms[nz];
      const k = d / apart(n, ce);
      const atoms = m.atoms.map((a, i) => (i === nz ? { ...a, x: ce.x + (n.x - ce.x) * k, y: ce.y + (n.y - ce.y) * k, z: ce.z + (n.z - ce.z) * k } : a));
      return { ...m, atoms, bonds: m.bonds.filter((b) => b.a1 !== nz && b.a2 !== nz) };
    };
    for (const d of [2.2, 2.7, 2.99]) {
      const r = put(out(d));
      expect(r.survey.left).toEqual([]);
      expect(r.bonds.map((b) => [m.biopolymer.names[b.a1], m.biopolymer.names[b.a2], b.order])).toEqual([["CE", "NZ", 1]]);
      expect(r.names(2).filter((n) => n.startsWith("HZ"))).toEqual(["HZ1", "HZ2", "HZ3"]);
    }
    expect(put(m).bonds).toEqual([]);
    const far = put(out(3.01));
    expect(far.survey.left).toEqual([{ residue: 1, why: "bonds", names: ["CE", "NZ"] }]);
    expect(far.bonds).toEqual([]);
  });
  it("leaves two residues next to each other that are bonded by anything but their chain, or a disulfide", () => {
    const near = inventedChain(three("ALA"));
    const [c, ca] = [near.atoms.indexOf(at(near, 1, "C")), near.atoms.indexOf(at(near, 2, "CA"))];
    // (an old entry's carbon atoms so near each other that a bond was found between them)
    const r = put({ ...near, bonds: [...near.bonds, { a1: c, a2: ca, order: 1 }] });
    expect(r.survey.left).toEqual([
      { residue: 0, why: "bonds", names: ["C"] },
      { residue: 1, why: "bonds", names: ["CA"] },
    ]);
    expect(r.survey.linked).toEqual([]);
    const ss = put(inventedChain([{ name: "CYS" }, { name: "CYS", end: true }], { links: [[0, "SG", 1, "SG"]] }));
    expect([ss.survey.left, ss.survey.disulfides]).toEqual([[], [[0, 1]]]);
  });
  it("reads a residue with a second position as its first, once, and leaves water and what is no chain alone", () => {
    const m = inventedChain(three("SER"), { second: [1], water: true });
    const r = put(m);
    expect(r.names(2)).toEqual(["H", "HA", "HB2", "HB3", "HG"]);
    expect(r.names(990)).toEqual([]);
    expect(r.survey.given).toEqual([0, 1, 2]);
    // (a water written among the ATOM records, as some programs write it: no residue of a chain, nor one left)
    const listed = { ...m, biopolymer: { ...m.biopolymer, residues: m.biopolymer.residues.map((x) => (x.name === "HOH" ? { ...x, standard: true } : x)) } };
    expect(listed.biopolymer.residues.filter((x) => x.name === "HOH")).toHaveLength(1);
    expect(chainsSurvey(listed).left).toEqual([]);
    expect(chainResidues(listed)).toEqual([0, 1, 2]);
  });
});

describe("a nucleic acid's hydrogens", () => {
  // (each within a chain, its phosphate's own negative charge: its formula's hydrogens)
  const WITHIN: Record<string, [number, string]> = {
    A: [11, "H1' H2 H2' H3' H4' H5' H5'' H61 H62 H8 HO2'"],
    C: [11, "H1' H2' H3' H4' H41 H42 H5 H5' H5'' H6 HO2'"],
    G: [11, "H1 H1' H2' H21 H22 H3' H4' H5' H5'' H8 HO2'"],
    I: [10, "H1 H1' H2 H2' H3' H4' H5' H5'' H8 HO2'"],
    U: [10, "H1' H2' H3 H3' H4' H5 H5' H5'' H6 HO2'"],
    DA: [11, "H1' H2 H2' H2'' H3' H4' H5' H5'' H61 H62 H8"],
    DC: [11, "H1' H2' H2'' H3' H4' H41 H42 H5 H5' H5'' H6"],
    DG: [11, "H1 H1' H2' H2'' H21 H22 H3' H4' H5' H5'' H8"],
    DI: [10, "H1 H1' H2 H2' H2'' H3' H4' H5' H5'' H8"],
    DT: [12, "H1' H2' H2'' H3 H3' H4' H5' H5'' H6 H71 H72 H73"],
    DU: [10, "H1' H2' H2'' H3 H3' H4' H5 H5' H5'' H6"],
  };
  const PHOSPHATE = ["P", "OP1", "OP2"];
  it.each(Object.entries(WITHIN))("gives %s its own, by name, and its ends theirs", (name, [n, names]) => {
    const m = inventedChain([{ name, without: PHOSPHATE }, { name }, { name }]);
    const r = put(m);
    expect(r.survey.left).toEqual([]);
    expect(r.survey.sites).toEqual([]);
    expect(r.names(2)).toEqual(names.split(" "));
    expect([r.names(2).length, r.charge(1), r.charge(2), r.charge(3)]).toEqual([n, 0, -1, -1]);
    expect(r.names(1)).toEqual([...names.split(" "), "HO5'"].sort());
    expect(r.names(3)).toEqual([...names.split(" "), "HO3'"].sort());
  });
  it("covers every nucleotide of its table", () => {
    expect(Object.keys(WITHIN).sort()).toEqual([...RESIDUES].flatMap(([n, k]) => (k.type === "nucleic" ? [n] : [])).sort());
  });
  it("asks of a phosphate at the chain's start, and puts nothing on an O3' before a gap", () => {
    const m = inventedChain([{ name: "DA", end: true }, { name: "DT" }, { name: "DG", gap: true }]);
    const r = put(m);
    expect(r.survey.sites.map((s) => [s.kind, s.start])).toEqual([["phosphate", "two"]]);
    expect([r.charge(1), r.names(1).includes("HOP3")]).toEqual([-2, false]);
    const one = put(m, { phosphate: "one" });
    expect([one.charge(1), one.names(1).includes("HOP3")]).toEqual([-1, true]);
    expect(r.names(2)).not.toContain("HO3'");
    expect(r.names(3)).toContain("HO3'");
    expect(r.survey.open).toEqual([1, 2]);
  });
});

describe("where the hydrogens stand", () => {
  const CHAINS: InventedResidue[][] = [
    ["ALA", "ARG", "ASN", "ASP", "CYS"],
    ["GLN", "GLU", "GLY", "HIS", "ILE"],
    ["LEU", "LYS", "MET", "PHE", "PRO"],
    ["SER", "THR", "TRP", "TYR", "VAL"],
    ["A", "C", "G", "U"],
    ["DA", "DC", "DG", "DT"],
  ].map((names) => names.map((name, k) => ({ name, ...(k === names.length - 1 && names.length === 5 ? { end: true as const } : {}) })));
  /** Each hydrogen with its atom, its atom's other neighbours, and what kind of atom it is on. */
  const made = CHAINS.map((residues) => {
    const m = inventedChain(residues);
    return { m, r: put(m, { asp: "second", his: "both" }) };
  });
  it("on every atom that carries them: nothing of any residue of the table is without, but a nucleotide's first phosphate with no third oxygen", () => {
    for (const { m, r } of made) expect(bareOf(added(m, r))).toEqual({ residues: 0, ends: m.biopolymer.names.includes("P") ? 1 : 0, waters: 0, others: 0 });
  });
  const all = made.flatMap(({ m, r }) => {
    return r.hydrogens.map((h) => {
      const near = m.bonds.flatMap((b) => (b.a1 === h.on ? [b.a2] : b.a2 === h.on ? [b.a1] : []));
      const double = m.bonds.some((b, k) => (b.a1 === h.on || b.a2 === h.on) && r.orders.get(k) === 2);
      const beside = near.some((i) => m.bonds.some((b, k) => (b.a1 === i || b.a2 === i) && r.orders.get(k) === 2)) || near.some((i) => m.biopolymer.residueOf[i] !== m.biopolymer.residueOf[h.on]);
      const el = m.atoms[h.on].el;
      const flat = double || (el === "N" && beside && !r.charges.get(h.on));
      return { h, m, near, kind: `${el}${flat ? " flat" : ""}${r.charges.get(h.on) ? "+" : ""}`, sisters: r.hydrogens.filter((o) => o.on === h.on && o !== h) };
    });
  });
  it("at the length of each bond, by its element and its shape", () => {
    const LENGTHS: Record<string, number> = { C: 1.09, "C flat": 1.08, "N flat": 1.01, "N flat in a charged group": 1.02, "N+": 1.01, O: 0.97, S: 1.34 };
    const seen = new Set<string>();
    // (a charged arginine's three nitrogens and a charged histidine's two are alike, whichever of them the charge is drawn on)
    const charged = /^(NE|NH1|NH2|ND1|NE2)$/;
    for (const { h, m, kind } of all) {
      const bp = m.biopolymer;
      const of = ["ARG", "HIS"].includes(bp.residues[bp.residueOf[h.on]].name) && charged.test(bp.names[h.on]) ? "N flat in a charged group" : kind;
      expect(apart(h, m.atoms[h.on])).toBeCloseTo(LENGTHS[of], 6);
      seen.add(of);
    }
    expect([...seen].sort()).toEqual(Object.keys(LENGTHS).sort());
  });
  it("at an uncharged group's length on an uncharged arginine and histidine", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "ARG" }, { name: "HIS" }, { name: "GLY", end: true }]);
    for (const [arg, his] of [["ne", "delta"], ["nh1", "epsilon"], ["nh2", "delta"]]) {
      const on = put(m, { arg, his }).hydrogens.filter((h) => /^(NE|NH1|NH2|ND1|NE2)$/.test(m.biopolymer.names[h.on]));
      expect(on.length).toBe(5);
      for (const h of on) expect(apart(h, m.atoms[h.on])).toBeCloseTo(1.01, 6);
    }
  });
  it("at the ideal angle to a tip's one neighbour: 109.5 degrees, a flat atom's 120, a thiol's 96.5", () => {
    for (const { h, m, near, kind } of all) if (near.length === 1) expect(angle(m.atoms[near[0]], m.atoms[h.on], h)).toBeCloseTo(kind === "S" ? 96.5 : kind.includes("flat") ? 120 : 109.47, 4);
  });
  it("in the room an atom's neighbours leave: a CH2's two a tetrahedron's angle apart, one alone the same from each", () => {
    let [pairs, alone] = [0, 0];
    for (const { h, m, near, sisters, kind } of all) {
      const on = m.atoms[h.on];
      if (near.length < 2) continue;
      const angles = near.map((i) => angle(m.atoms[i], on, h));
      if (sisters.length) {
        pairs++;
        expect(angle(sisters[0], on, h)).toBeCloseTo(109.47, 4);
        expect(angles[0]).toBeCloseTo(angles[1], 4);
        for (const a of angles) expect(Math.abs(a - 109.47)).toBeLessThan(4);
      } else {
        alone++;
        // (a flat atom's: half of what its two neighbours leave of the circle; else a tetrahedron's, as near as they stand)
        if (kind.includes("flat") && near.length === 2) for (const a of angles) expect(a).toBeCloseTo((360 - angle(m.atoms[near[0]], on, m.atoms[near[1]])) / 2, 1);
        else for (const a of angles) expect(Math.abs(a - 109.47)).toBeLessThan(8);
      }
    }
    expect([pairs > 40, alone > 60]).toEqual([true, true]);
  });
  describe("of an atom whose three neighbours lie nearly in a plane with it", () => {
    // (three neighbours at unlike angles about the atom, which stands `up` out of their plane)
    const three = (up: number): Point[] => [0, 100, 215].map((t, k) => ({ x: (1.4 + k / 10) * Math.cos((t * Math.PI) / 180), y: (1.4 + k / 10) * Math.sin((t * Math.PI) / 180), z: -up }));
    const O = { x: 0, y: 0, z: 0 };
    const at = (up: number) => opposite(O, three(up), 1.09);
    it("stands off the plane, as far from each: never over one of them", () => {
      for (const up of [0.6, 0.3, 0.1, 0.03, 1e-3, 1e-6]) {
        const h = at(up);
        const angles = three(up).map((p) => angle(p, O, h));
        expect(Math.max(...angles) - Math.min(...angles)).toBeLessThan(1e-4);
        expect([angles[0] >= 90, h.z > 0, apart(h, O)]).toEqual([true, true, expect.closeTo(1.09, 6)]);
      }
    });
    it("on the side the atom stands out to, either hand, and turns there little by little as it flattens", () => {
      for (const up of [0.5, 0.05, 1e-4]) expect([Math.sign(at(up).z), Math.sign(at(-up).z)]).toEqual([1, -1]);
      let most = 0;
      for (let up = 0.6; up > 0.002; up -= 0.002) most = Math.max(most, apart(at(up), at(up - 0.002)));
      expect(most).toBeLessThan(0.01);
      expect(Math.hypot(at(1e-6).x, at(1e-6).y)).toBeLessThan(1e-4);
    });
    it("keeps an amino acid's hand: looking from its H, its C=O, side chain and N clockwise, its alpha carbon pressed almost flat", () => {
      const made = inventedChain([{ name: "GLY" }, { name: "ALA" }, { name: "GLY", end: true }]);
      const hand = (p: Point, a: Point, b: Point, d: Point) => {
        const [u, v, w] = [a, b, d].map((q) => ({ x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }));
        return u.x * (v.y * w.z - v.z * w.y) + u.y * (v.z * w.x - v.x * w.z) + u.z * (v.x * w.y - v.y * w.x);
      };
      // (an L-alanine: the invented chain, or its mirror image)
      const L = hand(atOf(made, 2, "CA"), atOf(made, 2, "N"), atOf(made, 2, "C"), atOf(made, 2, "CB")) > 0 ? 1 : -1;
      const m = { ...made, atoms: made.atoms.map((a) => ({ ...a, x: a.x * L })) };
      const ca = m.atoms.indexOf(atOf(m, 2, "CA"));
      const [n, c, cb] = ["N", "C", "CB"].map((x) => atOf(m, 2, x));
      // (the foot of the alpha carbon in its neighbours' plane, and the way out of it to where it stands)
      const [u, v] = [c, cb].map((q) => ({ x: q.x - n.x, y: q.y - n.y, z: q.z - n.z }));
      const w = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
      const k = ((m.atoms[ca].x - n.x) * w.x + (m.atoms[ca].y - n.y) * w.y + (m.atoms[ca].z - n.z) * w.z) / (w.x ** 2 + w.y ** 2 + w.z ** 2);
      const out = (part: number) => ({ ...m.atoms[ca], x: m.atoms[ca].x - k * w.x * (1 - part), y: m.atoms[ca].y - k * w.y * (1 - part), z: m.atoms[ca].z - k * w.z * (1 - part) });
      // (just past the plane, which coordinates do not tell from in it: L, as its name is; further, the coordinates' own)
      for (const part of [1, 0.2, 0.02, 0, -0.02, -0.2, -1]) {
        const pressed = { ...m, atoms: m.atoms.map((a, i) => (i === ca ? out(part) : a)) };
        const h = put(pressed).of(2).find((x) => x.name === "HA")!;
        // (from its H: C, CB and N; and the hand of the coordinates, the alpha carbon where it is)
        expect(Math.sign(hand(h, c, cb, n))).toBe(part > -0.1 ? 1 : -1);
        if (Math.abs(part) > 0.1) expect(Math.sign(hand(pressed.atoms[ca], n, c, cb))).toBe(Math.sign(part));
        for (const p of [n, c, cb]) expect(angle(p, pressed.atoms[ca], h)).toBeGreaterThan(88);
      }
    });
  });
  it("staggers what turns about its bond", () => {
    for (const { h, m, near, sisters, kind } of all) {
      if (near.length !== 1 || kind.includes("flat")) continue;
      const next = near[0];
      const beyond = m.bonds.flatMap((b) => (b.a1 === next ? [b.a2] : b.a2 === next ? [b.a1] : [])).filter((i) => i !== h.on);
      const el = m.atoms[next].el;
      const flat = el === "C" && beyond.length === 2 && Math.abs(angle(m.atoms[beyond[0]], m.atoms[next], m.atoms[beyond[1]]) - 120) < 7;
      const off = beyond.map((i) => Math.abs(torsionOf(m.atoms[i], m.atoms[next], m.atoms[h.on], h)));
      // (an O-H on a flat carbon, a methyl's one: in the plane; the rest never over an atom beyond)
      if (flat && !sisters.length) expect(Math.min(...off.map((t) => Math.min(t, 180 - t)))).toBeLessThan(4);
      else if (!flat) expect(Math.min(...off)).toBeGreaterThan(50);
    }
  });
  it("numbers a CH2's two as the names' rule does, and a sugar's and an amide's by where they stand", () => {
    const turn = (a: Point, at: Point, b: Point, c: Point) => {
      const [u, v, w] = [a, b, c].map((p) => ({ x: p.x - at.x, y: p.y - at.y, z: p.z - at.z }));
      return u.x * (v.y * w.z - v.z * w.y) + u.y * (v.z * w.x - v.x * w.z) + u.z * (v.x * w.y - v.y * w.x);
    };
    const m = inventedChain([{ name: "GLN" }, { name: "GLY" }, { name: "ASN", end: true }]);
    const r = put(m);
    const h = (seq: number, name: string) => r.of(seq).find((x) => x.name === name)!;
    // (from the atom nearer the backbone: the next atom, H2, H3 clockwise)
    expect(turn(at(m, 1, "CA"), at(m, 1, "CB"), at(m, 1, "CG"), h(1, "HB2"))).toBeLessThan(0);
    expect(turn(at(m, 1, "CA"), at(m, 1, "CB"), at(m, 1, "CG"), h(1, "HB3"))).toBeGreaterThan(0);
    // (glycine's HA2 the pro-R one: N, C, HA2 clockwise from the side away from HA3)
    expect(turn(at(m, 2, "N"), at(m, 2, "CA"), at(m, 2, "C"), h(2, "HA2"))).toBeLessThan(0);
    for (const [seq, first, second, c, n] of [[1, "HE21", "HE22", "CG", "NE2"], [3, "HD21", "HD22", "CB", "ND2"]] as const) {
      expect(Math.abs(torsionOf(at(m, seq, c), at(m, seq, c === "CG" ? "CD" : "CG"), at(m, seq, n), h(seq, first)))).toBeLessThan(1);
      expect(Math.abs(torsionOf(at(m, seq, c), at(m, seq, c === "CG" ? "CD" : "CG"), at(m, seq, n), h(seq, second)))).toBeGreaterThan(179);
    }
    const dna = inventedChain([{ name: "DA" }, { name: "DT" }]);
    const d = put(dna);
    const g = (name: string) => d.of(2).find((x) => x.name === name)!;
    // (H5' and H2' the pro-S one, H5'' and H2'' the pro-R)
    expect(turn(at(dna, 2, "O5'"), at(dna, 2, "C5'"), at(dna, 2, "C4'"), g("H5''"))).toBeLessThan(0);
    expect(turn(at(dna, 2, "C1'"), at(dna, 2, "C2'"), at(dna, 2, "C3'"), g("H2''"))).toBeLessThan(0);
    expect(turn(at(dna, 2, "C1'"), at(dna, 2, "C2'"), at(dna, 2, "C3'"), g("H2'"))).toBeGreaterThan(0);
  });
  it("turns a hydroxyl's to a staggered place with room", () => {
    const m = inventedChain(three("SER"));
    const first = put(m).of(2).find((h) => h.name === "HG")!;
    // (half a turn from the chain where nothing is in the way; an atom put there, and it stands elsewhere)
    expect(Math.abs(torsionOf(at(m, 2, "CA"), at(m, 2, "CB"), at(m, 2, "OG"), first))).toBeGreaterThan(175);
    const crowded = { ...m, atoms: [...m.atoms, { el: "C", x: first.x, y: first.y, z: first.z + 0.2 }], biopolymer: { ...m.biopolymer, names: [...m.biopolymer.names, "C1"], residueOf: [...m.biopolymer.residueOf, 3], residues: [...m.biopolymer.residues, { name: "LIG", chain: "A", seq: 900, iCode: "", standard: false }], structure: [...m.biopolymer.structure, null] } };
    const second = put(crowded).of(2).find((h) => h.name === "HG")!;
    expect(Math.abs(torsionOf(at(m, 2, "CA"), at(m, 2, "CB"), at(m, 2, "OG"), second))).toBeCloseTo(60, 0);
    expect(apart(first, second)).toBeGreaterThan(1.4);
  });
  it("takes a standard residue named with a fourth letter - a histidine by where its hydrogen is, a lysine with all of its own - for that residue", () => {
    const m = inventedChain([{ name: "GLY" }, { name: "HIS" }, { name: "ILE" }, { name: "LYS", end: true }]);
    const names = ["GLYX", "HISD", "ILEX", "LYSH"];
    const four = { ...m, biopolymer: { ...m.biopolymer, residues: m.biopolymer.residues.map((r, i) => ({ ...r, name: names[i] })) } };
    const [three, its] = [m, four].map((of) => chainsSurvey(of));
    expect(its.sites).toEqual(three.sites);
    const chosen = three.sites.map((s) => s.start ?? FORMS[s.kind][0].key);
    expect(chainHydrogens(four, chosen)!.hydrogens.length).toBeGreaterThan(30);
    expect(chainHydrogens(four, chosen)).toEqual(chainHydrogens(m, chosen));
    // (one whose atoms are not that residue's is none)
    const other = { ...four, biopolymer: { ...four.biopolymer, names: four.biopolymer.names.map((n) => (n === "NZ" ? "X1" : n)) } };
    expect(chainsSurvey(other).sites.some((s) => s.kind === "lys")).toBe(false);
  });
  it("goes through the residues in turns, one over at each at the least, and says how many it has been through", () => {
    const m = inventedChain([{ name: "ALA" }, { name: "SER" }, { name: "GLY" }, { name: "LYS", end: true }]);
    const chosen = chainsSurvey(m).sites.map((s) => s.start);
    const each = chainHydrogensInTurns(m, chosen, () => true);
    const said: number[] = [];
    let last = each.next();
    for (; !last.done; last = each.next()) said.push(last.value);
    expect([...new Set(said)]).toEqual([0, 1, 2, 3, 4]);
    // (never due: all at once, and the same)
    expect(chainHydrogensInTurns(m, chosen, () => false).next()).toEqual({ done: true, value: last.value });
    expect(last.value).toEqual(chainHydrogens(m, chosen));
  });
});
