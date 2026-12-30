import { beforeAll, describe, expect, it } from "vitest";
import { arrangementsMarked } from "../chem/arrangementsMarked";
import { smilesDrawing } from "../chem/fromSmiles";
import { identityOfDrawn } from "../chem/identityOf";
import { watchConfiguration } from "../configuration/watch";
import { appendModel, createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { movedBy } from "../utils/renumbered";
import { placedRecord, setMembers, structureMember, structuresOf } from "./entries";
import { resultOf } from "./flow";
import { addSet, addStep, connect } from "./model";
import { runStep, type RunWith } from "./run";
import "../../../../testing/runsThere";

/** Each with a configuration of another kind, and what it would be with that turned over or not given: SMILES read by the rules anyone reads them by. */
const KNOWN: { name: string; smiles: string; not: string[] }[] = [
  { name: "(S)-alanine", smiles: "C[C@H](N)C(=O)O", not: ["C[C@@H](N)C(=O)O", "CC(N)C(=O)O"] },
  { name: "(R)-alanine", smiles: "C[C@@H](N)C(=O)O", not: ["C[C@H](N)C(=O)O", "CC(N)C(=O)O"] },
  { name: "a sulfoxide", smiles: "C[S@](=O)c1ccccc1", not: ["C[S@@](=O)c1ccccc1", "CS(=O)c1ccccc1"] },
  { name: "a phosphinate", smiles: "C[P@](=O)(OC)c1ccccc1", not: ["C[P@@](=O)(OC)c1ccccc1", "CP(=O)(OC)c1ccccc1"] },
  { name: "an allene, an axis", smiles: "CC=[C@]=CC", not: ["CC=[C@@]=CC", "CC=C=CC"] },
  { name: "(E)-2-butene", smiles: "C/C=C/C", not: ["C/C=C\\C"] },
  { name: "(Z)-2-butene", smiles: "C/C=C\\C", not: ["C/C=C/C"] },
  { name: "threonine, two centres", smiles: "C[C@@H](O)[C@H](N)C(=O)O", not: ["CC(O)[C@H](N)C(=O)O", "C[C@@H](O)C(N)C(=O)O", "CC(O)C(N)C(=O)O"] },
  { name: "cisplatin", smiles: "Cl[Pt@SP1-2](Cl)([NH3+])[NH3+]", not: ["Cl[Pt@SP2-2](Cl)([NH3+])[NH3+]"] },
  { name: "the platinum complex, its arrangement not given", smiles: "Cl[Pt-2](Cl)([NH3+])[NH3+]", not: ["Cl[Pt@SP1-2](Cl)([NH3+])[NH3+]", "Cl[Pt@SP2-2](Cl)([NH3+])[NH3+]"] },
];
const W: RunWith = { extentOf: () => ({ x0: -1, x1: 1, y0: -1, y1: 1 }), byOf: () => "meno", now: 1000 };

const drawnOf = async (smiles: string): Promise<Model> => {
  const { atoms, bonds } = await smilesDrawing(smiles);
  return smiles.includes("[Pt-2]") ? arrangementsMarked({ atoms, bonds }) : { atoms, bonds };
};
const partIn = (m: Model, ids: readonly number[]): Model => {
  const own = new Set(ids);
  return { atoms: m.atoms.filter((a) => own.has(a.id)), bonds: m.bonds.filter((b) => own.has(b.a) && own.has(b.b)) };
};

let drawn: Model[] = [];
let wants: string[] = [];
beforeAll(async () => {
  drawn = await Promise.all(KNOWN.map((k) => drawnOf(k.smiles)));
  wants = drawn.map((d) => identityOfDrawn(d).text);
}, 120_000);

/**
 * Three of each on a page in a chemist's set, each with its value, the first
 * `leave` below what a Filter keeps; and the Filter run, with nothing after
 * it to put right what it set down: what it put on the page, structure by
 * structure, with the place of each in the set it was given.
 */
function filtered(leave: number) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const stop = watchConfiguration(store, doc);
  for (let k = 0; k < 3; k++) drawn.forEach((one, i) => doc.edit("paste", (d) => appendModel(d, movedBy(one, 14 * i, 14 * k))));
  const given = structuresOf(doc.getState().model);
  doc.edit("add set", (d) => {
    const out = addSet(d, { x0: -22, y0: -22, x1: 180, y1: 60 });
    const mw = (i: number) => ({ mw: { value: 100 + i, unit: "g/mol", status: "computed" as const } });
    const members = given.map((ids, i) => structureMember(ids, placedRecord({ properties: mw(i), status: "done" } as Parameters<typeof placedRecord>[0], out.model, ids, () => `s${i}`)));
    return { ...out, sets: [{ ...out.sets![0], members }] };
  });
  doc.edit("add step", (d) => {
    const out = addStep(d, "filter", 300, 0, { conditions: `mw >= ${100 + leave} g/mol`, match: "all" });
    return connect(out, { set: out.sets![0].id }, out.steps![0].id);
  });
  stop();
  const { id } = doc.getState().steps![0];
  doc.edit("run step", (d) => runStep(d, id, W));
  const st = doc.getState();
  const { structures, records } = setMembers(st, resultOf(st, id, "out")!);
  return structures.map((ids, k) => ({ which: (k + leave) % KNOWN.length, model: partIn(st.model, ids), value: records[k]?.properties?.mw?.value, wanted: 100 + k + leave }));
}

describe("what a step sets down on the page is what it was given", () => {
  it("each molecule here is told from the same with its configuration turned over, or not given", async () => {
    for (const [i, k] of KNOWN.entries()) for (const other of k.not) expect(identityOfDrawn(await drawnOf(other)).text, `${k.name} and ${other}`).not.toBe(wants[i]);
  }, 120_000);

  // (one left out, two, five: the numbers of what is kept fall otherwise on those it had)
  it.each([0, 1, 2, 5])("three of each through a Filter that leaves out the first %i: every configuration as it was, turned over by none, stated by none that had none; and every value with its structure", (leave) => {
    const out = filtered(leave);
    expect(out).toHaveLength(3 * KNOWN.length - leave);
    for (const { which, model, value, wanted } of out) {
      expect(identityOfDrawn(model).text, KNOWN[which].name).toBe(wants[which]);
      expect(value, KNOWN[which].name).toBe(wanted);
    }
  }, 120_000);
});
