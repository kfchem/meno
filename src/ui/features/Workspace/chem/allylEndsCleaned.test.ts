/** *Clean up* keeps each group on an allyl's end on the side it was drawn on: the cases worked out by hand. */
import { describe, expect, it } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { styleOf } from "../../../../lib/chem/style";
import { connectStoreToDocument, createEditorStore } from "../store";
import { createWorkspaceDocument } from "../document";
import type { Model } from "../store/types";
import { allyl, type Drawn, mirrored, turned } from "./allylEnds.fixture";
import { structureFromSmiles } from "./fromSmiles";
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
