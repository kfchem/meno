/**
 * Which donors of a metal are across from each other, on every way a complex comes in and goes out: given, it stays the one given; not
 * given, it stays not given and says so - a drawing has to put the donors somewhere, and where it put them is no answer. The table is of
 * square-planar and octahedral complexes, with chelates and with large ligands. The pairs across are worked out by hand from the marks
 * (OpenSMILES, "Square Planar Centers" and "Octahedral Centers"): of the donors as they are written, @SP1 puts the first across from the
 * third, @SP2 from the second, @SP3 from the fourth; @OH1 the first from the sixth, the second from the fourth, the third from the fifth.
 */
import { describe, expect, it, vi } from "vitest";
import { NOT_GIVEN_FIELD } from "../../../../lib/chem/arrangementSgroup";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { styleOf } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { drawnOf } from "../fileActions";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { ARRANGEMENT_SAID } from "../utils/arrangement";
import { partToCopy, readRecord, recordText } from "../utils/copyPaste";
import { editorModelOf, processFileContent } from "../utils/io";
import { readMarks } from "../utils/readMarks";
import { templateDrawing, templateTaken } from "../utils/templates";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { forFlatReaders } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { marksKept, molblockArriving, structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { identityInputOf, labelsDrawnOut } from "./identityOf";

const PPH3 = "c1ccccc1P(c1ccccc1)(c1ccccc1)";
const PPH3_AFTER = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const OTF = "OS(=O)(=O)C(F)(F)F";
/** A cyclopalladated 2-aminobiphenyl's palladium, `lead` its phosphine and `x` its fourth donor: its donors as written P, N, O, C, the C and the N of one chelate. */
const biaryl = (lead: string, x: string) => `${lead}->[Pd%]2(${x})c3ccccc3-c3ccccc3[NH2]->2`;

/** Each complex, `%` where its metal's mark goes; and by mark, which donors are then across from each other. */
const TABLE: [name: string, smiles: string, given: Record<string, string>][] = [
  ["cisplatin and transplatin", "[NH3]->[Pt%](Cl)(Cl)<-[NH3]", { "@SP1": "Cl-N Cl-N", "@SP2": "Cl-N Cl-N", "@SP3": "Cl-Cl N-N" }],
  ["PdCl2(PPh3)2", `${PPH3}->[Pd%](Cl)(Cl)<-${PPH3_AFTER}`, { "@SP1": "Cl-P Cl-P", "@SP3": "Cl-Cl P-P" }],
  ["Pd(OAc)2(PPh3)2", `${PPH3}->[Pd%](OC(C)=O)(OC(C)=O)<-${PPH3_AFTER}`, { "@SP1": "O-P O-P", "@SP3": "O-O P-P" }],
  ["PtMe(OTf)(PMe3)2", `CP(C)(C)->[Pt%](C)(${OTF})<-P(C)(C)C`, { "@SP1": "C-P O-P", "@SP3": "C-O P-P" }],
  ["IrCl(CO)(PPh3)2", `${PPH3}->[Ir%](Cl)(<-[C-]#[O+])<-${PPH3_AFTER}`, { "@SP1": "C-P Cl-P", "@SP3": "C-Cl P-P" }],
  ["AuMe2Cl(PPh3)", `${PPH3}->[Au%](C)(C)Cl`, { "@SP1": "C-Cl C-P", "@SP3": "C-C Cl-P" }],
  ["Pt(gly)2", "O=C1C[NH2]->[Pt%]2(O1)OC(=O)C[NH2]->2", { "@SP2": "N-N O-O", "@SP3": "N-O N-O" }],
  ["PtCl(gly)(NH3)", "O=C1C[NH2]->[Pt%](O1)(Cl)<-[NH3]", { "@SP1": "Cl-N N-O", "@SP3": "Cl-O N-N" }],
  ["PdCl(gly)(PPh3)", `O=C1C[NH2]->[Pd%](O1)(Cl)<-${PPH3_AFTER}`, { "@SP1": "Cl-N O-P", "@SP3": "Cl-O N-P" }],
  ["PdClMe of a P,N chelate", "CN1(C)CCP(c2ccccc2)(c2ccccc2)->[Pd%]<-1(C)Cl", { "@SP1": "C-P Cl-N", "@SP3": "C-N Cl-P" }],
  ["a mesylate with PPh3", biaryl(PPH3, "OS(C)(=O)=O"), { "@SP2": "C-O N-P", "@SP3": "C-P N-O" }],
  ["a mesylate with PMe3", biaryl("CP(C)(C)", "OS(C)(=O)=O"), { "@SP2": "C-O N-P", "@SP3": "C-P N-O" }],
  ["an acetate with PMe3", biaryl("CP(C)(C)", "OC(C)=O"), { "@SP2": "C-O N-P", "@SP3": "C-P N-O" }],
  ["a triflate with PMe3", biaryl("CP(C)(C)", OTF), { "@SP2": "C-O N-P", "@SP3": "C-P N-O" }],
  ["cis-[CoCl2(NH3)4]+", "[NH3]->[Co%+](Cl)(Cl)(<-[NH3])(<-[NH3])<-[NH3]", { "@OH1": "Cl-N Cl-N N-N" }],
  ["trans-[CoCl2(NH3)4]+", "[NH3]->[Co%+](Cl)(<-[NH3])(Cl)(<-[NH3])<-[NH3]", { "@OH1": "Cl-Cl N-N N-N" }],
  ["cis-[CoCl2(en)2]+", "C1C[NH2]->[Co%+]2(Cl)(Cl)(<-[NH2]1)<-[NH2]CC[NH2]->2", { "@OH1": "Cl-N Cl-N N-N" }],
  ["trans-[CoCl2(en)2]+", "C1C[NH2]->[Co%+]2(Cl)(<-[NH2]1)(Cl)<-[NH2]CC[NH2]->2", { "@OH1": "Cl-Cl N-N N-N" }],
  ["RuCl2(en)(PPh3)2", `${PPH3}->[Ru%]2(Cl)(Cl)(<-[NH2]CC[NH2]->2)<-${PPH3_AFTER}`, { "@OH1": "Cl-N Cl-N P-P" }],
  ["Pt(OAc)2Cl2(NH3)2", "[NH3]->[Pt%](Cl)(Cl)(OC(C)=O)(OC(C)=O)<-[NH3]", { "@OH1": "Cl-O Cl-O N-N" }],
];

const style = styleOf(createWorkspaceDocument().getState().style);
/** A page with `m` on it, and its state. */
function page(m?: Model) {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  if (m) doc.edit("draw", (d) => ({ ...d, model: { atoms: m.atoms, bonds: m.bonds }, nextId: 5000 }));
  return store;
}
const all = (m: Model) => new Set(m.atoms.map((a) => a.id));
async function cleaned(m: Model): Promise<Model> {
  const store = page(m);
  const sel = { atoms: all(m), bonds: new Set<number>() };
  store.getState().setSel(sel);
  await cleanUp(store, [...all(m)], CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
}
function turnedOver(m: Model, axis: "vertical" | "horizontal"): Model {
  const store = page(m);
  store.getState().turnOver(all(m), axis);
  return store.getState().model;
}
/** What is on a page after `put` is pasted onto it: that alone. */
function pasted(put: Model): Model {
  const store = page();
  store.getState().pasteModel(put);
  return store.getState().model;
}
const molfile = (m: Model, version: "V2000" | "V3000") => writeMolfile(forFlatReaders(m), { title: "", version });
const opened = async (text: string) => editorModelOf((await processFileContent("a.mol", text)).model) as Model;

/** Every way a drawing goes out of the page and comes back, or is changed as a whole. */
const WAYS: Record<string, (m: Model) => Model | Promise<Model>> = {
  "put down": (m) => m,
  "Clean up": cleaned,
  "Turn over, left to right": (m) => turnedOver(m, "vertical"),
  "Turn over, top to bottom, then Clean up": (m) => cleaned(turnedOver(m, "horizontal")),
  "Clean up, saved and opened": async (m) => {
    const store = page();
    store.getState().openWorkspace(readWorkspace(workspaceText(page(await cleaned(m)).getState()))!, true);
    return store.getState().model;
  },
  "copied and pasted": (m) => pasted(readRecord(recordText(partToCopy(drawnOf(page(m).getState()), { atoms: all(m), bonds: new Set() }, null)!))!),
  "kept as a template": (m) => pasted(templateDrawing({ id: "a", name: "a", saved: 0, drawing: JSON.parse(recordText(templateTaken(page(m).getState(), { atoms: [...all(m)], arrows: [], pluses: [], captions: [] })!)) })!),
  "a V2000 file": async (m) => opened(molfile(m, "V2000")),
  "Clean up, a V3000 file": async (m) => opened(molfile(await cleaned(m), "V3000")),
};

/** Whether a metal of `m` is said to have an arrangement not given. */
const saidOpen = (m: Model) => [...readMarks(m).atoms.values()].some((said) => said.includes(ARRANGEMENT_SAID));
/** Which donors are across from each other as `m` is read, by element; none where it states none. */
function across(m: Model): string {
  const { input } = identityInputOf(labelsDrawnOut(m));
  return (input.arrangements ?? [])
    .flatMap((x) => x.pairs.map((p) => p.map((i) => input.atoms[i].el).sort().join("-")))
    .sort()
    .join(" ");
}
/** Whether *Copy as SMILES* of `m` marks its metal. */
const marksMetal = (m: Model) => /@(SP|OH)\d/.test(smilesToCopy(m).smiles);

describe("which donors of a metal are across from each other, on every way", () => {
  for (const [name, smiles, given] of TABLE) {
    it(`${name}: not given, it is never stated, and said so`, async () => {
      const m = withoutStereoOpen(await structureFromSmiles(smiles.replace("%", ""), style)) as Model;
      const got: Record<string, unknown> = {};
      for (const [way, go] of Object.entries(WAYS)) {
        const after = await go(m);
        got[way] = [saidOpen(after), across(after), marksMetal(after)];
      }
      expect(got).toEqual(Object.fromEntries(Object.keys(WAYS).map((way) => [way, [true, "", false]])));
    }, 60_000);

    for (const [mark, pairs] of Object.entries(given)) {
      it(`${name}, ${mark}: given, it stays the one given`, async () => {
        const m = withoutStereoOpen(await structureFromSmiles(smiles.replace("%", mark), style)) as Model;
        const got: Record<string, unknown> = {};
        for (const [way, go] of Object.entries(WAYS)) {
          const after = await go(m);
          got[way] = [saidOpen(after), across(after), marksMetal(after)];
        }
        expect(got).toEqual(Object.fromEntries(Object.keys(WAYS).map((way) => [way, [false, pairs, true]])));
      }, 60_000);
    }
  }

  it("a given arrangement drawn as an upright cross, its donors written by name, is read as the one given", () => {
    // (trans-Pd(OAc)2(PPh3)2: P to the left and the right, O above and below)
    const donors = [["PPh3", -50, 0], ["PPh3", 50, 0], ["OAc", 0, 50], ["OAc", 0, -50]] as const;
    const m: Model = {
      atoms: [{ id: 1, x: 0, y: 0, r: 5, el: "Pd" }, ...donors.map(([el, x, y], i) => ({ id: i + 2, x, y, r: 5, el }))],
      bonds: donors.map(([el], i) => ({ id: i + 10, a: el === "PPh3" ? i + 2 : 1, b: el === "PPh3" ? 1 : i + 2, order: 1, ...(el === "PPh3" ? { coordination: true as const } : {}) })),
    };
    expect(marksKept(m, [{ metal: 1, pairs: [[2, 3], [4, 5]] }])).toBe(m);
    expect(saidOpen(marksKept(m, [{ metal: 1, pairs: [[2, 4], [3, 5]] }]))).toBe(true);
  });

  it("a file a name gave is nobody's drawing: said not given, whatever its lines show", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
    const [name, smiles] = TABLE[0];
    for (const mark of ["", "@SP1", "@SP3"]) {
      const m = withoutStereoOpen(await structureFromSmiles(smiles.replace("%", mark), style)) as Model;
      const after = withoutStereoOpen(await molblockArriving(molfile(m, "V2000"), style)) as Model;
      expect([name, mark, saidOpen(after), across(after)]).toEqual([name, mark, true, ""]);
    }
    warned.mockRestore();
  });

  it("the words in a file are on the metal alone, and a drawing whose donors were moved round writes none", async () => {
    const m = withoutStereoOpen(await structureFromSmiles("[NH3]->[Pt](Cl)(Cl)<-[NH3]", style)) as Model;
    const written = (x: Model) => forFlatReaders(x).atoms.flatMap((a) => (a.sgroups ?? []).map((g) => [a.el, g.type, g.field]));
    expect(written(m)).toEqual([["Pt", "DAT", NOT_GIVEN_FIELD]]);
    // (two donors next to each other in each other's places: what lies next to what is the chemist's now)
    const n = 0;
    const far = (i: number) => Math.hypot(m.atoms[i].x - m.atoms[n].x, m.atoms[i].y - m.atoms[n].y);
    const cl = m.atoms.flatMap((a, i) => (a.el === "Cl" ? [i] : [])).sort((p, q) => far(p) - far(q))[0];
    const moved: Model = { ...m, atoms: m.atoms.map((a, i) => (i === n ? { ...a, x: m.atoms[cl].x, y: m.atoms[cl].y } : i === cl ? { ...a, x: m.atoms[n].x, y: m.atoms[n].y } : a)) };
    expect(written(moved)).toEqual([]);
    // (on an atom no arrangement is asked of, another program's change, the words stay data)
    const text = molfile(m, "V2000").replace(" Pt ", " C  ");
    const read = await opened(text);
    expect([saidOpen(read), read.atoms.flatMap((a) => (a.sgroups ?? []).map((g) => [a.el, g.field?.name, g.field?.data]))]).toEqual([false, [["C", NOT_GIVEN_FIELD.name, NOT_GIVEN_FIELD.data]]]);
  });
});
