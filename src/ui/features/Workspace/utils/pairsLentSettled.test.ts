// A page version 0.1.37 wrote (lib/fileForms/testdata/pairsLentOfForm5.json, by its own code): twenty-two complexes put down from a SMILES
// with its arrows, each in a set with a value, and a Remove duplicates run on them. That Meno kept each lent pair as a plain bond, and
// copied a phosphorus of four of them. Opened here, a pair is lent again where nothing else can be meant, and nowhere else: each compound by
// hand - its formula with every hydrogen, and the donors that lend its metal a pair, by element. The drawing is as it was saved.
import { describe, expect, it } from "vitest";
import saved from "../../../../lib/fileForms/testdata/pairsLentOfForm5.json?raw";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { readSmiles } from "../../../../lib/chem/smiles";
import { partOf } from "../chem/structuresIn";
import { smilesToCopy } from "../chem/drawnSmiles";
import { drawingOf } from "../chem/fromSmiles";
import { identityOfStructure } from "../chem/identityOf";
import { blocksOf } from "../chem/blocks3d";
import { formulaOfDrawn } from "../chem/nameLookup";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, DrawnRecord, Model, WorkflowStep } from "../store/types";
import { byOf } from "../workflow/doers";
import { setMembers } from "../workflow/entries";
import { stateOf } from "../workflow/flow";
import { readRecord } from "./copyPaste";
import { linkOf } from "./drawnLink";
import { drawnFromSmiles } from "./smilesDrawn";
import { readWorkspace, workspaceText } from "./workspace";

/** Each as it was typed, its formula, and what lends its metal a pair. */
const TABLE: [string, string, string, string][] = [
  ["cis-PdCl2(PMe3)2", "CP(C)(C)->[Pd](Cl)(Cl)<-P(C)(C)C", "C6H18Cl2P2Pd", "P P"],
  ["cis-PtCl2(NH3)2", "[NH3]->[Pt](Cl)(Cl)<-[NH3]", "Cl2H6N2Pt", "N N"],
  ["ZnCl2(py)2", "Cl[Zn](Cl)(<-n1ccccc1)<-n1ccccc1", "C10H10Cl2N2Zn", "N N"],
  ["PdCl2(MeCN)2", "CC#N->[Pd](Cl)(Cl)<-N#CC", "C4H6Cl2N2Pd", "N N"],
  ["Me3As on AuCl", "C[As](C)(C)->[Au]Cl", "C3H9AsAuCl", "As"],
  ["MeMgBr(thf)", "C[Mg](Br)<-O1CCCC1", "C5H11BrMgO", "O"],
  ["[Cu(H2O)4]2+", "[OH2]->[Cu+2](<-[OH2])(<-[OH2])<-[OH2]", "CuH8O4 2+", "O O O O"],
  ["Pd(acac)2", "CC1=CC(C)=O->[Pd]2(O1)OC(C)=CC(C)=O->2", "C10H14O4Pd", "O O"],
  ["PtCl2(SMe2)2", "CS(C)->[Pt](Cl)(Cl)<-S(C)C", "C4H12Cl2PtS2", "S S"],
  ["RuCl2 with a DMSO by its S", "CS(C)(=O)->[Ru](Cl)Cl", "C2H6Cl2ORuS", "S"],
  ["PdCl2 with a DMSO by its O", "CS(C)=O->[Pd](Cl)Cl", "C2H6Cl2OPdS", "O"],
  ["Ni(CO)4", "[Ni](<-[C-]#[O+])(<-[C-]#[O+])(<-[C-]#[O+])<-[C-]#[O+]", "C4NiO4", "C C C C"],
  ["tBuNC on AuCl", "CC(C)(C)[N+]#[C-]->[Au]Cl", "C5H9AuClN", "C"],
  ["(IMe)AgCl", "Cl[Ag]<-[C]1N(C)C=CN1C", "C5H8AgClN2", "C"],
  ["a methoxycarbene on chromium", "CO[C](C)->[Cr]", "C3H6CrO", "C"],
  ["an amine and an aryl of one chelate, a mesylate", "[Pd]1(OS(C)(=O)=O)c2ccccc2CC[NH2]->1", "C9H13NO3PdS", "N"],
  // (a bond of the ligand's own: none of these was typed with an arrow)
  ["Ti(NMe2)4", "CN(C)[Ti](N(C)C)(N(C)C)N(C)C", "C8H24N4Ti", ""],
  ["LiPMe2", "CP(C)[Li]", "C2H6LiP", ""],
  ["Al(OEt)3", "CCO[Al](OCC)OCC", "C6H15AlO3", ""],
  ["an acyl", "CC(=O)[Pd]Cl", "C2H3ClOPd", ""],
  ["a sulfinate by its S", "CS(=O)(=O)[Cu]", "CH3CuO2S", ""],
];
/** The last on the page, typed as a plain bond: a carbon with two methyls and no H on a tungsten - a carbene, or a radical. */
const LEFT = TABLE.length;
const METAL = /^(Pd|Pt|Zn|Au|Mg|Cu|Ru|Ni|Ag|Cr|Ti|Li|Al|W)$/;

type Json = { version: number; atoms: { id: number; el: string; x: number; y: number }[]; bonds: { id: number; a: number; b: number }[]; sets: { members: { structure: number[]; record: DrawnRecord }[] }[]; steps: WorkflowStep[] };
const file: Json = JSON.parse(saved);
const opened = (page: unknown) => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  store.getState().openWorkspace(readWorkspace(typeof page === "string" ? page : JSON.stringify(page))!, true);
  return { doc, store };
};
type Opened = ReturnType<typeof opened>;
const first = opened(file);
const part = ({ doc }: Opened, n: number): Model => partOf(doc.getState().model, new Set(file.sets[0].members[n].structure));

/** The donors of the bonds marked lent, by element. */
const lentIn = (m: Model) => {
  const el = (id: number) => m.atoms.find((a) => a.id === id)!.el;
  return m.bonds.flatMap((b) => (b.coordination ? [METAL.test(el(b.a)) ? el(b.b) : el(b.a)] : [])).sort().join(" ");
};
/** Its formula with every hydrogen, C and H first, and its charge. */
const formulaSaid = (m: Model) => {
  const { counts, charge } = formulaOfDrawn(m)!;
  const rank = (el: string) => (counts.has("C") ? ["C", "H"].indexOf(el) + 1 || 3 : 3);
  const text = [...counts].sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : 1)).map(([el, k]) => `${el}${k > 1 ? k : ""}`).join("");
  return charge ? `${text} ${charge}+` : text;
};
/** A SMILES read: the donors of its arrows to a metal, by element. */
const said = (smiles: string) => {
  const s = readSmiles(smiles);
  return s.bonds.flatMap((b) => (b.coordination ? [s.atoms[b.a1].el] : [])).sort().join(" ");
};

describe("a complex of a page version 0.1.37 wrote", () => {
  it("was kept with plain bonds, and a mark on a typed carbene's carbon", () => {
    expect([file.version, file.bonds.some((b) => "coordination" in b || "dative" in b)]).toEqual([5, false]);
    expect(JSON.parse(saved).atoms.filter((a: { radical?: string }) => a.radical)).toHaveLength(3);
  });

  it.each(TABLE.map((row, n) => [row[0], n] as const))("%s: its pairs are lent, in all that is read of it", async (_, n) => {
    const [, typed, formula, lent] = TABLE[n];
    const m = part(first, n);
    expect(lentIn(m)).toBe(lent);
    expect(formulaSaid(m)).toBe(formula);
    // (copied as SMILES; the compound the same SMILES gives now)
    expect(said(smilesToCopy(m).smiles)).toBe(lent);
    expect(identityOfStructure(m).text).toBe(identityOfStructure(drawnFromSmiles(typed, "flat", true)).text);
    // (a MOL file, read again; and the block made 3D from)
    expect(lentIn((await drawingOf(writeMolfile(m))) as Model)).toBe(lent);
    const [block] = blocksOf(m, m.atoms.map((a) => a.id));
    expect(block.coordination ?? []).toHaveLength(lent ? lent.split(" ").length : 0);
  });

  it("a carbon that may be a carbene's or a radical's is left as it was saved, its mark too", () => {
    const m = part(first, LEFT);
    expect([lentIn(m), formulaSaid(m), m.atoms.flatMap((a) => (a.radical ? [[a.el, a.valence, a.radical]] : []))]).toEqual(["", "C3H6W", [["C", 3, "doublet"]]]);
  });

  it("is drawn as it was saved: each atom where it lay, each line a plain one between the same two atoms", () => {
    const { atoms, bonds } = first.doc.getState().model;
    expect(atoms.map((a) => [a.id, a.el, a.x, a.y])).toEqual(file.atoms.map((a) => [a.id, a.el, a.x, a.y]));
    const line = (b: Bond) => [b.id, b.a, b.b, b.order, b.dative, b.display, b.stereo];
    expect(bonds.map(line)).toEqual(file.bonds.map((b) => line(b as Bond)));
    // (and marked so where nobody gave which donors are across from each other, as it was)
    const marked = (list: readonly { id: number; unsure?: unknown }[]) => list.flatMap((a) => (a.unsure ? [a.id] : []));
    expect(marked(atoms)).toEqual(marked(file.atoms));
  });

  it("is still the drawing its molecule in 3D was made from", () => {
    const { molecules3d, model } = first.doc.getState();
    expect(molecules3d!.map((m) => linkOf(m, model))).toEqual(["live"]);
  });

  it("saved and opened again is the same, with nothing said of how it came", () => {
    const text = workspaceText(first.store.getState());
    expect(text).not.toMatch(/lentAsFiled|pairsLent/);
    const again = opened(text);
    expect(again.doc.getState().model).toEqual(first.doc.getState().model);
    expect(JSON.parse(workspaceText(again.store.getState()))).toEqual(JSON.parse(text));
  });

  it("copied by that version and pasted here lends its pairs too", () => {
    const { atoms, bonds } = file;
    const pasted = readRecord(JSON.stringify({ format: "meno-structure", version: 3, atoms, bonds }))!;
    expect(pasted.bonds.flatMap((b) => (b.coordination ? [b.id] : []))).toEqual(first.doc.getState().model.bonds.flatMap((b) => (b.coordination ? [b.id] : [])));
    expect(JSON.stringify(pasted)).not.toMatch(/lentAsFiled|pairsLent/);
  });

  it("keeps the values a step gave it, and the step is done still", () => {
    const now = first.doc.getState();
    expect(setMembers(now, now.sets![0]).records.map((r) => (r?.properties?.measured as { value?: number } | undefined)?.value)).toEqual([...TABLE.map((_, n) => n + 1), LEFT + 1]);
    expect(stateOf(now, now.steps![0], byOf(now.steps![0]))).toBe("done");
  });
});
