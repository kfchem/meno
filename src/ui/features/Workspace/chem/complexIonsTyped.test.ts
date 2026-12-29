/**
 * A complex ion typed as chemists write it, its charge behind the brackets - [Ru(bpy)3]2+, [PtCl4]2- (docs/LAYOUT-2D.md, section 7): read as
 * the complex, that charge on its metal, and drawn as the same ion written as a SMILES is, and as it is with a counter-ion. Where the formula
 * does not say how the ion is held together, its words, the charge raised.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const STYLE = STYLE_PRESETS[0].style;
const chelates = (m: string, one: (ring: number, end: string) => string) => `[${m}]123(${one(4, "1")})(${one(4, "2")})${one(4, "3")}`;
const bpy = (r: number, m: string) => `<-n${r}ccccc${r}-c${r}ccccn->${m}${r}`;
const phen = (r: number, m: string) => `<-n${r}cccc5ccc6cccn->${m}c6c${r}5`;
const FPPY = (m: string) => `(c5cc(F)cc(F)c5-c5ccc(C(F)(F)F)cn->${m}5)`;

// (by hand: the formula, the charge, and the atoms on the metal, a double bond bound by its middle as *)
const ions: { typed: string; formula: string; metal: string; charge: number; on: string; smiles?: string }[] = [
  { typed: "[Ru(bpy)3]2+", formula: "C30H24N6Ru 2+", metal: "Ru", charge: 2, on: "N N N N N N", smiles: chelates("Ru+2", bpy) },
  { typed: "[Ru(phen)3]2+", formula: "C36H24N6Ru 2+", metal: "Ru", charge: 2, on: "N N N N N N", smiles: chelates("Ru+2", phen) },
  { typed: "[Fe(phen)3]2+", formula: "C36H24FeN6 2+", metal: "Fe", charge: 2, on: "N N N N N N", smiles: chelates("Fe+2", phen) },
  {
    typed: "[Ir(dF(CF3)ppy)2(dtbbpy)]+", formula: "C42H34F10IrN4+", metal: "Ir", charge: 1, on: "C C N N N N",
    smiles: `[Ir+]123${FPPY("1")}${FPPY("2")}<-n4ccc(C(C)(C)C)cc4-c4cc(C(C)(C)C)ccn->34`,
  },
  { typed: "[Co(NH3)6]3+", formula: "CoH18N6 3+", metal: "Co", charge: 3, on: "N N N N N N", smiles: "[NH3]->[Co+3](<-[NH3])(<-[NH3])(<-[NH3])(<-[NH3])<-[NH3]" },
  { typed: "[PtCl4]2-", formula: "Cl4Pt 2-", metal: "Pt", charge: -2, on: "Cl Cl Cl Cl", smiles: "Cl[Pt-2](Cl)(Cl)Cl" },
  { typed: "[Fe(CN)6]4-", formula: "C6FeN6 4-", metal: "Fe", charge: -4, on: "C C C C C C", smiles: "N#C[Fe-4](C#N)(C#N)(C#N)(C#N)C#N" },
  { typed: "[Cu(MeCN)4]+", formula: "C8H12CuN4+", metal: "Cu", charge: 1, on: "N N N N", smiles: "CC#N->[Cu+](<-N#CC)(<-N#CC)<-N#CC" },
  { typed: "[Rh(cod)2]+", formula: "C16H24Rh+", metal: "Rh", charge: 1, on: "* * * *" },
  { typed: "[PdCl4]2-", formula: "Cl4Pd 2-", metal: "Pd", charge: -2, on: "Cl Cl Cl Cl", smiles: "Cl[Pd-2](Cl)(Cl)Cl" },
];

type At = { x: number; y: number };
const off = (p: At, q: At) => Math.hypot(p.x - q.x, p.y - q.y) / L;
const near = (m: Model, id: number) => m.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
const charge = (m: Model) => m.atoms.reduce((q, a) => q + (a.charge ?? 0), 0);

/** How far the two drawings are from one another at most, in bond lengths, each about its metal, atom for atom of one element and charge. */
function apart(p: Model, q: Model, metal: string): number {
  const about = (m: Model) => {
    const c = m.atoms.find((a) => a.el === metal)!;
    return m.atoms.map((a) => ({ of: `${a.el}${a.charge ?? 0}`, x: a.x - c.x, y: a.y - c.y }));
  };
  const [a, b] = [about(p), about(q)];
  if (a.length !== b.length) return Infinity;
  return Math.max(...a.map((x) => Math.min(...b.filter((y) => y.of === x.of).map((y) => off(x, y)))));
}

/** `model` on a page, cleaned up, its CF3 drawn out: Clean up writes every CF3 by its name otherwise. */
async function cleaned(model: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().pasteModel(model);
  const m = store.getState().model;
  store.getState().setSel({ atoms: new Set(m.atoms.map((a) => a.id)), bonds: new Set(m.bonds.map((b) => b.id)) });
  await cleanUp(store, m.atoms.map((a) => a.id), { ...CLEAN_UP_DEFAULTS, labels: "drawnOut" }, { part: store.getState().sel });
  return store.getState().model;
}

/** What Quick Add's field takes `typed` as, put down. */
async function typed(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  if (first?.as !== "label") throw new Error(`${text}: ${first?.as ?? "nothing"}`);
  return namedArriving(first.label, STYLE);
}

describe("a complex ion typed with its charge behind the brackets", () => {
  it.each(ions)("$typed is the complex, its charge on the metal", async (ion) => {
    const m = await typed(ion.typed);
    expect(partFormula(labelsDrawnOut(m))).toBe(ion.formula);
    const metals = m.atoms.filter((a) => a.el === ion.metal);
    expect(metals.map((a) => a.charge)).toEqual([ion.charge]);
    expect(charge(m)).toBe(ion.charge);
    const el = new Map(m.atoms.map((a) => [a.id, a.el]));
    expect(near(m, metals[0].id).map((x) => el.get(x)).sort().join(" ")).toBe(ion.on);
  }, 30000);

  it.each(ions)("$typed is one drawing typed, written as a SMILES, cleaned up and with its charge typed otherwise", async (ion) => {
    const m = await typed(ion.typed);
    if (ion.smiles) expect(apart(withoutStereoOpen(await structureFromSmiles(ion.smiles, STYLE)), m, ion.metal), "SMILES").toBeLessThan(0.02);
    expect(apart(await cleaned(m), m, ion.metal), "cleaned up").toBeLessThan(0.02);
    const [, body, n, sign] = /^(.*\])(\d*)([+-])$/.exec(ion.typed)!;
    for (const text of [`${body}^${n}${sign}`, `${body}${sign}${n}`, `${body}${n}${sign.replace("-", "\u2212")}`]) expect(await typed(text), text).toEqual(m);
  }, 60000);

  it("[Ru(phen)3]2+ is drawn as it is in [Ru(phen)3]Cl2", async () => {
    const salt = await typed("[Ru(phen)3]Cl2");
    const cation = { ...salt, atoms: salt.atoms.filter((a) => a.el !== "Cl") };
    expect(apart(await typed("[Ru(phen)3]2+"), cation, "Ru")).toBeLessThan(0.02);
  }, 30000);

  it("[Rh(dppf)(cod)]+ has it on its rhodium: the iron of its ligand is no second metal of the ion's", async () => {
    const m = await typed("[Rh(dppf)(cod)]+");
    expect(partFormula(labelsDrawnOut(m))).toBe("C42H40FeP2Rh+");
    expect(m.atoms.find((a) => a.el === "Rh")!.charge).toBe(1);
  }, 30000);

  it("is its words, its formula and charge known, where the formula does not say what holds its metals, or which has the charge", async () => {
    for (const [text, formula] of [["[Re2Cl8]2-", "Cl8Re2 2-"], ["[Mo2Cl8]4-", "Cl8Mo2 4-"], ["[Rh2(OAc)4]+", "C8H12O8Rh2+"]]) {
      const m = await typed(text);
      expect(m.atoms.map((a) => a.el), text).toEqual([text]);
      expect(partFormula(labelsDrawnOut(m)), text).toBe(formula);
    }
  });

  it("is not read of a charge of none", () => {
    expect(resolve("[Ru(bpy)3]0+", "molecule").readings).toEqual([]);
  });

  // (by hand: the formula, and what the drawing has on its centre)
  it.each([
    ["[BF4]-", "BF4-", "B", 4], ["[PF6]-", "F6P-", "P", 6], ["[AlCl4]-", "AlCl4-", "Al", 4], ["[SiF6]2-", "F6Si 2-", "Si", 6],
    ["[MnO4]-", "MnO4-", "Mn", 4], ["[RuO4]-", "O4Ru-", "Ru", 4], ["[Fe(C5H5)2]+", "C10H10Fe+", "Fe", 2], ["trans-[Co(en)2Cl2]+", "C4H16Cl2CoN4+", "Co", 6],
    ["[Cu(MeCN)4(PF6)]", "C8H12CuF6N4P", "Cu", 4], ["[Cu(MeCN)4][PF6]", "C8H12CuF6N4P", "P", 6], ["[NBu4][PF6]", "C16H36F6NP", "N", 4],
    ["K2[PtCl4]", "Cl4K2Pt", "Pt", 4], ["Na2PdCl4", "Cl4Na2Pd", "Pd", 4], ["K4[Fe(CN)6]", "C6FeK4N6", "Fe", 6], ["K3[Fe(CN)6]", "C6FeK3N6", "Fe", 6],
  ] as [string, string, string, number][])("%s, an ion in brackets or a salt of ions, is drawn as all of them, typed as after Clean up", async (text, formula, centre, round) => {
    const m = await typed(text);
    expect(partFormula(labelsDrawnOut(m))).toBe(formula);
    expect(near(m, m.atoms.find((a) => a.el === centre)!.id)).toHaveLength(round);
    expect(apart(await cleaned(m), m, centre)).toBeLessThan(0.02);
  }, 60000);

  it("trans-[Co(en)2Cl2]+ is drawn with its two Cl on one line through the metal, and nothing said of its donors not being given", async () => {
    const m = await typed("trans-[Co(en)2Cl2]+");
    const co = m.atoms.find((a) => a.el === "Co")!;
    const [p, q] = m.atoms.filter((a) => a.el === "Cl").map((a) => ({ x: (a.x - co.x) / L, y: (a.y - co.y) / L }));
    expect(Math.hypot(p.x + q.x, p.y + q.y)).toBeLessThan(0.02);
    expect(co.unsure).toBeUndefined();
  }, 30000);
});
