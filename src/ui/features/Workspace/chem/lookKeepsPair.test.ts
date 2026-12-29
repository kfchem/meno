/**
 * What a bond is drawn with to show depth, or how thick it is, says nothing of whose its electrons are (docs/EDITOR-2D.md, *A pair lent by a
 * plain line*): a donor's bond to its metal drawn a wedge, hashed, bold, bold dashed, wavy, dashed or plain again lends its pair on, and the
 * compound is the one it was - in its formula, its identity, its SMILES and its MOL file read back. Each formula is written by hand.
 */
import { describe, expect, it, vi } from "vitest";
import { CLEAN_UP_DEFAULTS } from "../../../../lib/chem/cleanUpOptions";
import { writeMolfile } from "../../../../lib/chem/molWriter";
import { STYLE_PRESETS } from "../../../../lib/chem/style";
import { moleculesToEditorModel, readMoleculesFromText } from "../../../../utils/importers";
import { scopeOf } from "../conversation/turn";
import { changeTool } from "../conversation/table";
import { callTool } from "../conversation/tools";
import { createWorkspaceDocument } from "../document";
import { connectStoreToDocument, createEditorStore } from "../store";
import type { Bond, Model } from "../store/types";
import { bondKindMenu, bondKindOf, type BondKindName } from "../utils/bondKinds";
import { drawnFromSmiles } from "../utils/smilesDrawn";
import { namedArriving } from "../utils/quickAddSmiles";
import { cleanUp } from "./cleanUp";
import { partFormula } from "./formulasWritten";
import { smilesToCopy } from "./drawnSmiles";
import { identityOfStructure } from "./identityOf";
import { resolve } from "./resolve";

vi.mock("../../../../lib/roles/worker", () => ({
  chemAtHand: async () => false,
  chemWorker: async () => {
    throw new Error("no");
  },
}));

const LOOKS: BondKindName[] = ["wedge", "hashed-wedge", "wavy", "bold", "hashed", "dashed"];

/** The page with a drawing on it. */
function page(model: Model) {
  const doc = createWorkspaceDocument();
  doc.reset({ ...doc.getState(), model, nextId: 5000 });
  const store = createEditorStore(doc);
  connectStoreToDocument(store, doc);
  const st = () => store.getState();
  return { doc, store, st, model: () => st().model, bond: (id: number) => st().model.bonds.find((b) => b.id === id)! };
}

async function byFormula(text: string): Promise<Model> {
  const [first] = resolve(text, "molecule").readings;
  if (first?.as !== "label") throw new Error(`${text}: ${first?.as ?? "nothing"}`);
  return namedArriving(first.label, STYLE_PRESETS[0].style);
}

/** The bonds of `m` between an atom of `el` and one of `metal`. */
const between = (m: Model, el: string, metal: string): Bond[] => {
  const at = new Map(m.atoms.map((a) => [a.id, a.el]));
  return m.bonds.filter((b) => [at.get(b.a), at.get(b.b)].sort().join() === [el, metal].sort().join());
};
const flat = (m: Model): Model => ({ ...m, bonds: m.bonds.map(({ stereo: _s, display: _d, narrow: _n, ...b }) => b) });
const plain = (smiles: string) => smiles.replace(/@(?:[A-Z]{2}\d*|@)?/g, "");

/** What compound a drawing is, its depth aside: its formula, its identity, its SMILES, and the formula and SMILES of its MOL file read back. */
function compound(m: Model) {
  const file = moleculesToEditorModel(readMoleculesFromText(writeMolfile(m), "mol")).model as Model;
  return { formula: partFormula(m), identity: identityOfStructure(flat(m)).text, smiles: plain(smilesToCopy(flat(m)).smiles), file: partFormula(file), "file's identity": identityOfStructure(flat(file)).text };
}

// (by hand: the formula, and the donor and the taker of the bonds drawn another way)
const COMPLEXES: { is: string; formula: string; donor: string; metal: string; smiles?: string }[] = [
  { is: "[Co(en)3]3+", formula: "C6H24CoN6 3+", donor: "N", metal: "Co" },
  { is: "[Co(NH3)4Cl2]+", formula: "Cl2CoH12N4+", donor: "N", metal: "Co" },
  { is: "Rh of a phosphine", formula: "C9H27ClP3Rh", donor: "P", metal: "Rh", smiles: "Cl[Rh](<-P(C)(C)C)(<-P(C)(C)C)<-P(C)(C)C" },
  { is: "Pt of an ammine", formula: "Cl2H6N2Pt", donor: "N", metal: "Pt", smiles: "[NH3]->[Pt](Cl)(Cl)<-[NH3]" },
  { is: "Pd of a sulfide", formula: "C4H12Cl2PdS2", donor: "S", metal: "Pd", smiles: "CS(C)->[Pd](Cl)(Cl)<-S(C)C" },
  { is: "Pt of a sulfoxide", formula: "C4H12Cl2O2PtS2", donor: "S", metal: "Pt", smiles: "CS(C)(=O)->[Pt](Cl)(Cl)<-S(C)(C)=O" },
  { is: "Co of six waters", formula: "CoH12O6 2+", donor: "O", metal: "Co", smiles: "[OH2]->[Co+2](<-[OH2])(<-[OH2])(<-[OH2])(<-[OH2])<-[OH2]" },
  { is: "Pd of a ring carbene", formula: "C10H16Cl2N4Pd", donor: "C", metal: "Pd", smiles: "Cl[Pd](Cl)(<-[C]1N(C)C=CN1C)<-[C]1N(C)C=CN1C" },
  { is: "Rh of CO", formula: "C2Cl2O2Rh-", donor: "C", metal: "Rh", smiles: "Cl[Rh-](Cl)(<-[C-]#[O+])<-[C-]#[O+]" },
  { is: "Al of an amine", formula: "C6H15AlCl3N", donor: "N", metal: "Al", smiles: "CCN(CC)(CC)->[Al](Cl)(Cl)Cl" },
  { is: "Al of an ether", formula: "C4H8AlCl3O", donor: "O", metal: "Al", smiles: "C1CCCO1->[Al](Cl)(Cl)Cl" },
];
const drawn = async (c: (typeof COMPLEXES)[number]) => (c.smiles ? drawnFromSmiles(c.smiles) : byFormula(c.is));

describe("a donor's bond drawn another way", () => {
  for (const c of COMPLEXES) {
    it(`leaves ${c.is} the compound it was, by each look and each way it is given, and plain again`, async () => {
      const m = await drawn(c);
      const was = compound(page(m).model());
      expect([was.formula, was.file], c.is).toEqual([c.formula, c.formula]);
      for (const kind of LOOKS) {
        const p = page(m);
        const ids = between(p.model(), c.donor, c.metal).map((b) => b.id);
        expect(ids.length, c.is).toBeGreaterThan(0);
        // (one from its menu, then all of them selected: several at once, those that have it already one step on)
        bondKindMenu(p.st(), ids[0])!.choose(kind);
        expect(bondKindOf(p.bond(ids[0]))).toBe(kind);
        expect(compound(p.model()), `${kind}, one`).toEqual(was);
        p.st().setSel({ atoms: new Set(), bonds: new Set(ids) });
        bondKindMenu(p.st(), ids[ids.length - 1])!.choose(kind);
        expect(compound(p.model()), `${kind}, all`).toEqual(was);
        // (its icon pressed again: a wedge's narrow end to the other atom)
        bondKindMenu(p.st(), ids[0])!.choose(kind);
        expect(compound(p.model()), `${kind}, again`).toEqual(was);
        bondKindMenu(p.st(), ids[0])!.choose("single");
        expect(ids.map((id) => bondKindOf(p.bond(id)))).toEqual(ids.map(() => "single"));
        expect(compound(p.model()), `${kind}, single`).toEqual(was);
        expect(p.model().bonds.map((b) => [b.a, b.b, !!b.coordination, !!b.dative])).toEqual(page(m).model().bonds.map((b) => [b.a, b.b, !!b.coordination, !!b.dative]));
      }
      // (the key 1, pressed round: wedge, hashed wedge, plain with the other end narrow, wedge)
      const p = page(m);
      const id = between(p.model(), c.donor, c.metal)[0].id;
      for (const kind of ["wedge", "hashed-wedge", "single", "wedge"]) {
        p.st().bondKey(id, 1);
        expect(bondKindOf(p.bond(id))).toBe(kind);
        expect(compound(p.model()), `the key 1, ${kind}`).toEqual(was);
      }
      // (turned over, either way)
      for (const axis of ["vertical", "horizontal"] as const) {
        p.st().turnOver(new Set(p.model().atoms.map((a) => a.id)), axis);
        expect(compound(p.model()), `turned over, ${axis}`).toEqual(was);
      }
    });
  }

  it("is cleaned up as the compound it was: [Co(en)3]3+ with two wedges and two hashed wedges", async () => {
    const p = page(await byFormula("[Co(en)3]3+"));
    const was = compound(p.model());
    const ids = between(p.model(), "N", "Co").map((b) => b.id);
    ids.slice(0, 4).forEach((id, i) => bondKindMenu(p.st(), id)!.choose(i < 2 ? "wedge" : "hashed-wedge"));
    const all = p.model().atoms.map((a) => a.id);
    p.st().setSel({ atoms: new Set(all), bonds: new Set(p.model().bonds.map((b) => b.id)) });
    await cleanUp(p.store, all, CLEAN_UP_DEFAULTS, { part: p.st().sel });
    expect(compound(p.model())).toEqual(was);
  });

  it("is given a wedge by a conversation, which then reads both; an arrow is none of the lines it draws", async () => {
    const p = page(await byFormula("[Co(NH3)4Cl2]+"));
    const was = compound(p.model());
    const id = between(p.model(), "N", "Co")[0].id;
    const xs = p.model().atoms.map((a) => a.x);
    const ys = p.model().atoms.map((a) => a.y);
    const frame = { x0: Math.min(...xs) - 40, y0: Math.min(...ys) - 40, x1: Math.max(...xs) + 40, y1: Math.max(...ys) + 40 };
    const talk = p.st().addConversation(frame)!;
    p.st().updateConversation(talk, { frame, rights: { read: true, propose: true } });
    const scope = () => scopeOf(p.doc.getState().conversations!.find((x) => x.id === talk)!);
    const set = (args: Record<string, unknown>) => changeTool(() => p.doc.getState(), p.st(), scope(), "change", { command: "set", ...args });
    const read = () => (callTool(p.doc.getState(), scope(), { tool: "read", args: { id: `structure:${Math.min(...p.model().atoms.map((a) => a.id))}` } }) as { value: { bonds: { ref: string; drawn?: string }[] } }).value.bonds.find((b) => b.ref === `bond:${id}`)!.drawn;
    expect(read()).toBe("coordination");
    const answer = set({ id: `bond:${id}`, drawn: "wedge" });
    expect(answer).toMatchObject({ ok: true, value: { drawn: "wedge" } });
    // (no label reads otherwise: its NH3 is an NH3)
    expect((answer as { value: object }).value).not.toHaveProperty("labels");
    expect(read()).toBe("wedge, coordination");
    expect(compound(p.model())).toEqual(was);
    expect(set({ id: `bond:${id}`, drawn: "plain" })).toMatchObject({ ok: true });
    expect(read()).toBe("coordination");
    expect(compound(p.model())).toEqual(was);
    p.st().setBondsKind([id], "dative");
    expect(set({ id: `bond:${id}`, drawn: "wedge" })).toMatchObject({ ok: false });
  });
});

/** A drawing by hand: atoms by element and place, bonds by index. */
const hand = (atoms: [string, number, number, Partial<Model["atoms"][number]>?][], bonds: [number, number, Partial<Bond>?][]): Model => ({
  atoms: atoms.map(([el, x, y, more], i) => ({ id: i + 1, el, x: x * 1.8, y: y * 1.8, r: 0.9, ...more })),
  bonds: bonds.map(([a, b, more], i) => ({ id: 100 + i, a: a + 1, b: b + 1, order: 1 as const, ...more })),
});

describe("only a kind a person chooses says whose a bond's electrons are", () => {
  const lineFromPt = () => page(hand([["Pt", 0, 0], ["N", 1, 0], ["Cl", 0, 1], ["Cl", 0, -1], ["Cl", -1, 0]], [[0, 1, { coordination: true }], [0, 2], [0, 3], [0, 4]]));

  it("an arrow given a look is the line that lends the same pair, and Dative bond makes a line an arrow from its donor, whichever end it was drawn from", () => {
    const p = lineFromPt();
    const was = compound(p.model());
    expect(was.formula).toBe("Cl3H3NPt");
    for (const kind of LOOKS) {
      p.st().setBondsKind([100], "dative");
      const nitrogen = p.model().atoms.find((a) => a.el === "N")!.id;
      expect(p.bond(100)).toMatchObject({ a: nitrogen, dative: true });
      expect(compound(p.model()), `an arrow, before ${kind}`).toEqual(was);
      p.st().setBondsKind([100], kind);
      expect(bondKindOf(p.bond(100))).toBe(kind);
      expect(compound(p.model()), kind).toEqual(was);
    }
  });

  it("Single bond, chosen on an arrow, is a bond of its own; on a line that lends already, nothing", () => {
    const p = lineFromPt();
    const steps = p.doc.history().undoDepth;
    p.st().setBondsKind([100], "single");
    expect(p.doc.history().undoDepth).toBe(steps);
    p.st().setBondsKind([100], "dative");
    p.st().setBondsKind([100], "single");
    expect(compound(p.model()).formula).toBe("Cl3H2NPt");
    // (and a bond made double and single again is one of its own as well)
    const q = lineFromPt();
    q.st().setBondsKind([100], "double");
    q.st().setBondsKind([100], "single");
    expect(q.bond(100).coordination).toBeUndefined();
  });

  it("an amine's arrow to a borane drawn a wedge is the same adduct; one to an oxygen, which has no empty place for the pair, is it with its charges", () => {
    const borane = page(hand([["N", 0, 0], ["C", -1, 0], ["C", 0, 1], ["C", 0, -1], ["B", 1, 0]], [[0, 1], [0, 2], [0, 3], [0, 4, { dative: true }]]));
    const oxide = page(hand([["N", 0, 0], ["C", -1, 0], ["C", 0, 1], ["C", 0, -1], ["O", 1, 0]], [[0, 1], [0, 2], [0, 3], [0, 4, { dative: true }]]));
    const sulfone = page(hand([["S", 0, 0], ["C", -1, 0], ["C", 0, 1], ["O", 0, -1], ["O", 1, 0]], [[0, 1], [0, 2], [0, 3, { dative: true }], [0, 4, { dative: true }]]));
    for (const [p, id, formula, charges] of [[borane, 103, "C3H12BN", ""], [oxide, 103, "C3H9NO", "N1 O-1"], [sulfone, 102, "C2H6O2S", "O-1 S1"]] as const) {
      const was = compound(p.model());
      expect(was.formula).toBe(formula);
      p.st().setBondsKind([id], "wedge");
      expect(compound(p.model())).toEqual(was);
      expect(p.model().atoms.flatMap((a) => (a.charge ? [`${a.el}${a.charge}`] : [])).sort().join(" ")).toBe(charges);
      p.doc.undo();
      expect(p.bond(id).dative).toBe(true);
      expect(compound(p.model())).toEqual(was);
    }
  });

  it("a borane adduct drawn with a plain line holds the donor's pair by its valences, drawn a wedge as well", () => {
    const p = page(hand([["P", 0, 0], ["C", -1, 0], ["C", 0, 1], ["C", 0, -1], ["B", 1, 0], ["H", 2, 0], ["H", 1, 1], ["H", 1, -1]], [[0, 1], [0, 2], [0, 3], [0, 4], [4, 5], [4, 6], [4, 7]]));
    const was = compound(p.model());
    expect(was.formula).toBe("C3H12BP");
    for (const kind of [...LOOKS, "single"] as const) {
      p.st().setBondsKind([103], kind);
      expect(compound(p.model()), kind).toEqual(was);
    }
  });
});
