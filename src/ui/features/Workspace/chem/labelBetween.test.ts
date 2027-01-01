/**
 * A label that is a piece of a chain - OCH2O, C(O)O - between two atoms: the compound each says, by hand as its SMILES and its formula, in
 * the drawing's identity, its formula, its files and with the label drawn out; what it is on one bond, and where it does not say which of
 * its ends is on which; and that no move of the drawing makes another compound of it.
 */
import { describe, expect, it, vi } from "vitest";
import { NOMINAL_BOND_LENGTH } from "../../../../lib/chem/acs";
import { linkerOf, placedBetween } from "../../../../lib/chem/labelBetween";
import { keptLabel } from "../../../../lib/chem/smartLabel";
import { createWorkspaceDocument, expandAbbreviation, moveAtom, movedWith } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Model } from "../store/types";
import { linkOf, signatureOf } from "../utils/drawnLink";
import { labelReading } from "../utils/labelTyping";
import { drawnKey } from "../workflow/entries";
import { cleanUp } from "./cleanUp";
import { keptAsWords, wordsSaid } from "./keptAsWords";
import { blockOf, bondedByNumbers } from "./testdata/contractedBlock";
import { allExpanded, atom, docOf, drawnOut, filesOf, formulaOf, keyOf, tie } from "./testdata/labelPlaces";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("the plugin is not here");
  },
}));

const L = NOMINAL_BOND_LENGTH;
/** An ethyl on the left of `label` and a methyl on its right, a zigzag. */
const chain = (label: string): Model => ({
  atoms: ["C", "C", label, "C"].map((el, k) => atom(k + 1, el, L * k * Math.cos(Math.PI / 6), k % 2 ? L / 2 : 0)),
  bonds: [tie(101, 1, 2), tie(102, 2, 3), tie(103, 3, 4)],
});
/** `label` bonded to two neighbours of a benzene, at its right. */
const onBenzene = (label: string): Model => ({
  atoms: [...[0, 1, 2, 3, 4, 5].map((k) => atom(k + 1, "C", L * Math.cos(((2 * k - 1) * Math.PI) / 6), L * Math.sin(((2 * k - 1) * Math.PI) / 6))), atom(7, label, L * 1.8, 0)],
  bonds: [...[0, 1, 2, 3, 4, 5].map((k) => tie(k + 101, k + 1, ((k + 1) % 6) + 1, k % 2 ? 2 : 1)), tie(107, 7, 1), tie(108, 2, 7)],
});
const turnedBy = (m: Model, by: number) => m.atoms.map((a) => ({ id: a.id, x: a.x * Math.cos(by) - a.y * Math.sin(by), y: a.x * Math.sin(by) + a.y * Math.cos(by) }));

function is(m: Model, smiles: string, formula: string) {
  const known = drawnOut(smiles);
  expect(formulaOf(known)).toBe(formula);
  expect([formulaOf(m), keyOf(m)]).toEqual([formula, keyOf(known)]);
  const byHand = bondedByNumbers(blockOf(known));
  for (const [kind, text] of Object.entries(filesOf(m))) expect(bondedByNumbers(text), kind).toBe(byHand);
  const out = allExpanded(m);
  expect([formulaOf(out), keyOf(out)]).toEqual([formula, keyOf(known)]);
}

/** Ethyl on the left, methyl on the right. */
const BETWEEN: [string, string, string][] = [
  ["OCH2O", "CCOCOC", "C4H10O2"],
  ["OCH2CH2O", "CCOCCOC", "C5H12O2"],
  ["CH2OCH2", "CCCOCC", "C5H12O"],
  ["C(O)O", "CCC(=O)OC", "C4H8O2"],
  ["OC(O)", "CCOC(C)=O", "C4H8O2"],
  ["CO2", "CCC(=O)OC", "C4H8O2"],
  ["COO", "CCC(=O)OC", "C4H8O2"],
  ["O2C", "CCOC(C)=O", "C4H8O2"],
  ["OOC", "CCOC(C)=O", "C4H8O2"],
  ["OC(O)O", "CCOC(=O)OC", "C4H8O3"],
  ["OCH2", "CCOCC", "C4H10O"],
  ["CH2CH2", "CCCCC", "C5H12"],
  ["CONH", "CCC(=O)NC", "C4H9NO"],
  ["NHCO", "CCNC(C)=O", "C4H9NO"],
  ["SO2NH", "CCS(=O)(=O)NC", "C3H9NO2S"],
  ["OSO2O", "CCOS(=O)(=O)OC", "C3H8O4S"],
  ["SCH2S", "CCSCSC", "C4H10S2"],
  ["O(CH2)3O", "CCOCCCOC", "C6H14O2"],
];

describe("a piece of a chain between two atoms", () => {
  it.each(BETWEEN)("%s", (label, smiles, formula) => is(chain(label), smiles, formula));

  it("on two neighbours of a ring, whichever side of it the bonds are", () => {
    is(onBenzene("OCH2O"), "C1Oc2ccccc2O1", "C7H6O2");
    is(onBenzene("OCH2CH2O"), "C1COc2ccccc2O1", "C8H8O2");
  });

  it("drawn out, each bond is of the usual length and a methylenedioxy a regular ring", () => {
    const m = onBenzene("OCH2O");
    const out = expandAbbreviation(docOf(m), 7).model;
    const at = new Map(out.atoms.map((a) => [a.id, a]));
    const long = (b: (typeof out.bonds)[number]) => Math.hypot(at.get(b.a)!.x - at.get(b.b)!.x, at.get(b.a)!.y - at.get(b.b)!.y);
    for (const b of out.bonds) expect(long(b)).toBeCloseTo(L, 6);
    const five = [at.get(1)!, at.get(2)!, ...out.atoms.filter((a) => a.id === 7 || a.id > 100)];
    expect(five.length).toBe(5);
    const mid = { x: five.reduce((t, a) => t + a.x / 5, 0), y: five.reduce((t, a) => t + a.y / 5, 0) };
    for (const a of five) expect(Math.hypot(a.x - mid.x, a.y - mid.y)).toBeCloseTo(L / (2 * Math.sin(Math.PI / 5)), 6);
    expect(five.every((a) => a.x > at.get(1)!.x - 1e-9)).toBe(true);
  });

  it("no end atom leaves its neighbour by more than 60 degrees from the label's bond, and every bond is of the usual length", () => {
    const [from, to] = [30, 150].map((d) => ({ x: -Math.cos((d * Math.PI) / 180), y: -Math.sin((d * Math.PI) / 180) }));
    for (const label of ["OCH2", "OCH2O", "OCH2CH2O", "(CH2)5", "O(CH2)4O", "(CH2)9"]) {
      const { s } = linkerOf(label)!;
      const at = placedBetween(s, from, to, 1);
      const row = [from, ...s.chain.map((i) => at[i]), to];
      for (let k = 1; k < row.length; k++) if (s.chain.length < 6 || k === 1 || k === row.length - 1) expect(Math.hypot(row[k].x - row[k - 1].x, row[k].y - row[k - 1].y), `${label} ${k}`).toBeCloseTo(1, 6);
      for (const [p, q] of [[from, row[1]], [to, row[row.length - 2]]]) expect((-p.x * (q.x - p.x) - p.y * (q.y - p.y)), label).toBeGreaterThan(0.5 - 1e-6);
    }
  });

  it("the end written first is on the left bond, in whatever order the bonds were drawn", () => {
    const m = chain("C(O)O");
    is({ ...m, bonds: [m.bonds[2], m.bonds[0], m.bonds[1]] }, "CCC(=O)OC", "C4H8O2");
    const out = expandAbbreviation(docOf({ ...m, bonds: [m.bonds[2], m.bonds[0], m.bonds[1]] }), 3).model;
    const onto = (id: number) => out.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : [])).map((x) => out.atoms.find((a) => a.id === x)!.el);
    expect([onto(2).sort(), onto(4)]).toEqual([["C", "C"], ["O"]]);
  });
});

describe("where it is words", () => {
  it("on one bond, and what is said asks for the other bond", () => {
    for (const label of ["OCH2O", "OCH2CH2O", "CH2OCH2"]) {
      const m = chain(label);
      const as = keptAsWords({ atoms: m.atoms.slice(0, 3), bonds: m.bonds.slice(0, 2) }, 3);
      expect([label, as]).toEqual([label, { takes: 2, has: 1 }]);
      expect(wordsSaid(label, as as { takes: number; has: number })).toBe(`${label} takes two bonds, and this atom has one: it is kept as words until the other is drawn.`);
    }
    // (an acid's is its anion there)
    const m = chain("C(O)O");
    expect(keptAsWords({ atoms: m.atoms.slice(0, 3), bonds: m.bonds.slice(0, 2) }, 3)).toBe("-");
  });

  it("with both bonds on one side, only what is not the same from both ends", () => {
    expect(keptAsWords(onBenzene("C(O)O"), 7)).toBe("ends");
    expect(keptAsWords(onBenzene("OCH2"), 7)).toBe("ends");
    expect(keptAsWords(onBenzene("OCH2O"), 7)).toBeNull();
    // (and one set by hand to run to the left, which is drawn from its other end)
    const m = chain("C(O)O");
    expect(keptAsWords(m, 3)).toBeNull();
    expect(keptAsWords({ ...m, atoms: m.atoms.map((a) => (a.id === 3 ? { ...a, labelSide: "left" as const } : a)) }, 3)).toBe("ends");
  });

  it("on a double bond, on three bonds, and to a metal", () => {
    const m = chain("OCH2O");
    const key = (x: Model) => keptAsWords(x, 3) === null && formulaOf(x) != null && allExpanded(x).atoms.length > x.atoms.length;
    expect(key(m)).toBe(true);
    expect(key({ ...m, bonds: m.bonds.map((b) => (b.id === 103 ? { ...b, order: 2 as const } : b)) })).toBe(false);
    expect(key({ atoms: [...m.atoms, atom(5, "C", 2.6, -1.5)], bonds: [...m.bonds, tie(104, 3, 5)] })).toBe(false);
    expect(key({ ...m, atoms: m.atoms.map((a) => (a.id === 4 ? { ...a, el: "Pd" } : a)) })).toBe(false);
  });

  it("what could be read two ways, or is a name or a whole group", () => {
    for (const label of ["OCO", "COC(O)", "C(O)CO", "OSO", "SO", "COOO", "NHS", "CH2O2", "CH3", "CO2H", "CH2OH", "CHO", "NH2", "CO", "SO2", "O", "OMe", "(CH2)1"]) expect([label, linkerOf(label)]).toEqual([label, null]);
  });

  it("written from its other end it is the same piece, and back again the same letters", () => {
    for (const [label] of BETWEEN) {
      const back = linkerOf(label)!.back;
      expect(linkerOf(back)!.back).toBe(label);
      const els = (l: string) => linkerOf(l)!.s.chain.map((i) => linkerOf(l)!.s.atoms[i].el);
      expect(els(back)).toEqual(els(label).reverse());
    }
  });
});

describe("moved, it is the compound it was", () => {
  const ester = "CCC(=O)OC";
  it("turned round in steps of 7 degrees, turned at once, and turned over", () => {
    let d = docOf(chain("C(O)O"));
    const texts = new Set<string>();
    const start = d.model;
    for (let k = 1; k <= 52; k++) {
      d = movedWith(d, turnedBy(start, (k * 7 * Math.PI) / 180), undefined);
      expect([k, keyOf(d.model)]).toEqual([k, keyOf(drawnOut(ester))]);
      texts.add(d.model.atoms[2].el);
    }
    expect([...texts].sort()).toEqual(["C(O)O", "OC(O)"]);
    for (const by of [90, 180, 270]) {
      const once = movedWith(docOf(start), turnedBy(start, (by * Math.PI) / 180), undefined).model;
      expect([by, keyOf(once)]).toEqual([by, keyOf(drawnOut(ester))]);
    }
    const over = movedWith(docOf(start), start.atoms.map((a) => ({ id: a.id, x: -a.x, y: a.y })), undefined).model;
    expect([over.atoms[2].el, over.atoms[2].abbrev, keyOf(over)]).toEqual(["OC(O)", undefined, keyOf(drawnOut(ester))]);
  });

  it("one neighbour dragged past the other", () => {
    let d = docOf(chain("C(O)O"));
    const [c, to] = [d.model.atoms[2], d.model.atoms[3]];
    for (let k = 1; k <= 18; k++) {
      const by = (k * 10 * Math.PI) / 180;
      const [x, y] = [to.x - c.x, to.y - c.y];
      d = moveAtom(d, 4, c.x + x * Math.cos(by) - y * Math.sin(by), c.y + x * Math.sin(by) + y * Math.cos(by));
      expect([k, keyOf(d.model)]).toEqual([k, keyOf(drawnOut(ester))]);
    }
  });

  it("cleaned up, across the page or up it, and typed", async () => {
    const page = (model: Model) => {
      const doc = createWorkspaceDocument();
      doc.reset({ ...docOf(model), nextId: 5000 });
      const store = createEditorStore(doc);
      connectStoreToDocument(store, doc);
      return store;
    };
    for (const [label, smiles] of [["C(O)O", ester], ["OCH2O", "CCOCOC"], ["OCH2", "CCOCC"], ["CONH", "CCC(=O)NC"]] as const)
      for (const by of [0, 20, 40, 180]) {
        const m = chain(label);
        const at = turnedBy(m, (by * Math.PI) / 180);
        const store = page({ ...m, atoms: m.atoms.map((a, k) => ({ ...a, x: at[k].x, y: at[k].y, ...(a.id === 3 ? { el: "C" } : {}) })) });
        const s = store.getState;
        s().beginLabelEdit(3, "");
        s().setLabelEditValue(keptLabel(label, labelReading));
        s().commitLabelEdit(label);
        const typed = keyOf(s().model);
        expect([label, by, typed]).toEqual([label, by, keyOf(drawnOut(by === 180 ? { [ester]: "CCOC(C)=O", "CCC(=O)NC": "CCNC(C)=O", CCOCC: "CCCOC" }[smiles as string] ?? smiles : smiles))]);
        await cleanUp(store, 1);
        expect([label, by, keyOf(s().model)]).toEqual([label, by, typed]);
      }
  });

  it("C(O)O turned half round is the ester it was, to its 3D and to a step; typed again there it is the other", () => {
    const m = chain("C(O)O");
    const doc = createWorkspaceDocument();
    doc.reset({ ...docOf(m), nextId: 5000 });
    const store = createEditorStore(doc);
    connectStoreToDocument(store, doc);
    const ids = [1, 2, 3, 4];
    const made = { drawnFrom: ids, drawnAs: signatureOf(m, ids) };
    const key = drawnKey(m, ids);
    is(m, "CCC(=O)OC", "C4H8O2");
    store.getState().turnDrawn(new Set(ids), Math.PI);
    const turned = store.getState().model;
    expect(turned.atoms.find((a) => a.id === 3)!.el).toBe("OC(O)");
    is(turned, "CCC(=O)OC", "C4H8O2");
    expect([linkOf(made, turned), drawnKey(turned, ids) === key]).toEqual(["live", true]);
    store.getState().beginLabelEdit(3, "");
    store.getState().setLabelEditValue("C(O)O");
    store.getState().commitLabelEdit("C(O)O");
    const retyped = store.getState().model;
    is(retyped, "CCOC(C)=O", "C4H8O2");
    expect([linkOf(made, retyped), drawnKey(retyped, ids) === key]).toEqual(["changed", false]);
  });
});
