// A complex put down: only those of its groups that drawn out would lie on another part of it, or keep the cis or trans given from
// showing, are written by name; every other is drawn out. One rule for a SMILES typed and for a name of the dictionary.
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS, type CleanUpOptions } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { appendModel, createWorkspaceDocument, emptyWorkspaceDocument, expandAbbreviation, type WrittenAsLabel } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { namedDrawn } from "../utils/quickAddSmiles";
import { cleanUp, complexPlaced } from "./cleanUp";
import { fragmentsOf } from "./pieces";
import { partOf } from "./structuresIn";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { fewestNamed, liesOnItself, type NamedOf } from "./namedWhereCrossed";
import { measured } from "../../../../testing/timeouts";

// (no plugin at hand: a SMILES is Meno's own to read and draw)
vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const PPh3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const PCy3 = "P(C1CCCCC1)(C1CCCCC1)C1CCCCC1";
const XPHOS = "CC(C)c1cc(C(C)C)cc(C(C)C)c1-c1ccccc1P(C1CCCCC1)(C1CCCCC1)";
const style = styleOf(createWorkspaceDocument().getState().style);
const typed = async (smiles: string): Promise<Model> => withoutStereoOpen(await structureFromSmiles(smiles, style));
const identity = (m: Model) => identityOfDrawn(labelsDrawnOut(m)).text;
/** The groups written by name, each with how many. */
const names = (m: Model): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const a of m.atoms) if (/^(PPh3|PCy3|PMe3|Cy|Ph|OMs|Me|Mes|iPr|Tipp|NHMe)$/.test(a.el)) out[a.el] = (out[a.el] ?? 0) + 1;
  return out;
};
const notGiven = (m: Model) => m.atoms.some((a) => a.unsure?.said.some((s) => s.includes(ARRANGEMENT_SAID)));

/** Complexes as SMILES, and the groups each is put down with by name. */
const out: [string, string, Record<string, number>][] = [
  ["trans-PdCl2(PPh3)2", `Cl[Pd@SP2](Cl)(<-${PPh3})<-${PPh3}`, {}],
  ["cis-PdCl2(PPh3)2", `Cl[Pd@SP1](Cl)(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
  ["cis-PtCl2(PCy3)2", `Cl[Pt@SP1](Cl)(<-${PCy3})<-${PCy3}`, { PCy3: 2 }],
  ["Pd(PPh3)4", `[Pd](<-${PPh3})(<-${PPh3})(<-${PPh3})<-${PPh3}`, {}],
  ["RhCl(PPh3)3", `Cl[Rh](<-${PPh3})(<-${PPh3})<-${PPh3}`, {}],
  ["the first Grubbs catalyst", `Cl[Ru](Cl)(=Cc1ccccc1)(<-${PCy3})<-${PCy3}`, {}],
  ["XPhos Pd G1", `${XPHOS}->[Pd]%11(Cl)c%12ccccc%12CC[NH2]->%11`, { Cy: 2 }],
  ["XPhos Pd G2", `${XPHOS}->[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11`, { Cy: 2 }],
  ["XPhos Pd G3", `${XPHOS}->[Pd]%11(OS(C)(=O)=O)c%12ccccc%12-c%13ccccc%13[NH2]->%11`, {}],
  ["(cinnamyl)PdCl(PPh3)", "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(c4ccccc4)(c5ccccc5)c6ccccc6", {}],
  ["(1,1-diphenylallyl)PdCl(PPh3)", "c3ccccc3[C]1(c4ccccc4)[CH]2[CH2][Pd]12(Cl)P(c5ccccc5)(c6ccccc6)c7ccccc7", { PPh3: 1 }],
  // (its CO between two phenyls, 0.54 of a bond from both, though nothing touches; a chloride between two ends where they begin)
  ["IrCl(CO)(PPh3)2, with no arrangement given", `Cl[Ir](<-[C-]#[O+])(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
  ["trans-IrCl(CO)(PPh3)2", `Cl[Ir@SP2](<-[C-]#[O+])(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
];

describe("a complex put down from a SMILES", () => {
  it.each(out)("%s", async (_, smiles, want) => {
    const m = await typed(smiles);
    expect(names(m)).toEqual(want);
    expect(liesOnItself(m)).toEqual([]);
  }, measured(2500));
  it("the phosphines beside a squeezed CO are named where they stand, across from each other, and one drawn out again is the PPh3 it was", async () => {
    const m = await typed(`Cl[Ir](<-[C-]#[O+])(<-${PPh3})<-${PPh3}`);
    const [ir, p, q] = [m.atoms.find((a) => a.el === "Ir")!, ...m.atoms.filter((a) => a.el === "PPh3")];
    const [u, v] = [p, q].map((a) => [a.x - ir.x, a.y - ir.y]);
    expect((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]))).toBeCloseTo(-1, 3);
    const open = expandAbbreviation({ ...emptyWorkspaceDocument(), model: m, nextId: 5000 }, p.id).model;
    expect(open.atoms.filter((a) => a.el === "PPh3").length).toBe(1);
    expect(open.atoms.filter((a) => a.el === "C").length).toBe(19);
    // (and the compound typed by its name is the trans one still, its names drawn out)
    const said = (x: Model) => identityOfDrawn(labelsDrawnOut(x)).text;
    expect(said(await complexPlaced(namedDrawn("Vaska's complex")))).toBe(said(await typed(`Cl[Ir@SP2](<-[C-]#[O+])(<-${PPh3})<-${PPh3}`)));
  }, measured(1_150));

  it("a given cis and trans are both shown, and are two compounds", async () => {
    const [cis, trans] = [await typed(out[1][1]), await typed(out[0][1])];
    expect([notGiven(cis), notGiven(trans)]).toEqual([false, false]);
    expect(identity(cis)).not.toBe(identity(trans));
  });
});

describe("a complex put down by its name in the dictionary", () => {
  it("with its cyclohexyls by name where they lie on something, and nothing else", async () => {
    const drawn = namedDrawn("BrettPhos Pd G3");
    expect(liesOnItself(drawn).length).toBeGreaterThan(0);
    const m = await complexPlaced(drawn, style);
    expect(names(m)).toEqual({ Cy: 2 });
    expect(liesOnItself(m)).toEqual([]);
    expect(identity(m)).toBe(identity(drawn));
  }, measured(4300));
  it("as the dictionary draws it where that shows well, and where nothing written by name helps", async () => {
    for (const name of ["Pd(PPh3)4", "XPhos Pd G4", "Grubbs II", "[Ir(cod)Cl]2"]) {
      const drawn = namedDrawn(name);
      expect(await complexPlaced(drawn, style)).toBe(drawn);
    }
  }, measured(14_200));
});

it("with its phenyls by name where those leave the two dppf clear of each other", async () => {
  const drawn = namedDrawn("Pd(dppf)2");
  expect(liesOnItself(drawn).length).toBeGreaterThan(0);
  const m = await complexPlaced(drawn, style);
  expect(names(m)).toEqual({ Ph: 8 });
  expect(liesOnItself(m)).toEqual([]);
  expect(identity(m)).toBe(identity(drawn));
}, measured(14_600));

it("a dictionary's drawing no name makes better stays as it lies", async () => {
  const drawn = namedDrawn("[Ir(cod)Cl]2");
  const turned = { ...drawn, atoms: drawn.atoms.map((a) => ({ ...a, x: a.x * 0.8 - a.y * 0.6, y: a.x * 0.6 + a.y * 0.8 })) };
  expect(liesOnItself(turned).length).toBeGreaterThan(0);
  expect(await complexPlaced(turned, style)).toBe(turned);
}, 60000);

/** `m` on a page, cleaned up. */
async function cleaned(m: Model, options: Partial<CleanUpOptions> = {}): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: m, nextId: 5000 }));
  await cleanUp(store, m.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, ...options });
  return store.getState().model;
}
/** Each atom's element and where it is from the middle of its drawing, in bonds: alike in two drawings that are one. */
const places = (m: Model): string[] => {
  const mid = (k: "x" | "y") => m.atoms.reduce((t, a) => t + a[k], 0) / m.atoms.length;
  const [x, y] = [mid("x"), mid("y")];
  return m.atoms.map((a) => `${a.el} ${((a.x - x) / L + 100).toFixed(1)} ${((a.y - y) / L + 100).toFixed(1)}`).sort();
};
const CINNAMYL = "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(c4ccccc4)(c5ccccc5)c6ccccc6";
/** One whose PPh3 is written by name: drawn out, it lies on the rest. */
const DIPHENYLALLYL = "c3ccccc3[C]1(c4ccccc4)[CH]2[CH2][Pd]12(Cl)P(c5ccccc5)(c6ccccc6)c7ccccc7";

describe("a complex put down and then cleaned up", () => {
  it.each([
    ["(cinnamyl)PdCl(PPh3)", CINNAMYL, {}],
    ["(1,1-diphenylallyl)PdCl(PPh3)", DIPHENYLALLYL, { PPh3: 1 }],
    ["cis-PdCl2(PPh3)2", `Cl[Pd@SP1](Cl)(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
    ["XPhos Pd G2", `${XPHOS}->[Pd]%11(Cl)c%12ccccc%12-c%13ccccc%13[NH2]->%11`, { Cy: 2 }],
    ["IrCl(CO)(PPh3)2", `Cl[Ir](<-[C-]#[O+])(<-${PPh3})<-${PPh3}`, { PPh3: 2 }],
    ["a cinnamyl with a hand on it", "O[C@H](C)c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", {}],
  ] as [string, string, Record<string, number>][])("is one drawing, and cleaned twice is cleaned once: %s", async (_, smiles, want) => {
    const put = await typed(smiles);
    const once = await cleaned(put);
    const twice = await cleaned(once);
    for (const m of [put, once, twice]) {
      expect(names(m)).toEqual(want);
      expect(liesOnItself(m)).toEqual([]);
      expect(identity(m)).toBe(identity(put));
      expect(places(m)).toEqual(places(put));
    }
  });
  it("goes by the key's own rule where that lies on itself nowhere: its phosphines by name", async () => {
    expect(names(await cleaned(await typed(out[0][1])))).toEqual({ PPh3: 2 });
    expect(names(await cleaned(await typed(out[3][1])))).toEqual({ PPh3: 4 });
  });
  // (its chlorides are turned about the metal, clear of the mesityls' methyls, as those of the same complex by its name are)
  it("and by the key's own rule where a label at the metal can be turned clear: a Hoveyda catalyst's isopropyl by name", async () => {
    const once = await cleaned(await typed("Cl[Ru]1(Cl)(=Cc2ccccc2O->1C(C)C)=C1N(c2c(C)cc(C)cc2C)CCN1c1c(C)cc(C)cc1C"));
    expect(names(once)).toEqual({ iPr: 1 });
    expect(liesOnItself(once)).toEqual([]);
  });
  it("by its options: every group drawn out where that is asked, and what is written kept as it is", async () => {
    const put = await typed(DIPHENYLALLYL);
    const whole = await cleaned(put, { labels: "drawnOut" });
    expect(names(whole)).toEqual({});
    expect(liesOnItself(whole).length).toBeGreaterThan(0);
    expect(names(await cleaned(whole, { labels: "kept" }))).toEqual({});
    expect(names(await cleaned(put, { labels: "kept" }))).toEqual({ PPh3: 1 });
    // (and one drawn out as asked, where that shows well, is the drawing put down)
    const cinnamyl = await typed(CINNAMYL);
    expect(places(await cleaned(await cleaned(cinnamyl, { labels: "drawnOut" })))).toEqual(places(cinnamyl));
  });
  it("and stays by the key's own way where its chlorides, turned about the metal, stand clear of the mesityls' methyls", async () => {
    const m = await cleaned(namedDrawn("Zhan catalyst-1B"));
    expect(names(m)).toEqual({ iPr: 1 });
    expect(liesOnItself(m)).toEqual([]);
  });
  it("a label that stays is the one on the page, all it holds with it", async () => {
    const put = await typed(DIPHENYLALLYL);
    const red: Model = { ...put, atoms: put.atoms.map((a) => (a.el === "PPh3" ? { ...a, color: "#c00000", labelSide: "right" } : a)) };
    const [before, after] = [red, await cleaned(red)].map((m) => m.atoms.find((a) => a.el === "PPh3")!);
    expect({ ...after, x: 0, y: 0 }).toEqual({ ...before, x: 0, y: 0 });
  });
  it("a salt's label stays as it is written, its metal with it", async () => {
    const put = await typed(DIPHENYLALLYL);
    // (on the phenyl's carbon furthest from the palladium)
    const pd = put.atoms.find((a) => a.el === "Pd")!;
    const far = put.atoms.filter((a) => a.el === "C").sort((p, q) => Math.hypot(q.x - pd.x, q.y - pd.y) - Math.hypot(p.x - pd.x, p.y - pd.y))[0];
    const label = { ...far, id: 900, el: "CO2Na", x: far.x + (far.x - pd.x) / 3, y: far.y + (far.y - pd.y) / 3 };
    const salt: Model = { atoms: [...put.atoms, label], bonds: [...put.bonds, { id: 901, a: far.id, b: 900, order: 1 }] as Model["bonds"] };
    const m = await cleaned(salt);
    expect(m.atoms.filter((a) => a.el === "CO2Na" || a.el === "PPh3").map((a) => a.el).sort()).toEqual(["CO2Na", "PPh3"]);
    expect(m.atoms.some((a) => a.el === "Na")).toBe(false);
  }, measured(1_050));
});

/** A made-up complex: a palladium at the middle, `at` its other atoms by element and place, `bonds` between them. */
const made = (at: [string, number, number][], bonds: [number, number, order?: 1 | 2 | 3][]): Model => ({
  atoms: at.map(([el, x, y], id) => ({ id, el, x, y, r: 0.9 })) as Model["atoms"],
  bonds: bonds.map(([a, b, order = 1], id) => ({ id, a, b, order })) as Model["bonds"],
});

describe("where a drawing lies on itself", () => {
  const cross: [string, number, number][] = [["Pd", 0, 0], ["C", 6, 0], ["C", 3, -3], ["C", 3, 3]];
  it("two bonds that cross count, but not of metals and the atoms bound to them alone", () => {
    expect(liesOnItself(made(cross, [[0, 1], [2, 3]]))).toEqual([[0, 1, 2, 3]]);
    expect(liesOnItself(made(cross, [[0, 1], [2, 3], [0, 2], [0, 3]]))).toEqual([]);
  });
  it("two atoms not bound to each other count where they are nearer than half a bond, and not beyond", () => {
    const by = (apart: number) => made([["Pd", 0, 0], ["C", 10 * L, 0], ["C", 11 * L, 0], ["C", 10 * L, apart * L], ["C", 9 * L, apart * L]], [[1, 2], [3, 4]]);
    expect(liesOnItself(by(0.49))).toEqual([[1, 3]]);
    expect(liesOnItself(by(0.51))).toEqual([]);
    // (two bound to each other, however short their bond)
    expect(liesOnItself(made([["Pd", 0, 0], ["C", 10 * L, 0], ["C", 11 * L, 0], ["C", 12 * L, 0], ["O", 12 * L, 0.4 * L]], [[1, 2], [2, 3], [3, 4]]))).toEqual([]);
  });
  // (a CH3 at `off`, in bonds, from the middle of the bond between the two middle carbons of 2-methylpropene, its own bond going straight away
  // from it: half a bond and more from each of the two. A double bond's lines stand 0.09 to each side, a triple one's outer ones 0.18)
  const beside = (off: number, order: 1 | 2 | 3) =>
    made([["Pd", 0, 0], ["C", 10 * L, 0], ["C", 11 * L, 0], ["C", 9.5 * L, -0.87 * L], ["C", 9.5 * L, 0.87 * L], ["C", 10.5 * L, off * L], ["C", 10.5 * L, (off + 1) * L]], [[1, 2, order], [1, 3], [1, 4], [5, 6]]);
  it("a bond's bare end on a line of a double or a triple bond counts, as one on a single bond does, and not beyond", () => {
    const [on, off] = [[[5, 1, 2]], []];
    expect([0.09, 0.11].map((d) => liesOnItself(beside(d, 1)))).toEqual([on, off]);
    expect([0.05, 0.11, 0.18, 0.2].map((d) => liesOnItself(beside(d, 2)))).toEqual([on, on, on, off]);
    expect([0.05, 0.11, 0.27, 0.29].map((d) => liesOnItself(beside(d, 3)))).toEqual([on, on, on, off]);
  });
  it("a ligand of two atoms between the rings of two others counts where both are nearer than a bond to both its atoms, one of one atom does not", () => {
    // (a carbon with an oxygen on a palladium, and a benzene ring on either side, its near edge `apart` bonds away and level with the two)
    const between = (apart: number, two: boolean) => {
      const h = Math.sqrt(3) / 2;
      const ring = (side: 1 | -1) => [[0, -0.5], [0, 0.5], [h, 1], [2 * h, 0.5], [2 * h, -0.5], [h, -1]].map(([x, y]): [string, number, number] => ["C", side * (apart + x) * L, (1.5 + y) * L]);
      const joined = [0, 1, 2, 3, 4, 5].map((i): [number, number] => [i, (i + 1) % 6]);
      const own: [string, number, number][] = two ? [["Pd", 0, 0], ["C", 0, L], ["O", 0, 2 * L]] : [["Pd", 0, 0], ["Cl", 0, L]];
      const n = own.length;
      return made([...own, ...ring(1), ...ring(-1)], [[0, 1], ...(two ? [[1, 2] as [number, number]] : []), ...joined.map(([a, b]): [number, number] => [n + a, n + b]), ...joined.map(([a, b]): [number, number] => [n + 6 + a, n + 6 + b])]);
    };
    expect(liesOnItself(between(0.95, true)).map((ids) => ids.slice(0, 2))).toEqual([[1, 2]]);
    expect(liesOnItself(between(1.05, true))).toEqual([]);
    expect(liesOnItself(between(0.95, false))).toEqual([]);
  });
  it("a label's letters on a bond count, its atom clear of the bond's line", () => {
    const by = (off: number) => made([["Pd", 0, 0], ["C", 10 * L, 0], ["C", 11 * L, 0], ["N", 10.5 * L, off * L]], [[1, 2]]);
    expect(liesOnItself(by(0.2))).toEqual([[3, 1, 2]]);
    expect(liesOnItself(by(1))).toEqual([]);
    // (and on a bond as wide as it is drawn: a ring's bold front edge)
    const bold = (m: Model): Model => ({ ...m, bonds: m.bonds.map((b) => ({ ...b, display: "bold" })) });
    expect([by(0.34), bold(by(0.34)), bold(by(0.42))].map((m) => liesOnItself(m).length)).toEqual([0, 1, 0]);
  });
});

describe("the fewest names", () => {
  // (a palladium 0; on it P 1 and P 2, each with a group of three carbons; a nitrogen 9 with one; an aryl carbon 13 with one)
  const model = made(
    [["Pd", 0, 0], ["P", 3, 0], ["P", -3, 0], ...Array.from({ length: 6 }, (_, i): [string, number, number] => ["C", 9 + i * 3, 9]), ["N", 0, 3], ...Array.from({ length: 3 }, (_, i): [string, number, number] => ["C", 9 + i * 3, 20]), ["C", 0, -3], ...Array.from({ length: 3 }, (_, i): [string, number, number] => ["C", 9 + i * 3, -20]), ["C", 40, 0]],
    [[0, 1], [0, 2], [0, 9], [0, 13], [1, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8], [9, 10], [10, 11], [11, 12], [13, 14], [14, 15], [15, 16], [9, 17]],
  );
  const groups: WrittenAsLabel[] = [
    { atoms: [3, 4, 5], at: 3, label: "Cy" },
    { atoms: [6, 7, 8], at: 6, label: "Cy" },
    { atoms: [10, 11, 12], at: 10, label: "Ts" },
    { atoms: [14, 15, 16], at: 14, label: "iPr" },
    { atoms: [17], at: 17, label: "Me" },
  ];
  /** A layout that lies on itself but where `enough` of what is named; and what it was asked, in turn. */
  const lay = (enough: (labels: string[]) => boolean) => {
    const asked: string[][] = [];
    const drawn = async (named: NamedOf) => {
      const labels = (named(model, groups) ?? []).map((g) => g.label);
      asked.push(labels);
      return enough(labels) ? made([["Pd", 0, 0]], []) : made([["Pd", 0, 0], ["C", 6, 0], ["C", 3, -3], ["C", 3, 3]], [[0, 1], [2, 3]]);
    };
    return { asked, drawn };
  };
  const never = () => false;
  it("drawn out where that shows well", async () => {
    const { asked, drawn } = lay(() => true);
    await fewestNamed(drawn, () => true, never);
    expect(asked).toEqual([[]]);
  });
  it("one name before two, like groups together, none on a carbon nor of one atom", async () => {
    const { asked, drawn } = lay((l) => l.includes("Cy") && l.includes("Ts"));
    await fewestNamed(drawn, () => false, never);
    expect(asked.map((l) => l.join(" "))).toEqual(["", "Ts", "Cy Cy", "Cy Cy Ts"]);
  });
  it("what cannot be laid out drawn out is, with names; what cannot at all says why it could not be drawn out", async () => {
    const m = made([["Pd", 0, 0]], []);
    const refusing = (always: boolean) => async (named: NamedOf) => {
      const n = named(model, groups)?.length ?? 0;
      if (always || !n) throw new Error(`refused with ${n}`);
      return m;
    };
    expect(await fewestNamed(refusing(false), () => true, never)).toBe(m);
    await expect(fewestNamed(refusing(true), () => true, never)).rejects.toThrow("refused with 0");
    await expect(fewestNamed(refusing(false), () => true, () => true)).rejects.toThrow("refused with 0");
  });
});

/** `ms` side by side on one page, the first `x` from its middle, cleaned up together: each as it is after each of `times`, from the left. */
async function cleanedTogether(ms: readonly Model[], times: number, x = 0): Promise<Model[][]> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ms.reduce((on, m, k) => appendModel(on, { ...m, atoms: m.atoms.map((a) => ({ ...a, x: a.x + x + 40 * L * k })) }), d));
  const left = (m: Model) => Math.min(...m.atoms.map((a) => a.x));
  const out: Model[][] = [];
  for (let n = 0; n < times; n++) {
    await cleanUp(store, store.getState().model.atoms.map((a) => a.id), CLEAN_UP_DEFAULTS);
    const { model } = store.getState();
    out.push(fragmentsOf(model).map((f) => partOf(model, f)).sort((p, q) => left(p) - left(q)));
  }
  return out;
}

describe("complexes cleaned up together, and one wherever it stands on the page", () => {
  const PMe3 = "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C";
  // (each with an allyl's chain the layout lays at 150 degrees: bent wherever it stands, and not by rounding)
  const OF_150: [string, string][] = [
    ["(cinnamyl)PdCl(PPh3)", CINNAMYL],
    ["(1,1-diphenylallyl)PdCl(PPh3)", DIPHENYLALLYL],
    ["(1,3-diphenylallyl)PdCl(PMe3)", "c1ccccc1[CH]2[CH]3[CH](c4ccccc4)[Pd]23(Cl)P(C)(C)C"],
  ];
  it("each is drawn as it is alone, whatever stands beside it, at the first press and the third", async () => {
    const [a, b] = [await typed(PMe3), await typed(CINNAMYL)];
    const [alone, other] = [places(await cleaned(a)), places(await cleaned(b))];
    expect(other).toEqual(places(b));
    for (const [ms, want] of [[[a, b], [alone, other]], [[b, a], [other, alone]], [[b, b], [other, other]]] as const) {
      for (const now of await cleanedTogether(ms, 3)) expect(now.map(places)).toEqual(want);
    }
  }, 60000);
  it.each(OF_150)("%s is one drawing at any place on the page", async (_, smiles) => {
    const m = await typed(smiles);
    const want = places(await cleaned(m));
    for (const x of [123.4, 900, -917.3, 1000]) expect((await cleanedTogether([m], 2, x)).map(([now]) => places(now))).toEqual([want, want]);
  }, 60000);
});
