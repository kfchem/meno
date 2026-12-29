/** What is said of a molecule in 3D as it is drawn is said of that drawing: gone with it as it is undone, there again with it as it is redone. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Molecule3D } from "../store/types";
import { tiedAfter, tiedTo } from "../utils/tiedSaying";
import { formulaOf } from "./make3d";
import { formulaSaid, onlyAdded } from "./formulaSaid";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const OXYGEN = "O2 has two unpaired electrons, which O=O does not say.";

it("oxygen drawn from 3D: its electrons said while its O=O is on the page, not once that is undone, and again once it is redone", async () => {
  const doc = createWorkspaceDocument();
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const o2 = { id: 7, atoms: [{ el: "O", x: 0, y: 0, z: 0 }, { el: "O", x: 1.21, y: 0, z: 0 }], bonds: [{ a1: 0, a2: 1, order: 2 }], at: { x: 0, y: 0 } } as Molecule3D;
  doc.reset({ ...doc.getState(), molecules3d: [o2], nextId: 100 });
  const read = await formulaOf(async () => null, o2, 0);
  store.getState().drawFormula3d(7, read.model, read.link);
  const said = formulaSaid(o2, read);
  expect(said).toBe(OXYGEN);
  const drawnFrom = store.getState().molecules3d[0].drawnFrom!.filter((a): a is number => a != null);
  expect(drawnFrom).toHaveLength(2);
  const tied = tiedTo(said!, drawnFrom, doc.getState().model)!;
  expect(tied.hidden).toBe(false);
  doc.undo();
  expect(doc.getState().model.atoms).toEqual([]);
  const undone = tiedAfter(tied, doc.getState().model);
  expect(undone.hidden).toBe(true);
  doc.redo();
  expect(tiedAfter(undone, doc.getState().model).hidden).toBe(false);
});

it("what is said is every sentence there is, in one line, and nothing where there is none", () => {
  const m = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }] } as Molecule3D;
  expect(formulaSaid(m, { ordersUnknown: false, unsaid: [], doubtful: [] })).toBeNull();
  expect(formulaSaid(m, { ordersUnknown: true, unsaid: [OXYGEN], doubtful: [0] })).toBe(
    `Bond orders unknown: the formula is drawn with every bond single. Bond orders not certain at one atom: O1. It is selected in the formula. ${OXYGEN}`,
  );
});

it("the hydrogens given are said among them, and only tell what was done where nothing else is said", () => {
  const m = { atoms: [{ el: "O", x: 0, y: 0, z: 0 }] } as Molecule3D;
  const of = (more: object) => ({ ordersUnknown: false, unsaid: [], doubtful: [], ...more });
  const added = "Hydrogens added: C7H8.";
  expect([formulaSaid(m, of({ added })), onlyAdded(of({ added }))]).toEqual([added, true]);
  expect(formulaSaid(m, of({ added, unsaid: [OXYGEN] }))).toBe(`${added} ${OXYGEN}`);
  expect([{ added, unsaid: [OXYGEN] }, { added, doubtful: [0] }, { added, ordersUnknown: true }, { unsaid: [OXYGEN] }, {}].map((x) => onlyAdded(of(x)))).toEqual([false, false, false, false, false]);
});

it("the page says it so: what a formula drawn from 3D says is tied to the atoms drawn, one refused to the molecule in 3D, and neither put up by itself", () => {
  // (the page's own handler, which no test here can press: its lines, read from the source)
  const page = readFileSync(join(process.cwd(), "src/ui/features/Workspace/Workspace.tsx"), "utf8");
  const drawn = page.slice(page.indexOf("const say = formulaSaid("));
  const handler = drawn.slice(0, drawn.indexOf("[store, sayAbout, sayAboutMolecule]"));
  expect(handler.length).toBeLessThan(1500);
  expect(handler).toContain("const say = formulaSaid(mol, told);");
  expect(handler).toContain("if (say) sayAbout(say, (drawnFrom ?? []).filter((a): a is number => a != null), { tells: onlyAdded(told) });");
  expect(handler).toMatch(/sayAboutMolecule\(`The formula could not be drawn: .*, id\);/);
  expect(handler).not.toMatch(/setChemError\(/);
  expect(page).toContain("sayAbout, sayAboutMolecule, about: chemAbout, tells: chemTells } = useTiedSaying(");
});
