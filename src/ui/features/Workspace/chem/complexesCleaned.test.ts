import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { identityText } from "../../../../lib/chem/identity";
import { MENO } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedDrawn } from "../utils/quickAddSmiles";
import { asKeyLays, cleanUp, complexPlaced } from "./cleanUp";
import { undrawnHydrogens } from "./drawing";
import { smilesDrawing } from "./fromSmiles";
import { identityOfDrawn, structureInputOf } from "./identityOf";
import { liesOnItself } from "./namedWhereCrossed";

// Complexes typed by their formula or a SMILES, then cleaned up by the page's command: nothing refused, and one drawing by every path
// (docs/LAYOUT-2D.md, *7. Metals*).

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const typed = async (formula: string): Promise<Model> => asKeyLays(await complexPlaced(namedDrawn(formula)!, MENO), MENO);

/** `m` put down on a page alone and cleaned up by its command: what it says, or null, and the drawing then. */
async function cleaned(m: Model): Promise<{ said: string | null; now: Model }> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(m);
  const said = await cleanUp(store, null).then(() => null, (e: Error) => e.message);
  return { said, now: store.getState().model };
}

const metalOf = (m: Model) => m.atoms.find((a) => ["Ni", "Ir", "Pd", "Pt", "Ru", "Rh", "Mo", "Fe", "Zn"].includes(a.el))!;
/** The ways the bonds of `m`'s metal go, in degrees, in turn. */
function ways(m: Model): number[] {
  const metal = metalOf(m);
  const at = new Map(m.atoms.map((a) => [a.id, a]));
  const round = m.bonds.flatMap((b) => (b.a === metal.id ? [b.b] : b.b === metal.id ? [b.a] : [])).map((i) => at.get(i)!);
  return round.map((d) => (Math.round((Math.atan2(d.y - metal.y, d.x - metal.x) * 180) / Math.PI) + 360) % 360).sort((p, q) => p - q);
}
/** How far, in bonds, an atom of the one drawing is at the most from the nearest of its element in the other, both about their metal. */
function apart(p: Model, q: Model): number {
  const places = (m: Model) => m.atoms.map((a) => ({ el: a.el, x: (a.x - metalOf(m).x) / NOMINAL_BOND_LENGTH, y: (a.y - metalOf(m).y) / NOMINAL_BOND_LENGTH }));
  const [a, b] = [places(p), places(q)];
  const most = (of: typeof a, to: typeof a) => Math.max(...of.map((u) => Math.min(...to.filter((v) => v.el === u.el).map((v) => Math.hypot(u.x - v.x, u.y - v.y)))));
  return a.length === b.length ? Math.max(most(a, b), most(b, a)) : Infinity;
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

describe("a complex typed and then cleaned up", () => {
  it.each(["PdCl2(nbd)", "RuCl2(nbd)", "PtMe2(nbd)"])("%s: norbornadiene's two C=C side by side are read as they are drawn: nothing refused, nothing moved", async (formula) => {
    const m = await typed(formula);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(apart(now, m)).toBeLessThan(0.01);
    expect(identityOfDrawn(now).text).toBe(identityOfDrawn(m).text);
  });
});

describe("a diene bound to its metal by a bond to each of its four carbons", () => {
  const NBD = "<-[CH]4=[CH]->1C5[CH]->2=[CH]->3C4C5";
  const COD = "<-[CH]4=[CH]->1CC[CH]->2=[CH]->3CC4";
  const CO = "(<-[C-]#[O+])";
  it.each([
    ["PdCl2(nbd)", `Cl[Pd]123(Cl)${NBD}`],
    ["PdCl2(cod)", `Cl[Pd]123(Cl)${COD}`],
    ["Mo(CO)4(nbd)", `[Mo]123${CO}${CO}${CO}${CO}${NBD}`],
  ])("%s: drawn as the same typed by its formula, and cleaned up so", async (formula, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    const byName = await typed(formula);
    expect(apart(m, byName)).toBeLessThan(0.05);
    expect(identityOfDrawn(m).text).toBe(identityOfDrawn(byName).text);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(apart(now, m)).toBeLessThan(0.01);
  });

  it("butadiene's four atoms are one system, as before, and one C=C alone keeps its two bonds", async () => {
    const butadiene = await smilesDrawing(`[Fe]123${CO}${CO}${CO}<-[CH2]=[CH]->1[CH]->2=[CH2]->3`, MENO);
    expect(butadiene.bonds.filter((b) => b.endpoints?.length).map((b) => b.endpoints!.length)).toEqual([4]);
    const zeise = await smilesDrawing("Cl[Pt-]1(Cl)(Cl)<-[CH2]=[CH2]->1", MENO);
    expect(zeise.bonds.filter((b) => b.endpoints?.length)).toEqual([]);
    expect(ways(zeise).length).toBe(5);
  });

  it("a C=C whose carbons have a bond of their own to the metal, no H left, is a metallacycle's and keeps its bonds", async () => {
    const m = await smilesDrawing("Cl[Pt]123(Cl)[C]4=[C]1C5[C]2=[C]3C4C5", MENO);
    expect(m.bonds.filter((b) => b.endpoints?.length)).toEqual([]);
    expect(ways(m).length).toBe(6);
  });
});

describe("dienes drawn by hand, a line from the metal to each of their carbons", () => {
  type Spot = [el: string, x: number, y: number, charge?: number];
  /** A page's drawing: its atoms, and its bonds by their places in them, of one line where no order is given. */
  const drawnBy = (atoms: Spot[], bonds: [number, number, number?][]): Model => ({
    atoms: atoms.map(([el, x, y, charge], i) => ({ id: i + 1, x, y, r: 0.9, el, ...(charge ? { charge } : {}) })),
    bonds: bonds.map(([a, b, order], i) => ({ id: 1000 + i, a: a + 1, b: b + 1, order: (order ?? 1) as 1 | 2 | 3, stereo: "none" as const })),
  });
  /** Cyclooctadiene as an even octagon or norbornadiene, about (x, y), numbered from `from`, each of its four C=C carbons with a line to `metal`. */
  const cod = (from: number, metal: number, x: number, y = 0): [Spot[], [number, number, number?][]] => [
    Array.from({ length: 8 }, (_, i): Spot => ["C", x + 1.9 * Math.cos((Math.PI * i) / 4), y + 1.9 * Math.sin((Math.PI * i) / 4)]),
    [...Array.from({ length: 8 }, (_, i): [number, number, number] => [from + i, from + ((i + 1) % 8), i % 4 ? 1 : 2]), ...[0, 1, 4, 5].map((i): [number, number] => [metal, from + i])],
  ];
  const nbd = (from: number, metal: number, x: number): [Spot[], [number, number, number?][]] => [
    [[0, 1.5], [-1.3, 0.75], [-1.3, -0.75], [0, -1.5], [1.3, -0.75], [1.3, 0.75], [0.4, 0]].map(([u, v]): Spot => ["C", x + u, v]),
    [
      ...([[0, 1], [1, 2, 2], [2, 3], [3, 4], [4, 5, 2], [5, 0], [0, 6], [6, 3]] as [number, number, number?][]).map(([a, b, o]): [number, number, number?] => [from + a, from + b, o]),
      ...[1, 2, 4, 5].map((i): [number, number] => [metal, from + i]),
    ],
  ];
  const of = (rest: Spot[], own: [number, number, number?][], ...ligands: [Spot[], [number, number, number?][]][]) =>
    drawnBy([...rest, ...ligands.flatMap(([a]) => a)], [...own, ...ligands.flatMap(([, b]) => b)]);

  /** Whether the two ring neighbours of each C=C in a ring of eight are on one side of it. */
  const waysRound = (m: Model): boolean[] => {
    const at = new Map(m.atoms.map((a) => [a.id, a]));
    const near = (id: number, not: number) => m.bonds.flatMap((b) => (b.endpoints?.length ? [] : b.a === id ? [b.b] : b.b === id ? [b.a] : [])).filter((n) => n !== not && at.get(n)!.el === "C")[0];
    return m.bonds.filter((b) => b.order === 2).map(({ a, b }) => {
      const [p, q] = [at.get(a)!, at.get(b)!];
      const side = (n: number) => Math.sign((q.x - p.x) * (at.get(n)!.y - p.y) - (q.y - p.y) * (at.get(n)!.x - p.x));
      return side(near(a, b)) === side(near(b, a));
    });
  };

  const KNOWN: [string, () => Model, string, number][] = [
    ["Ni(cod)2", () => of([["Ni", 0, 0]], [], cod(1, 0, -3), cod(9, 0, 3)), "C16H24Ni", 2],
    ["Pd(nbd)2", () => of([["Pd", 0, 0]], [], nbd(1, 0, -2.6), nbd(8, 0, 2.6)), "C14H16Pd", 2],
    [
      "Fe(cod)(CO)3",
      () => of([["Fe", 0, 0], ["C", 1.2, 1], ["O", 2.2, 1.8], ["C", 1.6, 0], ["O", 2.9, 0], ["C", 1.2, -1], ["O", 2.2, -1.8]], [[0, 1], [1, 2, 3], [0, 3], [3, 4, 3], [0, 5], [5, 6, 3]], cod(7, 0, -3)),
      "C11H12FeO3",
      1,
    ],
    ["[Rh(cod)2]+", () => of([["Rh", 0, 0, 1]], [], cod(1, 0, -3), cod(9, 0, 3)), "C16H24Rh+", 2],
    ["[Ir(cod)Cl]2", () => of([["Ir", -1.5, 0], ["Ir", 1.5, 0], ["Cl", 0, 1.1], ["Cl", 0, -1.1]], [[0, 2], [2, 1], [1, 3], [3, 0]], cod(4, 0, -4.5), cod(12, 1, 4.5)), "C16H24Cl2Ir2", 2],
  ];
  it.each(KNOWN)("%s: cleaned up, each C=C bound by its middle, cis in its ring as drawn: the drawing its formula typed gives, and the same done again", async (formulaTyped, drawn, known, dienes) => {
    const m = drawn();
    expect(formula(m)).toBe(known);
    expect(waysRound(m).every(Boolean)).toBe(true);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(formula(now)).toBe(known);
    expect(now.bonds.filter((b) => b.endpoints?.length).map((b) => b.endpoints!.length)).toEqual(Array(2 * dienes).fill(2));
    expect(now.bonds.filter((b) => b.order === 2)).toHaveLength(2 * dienes);
    expect(waysRound(now).every(Boolean)).toBe(true);
    expect(identityOfDrawn(now).text).toBe(identityOfDrawn(m).text);
    expect(apart(now, await typed(formulaTyped))).toBeLessThan(0.01);
    const again = await cleaned(now);
    expect(again.said).toBeNull();
    expect(apart(again.now, now)).toBeLessThan(0.01);
  });

  it.each([
    ["(2Z,6Z)", -1.6, 3.4, true],
    ["(2E,6E)", 0.3, 2.2, false],
  ])("%s-octa-2,6-diene on PdCl2: each C=C stays the way round it is drawn", async (_, x, y, cis) => {
    const ligand: [Spot[], [number, number, number?][]] = [
      [1, -1].flatMap((s): Spot[] => [["C", -3.2, 0.7 * s], ["C", -2, 1.2 * s], ["C", -1, 2.2 * s], ["C", x, y * s]]),
      [[3, 4], [4, 5, 2], [5, 6], [3, 7], [7, 8], [8, 9, 2], [9, 10], [0, 4], [0, 5], [0, 8], [0, 9]],
    ];
    const m = of([["Pd", 0, 0], ["Cl", 1, 1], ["Cl", 1, -1]], [[0, 1], [0, 2]], ligand);
    expect(waysRound(m)).toEqual([cis, cis]);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(now.bonds.filter((b) => b.endpoints?.length)).toHaveLength(2);
    expect(waysRound(now)).toEqual([cis, cis]);
  });

  it("a C=C of the ring drawn trans is never laid out cis: refused and said, nothing moved", async () => {
    const m = of([["Ni", 0, 0]], [], cod(1, 0, -3));
    // (the CH2 at one end of the first C=C put over on the other side of its line)
    const [p, q, far] = [2, 3, 9].map((id) => m.atoms.find((a) => a.id === id)!);
    const [dx, dy] = [q.x - p.x, q.y - p.y];
    const t = ((far.x - p.x) * dx + (far.y - p.y) * dy) / (dx * dx + dy * dy);
    Object.assign(far, { x: 2 * (p.x + t * dx) - far.x, y: 2 * (p.y + t * dy) - far.y });
    expect(waysRound(m)).toEqual([false, true]);
    const { said, now } = await cleaned(m);
    expect(said).toContain("could not be laid out keeping its stereochemistry");
    expect(waysRound(now)).toEqual([false, true]);
    expect(now.bonds.filter((b) => b.endpoints?.length)).toEqual([]);
  });
});

describe("a porphyrin with a methyl on one N, on a metal", () => {
  const PORPHINE = "C1=CC2=CC3=CC=C(N3%12C)C=C4C=CC(=N4->%13)C=C5C=CC(N5%14)=CC1=N2->%11.[Zn]%11%12%13%14Cl";
  const PH = "c6ccccc6";

  it.each([
    ["the methyl's N on the metal", PORPHINE],
    ["that N not on the metal, phenyls round it", `C1=CC2=C(${PH})C3=CC=C(N3C)C(${PH})=C4C=CC(=N4->%13)C(${PH})=C5C=CC(N5%14)=C(${PH})C1=N2->%11.[Zn]%11%13%14Cl`],
  ])("%s: the square a zinc porphyrin is, the methyl inside it, a bond long, nothing on anything; and nothing refused", async (_name, smiles) => {
    const m = await smilesDrawing(smiles, MENO);
    expect(liesOnItself(m)).toEqual([]);
    const zn = metalOf(m);
    const off = (a: { x: number; y: number }) => ({ x: (a.x - zn.x) / NOMINAL_BOND_LENGTH, y: (a.y - zn.y) / NOMINAL_BOND_LENGTH });
    const ns = m.atoms.filter((a) => a.el === "N").map(off);
    expect(ns.map(({ x, y }) => (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360).sort((p, q) => p - q)).toEqual([45, 135, 225, 315]);
    const near = (id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
    const methyl = off(m.atoms.find((a) => a.el === "C" && near(a.id).length === 1)!);
    expect(Math.min(...ns.map((n) => Math.hypot(n.x - methyl.x, n.y - methyl.y)))).toBeCloseTo(1, 1);
    expect(Math.max(Math.abs(methyl.x), Math.abs(methyl.y))).toBeLessThanOrEqual(Math.max(...ns.map((n) => Math.abs(n.x))) + 0.05);
    const { said, now } = await cleaned(m);
    expect(said).toBeNull();
    expect(liesOnItself(now)).toEqual([]);
    // (Clean up may write a phenyl by its name)
    const [was, is] = [m, now].map((d) => identityText(structureInputOf(d).input));
    expect(is).toBe(was);
  });

  it("one drawing, whichever atom the text begins with and wherever it has the ring's double bonds", async () => {
    const [p, ...others] = await Promise.all(
      [
        PORPHINE,
        "C1=CC2=CC3=CC=C(N3%12)C=C4C=CC(=N4->%13)C=C5C=CC(N5%14C)=CC1=N2->%11.[Zn]%11%12%13%14Cl",
        "Cl[Zn]%11%12%13%14.CN5%12C6=CC=C5C=C7C=CC(=N7->%13)C=C8C=CC(N8%14)=CC9=N->%11C(C=C9)=C6",
      ].map((t) => smilesDrawing(t, MENO)),
    );
    for (const q of others) expect(apart(q, p)).toBeLessThan(0.01);
  });
});
