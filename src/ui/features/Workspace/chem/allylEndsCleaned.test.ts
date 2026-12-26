/** *Clean up* keeps each group on an allyl's end on the side it was drawn on: the cases worked out by hand. */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { allyl, type Drawn, mirrored, turned } from "./allylEnds.fixture";
import { structureFromSmiles } from "./fromSmiles";
import { allylChain } from "./eta";
import { cleanUp } from "./cleanUp";
import { identityInputOf, identityOfDrawn } from "./identityOf";

async function cleaned(m: Model): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: m, nextId: 5000 }));
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel } as never);
  return store.getState().model;
}
const text = (m: Model) => identityOfDrawn(m).text;
/** The sides read, by the group's atom. */
const sides = (m: Model) => identityInputOf(m).input.bonds.flatMap((b) => (b.allyl ? [b.allyl] : [])).sort();
const cases: [string, Drawn, string[]][] = [
  ["syn-crotyl", { groups: [[0, "syn", "C"]] }, ["syn"]],
  ["anti-crotyl", { groups: [[0, "anti", "C"]] }, ["anti"]],
  ["anti-crotyl by three lines", { groups: [[0, "anti", "C"]], form: "lines" }, ["anti"]],
  ["syn-cinnamyl", { groups: [[2, "syn", "Ph"]] }, ["syn"]],
  ["anti-cinnamyl", { groups: [[2, "anti", "Ph"]], orders: [1, 1] }, ["anti"]],
  ["syn,syn-1,3-diphenylallyl", { groups: [[0, "syn", "Ph"], [2, "syn", "Ph"]] }, ["syn", "syn"]],
  ["syn,anti-1,3-diphenylallyl", { groups: [[0, "syn", "Ph"], [2, "anti", "Ph"]] }, ["anti", "syn"]],
  ["crotyl, its side not given", { groups: [[0, "line", "C"]] }, []],
  ["an ethyl syn, a methyl anti", { groups: [[0, "syn", "Et"], [0, "anti", "C"]] }, ["anti", "syn"]],
  ["the dimer, one of each", { groups: [[0, "syn", "C"]], dimer: [[0, "anti", "C"]] }, ["anti", "syn"]],
  ["2-methylallyl", { groups: [[1, "syn", "C"]] }, []],
  ["cyclohexenyl", { ring: 6 }, ["anti", "anti"]],
];

describe("an allyl typed as a SMILES", () => {
  const typed = async (smiles: string) => (await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as unknown as Model;
  it.each([
    ["C[CH]1[CH]2[CH2][Pd]12Cl", []],
    ["C[CH]1[CH]2[CH2][Pd]123Cl[Pd]45(Cl3)[CH2][CH]4[CH]5C", []],
    ["[CH]1(c3ccccc3)[CH]2[CH](c3ccccc3)[Pd]12Cl", []],
    ["C/[CH]1=[CH]2/[CH2][Pd]12Cl", ["syn"]],
    ["C/[CH]1=[CH]2\\[CH2][Pd]12Cl", ["anti"]],
    ["C[C]1(C)[CH]2[CH2][Pd]12Cl", ["anti", "syn"]],
  ])("%s is drawn with the sides it states, and none it does not", async (smiles, want) => {
    const m = await typed(smiles);
    expect(sides(m)).toEqual(want);
    expect(text(await cleaned(m))).toBe(text(m));
  });
});

describe("Clean up keeps the side of a group on an allyl's end", () => {
  it.each(cases)("%s", async (_name, o, want) => {
    const m = allyl(o);
    expect(sides(m)).toEqual(want);
    const once = await cleaned(m);
    expect(sides(once)).toEqual(want);
    expect(text(once)).toBe(text(m));
    // (turned and mirrored, the same; and again, nothing moves)
    for (const other of [turned(m, 90), mirrored(m)]) expect(text(await cleaned(other))).toBe(text(m));
    const again = await cleaned(once);
    again.atoms.forEach((a, i) => expect(Math.hypot(a.x - once.atoms[i].x, a.y - once.atoms[i].y)).toBeLessThan(0.01));
  });
});

/** `m`'s palladium with a trimethylphosphine beside its chloride. */
function withPhosphine(m: Model): Model {
  const pd = m.atoms.find((a) => a.el === "Pd")!;
  const at = (x: number, y: number) => ({ x: pd.x + x * L, y: pd.y + y * L });
  const methyls = [[1.8, 0.8], [1.5, 1.6], [0.8, 1.8]].map(([x, y], i) => ({ id: 302 + i, el: "C", ...at(x, y) }));
  return {
    atoms: [...m.atoms.map((a) => (a.el === "Cl" ? { ...a, ...at(-0.7, 0.7) } : a)), { id: 301, el: "P", ...at(0.8, 0.8) }, ...methyls] as Model["atoms"],
    bonds: [...m.bonds, { id: 701, a: pd.id, b: 301, order: 1, stereo: "none" }, ...methyls.map((c, i) => ({ id: 702 + i, a: 301, b: c.id, order: 1, stereo: "none" }))] as Model["bonds"],
  };
}
/** The angle at the middle of `m`'s allyl, in degrees; and the least there is between two of its atoms, in bond lengths. */
const measured = (m: Model) => {
  const [p, q, r] = (allylChain(m.bonds.find((b) => b.endpoints?.length === 3)!, m.bonds) ?? []).map((id) => m.atoms.find((a) => a.id === id)!);
  const way = (a: { x: number; y: number }) => Math.atan2(a.y - q.y, a.x - q.x);
  const between = Math.abs(way(p) - way(r)) * (180 / Math.PI);
  const drawn = m.atoms.filter((a) => a.el !== "*");
  return { bend: Math.min(between, 360 - between), apart: Math.min(...drawn.flatMap((a, i) => drawn.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y) / L))) };
};

describe("a phenyl on an allyl's end beside a phosphine has room", () => {
  const beside: [string, Drawn, string[]][] = (["star", "lines"] as const).flatMap((form) =>
    ([0, 2] as const).flatMap((end) => (["syn", "anti", "line"] as const).map((side): [string, Drawn, string[]] => [`${side} on carbon ${end + 1}, bound by ${form === "star" ? "one line" : "three lines"}`, { groups: [[end, side, "Ph"]], form }, side === "line" ? [] : [side]])),
  );
  it.each(beside)("%s", async (_name, o, want) => {
    const m = withPhosphine(allyl(o));
    const once = await cleaned(m);
    expect(once).not.toBe(m);
    expect(sides(once)).toEqual(want);
    expect(text(once)).toBe(text(m));
    const { bend, apart } = measured(once);
    expect(bend).toBeCloseTo(120, 0);
    expect(apart).toBeGreaterThan(want[0] === "anti" ? 0.55 : 0.8);
    // (the chloride and the phosphorus as far round from the allyl as each other)
    const [pd, star, cl, ph] = ["Pd", "*", "Cl", "P"].map((el) => once.atoms.find((a) => a.el === el)!);
    const round = (a: { x: number; y: number }) => Math.acos(((a.x - pd.x) * (star.x - pd.x) + (a.y - pd.y) * (star.y - pd.y)) / (Math.hypot(a.x - pd.x, a.y - pd.y) * Math.hypot(star.x - pd.x, star.y - pd.y)));
    expect(round(cl)).toBeCloseTo(round(ph), 2);
    // (and again, the same drawing: each atom where one of its element was, two methyls alike in either's place)
    for (const a of (await cleaned(once)).atoms) expect(Math.min(...once.atoms.map((b) => (b.el === a.el ? Math.hypot(a.x - b.x, a.y - b.y) : 9)))).toBeLessThan(0.01);
  });

  it.each(["Pd", "Ni"])("typed as a SMILES on %s: its allyl bent, the metal's line ending on the metal's side of it", async (metal) => {
    const m = (await structureFromSmiles(`c1ccccc1[CH]2[CH]3[CH2][${metal}]23(Cl)P(C)(C)C`, styleOf(createWorkspaceDocument().getState().style))) as unknown as Model;
    const { bend, apart } = measured(m);
    expect(bend).toBeCloseTo(120, 0);
    expect(apart).toBeGreaterThan(0.8);
    const one = (f: (a: Model["atoms"][number]) => boolean) => m.atoms.find(f)!;
    const [at, star, middle] = [one((a) => a.el === metal), one((a) => a.el === "*"), one((a) => a.id === allylChain(m.bonds.find((b) => b.endpoints?.length === 3)!, m.bonds)![1])];
    expect(Math.hypot(star.x - at.x, star.y - at.y)).toBeLessThan(Math.hypot(middle.x - at.x, middle.y - at.y));
  });

  it.each(["C[C@H](O)c1ccc(cc1)[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", "C[C@@H](O)c1ccc(cc1)[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", "C[CH]2[CH]3[CH](c1ccc(cc1)[C@H](O)C)[Pd]23(P(C)(C)C)Cl", "C[C@H](O)c1ccc(cc1)[CH]2[CH]3[CH2][Pd]23(P(C)(C)C)Cl", "O[C@H](C)c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", "O[C@H](C)c1ccccc1[CH]2[CH]3[CH2][Pd]23(P(C)(C)C)Cl"])("and a hand on it is kept: %s", async (smiles) => {
    const m = (await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as unknown as Model;
    const once = await cleaned(m);
    expect(once.bonds.filter((b) => b.stereo === "up" || b.stereo === "down")).toHaveLength(1);
    expect(text(once)).toBe(text(m));
    expect(identityInputOf(m).input.atoms.filter((a) => a.tetra)).toHaveLength(1);
    // (a group beside the phenyl's bond, ortho, has less room)
    expect(measured(once).apart).toBeGreaterThan(smiles.startsWith("O") ? 0.35 : 0.55);
  });

  it("and beside a chelate, which is not set back, the phenyl goes to its roomier end, whichever is written first", async () => {
    const read = async (smiles: string) => measured((await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as unknown as Model);
    const [one, other] = [await read("c1ccccc1[CH]2[CH]3[CH2][Pd]234P(C)(C)CC[NH2]4"), await read("c1ccccc1[CH]2[CH]3[CH2][Pd]234[NH2]CCP4(C)C")];
    for (const m of [one, other]) expect(m.bend).toBeCloseTo(120, 0);
    expect(one.apart).toBeCloseTo(other.apart, 2);
    expect(one.apart).toBeGreaterThan(0.3);
  });
});
