/**
 * A metal's hydrides are the same in every place: on the page, in the SMILES copied, in the formula, in each file and in the block its 3D is
 * made from - however the complex was typed, by its formula or as a SMILES, its donors' pairs written as arrows or as plain bonds, and
 * its H in the metal's brackets or as an atom of its own. Each formula and each count of hydrides is written here by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { metal } from "../../../../lib/chem/perception/elements";
import { valenceCounts } from "../../../../lib/chem/perception/hydrogens";
import { readSmiles } from "../../../../lib/chem/smiles";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { namedArriving } from "../utils/quickAddSmiles";
import { readWorkspace, workspaceText } from "../utils/workspace";
import { cleanUp } from "./cleanUp";
import { undrawnHydrogens } from "./drawing";
import { smilesToCopy } from "./drawnSmiles";
import { nextFree } from "./pieces";
import { drawingOf, structureFromSmiles } from "./fromSmiles";
import { withoutStereoOpen } from "./openSaid";
import { labelsDrawnOut } from "./identityOf";
import { resolve } from "./resolve";
import { formulaByNumbers } from "./testdata/contractedBlock";
import { filesOf, formulaOf, keyOf } from "./testdata/labelPlaces";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no plugin is asked here");
  },
}));

const STYLE = STYLE_PRESETS[0].style;

/** What is put on the page for a text typed: a name or a formula by the dictionary's and the formula's reader, a SMILES by the SMILES's. */
async function typed(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  return first?.as === "label" ? namedArriving(first.label, STYLE) : withoutStereoOpen(await structureFromSmiles(text, STYLE));
}

/** The hydrides of a drawing's metals, those its label writes and those drawn as atoms. */
function hydrides(drawn: Model): number {
  const m = labelsDrawnOut(drawn);
  const hs = undrawnHydrogens(m);
  const el = new Map(m.atoms.map((a) => [a.id, a.el]));
  const metals = m.atoms.filter((a) => metal.has(a.el));
  const apart = m.bonds.filter((b) => [[b.a, b.b], [b.b, b.a]].some(([p, q]) => metal.has(el.get(p)!) && el.get(q) === "H"));
  return metals.reduce((n, a) => n + (hs.get(a.id) ?? 0), 0) + apart.length;
}

/** The hydrides a SMILES gives its metals, in their brackets and as atoms. */
function hydridesOf(smiles: string): number {
  const s = readSmiles(smiles);
  const on = (i: number) => metal.has(s.atoms[i].el);
  return s.atoms.reduce((n, _, i) => n + (on(i) ? s.hydrogens[i] : 0), 0) + s.bonds.filter((b) => (on(b.a1) && s.atoms[b.a2].el === "H") || (on(b.a2) && s.atoms[b.a1].el === "H")).length;
}

const onPage = (m: Model) => {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model: { atoms: m.atoms, bonds: m.bonds }, nextId: nextFree(m) + 10 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  return store;
};

async function cleaned(m: Model): Promise<Model> {
  const store = onPage(m);
  const ids = m.atoms.map((a) => a.id);
  store.getState().setSel({ atoms: new Set(ids), bonds: new Set() });
  await cleanUp(store, ids, CLEAN_UP_DEFAULTS, { part: store.getState().sel });
  return store.getState().model;
}

const PMe3 = "P(C)(C)C";
const PPh3 = "P(c1ccccc1)(c1ccccc1)c1ccccc1";
const PEt3 = "P(CC)(CC)CC";
const CO = "[C-]#[O+]";

/** Each complex as it is typed, its formula with every hydrogen, and how many of them are its metal's. */
const COMPLEXES: [typed: string, formula: string, hydrides: number][] = [
  // (chloridohydridobis(trimethylphosphane)palladium: 2 x C3H9P, a Cl and a hydride)
  [`[PdH](Cl)(<-${PMe3})<-${PMe3}`, "C6H19ClP2Pd", 1],
  [`[H][Pd](Cl)(<-${PMe3})<-${PMe3}`, "C6H19ClP2Pd", 1],
  [`[PdH](Cl)(${PMe3})${PMe3}`, "C6H19ClP2Pd", 1],
  // (2 x C18H15P, a Cl and a hydride)
  ["trans-PdHCl(PPh3)2", "C36H31ClP2Pd", 1],
  [`[PdH](Cl)(<-${PPh3})<-${PPh3}`, "C36H31ClP2Pd", 1],
  [`[PdH](Cl)(${PPh3})${PPh3}`, "C36H31ClP2Pd", 1],
  // (3 x C18H15P, a CO, a Cl and a hydride)
  ["RuHCl(CO)(PPh3)3", "C55H46ClOP3Ru", 1],
  [`[RuH](Cl)(<-${CO})(<-${PPh3})(<-${PPh3})<-${PPh3}`, "C55H46ClOP3Ru", 1],
  [`[RuH](Cl)(<-${CO})(<-${PMe3})(<-${PMe3})<-${PMe3}`, "C10H28ClOP3Ru", 1],
  ["RhH(CO)(PPh3)3", "C55H46OP3Rh", 1],
  [`[RhH](<-${CO})(<-${PPh3})(<-${PPh3})<-${PPh3}`, "C55H46OP3Rh", 1],
  // (two hydrides, 2 x C18H15P, a CO and a Cl)
  ["[IrH2Cl(CO)(PPh3)2]", "C37H32ClIrOP2", 2],
  [`[IrH2](Cl)(<-${CO})(<-${PPh3})<-${PPh3}`, "C37H32ClIrOP2", 2],
  [`[H][Ir]([H])(Cl)(<-${CO})(<-${PPh3})<-${PPh3}`, "C37H32ClIrOP2", 2],
  // (2 x C6H15P, a Cl and a hydride)
  ["PtH(Cl)(PEt3)2", "C12H31ClP2Pt", 1],
  [`[PtH](Cl)(<-${PEt3})<-${PEt3}`, "C12H31ClP2Pt", 1],
  [`[PtH](Cl)(${PEt3})${PEt3}`, "C12H31ClP2Pt", 1],
  // (a cation, three hydrides, a metal of the main groups, and water and ammonia, whose own hydrogens are not the metal's)
  [`[PtH+](<-${PMe3})(<-${PMe3})<-${PMe3}`, "C9H28P3Pt+", 1],
  [`[IrH3](<-${PMe3})(<-${PMe3})<-${PMe3}`, "C9H30IrP3", 3],
  ["[AlH3]<-N(C)(C)C", "C3H12AlN", 3],
  ["[RuH](Cl)(<-[NH3])<-[OH2]", "ClH6NORu", 1],
  // (and none where none is written)
  [`Cl[Pd](Cl)(<-${PMe3})<-${PMe3}`, "C6H18Cl2P2Pd", 0],
];

describe("a metal's hydrides", () => {
  it.each(COMPLEXES)("%s: the same in every place, and in and out again", async (text, formula, count) => {
    const m = await typed(text);
    expect([formulaOf(m), hydrides(m)]).toEqual([formula, count]);
    const { smiles } = smilesToCopy(m);
    expect(hydridesOf(smiles)).toBe(count);
    const pasted = await typed(smiles);
    expect([formulaOf(pasted), hydrides(pasted), keyOf(pasted)]).toEqual([formula, count, keyOf(m)]);
    // (a file's own numbers leave the charge out)
    for (const [kind, file] of Object.entries(filesOf(m))) {
      expect(formulaByNumbers(file), kind).toBe(formula.replace("+", ""));
      const opened = await drawingOf(file);
      expect([formulaOf(opened), hydrides(opened)], `${kind}, opened`).toEqual([formula, count]);
    }
    const { atoms, bonds } = readWorkspace(workspaceText(onPage(m).getState()))!.drawn;
    expect(hydrides({ atoms, bonds } as Model)).toBe(count);
  }, 60_000);

  it.each([COMPLEXES[0], COMPLEXES[2], COMPLEXES[8]])("%s: the same cleaned up", async (text, formula, count) => {
    const m = await cleaned(await typed(text));
    expect([formulaOf(m), hydrides(m), hydridesOf(smilesToCopy(m).smiles)]).toEqual([formula, count, count]);
  }, 60_000);

  // What a stated valence is counted against: at the metal each lent pair as one, at its donor none.
  it("is what its stated valence leaves past its bonds, a lent pair counted one at the metal and none at the donor", () => {
    const atoms = [{ el: "Pd" }, { el: "Cl" }, { el: "P" }, { el: "C" }];
    const { drawn } = valenceCounts(atoms, [
      { a: 0, b: 1, order: 1 },
      { a: 2, b: 0, order: 1, coordination: true },
      { a: 3, b: 0, order: 1, dative: true },
    ]);
    expect(drawn).toEqual([3, 1, 0, 0]);
  });
});
