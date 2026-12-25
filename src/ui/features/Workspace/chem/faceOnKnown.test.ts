/**
 * Known answers for a ring, a chain or an alkene bound to a metal face-on (lib/chem/perception/faceOn), drawn by hand with a line from the
 * metal to each atom: the formula the page gives, the SMILES it writes and reads back, the block a plugin is asked with, and what its 3D is
 * held to, are the known molecule's.
 */
import { describe, expect, it } from "vitest";
import { metalHoldsOf } from "../../../../lib/chem/metalHolds";
import { readMolfile } from "../../../../lib/chem/ctfile";
import type { Model } from "../store/types";
import { undrawnHydrogens, valenceTakenAt } from "./drawing";
import { drawnSmiles } from "./drawnSmiles";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { overBondedDrawn, writeMolfile } from "../../../../lib/chem/molWriter";
import { implicitHydrogens, type Radical } from "../../../../lib/chem/perception/hydrogens";
import { metal } from "../../../../lib/chem/perception/elements";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { blockOf } from "./make3d";
import { joinRefused } from "../utils/ringBySize";
import { lonePairsOn } from "../utils/pushes";
import { DEFAULT_STYLE_CHOICE, styleOf } from "../../../../lib/chem/style";
import { emptyWorkspaceDocument } from "../document";
import { structureRead } from "../conversation/tools";
import { substituted } from "../workflow/substituents";
import { readOf } from "../workflow/checkStructures";
import { elementOf } from "../../../../lib/chem/elements";
import { laidOut } from "./cleanUp";
import { notDrawnWhy } from "./nameLookup";
import { bondValenceSums, labelHydrogens, type Atom as LayoutAtom, type Bond as LayoutBond } from "../../../../lib/chem/layout2d";

type Atom = Model["atoms"][number];
type Bond = Model["bonds"][number];

/** A drawing by hand, atom by atom: ids from 1, bonds from 1001. */
class Hand {
  atoms: Atom[] = [];
  bonds: Bond[] = [];
  at(el: string, x: number, y: number, more: Partial<Atom> = {}): number {
    this.atoms.push({ id: this.atoms.length + 1, x, y, r: 0.9, el, ...more });
    return this.atoms.length;
  }
  bond(a: number, b: number, order: Bond["order"] = 1, more: Partial<Bond> = {}): this {
    this.bonds.push({ id: 1001 + this.bonds.length, a, b, order, ...more });
    return this;
  }
  /** A ring of these bonds over (or under) a metal, `y` from it. */
  ring(metal: number, orders: readonly Bond["order"][], y: number): number[] {
    const m = this.atoms[metal - 1];
    const n = orders.length;
    const ids = orders.map((_, i) => this.at("C", m.x + 1.6 * Math.cos((2 * Math.PI * i) / n + 0.2), m.y + y + 0.5 * Math.sin((2 * Math.PI * i) / n + 0.2)));
    orders.forEach((o, i) => this.bond(ids[i], ids[(i + 1) % n], o));
    return ids;
  }
  chain(metal: number, orders: readonly Bond["order"][], y: number): number[] {
    const m = this.atoms[metal - 1];
    const ids = [0, ...orders].map((_, i) => this.at("C", m.x + (i - orders.length / 2) * 1.4, m.y + y + (i % 2) * 0.6));
    orders.forEach((o, i) => this.bond(ids[i], ids[i + 1], o));
    return ids;
  }
  lines(metal: number, ids: readonly number[], more: Partial<Bond> = {}): this {
    for (const i of ids) this.bond(metal, i, 1, more);
    return this;
  }
  centred(metal: number, ids: readonly number[]): this {
    const on = ids.map((i) => this.atoms[i - 1]);
    const star = this.at("*", on.reduce((s, a) => s + a.x, 0) / on.length, on.reduce((s, a) => s + a.y, 0) / on.length);
    return this.bond(metal, star, 1, { coordination: true, endpoints: [...ids], attach: "all" });
  }
  carbonyl(metal: number, x: number, y: number): this {
    const m = this.atoms[metal - 1];
    const c = this.at("C", m.x + x, m.y + y, { charge: -1 });
    return this.bond(c, this.at("O", m.x + 2 * x, m.y + 2 * y, { charge: 1 }), 3).bond(c, metal, 1, { dative: true });
  }
  get model(): Model {
    return { atoms: this.atoms, bonds: this.bonds };
  }
}

/** A drawing's formula, its atoms and their hydrogens as the page counts them: C and H first, a charge after. */
function formula(m: Model): string {
  const n = new Map<string, number>();
  const add = (el: string, k: number) => void (k && n.set(el, (n.get(el) ?? 0) + k));
  const hs = undrawnHydrogens(m);
  for (const a of m.atoms) {
    if (a.el !== "*") add(a.el, 1);
    add("H", hs.get(a.id) ?? 0);
  }
  const charge = m.atoms.reduce((q, a) => q + (a.charge ?? 0), 0);
  const order = ["C", "H", ...[...n.keys()].filter((el) => el !== "C" && el !== "H").sort()];
  return order.flatMap((el) => (n.has(el) ? [`${el}${n.get(el)! > 1 ? n.get(el) : ""}`] : [])).join("") + (charge ? `${charge > 0 ? "+" : "-"}${Math.abs(charge) > 1 ? Math.abs(charge) : ""}` : "");
}

const CP: Bond["order"][] = [2, 1, 2, 1, 1];
const BENZENE: Bond["order"][] = [2, 1, 2, 1, 2, 1];
const ones = (orders: readonly Bond["order"][]) => orders.map(() => 1 as const);

const sandwich = (el: string, orders: readonly Bond["order"][], n = 2, more: Partial<Bond> = {}): Hand => {
  const h = new Hand();
  const m = h.at(el, 0, 0);
  for (let k = 0; k < n; k++) h.lines(m, h.ring(m, orders, k ? -2 : 2), more);
  return h;
};
/** `h` with each arrow to its metal, atom 1, from the ligand's atom. */
const arrowsFromLigand = (h: Hand): Hand => {
  h.bonds = h.bonds.map((b) => (b.dative && b.a === 1 ? { ...b, a: b.b, b: 1 } : b));
  return h;
};
const allylDimer = (): Hand => {
  const h = new Hand();
  const [p, q, x, y] = [h.at("Pd", 0, 0), h.at("Pd", 4, 0), h.at("Cl", 2, 1), h.at("Cl", 2, -1)];
  h.bond(p, x).bond(q, x).bond(p, y).bond(q, y);
  for (const pd of [p, q]) h.lines(pd, h.chain(pd, [2, 1], 2.4));
  return h;
};
const zeise = (): Hand => {
  const h = new Hand();
  const pt = h.at("Pt", 0, 0, { charge: -1 });
  for (const [x, y] of [[-1.5, 0], [1.5, 0], [0, -1.5]]) h.bond(pt, h.at("Cl", x, y));
  return h.lines(pt, h.chain(pt, [2], 1.7));
};
const cod2Ni = (): Hand => {
  const h = new Hand();
  const ni = h.at("Ni", 0, 0);
  for (const s of [-1, 1]) {
    const ids = Array.from({ length: 8 }, (_, i) => h.at("C", s * 3 + 1.9 * Math.cos((Math.PI * i) / 4), 1.9 * Math.sin((Math.PI * i) / 4)));
    ids.forEach((a, i) => h.bond(a, ids[(i + 1) % 8], i % 4 ? 1 : 2));
    h.lines(ni, [0, 1, 4, 5].map((i) => ids[i]));
  }
  return h;
};
const dimerOfIron = (): Hand => {
  const h = new Hand();
  const [a, b] = [h.at("Fe", 0, 0), h.at("Fe", 5, 0)];
  h.bond(a, b);
  for (const fe of [a, b]) h.lines(fe, h.ring(fe, CP, 2)).carbonyl(fe, -1, -1.2).carbonyl(fe, 1, -1.2);
  return h;
};
const chromiumTricarbonyl = (): Hand => sandwich("Cr", BENZENE, 1).carbonyl(1, -1.2, -1).carbonyl(1, 0, -1.6).carbonyl(1, 1.2, -1);
const methylZinc = (): Hand => {
  const h = sandwich("Zn", CP, 1);
  return h.bond(1, h.at("C", 0, -1.6));
};

const KNOWN: [string, () => Hand, string][] = [
  ["ferrocene", () => sandwich("Fe", CP), "C10H10Fe"],
  ["ferrocene, its rings of single bonds", () => sandwich("Fe", ones(CP)), "C10H10Fe"],
  ["ferrocene, its lines dashed", () => sandwich("Fe", CP, 2, { coordination: true }), "C10H10Fe"],
  ["magnesocene", () => sandwich("Mg", CP), "C10H10Mg"],
  ["stannocene", () => sandwich("Sn", CP), "C10H10Sn"],
  ["stannocene, its lines dashed", () => sandwich("Sn", CP, 2, { coordination: true }), "C10H10Sn"],
  ["plumbocene, an arrow to the lead from each carbon", () => arrowsFromLigand(sandwich("Pb", CP, 2, { dative: true })), "C10H10Pb"],
  ["cyclopentadienylthallium", () => sandwich("Tl", CP, 1), "C5H5Tl"],
  ["cyclopentadienyl(methyl)zinc", methylZinc, "C6H8Zn"],
  ["bis(benzene)chromium", () => sandwich("Cr", BENZENE), "C12H12Cr"],
  ["(benzene)tricarbonylchromium", chromiumTricarbonyl, "C9H6CrO3"],
  ["the dicarbonyl(cyclopentadienyl)iron dimer", dimerOfIron, "C14H10Fe2O4"],
  ["uranocene", () => sandwich("U", [...BENZENE, 2, 1]), "C16H16U"],
  ["the allylpalladium chloride dimer", allylDimer, "C6H10Cl2Pd2"],
  ["Zeise's anion", zeise, "C2H4Cl3Pt-"],
  ["bis(cycloocta-1,5-diene)nickel", cod2Ni, "C16H24Ni"],
];

describe("a known complex drawn by hand, a line from the metal to each atom", () => {
  it.each(KNOWN)("%s: its formula, and no atom ringed for too many bonds", (_, drawn, known) => {
    const { model } = drawn();
    expect(formula(model)).toBe(known);
    expect([...overBondedDrawn(model)]).toEqual([]);
  });

  it.each(KNOWN)("%s: the SMILES written of it reads back to the same formula, no valence stated", (_, drawn, known) => {
    const back = drawnFromSmiles(drawnSmiles(drawn().model), "flat", true);
    expect(formula(back)).toBe(known);
    expect(back.atoms.filter((a) => a.el === "C" && (a.valence != null || a.radical))).toEqual([]);
  }, 60_000);

  it.each(KNOWN)("%s: *Check structures* counts the electrons of its formula and finds none unpaired, as drawn and as cleaned up", async (_, drawn, known) => {
    const [, symbols, charge] = known.match(/^(.*?)([+-]?)$/)!;
    const electrons = [...symbols.matchAll(/([A-Z][a-z]?)(\d*)/g)].reduce((n, [, el, k]) => n + elementOf(el)!.number * Number(k || 1), 0) - (charge === "+" ? 1 : charge === "-" ? -1 : 0);
    for (const m of [drawn().model, await laidOut(drawn().model)]) expect(readOf(m).pieces.map((p) => [p.electrons, p.unpaired])).toEqual([[electrons, []]]);
  });

  it.each(KNOWN)("%s: the plugin is asked with one bond to each ligand, its carbons with their hydrogens", (_, drawn, known) => {
    const { model } = drawn();
    const ct = readMolfile(blockOf(model).molblock)!;
    // (no line from the metal to a ligand's atom left: a carbonyl's and a methyl's carbon have their own one bond)
    const bound = new Set(ct.bonds.flatMap((b) => b.endpoints ?? []));
    expect(bound.size).toBeGreaterThan(1);
    expect(ct.bonds.filter((b) => !b.endpoints && (bound.has(b.a1) !== bound.has(b.a2)) && (ct.atoms[b.a1].symbol !== "C" || ct.atoms[b.a2].symbol !== "C"))).toEqual([]);
    // (its hydrogens as any reader fills them: four bonds to a carbon, three where VAL=3 says so)
    const sums = ct.atoms.map(() => 0);
    for (const b of ct.bonds) if (!b.endpoints && b.type < 4) [b.a1, b.a2].forEach((i) => (sums[i] += b.type));
    const filled = [...bound].reduce((n, i) => n + (ct.atoms[i].valence ?? 4 - Math.abs(ct.atoms[i].charge ?? 0)) - sums[i], 0);
    const asked = Number(/H(\d+)/.exec(known)![1]) - (known === "C6H8Zn" ? 3 : 0);
    const others = model.atoms.filter((a, i) => a.el === "C" && !bound.has(i)).reduce((n, a) => n + (undrawnHydrogens(model).get(a.id) ?? 0), 0);
    expect(filled + others - (known === "C6H8Zn" ? 3 : 0)).toBe(asked);
  });

  // (a reader that knows nothing of rings bound face-on: every single, double and triple bond of the file summed at both its atoms, a
  //  coordination bond at the metal alone; the valence stated filled up with hydrogens, or the element's own where none is)
  const asRead = (molfile: string): string => {
    const ct = readMolfile(molfile)!;
    const sums = ct.atoms.map(() => 0);
    for (const b of ct.bonds) for (const i of [b.a1, b.a2]) sums[i] += b.type < 4 ? b.type : metal.has(ct.atoms[i].symbol) ? 1 : 0;
    const n = new Map<string, number>([["C", 0], ["H", 0]]);
    let q = 0;
    ct.atoms.forEach((a, i) => {
      if (a.symbol === "*") return;
      n.set(a.symbol, (n.get(a.symbol) ?? 0) + 1);
      n.set("H", n.get("H")! + (a.valence != null ? a.valence - sums[i] : implicitHydrogens(a.symbol, sums[i], a.charge ?? 0, a.radical as Radical | undefined)));
      q += a.charge ?? 0;
    });
    return ["C", "H", ...[...n.keys()].filter((el) => el !== "C" && el !== "H").sort()].map((el) => `${el}${n.get(el)! > 1 ? n.get(el) : ""}`).join("") + (q < 0 ? "-" : "");
  };
  it.each(KNOWN)("%s: a MOL file of it, V2000 or V3000, says its hydrogens to a reader that takes each line for a bond, and to the page", (_, drawn, known) => {
    for (const version of ["V2000", "V3000"] as const) {
      const file = writeMolfile(drawn().model, { version });
      expect(asRead(file)).toBe(known);
      expect(formula(moleculesToEditorModel(readMoleculesFromText(file, "mol")).model as Model)).toBe(known);
    }
  });

  it("holds magnesocene's rings over the magnesium in 3D, and the thallium's over it, as an iron's", () => {
    for (const [el, rings] of [["Fe", 2], ["Mg", 2], ["Tl", 1]] as const) {
      const holds = metalHoldsOf(blockOf(sandwich(el, CP, rings).model).molblock)!;
      expect(holds.eta.map((e) => e.atoms.length)).toEqual(Array(rings).fill(5));
      expect(holds.anions.length).toBe(rings);
    }
  });

  it("a ring's carbon takes a group in place of its hydrogen, and a second none", () => {
    const h = sandwich("Fe", CP);
    const joined = (id: number) => ({ atoms: [{ x: 5, y: 5 }], bonds: [{ a: { id }, b: { new: 0 } }] });
    expect(valenceTakenAt(2, h.model)).toBe(3);
    expect(joinRefused(h.model, joined(2))).toBeNull();
    h.bond(2, h.at("C", 3, 3));
    expect(formula(h.model)).toBe("C11H12Fe");
    expect(joinRefused(h.model, joined(2))).toBe("C has no room for another bond");
  });
});

describe("ferrocene of ten lines and of two bonds to the rings' centres, a valence stated for the iron or none", () => {
  const byCentres = (): Hand => {
    const h = new Hand();
    const fe = h.at("Fe", 0, 0);
    const rings = [h.ring(fe, CP, 2), h.ring(fe, CP, -2)];
    for (const r of rings) h.centred(fe, r);
    return h;
  };
  // (a metal's stated valence counts its bonds as they are drawn, a line to a ring's carbon one, a bond to a ring's centre one: ten for the
  //  ten lines, two for the two bonds)
  it.each([
    ["ten lines", () => sandwich("Fe", CP), 10],
    ["two bonds to centres", byCentres, 2],
  ])("%s", (_, drawn, lines) => {
    for (const valence of [undefined, lines]) {
      const h = drawn();
      if (valence != null) h.atoms[0].valence = valence;
      expect(formula(h.model)).toBe("C10H10Fe");
      expect(undrawnHydrogens(h.model).get(1)).toBe(0);
      const { molblock } = blockOf(h.model);
      expect(molblock.match(/ENDPTS=\(5 /g)?.length).toBe(2);
      expect(molblock).not.toMatch(/ Fe [^\n]*VAL=[1-9]/);
      expect(metalHoldsOf(molblock)!.hydrides).toEqual([]);
    }
  });

  it("an arrow to the iron from each carbon, the carbons' valence stated - four, three to the ring and the hydrogen, the arrow none of it: cleaned up, each keeps its hydrogen", async () => {
    const { model } = arrowsFromLigand(sandwich("Fe", CP, 2, { dative: true }));
    const stated: Model = { ...model, atoms: model.atoms.map((a, i) => (a.el === "C" ? { ...a, valence: (i - 1) % 5 === 4 ? 3 : 4 } : a)) };
    const cleaned = await laidOut(stated);
    expect(cleaned.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    expect([formula(stated), formula(cleaned)]).toEqual(["C10H10Fe", "C10H10Fe"]);
    expect(cleaned.atoms.filter((a) => a.el === "C").map((a) => a.valence)).toEqual(stated.atoms.filter((a) => a.el === "C").map((a) => a.valence));
  });

  it("a carbon's stated valence counts the line to the metal as one of its bonds, and is less by it in the plugin's block", () => {
    const h = sandwich("Fe", CP);
    // (as a SMILES's [CH] of five bonds, or a file that states them: two single bonds, a double bond, the line, one hydrogen)
    for (const a of h.atoms.slice(1)) a.valence = [5, 5, 5, 5, 4][(a.id - 2) % 5];
    expect(formula(h.model)).toBe("C10H10Fe");
    const ct = readMolfile(blockOf(h.model).molblock)!;
    expect(ct.atoms.slice(1, 11).map((a) => a.valence)).toEqual([4, 4, 4, 4, 3, 4, 4, 4, 4, 3]);
  });
});

describe("each place that reads a drawing's hydrogens has the ligand's, drawn by lines or by a bond to its centre", () => {
  // (the drawing with each metal's lines to one ligand made one bond to its centre)
  const asCentred = (h: Hand, faces: readonly (readonly number[])[]): Hand => {
    const out = new Hand();
    out.atoms = [...h.atoms];
    const metals = new Map(faces.map((f) => [f, h.bonds.find((b) => b.b === f[0] && h.atoms[b.a - 1].el !== "C")!.a]));
    out.bonds = h.bonds.filter((b) => !faces.some((f) => b.a === metals.get(f) && f.includes(b.b)));
    for (const f of faces) out.centred(metals.get(f)!, f);
    return out;
  };
  const COMPLEXES: [string, () => Hand, number[][], string, string][] = [
    ["ferrocene", () => sandwich("Fe", CP), [[2, 3, 4, 5, 6], [7, 8, 9, 10, 11]], "C10H10Fe", "C11H12Fe"],
    ["ruthenocene", () => sandwich("Ru", CP), [[2, 3, 4, 5, 6], [7, 8, 9, 10, 11]], "C10H10Ru", "C11H12Ru"],
    [
      "cobaltocenium",
      () => {
        const h = sandwich("Co", CP);
        h.atoms[0].charge = 1;
        return h;
      },
      [[2, 3, 4, 5, 6], [7, 8, 9, 10, 11]],
      "C10H10Co+",
      "C11H12Co+",
    ],
    ["tricarbonyl(cyclopentadienyl)manganese", () => sandwich("Mn", CP, 1).carbonyl(1, -1.2, -1).carbonyl(1, 0, -1.6).carbonyl(1, 1.2, -1), [[2, 3, 4, 5, 6]], "C8H5MnO3", "C9H7MnO3"],
    ["bis(benzene)chromium", () => sandwich("Cr", BENZENE), [[2, 3, 4, 5, 6, 7], [8, 9, 10, 11, 12, 13]], "C12H12Cr", "C13H14Cr"],
    ["the allylpalladium chloride dimer", allylDimer, [[5, 6, 7], [8, 9, 10]], "C6H10Cl2Pd2", "C7H12Cl2Pd2"],
  ];
  const EACH = COMPLEXES.flatMap(([name, drawn, faces, known, methyl]) => [
    [`${name}, by lines`, drawn, faces, known, methyl] as const,
    [`${name}, by centres`, () => asCentred(drawn(), faces), faces, known, methyl] as const,
  ]);

  it.each(EACH)("%s: a conversation is told them atom by atom, and no carbon of the ligand has a lone pair to push", (_, drawn, faces) => {
    const { model } = drawn();
    const read = structureRead({ ...emptyWorkspaceDocument(), model, nextId: 5000 }, 1, model.atoms.map((a) => a.id));
    for (const f of faces) {
      expect(f.map((id) => read.atoms[id - 1].h)).toEqual(f.length === 3 ? [2, 1, 2] : f.map(() => 1));
      expect(f.map((id) => lonePairsOn(model.atoms[id - 1], model.atoms, model.bonds))).toEqual(f.map(() => 0));
    }
  });

  /** A drawing as the layout holds it: its bonds by their atoms' places. */
  const toLayOut = ({ atoms, bonds }: Model): { atoms: LayoutAtom[]; bonds: LayoutBond[] } => ({
    atoms: atoms as LayoutAtom[],
    bonds: bonds.map(({ a, b, endpoints, ...x }) => ({ ...x, a1: a - 1, a2: b - 1, ...(endpoints ? { endpoints: endpoints.map((i) => i - 1) } : {}) }) as LayoutBond),
  });
  it.each(EACH)("%s: a carbon's label has them", (_, drawn, faces) => {
    const { atoms, bonds } = toLayOut(drawn().model);
    const sums = bondValenceSums(atoms, bonds);
    for (const f of faces) expect(f.map((id) => labelHydrogens(atoms[id - 1], id - 1, sums, {}))).toEqual(f.length === 3 ? [2, 1, 2] : f.map(() => 1));
  });

  it("a ring drawn with single bonds goes to a plugin with a Kekule structure's double bonds, two to a cyclopentadienyl", () => {
    const ct = readMolfile(blockOf(sandwich("Fe", ones(CP)).model).molblock)!;
    expect(ct.bonds.filter((b) => b.type === 2).length).toBe(4);
    const allyl = new Hand();
    allyl.lines(allyl.at("Pd", 0, 0), allyl.chain(1, [1, 1], 2.4));
    expect(readMolfile(blockOf(allyl.model).molblock)!.bonds.filter((b) => b.type === 2).length).toBe(1);
  });

  it.each(EACH)("%s: Clean-up keeps the formula", async (_, drawn, __, known) => {
    expect(formula(await laidOut(drawn().model, styleOf(DEFAULT_STYLE_CHOICE)))).toBe(known);
  }, 60_000);

  // (one methyl at a time, in place of a hydrogen: at each carbon of a ring - at an allyl's middle)
  it.each(EACH)("%s: a methyl goes on in place of each hydrogen", (_, drawn, faces, __, methyl) => {
    const made = substituted(drawn().model, faces.flatMap((f) => (f.length === 3 ? [f[1]] : f)), "Me", "one");
    if (!made.ok) throw new Error(made.problems.join("; "));
    const all = [...made.made, ...made.aside];
    expect(all.length).toBe(faces.reduce((n, f) => n + (f.length === 3 ? 1 : f.length), 0));
    expect([...new Set(all.map((x) => formula(x.drawn)))]).toEqual([methyl]);
  }, 60_000);

  it.each(COMPLEXES)("%s: agrees with the formula a name's record gives", (name, drawn, _, known) => {
    const found = { title: name, formula: known.replace("+", ""), charge: known.endsWith("+") ? 1 : 0 } as Parameters<typeof notDrawnWhy>[1];
    expect(notDrawnWhy(drawn().model, found, "the service")).toBeNull();
  });
});

describe("a MOL file of ferrocene", () => {
  const vals = (file: string) => readMolfile(file)!.atoms.map((a) => a.valence ?? null);
  it("states five at a carbon with a double bond, a line to the iron and a hydrogen, and nothing at the fifth of its ring, which any reader gives its one", () => {
    expect(vals(writeMolfile(sandwich("Fe", CP).model, { version: "V3000" }))).toEqual([10, ...[5, 5, 5, 5, null], ...[5, 5, 5, 5, null]]);
  });
  it("keeps what is drawn or stated: a charge, an unpaired electron, a valence", () => {
    const h = sandwich("Fe", CP, 1);
    // (an anion's carbon: its two single bonds, the line and the hydrogen, four; an unpaired electron's the same)
    h.atoms[5].charge = -1;
    expect(vals(writeMolfile(h.model, { version: "V3000" }))).toEqual([5, 5, 5, 5, 5, 4]);
    h.atoms[5].charge = undefined;
    h.atoms[5].radical = "doublet";
    expect(vals(writeMolfile(h.model, { version: "V3000" }))).toEqual([5, 5, 5, 5, 5, 4]);
    // (no hydrogen on a carbon a file states four bonds of)
    h.atoms[1].valence = 4;
    expect(vals(writeMolfile(h.model, { version: "V3000" }))).toEqual([5, 4, 5, 5, 5, 4]);
    expect(formula(h.model)).toBe("C5H4Fe");
  });
});

describe("a SMILES from elsewhere that binds a ring's atoms one by one", () => {
  it("is read as it says: bracketed hydrogens kept, an atom out of brackets with none by its four bonds", () => {
    expect(formula(drawnFromSmiles("[Fe]12345678([CH]9=[CH]1[CH]2=[CH]3[CH]94)[CH]1=[CH]5[CH]6=[CH]7[CH]81", "flat", true))).toBe("C10H10Fe");
    const bare = drawnFromSmiles("[Fe]1234C5=C1C2=C3C54", "flat", true);
    expect(bare.atoms.filter((a) => a.el === "C").map((a) => undrawnHydrogens(bare).get(a.id))).toEqual([0, 0, 0, 0, 1]);
  }, 60_000);
});

describe("what is bound by an atom, not by its face, is as it was", () => {
  const bound = (metal: string, orders: readonly Bond["order"][], ring: boolean, at: readonly number[], cl = 0): Hand => {
    const h = new Hand();
    const m = h.at(metal, 0, 0);
    for (let k = 0; k < cl; k++) h.bond(m, h.at("Cl", -1.5, k));
    const ids = ring ? h.ring(m, orders, 3) : h.chain(m, orders, 2);
    return h.lines(m, at.map((i) => ids[i]));
  };
  it.each([
    ["a phenyl", bound("Pd", BENZENE, true, [0], 1), "C6H5ClPd"],
    ["an ethyl", bound("Pd", [1], false, [0], 1), "C2H5ClPd"],
    ["a cyclopropyl", bound("Pd", [1, 1, 1], true, [0], 1), "C3H5ClPd"],
    ["a metallacyclobutane", bound("Pt", [1, 1], false, [0, 2]), "C3H6Pt"],
    ["a metallacyclopropane", bound("Pt", [1], false, [0, 1]), "C2H4Pt"],
    ["a metallacyclopentadiene", bound("Zr", [2, 1, 2], false, [0, 3]), "C4H4Zr"],
  ])("%s", (_, h, known) => {
    expect(formula(h.model)).toBe(known);
    expect(formula(drawnFromSmiles(drawnSmiles(h.model), "flat", true))).toBe(known);
    expect(blockOf(h.model).molblock).not.toContain("ENDPTS");
  }, 60_000);
});

describe("a tin's rings bound by dashed lines", () => {
  it("are written as an iron's are, every line lent and no charge made, and leave no carbon a lone pair", () => {
    const said = (el: string) => drawnSmiles(sandwich(el, CP, 2, { coordination: true }).model);
    expect(said("Sn")).not.toMatch(/[+-]\d*\]/);
    expect(said("Sn").match(/->|<-/g)?.length).toBe(10);
    expect(said("Sn").replace("Sn", "Fe")).toBe(said("Fe"));
    const { model } = sandwich("Sn", CP, 2, { coordination: true });
    expect(model.atoms.filter((a) => a.el === "C").map((a) => lonePairsOn(a, model.atoms, model.bonds))).toEqual(Array.from({ length: 10 }, () => 0));
  });
});

describe("a nitrogen, a phosphorus or a boron among the atoms of a ligand, a line from the metal to each", () => {
  /** A five-membered ring over the metal, `el` the atom between its two double bonds. */
  const heteroRing = (h: Hand, m: number, el: string, y: number): number[] => {
    const ids = h.ring(m, CP, y);
    h.atoms[ids[4] - 1].el = el;
    h.lines(m, ids);
    return ids;
  };
  const tricarbonyl = (metal: string, el: string): Hand => {
    const h = new Hand();
    heteroRing(h, h.at(metal, 0, 0), el, 2);
    return h.carbonyl(1, -1.2, -1).carbonyl(1, 0, -1.6).carbonyl(1, 1.2, -1);
  };
  const ferrocene = (el: string, all = false): Hand => {
    const h = sandwich("Fe", CP, 1);
    const ids = heteroRing(h, 1, el, -2);
    if (all) for (const i of ids) h.atoms[i - 1].el = el;
    return h;
  };
  // (a pyrrolyl's N and a phospholyl's P have no hydrogen, the line to the metal their third bond; a borole's boron has one, all its three
  //  electrons in its bonds and none for the metal)
  const RINGS: [string, () => Hand, string][] = [
    ["tricarbonyl(pyrrolyl)manganese", () => tricarbonyl("Mn", "N"), "C7H4MnNO3"],
    ["azaferrocene", () => ferrocene("N"), "C9H9FeN"],
    ["phosphaferrocene", () => ferrocene("P"), "C9H9FeP"],
    ["pentaphosphaferrocene", () => ferrocene("P", true), "C5H5FeP5"],
    ["tricarbonyl(borole)iron", () => tricarbonyl("Fe", "B"), "C7H5BFeO3"],
  ];
  const read = (text: string) => moleculesToEditorModel(readMoleculesFromText(text, "mol")).model as Model;

  it.each(RINGS)("%s: the page, its SMILES, its files, the block a plugin is asked with and Clean-up hold one formula", async (_, drawn, known) => {
    const { model } = drawn();
    expect(formula(model)).toBe(known);
    expect([...overBondedDrawn(model)]).toEqual([]);
    expect(formula(drawnFromSmiles(drawnSmiles(model), "flat", true)), "SMILES").toBe(known);
    for (const version of ["V2000", "V3000"] as const) expect(formula(read(writeMolfile(model, { version }))), version).toBe(known);
    expect(formula(read(blockOf(model).molblock)), "the block").toBe(known);
    const laid = await laidOut(model, styleOf(DEFAULT_STYLE_CHOICE));
    expect(laid.bonds.filter((b) => b.endpoints?.length).length).toBeGreaterThan(0);
    expect(formula(laid), "Clean-up").toBe(known);
    // (and what is laid out is asked and written so too)
    expect(formula(read(blockOf(laid).molblock)), "the block of it").toBe(known);
    expect(formula(read(writeMolfile(laid, { version: "V3000" }))), "the file of it").toBe(known);
  }, 60_000);

  it("states a valence on the nitrogen alone, where the ring's lines become one bond to its centre: no carbon of it, nor of a ferrocene, needs one", async () => {
    const stating = (m: Model) => m.atoms.flatMap((a) => (a.valence != null ? [`${a.el}${a.valence}`] : []));
    const style = styleOf(DEFAULT_STYLE_CHOICE);
    expect(stating(await laidOut(tricarbonyl("Mn", "N").model, style))).toEqual(["N2"]);
    expect(stating(await laidOut(sandwich("Fe", CP, 2).model, style))).toEqual([]);
  }, 60_000);

  // (as a file states them with the line to the metal counted: a pyrrole's N-H, its nitrogen's valence four; ferrocene's carbons, five where
  //  the ring has a double bond and four where it has none)
  it.each([
    ["tricarbonyl(pyrrole)manganese", () => tricarbonyl("Mn", "N"), { N: [4] }, "C7H5MnNO3"],
    ["ferrocene", () => sandwich("Fe", CP, 2), { C: [5, 5, 5, 5, 4] }, "C10H10Fe"],
  ] as [string, () => Hand, Record<string, number[]>, string][])("%s: the valences its atoms state keep its hydrogens, in the block too", (_, drawn, states, known) => {
    const { atoms, bonds } = drawn();
    const of = (a: Atom) => atoms.filter((x) => x.el === a.el).indexOf(a);
    const model: Model = { atoms: atoms.map((a) => (states[a.el] ? { ...a, valence: states[a.el][of(a) % states[a.el].length] } : a)), bonds };
    expect(formula(model)).toBe(known);
    expect(formula(read(blockOf(model).molblock)), "the block").toBe(known);
  });

  it("a methyl on a borole's boron is its third bond, and no bond too many", () => {
    const h = tricarbonyl("Fe", "B");
    const boron = h.atoms.find((a) => a.el === "B")!;
    h.bond(boron.id, h.at("C", boron.x + 1.4, boron.y + 0.4));
    expect(formula(h.model)).toBe("C8H7BFeO3");
    expect([...overBondedDrawn(h.model)]).toEqual([]);
  });
});
