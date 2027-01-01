/** *Clean up* keeps each group on an allyl's end on the side it was drawn on: the cases worked out by hand. */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { NOMINAL_BOND_LENGTH as L } from "../../../../lib/chem/acs";
import { styleOf } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { allyl, type Drawn, mirrored, turned, waved } from "./allylEnds.fixture";
import { structureFromSmiles } from "./fromSmiles";
import { inputLaid, layoutJob } from "./engineLayout";
import { allylChain } from "./eta";
import { cleanUp } from "./cleanUp";
import { allylEndsNotGiven, identityInputOf, identityOfDrawn, labelsDrawnOut } from "./identityOf";
import { liesOnItself } from "./namedWhereCrossed";

async function cleaned(m: Model, options = CLEAN_UP_DEFAULTS): Promise<Model> {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  doc.edit("draw", (d) => ({ ...d, model: m, nextId: 5000 }));
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, options, { part: store.getState().sel } as never);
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

/** Each wavy bond of `m`: whether it starts at an allyl's end; its angle there to the middle carbon, in degrees; and whether its group is further from the metal than that end. */
const waves = (m: Model) =>
  m.bonds.flatMap((b) => {
    if (b.stereo !== "wavy") return [];
    const at = (id: number) => m.atoms.find((a) => a.id === id)!;
    const chains = m.bonds.flatMap((x) => (x.endpoints?.length === 3 ? [allylChain(x, m.bonds)!] : []));
    const [end, group] = [at(b.narrow!), at(b.narrow === b.a ? b.b : b.a)];
    const chain = chains.find((c) => c[0] === end.id || c[2] === end.id);
    if (!chain) return ["not at an end"];
    const middle = at(chain[1]);
    const d = Math.abs(Math.atan2(group.y - end.y, group.x - end.x) - Math.atan2(middle.y - end.y, middle.x - end.x)) * (180 / Math.PI);
    const metal = m.atoms.filter((a) => a.el === "Pd").sort((p, q) => Math.hypot(p.x - end.x, p.y - end.y) - Math.hypot(q.x - end.x, q.y - end.y))[0];
    const far = (a: { x: number; y: number }) => Math.hypot(a.x - metal.x, a.y - metal.y);
    return [`${Math.round(Math.min(d, 360 - d))} ${far(group) > far(end) ? "clear" : "beside"}`];
  });
const typedAs = async (smiles: string) => (await structureFromSmiles(smiles, styleOf(createWorkspaceDocument().getState().style))) as unknown as Model;

describe("an allyl's end no side is given of is drawn with its group at 120 degrees on a wavy bond", () => {
  const ONE = ["120 clear"];
  it.each([
    ["crotyl", "C[CH]1[CH]2[CH2][Pd]12Cl", ONE, "", 1],
    ["crotyl, its bond to the middle double", "C[CH]1=[CH]2[CH2][Pd]12Cl", ONE, "", 1],
    ["crotyl beside a phosphine", "C[CH]1[CH]2[CH2][Pd]12(Cl)P(C)(C)C", ONE, "", 1],
    ["1-ethylallyl", "CC[CH]1[CH]2[CH2][Pd]12Cl", ONE, "", 1],
    ["cinnamyl", "c1ccccc1[CH]2[CH]3[CH2][Pd]23Cl", ONE, "", 1],
    ["cinnamyl beside a phosphine", "c1ccccc1[CH]2[CH]3[CH2][Pd]23(Cl)P(C)(C)C", ONE, "", 1],
    ["1,3-diphenylallyl, neither", "[CH]1(c3ccccc3)[CH]2[CH](c3ccccc3)[Pd]12Cl", ["120 clear", "120 clear"], "", 2],
    ["1,3-diphenylallyl, one given anti", "[CH]1(/c3ccccc3)=[CH]2/[CH](c3ccccc3)[Pd]12Cl", ONE, "anti", 1],
    ["1,3-diphenylallyl, one given syn", "[CH]1(/c3ccccc3)=[CH]2\\[CH](c3ccccc3)[Pd]12Cl", ONE, "syn", 1],
    ["crotyl dimer", "C[CH]1[CH]2[CH2][Pd]123Cl[Pd]45(Cl3)[CH2][CH]4[CH]5C", ["120 clear", "120 clear"], "", 2],
    ["two unlike groups on one end", "C[C]1(CC)[CH]2[CH2][Pd]12Cl", ["120 beside", "120 clear"], "", 1],
    ["two unlike groups, their double bond drawn", "C[C]1(CC)=[CH]2[CH2][Pd]12Cl", ["120 beside", "120 clear"], "", 1],
    ["syn-crotyl", "C/[CH]1=[CH]2/[CH2][Pd]12Cl", [], "syn", 0],
    ["anti-crotyl", "C/[CH]1=[CH]2\\[CH2][Pd]12Cl", [], "anti", 0],
    ["3-methylbut-2-enyl", "C[C]1(C)[CH]2[CH2][Pd]12Cl", [], "anti,syn", 0],
    ["cyclohexenyl", "[CH]12[CH]3[CH](CCC1)[Pd]23Cl", [], "anti,anti", 0],
    ["allyl", "[CH2]1[CH]2[CH2][Pd]12Cl", [], "", 0],
  ])("%s typed: %s", async (_name, smiles, wavy, told, open) => {
    const m = await typedAs(smiles);
    for (const drawn of [m, await cleaned(m)]) {
      expect(waves(drawn).sort()).toEqual(wavy);
      expect(sides(drawn).join()).toBe(told);
      expect(allylEndsNotGiven(drawn)).toHaveLength(open);
      expect(drawn.bonds.some((b) => b.stereo === "either")).toBe(false);
    }
  });

  const drawn: [string, Drawn, string[]][] = [
    ["crotyl", { groups: [[0, "line", "C"]] }, ONE],
    ["crotyl by three lines", { groups: [[0, "line", "C"]], form: "lines" }, ONE],
    ["cinnamyl", { groups: [[2, "line", "Ph"]] }, ONE],
    ["with its hydrogen drawn", { groups: [[0, "syn", "C"], [0, "syn", "H"]] }, ONE],
    ["1,3-diphenylallyl, neither", { groups: [[0, "line", "Ph"], [2, "line", "Ph"]] }, ["120 clear", "120 clear"]],
    ["1,3-diphenylallyl, one given", { groups: [[0, "syn", "Ph"], [2, "line", "Ph"]] }, ONE],
  ];
  it.each(drawn)("%s drawn straight on, cleaned up: again, nothing moves", async (_name, o, wavy) => {
    const m = allyl(o);
    const once = await cleaned(m);
    expect(waves(once)).toEqual(wavy);
    expect(text(once)).toBe(text(m));
    const again = await cleaned(once);
    expect(again.bonds.map((b) => [b.id, b.stereo, b.narrow])).toEqual(once.bonds.map((b) => [b.id, b.stereo, b.narrow]));
    again.atoms.forEach((a, i) => expect(Math.hypot(a.x - once.atoms[i].x, a.y - once.atoms[i].y)).toBeLessThan(0.01));
  });

  it("one the chemist drew wavy stays so, wherever its group was and whichever end the wavy line starts at", async () => {
    const line = text(allyl({ groups: [[0, "line", "C"]] }));
    for (const side of ["syn", "anti"] as const)
      for (const from of ["end", "group"] as const) {
        const m = waved(allyl({ groups: [[0, side, "C"]] }), [500], from);
        const once = await cleaned(m);
        expect(once.bonds.filter((b) => b.stereo === "wavy").map((b) => [b.id, b.narrow])).toEqual([[500, m.bonds.find((b) => b.id === 500)!.narrow]]);
        expect(text(once)).toBe(line);
      }
  });

  it("beside a triphenylphosphine written by its name, and drawn out", async () => {
    const m = withPhosphine(allyl({ groups: [[2, "line", "Ph"]] }));
    const named: Model = { atoms: m.atoms.flatMap((a) => (a.id > 301 ? [] : [a.id === 301 ? { ...a, el: "PPh3" } : a])), bonds: m.bonds.filter((b) => b.a !== 301) };
    for (const labels of ["kept", "drawnOut"] as const) {
      const once = await cleaned(named, { ...CLEAN_UP_DEFAULTS, labels });
      expect(once.atoms.some((a) => a.el === "PPh3")).toBe(labels === "kept");
      expect(waves(once)).toEqual(ONE);
      expect(text(labelsDrawnOut(once))).toBe(text(labelsDrawnOut(named)));
    }
  });

  it.each([
    ["a stereocentre given", "C[C@H](O)[CH]1[CH]2[CH2][Pd]12Cl"],
    ["the other hand of it", "C[C@@H](O)[CH]1[CH]2[CH2][Pd]12Cl"],
    ["a double bond given", "C/C=C/[CH]1[CH]2[CH2][Pd]12Cl"],
    ["the double bond's other form", "C/C=C\\[CH]1[CH]2[CH2][Pd]12Cl"],
  ])("but straight on beside %s, which a wavy bond would unsay", async (_name, smiles) => {
    const m = await typedAs(smiles);
    const { input } = identityInputOf(m);
    expect([waves(m), allylEndsNotGiven(m).length, input.atoms.filter((a) => a.tetra).length + input.bonds.filter((b) => b.stereo).length]).toEqual([[], 1, 1]);
    const once = await cleaned(m);
    expect(waves(once)).toEqual([]);
    expect(text(once)).toBe(text(m));
  });
});

it("the layout is given an open end's double bond as trans, and an end with a side as it is drawn", () => {
  const given = (o: Drawn) => {
    const m = allyl(o);
    const job = layoutJob(m);
    return [job.input, inputLaid(job, m)].map(({ bonds }) => bonds.flatMap((b) => (b.stereo ? [b.stereo.cis ? "cis" : "trans"] : [])).join());
  };
  for (const form of ["star", "lines"] as const) {
    expect(given({ groups: [[0, "line", "C"]], form })).toEqual(["", "trans"]);
    const [drawn, laid] = given({ groups: [[0, "anti", "C"]], form });
    expect(laid).toBe(drawn);
  }
  expect(given({ groups: [[0, "anti", "C"], [2, "line", "C"]] })).toEqual(["cis", "cis"]);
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
    // (the chloride and the phosphorus as far round from the allyl as each other - but for the two whose Cl would touch a methyl's line on the P
    //  in the heavy lines and letters of Slides: a label at a metal is clear in every built-in style, whichever the page is in, so one of them is turned a step, 5 degrees)
    const [pd, star, cl, ph] = ["Pd", "*", "Cl", "P"].map((el) => once.atoms.find((a) => a.el === el)!);
    const round = (a: { x: number; y: number }) => Math.acos(((a.x - pd.x) * (star.x - pd.x) + (a.y - pd.y) * (star.y - pd.y)) / (Math.hypot(a.x - pd.x, a.y - pd.y) * Math.hypot(star.x - pd.x, star.y - pd.y)));
    const turned = _name.startsWith("anti on carbon 3") ? (5 * Math.PI) / 180 : 0;
    expect(Math.abs(round(cl) - round(ph))).toBeCloseTo(turned, 2);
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
    // (the compound, each name drawn out; and one drawing: the same names, and lying on itself nowhere)
    expect(text(labelsDrawnOut(once))).toBe(text(labelsDrawnOut(m)));
    expect(once.atoms.map((a) => a.el).sort()).toEqual(m.atoms.map((a) => a.el).sort());
    expect([liesOnItself(m), liesOnItself(once)]).toEqual([[], []]);
    expect(identityInputOf(labelsDrawnOut(m)).input.atoms.filter((a) => a.tetra)).toHaveLength(1);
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
